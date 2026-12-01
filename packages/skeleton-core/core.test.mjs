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
