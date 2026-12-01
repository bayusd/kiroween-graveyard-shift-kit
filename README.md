# Graveyard Shift Kit 🦴

**One lean skeleton for offline field operations — proven by two working apps.**

Floods knock out signal. Rural clinics run all night on one nurse and a paper
book. The Graveyard Shift Kit is a local-first foundation for exactly those
shifts: an append-only event store, honest device-to-device sync packets, and
a night-readable design system. Two complete applications are built on it
unchanged:

| App | What it does |
|---|---|
| 🌊 **[Floodline](apps/floodline/)** | Neighborhood flood board: water levels, blocked roads, unmet needs across a 24-zone ward grid, with acknowledge/resolve workflow and printable situation summaries. |
| 🩺 **[Night Clinic](apps/night-clinic/)** | Triage queue for small clinics: transparent red-flag priority with recorded overrides, wait estimates from tonight's real median, initials-only privacy, shift handover by sync packet. |

**Live demo:** https://bayusd.github.io/kiroween-graveyard-shift-kit/

## Screenshots

| Landing | Floodline |
|---|---|
| ![Landing](docs/screenshots/01-landing.png) | ![Floodline](docs/screenshots/02-floodline-seeded.png) |

| Night Clinic queue | Night Clinic consultation |
|---|---|
| ![Night Clinic queue](docs/screenshots/04-clinic-queue.png) | ![Night Clinic consultation](docs/screenshots/05-clinic-consult.png) |

## Why a skeleton?

Field software fails in predictable ways: it assumes connectivity, loses
data on restart, merges badly, and shows numbers nobody can explain. The
skeleton removes those failure modes once, so each new app only writes its
domain logic:

- **Event-sourced store** — append-only log, pure reducers, deterministic
  ordering (Lamport clock + tiebreaks). History is never overwritten.
- **Sync packets** — `GSK1.<checksum>.<base64url>` text that travels by chat,
  file, or QR. Merging is set union by event id: **commutative and
  idempotent**, proven by property-based tests. Tampered packets are
  rejected before anything merges.
- **Honest UI kit** — sync panel with exact added/duplicate/rejected counts,
  offline indicator that never blocks work, labeled sample data, guarded
  erase, print summaries.
- **Night-shift design system** — ≥44px targets, high contrast, status by
  text + color, readable one-handed at 2 a.m.

## Run it

No build step, no dependencies:

```bash
npm run serve          # python3 -m http.server 4173
# open http://localhost:4173
```

Run the tests (Node ≥ 20):

```bash
npm test               # 15 tests: unit + property-based
```

Try the sync story: open Floodline, load the sample flood, export a packet,
erase the device, import the packet — the board returns exactly. Import it
again: 0 added, all duplicates ignored.

## How Kiro built this

This project was developed spec-first with Kiro. The full trail is committed
in [`.kiro/`](.kiro/):

- **Specs** — three spec folders (`graveyard-shift-kit`, `floodline`,
  `night-clinic`), each with EARS `requirements.md`, `design.md`, and
  `tasks.md`. Universal requirements became property-based tests: merge
  commutativity/idempotence over seeded random logs, and triage monotonicity
  checked exhaustively over all 2¹¹ red-flag subsets.
- **Steering** — product principles (offline is the normal case; no fake
  success), tech rules (zero dependencies; fail-closed packets), and
  structure conventions that keep apps from forking the skeleton.
- **Hooks** — saving the skeleton core or the triage rules automatically
  re-runs the affected test suite; saving spec tasks triggers a
  traceability review.
- **Custom agent** — `field-ops-reviewer` reviews changes for offline
  correctness, honest UI, and 2 a.m. usability against the steering docs.
- **MCP** — `tools/mcp-fieldkit.mjs` exposes packet validation, summarization,
  and merge-preview tools to Kiro during development.

## Repository layout

```
packages/skeleton-core/   the skeleton: core.js, ui.js, base.css, tests
apps/floodline/           app 1
apps/night-clinic/        app 2 (triage.js is pure + exhaustively tested)
tools/mcp-fieldkit.mjs    MCP server for Kiro
docs/architecture.md      design rationale
.kiro/                    specs, steering, hooks, agents, MCP config
```

## Add your own app

1. Copy an app folder under `apps/`.
2. Write a spec in `.kiro/specs/<your-app>/`.
3. Replace the reducer and screens; keep the store, sync panel, and CSS.
4. Turn universal requirements into property tests.

## License

MIT. Built for **Kiroween 2026** (Skeleton Crew category).
