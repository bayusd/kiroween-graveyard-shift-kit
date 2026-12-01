# Tech steering — Graveyard Shift Kit

## Stack
- Plain ES modules in the browser. **No build step, no framework, no CDN.**
  The repo must run by opening a static file server in the root.
- Node ≥ 20 for tests (`node --test`). Zero runtime dependencies; the only
  dev-time tool is Node itself.
- Hosting: GitHub Pages (static). Any static host works identically.

## Architecture rules
- `packages/skeleton-core/` is the shared skeleton. Apps must not fork it.
  If an app needs new shared behavior, extend the core and add tests.
- State is event-sourced: append-only log + pure reducers. Never mutate a
  stored event; record corrections as new events.
- Merge semantics are set union by event id. Any change must preserve
  commutativity and idempotence, proven by the property tests.
- Sync packets are `GSK1.<checksum>.<base64url>` text. Decoding must fail
  closed: bad prefix, bad checksum, or wrong app imports nothing.
- Ordering uses a Lamport clock with wall-time and id tiebreaks so every
  device derives identical order from the same event set.
- All user text rendered into HTML passes through `escapeHtml`.
- No external requests at runtime: no fonts, tiles, analytics, or APIs.

## Testing rules
- Every requirement in `.kiro/specs/*/requirements.md` that states a
  universal property gets a property-based test.
- `npm test` must pass before any commit. The PostFileSave hook runs the
  affected test file automatically during Kiro sessions.
- New domain logic goes in a dependency-free module (like `triage.js`) so it
  is testable in Node without a DOM.

## Accessibility rules
- Interactive targets ≥ 44px; focus outlines always visible.
- Color is never the only signal: severity also appears as text badges.
- Forms work with keyboard only; live regions announce sync results.
