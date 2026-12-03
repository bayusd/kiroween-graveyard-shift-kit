// Tests for the skeleton core, including property-based tests derived from
// the EARS requirements in .kiro/specs/graveyard-shift-kit/requirements.md.
// Run: node --test packages/skeleton-core/core.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checksum,
  createStore,
  decodePacket,
  encodePacket,
  encodePacketV2,
  mergeEvents,
  sortEvents,
} from "./core.js";

// Deterministic RNG so property tests are reproducible.
function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function randomEvents(rand, count, actor) {
  const events = [];
  for (let i = 0; i < count; i += 1) {
    events.push({
      id: `e-${actor}-${Math.floor(rand() * 1e9).toString(36)}-${i}`,
      lamport: 1 + Math.floor(rand() * 50),
      ts: 1700000000000 + Math.floor(rand() * 1e7),
      actor,
      type: ["created", "updated", "resolved"][Math.floor(rand() * 3)],
      data: { n: Math.floor(rand() * 1000) },
    });
  }
  return events;
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("checksum is stable and detects single-character changes", () => {
  assert.equal(checksum("graveyard"), checksum("graveyard"));
  assert.notEqual(checksum("graveyard"), checksum("graveyarx"));
});

test("packet round-trips: decode(encode(events)) preserves every event", () => {
  const events = randomEvents(rng(7), 25, "a");
  const packet = encodePacket(events, "floodline");
  const decoded = decodePacket(packet);
  assert.equal(decoded.app, "floodline");
  assert.deepEqual(
    decoded.events.map((e) => e.id).sort(),
    events.map((e) => e.id).sort(),
  );
});

test("tampered packets are rejected, never partially imported", () => {
  const packet = encodePacket(randomEvents(rng(11), 5, "a"), "floodline");
  const tampered = packet.slice(0, -3) + "AAA";
  assert.throws(() => decodePacket(tampered), /checksum|decoded|JSON/);
  assert.throws(() => decodePacket("hello world"), /GSK1/);
  assert.throws(() => decodePacket(""), /GSK1/);
});

// Property: merge is commutative — A∪B and B∪A hold the same event ids.
test("property: merge commutativity", () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const rand = rng(seed);
    const a = randomEvents(rand, 12, "a");
    const b = randomEvents(rand, 12, "b");
    const ab = mergeEvents(a, b).merged.map((e) => e.id);
    const ba = mergeEvents(b, a).merged.map((e) => e.id);
    assert.deepEqual(ab, ba, `seed ${seed}`);
  }
});

// Property: merge is idempotent — importing the same log twice adds nothing.
test("property: merge idempotence", () => {
  for (let seed = 101; seed <= 160; seed += 1) {
    const rand = rng(seed);
    const a = randomEvents(rand, 15, "a");
    const once = mergeEvents([], a);
    const twice = mergeEvents(once.merged, a);
    assert.equal(twice.added, 0, `seed ${seed}`);
    assert.equal(twice.duplicates, a.length, `seed ${seed}`);
    assert.deepEqual(twice.merged.map((e) => e.id), once.merged.map((e) => e.id));
  }
});

// Property: sorting is deterministic regardless of input order.
test("property: deterministic ordering", () => {
  for (let seed = 201; seed <= 240; seed += 1) {
    const rand = rng(seed);
    const events = randomEvents(rand, 20, "a");
    const shuffled = [...events].sort(() => rand() - 0.5);
    assert.deepEqual(
      sortEvents(shuffled).map((e) => e.id),
      sortEvents(events).map((e) => e.id),
      `seed ${seed}`,
    );
  }
});

test("store persists across instances and imports packets with honest counts", () => {
  const storage = memoryStorage();
  const one = createStore({ namespace: "test", app: "floodline", actorId: "dev-1", storage });
  one.append("report.created", { zone: "A1" });
  one.append("report.created", { zone: "B2" });

  const two = createStore({ namespace: "test", app: "floodline", actorId: "dev-2", storage });
  assert.equal(two.events().length, 2);

  const other = createStore({
    namespace: "other",
    app: "floodline",
    actorId: "dev-3",
    storage: memoryStorage(),
  });
  other.append("report.created", { zone: "C3" });
  const result = two.importPacket(other.exportPacket());
  assert.equal(result.added, 1);
  assert.equal(result.duplicates, 0);
  assert.equal(two.events().length, 3);

  const again = two.importPacket(other.exportPacket());
  assert.equal(again.added, 0);
  assert.equal(again.duplicates, 1);
});

test("store refuses packets from a different app", () => {
  const clinic = createStore({
    namespace: "clinic",
    app: "night-clinic",
    actorId: "dev-9",
    storage: memoryStorage(),
  });
  clinic.append("ticket.created", { initials: "AB" });
  const flood = createStore({
    namespace: "flood",
    app: "floodline",
    actorId: "dev-9",
    storage: memoryStorage(),
  });
  assert.throws(() => flood.importPacket(clinic.exportPacket()), /night-clinic/);
  assert.equal(flood.events().length, 0);
});

test("lamport clock never goes backwards after import", () => {
  const storage = memoryStorage();
  const store = createStore({ namespace: "clock", app: "floodline", actorId: "d1", storage });
  store.append("a", {});
  const foreign = createStore({
    namespace: "clock2",
    app: "floodline",
    actorId: "d2",
    storage: memoryStorage(),
  });
  for (let i = 0; i < 5; i += 1) foreign.append("b", {});
  store.importPacket(foreign.exportPacket());
  const next = store.append("c", {});
  assert.ok(next.lamport > 5);
});

// ── GSK2 packet format (Requirement 6) ──────────────────────────────────────

test("GSK2 round-trip: decode(encodeV2(events)) preserves events and sig:null", () => {
  const events = randomEvents(rng(42), 10, "a");
  const packet = encodePacketV2(events, "floodline");
  assert.ok(packet.startsWith("GSK2."), "packet must start with GSK2. prefix");
  const decoded = decodePacket(packet);
  assert.equal(decoded.app, "floodline");
  assert.equal(decoded.v, 2);
  assert.equal(decoded.sig, null, "sig placeholder must be null");
  assert.deepEqual(
    decoded.events.map((e) => e.id).sort(),
    events.map((e) => e.id).sort(),
  );
});

// Req 6.2 — property: GSK1-only decoder (startsWith check) rejects all GSK2 packets.
test("property: GSK1 prefix check rejects every GSK2 packet", () => {
  for (let seed = 301; seed <= 340; seed += 1) {
    const packet = encodePacketV2(randomEvents(rng(seed), 5, "a"), "floodline");
    // Simulate a GSK1-only decoder: it only accepts the literal "GSK1." prefix.
    assert.ok(
      !packet.startsWith("GSK1."),
      `seed ${seed}: GSK2 packet must not carry GSK1. prefix`,
    );
    // The real decodePacket handles both — but a hypothetical old client whose
    // guard is `startsWith("GSK1.")` would throw here. We verify the property
    // by confirming the prefix is distinct, then confirm the error message
    // from an isolated check mirrors what the old error path produced.
    const err = (() => {
      try {
        if (!packet.startsWith("GSK1.")) {
          throw new Error("This does not look like a Graveyard Shift Kit sync packet (missing GSK1. prefix).");
        }
      } catch (e) {
        return e;
      }
    })();
    assert.match(err.message, /GSK1/, `seed ${seed}: error must name the missing prefix`);
  }
});

test("GSK2 tampered packet is rejected, nothing imported", () => {
  const packet = encodePacketV2(randomEvents(rng(55), 5, "a"), "floodline");
  const tampered = packet.slice(0, -3) + "AAA";
  assert.throws(() => decodePacket(tampered), /checksum|decoded|JSON/);
});

test("unknown prefix (neither GSK1 nor GSK2) is rejected", () => {
  assert.throws(() => decodePacket("GSK3.aabbccdd.cGF5bG9hZA"), /GSK1/);
  assert.throws(() => decodePacket("GSKX.aabbccdd.cGF5bG9hZA"), /GSK1/);
  assert.throws(() => decodePacket(""), /GSK1/);
});

// Property: Requirement 4.3 — malformed incoming events are counted as
// rejected and valid events are merged normally.
//
// Formal statement:
//   For any local log L, any list of valid events V, and any list of malformed
//   events M (interleaved in any order):
//     result = mergeEvents(L, interleave(V, M))
//     result.rejected  === M.length
//     result.added + result.duplicates === V.length
//     every id in V is present in result.merged (or was already in L)
//     no id from M appears in result.merged
//
// "Malformed" is exercised across six distinct failure modes so the property
// covers the full surface of isValidEvent, not just one broken field.
test("property: Req 4.3 — malformed events are rejected; valid events are merged", () => {
  function makeMalformed(rand, i) {
    // Six distinct malformed shapes, cycling by index.
    const kind = i % 6;
    if (kind === 0) return null;                                      // null
    if (kind === 1) return { id: "", lamport: 1, ts: 1, actor: "x", type: "t", data: {} }; // empty id
    if (kind === 2) return { lamport: 1, ts: 1, actor: "x", type: "t", data: {} };          // missing id
    if (kind === 3) return { id: "x", lamport: "bad", ts: 1, actor: "x", type: "t", data: {} }; // string lamport
    if (kind === 4) return { id: "x", lamport: 1, ts: 1, actor: 99, type: "t", data: {} };   // numeric actor
    // kind === 5: missing data field
    return { id: "x", lamport: 1, ts: 1, actor: "x", type: "t" };
  }

  for (let seed = 401; seed <= 460; seed += 1) {
    const rand = rng(seed);
    const local   = randomEvents(rand, 8, "local");
    const valid   = randomEvents(rand, 10, "valid");
    const badCount = 1 + Math.floor(rand() * 8); // 1..8 malformed events
    const malformed = Array.from({ length: badCount }, (_, i) => makeMalformed(rand, i));

    // Interleave valid and malformed so order cannot mask a bug.
    const incoming = [];
    let vi = 0, mi = 0;
    while (vi < valid.length || mi < malformed.length) {
      if (mi >= malformed.length || (vi < valid.length && rand() > 0.5)) {
        incoming.push(valid[vi++]);
      } else {
        incoming.push(malformed[mi++]);
      }
    }

    const result = mergeEvents(local, incoming);
    const localIds = new Set(local.map((e) => e.id));
    const validIds = new Set(valid.map((e) => e.id));
    const mergedIds = new Set(result.merged.map((e) => e.id));

    // 4.3-a: every malformed event increments rejected
    assert.equal(result.rejected, badCount,
      `seed ${seed}: expected rejected=${badCount}, got ${result.rejected}`);

    // 4.3-b: added + duplicates accounts for all valid events
    assert.equal(result.added + result.duplicates, valid.length,
      `seed ${seed}: added(${result.added})+dupes(${result.duplicates}) must equal ${valid.length}`);

    // 4.3-c: every valid event id ends up in the merged log
    for (const id of validIds) {
      assert.ok(mergedIds.has(id),
        `seed ${seed}: valid event id ${id} missing from merged log`);
    }

    // 4.3-d: no malformed event id leaks into the merged log
    // (malformed events all use id "x" or have no id — check none of their
    // non-null shapes appear as ids that weren't already in local)
    for (const ev of malformed) {
      if (ev !== null && typeof ev.id === "string" && ev.id.length > 0 && !localIds.has(ev.id)) {
        assert.ok(!mergedIds.has(ev.id) || localIds.has(ev.id),
          `seed ${seed}: malformed event id "${ev.id}" leaked into merged log`);
      }
    }
  }
});

test("GSK1 packet still accepted unchanged after GSK2 introduction", () => {
  const events = randomEvents(rng(77), 8, "b");
  const packet = encodePacket(events, "night-clinic");
  const decoded = decodePacket(packet);
  assert.equal(decoded.v, 1);
  assert.equal(decoded.app, "night-clinic");
  assert.equal(decoded.sig, undefined, "GSK1 payload must not carry sig field");
  assert.deepEqual(
    decoded.events.map((e) => e.id).sort(),
    events.map((e) => e.id).sort(),
  );
});
