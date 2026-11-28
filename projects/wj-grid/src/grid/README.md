# grid

## Overview

The top layer of `@wojciechjablonski/grid` (ADR-0007): the `WjGrid` component (`wj-grid.ts`,
`.html`, `.scss`), the `GridContext` it hands to features (`grid-context.ts`), `ClickGate`
(`click-gate.ts`: whether the click that ends a press may sort), `GestureList` (`gestures.ts`:
which gesture owner runs, and the one exit), `KeyRouter` (`key-router.ts`: where a key goes),
`ColumnModel` (`column-model.ts`: the columns as shown, and the only writer of the four
column models) and `RowModel` (`row-model.ts`: the rows as shown and the sort state), each
with its unit spec; `warnInDevMode` (`dev-warnings.ts`); and the DOM specs of the whole grid
with their helpers (`testing/grid-dom.ts`, spec-only).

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
