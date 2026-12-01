# Requirements — Floodline

## Introduction
Floodline is a neighborhood flood board built on the Graveyard Shift Kit
skeleton. It tracks field reports across a 24-zone ward grid during the
hours when power and mobile networks fail.

## Requirements

### Requirement 1 — Field reports
**User story:** As a patrol member, I want to record what I see in under a
minute, so reporting never competes with helping.

#### Acceptance criteria
1. WHEN a report is submitted THEN the system SHALL store zone, kind,
   severity, note, reporter call sign, and timestamp as an event.
2. WHEN the kind is "water level" THEN the system SHALL require a depth in
   centimeters and refuse the report without one.
3. WHEN a report is added THEN the board and zone map SHALL update without
   a page reload or network request.

### Requirement 2 — Zone situation map
**User story:** As a coordinator, I want the whole ward's condition at a
glance, so I can send help where it matters.

#### Acceptance criteria
1. The system SHALL render all 24 zones colored by the worst open severity
   in each zone, with the latest water depth where known.
2. WHEN a zone is tapped THEN the board SHALL filter to that zone; tapping
   again SHALL clear the filter.
3. WHEN a report is resolved THEN its zone SHALL stop counting it toward
   severity and open counts.

### Requirement 3 — Response workflow
**User story:** As a coordinator, I want reports acknowledged and resolved
with a visible history, so nothing falls between two teams.

#### Acceptance criteria
1. WHEN a report is acknowledged THEN the system SHALL record who
   acknowledged it and show that state on the board.
2. WHEN a report is resolved THEN the system SHALL record who resolved it
   and keep it visible under the Resolved filter.
3. WHEN a resolved report is reopened THEN it SHALL return to the open
   board with its full history intact.
4. The board SHALL offer Open, Unmet needs, Critical, Resolved, and All
   filters; "Unmet needs" SHALL include only open need-type reports.

### Requirement 4 — Situation summary
**User story:** As a coordinator at a post with a printer, I want a paper
summary, so the board survives a dead phone battery.

#### Acceptance criteria
1. The system SHALL show live counts of open reports, critical reports,
   unmet needs, and affected zones.
2. WHEN the user prints THEN the system SHALL produce a clean summary
   without interactive controls.

### Requirement 5 — Sync and sample data
**User story:** As a new coordinator, I want to learn the board safely and
merge patrol phones without a server.

#### Acceptance criteria
1. The app SHALL include the skeleton sync panel (export/copy/download/
   import) with honest merge counts.
2. WHEN sample data is loaded THEN every sample report SHALL be labeled
   "sample data".
3. WHEN data is erased THEN the system SHALL require confirmation.
