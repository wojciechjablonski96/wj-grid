# features

## Overview

One folder per interaction of `@wojciechjablonski/grid-angular` (ADR-0007): `focus/` (the active cell
and DOM focus), `tooltip/`, `resizing/`, `reordering/` (move mode and mouse drag),
`sorting/` (the only writer of `sort`), `filtering/` (the user's filters, #273, and the search, #274), `cell-selection/` (the cells the user marks, #276), `selection/` (the rows the user selects,
#275), `editing/` (one cell in a control, #279), `validation/` (the errors the app tells, #280), `history/` (undo and redo, #281), `row-grouping/` (rows in groups, #285), `content-gap/` (the rest of what a server gives in blocks, #785), `row-moving/` (rows the user moves, #289), `tree/` (rows that open and close, #286), `row-detail/` (what the app shows under a row, #287), `full-width-row/` (rows that are one cell, #288), `collapsing/` (the toggle of a collapsible column
group), `pinning/` (the pin items of the header menu), `menu/` (the menus of headers and of cells, #265 and #278), `column-chooser/`,
`pagination/` (`WjGridPaginator`, the public sibling component that pages the rows, #269), `side-panel/` (`WjGridSidePanel`, the columns and the filters in view, #292), `status-bar/` (`WjGridStatusBar`, another
sibling, #292), `find/` (`WjGridFind`, another sibling, which marks a text and goes to its matches, #882), `notes/`
(`WjGridNotes`, another sibling, which shows notes on the cells and writes them, #892), `calculated-columns/` (`WjGridCalculatedColumns`, another sibling, which makes the columns that people calculate, #886), `formulas/` (`WjGridFormulas`, another sibling, which calculates the formulas in cells, #887), `pivot/` (`WjGridPivotPanel`, another sibling, which makes the columns of a pivot, #888), `sparkline/` (`WjGridSparkline`, a small chart for a cell or a page, #890), `chart/` (`WjGridChart`, another sibling, which draws the marked cells, #891) and
`cards/` (the template of the card layout, #328). Each holds the class that owns that interaction
and, when it has one, its Angular component.

## Interface

- Each folder has a README with its port, what it owns, its invariants and its side effects:
  [focus](./focus/README.md), [tooltip](./tooltip/README.md), [sorting](./sorting/README.md),
  [cell-selection](./cell-selection/README.md), [editing](./editing/README.md), [validation](./validation/README.md), [history](./history/README.md), [filtering](./filtering/README.md), [selection](./selection/README.md),
  [row-grouping](./row-grouping/README.md), [content-gap](./content-gap/README.md), [row-moving](./row-moving/README.md), [tree](./tree/README.md), [row-detail](./row-detail/README.md), [full-width-row](./full-width-row/README.md), [collapsing](./collapsing/README.md), [resizing](./resizing/README.md), [reordering](./reordering/README.md),
  [pinning](./pinning/README.md), [menu](./menu/README.md),
  [column-chooser](./column-chooser/README.md), [pagination](./pagination/README.md), [status-bar](./status-bar/README.md), [find](./find/README.md), [notes](./notes/README.md), [calculated-columns](./calculated-columns/README.md), [formulas](./formulas/README.md), [pivot](./pivot/README.md), [sparkline](./sparkline/README.md), [chart](./chart/README.md), [side-panel](./side-panel/README.md),
  [cards](./cards/README.md).

## Invariants

- A feature imports only from `core/` and, with `./`, from its own folder. The ESLint rule
  `no-restricted-imports` (`eslint.config.js`, `files: ['**/src/features/**/*.ts']`) reports
  any path matching `^\.\./(?!\.\./core/)`, which leaves the feature folder for anywhere but
  `core/`, and the package alias `@wojciechjablonski/grid-angular`.
- The rule is at `error`, in the pre-commit hook too. A feature reaches the grid only through
  its port (`core/contracts/*-port.ts`), which the component builds.

## Side Effects

- Listed in each folder's README. A feature writes only the state it owns, and other state only
  through the commands its port gives it.

## Verification

- Run: `ng lint wj-grid`, `ng test wj-grid --include='**/features/**/*.spec.ts'`
