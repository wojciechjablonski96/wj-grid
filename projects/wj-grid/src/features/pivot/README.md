# pivot

## Overview

`WjGridPivotPanel` (`wj-grid-pivot.ts`, #888) is a sibling of the grid that makes the columns of a pivot: one for
each value of the columns in the model `pivot`, with a total where they meet the groups of rows. The rows stay the
groups of `groupBy`, which the grid makes. It is also the panel where people turn the pivot on and choose its rows,
columns and values (D17); an app with its own controls gives it `hidden`.

## Interface

- Selector `wj-grid-pivot`. Inputs `for` (required, a template reference to a `wj-grid`), `maxColumns` and
  `texts`; output `tooManyColumns`.
- Finds the grid's `PivotPort` (`../../core/contracts/pivot-port.ts`) with `gridPortsOf`, and gives it a `Pivot`.
  `PivotPlaces` (`../../grid/pivot-places.ts`) is the grid's side.
- `PivotColumns` (`pivot-columns.ts`) is that `Pivot`: the columns, their groups, the last row, and for a group of
  rows and a column the group that the cell reads its total from. It reads `pivotPlan` (`pivot-plan.ts`: which fields and values
  the columns of the grid allow), `pivotLayout` (`pivot-layout.ts`: the columns and the groups of them, with their
  ids and names) and a `PivotSource`. `partsOf` (`pivot-parts.ts`) says which columns a total is of, for the chart (#891).
- `PivotSource` (`pivot-source.ts`, #889) says where the headers and the totals come from. `PivotOfRows`
  (`pivot-of-rows.ts`) makes them of the rows of the grid, with `PivotCells` (`pivot-cells.ts`: the rows of each
  cell). `PivotOfServer` (`pivot-of-server.ts`) has those that a server sent.
- `pivotQuestion` (`pivot-question.ts`) is what a server is asked for a pivot, and `effectiveSort` the key of `sort`
  that orders its groups.
- `PivotEditor` (`pivot-editor.ts`) is what the panel does to `groupBy` and `pivot`: `turnOn`, `turnOff`, `add`,
  `remove`, `swap`, and the total of a value. `lists()` has what the three lists show, made by `pivot-fields.ts`.
- `WjGridPivotList` (`wj-grid-pivot-list.ts`), internal, draws one list and keeps the focus in it after a change. It
  tells the panel what was asked, and writes nothing.
- The words are in `../../core/i18n/pivot-texts.ts`.

## Invariants

- One for each grid: a second one is refused with a dev warning.
- While the grid is pivoted, what changes the columns or the rows of the app is off: moving, pinning, hiding and
  grouping by a header, moving rows, undo (D15). `isPivoted` of `WjGrid` decides it, and nothing here does.
- The models are written only when a person changes something in the panel, once for each change, with one
  `stateChange`. What they name and the columns do not allow is left out of what is shown, and is back with its
  column (D3).
- Each cell is a total of rows of the app, never one of other totals (D13). A cell without rows is blank.
- The same rows give the same `GroupRow` for a cell, as the grid keeps totals by it.
- A column of totals is at least as wide as its source column, and never fixed: a total can need more room than a value.
- The columns and groups are the same objects until one of them changes, so other totals draw no header again (D20).
- With a server the columns are those of its answer, and the panel shows what the models ask for: the two differ from
  a change until the answer (#889, D7). Nothing here reads the rows of the grid then: they are only one page.
- The question to a server is made of the models and the columns of the app, never of an answer (#889, D5).
- Beyond `maxColumns` no value has a column: only the totals of the rows are there (D10).

## Side Effects

- Announces what people changed, with the number of columns: in its own live region while the focus is in the panel
  (`speakThrough`), as that of the grid is silent behind a modal dialog. A change of total is not announced, as the
  `<select>` says it. With a server the change is announced at once, and the number of columns when it answers.
- Shows that the columns are too many for as long as they are. Says it through the grid too, once for each count, and warns in dev mode.
- Warns in dev mode of what `pivotProblems` (`pivot-problems.ts`) finds: a pivot that the grid refuses (its rows are a
  tree, or come from a server that makes no pivot), and a column
  of the app with an id kept for a pivot.
- The grid shows its own columns again when the component goes, or gets another grid in `for`.

## Verification

- `pivot-plan.spec.ts`, `pivot-columns.spec.ts`, `pivot-fields.spec.ts`, `pivot-editor.spec.ts`; of a server
  `pivot-question.spec.ts` and `pivot-of-server.spec.ts`; the panel in
  `../../grid/pivot-panel.spec.ts`; on a real grid `../../grid/grid-pivot.spec.ts`,
  `grid-pivot-rows.spec.ts` and `grid-pivot-values.spec.ts`, whose totals are also added up by hand; with the rest of
  the grid, `grid-pivot-off.spec.ts`, `grid-pivot-files.spec.ts` and `grid-pivot-cards.spec.ts`; with a server
  `remote-pivot.spec.ts` and `remote-pivot-groups.spec.ts`.
