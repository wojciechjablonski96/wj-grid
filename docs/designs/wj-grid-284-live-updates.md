# wj-grid #284: values that change are seen to change

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-24
- **Issue:** [#284](https://github.com/wojciechjablonski96/rota/issues/284)
- **Builds on:** [#276 marked cells](./wj-grid-276-cell-selection.md), [#281 undo and drafts](./wj-grid-281-row-batch-undo.md), [#282 row changes](./wj-grid-282-row-changes.md), [#283 rows of a server](./wj-grid-283-remote-rows.md), [#328 cards](./wj-grid-328-card-layout.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

A list that others change too is hard to follow: a value is replaced and nothing shows it. With `flashChanges` a cell whose value changed under the user's eyes gets a tint that fades in about a second.

```html
<wj-grid [rows]="shifts()" [rowId]="rowId" [columns]="columns" flashChanges />
```

The app does nothing else: it writes its new rows as in #282 and #283, and the grid compares the rows it had drawn with those it draws now.

## Goals

- The user sees which values of the rows in view changed, in the table and in cards, in light, dark and forced colours.
- Nobody is harmed or held up: no movement, no fast blinking, nothing announced, focus and scroll untouched.
- No cost when it is off; when it is on, only the cells drawn are compared, and what the user changed (D3).

## Non-Goals

- Getting the changes (a WebSocket, polling): the app's.
- Saying that a value went up or down, a history of changes, marks that last. `cellClass` and `cellChanged` serve those.
- Showing rows that come, go or move, or changes outside what is drawn.

## Decisions

- **D1. `flashChanges = input(false, { transform: booleanAttribute })`.** Off by default: in a list that only its user changes it says nothing new. It needs `rowId`, as a changed row is a new object; without it the grid warns in dev mode.
- **D2. What changed.** After each render the grid keeps the row objects it drew, by section and key. When a key is drawn again with another object, each column drawn is read on the two objects. The cell changed when its text differs or, with a `cell` template, which may show more than the text, when its value does: by the column's own `valueKey` if it has one, else by `isSameValue` (`core/logic/cell-fill.ts`), so another object counts as changed. So:
  - a row that comes in, by scroll, filter, page or as a new one, does not flash; nor does a column that is shown;
  - a sort, a new `format`, language or `columns` does not flash, as both objects are read with the columns of now;
  - another question to a server (#283) does not flash, though keys may be the same, such as people with the days of another week: a new `answered()` only starts the comparison again. `reload()`, `update()` and a list that grows keep it, and flash. For rows of the app the grid cannot know: the README says to put the week in `rowId`, in that of pinned rows too, which may come with another request;
  - a row changed in place is not found, as for #282, nor what a cell reads outside its value and text; `valueKey` gets the row, so it can add what a template reads there;
  - the selector column never flashes, nor does a cell with an open field;
  - the rows at the top and bottom (#270) flash too: totals are often what changes. Without `rowId` their key is the object, so the row at the same place of its section is compared, and keeps its element.
- **D3. What the user changed does not flash.** They know. The grid keeps the cells of each `cellsChange`, by column and key, with all the values asked for, in order, until the value of the cell in `rows` changes, its row goes, in view or not, or a minute has gone, as an app may refuse a value and say nothing. If it changes to a value asked for, by the comparison of D2, as an object comes back as another one, it does not flash; if to something else, as when the server corrects it, it does. This covers the field, Delete, paste, fill, undo and redo.
  - A row that ends with `isKept: false` (Escape, #281) does not flash in the render that follows, and only there, where the app takes its changes back. A "Discard all" of the app does flash.
- **D4. How it looks.** A layer behind the text (`::before`, `z-index: -1` in an isolated cell) in `--wj-grid-cell-flash-background`: there at once, it stays for a quarter of a second and fades until a second has gone. It covers the tints of the row (stripe, hover, selected) and is right in a pinned column, which stays opaque; the range and the corner of a change are above it. The text has a contrast of at least 4.5:1 on the default colour and on the one of the Material theme.
  - With reduced motion, read at each flash, there is no fade: the tint stays for the second, then goes.
  - In forced colours it is a dotted line in `CanvasText` inside the cell, which is not the focus ring. A cell with an error keeps its own line there instead, and does not flash.
  - In the default card the value flashes; in a card drawn by the app the whole card does, as the grid does not know where its values are.
  - `::before` of a cell is the grid's while `flashChanges` is on; the README says so to who styles `cellClass`.
- **D5. Not too often** (WCAG 2.3.1). A cell that changes again within half a second of the start of its flash goes on with it; later it starts again. So a cell never flashes more than twice a second.
- **D6. Not announced.** A stream of changes would cover all that a screen reader says; the cell reads its new value when it is reached. The README tells the app to announce what matters, in its own words.
- **D7. In the DOM.** The grid sets `data-wj-grid-flash` on the element, which gives it the layer, and fades the layer with `element.animate()` on `::before`, `opacity` only; when that finishes it takes the attribute off. Such an animation goes on by its own clock when a sort moves the row in the DOM, or in a hidden tab, where a CSS animation would start again. A grid with no size compares and sets nothing.
- **D8. Owners.** `core/logic/changed-cells.ts`: D2, pure. `grid/cell-flash.ts` (`CellFlash`): the rows last drawn, D3, D5 and D7, called from an `afterRenderEffect` whose `earlyRead` compares and whose `write` starts the flashes. `grid/wj-grid-cell-flash.scss`: D4.

## Alternatives

- **A directive on each cell that sees its text change.** It would run for each cell of a scroll, and flash on a new language or format.
- **A CSS animation.** It starts again each time a sort moves the row, needs two names to start again on purpose, and its `animationend` also comes from what templates draw.
- **An `isChanged` function of the app.** The app would have to compare rows and time the marks; that is the work this takes away.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| A reload that maps every row to a new object | only cells whose text or value differs flash |
| Most of the view changes at once | the tint is pale: below the 10 % change of relative luminance that counts as a flash, checked for the default colours of both themes |
| A `cell` template whose value is a new array or object each time | it counts as changed; the README says to give `valueKey` |

## Implementation Plan

One PR: D2 with its specs; D3, D5 and D7; styles; cards and pinned rows; a demo on the page of #282, whose timer changes rows already; README, API report, roadmap.

Specs, test first: each point of D2 and D3; two changes at 100 ms and at 600 ms; two edits answered late and one corrected; the same keys for another question; a row that moves several times within a second; a grid that is hidden; column window; cards, default and of the app; turned on and off at runtime. By hand: a pinned column with a striped, hovered and selected row; 360, 840 and 1280 px, dark, forced colours, reduced motion, 200 % font size.
