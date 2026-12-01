# Test log

## Automated tests — `npm test` (Node 24)

15/15 passing:

- Skeleton core (9): checksum stability, packet round-trip, tamper
  rejection, merge commutativity (60 seeded cases), merge idempotence
  (60 seeded cases), deterministic ordering (40 seeded cases), persistence
  across store instances, cross-app packet refusal, Lamport clock
  monotonicity after import.
- Night Clinic triage (6): P3 baseline, critical-flag P1, score bands,
  unknown-flag tolerance, **monotonicity over all 2048 red-flag subsets**,
  human-readable reason for every priority.

## End-to-end browser verification (headless Chromium, real flows)

25/25 checks passing against the locally served repo:

- Landing loads; both apps reachable.
- Floodline: sample flood seeds 8 open / 2 critical / 3 unmet needs;
  62 cm water report added; zone filter isolates B2; acknowledge and
  resolve recorded with history; packet export → device wipe → import
  restores counts and the resolved report; second import adds 0 events
  (11 duplicates ignored); tampered packet rejected by checksum.
- Night Clinic: queue orders AS (critical breathing flag) first with
  reasoning shown; intake preview computes P2 for chest pain alone and
  escalates to P1 at score 6; call-in moves AS to consultation; finishing
  produces a median-based wait estimate stating its basis; override to P1
  recorded with reason; handover packet export → wipe → import restores
  queue including the override.
- Mobile viewport (390×844): no horizontal overflow.

## MCP server smoke test

`tools/mcp-fieldkit.mjs` answered `initialize`, `tools/list`, and a
`validate_packet` call over stdio with correct JSON-RPC responses.

## Visual verification

Screenshots of the landing page, Floodline (seeded, zone-filtered, mobile),
and Night Clinic (queue, in-consultation) were reviewed for layout,
contrast, and status legibility before release.
