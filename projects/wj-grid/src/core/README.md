# core

## Overview

The bottom layer of `@wojciechjablonski/grid-angular` (ADR-0007): public types, texts, pure logic, leaf
services, shared styles and the interface types that features see each other through. Nothing
here knows about a feature or about `WjGrid`.

## Interface

- `model/`: the public types that are the same for every framework (`WjGridColumnBase`,
  `WjGridColumnGroupBase`, `WjGridSortKey`, the filters…), one file for each subject, and the sort helpers.
- `angular/`: the public types that need Angular, for a template or a signal (`WjGridColumn`,
  `WjGridColumnGroup`, `WjGridEditor`, `WjGridApi`, `WjGridRemoteRows`), `WjGridIntl`, and
  `WjGridResolvedColumn`, the column that `features/` and `grid/` work with.
- `i18n/`: the text sets. Their files share the formats of numbers and plurals (`locale-formats.ts`).
- `logic/`: pure functions (order, column widths, pin layout, the header plan of column groups
  and the keys on a group cell, resize maths, navigation, sorting, filtering, visible range,
  dates, placement, `clamp`, `wrapIndex`, widget parking), the key-modifier predicates every
  key handler reads modifiers through (`key-modifiers.ts`), the key rules resize and move mode
  share (`mode-keys.ts`), `capturePointer` with `followPointer`, what drags
  share (`glide.ts`: elements that glide to a new place; `lifted.ts`: elements drawn under the pointer, #947; `swallow-click.ts`: the click after a drag,
  #858) and what is in view (`shown-height.ts`: how much of a grid the page shows, #268, and what a drag in a
  list scrolls, #858). A chart of the marked cells (`chart-*.ts`, #891) is read in three steps: `planChart`
  says which cells are places, series and names, `readChart` reads their numbers, and `drawColumns`,
  `drawBars`, `drawLines` and `drawPie` turn them into paths and texts for a frame, without the DOM.
  `chart-legend.ts` has the words beside them, and `chart-picture-layout.ts` says where all of it is in a picture.
  `icon-paths.ts` has the drawings of the icons (#856).
  The language of the calculated columns (#886) is in `expression-*.ts`: `expression-notation.ts` turns the text a
  person sees into pieces with ids and back, `expression-tree.ts` reads the pieces, `expression-check.ts` checks
  the kinds and makes the function of a row from those of `expression-functions.ts`, and `expression-set.ts` does it
  for expressions that use each other. What is wrong is a code with a place, never an exception, and `problem-text.ts`
  has its words. A cell is read by `cellReader` (`expression-values.ts`), and the only blank is `null`.
  The same language is that of the formulas in cells (#887), which name other rows too. `FormulaRevision`
  (`formula-revision.ts`) is where their calculation starts: it takes the values of a sheet (`formula-sheet.ts`,
  `sheet-rows.ts`) and gives the result of a cell when it is asked for. `formula-reader.ts` understands a text once for all the
  cells that have it, `formula-links.ts` finds the cells and ranges that it names, and `formula-order.ts` says what
  comes first and what is a circle, without recursion. A revision never changes: a change of the rows, or a try,
  makes another one. `formula-moves.ts` has the references of a formula that is copied, and `formula-writing.ts` what is asked to write one: `cell-block.ts` asks it for a fill or a paste, and `features/formulas` for a field.
  `formula-insertion.ts` says where in a formula the reference of a pressed cell can come.
  `features/formulas` puts the results in the columns: `cell-facts.ts` carries what a cell holds next to them, and
  `cell-change.ts` makes every change of a cell, whose `previous` is what the row holds.
- `icon/`: `WjGridIcon`, which draws the signs of the controls and the icons of the menu items (#856):
  [its README](./icon/README.md).
- `services/`: `GridAnnouncer`, `returnFocus` (after a dialog closes), the grids that exchange rows (`row-exchanges.ts`, #289), `PointerDrag` (what the drags over cells and rows share, #289), and the grid's ports (`grid-ports.ts`, #269, #606, #292): a `WeakMap`
  from a `WjGrid` instance to its `PagerPort`, `SortControlPort`, `QuickFilterPort`, `CombinedFilterPort`, `FindPort`, `NotesPort`, `CalculatedColumnsPort`, `CellFormulasPort`, `PivotPort`, `ChartPort`, `StatusPort` and `PanelPort`, so the public paginator,
  sort control, search, filter across columns, find, notes, calculated columns, formulas, pivot, chart, status bar and side panel find a grid from a template reference without a public method on `WjGrid` and
  without keeping a destroyed grid alive.
- `column-list/`: `WjGridColumnList`, the list of every declared column with its boxes and moves, which the column chooser and
  the side panel draw (#292), what it lists (`chooser-item.ts`) and the drag of its rows (#858):
  [its README](./column-list/README.md).
- `export/`: what writes a `WjGridTable` as a file (#290) or prints it (#291: `wjGridPrint` in `print.ts`, with the
  document in `print-document.ts`). `outline.ts` tells which rows are in closed ones. The files: `wjGridCsv`
  (`csv.ts`), `wjGridXlsx` (`xlsx.ts`, with the sheet in `xlsx-sheet.ts`, the notes, only for an app that passes
  `wjGridXlsxNotes`, in `xlsx-notes.ts`, and the package in `zip.ts`) and `wjGridDownload` (`download.ts`).
  `paintPicture` (`chart-picture.ts`, #891) paints a chart as a PNG. `wjGridPdf` (`pdf.ts`, #893)
  writes a PDF from rows (`pdf-rows.ts`) whose columns (`pdf-columns.ts`), lines (`pdf-lines.ts`) and sheets
  (`pdf-sheets.ts`) it finds by itself: a file has no browser that lays it out. What Helvetica
  cannot write is drawn by the browser, once for each glyph (`pdf-drawn-font.ts`). [Its
  design](../../../../docs/designs/wj-grid-893-pdf.md) says what each `pdf-*.ts` has (D14). They know nothing of the
  grid, which imports none of them: an app that does not use them does not have them.
- `remote/`: `wjGridRemoteRows` (`wj-grid-remote-rows.ts`, #283): the rows of a server. The store of the top entries
  (`remote-store.ts`) with what is inside them (`remote-contents.ts`, an interface, #885), the request under way
  (`load-once.ts`), the pages kept (`kept-pages.ts`) and a list that grows by blocks
  (`loaded-list.ts`: what is next, what came already, the end). Rows that the server groups (#785):
  what it is asked for and what is taken of its answers (`remote-reader.ts`), the content of each
  group (`group-contents.ts`; `content-requests.ts`: the requests, by key; `read-groups.ts`: what came) and which row is in which group (`row-places.ts`).
  The rows of a tree, parent by parent (#885, `wjGridRemoteTree` in `wj-grid-remote-tree.ts`):
  `tree-reader.ts` asks, `tree-contents.ts` reads the rows under each row, `read-tree.ts` holds what came,
  `tree-change.ts` moves rows when the app changes them, `sent-tree.ts` is what the grid sees, and
  `tree-warnings.ts` says what the app got wrong. The grid reaches its `RemotePort`
  through `services/remote-ports.ts`, as the paginator reaches the grid's.
- `state-schema/`: `wjGridStateSchema` (#894): the JSON schema for a language model of the app, and its answer read
  into a state of the grid, with the words for it: [its README](./state-schema/README.md). The grid does not use it.
- `draft/`: `wjGridDraft` (#281): changes of cells not saved yet, for the app. The grid does not use it.
- `styles/`: `_direction.scss` (the order and the side of a text the grid did not write, #293),
  `_tokens.scss` (every `--wj-grid-*` property with its fallback; those of the header labels, of the texts
  in the accent colour and of the busy line go first through the text the app gave to the same
  background, so a theme of a few properties stays readable, #854 D3), `_a11y.scss`
  (forced colours, visually hidden), used by the grid, the header menu and the column chooser, and
  `_button.scss` (what a small button shows under the mouse and while pressed, #855, and `turn`, the
  chevron that turns as what it controls opens, #856),
  `_drag.scss` (the slot and the copy of every drag, #858),
  `_field.scss` (the one look of the native fields, selects, checkboxes and radio buttons, in the
  grid, beside it and in the dialogs: a new one takes `frame` or `box`, and of
  the others only the states its template has, #859),
  `_editing.scss` (what a field has in the cell that it edits, and a panel over it, #887),
  `_on-accent.scss` (white or black, whichever reads better on the accent of the app, #859 D5), and
  `_dialog.scss`, what the dialogs share.
- `contracts/`: interface types; `GestureOwner`, `GestureOwnerBase` and `DRAG_THRESHOLD`
  (`gesture-owner.ts`), `KeyHandler` and `KeyOutcome` (`key-handler.ts`), `MenuContributor` and
  `MenuItem` (`menu-contributor.ts`), `MenuStatus` (`menu-status.ts`), `PagerPort` and
  `BoundPager` (`pager-port.ts`: what a grid offers a paginator, and what a bound paginator gives
  back, #269); the commands an owner
  offers (`ColumnReads` and `ColumnCommands`, `FocusCommands`, `TooltipCommands`,
  `GestureCommands`, `ViewMetrics`); and one port per feature (`*-port.ts`), which lists only
  what that feature reads and calls.

[src](../README.md) names the main files of `logic/` and `contracts/`; the others say what they are for
in their TSDoc.

## Invariants

- A file here imports only from `core/`: its own subfolder with `./`, another with `../`. The
  ESLint rule `no-restricted-imports` (`eslint.config.js`, `files: ['**/src/core/**/*.ts']`)
  reports any path matching `^(\.\./){2,}`, which leaves `core/`, and the package alias
  `@wojciechjablonski/grid-angular`.

### Without Angular

`model/`, `logic/`, `export/`, `i18n/` and `state-schema/` import nothing from `@angular/*`, not even a type, and only
from each other: through another folder they would reach Angular again (#797). ESLint reports both, in
the specs too.

- Their functions take a `WjGridColumnBase` or a `ResolvedColumn`, and give back the type of column
  they were given.
- A template is a value they pass on without looking into it. `hasOptions` (`logic/has-options.ts`)
  tells a list of options, or the function that finds them (#786), from the template of an editor, which may be an object or a function.

## Side Effects

- None at import time. `GridAnnouncer` writes the grid's live region. `placement.ts` and
  `grid-widgets.ts` read and write the DOM elements they are given; `capture-pointer.ts`
  captures a pointer on the element given, and listens on the document while a press is followed. `wjGridDownload` clicks a link, and `wjGridPrint` adds an
  `iframe` to the page for as long as it prints. Everything else is pure.

## Verification

- Run: `ng lint wj-grid`, `ng test wj-grid --include='**/core/**/*.spec.ts'`
