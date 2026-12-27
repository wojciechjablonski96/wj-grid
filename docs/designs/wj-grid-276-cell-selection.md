# wj-grid #276: cell and range selection

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm)
- **Date:** 2026-12-24
- **Issue:** [#276](https://github.com/wojciechjablonski96/wj-grid/issues/276)
- **Builds on:** [#258 keyboard](./wj-grid-258-aria-keyboard-texts.md),
  [#262 column drag](./wj-grid-262-column-reorder.md) (gestures, edge scroll),
  [#270 pinned rows](./wj-grid-270-pinned-rows.md), [#275 row selection](./wj-grid-275-row-selection.md)
- **Followed by:** [#277](https://github.com/wojciechjablonski96/wj-grid/issues/277) (clipboard),
  [#278](https://github.com/wojciechjablonski96/wj-grid/issues/278) (context menu), phase 6 (editing)

Code paths are relative to `projects/wj-grid/src`.

## Overview

The user marks a rectangle of cells with the keyboard or the mouse. The app can sum it up; the next issues
copy it and open a menu on it. A small handle at its corner, or Ctrl+D, repeats its values over the rows
below: the grid works out which cell gets which value, and the app writes them.

```html
<wj-grid
  [columns]="columns" [rows]="rows()" [rowId]="rowId"
  cellSelection (cellRangeChange)="sumUp($event)" (cellsChange)="save($event)"
/>
```

## Terms

- **Range:** a rectangle of at least two cells, in the data rows of the page as shown.
- **Anchor:** the cell a range starts from. Its **end** is the opposite corner, always the active cell (#258).
- **Data column:** any shown column but a `rowSelector` one (#275).
- **Plain press:** a press of the main mouse button without Shift on a data cell, but for Ctrl+click in the range.
- **Fill:** repeating the values of a range, or of the active cell, over the rows below it.

## Goals

- Every way to mark a range has a key, and works with a screen reader.
- Extending a range by a row shows in under 50 ms with 50 000 rows of 30 columns, recorded in the PR.
- What the user marks is what #277 copies: one definition of the marked cells.

## Non-Goals

- Marking a range by finger or pen: their drag scrolls. #278 brings a menu entry "Select up to here" for it.
- Several ranges at once (Ctrl+click): no caller, and copying them has no clear meaning.
- Ranges of cards, headers, pinned rows (totals, as in #275), or over more than one page.
- Filling up or sideways, and series (1, 2, 3…). Sideways a value changes column, which needs the `parse` of #277.
- Editing a cell (phase 6), cut, copy and paste (#277), undo (phase 6).

## Decisions

- **D1. `cellSelection`,** a boolean input, off by default. Without it, and in card layout, nothing below
  exists or changes.
- **D2. One range, from the anchor to the active cell.** A range of one cell is no range: the active cell
  stands for itself, as #277 will read it. So there is never a marked area the focus is not in.
  - The grid keeps the anchor and the end, each a row key and a column id, with the row keys of the page and
    the shown column ids they were set for, as `RowSelection` does. The range holds while the active cell is
    that end, in navigation mode, and the row keys and column ids are the same in the same order. New row objects with the
    same keys keep it, so a refresh does not take it away (without `rowId` the object is the key).
  - The rectangle is one `computed` of places, so a cell only compares numbers.
  - It also ends on a plain press, even on the active cell; on Escape; when the grid changes to cards; when an error
    or a first load takes the place of the rows; and when `cellSelection` is turned off.
  - It ends for good: an effect drops it as soon as it no longer holds, or sorting back would bring an old
    range to life. An extension writes range and active cell in one go, before any effect runs.
- **D3. Keys,** in navigation mode, on a data cell of a data column:

  | Key | Action |
  | :--- | :--- |
  | Shift + arrows, Home, End, Page Up, Page Down | moves the active cell as the key does without Shift, and the range with it |
  | Ctrl+Shift+Home, Ctrl+Shift+End (Cmd) | the same, to the first or last data cell of the page |
  | Ctrl+A (Cmd+A) | every data cell of the page, from the first to the last |
  | Escape, with a range | ends it; the active cell stays. Without a range the key is not taken: a dialog closes |

  - The end stays inside data rows and data columns: at the edge the key is taken and nothing happens. A
    selector column in between is stepped over. RTL turns left and right around. Keys may repeat.
  - Ctrl+A does not scroll, as the user wants what they see marked too. The active cell is then the last one, so a next
    arrow goes there. On a header, a filter cell or a pinned row Ctrl+A is taken and does nothing, or the
    browser would mark the page.
  - While there is a range no cell opens its tooltip: it would cover the cells, and take the Escape that ends the
    range. Page Down with less than a page left goes to the last data row.
- **D4. Mouse.** A plain press on a data cell of a data column, outside its widgets and while no gesture
  runs, that moves at least `DRAG_THRESHOLD` and into another data cell marks the range between them.
  - Until then it is no gesture and nothing changes: text inside one cell can still be marked. The press is
    followed on the document and forgotten when the button is up; a `dragstart` of marked text is
    cancelled meanwhile, or the browser would drag the text away. When the drag starts the grid drops the
    marked text, captures the pointer on its host (the first cell may leave the DOM) and lets no text be marked
    until the end.
  - The drag has its own anchor, so going back over the first cell, where the range is one cell and so none, does not end it.
  - Once per frame the end goes to the data cell nearest the pointer, found from the row offsets, the
    column widths and the scroll position, not from the DOM, which lags behind the scroll. The grid
    scrolls by `edgeScrollStep` of #262 within 0.5 rem of an edge of the scrolling part or past it, so a drag
    along the first or last row does not; up and down, and sideways unless the anchor is pinned on that
    side. Over a pinned column on the other side the end stays in the scrolling part until that is
    scrolled to its end. With `growWithRows` the page scrolls, not the grid: a drag then marks what is
    on the screen.
  - How a drag ends:

    | End | Range and active cell | Event and text |
    | :--- | :--- | :--- |
    | release, lost pointer, `end('commit')` | stay | as after any change by the user (D6, D7) |
    | Escape, `end('cancel')` | as before the drag: the pressed cell alone, or the range of a Shift+press | no event; Escape says the text of what is left |
    | rows or columns change (D2) | no range | nothing said; `null` if the app last got a range |

  - The click after a drag is swallowed (`ClickGate`).
  - **Shift+press** on a data cell of a data column takes the range to it, from the anchor, else from the active cell if it is one of a data column
    and the grid had focus; without either it only makes the cell active. It happens at `mousedown`, which is
    cancelled, and the cell focused by the grid, so focus never moves without the range. A drag after it goes on from the same anchor.
  - A secondary press, or Ctrl+click, which is one on macOS, on a cell of the range keeps the range and the active cell:
    its `mousedown` is cancelled, for the menu of #278. Anywhere else it moves the active cell, as today.
- **D5. With `rowSelection` too,** in a table, a key means one thing by where it is pressed:

  | Where | Shift + arrows and Shift+click | Space, Shift+Space | Ctrl+A |
  | :--- | :--- | :--- | :--- |
  | a cell of the selector column | rows (#275) | rows | rows |
  | any other data cell | cells | rows | rows with `'multiple'`, else cells |
  | a header, filter cell or pinned row | as in #275 | as in #275 | as in #275; taken without `'multiple'` |

  `selectOnClick` with `cellSelection` would give one click two meanings: in a table `cellSelection` wins,
  with a development warning. In cards `selectOnClick` works as ever.
- **D6. Shown and said.**
  - Each data cell of a data column has `aria-selected`, true in the range, false outside. Cells of pinned rows and of a selector column
    have none; a selector column inside a range is drawn as part of it all the same. The grid is `aria-multiselectable`: with `rowSelection="single"` too, as the attribute speaks
    of the whole grid.
  - The cells of a range have a tint (a token) over that of the row, and the range a line around it, drawn by
    the cells on its edges, so it is right in pinned columns; in forced colours the line stays. Each cell
    gets one attribute, `data-wj-grid-range`, with the edges it is on (`"top start"`, `""` inside).
  - After a change by the user the grid announces, with the usual delay, "3 rows, 2 columns selected" (with
    singulars); after Escape "Selection cleared". The text is made when it is
    spoken: if the range is gone by then, nothing is said. When a range shrinks to one cell or ends in any
    other way, nothing is said either: the cell reached speaks for itself.
- **D7. `cellRangeChange`,** an output: `{ rows, columnIds }` in the order shown, or `null` when the range
  ends. `rows` are the app's row objects. It comes once per change, never during a drag,
  and again when the row objects of an unchanged range are replaced. `null` never comes twice in a row. An output, not a model: no caller sets a range, and one written
  from outside would have to move the active cell too.
- **D8. `editable`,** a column option, `boolean` or `(row) => boolean`, off by default: whether the user may
  change the cell. Fill is its first caller; paste (#277) and the editors (phase 6) are the next. An editable
  cell has `aria-readonly="false"`, as the grid says `true`, but only with `cellSelection`: without it
  nothing can change it yet.
- **D9. `cellsChange`,** an output: what the user wants changed, which the app applies to its rows. The grid
  changes no row, as the roadmap says for editing.

  ```ts
  interface WjGridCellsChange<T> {
    readonly source: 'fill'; // 'paste' with #277
    readonly changes: readonly { readonly row: T; readonly columnId: string; readonly value: unknown }[];
  }
  ```

  One event per action, so the app saves once. Cells that are not editable, or already have that value
  (`Object.is`, or two dates of the same time), are left out; without any change there is no event.
- **D10. Fill** goes down, each value (`column.value(row)`) staying in its column. A column without `field` or `value`
  is left out.
  - **Ctrl+D (Cmd+D)** repeats the first row of the range over its other rows. It is taken only with a range of more than
    one row and an editable column: else it stays the browser's. A held key fills once. The range stays as it is.
  - **Handle:** a square of 0.5 rem inside the bottom end corner of the range, or of the active cell, with a
    target of 1.5 rem. The cell draws it, so nothing is clipped or covers a neighbour, and it goes with the
    cell when that is not drawn. It is there for the mouse (not after a touch or a pen), when a column of the range is editable:
    any `editable` but `false` counts, the function is asked per row when filling. It is hidden from screen
    readers and no widget.
  - For the active cell alone it shows only while the cell has the focus, and never on the last row, below which
    there is nothing.
  - A press on it does not end the range, and focuses the active cell without scrolling if the grid had no focus, or
    Escape would not reach it. Dragging it down shows the target rows with a dashed line and scrolls
    as D4. Row `i` of the target gets row `i mod n` of the `n` source rows. The release fills. A
    release on or above the source, Escape, a lost pointer and any change of rows, columns or active cell
    give up: nothing is filled or cleared.
  - Its keys: Shift+Down and Ctrl+D for one row; several repeated rows come with paste (#277). A way without
    a drag for the mouse is Shift+click and Ctrl+D; one without keys (WCAG 2.5.7) comes with the menu of #278,
    a gap until then.
  - **After it:** the changes are computed, the range of a handle becomes source and target together (the
    anchor at the top start, the end and focus at the bottom end, no scroll), then the event is emitted and one text announced at once: "6 cells
    filled", counting the changes, or "Nothing to fill". It takes the place of the text of the range. When
    the app's answer sorts or filters the rows anew the range ends, by D2, as it does with new row objects and no
    `rowId`: the TSDoc of `editable` asks for one.
- **D11. Owners.** `features/cell-selection/`:
  - `CellSelection`: the only writer of the range; the keys but Ctrl+D, and Shift+press. A `KeyHandler` asked before
    `RowSelection`. It passes every key of D5 that is the rows'. For a key of D3 it asks `nextCell` as if Shift
    were up, with the page target of its port, then keeps the answer in the data cells. To the others it offers
    `extendTo(cell)`, `preview(anchor, cell)`, which neither emits nor speaks, and
    `commit()` and `restore()` for the end of a preview.
  - `RangeDrag` and, in PR 2, `CellFill` (the handle, and Ctrl+D as a `KeyHandler` asked before
    `CellSelection`): each a `GestureOwner`. They suppress the tooltip while there is a range or a drag.
  - `PointerCells`: the data cell nearest a point, and the edge scroll, for both. Its port gives
    `RowLayout.indexAt`, the data scroll, widths, pins, direction and the host. `ColumnDrag` keeps its own.
  - Pure rules in `core/logic/cell-range.ts` (the rectangle of two corners, its edges at a cell, steps
    over a selector column) and `core/logic/cell-fill.ts` (target and changes).

## Alternatives

- **The active cell stays at the anchor** while the other end moves, as spreadsheets do. A screen reader then
  says nothing about the cell reached, and the grid would have to scroll to a cell without focus.
- **A two-way `cellRange` of keys.** See D7.
- **One box drawn over the range** instead of edges on cells. It would have to be cut in up to three parts
  at pinned columns and follow every width and row height.
- **The grid writes the rows when filling.** It would need to know how to copy a row and how to save it.
- **A round handle for the finger.** 48 px do not fit in a row of 40, so it would cover its neighbours, and
  the project avoids finger drags.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Ctrl+D is the browser's bookmark | taken only with a range it can fill (D10) |
| A drag that marks cells takes away marking text over several cells | off by default; copying (#277) replaces it |
| `aria-selected="false"` on each cell may make a screen reader talk too much | the ARIA grid pattern asks for it; a person checks with NVDA and VoiceOver |
| The app refuses a change the grid announced as filled | the TSDoc of `cellsChange` says the app tells the user |

## Implementation Plan

**PR 1, the range:** D1 to D7, the owners of D11 without `CellFill`, `core/logic/cell-range.ts`,
`core/model/wj-grid-cell-range.ts`, the ports in `core/contracts`, `grid/{wj-grid,key-router,dev-warnings}.ts`,
template, styles, tokens and theme, texts EN and IT, a demo `cell-selection-demo` on `/dev/patterns` with the
sum of the range, READMEs with the keyboard contract, the analysis (keys and link), API report, bench page.

**PR 2, the fill:** D8 to D10, `CellFill` with its port, `grid/{wj-grid,key-router}.ts`, template, styles, texts, `core/logic/cell-fill.ts`, `core/model/{wj-grid-cells-change,wj-grid-column}.ts`,
the demo with editable columns, the analysis (`editable` and the change event come before phase 6).

Specs, test first. Pure: rectangle, edges, stepping over a selector column, repeating, cells left out. On a
real grid: each row of the tables of D3 and D5, RTL, pinned columns, a range that leaves the drawn rows, each
way a range ends (D2), a sort and back, new row objects, a press inside one cell, on the active cell, on a widget, with the
secondary button, released outside the grid, on marked text, back over the first cell; each end of a drag; Shift+press with and without an anchor; edge scroll both
ways and beside pinned columns; the events and how many, announcements, cards, no `cellSelection`. By hand: 360, 840 and
1280 px, 200 % text, forced colours, light and dark.
