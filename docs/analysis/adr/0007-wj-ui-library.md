# ADR-0007 Component library `@wj/ui` in the monorepo

Status: accepted
Date: 2026-11-05
Amended: 2026-11-07 (#251): the data grid is its own open-source package, not part of `@wj/ui`.
Amended: 2026-11-10 (#299): alternatives considered for the grid (TanStack Table, AG Grid, CDK table).
Amended: 2026-11-10 (#258): the grid is laid out with flex rows, not CSS Grid; what the spike proved about focus.
Amended: 2026-12-27 (#298): the grid is extracted into this repository, with its history and issues.

This is a copy of the decision as taken in Rota, where `@wj/ui` and ADR-0005 are: here it holds for
`wj-grid` only, and paths under `client/` are Rota's.

## Context

The client has no data grid: the members list is the only `mat-table`, the other tables are hand-written
`<table>`s, and each one re-solves sticky headers, sorting and the phone layout. The author also wants an
event calendar (month, week, day, agenda, with drag and drop) and to reuse both in later projects.
ADR-0005 rules out third-party calendar libraries and a second component library for Rota; this is
neither: it is our own code, on the same foundations.

## Decision

- A library `@wj/ui` (folder `client/projects/wj-ui`, selector prefix `wj-`) in the monorepo, for
  the components shared by Rota and the projects to come, the calendar first. It is extracted into
  its own repository when its API is stable; until then Rota consumes it through a TypeScript
  path to its source, so there is nothing to build or publish first. The data grid is not part
  of it, see below.
- First components: `wj-grid` (a full-featured data grid, built in phases: see
  [10-wj-grid.md](../10-wj-grid.md)) and `wj-calendar` (month, week, day, agenda; drag and drop
  with a keyboard alternative). `wj-calendar` lives in a secondary entry point
  (`@wj/ui/calendar`) once it exists; `wj-grid` is a package of its own, open source and
  published as `@wojciechjablonski/grid-angular` (see the roadmap), developed in its own project
  `projects/wj-grid`.
- `wj-grid` is laid out with flex rows and ARIA roles and has a virtual scroller of its own, not
  the CDK table; it is meant to be published as open source, which the roadmap treats as a
  requirement (standalone, small public surface, few dependencies).
- `wj-grid` does not require Angular Material: it styles itself with `--wj-grid-*` properties and
  ships a Material 3 theme file that Rota loads. It does not depend on `@wj/ui` either, so it has
  its own texts service (`WjGridIntl`, English defaults); the rules below on Material, peer
  dependencies and `WjIntl` apply to the other components of `@wj/ui`, not to the grid. The
  grid keeps the other rules (no import from the app, client conventions, accessibility).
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
- Spike on the grid's base (#253, `docs/analysis/spikes/wj-grid-base`): on 50 000 rows × 30
  columns, CSS Grid with ARIA roles and an own scroller and a windowed native table both meet
  the performance bars with a wide margin (about 117 fps, first paint 20–30 ms, sort 24–160 ms),
  so speed does not decide. The own layout is kept for what a windowed table cannot do: variable
  row heights, column virtualisation, spanning, pinned rows and a grid focus model that survives
  row recycling (the prototype keeps focus and roving `tabindex` over a fixed pool of reused row
  nodes). Decision confirmed. The Angular implementation does not reuse nodes (`@for` creates and
  destroys them), so it keeps focus another way: the focused row is always rendered, in the same
  list as the visible rows (#258, `10-wj-grid.md` "Focus model").
- Rota's own schedule views stay in the app: the roster (people × days) is a planning grid, not a
  calendar, and a shift is a code on a day, not an event on a time axis (ADR-0005).

## Alternatives considered

The grid is an open-source project in its own right, so the question is not only what Rota needs
but why another Angular data grid should exist.

- **TanStack Table** (headless, MIT, no dependencies, an Angular adapter on signals). It covers the
  data model: sorting, filtering, grouping, pagination, expanding rows, selection and the state of
  column sizing, pinning and visibility. It does not cover rendering, virtual scrolling (a separate
  package), the ARIA grid focus model and keyboard navigation, editing, clipboard, theming, texts
  or the phone layout, which are the bulk of the work and the reason the grid exists. Adopting it
  would save the logic of the later phases, the simplest and best documented part, while the
  public column API and `WjGridState` would take the shape of its model and the package would gain
  a dependency. Rejected: the grid's value is a complete, Angular-native component with its own
  API, not a skin over a headless engine.
- **AG Grid.** A complete grid, but grouping, master/detail, clipboard and export are in the
  commercial edition, and it is a framework-agnostic core with an Angular wrapper; it would be a
  dependency to wrap, not a project to publish. Rejected.
- **CDK table / `mat-table`.** No virtual scrolling of rows built in, a table layout that rules
  out column virtualisation, spanning and pinned rows (see the spike above), and it ties the grid
  to the CDK. Rejected.

What `wj-grid` offers over these: a ready-to-use grid rather than a headless engine, every feature
free, accessibility (WAI-ARIA grid, WCAG 2.2 AA) and translatable texts (`WjGridIntl`) as part of
the contract, styling through its own tokens with a Material 3 theme file but no dependency on
Material, and a declarative, signal-based API with serialisable state.

## Consequences

- Rota adopts the grid for the members list; the month view may adopt the calendar later. The week
  and day views have no use in Rota today and are for the projects to come.
- Lint, Stylelint and the pre-commit hook cover `projects/wj-ui` and `projects/wj-grid` like
  `projects/rota`.
- A public API to keep stable and test on its own: each component has its own specs and a
  demonstration on `/dev/patterns`, or for the grid an example in its documentation (#297).
