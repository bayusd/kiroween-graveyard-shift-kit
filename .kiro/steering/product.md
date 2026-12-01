# Product steering — Graveyard Shift Kit

## What this is
A lean, local-first skeleton for night-shift field operations, proven by two
working applications: **Floodline** (neighborhood flood board) and
**Night Clinic** (rural clinic triage queue). Built for Kiroween 2026,
Skeleton Crew category.

## Who it serves
- Neighborhood flood coordinators and patrols working through power and
  network outages on low-end Android phones.
- Nurses and clinicians running a night queue alone in a small clinic.
- The next developer who needs offline field software and wants a foundation
  that is small enough to read in one sitting.

## Product principles (non-negotiable)
1. **Offline is the normal case.** Every feature must work with zero network.
   Connectivity may enhance, never gate.
2. **No fake success.** The UI only claims what the event log proves. Sync
   results report exact added/duplicate/rejected counts.
3. **Data stays on the device** unless the user explicitly exports a packet.
   No analytics, no accounts, no silent uploads.
4. **Privacy by minimization.** Night Clinic stores initials, never full
   names. Floodline stores call signs, not identities.
5. **Readable at 2 a.m.** Large touch targets (≥44px), high contrast, status
   understandable at arm's length, works one-handed.
6. **Honest estimates.** Any number shown (wait times, counts) states its
   basis or is not shown.
7. **Clinical judgment wins.** Night Clinic orders a queue; it never
   diagnoses. Overrides are allowed and recorded with a reason.

## Out of scope
- Real-time multi-device collaboration (packets are deliberate, not live).
- Maps with external tiles (schematic grids only; no third-party requests).
- Payments, accounts, cloud storage, push notifications.
