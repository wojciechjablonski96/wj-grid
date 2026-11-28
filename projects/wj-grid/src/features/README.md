# features

## Overview

One folder per interaction of `@wojciechjablonski/grid` (ADR-0007): `focus/` (the active cell
and DOM focus), `tooltip/`, `resizing/`, `reordering/` (move mode and mouse drag),
`sorting/` (the only writer of `sort`), `pinning/` (the pin items of the header menu),
`header-menu/` and `column-chooser/`. Each holds the
class that owns that interaction and, when it has one, its Angular component.

## Interface

- What each class exposes is listed in [src](../README.md); the two features with a component
  have their own contract: [header-menu](./header-menu/README.md),
  [column-chooser](./column-chooser/README.md).

## Invariants

- A feature imports only from `core/` and, with `./`, from its own folder. The ESLint rule
  `no-restricted-imports` (`eslint.config.js`, `files: ['**/src/features/**/*.ts']`) reports
  any path matching `^\.\./(?!\.\./core/)`, which leaves the feature folder for anywhere but
  `core/`, and the package alias `@wojciechjablonski/grid`.
- The rule is at `warn` while features still take `GridContext` from `grid/grid-context.ts`:
  each of those imports is one warning, and the warnings are the list of couplings left.

## Verification

- Run (from `client/`): `ng lint wj-grid`, `ng test wj-grid --include='**/features/**/*.spec.ts'`
