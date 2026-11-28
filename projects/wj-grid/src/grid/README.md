# grid

## Overview

The top layer of `@wojciechjablonski/grid` (ADR-0007): the `WjGrid` component (`wj-grid.ts`,
`.html`, `.scss`), the `GridContext` it hands to features (`grid-context.ts`), and the DOM specs
of the whole grid with their helpers (`testing/grid-dom.ts`, spec-only).

## Interface

- `WjGrid` is exported from `../public-api.ts`; its inputs, models and outputs are listed in
  [src](../README.md).

## Invariants

- A file here may import from `core/` and from `features/`; the layer import rule has no block
  for `grid/`.
- The DOM specs import the grid only through `@wojciechjablonski/grid`, so moving a file never
  changes them.
- `testing/` is excluded from the library build (`tsconfig.lib.json`).

## Verification

- Run (from `client/`): `ng test wj-grid --include='**/grid/**/*.spec.ts'`
