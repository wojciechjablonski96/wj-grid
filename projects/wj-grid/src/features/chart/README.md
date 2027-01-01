# chart

## Overview

`WjGridChart` (`wj-grid-chart.ts`, #891) is a sibling of the grid: a drawing of the numbers in the marked
cells, which follows them, and a table of the same values.

## Interface

- Selector `wj-grid-chart`. Inputs `for` (required, a template reference to a `wj-grid`), `label`,
  `fileName` and `texts`; models `open` and `type`.
- `GridLink` (`grid-link.ts`) finds the grid's `ChartPort` (`../../core/contracts/chart-port.ts`) and binds to it. `GridChart`
  (`../../grid/grid-chart.ts`) is the grid's side.
- `ChartReader` (`chart-reader.ts`): the cells that were taken, and what they have now.
- `ChartFrameReader` (`chart-frame.ts`): the room there is, and the size of the texts
  (`text-measure.ts`). `chart-words.ts`: the sentences and the table. `ScrollStop` (`scroll-stop.ts`): a box
  that scrolls is a stop of Tab.
- `PlacePointer` (`place-pointer.ts`): the place under a mouse, a pen or a finger. `PointedPlace` (`pointed-place.ts`):
  the one whose values the legend shows.
- `chart-drawings.ts`: the kinds, and the drawing and the legend of each. `chart-picture-of-page.ts`: the picture, with the colours and
  the fonts that the page has.
- What is drawn comes from `../../core/logic/chart-*.ts`, which knows no page.

## Invariants

- Closed, it reads nothing of the grid (D4).
- The cells that were taken stay until two others are marked, the chart is closed, or `for` is another
  grid. Rows and columns that come and go make no other plan.
- Values are read 100 ms after the first change, and at most twice a second. An app's signal that a `value`
  reads counts as a change.
- Six series are drawn (D9); once all six have left the grid, the next six. The table has them all (D17), up
  to 1,000 places and 100 series; a sentence tells what is left out.
- A pie is one series, with no wrong formula, no negative number and one over zero; without a pie, the status
  says why (D9). Of more than six parts the five largest are drawn, and the others are "Other".
- The legend shows the values of the pointed place; nothing moves when they come and go (D13).
- A picture has what is on the page but the pointed place, with the same colours (D18). It is painted on a
  canvas from the shapes, so no content policy stops it.
- One chart for each grid: a second one stays empty.
- It writes nothing of the grid.

## Side Effects

- Adds "Chart of these cells" to the menu of the cells while it is bound.
- Takes the focus when it is opened from that menu, and gives it back to the cell when it closes.
- Timers, observers of its box and of the `html` element, and a listener for fonts, cleared with the chart.
- "Save as picture" downloads a file.
- A warning in development when `for` is not a grid, and for a second chart.

## Verification

- `src/grid/chart.spec.ts` (the chart) and `src/grid/chart-follows.spec.ts` (what changes in the grid),
  `chart-kinds.spec.ts`, `chart-values.spec.ts`, `chart-forced-colors.spec.ts` and `chart-picture.spec.ts` beside them, on a real grid; `src/grid/grid-chart.spec.ts` for the port; `chart-drawings.spec.ts` and `pointed-place.spec.ts` here; `src/core/logic/chart-*.spec.ts` for the drawings.
