# full-width-row

## Overview

`WjGridFullWidthRow` marks the template of the rows that are one cell as wide as the grid (#288,
`docs/designs/wj-grid-288-spanning.md`, D9 to D12). Which rows those are is in
`../../grid/full-width-rows.ts`.

## Invariants

- The row is a row of the app: `items`, `keys` and `counts` have it. Only its cells are missing.
- Its cell has `data-wj-grid-full-row` and, in a table, no `data-col`: what reads the column of a cell
  tests for it with `isInFullWidthRow` (`../../core/logic/grid-widgets.ts`). The focus keeps its column.
- It stands for every column (`ColumnSpans.at`), and all of them are covered (`coveredIn`), so what
  writes or copies cells passes it by. It is never selected.

## Tests

- `../../grid/full-width-rows.spec.ts`, on a real grid.
