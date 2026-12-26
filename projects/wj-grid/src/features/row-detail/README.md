# row-detail

## Overview

What the app shows under a row while the user has it open (#287, `docs/designs/wj-grid-287-row-details.md`).
`WjGridRowDetail` marks the template, `RowDetailToggle` opens and closes, and `RowDetailCell` is on the
cell of an open detail. Which rows are open, and how many above a row, is in `../../grid/row-details.ts`.

## Interface

- `RowDetailToggle` is built with the model `openRowDetails`, which only it writes, and `RowDetailPort`
  (`../../core/contracts/row-detail-port.ts`). A `KeyHandler`: Enter on the label cell or the card,
  before editing. `onMouseDown`, `onClick`: the button. `expanded`, `labelOf`: for the template.

## Invariants

- A detail is no row: `items`, `keys` and `counts` do not have it, so indexes, pages, ranges and the
  selection stay as they are. It is a part of its row, whose `extentOf` in `RowLayout` has both heights.
- The focus on a detail is of the kind `'detail'` (`../../core/logic/detail-navigation.ts`), which
  features that act on cells pass on. What needs the row of the focus reads `rowOfFocus`.

- A grid in a detail is one of its controls. `RowDetailCell` provides `ENCLOSING_DETAIL`
  (`../../core/contracts/enclosing-detail.ts`) to the template: the grid in it has a Tab stop only
  while the detail is entered, and the outer grid parks neither its cells nor what is in them (D8).

## Tests

- `../../grid/row-detail-nested.spec.ts`: a grid in a detail, and one in that.

- `../../grid/row-detail.spec.ts`, on a real grid, `../../grid/row-details.spec.ts`,
  `../../core/logic/detail-navigation.spec.ts`, and the details in `../../grid/row-layout.spec.ts`.
