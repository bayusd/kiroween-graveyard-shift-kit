# Design — Floodline

## Overview
Floodline adds one reducer and three screens (report form, zone map, board)
to the skeleton. All persistence, sync, and UI chrome are inherited.

## Domain model

Events:
- `report.created` — `{id, zone, kind, severity, waterCm, note, reporter, sample}`
- `report.acknowledged` — `{id, by}`
- `report.resolved` — `{id, by, note}`
- `report.reopened` — `{id, by}`

Reducer state: `Map<reportId, report>` where each report carries `status`
(open → acknowledged → resolved, reopenable) and an append-only `history`
rendered on the board. Because the skeleton orders events deterministically,
a resolution can never be applied before its creation.

Derived views (computed per render, never stored):
- Zone summary: worst open severity + latest water depth + open count.
- Filters: open / unmet needs (open need-kinds) / critical / resolved / all,
  composable with the selected zone.
- Headline stats: open, critical, unmet needs, affected zones.

## Key decisions
- **Schematic grid instead of a map.** External tiles fail offline and leak
  location queries. A 24-zone ward grid matches how neighborhood units
  (RT/RW) already divide responsibility.
- **Severity is reported, not computed.** Field judgment beats formulas;
  the board surfaces it faithfully and lets coordinators act.
- **Water depth is structured data**, not buried in notes, so the zone map
  can show the latest reading per zone.
- **Sample data is a labeled event stream**, exercising the same reducer as
  real reports — the demo cannot drift from production behavior.

## Error handling
- Water reports without a depth are refused with a specific message.
- Sync errors come from the skeleton and are shown verbatim in the panel.

## Testing strategy
Skeleton property tests cover merge/order safety. Floodline behavior is
verified end-to-end in a headless browser: seed the sample flood, add a
report, acknowledge, resolve, export a packet, wipe, import, and confirm
the board is restored (see `TEST-LOG.md`).
