# Structure steering — Graveyard Shift Kit

```
.
├── index.html                  # Landing page linking both apps
├── packages/
│   └── skeleton-core/          # THE SKELETON — shared, app-agnostic
│       ├── core.js             # Event store, merge, sync packets, checksums
│       ├── core.test.mjs       # Unit + property-based tests
│       ├── ui.js               # Toast, offline pill, sync panel, stat cards
│       └── base.css            # Night-shift design system
├── apps/
│   ├── floodline/              # App 1: neighborhood flood board
│   │   ├── index.html
│   │   ├── app.js              # Domain reducer + screens
│   │   └── styles.css          # App-specific styles only
│   └── night-clinic/           # App 2: clinic triage queue
│       ├── index.html
│       ├── app.js
│       ├── triage.js           # Pure, testable priority rules
│       ├── triage.test.mjs
│       └── styles.css
├── tools/
│   └── mcp-fieldkit.mjs        # MCP server exposing packet tools to Kiro
├── docs/
│   └── architecture.md
└── .kiro/                      # Specs, steering, hooks, agents (committed)
    ├── specs/
    │   ├── graveyard-shift-kit/
    │   ├── floodline/
    │   └── night-clinic/
    ├── steering/
    ├── hooks/
    ├── agents/
    └── settings/mcp.json
```

## Conventions
- A new app = one folder under `apps/` + one spec under `.kiro/specs/`.
  It imports the skeleton; it never copies it.
- App-specific CSS stays in the app folder; shared components go to
  `base.css` only when a second app needs them.
- Event types are namespaced strings: `report.created`, `ticket.finished`.
- File names are kebab-case. Spec folders match app folder names.
