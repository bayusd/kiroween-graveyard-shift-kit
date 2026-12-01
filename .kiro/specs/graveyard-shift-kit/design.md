# Design — Graveyard Shift Kit skeleton

## Overview
An event-sourced, local-first core (`packages/skeleton-core`) plus a shared
UI kit. Apps contribute a pure reducer and screens; everything else —
persistence, ordering, merging, packets, sync UI — is inherited.

## Architecture

```
User action ──► store.append(type, data) ──► localStorage event log
                                                    │
                              reducer(state, event) ▼
                                              derived state ──► render()

Export: events ──► JSON ──► checksum ──► base64url ──► "GSK1.…" text
Import: text ──► verify checksum ──► set-union merge ──► persist ──► render()
```

## Key decisions

### Event sourcing over record mutation
Field data is corrected, acknowledged, and resolved over time. An append-only
log keeps the full history (who reported, who acknowledged, who resolved),
makes merge a set operation instead of a conflict negotiation, and lets every
device re-derive identical state. Record-level "last writer wins" emerges
naturally from deterministic ordering.

### Lamport clock + tiebreaks
Wall clocks on cheap phones drift. A Lamport clock preserves causality
(a resolution always sorts after its report), and `(lamport, ts, id)` gives a
total order every device computes identically.

### Text packets over servers
Sync must work over whatever channel exists: chat apps, Bluetooth file
transfer, USB, or a QR code. A checksummed base64url string is the lowest
common denominator. FNV-1a is used because it is synchronous, dependency-free,
and sufficient for corruption detection (packets are not a security boundary;
they carry operational data the sender chose to share).

### Fail-closed decoding
`decodePacket` throws on any anomaly and imports nothing. Partial imports of
corrupted operational data are worse than a clear error and a re-send.

### Zero dependencies, no build step
The skeleton targets judges and field teams who must run the code anywhere.
ES modules + `node --test` keep the whole system inspectable. Property tests
use a seeded RNG instead of a PBT library so results are reproducible in CI
and in the field.

## Correctness properties (from requirements)
| Property | Where proven |
|---|---|
| Merge commutativity | `core.test.mjs` — 60 seeded cases |
| Merge idempotence | `core.test.mjs` — 60 seeded cases |
| Deterministic ordering | `core.test.mjs` — 40 seeded cases |
| Packet round-trip | `core.test.mjs` |
| Tamper rejection | `core.test.mjs` |
| Cross-app refusal | `core.test.mjs` |
| Clock monotonicity | `core.test.mjs` |

## Error handling
- Storage parse failures degrade to an empty log rather than crashing.
- Clipboard denial falls back to selecting the packet text for manual copy.
- Import errors surface the exact reason in the sync panel status line.

## Testing strategy
Unit tests for checksum/packet/store behavior; property tests for the merge
algebra and ordering; manual end-to-end verification of both apps in a
headless browser (see `TEST-LOG.md`).
