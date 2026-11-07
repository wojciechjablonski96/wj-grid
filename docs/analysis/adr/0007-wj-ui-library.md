# ADR-0007 Component library `@wj/ui` in the monorepo

Status: accepted
Date: 2026-11-05

## Context

The client has no data grid: the members list is the only `mat-table`, the other tables are hand-written
`<table>`s, and each one re-solves sticky headers, sorting and the phone layout. The author also wants an
event calendar (month, week, day, agenda, with drag and drop) and to reuse both in later projects.
ADR-0005 rules out third-party calendar libraries and a second component library for Rota; this is
neither: it is our own code, on the same foundations.

## Decision

- A library `@wj/ui` (folder `client/projects/wj-ui`, selector prefix `wj-`) in the monorepo. It is
  extracted into its own repository when its API is stable; until then Rota consumes it through a
  TypeScript path to its source, so there is nothing to build or publish first.
- First components: `wj-data-grid` (on the CDK table, in-memory and remote data sources) and
  `wj-calendar` (month, week, day, agenda; drag and drop with a keyboard alternative). Each lives in
  a secondary entry point (`@wj/ui/data-grid`, `@wj/ui/calendar`) once it exists.
- Rules:
  - Material 3 only: `--mat-sys-*` tokens, never literal colours, sizes or fonts; light and dark
    come from the tokens.
  - Peer dependencies are Angular, the CDK, Material and `@angular/aria`; nothing else, no date
    library (`Date`, ISO strings and `Intl`).
  - No import from `projects/rota`. Anything the library needs from the app is an input, a
    provider or a content slot.
  - No text of its own: labels come from `WjIntl`, with English defaults, that the app overrides
    (like `MatPaginatorIntl`). `provideWjUi()` is optional and sets the first day of the week.
  - The same client conventions as the app (`client-conventions`): rem, `em` in media queries,
    one class per file, standalone components, signals, `OnPush`.
  - WCAG 2.2 AA, 48 px touch targets, no information by colour alone, usable at 360 px.
- Rota's own schedule views stay in the app: the roster (people × days) is a planning grid, not a
  calendar, and a shift is a code on a day, not an event on a time axis (ADR-0005).

## Consequences

- Rota adopts the grid for the members list; the month view may adopt the calendar later. The week
  and day views have no use in Rota today and are for the projects to come.
- Lint, Stylelint and the pre-commit hook cover `projects/wj-ui` like `projects/rota`.
- A public API to keep stable and test on its own: each component has its own specs and a
  demonstration on `/dev/patterns`.
