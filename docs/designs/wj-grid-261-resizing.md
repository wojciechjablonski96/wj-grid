# wj-grid #261: column resizing

- **Author:** Wojciech Jablonski
- **Status:** Implemented
- **Later changes:** [design 402](./wj-grid-402-internal-architecture.md) moved resizing to `features/resizing/` (`column-resize.ts` is
  `column-resizing.ts`; `pressedCell` and `placeClick` are the `ClickGate`; `syncFocus` is
  `GridFocus.sync`). [design 445](./wj-grid-445-split-column-resizing.md) split it into `ColumnResizing`, `HandleDrag` (the press),
  `ResizeMode` (`resizeMode`) and `ResizeWidths` (`autoSize` and `measureText` are
  `fitWidth` and `measureFit`).
- **Date:** 2026-11-13
- **Issue:** [#261](https://github.com/wojciechjablonski96/rota/issues/261)

---

## Overview

`wj-grid` (`client/projects/wj-grid`, roadmap in
[`docs/analysis/10-wj-grid.md`](../analysis/10-wj-grid.md)) is a virtual, keyboard-navigable
WAI-ARIA grid. Phase 1 is complete (#255–#259) and phase 2 has started with sorting (#260). This
design covers issue #261: resizing a column with a mouse, a pen, a finger and the keyboard, with
bounds, a fit-to-content command, and announcements for screen readers.

There is no concrete consumer in Rota yet. The issue closes a phase 2 roadmap item before the
package is extracted into its own repository (published later as `@wojciechjablonski/grid`), so
the public surface is kept small: one column option, one two-way model, and keys inside the
header.

In short:

- A column opts in with `resizable: true`. Its header gets a handle at the trailing edge. Dragging
  the handle sets the width. Clicking the handle without dragging enters resize mode, and a
  second click in the header row places the edge there, so a pointer user never has to drag.
  Double-clicking the handle fits the column to its content (PR 2). The handle never sorts.
- The widths are data: `widths` is a two-way input (`model`) mapping a column id to a width in
  rem. The app can set it, read it and save it; #266 will keep it in `WjGridState`. The grid
  writes it once per finished resize, never during a gesture.
- Ctrl+Enter (Cmd+Enter on macOS) on a resizable header enters resize mode: arrows change the
  width, Home sets the minimum, End fits (PR 2), Delete makes the column flexible again, Enter
  confirms and Escape cancels.
- A resized column becomes fixed at its width, clamped to its bounds (minimum and maximum) when
  the grid renders. The model itself is never rewritten.
- WCAG 2.5.7 (dragging movements) is met for resizing. WCAG 2.5.8 (target size), reset by
  pointer and fit on touch waited for the header menu: the gap declared in D10, closed by
  [#265](./wj-grid-265-header-menu.md), whose menu offers Resize, Fit to content, Reset width and Reset all widths.

### Delivery

One design, three PRs, in this order:

| PR   | Content                                                                                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR 1 | The model, bounds and `layout`; the handle with mouse drag and the two-click path; resize mode by keyboard; announcements; the performance gate. End in resize mode does nothing yet. |
| PR 2 | Fit: `measureFit`, End in resize mode, double-click on the handle, the `widthFitted` text and an updated `resizeStarted` text.                                                        |
| PR 3 | Touch: the 48 px handle on the focused header, the `wj-grid-touch` host class and `touch-action`.                                                                                     |

PR 1 works with a finger already: a tap on the narrow handle enters resize mode and a second tap
in the header row places the edge. PR 3 adds dragging with a finger.

**Superseded by [#265](./wj-grid-265-header-menu.md) (D6):** the touch drag of PR 3 and the tap on the handle are removed. After
a finger the handle takes no presses; a finger resizes through Resize in the header menu, then a
tap in the header row places the edge. `--wj-grid-resize-handle-touch-width` is removed.

### Terms

- **Resizable column:** a column with `resizable: true`.
- **Resized column:** a resizable column whose id has a usable entry in `widths` (a finite
  number greater than zero). A resized column is laid out at a fixed width; other columns keep
  their configuration (`width`, or `flex` with `minWidth`/`maxWidth`).
- **Bounds:** the minimum and maximum width of a column (D4).
- **Effective width:** the width the grid lays out for a resized column: its `widths` entry
  clamped to its bounds. Header and body cells use the same effective width.
- **Draft width:** the width the grid shows during a drag or in resize mode, before it is
  written to `widths`. It is private to the grid and lives for one gesture (D2).
- **Resize mode:** the state in which keys and a click in the header row change one column's
  draft width (D7). It is entered with Ctrl+Enter on a resizable header or with a click on its
  handle.
- **Navigation mode / interaction mode:** the two keyboard modes of
  [#258](./wj-grid-258-aria-keyboard-texts.md). In navigation mode the arrow keys move focus
  between cells. Enter or F2 on a cell that holds a widget (a button, a link) switches to
  interaction mode, where keys go to the widget; Escape or F2 returns. Resize mode is separate
  from both.
- **Active cell:** the cell that holds the grid's single tab stop (`active` in `wj-grid.ts`).
  Its row stays in the DOM even when scrolled out of view; that row is the **off-screen active
  row**.
- **`items`:** the rows after sorting, in display order (`wj-grid.ts`), as defined by
  [#260](./wj-grid-260-sorting.md).
- **Fit:** the command that sets a column to the width of its widest rendered content (D5).
  "Rendered" means the rows in the DOM: the rows in view, the overscan rows above and below
  them and the off-screen active row. It does not mean every row of the data.
- **Reset:** removing a column's entry from `widths`, so it returns to its configuration.
- **Header cell, shown / hidden column:** as in [#259](./wj-grid-259-phone-layout.md) and
  [#260](./wj-grid-260-sorting.md).

## The Problem

### For people using the grid

- A column sized for typical content truncates long values (a long name, a location) and wastes
  room on short ones (a status, a date). The person reading a list knows which column matters to
  them now; the developer who configured the widths does not.
- A keyboard user must be able to change a width without a pointer, and a screen reader user
  must hear what changed. A phone user must be able to do it with a finger without losing the
  ability to sort or to scroll the header sideways.
- Once a width is changed, the person expects to get it back when they return, and to be able
  to undo it.

### In the code

Line references are relative to `client/projects/wj-grid/src/`.

1.  **Widths are configuration only.** `resolveColumn` (`resolve-column.ts:41-48`) turns `width`
    into `flex: 0 0 <width>rem` and otherwise into `flex: <n> 1 0` with a 5 rem default minimum.
    Header and body cells bind the same `flex`, `min-width` and `max-width`
    (`wj-grid.html:28-30, 73-75`). Nothing changes these values after the column definitions
    are read.
2.  **A fixed column has no bounds.** `resolveColumn` sets `minWidth` and `maxWidth` to null when
    `width` is given (`resolve-column.ts:47-48`), and the TSDoc says `width` wins over them. A
    resizable column with a configured `width` would have nothing to clamp against.
3.  **Column resolution is expensive to repeat.** `resolved` (`wj-grid.ts:214`) builds a formatter
    per number or date column and feeds focus recovery; `sortColumns` (`wj-grid.ts:257`) feeds the
    sort of every row. A width that flowed through either would redo that work on every frame of
    a drag.
4.  **The table's minimum width ignores user widths.** `tableMinWidth` (`wj-grid.ts:412`) sums the
    configured `width` or `minWidth` of each column. With wider resized columns, rows would end
    before their cells.
5.  **The header click already has a hole for a handle.** `onClick` ignores clicks inside
    `[data-wj-grid-no-sort]` (`wj-grid.ts:584-604`); the #260 design reserves it for this
    handle. Without it, both clicks of a double-click would sort before the fit.
6.  **Ctrl+Enter is free.** The sort branch runs only without Ctrl, Meta or Alt
    (`wj-grid.ts:522-529`); the widget branch only without any modifier. The grid treats Cmd as
    Ctrl.
7.  **The header is at least 48 px tall only when a column sorts.** `headerHeight` (`wj-grid.ts:356`) checks
    `anySortable` alone; a header that only resizes would keep the row height.
8.  **Escape is taken by the tooltip first.** Focusing a truncated header opens its tooltip, and
    `onTooltipEscape` (`wj-grid.ts:330`) is a capture listener that stops the event. Narrowing a
    header truncates it, so an Escape meant to cancel a resize would only close the tooltip.
9.  **Cells clip their content.** `.cell` has `overflow: hidden` (`wj-grid.scss:62`), so a handle
    cannot straddle the border, and `scrollWidth` cannot tell how wide a cell's content is when
    it already fits.
10. **The grid has no words for resizing.** The hint, the mode, the width and its limits need
    keys in `WjGridTexts` in English and Italian. ADR-0007
    ([`0007-wj-ui-library.md`](../analysis/adr/0007-wj-ui-library.md)) requires every string
    the grid shows or announces to be one of its translatable texts. The live region is wired
    to sorting only (`announcement`, `wj-grid.ts:303, 620`).

## Goals

1.  A user can resize a resizable column:
    - with a mouse or pen, by dragging its handle or by two clicks (handle, then a place in the
      header row);
    - with a finger, by two taps (PR 1) or by dragging the handle of the focused header (PR 3);
      since #265, through Resize in the header menu instead;
    - by keyboard in resize mode.
2.  `widths` is a JSON-serialisable two-way model. The grid writes it once per finished resize
    (the write triggers of D2), never during a gesture. Entries for hidden or unknown columns are
    kept.
3.  A width change touches layout only: `resolved`, `sortColumns`, `items`, `hiddenIds` and focus
    recovery do not run, and header and body cells stay aligned within 0.5 px.
4.  During a pointer drag, while the width is inside its bounds, the column edge stays within
    1/16 rem of the pointer (1 px at a 16 px root).
5.  Fit (PR 2) sets a column to the widest rendered content of its header and cells, and can
    narrow as well as widen.
6.  Every resize made by the user is announced through a polite live region in the grid's
    language; an app write to `widths` is silent.
7.  When any column sorts or resizes, the header row is at least 48 px tall at a 16 px root.
8.  Performance holds on the 50 000 × 30 measure grid by two checks (Non-Functional
    Requirements): scrolling is no worse than before #261, and a drag meets an absolute frame
    budget.
9.  The roadmap's quality bars ([`10-wj-grid.md` § Quality bars](../analysis/10-wj-grid.md#quality-bars-every-phase):
    specs, the three widths, keyboard, screen reader, themes, 200 % font, both languages,
    performance) are met, except the gap declared in D10.

## Non-Goals

- **Pointer reset and fit on touch** (menu entries "Fit", "Reset width", "Reset all widths"):
  #265. Until then this is part of the declared gap of D10. Shipped by [#265](./wj-grid-265-header-menu.md).
- **A 24 px target for the handle (WCAG 2.5.8):** #265 offers the same commands in its menu.
  Shipped: the menu glyph is the alternative.
- **Long press on a header:** left to #265 (context menu); #261 assigns it no meaning.
- **A public `autoSize()` method or fit over all rows:** the app sets widths through `widths`;
  fit measures rendered rows only.
- **Widths per breakpoint** (desktop widths kept apart from phone widths): #266, if needed.
- **Reordering columns by drag:** #262. The pointer handling written here is kept small so #262
  and #265 can add their gestures beside it. Shipped in part: #262 moved resize mode and the
  handle drag into one gesture state (D15), which also holds move mode and the mouse drag of a
  header.
- **Pinned areas and column groups:** #263 and #264 set their own limits.
- **Column virtualisation:** #267. It will need widths in pixels in script; the rem model stays,
  the per-row flex layout may not.
- **A full RTL audit:** phase 10. This design still defines every direction for RTL.
- **Defaults for every column** (`resizable` once for all): #307.
- **Saving and restoring widths:** #266, with `widths` as defined here.

## Decisions

Taken by the author during the brainstorm and the review of
[#261](https://github.com/wojciechjablonski96/rota/issues/261).

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | The handle never sorts: it carries `data-wj-grid-no-sort`, so its clicks and double-clicks never reach the sort. It sits inside the header cell at `inset-inline-end`, is `aria-hidden`, not focusable and has no text. Its width is 8 px (0.5 rem) on every resizable header. From PR 3, after a finger was the last pointer type used on the grid, the focused header's handle is 48 px wide and has `touch-action: none`, so a finger can drag it. The rule cannot be decided per gesture: the browser reads `touch-action` when the touch starts, before any `pointerdown` handler runs, so the width and `touch-action` must already be in place. A tap on any handle does not sort; the user taps the start of the header to sort. **Since #265 (D6):** no touch drag; after a finger, the handles take no presses (`pointer-events: none`) and the menu glyph has a 48 px hit area. |
| D2  | During a drag or in resize mode the grid keeps a private draft width. It writes `widths` only on these triggers: pointer release after a drag; Enter or Ctrl/Cmd+Enter in resize mode; Tab or focus leaving the header in resize mode; in resize mode, a `pointerdown` elsewhere in the grid, a `pointerdown` on a handle, or a primary `pointerdown` in the header row that places the edge; fit by double-click (PR 2); Delete or Backspace (reset, written at once). Each confirm writes `widths` and announces `widthSet` only when the draft differs from the width before the gesture; otherwise it ends the mode silently. End in resize mode (PR 2) fits the draft only, so Escape after End restores the width. Escape, `pointercancel` and `lostpointercapture` write nothing. Other sections refer to these as "the write triggers of D2".                                      |
| D3  | Effective widths come from a separate `layout` computed keyed by column id. `resolved` and `columns()` do not change; `tableMinWidth` uses the effective widths; header and body cells read the same values.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| D4  | Bounds: `min` is `minWidth`, otherwise min(5 rem, `width`) when `width` is set, otherwise 5 rem; `max` is `maxWidth`, otherwise 100 rem (`MAX_RESIZE_WIDTH`). `resolveColumn` adds them to each resolved column and keeps its CSS output, so a column that is not resized renders as today; a configured `width` wins until the user resizes. The grid clamps when rendering and does not write clamped values back to `widths`. Entries for hidden or unknown ids, and for columns that are not resizable, stay in `widths` without effect (as [#260 D3](./wj-grid-260-sorting.md#decisions)).                                                                                                                                                                                                                                                                                            |
| D5  | Fit (PR 2) measures the header and each rendered cell of the column without changing any style: a `Range` over a body cell's contents plus its inline padding; for the header, the natural width of its text plus the sort indicator, the gap and the padding. The TSDoc says "fits the rendered rows". No public `autoSize()`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| D6  | A dragged or placed width is the signed distance from the cell's current leading edge to the pointer, in the writing direction, not start width plus movement. Below zero it clamps to the minimum. A flexible column starts from its measured width. The handle captures the pointer at `pointerdown` and releases it on Escape, cancel or `pointerup`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| D7  | Resize mode is a private field next to `draft`, not a third `GridMode`. It is entered with Ctrl+Enter (Cmd+Enter on macOS) on a resizable header, or with a click on its handle that moves less than 4 px. In the mode a primary `pointerdown` in the header row, outside a handle, places the edge at the pointer and confirms. The keys are in the key table of Technical Plan § 4.3. The tooltip is closed and suppressed during any resize. The mode has a visible indicator that is not colour alone (a dashed outline), and the header row shows `cursor: col-resize`. Resizable headers get a resize hint. The edge is kept in view.                                                                                                                                                                                                                                                |
| D8  | The `announcement` signal stays; a private `announce(text)` sets it, and sorting and resizing both call it. Widths are spoken as a percentage of the grid's visible width. Announced: entry with the keys, the width 300 ms after the last step, minimum or maximum reached, confirm, cancel, fit, reset. A pointer drag announces only its final width. Final wording after an NVDA and VoiceOver test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| D9  | Reset is Delete or Backspace in resize mode; the pointer equivalent comes with the #265 menu (shipped: Reset width and Reset all widths).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D10 | Declared gap until #265: WCAG 2.5.8 (the 8 px handle is below 24 px and sits next to the sort target), reset with a pointer, and fit on touch (a double-tap is not reliable under `touch-action: none`). WCAG 2.5.7 is met for resizing by the two-click path. The roadmap records #265's constraint (Fit, Reset width and Reset all widths in the header menu, with a target of at least 24 px) and a gate: phase 2 does not close and the package is not extracted before #265 lands. This is the only statement of the gap; other sections point here. **Closed by [#265](./wj-grid-265-header-menu.md).**                                                                                                                                                                                                                                                                              |
| D11 | The roadmap's "auto-size to content" means the fit command of D5, not a public method.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| D12 | The handle is an element (`span.resize-handle`) inside each resizable header cell, not a hit-test on the cell's edge. The existing `data-wj-grid-no-sort` filter of `onClick` covers it unchanged; its look (hover, active, forced colours) is plain CSS.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| D13 | Effective widths reach the cells through one computed signal, `layout`, read by header and body cells alike. No CSS custom property per column and no direct style writes during a drag. The performance gate (Goal 8) checks the cost of a drag frame.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| D14 | A narrow grid shows restored widths as they are: when resized columns are wider than the grid, it scrolls sideways. The `widths` TSDoc and the README say so; widths per breakpoint are left to #266.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Critical User Journeys (CUJs)

### CUJ 1: Widen a column with the mouse (PR 1)

- **Given** a grid of 200 people whose resizable Name column truncates long names,
- **when** the user drags the handle at the end of the Name header towards the trailing edge,
- **then** the column edge follows the pointer, header and body cells widen together, the
  other flexible columns give up room, and nothing sorts;
- **when** they release the button,
- **then** `widths` changes once to `{ name: 18.5 }` (for example) and the screen reader
  announces "Width set: Name, 31% of the grid width".

### CUJ 2: Resize with two clicks (PR 1)

- **Given** the same grid,
- **when** the user clicks the Name handle without moving,
- **then** the Name header shows the resize indicator, the header row shows the `col-resize`
  cursor, and the screen reader announces how to resize;
- **when** they click in the header row where the edge should go,
- **then** the Name column ends at that point, `widths` is written once, "Width set" is
  announced, and nothing sorts.

### CUJ 3: Fit a column with a double-click (PR 2)

- **Given** the same grid, scrolled so that the rows in view hold short names only,
- **when** the user double-clicks the Name handle,
- **then** the column narrows to the widest rendered name or the header, whichever is wider;
  `widths` is written once; "Name fitted, 22% of the grid width" is announced; nothing sorts.
- **Given** the grid scrolled to rows with longer names,
- **when** they double-click again,
- **then** the column widens to those. Fit follows the rendered rows, as the TSDoc says.

### CUJ 4: Resize by keyboard, then cancel (PR 1)

- **Given** focus on the resizable, sortable Location header,
- **when** the user presses Ctrl+Enter (Cmd+Enter on macOS),
- **then** the header shows the resize indicator, an open tooltip closes, and the screen reader
  announces how to resize;
- **when** they press ArrowRight four times and wait,
- **then** the column is 2 rem wider and its width is announced once, 300 ms after the last key;
- **when** they press Escape,
- **then** the column returns to its previous width, the mode ends, "Resize cancelled" is
  announced with the restored width, and `widths` has not changed.

### CUJ 5: Fit, then cancel (PR 2)

- **Given** resize mode on the Location header,
- **when** the user presses End,
- **then** the column takes its fitted width and "fitted" is announced;
- **when** they press Escape,
- **then** the column returns to the width it had before the mode, and `widths` has not
  changed.

### CUJ 6: Reset one column, and reset all (PR 1)

- **Given** the Location column resized earlier and resize mode on its header,
- **when** the user presses Delete,
- **then** the `location` key is removed from `widths`, the column returns to its configured
  width or flex, the mode ends, and "Location, automatic width" is announced.
- **Given** several resized columns,
- **when** the app sets `widths` to `{}` (the demo has a "Reset all widths" button),
- **then** every column returns to its configuration and nothing is announced. Reset all has no
  user gesture until #265; since #265, Reset all widths in the header menu is that gesture,
  and it is announced.

### CUJ 7: Resize on a phone (PR 1, PR 3)

- **Given** a 360 px grid on a phone with a resizable Name column,
- **when** the user taps the narrow Name handle, then taps further along the header row,
- **then** the Name column ends at the second tap (PR 1);
- **given** the Name header focused by a tap on its handle (PR 3),
- **when** the user drags from its 48 px handle,
- **then** the column resizes and the header does not scroll sideways; a drag on another header
  still scrolls the grid sideways.

**Superseded by [#265](./wj-grid-265-header-menu.md) (D6):** a finger no longer presses the handle. The user taps the Name glyph,
chooses Resize, then taps in the header row where the edge goes; a drag on any header pans.

### CUJ 8: Restore saved widths (PR 1)

- **Given** an app that saves `widths` and restores it on load, with `{ name: 30, unit: 12 }`
  and a `hideBelow` that hides Unit on a phone,
- **when** the grid renders on a desktop,
- **then** Name and Unit take those widths, with no announcement;
- **when** it renders on a phone,
- **then** Unit is hidden, its entry stays in `widths`, and Name keeps 30 rem, so the grid
  scrolls sideways (D14). Resizing Name on the phone writes `{ name: <new>, unit: 12 }`.

### CUJ 9: Italian (PR 1)

- **Given** `WJ_GRID_IT`,
- **when** a resizable header has focus and the user then changes its width,
- **then** the hint reads "Ctrl+Invio per ridimensionare" and the width is announced as
  "Nome, 31% della larghezza della griglia".

## Technical Plan (Architecture)

Line references are relative to `client/projects/wj-grid/src/`. Code detail lives in the
Detailed Implementation Plan; this section states behaviour.

### Data flow

```text
columns ─► resolved (shown columns, flex, bounds) ──────┐
widths model ───────────────────────────────────────────┼─► layout ─► header and body cell styles
draft (private: one column, one width, one gesture) ────┘          └► tableMinWidth

handle / header row / keys in resize mode ─► draft ─► (write triggers of D2) ─► widths + announce
```

`layout` reads `resolved`, never the other way round. A change of `widths` or of the draft
recomputes `layout` and nothing upstream: `resolved` keeps its identity, so formatters, `active`,
`syncFocus`, `sortColumns`, `items` and `hiddenIds` do not run (Goal 3).

### 1. Public API

On `WjGridColumn<T>`:

- `resizable?: boolean`, off by default. Its TSDoc says: the user can resize the column by its
  header handle (drag, or click then click in the header row), by Ctrl+Enter (Cmd+Enter on
  macOS) on its header, and fit it to its rendered content (PR 2); the result is written to the
  grid's `widths`; known gaps in D10; templates need content with an intrinsic width to fit.
- `width`, `minWidth`, `maxWidth`: TSDoc updated. `width` still wins over `flex`, `minWidth` and
  `maxWidth` while the column is not resized; `minWidth` and `maxWidth` are the bounds of a
  resize, also on a column with `width`; without `maxWidth` the ceiling is 100 rem (D4).

On `WjGrid<T>`:

- `widths = model<Readonly<Record<string, number>>>({})`. Its TSDoc says: widths the user or the
  app set by resizing, in rem, by column id; an entry overrides the column's `width`, `flex`,
  `minWidth` and `maxWidth` and is shown clamped to its bounds; the grid does not write clamped
  values back; entries for hidden or unknown columns, and for columns that are not resizable,
  are kept and have no effect; a value that is not a finite number above zero is ignored; the
  grid writes the model once per finished resize and an app write is never announced; on a
  narrow grid wide entries make the grid scroll sideways; when every shown column is resized and
  they add up to less than the grid, the empty space stays at the end of the rows.

The record is a plain object, so it survives `JSON.stringify` (roadmap: serialisable state). A
user action writes a new object `{ ...widths, [id]: value }`, or a copy without `id` for a reset,
so every other entry survives.

Entries of non-resizable columns have no effect: an app cannot use `widths` to override a column
it did not make resizable. This keeps one rule ("the user can change it, or the app restores what
the user changed") and matches [#260 D3](./wj-grid-260-sorting.md#decisions).

The class TSDoc of `WjGrid` gains a paragraph on resizing: the handle, the two clicks, the keys
of § 4.3, fit, reset, and D10.

### 2. Bounds, layout and rounding

**Bounds** (D4) are computed once per column in `resolveColumn` and added to
`WjGridResolvedColumn<T>` (`resolve-column.ts:10`) as `bounds: { min, max }`, in rem. `min` is
rounded up and `max` down to 1/16 rem. When `max < min` (a configuration error), `max` is raised
to `min`.

The CSS values that `resolveColumn` produces today (`flex`, and `minWidth`/`maxWidth` null on a
fixed column) do not change. A column that is not resizable renders exactly as before. A
resizable column that is not resized keeps its width; it gains the handle, more inline padding
and a header at least 48 px tall (§ 3, § 6).

**Layout** is a computed in `wj-grid.ts`. For each shown column it yields `{ flex, minWidth,
maxWidth }`: the column's own values when it has no draft and no usable `widths` entry (or is not
resizable); otherwise `flex: 0 0 <w>rem` with `w` clamped to the bounds and no min/max. It
compares by value, so a write that changes no effective width leaves the DOM alone. Header cells
(`wj-grid.html:28-30`) and body cells (`wj-grid.html:73-75`) read it instead of the column's
values.

`tableMinWidth` (`wj-grid.ts:412`) sums, per shown column, the clamped draft or `widths` value
when the column has a draft or is resized, otherwise `width ?? minWidth ?? DEFAULT_MIN_WIDTH` from
`shownColumns`, as today. (`layout` holds CSS values, not a `width`, so it is not read here.)

**Rounding.** One rule: a dragged, placed or stepped width is rounded to the nearest 1/16 rem,
then clamped; a fitted width is rounded up to 1/16 rem, then clamped. Bounds are already on the
1/16 rem grid, so every written width is a multiple of 1/16 rem and specs can assert exact
values.

**Dev-mode check.** The grid warns once per distinct problem (a value in `widths` that is not
usable, a `maxWidth` below the minimum, a `width` outside its bounds).

### 3. The handle (D1, D12)

Each header cell of a resizable column renders, after the sort indicator, a
`span.resize-handle` with `data-wj-grid-no-sort` and `aria-hidden="true"`.

- **Placement.** The header cell gets `position: relative`; the handle is absolutely placed on
  the cell's trailing edge, full height, so the cell's `overflow: hidden` does not clip it and it
  follows the writing direction. The cell's inline end padding is at least the handle width, so
  the text and the sort indicator never sit under it.
- **Width.** `--wj-grid-resize-handle-width`, default 0.5 rem (8 px). PR 3:
  `--wj-grid-resize-handle-touch-width`, default 3 rem (48 px), on the focused header while the
  host has the class `wj-grid-touch`.
- **Last pointer type (PR 3).** The host `pointerdown` handler sets `wj-grid-touch` for
  `pointerType === 'touch'` and removes it for a mouse or pen. A media query is not used: it
  describes only the primary pointer of the device.
- **Look.** A faint 1 px line (`--wj-grid-resize-handle-color`) at rest, as the faint sort arrow
  of #260; a stronger one (`--wj-grid-resize-handle-active-color`) on hover, during a drag and in
  resize mode. `cursor: col-resize` on the handle, on the host during a drag and on the header
  row in resize mode. Under `forced-colors: active` the line uses `CanvasText`, and `Highlight`
  when active.
- **Touch-action (PR 3).** `touch-action: none` only on the 48 px handle of the focused header;
  every other handle keeps the default, so the header row still pans sideways (CUJ 7).
- **Hidden from everything else.** No text, so the tooltip's `textContent` (`wj-grid.ts:837`) and
  the truncation check are unchanged; not focusable and holds no widget, so `parkWidgets`
  ignores it.

On a 5 rem column the PR 3 touch handle covers 60 % of the header, and a tap there does not sort;
the user taps the start of the header to sort. This cost is accepted (D1).

### 4. Gestures and keys

#### 4.1 States and events

The grid is in one of four resize states. `draft` is a signal
(`{ columnId, width, inMode: boolean } | null`), set in Dragging and Resize mode; `inMode` is true
in Resize mode. The `resizing` class of a header cell derives from `draft()?.columnId`, and the
header row's `resize-mode` class (its `col-resize` cursor) from `draft()?.inMode`, so both are
reactive. The rest are plain private fields: `pressed: { columnId, pointerId, startX } | null` and
`resizeMode: { columnId, original } | null`.

| State       | Meaning                                                                                                                                               |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Idle        | No resize in progress. `draft` is null.                                                                                                               |
| Pressed     | A pointer is down on a handle and has moved less than 4 px. `draft` is null.                                                                          |
| Dragging    | The pointer has moved 4 px or more. `draft` holds the column and its width; the host has the class `wj-grid-dragging`.                                |
| Resize mode | Entered by Ctrl/Cmd+Enter or by a click on a handle. `draft` holds the column and its width; `original` is the width before the mode, kept to cancel. |

| Event                                                                                                                                                                                                    | Idle                                                                                      | Pressed                                                                                                                                                                                  | Dragging                                                                                           | Resize mode                                                                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| primary `pointerdown` on a handle (PR 3: a finger only on the focused header's 48 px handle drags; elsewhere a finger still taps). Not `preventDefault`ed, so the browser's default focus still happens. | capture the pointer → Pressed                                                             | —                                                                                                                                                                                        | —                                                                                                  | confirm, then capture → Pressed                                                                                                                                |
| primary `pointerdown` in the header row, not on a handle                                                                                                                                                 | as today                                                                                  | —                                                                                                                                                                                        | —                                                                                                  | place: width from the pointer (§ 4.2), confirm → Idle; the click that follows does not sort; focus moves to the clicked header as with any press               |
| `pointerdown` elsewhere in the grid                                                                                                                                                                      | as today                                                                                  | —                                                                                                                                                                                        | —                                                                                                  | confirm → Idle                                                                                                                                                 |
| `pointermove` 4 px or more from the press                                                                                                                                                                | —                                                                                         | hide and suppress the tooltip; start from the measured width → Dragging                                                                                                                  | width from the pointer (§ 4.2), once per frame                                                     | —                                                                                                                                                              |
| `pointerup`                                                                                                                                                                                              | —                                                                                         | release capture; focus the header cell with `focus({ preventScroll: true })` and set `active`; start from the measured width; schedule the entry announcement after 300 ms → Resize mode | release capture; confirm (D2) → Idle                                                               | —                                                                                                                                                              |
| `pointercancel`, `lostpointercapture` without `pointerup`                                                                                                                                                | —                                                                                         | → Idle                                                                                                                                                                                   | discard, nothing written or announced → Idle                                                       | —                                                                                                                                                              |
| `dblclick` on a handle (PR 2)                                                                                                                                                                            | —                                                                                         | —                                                                                                                                                                                        | —                                                                                                  | fit and write, announce only "fitted", clear the pending entry announcement → Idle; ignored if either press of the double-click reached Dragging (flags below) |
| Ctrl/Cmd+Enter on a resizable header, no Alt, no Shift, not held                                                                                                                                         | hide and suppress the tooltip, start from the current width, announce entry → Resize mode | —                                                                                                                                                                                        | —                                                                                                  | confirm → Idle                                                                                                                                                 |
| Escape                                                                                                                                                                                                   | as today                                                                                  | release capture → Idle; `preventDefault`                                                                                                                                                 | release capture, discard, announce "cancelled", remove `wj-grid-dragging` → Idle; `preventDefault` | discard, announce "cancelled" with the restored width → Idle                                                                                                   |
| other keys                                                                                                                                                                                               | as today                                                                                  | ignored, `preventDefault`                                                                                                                                                                | ignored, `preventDefault`                                                                          | the key table of § 4.3                                                                                                                                         |
| focus leaves the header                                                                                                                                                                                  | as today                                                                                  | —                                                                                                                                                                                        | —                                                                                                  | confirm → Idle                                                                                                                                                 |
| the column's id disappears from `resolved` (`columns` without it, `hideBelow`)                                                                                                                           | —                                                                                         | → Idle                                                                                                                                                                                   | discard silently → Idle                                                                            | discard silently → Idle                                                                                                                                        |
| `columns` replaced with the same ids                                                                                                                                                                     | —                                                                                         | continues                                                                                                                                                                                | continues                                                                                          | continues                                                                                                                                                      |
| `loading`, `error` or `rows` change                                                                                                                                                                      | —                                                                                         | continues                                                                                                                                                                                | continues (the header stays; `layout` does not read rows)                                          | continues                                                                                                                                                      |
| app writes `widths`                                                                                                                                                                                      | layout follows                                                                            | —                                                                                                                                                                                        | the draft wins until the gesture ends; a confirm writes `{ ...newWidths, [id]: draft }`            | same as Dragging                                                                                                                                               |

The `dblclick` row: the two clicks of a double-click on a handle each pass Pressed and end in
Resize mode (the second `pointerdown` confirms without a change, so nothing is written or
announced), and `dblclick` fires after the second `pointerup`. The "reached Dragging" flags are
kept per press: each handle `pointerdown` moves the previous press's flag to a second field and
clears its own; `dblclick` is ignored if either field is set. In PR 1, without the `dblclick`
handler, a double-click enters resize mode as one click does.

"Confirm" writes `widths` and announces `widthSet` only when the draft differs from the width
before the gesture; otherwise it ends the mode silently. Delete or Backspace (reset) removes the
key if present and writes at once; with no key present it writes nothing. Either way it ends the
mode and announces `widthReset`.

#### 4.2 Pointer tracking (D6)

- On the first move of 4 px or more, or at the `pointerup` that enters resize mode, the grid reads the
  cell's width with `getBoundingClientRect` and sets the draft to it (rounded), so a flexible
  column does not jump.
- During a drag (coalesced to one move per animation frame) and on a place, it reads the cell's
  leading edge and sets `width = (pointer x − leading edge) × dir / root font size`, where `dir`
  is +1 in LTR and −1 in RTL and the leading edge is the cell's `left` in LTR and `right` in RTL;
  then rounds and clamps (§ 2). A negative width clamps to the minimum. The width comes from the
  current edge, not from start width plus movement, so when other flexible columns move the
  cell, or the browser clamps `scrollLeft` as the table shrinks, the next frame puts the edge
  back under the pointer (Goal 4).
- The handle captures the pointer at `pointerdown` and releases it on `pointerup`, Escape or
  cancel. During a gesture, `lostpointercapture` without a preceding `pointerup` cancels; after
  `pointerup` it does nothing.
- During a drag the host has `wj-grid-dragging` (`cursor: col-resize`, `user-select: none`).
- The ResizeObserver callback (`wj-grid.ts:420-435`) skips only the row `measure()` during a
  drag; it always applies the host entry to `hostWidth` (`wj-grid.ts:425`), which drives
  `hideBelow`.

#### 4.3 Keys in resize mode

The keys are computed by a pure reducer, `applyResizeKey`, in a new `column-resize.ts`, in the
manner of `applySortAction`. The component performs its effect. In `onKeydown` the resize check
runs after the guard at `wj-grid.ts:511` and before the interaction branch at line 514; in Idle
it only looks for the entry key. Shift+arrow is reserved in navigation
(`grid-navigation.ts:60-61`), so a Shift step cannot clash.

"Towards the trailing edge" is ArrowRight in LTR and ArrowLeft in RTL.

The step, Home and End rows match only with no Ctrl, Meta or Alt (Shift is allowed on arrows).

| Key                                                             | Effect                                                          | `preventDefault` |
| --------------------------------------------------------------- | --------------------------------------------------------------- | ---------------- |
| Arrow towards the trailing edge / the opposite arrow            | `step` +0.5 / −0.5 rem; `limit` when the result reaches a bound | yes              |
| Shift + those arrows                                            | `step` +4 / −4 rem; `limit` at a bound                          | yes              |
| Held arrows (`repeat`)                                          | as above, one step per repeat                                   | yes              |
| Home                                                            | the minimum, `limit`                                            | yes              |
| End                                                             | PR 1: `ignore`; PR 2: `fit` (draft only)                        | yes              |
| Ctrl, Meta or Alt with an arrow, Home or End                    | `ignore`                                                        | yes              |
| Delete, Backspace                                               | `reset` → Idle                                                  | yes              |
| Enter without Ctrl, Meta or Alt; Ctrl/Cmd+Enter                 | `confirm` → Idle; never sorts                                   | yes              |
| Escape                                                          | `cancel` → Idle                                                 | yes              |
| Tab, Shift+Tab                                                  | `confirm` → Idle; focus moves as usual                          | no               |
| Up, Down, PageUp, PageDown, Space, F2, Alt+ArrowDown, Shift+F10 | `ignore` (nothing scrolls)                                      | yes              |
| Any other held key (`repeat`, not an arrow)                     | `ignore`                                                        | yes              |
| Any other key                                                   | `pass` (screen reader keys go through)                          | no               |

The effects are `step`, `limit`, `fit` (PR 2), `reset`, `confirm`, `cancel`, `ignore` and `pass`.
`ignore` does nothing and calls `preventDefault`. `pass` returns from `onKeydown` without
navigation and without `preventDefault`. One spec covers each row.

#### 4.4 Keeping the edge in view (D7)

After each keyboard step or fit, the grid schedules `afterNextRender({ write }, { injector })`.
Once the new width is laid out, it compares the cell's rect with the host's rect and moves
`host.scrollLeft` by the amount the trailing edge overflows the host, with the sign from
`isRtl()`. `inView` (`wj-grid.ts:877`) serves as an early-out when the edge is already visible.
It does not reuse `revealPending`/`syncFocus` (they run only when `resolved`, `rendered`, `state`
or `active` change, and reveal the whole cell), and it does not add `layout()` to the effect at
`wj-grid.ts:448-454`, which would run `syncFocus` on every drag frame. A drag needs nothing: the
edge is under the pointer.

### 5. Fit (D5, PR 2)

One function, `measureFit(header, cells, rootPx) → rem`, in `column-resize.ts`. `header` is
never null: the header row renders in every state. `cells` may be empty (empty, loading and error
states), and then only the header is measured.

- **Body cells:** a `Range` over the cell's contents, its width, plus the cell's inline padding.
  A `Range` measures the laid-out text, which `overflow: hidden` and the ellipsis do not shorten,
  so fit can narrow and widen.
- **Header cell:** `.header-text` clips its text (`wj-grid.scss:76-81`), so the content width is
  summed from parts: the natural width of the text (a `Range` over the text node), plus the sort
  indicator (1.25 rem, `wj-grid.scss:103`) when present, plus the gap between them, plus the
  cell's inline padding, which already reserves the handle (§ 3).

The grid passes the header cell and every rendered body cell of the column, takes the largest
result, rounds it up to 1/16 rem and clamps it to the bounds (§ 2).

A cell template whose content shrinks with its cell (a flex child without `white-space: nowrap`)
reports its current width; the `resizable` TSDoc says templates need content with an intrinsic
width to fit. A fit made in one language may truncate the header in another.

### 6. Hint, announcements and texts (D8)

**Hint.** Resizable headers get a shared hidden description, `resizeHint`, next to `sortHint`.
`describedBy` (`wj-grid.ts:644-648`) returns the sort hint, the resize hint and the sort
position, each when it applies. `aria-describedby` is bound when the column sorts or resizes, and
the hidden container renders when any column sorts or resizes. `aria-keyshortcuts` is not added
until the key is confirmed by the screen reader test.

**Header height.** `headerHeight` (`wj-grid.ts:356`) uses `anySortable() || anyResizable()`;
`anyResizable` counts hidden columns too, as `anySortable` does, so hiding a column does not
change the header's height. The minimum is `HEADER_MIN_HEIGHT` = 3.0625 rem (`wj-grid.ts:60`):
48 px plus the 1 px border, so 49 px at a 16 px root.

**Live region.** The `announcement` signal (`wj-grid.html:121`) stays. A private
`announce(text)` sets it with the no-break-space toggle for repeats; `sortFromHeader`
(`wj-grid.ts:620`) and resizing both call it. One 300 ms timer serves two cases: in resize mode a
step restarts it and it announces the width when it fires; entry by pointer schedules
`resizeStarted` on it, so the `dblclick` fit of PR 2 can clear it. Reaching a bound announces at
once and clears the timer; leaving the mode clears it too.

**Width as spoken.** The share of the host's visible width (`clientWidth`) taken by the column's
width: the draft, else the clamped `widths` entry, else the measured cell width. It is passed to the text as a number (0.31). Each text set formats it with
`Intl.NumberFormat` on its own fixed locale ('en' or 'it'), which gives "31%" in both. It can
exceed 100% on a narrow grid. Text functions receive no locale, as today; an app with another
language supplies its own set. Unit and precision are questions for the screen reader test.

**Texts** (`WjGridTexts`, `wj-grid-texts.ts:16`; `WJ_GRID_EN` and `WJ_GRID_IT`):

| Key and type                                                    | English                                                                                                                                            | Italian                                                                                                                                                                                          |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `resizeHint: string`                                            | Ctrl+Enter to resize                                                                                                                               | Ctrl+Invio per ridimensionare                                                                                                                                                                    |
| `resizeStarted: (header: string) => string`                     | Resizing {header}. Left and Right arrows change the width, or click in the header to place the edge. Enter confirms, Delete resets, Escape cancels | Ridimensionamento di {header}. Frecce sinistra e destra per la larghezza, oppure clic nell'intestazione per posizionare il bordo. Invio per confermare, Canc per ripristinare, Esc per annullare |
| `columnWidth: (header: string, share: number) => string`        | {header}, {share} of the grid width                                                                                                                | {header}, {share} della larghezza della griglia                                                                                                                                                  |
| `widthMinimum: (header: string) => string`                      | {header}, minimum width                                                                                                                            | {header}, larghezza minima                                                                                                                                                                       |
| `widthMaximum: (header: string) => string`                      | {header}, maximum width                                                                                                                            | {header}, larghezza massima                                                                                                                                                                      |
| `widthSet: (header: string, share: number) => string`           | Width set: {header}, {share} of the grid width                                                                                                     | Larghezza impostata: {header}, {share} della larghezza della griglia                                                                                                                             |
| `widthCancelled: (header: string, share: number) => string`     | Resize cancelled: {header}, {share} of the grid width                                                                                              | Ridimensionamento annullato: {header}, {share} della larghezza della griglia                                                                                                                     |
| `widthReset: (header: string) => string`                        | {header}, automatic width                                                                                                                          | {header}, larghezza automatica                                                                                                                                                                   |
| `widthFitted: (header: string, share: number) => string` (PR 2) | {header} fitted, {share} of the grid width                                                                                                         | {header} adattata, {share} della larghezza della griglia                                                                                                                                         |

PR 2 adds "End fits" to `resizeStarted` in both languages.

"Ctrl+Enter" works on every platform: the grid accepts Ctrl as well as Cmd on macOS. The
documentation names Cmd+Enter for macOS users. The wording is final only after the NVDA with
Chrome and VoiceOver with Safari test, as in #260; that test also checks that Ctrl+Enter reaches
the grid in browse and focus modes (§ 7).

A pointer drag and a place announce `widthSet` only when the width changed; a double-click
announces only `widthFitted`. An app write to `widths` announces nothing.

**Tooltip.** Entering a resize (Dragging or resize mode) closes the tooltip and suppresses it in
both `onPointerOver` and `onFocusIn` (`wj-grid.ts:741-744`) until the resize ends; then the grid
checks truncation again for the focused header through `tooltipTarget` (`wj-grid.ts:818`). So the
first Escape in resize mode cancels the resize (Problem 8).

### 7. Risks and known gaps

| Risk or gap                                                                                                                                   | Mitigation or fallback                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Performance miss.** The drag misses its budget, or scrolling regresses because every cell now reads `layout` (Goal 8).                      | During a drag only, the dragged column's cells read `var(--wj-grid-draft-width)`, set on `.table`; `layout` updates on confirm. D13 and Alternative L stay as they are unless this fallback is needed. If it still misses, PR 1 is not merged and the author decides. |
| **Screen reader test rejects Ctrl+Enter.** Browse-mode screen readers may turn Enter-family keys into clicks.                                 | Fallback key: Alt+Enter (F2 is taken by interaction mode). A change touches the reducer's entry check, the two hint strings and the README. The test runs right after PR 1 phase 5; if Alt+Enter also fails, PR 1 stops and the design returns to review.             |
| **#265 slips.** D10 stays open.                                                                                                               | Owner: the author. The roadmap gate (phase 2 and extraction wait for #265) is written in PR 1 phase 1.                                                                                                                                                                |
| **Large or stale saved widths.** `widths` may come from storage the app does not control.                                                     | Values that are not finite and above zero are ignored; others are clamped to `max` (100 rem by default); entries without a column have no effect.                                                                                                                     |
| **Fit accuracy (PR 2).** Templates that shrink with their cell, or fonts that load late, measure narrow.                                      | TSDoc rule on intrinsic width; fit measures at the time of the command; a second fit corrects it.                                                                                                                                                                     |
| **Click path discoverability.** Users may not know a click on the handle enters resize mode.                                                  | The entry announcement and the hint name it; the dashed indicator and the header row's `col-resize` cursor show the mode.                                                                                                                                             |
| **Touch pan in resize mode (PR 1).** A finger that starts a pan in the header row while in resize mode places the edge at its `pointerdown`.  | Accepted; Escape is not available on a phone, so the user resizes again.                                                                                                                                                                                              |
| **First finger drag on a mouse-focused header (PR 3).** The class `wj-grid-touch` is not yet set, so the first drag pans; the second resizes. | Accepted and documented in the README.                                                                                                                                                                                                                                |
| **Missed tap on a sortable header (touch).** A finger aiming at the 8 px handle may land on the header and sort it.                           | Accepted as part of D10; the sort is announced.                                                                                                                                                                                                                       |
| **D10 gap.**                                                                                                                                  | As stated in D10.                                                                                                                                                                                                                                                     |
| **Fit follows scrolling.** It measures rendered rows only (CUJ 3).                                                                            | Documented in the TSDoc.                                                                                                                                                                                                                                              |
| **Narrow grids.** Wide restored widths scroll sideways.                                                                                       | D14.                                                                                                                                                                                                                                                                  |
| **Phase 6 inline editing** may want Ctrl+Enter in body cells.                                                                                 | No clash with a header key; checked again in phase 6.                                                                                                                                                                                                                 |

**Security.** The feature makes no network calls and injects no HTML. `widths` may come from
untrusted storage; it is read as numbers only and clamped (row above).

### 8. Interaction with other issues

| Issue                      | Interaction                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #259 `hideBelow`           | Resizing never hides or reveals a column: `hiddenIds` reads only the host width, and `contain: inline-size` stops the table's width from feeding back. Hidden columns keep their entries.                                                                                                                                                                           |
| #260 sorting               | The handle carries `data-wj-grid-no-sort`. Enter outside the mode keeps sorting; Enter in the mode never sorts; a placing click never sorts. The header is at least 48 px tall when any column sorts or resizes. Descriptions compose.                                                                                                                              |
| #262 reordering            | A drag that starts on a handle resizes; #262 starts its drag elsewhere on the header, and must not start one in resize mode (a `pointerdown` in the header row places the edge). No general gesture classifier is built now; #262 extracts one when it adds the second gesture.                                                                                     |
| #263 pinning, #264 groups  | They add their own limits (a pinned area's maximum, a group's span) on top of the bounds.                                                                                                                                                                                                                                                                           |
| #265 header menu           | Shipped ([#265](./wj-grid-265-header-menu.md)): Resize, Fit to content, Reset width and Reset all widths, from a glyph with a 24 px target (48 px after a finger), closing D10; Resize enters the same resize mode; Alt+ArrowDown, Shift+F10 and ContextMenu open it, and the mode ignores them; the touch drag of PR 3 is removed. Long press is still unassigned. |
| #266 state                 | `WjGridState` composes the existing models; `widths` is final as defined here.                                                                                                                                                                                                                                                                                      |
| #267 column virtualisation | Needs widths in pixels in script; the rem model stays, the per-row flex layout may not.                                                                                                                                                                                                                                                                             |
| #307 column defaults       | `resizable` is one of the options a default can set.                                                                                                                                                                                                                                                                                                                |

### 9. Demonstration (`/dev/patterns`)

The grid example gets resizable columns (one with `width`, one with `minWidth`/`maxWidth`, one
flexible), shows the current `widths` as JSON next to the grid, and has a "Reset all widths"
button that sets `{}`. The measure grid gets a "Measure drag" button. The quality bars are checked
on this page (Verification Plan).

### 10. Documentation changes

- `docs/analysis/10-wj-grid.md`: the phase 2 resizing bullet ("auto-size to content" becomes the
  fit command, D11); a "Resizing (taken, #261)" decision with D10; the #265 constraint and the
  extraction gate; one header key map; one sentence that each feature keeps its own model and
  `WjGridState` composes them.
- `client/projects/wj-grid/README.md`: a "Resizing" section and the edits listed in step 13 of
  the implementation plan.

## Alternatives Considered

### Alternative A: width state inside the grid, saved later through `WjGridState`

- **Pros:** no new public input now; #266 decides the shape of saved state once.
- **Cons:** an app cannot restore or reset widths until #266, and `sort` already set the
  pattern of one two-way model per feature.
- **Reason for rejection:** Rejected by author: `widths` as a `model`, like `sort`, is
  serialisable as is and lets the demo and apps reset widths now (Goal 2).

### Alternative B: a resized flexible column stays flexible (the width becomes `flex-basis`)

- **Pros:** resized columns still share spare room; no empty space at the end of the rows.
- **Cons:** after release the column grows or shrinks with the others whenever the grid or
  another column changes, so it drifts from the width the user chose, and a 0.5 rem step may
  show no change.
- **Reason for rejection:** Rejected by author: losing the chosen width after release costs
  more than the empty space at the end of the rows (§ 2).

### Alternative C: a focusable handle with `role="separator"` (WAI-ARIA window splitter)

- **Pros:** the documented pattern for a draggable divider; `aria-valuenow` gives the width to
  screen readers without live announcements.
- **Cons:** a focusable element inside a header cell is a widget, so by
  [#258](./wj-grid-258-aria-keyboard-texts.md) the header would enter interaction mode and
  Enter would move into the handle instead of sorting. The same reason made #260 reject a sort
  button ([#260 decisions](./wj-grid-260-sorting.md#decisions)). It also adds a stop per
  header and breaks one-stop-per-cell navigation.
- **Reason for rejection:** Rejected by author: the header cell stays the only focus target;
  resizing is a mode of that cell (D7, D12).

### Alternative D: a direct shortcut (Ctrl+Shift+Arrow, Alt+Arrow, Shift+Arrow)

- **Pros:** one key press per step, no mode to enter and leave.
- **Cons:** hard to discover; Ctrl+Shift+Arrow selects words and is taken by macOS and screen
  readers; Alt+Arrow is history back/forward on Windows; Shift+Arrow is reserved for range
  selection (`grid-navigation.ts:60-61`).
- **Reason for rejection:** Rejected by author: a mode entered with Ctrl+Enter frees the plain
  arrows and gives a place to confirm or cancel (D7).

### Alternative E: keyboard resizing only from the header menu (#265)

- **Pros:** no key to choose now; the key map of #265 decides everything once; no risk of
  Ctrl+Enter clashing with a screen reader.
- **Cons:** a WCAG 2.1.1 gap for keyboard users until #265.
- **Reason for rejection:** Rejected by author: Ctrl+Enter is free in the grid's code today, and
  § 7 names the fallback if the screen reader test rejects it. The menu item will enter the same
  mode.

### Alternative F: fit by `measureText` on a canvas, or over a sample of all rows

- **Pros:** independent of scrolling. A variant keeps the ~32 longest strings of `items()` and
  measures them in one off-screen probe cell.
- **Cons:** a canvas must copy font, padding and letter spacing from CSS and breaks when a token
  changes; neither variant can measure cell templates; string length is a weak proxy for width;
  a pass over 50 000 rows on double-click costs time no consumer has asked for.
- **Reason for rejection:** Rejected by author: measuring the rendered cells matches what the
  user sees, and its dependence on scrolling is documented (D5, CUJ 3).

### Alternative G: fit through a `max-content` probe class on rendered cells

- **Pros:** no `Range` arithmetic; the browser lays out each cell at its natural width.
- **Cons:** toggling a class on every rendered cell of the column forces a layout of the whole
  column and can flash; padding and the header's sort indicator still need special cases.
- **Reason for rejection:** Rejected by author: a `Range` reads the laid-out width without
  changing any style (D5).

### Alternative H: defer fit to a later issue, or to the #265 menu

- **Pros:** a smaller #261.
- **Cons:** End in resize mode and the double-click would stay without a meaning until then,
  and the #265 menu would need its own measurement.
- **Reason for rejection:** Rejected by author: fit costs one function and one PR (PR 2), and
  #265 then calls it instead of writing it (D5, D11).

### Alternative I: touch handle shape

Variants: the handle sorts on tap and resizes on drag; two rings (24 px for every pointer, 48 px
for touch); a 48 px handle on every resizable header; no touch handle (touch resizing only from
the #265 menu).

- **Pros:** depending on the variant, no dead strip at the end of the sort target, a 24 px
  target without the menu, or no state at all.
- **Cons:** tap-to-sort needs the click after a drag suppressed and makes a double-click sort
  twice before it fits; two rings add two strips per header and a 24 px dead strip for mouse
  users; 48 px on every header covers most of a 5 rem column's sort area and, with
  `touch-action: none`, stops the header row from panning; no touch handle leaves the issue's
  touch scope undone.
- **Reason for rejection:** Rejected by author: one 8 px handle plus a 48 px handle on the
  focused header only costs one host class and keeps panning and sorting elsewhere (D1).
- **Later:** [#265](./wj-grid-265-header-menu.md) (D6) took the last variant: no touch handle; a finger resizes through the
  menu's Resize item.

### Alternative J: minus/plus buttons in the header

- **Pros:** visible pointer commands; meets WCAG 2.5.7 without a mode.
- **Cons:** buttons are widgets in the header (Alternative C) and the #265 menu would replace
  them.
- **Reason for rejection:** Rejected by author: the two-click path meets 2.5.7 with the existing
  resize mode and no new widgets (D7).

### Alternative K: a hit-test on the header's edge instead of a handle element

- **Pros:** no extra DOM; nothing to clip; the threshold can differ per `pointerType`.
- **Cons:** `col-resize` needs a hit-test on every mouse move over the header; the click filter
  becomes a "press started in a resize zone" flag beside the `data-wj-grid-no-sort` attribute;
  the faint line and forced-colours styling need a pseudo-element anyway.
- **Reason for rejection:** Rejected by author: a handle element reuses the no-sort filter and
  plain CSS (D12).

### Alternative L: CSS custom properties per column instead of a `layout` computed

- **Pros:** a width change writes one style on `.table` and no cell bindings change; a later
  JavaScript layout pass for #267 could feed the same variables.
- **Cons:** an id-to-index map must be rebuilt whenever `hideBelow` changes the shown columns;
  flex, min and max need three variables per column; specs read computed styles instead of a
  signal.
- **Reason for rejection:** Rejected by author: one computed read by header and body has fewer
  parts, and Goal 8 measures its cost (D13). § 7 keeps a single variable for the dragged
  column as the fallback.

### Alternative M: clamp restored widths to the grid's width when they are shown

- **Pros:** no sideways scroll on a phone after restoring desktop widths; the model is
  unchanged.
- **Cons:** the width shown differs from the width saved, so the announcement and fit need a
  second number; a resize on the phone would save a clamped value over the desktop one.
- **Reason for rejection:** Rejected by author: sideways scroll is accepted and documented;
  widths per breakpoint belong to #266 (D14).

### Alternative N: focus out restores the width, as Escape does

- **Pros:** nothing is written unless the user confirms on purpose.
- **Cons:** Tab away after resizing would lose the change; pointer release and the #258
  interaction mode both keep what the user did.
- **Reason for rejection:** Rejected by author: focus out confirms (D2).

## Non-Functional Requirements

- **Performance.** On the measure grid of `/dev/patterns` (50 000 rows × 30 columns, column
  `c0` resizable), with the protocol of the
  [#258 design](./wj-grid-258-aria-keyboard-texts.md#non-functional-requirements) (1280×800
  window, device pixel ratio 1, one warm-up run plus 5 runs, median reported, DevTools
  closed):
  - **Scroll:** the existing scroll measurement on the #261 branch against the commit before
    #261, by the #258 pass rule (dropped-frame share at most baseline + 2 points, p95 frame
    time at most baseline × 1.10). This catches the cost of every cell now reading `layout`.
  - **Drag:** a scripted drag of `c0` for 4 s, against an absolute budget: p95 frame time at
    most 16.7 ms and dropped-frame share at most 5 % (a frame is dropped when its delta is
    above 1.5 × the run's median delta).
  - Machine, OS, browser version, refresh rate and the numbers per run go in the PR 1
    description. On a miss: § 7.
  - Specs prove that a width change does not recompute `resolved`, `sortColumns`, `items` or
    `hiddenIds` (Goal 3), and that the grid writes `widths` at most once per gesture (the write triggers of D2; Goal 2).
- **Accessibility.** WCAG 2.2 AA:
  - 1.3.1 and 4.1.2: names and roles unchanged; the handle is `aria-hidden`; the resize hint
    is in `aria-describedby`.
  - 4.1.3: status messages for the width.
  - 2.1.1: every resize by keyboard.
  - 2.4.7 and 2.4.11: focus and the resize indicator visible and not hidden under the sticky
    header; the edge kept in view.
  - 1.4.1 and 1.4.11: the resize indicator is a dashed outline, not colour alone, at 3:1.
  - 2.5.7: met by the two-click path.
  - 2.5.8: the declared gap of D10.
  - Rota's 48 px rule (ADR-0007: touch targets of at least 48 px): the header height and,
    from PR 3, the touch handle.
  - 1.4.4 and 1.4.10: at 200 % and 360 px the handle keeps its 0.5 rem width and the label truncates
    with its tooltip.

  Screen readers: NVDA with Chrome and VoiceOver with Safari, browse and focus modes.

- **Provenance.** No code or text from another grid. The handle, the reducer, fit and the texts
  are written here.
- **Dependencies.** None. The peers stay `@angular/core` and `@angular/common`.
- **Rollout and rollback.** The package is unpublished and the demo is its only consumer, so
  each PR reverts on its own. PR 1 lists the behaviour changes:
  - with a resizable column, the header is at least 48 px tall and its cells get `position: relative`, a
    handle and more inline padding;
  - Ctrl+Enter on a header, or a click on a handle, enters resize mode;
  - the live region is shared by sorting and resizing.

  Grids with no resizable column render as before (`resolveColumn` CSS unchanged).

---

## Detailed Implementation Plan

Paths are relative to the repository root. The branch `261-column-resizing` exists, from
`develop`; PR 2 and PR 3 branch from `develop` after the previous PR merges and open towards
`develop`. Commits start with `#261`. Specs name the Goal, CUJ, decision (Dn) or WCAG criterion
they cover. The angular-developer skill (`client/.claude/skills/angular-developer/`) and the
client-conventions skill (`client/.claude/skills/client-conventions/`) apply to every file under
`client/`.

### PR 1 phases

Each phase is one commit and passes the first two Verification Plan rows (format and lint, tests).

| Phase | Steps | Content                                                               |
| ----- | ----- | --------------------------------------------------------------------- |
| 1     | 1     | Roadmap and this design                                               |
| 2     | 2, 3  | Column option and bounds                                              |
| 3     | 4     | Reducer and width helpers                                             |
| 4     | 5     | Texts                                                                 |
| 5     | 6–10  | Component, template, styles, specs; then the screen reader test (§ 7) |
| 6     | 11–13 | Theme, public API check, README                                       |
| 7     | 14    | Demo and measurement                                                  |

### PR 1 steps

#### 1. `docs/analysis/10-wj-grid.md` and `docs/designs/wj-grid-261-resizing.md` (Modify, Create)

- Phase 2: the resizing bullet becomes "Resizing (#261, design in
  `docs/designs/wj-grid-261-resizing.md`): pointer, keyboard and touch, min/max, fit to the
  rendered content, reset" (D11).
- "Decisions to take": a "Resizing (taken, #261)" entry with D1, D4, D7 and D14 in one sentence
  each, and D10.
- The header menu bullet gains the constraint of D10: #265 must offer Fit, Reset width and
  Reset all widths to pointer users, with a target of at least 24 px. A gate sentence: phase 2
  is not done and the package is not extracted before #265 lands.
- One header key map (Enter, Shift+Enter, Ctrl/Cmd+Enter, the keys of the mode), so #262 and
  #265 add to one table.
- One sentence: each feature keeps its own model (`sort`, `widths`); `WjGridState` (#266)
  composes them.
- This design, in the same commit.

#### 2. `client/projects/wj-grid/src/wj-grid-column.ts` (Modify)

- `resizable?: boolean` with the TSDoc of § 1, without the fit clause; PR 2 step 5 adds it.
- TSDoc of `width`, `minWidth` and `maxWidth` as in § 1 (D4).

#### 3. `client/projects/wj-grid/src/resolve-column.ts` (Modify) and `resolve-column.spec.ts` (Modify)

- Export `MAX_RESIZE_WIDTH = 100`.
- `WjGridResolvedColumn<T>` gains `bounds: { min: number; max: number }`:
  `min = minWidth ?? Math.min(DEFAULT_MIN_WIDTH, width ?? DEFAULT_MIN_WIDTH)`, rounded up to
  1/16; `max = maxWidth ?? MAX_RESIZE_WIDTH`, rounded down to 1/16; `max` raised to `min` when
  lower. `flex`, `minWidth` and `maxWidth` are unchanged.
- Specs (D4): a flexible column's bounds are 5 and 100 rem; `minWidth`/`maxWidth` become the
  bounds; a fixed 3 rem column has a 3 rem floor; a fixed 8 rem column has a 5 rem floor;
  `maxWidth < minWidth` raises the maximum; a `minWidth` of 5.01 rounds up to 5.0625. Existing
  specs are unchanged.

#### 4. `client/projects/wj-grid/src/column-resize.ts` (Create) and `column-resize.spec.ts` (Create)

- Export `clamp` from `grid-navigation.ts:150` and reuse it.
- `roundNearest(rem)` and `roundUp(rem)` to 1/16 rem.
- `clampWidth(rem, bounds)`: `clamp(roundNearest(rem), bounds.min, bounds.max)`.
- `pointerWidth(pointerX, cellRect, rtl, rootPx, bounds)`: the signed width of § 4.2, rounded
  and clamped.
- `applyResizeKey(state, key, context) → { state, effect, preventDefault }`, the reducer of § 4.3:
  - state: `{ columnId: string; original: number; draft: number }`;
  - key: `{ key, shiftKey, ctrlKey, metaKey, altKey, repeat }`;
  - context: `{ rtl: boolean; bounds }`;
  - returns the next state, or null when the mode ends; an effect `{ kind }`, one of `step`,
    `limit` (with `bound: 'min' | 'max'`), `reset`, `confirm`, `cancel`, `ignore`, `pass`;
    and whether the key's default action is prevented (false for `pass` and Tab). End
    returns `ignore` in PR 1.
- Specs: every row of the key table in LTR and RTL; limits reached from both sides; held
  non-arrow keys ignored; `pointerWidth` in LTR and RTL, including a negative distance clamped
  to the minimum; rounding at a 16 px and a 20 px root.

#### 5. `client/projects/wj-grid/src/wj-grid-texts.ts` (Modify) and `wj-grid-intl.spec.ts` (Modify)

- The eight PR 1 keys of § 6 (all but `widthFitted`) in `WjGridTexts`, `WJ_GRID_EN` and
  `WJ_GRID_IT`, with TSDoc. The share texts format with `new Intl.NumberFormat('en' | 'it', {
style: 'percent' })`, one formatter per set.
- Spec: `columnWidth('Nome', 0.31)` in Italian equals the string built from
  `Intl.NumberFormat('it', { style: 'percent' }).format(0.31)`; the same in English. The
  existing completeness spec covers the new keys.

#### 6. `client/projects/wj-grid/src/wj-grid.ts` (Modify)

1.  The `widths` model with the TSDoc of § 1. Inside `warnInDevMode` (`wj-grid.ts:965`), add an
    `effect()` on `widths()` and `resolved()` that warns once per problem, deduplicated by a
    private `Set` keyed `${id}=${value}`, with these strings in the existing style:
    - `` `wj-grid: widths["${id}"] is not a positive number; it is ignored.` ``
    - `` `wj-grid: column "${id}" has a maxWidth below its minimum; the maximum is raised.` ``
    - `` `wj-grid: column "${id}" has a width outside its bounds; it is clamped.` ``
2.  The private `draft` signal (`{ columnId, width, inMode }`) and the plain fields `pressed` and
    `resizeMode` of § 4.1, next to the fields at `wj-grid.ts:307-317`. `anyResizable`. `layout`,
    compared by value. `tableMinWidth` as in § 2: the clamped draft or `widths` value for a
    column with a draft or an entry, otherwise `width ?? minWidth ?? DEFAULT_MIN_WIDTH`.
3.  `headerHeight` and `describedBy` as in § 6. A private `announce(text)` that sets the
    `announcement` signal with the repeat toggle; `sortFromHeader` (`wj-grid.ts:620`) calls it.
    The 300 ms timer, cleared on leaving the mode and in `destroyRef.onDestroy`.
4.  One private `isRtl()` helper replacing the checks at `wj-grid.ts:558, 871`.
5.  Pointer handling (§ 4.1, § 4.2). `rootPx` is the `rootFontSize` signal (`wj-grid.ts:178`);
    the header cell of a column is found with `cellAt`/`positionOf` (`wj-grid.ts:958, 945`).
    - `onHandlePointerDown`: primary button only, no `preventDefault`; in resize mode, confirm
      first; move the previous press's "reached Dragging" flag to the second field and clear
      its own (§ 4.1); capture the pointer on the handle in a `try` (it throws for synthetic
      pointers in specs); set `pressed`; add move, up, cancel and `lostpointercapture`
      listeners on the handle for the gesture;
    - on the first move of 4 px or more: hide and suppress the tooltip, set `draft` from the
      measured width, set the press's "reached Dragging" flag, add `wj-grid-dragging` to the
      host;
    - moves coalesced with `requestAnimationFrame`, each calling `pointerWidth`;
    - `pointerup` in Dragging cancels any pending animation frame and computes the final width
      from its own `clientX` before confirming;
    - `wj-grid-dragging` is removed on every exit: `pointerup`, `pointercancel`,
      `lostpointercapture`, Escape, and the column leaving `resolved`;
    - `pointerup` from Pressed: focus the header cell with `focus({ preventScroll: true })`, set
      `active`, enter resize mode from the measured width, schedule `resizeStarted` on the
      300 ms timer;
    - the host `onPointerDown` (`wj-grid.ts:578`), in resize mode: a primary press inside the
      header row and outside a handle places the edge and confirms, and sets a private
      `placeClick` flag that `onClick` reads and clears so the click does not sort (as
      `pressedCell` does); a press elsewhere in the grid confirms;
    - the ResizeObserver callback skips only `measure()` during a drag and always sets
      `hostWidth` (§ 4.2).
6.  Key handling (§ 4.3):
    - in `onKeydown`, after the guard at line 511 and before the interaction branch at line
      514: in Idle, Ctrl/Cmd+Enter on a resizable header enters resize mode; in resize mode,
      `applyResizeKey` runs and its effect is performed, calling `preventDefault` as the key
      table says (`pass` returns without navigation and without `preventDefault`);
    - in Pressed or Dragging, Escape performs the table row of § 4.1 (release capture; in
      Dragging also discard, announce `widthCancelled` and remove `wj-grid-dragging`) with
      `preventDefault`; any other key gets `preventDefault` and does nothing;
    - `onFocusOut`: focus leaving the header in resize mode confirms;
    - after a step, keep the edge in view as in § 4.4: `afterNextRender({ write }, { injector })`
      compares the cell and host rects and adjusts `host.scrollLeft` by the trailing-edge
      overflow, sign from `isRtl()`, with `inView` (`wj-grid.ts:877`) as an early-out.
7.  Tooltip suppression during a resize (§ 6), in `onPointerOver` and `onFocusIn`
    (`wj-grid.ts:741-744`); on leaving the resize, re-check truncation for the focused header
    through `tooltipTarget` (`wj-grid.ts:818`).
8.  An Angular `effect()` on `resolved()` that ends a gesture silently when its column's id is no
    longer in `resolved()`; replacing `columns` with the same ids leaves the gesture running.
9.  The class TSDoc paragraph of § 1.
10. Update the comments that say the header is tall, or the live region speaks, only for sorting:
    `wj-grid.ts:46` (`ROW_HEIGHT`), `56-59` (`HEADER_MIN_HEIGHT`), `296` (`anySortable`), `302`
    (`announcement`), `354` (`headerHeight`) and `643` (`describedBy`).

#### 7. `client/projects/wj-grid/src/wj-grid.html` (Modify)

- Header cells (lines 28-30) and body cells (lines 73-75) bind `layout().get(column.id)` for
  `flex`, `min-width` and `max-width`.
- Header cells of resizable columns get the class `resizable`, and `resizing` while
  `draft()?.columnId` is their id; they render the handle span of § 3 with its `pointerdown`
  binding.
- The header row binds the class `resize-mode` to `draft()?.inMode`.
- `aria-describedby` is bound when the column sorts or resizes.
- The hidden description container renders when any column sorts or resizes and holds
  `resizeHint` with the id `${gridId}-resize-hint`.
- Update the comments at `wj-grid.html:112` (the hidden descriptions serve resizable headers
  too) and `120` (the live region serves sorting and resizing).

#### 8. `client/projects/wj-grid/src/wj-grid.scss` (Modify)

- `.header .cell.resizable`: `position: relative` and `padding-inline-end:
max(var(--wj-grid-cell-padding, 0.75rem), var(--wj-grid-resize-handle-width, 0.5rem))`.
  Every use of a new token carries its default as the `var()` fallback, as here; the same for
  the two colour tokens and, in PR 3, the touch width token.
- `.resize-handle`: absolute placement, width, `cursor: col-resize`, a 1 px faint line through
  a pseudo-element; hover and active colours.
- `.header .cell.resizing`: a dashed outline (a different shape from the focus ring at
  `wj-grid.scss:144`) and the active handle colour.
- `.header.resize-mode`: `cursor: col-resize`.
- `:host(.wj-grid-dragging)`: `cursor: col-resize` and `user-select: none`.
- The two colour tokens and the handle width token with defaults; rules for
  `forced-colors: active` next to the existing one (`wj-grid.scss:186`).

#### 9. `client/projects/wj-grid/src/wj-grid-resizing.spec.ts` (Create)

In Chromium, with real layout. Specs read the DOM.

- Synthetic pointer events are built as `{ bubbles: true, isPrimary: true, button: 0,
pointerId: 1, clientX }`; `pointermove` and `pointerup` are dispatched on the handle, since
  pointer capture fails for synthetic pointers.
- CUJ 1: synthetic pointer events on the handle. The width follows the pointer within 1/16 rem,
  LTR and RTL (Goal 4). `widths` is written once on release (Goal 2). Nothing sorts (D1).
  Header and body edges match within 0.5 px (Goal 3).
- Below 4 px no draft is set and nothing is written. `pointercancel` and `lostpointercapture`
  without `pointerup` write nothing. `wj-grid-dragging` is removed on each exit.
- CUJ 2: a click on the handle enters resize mode; a click in the header row places the edge
  and confirms; the click does not sort; a click before the column's leading edge sets the
  minimum; a click on another handle confirms and starts a new press. A `touch` press (pointer
  type `touch`) on a handle focuses the header, sets `active` and enters resize mode, and the
  tooltip does not open.
- CUJ 4 and 6 by keyboard; Tab confirms without `preventDefault`; held Enter does not confirm
  twice. Ctrl, Meta or Alt with an arrow, Home or End is ignored and focus stays.
- A confirm with no change (Tab out of an untouched mode, a body click after a handle click)
  writes and announces nothing.
- Keys in Pressed and Dragging: Escape in Pressed returns to Idle; Escape in Dragging discards
  and announces `widthCancelled`; other keys do nothing and are `preventDefault`ed.
- Bounds clamp drags, places and keys; the model is never rewritten (D4); a saved 10 000 rem
  width renders at 100 rem.
- Entries for hidden, unknown and non-resizable columns stay and have no effect. A bad value
  is ignored and warned about once in dev mode.
- Goal 3, by proxies: a `compare` `vi.fn` on a sortable column is not called again on a width
  change (as in `wj-grid-sorting.spec.ts:49, 337-348`), so `items` and `sortColumns` did not
  recompute; with `vi.spyOn(Intl, 'NumberFormat')` and `vi.spyOn(Intl, 'DateTimeFormat')` on a
  grid with a number and a date column, a width change makes zero new constructor calls (they
  run only in `resolveColumn`, `resolve-column.ts:67, 71`), so `resolved` and `hiddenIds`,
  which is upstream, did not recompute.
- Header height `HEADER_MIN_HEIGHT` (49 px at a 16 px root) with a resizable but not sortable
  column (Goal 7). `aria-describedby` composes both hints.
- Announcements read from the live region: the texts of § 6, and none for an app write
  (Goal 6); steps announced once after 300 ms; a limit announced at once; the pointer entry
  announced after 300 ms.
- Tooltip closed and suppressed during a resize; the first Escape cancels the resize.
- Gesture lifecycle: `columns` replaced without the column cancels silently; `columns`
  replaced with the same ids does not cancel; `hideBelow` hiding the column during resize mode
  cancels silently; an app write during a drag is merged on release; an app write in resize
  mode is merged on confirm; the column removed while Pressed returns to Idle; a `rows` or
  `loading` change during a drag lets it continue.
- Focus out confirms; a `pointerdown` elsewhere in the grid confirms.
- The ResizeObserver still updates `hostWidth` during a drag.
- The edge is kept in view after a step on a grid that scrolls sideways (D7).
- `tableMinWidth` follows resized widths; a 360 px grid with restored wide widths scrolls
  sideways (CUJ 8, D14).

#### 10. `client/projects/wj-grid/src/wj-grid-sorting.spec.ts` (Modify)

- Switch the synthetic no-sort spec (`wj-grid-sorting.spec.ts:251-259`) to the real
  `.resize-handle`: inside that spec only, `host.columns.update(cs => cs.map(c => c.id ===
'name' ? { ...c, resizable: true } : c))`, then click the handle. The shared `columns`
  signal stays unchanged, so the 40 px header expectation (line 309) still holds. No other
  change: the specs read the live region from the DOM.

#### 11. `client/projects/wj-grid/theme/material.scss` (Modify)

- Map the two colour tokens: handle colour to the outline variant, active colour to primary.
  The theme sets no width token.

#### 12. `client/projects/wj-grid/src/public-api.ts` (Check, no change)

- `widths` is a plain `Record<string, number>` and `resizable` lives on the exported
  `WjGridColumn`; nothing new to export.

#### 13. `client/projects/wj-grid/README.md` (Modify)

- A "Resizing" section: `resizable`, `widths` (shape, clamping, the 100 rem ceiling, kept
  entries, narrow grids), drag, the two clicks, keys (Cmd+Enter on macOS), reset all by the
  app, and the gap of D10.
- Line 116: the header row is at least 48 px also when a column is resizable.
- Line 84: Escape in resize mode cancels the resize; the tooltip is suppressed during a resize.
- Lines 39-48: add Ctrl/Cmd+Enter to the key table.
- Lines 120-144: restored wide widths scroll sideways.
- Lines 198-212: add the new tokens to the token table.

#### 14. `client/projects/rota/src/app/dev/patterns/patterns.ts`, `patterns.html`, `grid-measure.ts`, `grid-measure.spec.ts`, `client/projects/rota/public/i18n/en.json`, `it.json` (Modify)

- `patterns.ts` and `patterns.html`, as in § 9: resizable columns (one with `width`, one with
  `minWidth`/`maxWidth`, one flexible); a `widths` signal bound two-way and shown as JSON, in
  the way `gridSortText` shows the sort (`patterns.ts:149`, `patterns.html:92`); a "Reset all
  widths" button.
- `grid-measure.ts`: `GridMeasure.generate` (`grid-measure.ts:48`) marks `c0` resizable;
  `runSortMeasure` keeps working with the remapped `c0` (`patterns.ts:326`); a new
  `dragFrames(handle, durationMs)` dispatches `pointerdown` at the handle's centre x0, then one
  `pointermove` per frame (awaiting `nextFrame()`) moving 4 px at a time from x0 to x0 + 160 px
  and back, then `pointerup`; events as in step 9, move and up on the handle. It returns the
  frame deltas for `frameStats` (`grid-measure.ts:108`), as `scrollFrames` does
  (`grid-measure.ts:84`). A "Measure drag" button next to the "Measure sort" button calls
  `dragFrames(handle, 4000)`.
- `grid-measure.spec.ts`: `dragFrames` returns deltas and ends with a `pointerup`.
- `en.json` and `it.json`: `patterns.gridWidths` (widths readout), `patterns.gridResetWidths`
  (reset button), `patterns.gridMeasure.drag` (drag measurement) and
  `patterns.gridMeasure.dragResult` (its result).

### PR 2: fit

Branch from `develop` after PR 1. Same phase rule: each commit passes the first two Verification
Plan rows.

#### 1. `client/projects/wj-grid/src/column-resize.ts` (Modify) and `column-resize.spec.ts` (Modify)

`measureFit(header, cells, rootPx)` of § 5, returning rem rounded up, unclamped;
`applyResizeKey` returns `fit` for End. Specs in Chromium on real elements: text wider and
narrower than the cell, a header with and without a sort indicator, a truncated header, padding
included, an empty cell list.

#### 2. `client/projects/wj-grid/src/wj-grid-texts.ts` (Modify) and `wj-grid-intl.spec.ts` (Modify)

`widthFitted`; "End fits" in `resizeStarted`.

#### 3. `client/projects/wj-grid/src/wj-grid.ts` (Modify) and `wj-grid.html` (Modify)

- End performs the fit on the draft, announces `widthFitted` and keeps the edge in view as in
  § 4.4.
- A `dblclick` binding on the handle fits and confirms, clears the pending entry announcement
  and announces only `widthFitted`. It is ignored when either of the last two presses reached
  Dragging, read from the two per-press flags of § 4.1 (added here if PR 1 did not keep them).

#### 4. `client/projects/wj-grid/src/wj-grid-resizing.spec.ts` (Modify)

CUJ 3 (narrows and widens), CUJ 5 (Escape after End restores), a truncated header ends
untruncated after fit, a `dblclick` after a drag does not fit, a double-click announces only
`widthFitted`.

#### 5. `client/projects/wj-grid/README.md` (Modify) and `wj-grid-column.ts` (Modify)

README: fit and its limits. The `resizable` TSDoc gains the fit clause.

### PR 3: touch

Branch from `develop` after PR 2. Shipped, then removed by [#265](./wj-grid-265-header-menu.md) (D6).

#### 1. `client/projects/wj-grid/src/wj-grid.ts` (Modify)

The host `onPointerDown` sets or removes `wj-grid-touch` by `pointerType`;
`onHandlePointerDown` lets a finger drag only from the focused header's handle.

#### 2. `client/projects/wj-grid/src/wj-grid.scss` (Modify)

The touch width token, used as `var(--wj-grid-resize-handle-touch-width, 3rem)`;
`:host(.wj-grid-touch) .header .cell:focus > .resize-handle` gets the touch width and
`touch-action: none`. `:focus`, not `:focus-visible`: a tap usually does not match
`:focus-visible` (`wj-grid.scss:144`).

#### 3. `client/projects/wj-grid/theme/material.scss` (Check, no change)

No width token.

#### 4. `client/projects/wj-grid/src/wj-grid-resizing.spec.ts` (Modify)

A `touch` press widens the focused header's handle to 48 px; a `mouse` press removes it; a
finger drag on another header's narrow handle does not resize (CUJ 7).

#### 5. `client/projects/wj-grid/README.md` (Modify)

Touch resizing, the touch token, and the first-drag gap of § 7.

### Verification Plan

| Check                                                  | Expected                                                                                                                                                                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cd client && npm run format:check && npm run lint`    | pass                                                                                                                                                                                                                |
| `npm test -- --watch=false`                            | pass, new specs included                                                                                                                                                                                            |
| `npm run build && npm run build:grid`                  | pass; `grep "from '" dist/wj-grid/fesm2022/*.mjs` shows only `@angular/*` and `tslib`                                                                                                                               |
| 360, 840, 1280 px                                      | The handle is reachable by drag and by two clicks at each width; restored widths wider than the grid scroll sideways at 360 px; truncated labels show their tooltip                                                 |
| Keyboard only                                          | CUJ 4, 6 (PR 2: CUJ 5); Tab and focus out confirm; after each step the trailing edge is inside the host                                                                                                             |
| Mouse                                                  | CUJ 1, 2 (PR 2: CUJ 3); no text selected during a drag; 10 clicks on handles produce 0 sorts                                                                                                                        |
| Touch (Chrome device emulation and a real phone)       | CUJ 7 two-tap path (PR 1); drag on the focused header (PR 3); the header row pans sideways from other headers                                                                                                       |
| 200 % font size                                        | Header at least 3 rem (48 px at a 16 px root) at the enlarged root; handle and indicator visible                                                                                                                    |
| Light, dark, forced colours                            | Faint line, active line and dashed indicator each at least 3:1 against the header background                                                                                                                        |
| RTL (`dir="rtl"` on the demo grid)                     | Drag follows the pointer within 1/16 rem; ArrowLeft widens                                                                                                                                                          |
| EN/IT at runtime                                       | Hint and announcements switch language without reload; percentages as `Intl` formats them                                                                                                                           |
| NVDA + Chrome, VoiceOver + Safari (after PR 1 phase 5) | Ctrl+Enter reaches the grid in browse and focus modes, or the fallback of § 7 applies; the hint is read; entry, width, confirm and cancel are read once each; record whether percent with no decimals is understood |
| Performance                                            | The results of the NFR scroll and drag checks in the PR 1 description, both passing                                                                                                                                 |
| Provenance                                             | No code or text from another grid (author's statement in each PR)                                                                                                                                                   |

---

_Drafted with EGM_
