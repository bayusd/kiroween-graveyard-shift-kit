// Triage rule tests, including properties derived from
// .kiro/specs/night-clinic/requirements.md.
// Run: node --test apps/night-clinic/triage.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { FLAGS, computePriority } from "./triage.js";

const RANK = { P1: 0, P2: 1, P3: 2 };

test("no red flags means routine P3", () => {
  assert.equal(computePriority([]).priority, "P3");
  assert.equal(computePriority(undefined).priority, "P3");
});

test("any single critical flag forces P1", () => {
  for (const flag of FLAGS.filter((f) => f.critical)) {
    assert.equal(computePriority([flag.id]).priority, "P1", flag.id);
  }
});

test("score bands: >=5 P1, 2-4 P2, below 2 P3", () => {
  assert.equal(computePriority(["chest", "vomiting"]).priority, "P1"); // 4+2=6
  assert.equal(computePriority(["pain", "wound"]).priority, "P1"); // 3+2=5
  assert.equal(computePriority(["chest"]).priority, "P2"); // 4
  assert.equal(computePriority(["vomiting"]).priority, "P2"); // 2
});

test("unknown flag ids are ignored, not fatal", () => {
  assert.equal(computePriority(["nonsense"]).priority, "P3");
  assert.equal(computePriority(["nonsense", "breathing"]).priority, "P1");
});

// Property: adding a red flag can never lower a patient's priority.
test("property: monotonicity — more flags never deprioritize", () => {
  const ids = FLAGS.map((f) => f.id);
  for (let mask = 0; mask < 1 << ids.length; mask += 1) {
    const subset = ids.filter((_, i) => mask & (1 << i));
    const base = RANK[computePriority(subset).priority];
    for (const id of ids) {
      if (subset.includes(id)) continue;
      const grown = RANK[computePriority([...subset, id]).priority];
      assert.ok(grown <= base, `adding ${id} to [${subset}] lowered priority`);
    }
  }
});

// Property: every result explains itself.
test("property: every priority carries a human-readable reason", () => {
  const ids = FLAGS.map((f) => f.id);
  for (let mask = 0; mask < 1 << ids.length; mask += 7) {
    const subset = ids.filter((_, i) => mask & (1 << i));
    const { why } = computePriority(subset);
    assert.ok(typeof why === "string" && why.length > 8);
  }
});
