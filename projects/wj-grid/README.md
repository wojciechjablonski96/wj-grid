# wj-grid

## System Overview

The Angular data grid `@wojciechjablonski/grid` (`0.x`); roadmap in
[`docs/analysis/10-wj-grid.md`](../../../docs/analysis/10-wj-grid.md). Source in `src/`, entry
point `src/public-api.ts` (`WjGrid`, `WjGridIntl`, `WJ_GRID_EN`, `WJ_GRID_IT` and the public
types). ng-packagr builds it into `dist/wj-grid` (`ng-package.json`); `theme/material.scss` ships
alongside as a stylesheet.

## Subdirectories & System Boundaries

- [src](./src/README.md): the `WjGrid` component, its feature classes and pure helpers; links to
  the internal [header-menu](./src/features/header-menu/README.md) and
  [column-chooser](./src/features/column-chooser/README.md) contracts.
- `theme/material.scss`: optional Material 3 values for the `--wj-grid-*` properties, in the
  `wj-grid` cascade layer; no code.

## Global Invariants

- The public API is exactly what `src/public-api.ts` exports; internal files can change in any
  release.
- Peers are `@angular/core` and `@angular/common` only; the one dependency is `tslib`.
- The grid never imports from the Rota app.
- Every user-facing string comes from `WjGridIntl` texts (`WJ_GRID_EN`, `WJ_GRID_IT` or the
  consumer's overrides).
- Every shipped style sits in the `wj-grid` cascade layer and reads `--wj-grid-*` properties.

## Global Side Effects

- None at import time. A rendered `WjGrid` writes only its own `sort`, `widths`, `order`,
  `visibility` and `pinning` models, its DOM and live region, and its own popovers and dialog (see
  [src](./src/README.md)).

## System Verification

From `client/`:

- `ng test wj-grid`
- `ng lint wj-grid`
- `npm run build:grid`
