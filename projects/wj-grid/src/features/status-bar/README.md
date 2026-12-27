# status-bar

## Overview

`WjGridStatusBar` (`wj-grid-status-bar.ts`, #292) is a public sibling of the grid: the rows there are,
the rows selected, and what the marked cells add up to.

## Interface

- Selector `wj-grid-status-bar`. Inputs `for` (required, a template reference to a `wj-grid`) and `label`.
- Finds the grid's `StatusPort` (`../../core/contracts/status-port.ts`) with `gridPortsOf`. `GridStatus`
  (`../../grid/grid-status.ts`) is the grid's side.

## Invariants

- The numbers are added up 100 ms after the last change of the marked cells (D6); until then the last ones
  stay. Those shown follow the columns and their values. Without marked cells, or with another grid in `for`, they go at once.
- The bar is no live region (D5). While one is bound the grid adds the sum to what it says of the range.
- It writes nothing of the grid.

## Side Effects

- One timer while numbers wait, cleared with the bar.
- A warning in development when `for` is not a grid.

## Verification

- `src/grid/status-bar.spec.ts`, on a real grid; `src/core/logic/marked-totals.spec.ts` for the numbers.
