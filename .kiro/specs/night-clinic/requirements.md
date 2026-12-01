# Requirements — Night Clinic

## Introduction
Night Clinic is a triage queue for small clinics running a night shift with
one clinician. It orders waiting patients by transparent red-flag rules,
estimates waits from tonight's real data, and hands over between shifts by
sync packet. It supports queue order only; it does not diagnose.

## Requirements

### Requirement 1 — Privacy-safe intake
**User story:** As a nurse, I want intake to take under a minute without
recording patient identities on a shared device.

#### Acceptance criteria
1. The intake form SHALL collect initials (max 4 characters), main
   complaint, red flags, and an optional note — never a full name.
2. WHEN red flags change THEN the system SHALL preview the computed
   priority and its reasoning before the ticket is added.
3. WHEN a ticket is added THEN it SHALL appear in the queue immediately,
   offline.

### Requirement 2 — Transparent priority rules
**User story:** As a clinician, I want to see exactly why each patient is
ordered as they are, so I can trust or override the queue.

#### Acceptance criteria
1. WHEN any critical red flag (breathing failure, unconsciousness/seizure,
   uncontrolled bleeding) is present THEN priority SHALL be P1.
2. WHEN the summed red-flag weight is ≥5 THEN priority SHALL be P1; 2–4
   SHALL be P2; below 2 SHALL be P3.
3. For any two flag sets where one is a superset of the other, the superset
   SHALL NOT receive a lower priority. *(Property test: monotonicity over
   all 2^11 flag subsets.)*
4. Every computed priority SHALL carry a human-readable reason naming the
   flags or score that produced it. *(Property test: explanations.)*
5. WHEN staff override a priority THEN the system SHALL require a reason
   and record it in the ticket history.

### Requirement 3 — Queue operation
**User story:** As the only clinician on shift, I want one obvious "next"
patient and honest wait information for the room.

#### Acceptance criteria
1. The waiting queue SHALL order by priority, then by arrival time.
2. WHEN a consultation is in progress THEN "Call in" SHALL be disabled for
   waiting tickets until it finishes.
3. WHEN a consultation finishes THEN the outcome (treated / referred /
   observe) SHALL be recorded and the queue SHALL re-estimate waits.
4. Wait estimates SHALL be derived from the median of tonight's completed
   consultation durations and SHALL state that basis; before any completion
   the system SHALL say estimates are not yet available.
5. WHEN a patient leaves unseen THEN the system SHALL record it distinctly
   from a completed consultation.

### Requirement 4 — Shift handover
**User story:** As the outgoing nurse, I want the next shift to inherit the
exact queue, including histories and overrides.

#### Acceptance criteria
1. The app SHALL include the skeleton sync panel for handover packets.
2. WHEN a packet is imported THEN tickets, histories, and overrides SHALL
   merge without duplication.
3. The system SHALL offer a printable handover summary.
4. WHEN data is erased THEN the system SHALL require confirmation.
