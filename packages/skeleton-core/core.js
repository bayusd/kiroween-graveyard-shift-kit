// Graveyard Shift Kit — skeleton core.
// A tiny event-sourced, offline-first store shared by every app built on the kit.
//
// Design rules (see .kiro/specs/graveyard-shift-kit/design.md):
//  - Append-only event log; current state is always derived by a pure reducer.
//  - Sync is a text packet ("GSK1.…") that can travel by copy-paste, file, or QR.
//  - Merge is set union by event id: commutative, idempotent, order-independent.
//  - No network calls. No accounts. Data never leaves the device except in a
//    packet the user explicitly exports.

export const PACKET_PREFIX = "GSK1.";
export const PACKET_VERSION = 1;

/** FNV-1a 32-bit checksum, returned as 8 hex chars. */
export function checksum(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** Collision-resistant-enough id for offline devices: time + randomness. */
export function makeId() {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${Date.now().toString(36)}-${rand}`;
}

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text) {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Deterministic event order: Lamport clock, then wall time, then id. */
export function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (a.lamport !== b.lamport) return a.lamport - b.lamport;
    if (a.ts !== b.ts) return a.ts - b.ts;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export function isValidEvent(event) {
  return (
    event !== null &&
    typeof event === "object" &&
    typeof event.id === "string" &&
    event.id.length > 0 &&
    Number.isFinite(event.lamport) &&
    Number.isFinite(event.ts) &&
    typeof event.actor === "string" &&
    typeof event.type === "string" &&
    event.type.length > 0 &&
    "data" in event
  );
}

/**
 * Set-union merge of two event logs.
 * Returns the merged log plus counts so UIs can report honestly what happened.
 */
export function mergeEvents(localEvents, incomingEvents) {
  const byId = new Map();
  for (const event of localEvents) byId.set(event.id, event);
  let added = 0;
  let duplicates = 0;
  let rejected = 0;
  for (const event of incomingEvents) {
    if (!isValidEvent(event)) {
      rejected += 1;
    } else if (byId.has(event.id)) {
      duplicates += 1;
    } else {
      byId.set(event.id, event);
      added += 1;
    }
  }
  return { merged: sortEvents([...byId.values()]), added, duplicates, rejected };
}

/** Encode an event log as a portable sync packet string. */
export function encodePacket(events, app) {
  const body = JSON.stringify({
    v: PACKET_VERSION,
    app,
    exportedAt: new Date().toISOString(),
    events: sortEvents(events),
  });
  return `${PACKET_PREFIX}${checksum(body)}.${toBase64Url(body)}`;
}

/**
 * Decode and verify a sync packet.
 * Throws an Error with a user-readable message on any problem; never returns
 * partially-trusted data.
 */
export function decodePacket(text) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed.startsWith(PACKET_PREFIX)) {
    throw new Error("This does not look like a Graveyard Shift Kit sync packet (missing GSK1. prefix).");
  }
  const rest = trimmed.slice(PACKET_PREFIX.length);
  const dot = rest.indexOf(".");
  if (dot < 0) throw new Error("Sync packet is incomplete (no checksum separator).");
  const expected = rest.slice(0, dot);
  let body;
  try {
    body = fromBase64Url(rest.slice(dot + 1));
  } catch {
    throw new Error("Sync packet could not be decoded. It may have been truncated while copying.");
  }
  if (checksum(body) !== expected) {
    throw new Error("Sync packet checksum mismatch. The packet was altered or corrupted; nothing was imported.");
  }
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new Error("Sync packet payload is not valid JSON; nothing was imported.");
  }
  if (parsed.v !== PACKET_VERSION || !Array.isArray(parsed.events)) {
    throw new Error("Sync packet version is not supported by this app.");
  }
  return parsed;
}

/**
 * Create a persistent event store.
 * `storage` is any localStorage-compatible object (getItem/setItem/removeItem).
 */
export function createStore({ namespace, app, actorId, storage }) {
  const key = `gsk:${namespace}:events`;
  const clockKey = `gsk:${namespace}:lamport`;

  function load() {
    try {
      const raw = storage.getItem(key);
      const events = raw ? JSON.parse(raw) : [];
      return Array.isArray(events) ? events.filter(isValidEvent) : [];
    } catch {
      return [];
    }
  }

  function persist(events, lamport) {
    storage.setItem(key, JSON.stringify(events));
    storage.setItem(clockKey, String(lamport));
  }

  let events = sortEvents(load());
  let lamport = Number(storage.getItem(clockKey) ?? 0) || 0;
  for (const event of events) lamport = Math.max(lamport, event.lamport);

  return {
    app,
    actorId,
    events() {
      return [...events];
    },
    append(type, data) {
      lamport += 1;
      const event = {
        id: makeId(),
        lamport,
        ts: Date.now(),
        actor: actorId,
        type,
        data,
      };
      events = sortEvents([...events, event]);
      persist(events, lamport);
      return event;
    },
    reduce(reducer, initial) {
      return events.reduce(reducer, initial);
    },
    exportPacket() {
      return encodePacket(events, app);
    },
    importPacket(text) {
      const packet = decodePacket(text);
      if (packet.app !== app) {
        throw new Error(
          `This packet belongs to "${packet.app}", not "${app}". Import it in the matching app.`,
        );
      }
      const result = mergeEvents(events, packet.events);
      events = result.merged;
      for (const event of events) lamport = Math.max(lamport, event.lamport);
      persist(events, lamport);
      return { added: result.added, duplicates: result.duplicates, rejected: result.rejected };
    },
    replaceAll(nextEvents) {
      events = sortEvents(nextEvents.filter(isValidEvent));
      lamport = events.reduce((max, e) => Math.max(max, e.lamport), 0);
      persist(events, lamport);
    },
    clear() {
      events = [];
      lamport = 0;
      storage.removeItem(key);
      storage.removeItem(clockKey);
    },
  };
}

/** Small helpers shared by the apps. */
export function formatClock(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatAge(ts, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - ts) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
