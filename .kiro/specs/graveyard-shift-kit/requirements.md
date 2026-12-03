# Requirements — Graveyard Shift Kit skeleton

## Introduction
The skeleton provides every field-operations app with an offline event
store, safe device-to-device sync, and a shared night-shift UI. These
requirements are written in EARS notation; universal statements map to
property-based tests in `packages/skeleton-core/core.test.mjs`.

## Requirements

### Requirement 1 — Offline event capture
**User story:** As a field worker with no signal, I want every action saved
on my device immediately, so that nothing is lost when the network is down.

#### Acceptance criteria
1. WHEN the user performs an action THEN the system SHALL append an event to
   the local log and persist it before confirming success in the UI.
2. WHEN the app restarts THEN the system SHALL restore the full event log
   and derive identical state.
3. The system SHALL make zero network requests for core functionality.

### Requirement 2 — Deterministic state derivation
**User story:** As a coordinator merging logs from many devices, I want the
same event set to always produce the same state, so boards agree.

#### Acceptance criteria
1. WHEN events are sorted THEN the system SHALL order by Lamport clock, then
   wall time, then event id, independent of arrival order. *(Property test:
   deterministic ordering.)*
2. WHEN a device imports foreign events THEN its Lamport clock SHALL advance
   past every imported clock value. *(Test: clock never goes backwards.)*

### Requirement 3 — Safe sync packets
**User story:** As a worker handing data to a coordinator by chat message, I
want corrupted packets rejected loudly, so bad data never enters the board.

#### Acceptance criteria
1. WHEN a packet is exported THEN it SHALL carry a checksum over its payload.
2. WHEN a packet's checksum does not match THEN the system SHALL import
   nothing and explain the failure. *(Test: tampered packets rejected.)*
3. WHEN a packet belongs to a different app THEN the system SHALL refuse it
   and name the owning app. *(Test: cross-app refusal.)*
4. WHEN a valid packet is imported THEN the system SHALL report exact counts
   of added, duplicate, and rejected events.

### Requirement 6 — Packet versioning and forward compatibility
**User story:** As a developer extending the sync format, I want a versioned
packet scheme so future format changes do not silently corrupt existing data.

#### Acceptance criteria
1. WHEN a GSK2 packet is exported THEN it SHALL use the prefix `GSK2.` and
   carry a `sig` field in the payload body set to `null` as a placeholder.
   *(Test: GSK2 round-trip preserves `sig: null`.)*
2. WHEN a GSK1 decoder receives a GSK2 packet THEN it SHALL fail closed with
   a clear error naming the unrecognised prefix. *(Property: old clients
   reject new packets gracefully without partial import.)*
3. WHEN `decodePacket` receives a GSK2 packet THEN it SHALL return the
   payload including `sig`, after verifying the checksum. *(Test: GSK2
   decode returns sig field.)*
4. WHEN a packet carries an unknown prefix (neither GSK1 nor GSK2) THEN the
   system SHALL throw and import nothing. *(Test: unknown prefix rejected.)*
5. WHEN a GSK2 packet's checksum does not match THEN the system SHALL import
   nothing and explain the failure. *(Test: tampered GSK2 packets rejected.)*

### Requirement 4 — Merge algebra
**User story:** As a coordinator receiving packets in any order, possibly
twice, I want merging to be safe by construction.

#### Acceptance criteria
1. For any two event logs A and B, merging A into B SHALL yield the same
   event set as merging B into A. *(Property test: commutativity.)*
2. For any event log A, merging A into itself SHALL add zero events.
   *(Property test: idempotence.)*
3. WHEN an incoming event is malformed THEN the system SHALL count it as
   rejected and continue with the valid remainder.

### Requirement 5 — Shared night-shift UI
**User story:** As a tired user on a cheap phone, I want every app on the
skeleton to behave the same way at 2 a.m.

#### Acceptance criteria
1. The system SHALL provide a sync panel with export, copy, download, and
   import (paste or file) in every app.
2. The system SHALL show an online/offline indicator that never blocks work.
3. Interactive targets SHALL be at least 44px; status SHALL never be
   conveyed by color alone.
4. WHEN sample data is loaded THEN it SHALL be visibly labeled as sample.
5. WHEN the user erases data THEN the system SHALL require confirmation and
   remove only that app's local log.
