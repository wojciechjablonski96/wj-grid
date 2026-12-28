# ADR-0007 The data grid is a library of its own

Status: accepted
Date: 2026-11-05
Amended: 2026-11-07 (#251): the data grid is its own open-source package.
Amended: 2026-11-10 (#299): alternatives considered for the grid.
Amended: 2026-11-10 (#258): the grid is laid out with flex rows, not CSS Grid; what the spike proved about focus.
Amended: 2026-12-27 (#298): the grid is extracted into this repository, with its history and issues.
Amended: 2026-12-28 (#700): only what is about the grid is kept. The decision was first taken inside
a private app, for its other components too.

## Context

An app with many tables solves sticky headers, sorting and the phone layout again in each one. The
author wants one grid for all of them, to use in later projects too.

## Decision

- `wj-grid` is a full-featured data grid, built in phases (see [10-wj-grid.md](../10-wj-grid.md)).
  It is a package of its own, open source, published as `@wojciechjablonski/grid-angular` and
  developed in the project `projects/wj-grid`.
- It is laid out with flex rows and ARIA roles and has a virtual scroller of its own, not the CDK
  table. That it is published as open source is a requirement for the roadmap: standalone, small
  public surface, few dependencies.
- It does not require Angular Material: it styles itself with `--wj-grid-*` properties and ships a
  Material 3 theme file for the apps that want it.
- Rules:
  - Peer dependencies are Angular's `core` and `common`; nothing else, no date library (`Date`,
    ISO strings and `Intl`).
  - No import from an app. Anything the library needs from the app is an input, a provider or a
    content slot.
  - No text of its own: labels come from `WjGridIntl`, with English defaults, that the app
    overrides.
  - The client conventions (`client-conventions`): rem, `em` in media queries, one class per file,
    standalone components, signals, `OnPush`.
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

## Alternatives considered

The grid is an open-source project in its own right, so the question is why another Angular data
grid should exist.

- **A headless engine.** It covers the data model: sorting, filtering, grouping, pagination,
  expanding rows, selection and the state of column sizing, pinning and visibility. It does not
  cover rendering, virtual scrolling, the ARIA grid focus model and keyboard navigation, editing,
  clipboard, theming, texts or the phone layout, which are the bulk of the work and the reason the
  grid exists. Adopting it would save the logic of the later phases, the simplest and best
  documented part, while the public column API and `WjGridState` would take the shape of its model
  and the package would gain a dependency. Rejected: the grid's value is a complete,
  Angular-native component with its own API, not a skin over a headless engine.
- **A commercial grid.** Complete, but with some of the features in a paid edition, and it would be
  a dependency to wrap, not a project to publish. Rejected.
- **CDK table / `mat-table`.** No virtual scrolling of rows built in, a table layout that rules
  out column virtualisation, spanning and pinned rows (see the spike above), and it ties the grid
  to the CDK. Rejected.

What `wj-grid` offers over these: a ready-to-use grid rather than a headless engine, every feature
free, accessibility (WAI-ARIA grid, WCAG 2.2 AA) and translatable texts (`WjGridIntl`) as part of
the contract, styling through its own tokens with a Material 3 theme file but no dependency on
Material, and a declarative, signal-based API with serialisable state.

## Consequences

- Lint, Stylelint and the pre-commit hook cover `projects/wj-grid`.
- A public API to keep stable and test on its own: the grid has its own specs, and each feature an
  example in its documentation (#297).
