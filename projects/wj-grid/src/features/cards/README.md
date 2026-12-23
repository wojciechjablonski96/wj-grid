# cards

## Overview

The card layout's part of the public API (#328,
[design](../../../../../../docs/designs/wj-grid-328-card-layout.md)): `WjGridCard`
(`wj-grid-card.ts`), the directive that marks the template of one card, and `CardText`
(`card-text.ts`), the internal pipe that makes the `text` function of its context.

## Interface

- `ng-template[wjGridCard]`, declared inside `<wj-grid>`; the grid reads `template`.
- `[wjGridCard]` optionally takes the rows (an array or a `Signal`), only for the type of `let-row`.
- The template's context is `WjGridCardContext<T>` (`../../core/model/wj-grid-card.ts`).

## Invariants

- The directive holds the template, and never reads its rows: when the grid shows cards, and how they take
  focus, belong to `WjGrid` and `GridFocus`.
- `ngTemplateContextGuard` only types the template's variables; it checks nothing at run time.
  Angular cannot infer the row's type from the grid around the template: without the rows,
  `let-row` is `any` (D4 of the design).
- `CardText` is pure, so a card keeps the same `text` function until its row or the columns change.

## Side Effects

- None.

## Verification

- `wj-grid-card.spec.ts`, `card-text.spec.ts`
- The DOM specs `../../grid/wj-grid-cards*.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/features/cards/**/*.spec.ts'`
