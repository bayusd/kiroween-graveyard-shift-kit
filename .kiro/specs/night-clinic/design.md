# Design — Night Clinic

## Overview
Night Clinic adds a triage reducer, a pure priority-rules module, and three
screens (intake, now-seeing, queue) to the skeleton.

## Domain model

Events:
- `ticket.created` — `{id, initials, complaint, flags, priority, why, note, sample}`
- `ticket.started` — `{id}`
- `ticket.finished` — `{id, outcome}` (treated / referred / observe)
- `ticket.override` — `{id, priority, reason}`
- `ticket.left` — `{id}`

Reducer state: `Map<ticketId, ticket>` with `status`
(waiting → in-consult → done, or left) and an append-only history.

## Priority rules (`triage.js`)
Weighted red flags, deliberately short (11 flags) so intake stays under a
minute. Critical flags (breathing, unconsciousness, bleeding) force P1.
Otherwise score ≥5 → P1, 2–4 → P2, else P3. The module is dependency-free
and exhaustively property-tested: monotonicity is checked over **all**
2^11 = 2048 flag subsets, so no combination can deprioritize a sicker
patient by adding a flag.

## Wait estimation
Estimates use the **median** (not mean) of tonight's completed consultation
durations, multiplied by queue position. Median resists distortion from one
very long emergency. The UI always states the basis ("based on N finished
consults") and shows no number before the first completion — an honest
"not yet available" beats a fabricated estimate.

## Key decisions
- **Initials only.** A shared night-shift device must not become a patient
  registry. Initials + complaint are enough to call the right person.
- **Overrides require reasons.** Clinical judgment always wins, but the
  reason becomes part of the record the next shift inherits.
- **One consultation at a time.** The reducer and UI both enforce it;
  "Call in" disables while the room is occupied.
- **Rules live outside the UI** so clinicians can review `triage.js`
  without reading DOM code, and tests run in Node.

## Error handling
- Overrides with an invalid priority or empty reason are refused with a
  specific message.
- Unknown flag ids in imported packets are ignored, never fatal.

## Testing strategy
Exhaustive property tests for the rules; skeleton tests for sync safety;
headless-browser end-to-end: seed a night, call in the P1, finish, verify
estimates appear, export handover packet, wipe, import, verify restoration.
