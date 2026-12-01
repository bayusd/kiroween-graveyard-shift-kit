# Architecture — Graveyard Shift Kit

## Problem
Night-shift field work (flood response, rural clinics) happens where
connectivity is unreliable, devices are cheap, and users are tired. Most
software assumes the opposite. The kit inverts the defaults: offline first,
sync by hand-carried packets, and interfaces designed for 2 a.m.

## Core model

### Events, not records
Every action is an immutable event:

```json
{ "id": "…", "lamport": 12, "ts": 1764633600000, "actor": "device-…",
  "type": "report.resolved", "data": { "id": "…", "by": "RT 04" } }
```

Current state is a pure fold (`reducer`) over the sorted log. Corrections are
new events, so history — who reported, who acknowledged, who resolved — is
always available to the UI and to the next shift.

### Deterministic order
Events sort by `(lamport, ts, id)`. The Lamport clock preserves causality
across devices (a resolution sorts after its report even if the resolving
phone's wall clock is wrong); the tiebreaks make the order total and
identical on every device holding the same event set.

### Merge algebra
Merge is set union keyed by event id. It is therefore commutative,
associative, and idempotent — properties proven by seeded property tests
rather than asserted. There is no conflict-resolution UI because there are
no write conflicts at the log level; domain reducers interpret the ordered
history (for example, a later `report.resolved` wins over an earlier
`report.acknowledged` by construction).

### Sync packets
```
GSK1.<fnv1a-checksum>.<base64url(JSON {v, app, exportedAt, events})>
```
Text is the transport: chat messages, files, QR codes, USB sticks. Decoding
fails closed — wrong prefix, checksum mismatch, malformed JSON, unsupported
version, or wrong app all import nothing and explain why. FNV-1a detects
corruption; packets are operational data the sender chose to share, not a
security boundary, so a cryptographic MAC would add key-management burden
without a matching threat model. (Deployments needing authenticity can sign
packets out-of-band; the format leaves room for a `GSK2` with signatures.)

### Persistence
`localStorage` per app namespace. The store interface accepts any
localStorage-compatible object, which is how Node tests exercise the real
store without a DOM. Parse failures degrade to an empty log instead of
crashing the shift.

## The two proofs

**Floodline** stresses the skeleton with many writers (patrols), spatial
aggregation (zone severity = worst open report), and a lifecycle workflow
(open → acknowledged → resolved → reopened). Its reducer is ~60 lines.

**Night Clinic** stresses it with strict ordering semantics (priority then
arrival), derived statistics (median consultation duration), and a safety
rule that must never invert: adding a red flag can never lower priority.
That rule lives in a pure module and is verified over all 2048 flag subsets.

The two domains share nothing except the skeleton — which is the point.
Everything they have in common (persistence, ordering, merge, packets, sync
UI, design system, print) is inherited; everything different is a reducer
and screens.

## What the skeleton deliberately omits
- **Real-time collaboration.** Packets are deliberate handoffs, matching how
  field teams actually meet and exchange data.
- **Accounts and servers.** Identity is a device call sign; trust comes from
  the team's existing social structure, not from infrastructure that can be
  down.
- **External maps and fonts.** Zero runtime requests keeps the apps working
  in airplane mode and keeps patient/field data on the device.

## Failure modes considered
| Failure | Behavior |
|---|---|
| Packet truncated in chat | Checksum/decode error, nothing imported, clear message |
| Packet imported twice | 0 added, duplicates counted and reported |
| Packet from the other app | Refused, owning app named |
| Phone clock wrong | Lamport order still causal; ages may skew, order does not |
| Storage corrupted | Store falls back to empty log; packet import restores |
| One very long consultation | Median-based estimates resist distortion |
| Override without reason | Refused; overrides must be accountable |
