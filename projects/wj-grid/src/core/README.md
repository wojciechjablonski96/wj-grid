# core

## Overview

The bottom layer of `@wojciechjablonski/grid` (ADR-0007): public types, texts, pure logic, leaf
services, shared styles and the interface types that features see each other through. Nothing
here knows about a feature or about `WjGrid`.

## Interface

- `model/`: the public types (`WjGridColumn`, `WjGridApi`, `WjGridSortKey`) and the sort helpers.
- `i18n/`: `WjGridIntl` and the text sets.
- `logic/`: pure functions (order, pin layout, resize maths, navigation, sorting, visible range,
  dates, placement, `clamp`, widget parking).
- `services/`: `GridAnnouncer`.
- `styles/`: `_menu-tokens.scss`, shared by the header menu and the column chooser.
- `contracts/`: interface types; today `GestureOwner`, `GestureOwnerBase` and `DRAG_THRESHOLD`
  (`gesture-owner.ts`), `KeyHandler` and `KeyOutcome` (`key-handler.ts`), `MenuStatus`
  (`menu-status.ts`).

What each file exports is listed in [src](../README.md).

## Invariants

- A file here imports only from `core/`: its own subfolder with `./`, another with `../`. The
  ESLint rule `no-restricted-imports` (`eslint.config.js`, `files: ['**/src/core/**/*.ts']`)
  reports any path matching `^(\.\./){2,}`, which leaves `core/`, and the package alias
  `@wojciechjablonski/grid`.

## Verification

- Run (from `client/`): `ng lint wj-grid`, `ng test wj-grid --include='**/core/**/*.spec.ts'`
