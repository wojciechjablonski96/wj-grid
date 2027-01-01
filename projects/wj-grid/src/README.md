# src

## System Overview

The source of `@wojciechjablonski/grid-angular`. `WjGrid` (`grid/wj-grid.ts`) is the only component
consumers use: an OnPush, signal-based, virtualized WAI-ARIA data grid. It builds its owners in
dependency order and hands each feature class its own port, a narrow interface in `core/contracts/`;
each feature owns one interaction and has a folder in `features/`. Pure helpers hold the logic that can be tested without a DOM
(order, resize keys, navigation, sorting, virtual range, placement). `public-api.ts` is the package
entry point; everything it does not export is internal.

The files sit in three layers. A layer imports only from the layers below it, and ESLint's
`no-restricted-imports` (`../eslint.config.js`, at `error`, in the pre-commit hook too) reports
any import that breaks this:

- [core](./core/README.md): public types, texts, pure logic, leaf services and the interface
  types (`core/contracts/`). It imports only from `core/`.
- [features](./features/README.md): one folder per interaction. A feature imports from `core/`
  and from its own folder, and reaches the rest of the grid only through its port.
- [grid](./grid/README.md): the component, the models it owns, the key router and the gesture
  list, and the DOM specs. It imports from `core/` and `features/`.

Five folders of `core/` do not depend on Angular, not even through a type: `model/`, `logic/`,
`export/`, `i18n/` and `state-schema/` ([core](./core/README.md#without-angular), #797). They are what a grid for another
framework can take as it is.

One folder adds a rule inside its own layer: the parts of `features/resizing/` import down only
(`HandleDrag` and `ResizeMode` import `ResizeWidths`; none imports the facade `ColumnResizing`
or another part), through `resizingPart(...)` in the same ESLint file
([design 445](../../../docs/designs/wj-grid-445-split-column-resizing.md)).

The other coding rules, and the size and complexity limits lint checks, are in
[CODING_STANDARDS.md](../CODING_STANDARDS.md).

## Subdirectories & System Boundaries

- [core](./core/README.md): `model/`, `angular/`, `i18n/`, `logic/`, `services/`, `styles/`, `contracts/`, and
  what more than one part or the app alone uses: `column-list/`, `draft/`, `export/`, `remote/`,
  `state-schema/`.
- [features](./features/README.md):
  - [focus](./features/focus/README.md): the active cell and DOM focus;
  - [tooltip](./features/tooltip/README.md): the truncated-text popover;
  - [sorting](./features/sorting/README.md): header and menu sorts, the only writer of `sort`;
  - [collapsing](./features/collapsing/README.md): the toggle of a collapsible column group;
  - [resizing](./features/resizing/README.md): handle drag, fit, resize mode, width resets;
  - [reordering](./features/reordering/README.md): move mode and mouse drag;
  - [pinning](./features/pinning/README.md): the pin items of the header menu;
  - [menu](./features/menu/README.md): the menus of headers and of cells, and their popover;
  - [filtering](./features/filtering/README.md): the filter items of the menu, the filter dialog,
    the filter row, the filters in words (#273) and the search (#274);
  - [cell-selection](./features/cell-selection/README.md): the cells the user marks (#276);
  - [editing](./features/editing/README.md): one cell in a control (#279), and rows edited one by one (#281);
  - [validation](./features/validation/README.md): the errors the app tells (#280);
  - [history](./features/history/README.md): undo and redo (#281);
  - [selection](./features/selection/README.md): the rows the user selects (#275);
  - [row-grouping](./features/row-grouping/README.md): rows in groups (#285);
  - [tree](./features/tree/README.md): rows that open to the rows under them (#286);
  - [row-detail](./features/row-detail/README.md): what the app shows under a row (#287);
  - [full-width-row](./features/full-width-row/README.md): rows that are one cell (#288);
  - [row-moving](./features/row-moving/README.md): rows the user moves, within a grid and to another (#289);
  - [column-chooser](./features/column-chooser/README.md): Hide column, Columns… and the
    chooser dialog;
  - [pagination](./features/pagination/README.md), [side-panel](./features/side-panel/README.md) and
    [status-bar](./features/status-bar/README.md): components the app places next to the grid;
  - [cards](./features/cards/README.md): the template of the card layout (#328).
- [grid](./grid/README.md): `WjGrid`, `ColumnModel`, `RowModel`, `RowLayout`, `GridView`,
  `LayoutSwitch`, `KeyRouter`, `GestureList`, `ClickGate`, `LateBound`, and the DOM specs with
  `testing/grid-dom.ts`.
- `public-api.ts`: the package's entry point and its only boundary. Everything it does not
  export is internal and can change in any release.

### Public API

`etc/wj-grid.api.md` lists every export with its members and types. It is generated
(`npm run api:grid`) and committed, so a change of the API shows in its diff. What each member does
is in its TSDoc, which the reference of the documentation is built from. They are not listed again
here. What is exported, by area:

| Area                 | Exports                                                                                                                                                                                                                      | Files                                                                                |
| :------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- |
| The grid             | `WjGrid`, `WjGridApi`, `WjGridState`, `WjGridDensity`, `WjGridClass`                                                                                                                                                         | `grid/wj-grid.ts`, `core/angular/`, `core/model/`                                    |
| In a cell or a page  | `WjGridSparkline`, `wjGridSparklineText` and their types                                                                                                                                                                     | `features/sparkline/`, `core/logic/sparkline-text.ts`                                |
| Templates            | `WjGridCard`, `WjGridRowDetail`, `WjGridFullWidthRow`, `WjGridRowGroupLabel` and their contexts                                                                                                                              | their folders in `features/`                                                         |
| Next to the grid     | `WjGridCalculatedColumns`, `WjGridCombinedFilterBar`, `WjGridFind`, `WjGridNotes`, `WjGridPaginator`, `WjGridQuickFilter`, `WjGridSidePanel`, `WjGridSortControl`, `WjGridStatusBar`                                         | their folders in `features/`                                                         |
| Columns              | `WjGridColumn`, `WjGridColumnGroup`, what they are made from (`WjGridColumnBase`, `WjGridColumnGroupBase`) and what their members take                                                                                       | `core/angular/`, `core/model/wj-grid-column-base.ts`, `wj-grid-column-group-base.ts` |
| Sort and filters     | `WjGridSortKey`, `WjGridFilters` and the filters of a column, `WjGridCombinedFilter`                                                                                                                                         | `core/model/wj-grid-sort.ts`, `wj-grid-filter.ts`, `wj-grid-combined-filter.ts`      |
| Cells                | `WjGridCellRange`, `WjGridCellsChange`, `WjGridEditor`, `WjGridEditorBase`, `WjGridEditorOption`, `WjGridEditorOptionsLoad`, `WjGridOptionsRequest`, `WjGridRowEditEnd`, `WjGridNote`, `WjGridNoteChange`, `WjGridNotePlace` | `core/angular/`, `core/model/`                                                       |
| Rows                 | `WjGridRowSelection`, `WjGridSelectAllRows`, `WjGridTreeSelection`, `WjGridAggregate`, `WjGridLazyChildren`, `WjGridRowsMove`, `WjGridRowExchange`, `WjGridRowsReceive`                                                      | `core/model/`                                                                        |
| Menus                | `WjGridCellMenu`, `WjGridHeaderMenu`, `WjGridMenuItem`                                                                                                                                                                       | `core/model/wj-grid-menu.ts`                                                         |
| Texts                | `WjGridIntl`, `WJ_GRID_EN`, `WJ_GRID_IT`, `WjGridTexts`, `WjGridTextSet`                                                                                                                                                     | `core/angular/`, `core/i18n/`                                                        |
| Out of the grid      | `WjGridTable`, `wjGridCsv`, `wjGridXlsx`, `wjGridXlsxNotes`, `wjGridPrint`, `wjGridPdf`, `wjGridDownload`                                                                                                                    | `core/model/wj-grid-table.ts`, `core/export/`                                        |
| Functions of the app | `wjGridRemoteRows` (rows of a server), `wjGridRemotePivot` (and a pivot of them), `wjGridDraft` (changes not saved yet), `wjGridChangeRows`, `wjGridMoveRows` (the new array)                                                | `core/remote/`, `core/draft/`, `core/logic/`, `core/model/`                          |

Most of these types do not depend on the framework, and a version of the grid for another one would
have the same (#797). Those that do are Angular's:

- the components and the directives, `WjGridApi` and `WjGridIntl`;
- what holds a template or a signal: `WjGridColumn`, `WjGridColumnGroup`, `WjGridEditor`,
  `WjGridRemoteRows`, `WjGridDraft` and `WjGridDraftOptions`, with the functions `wjGridRemoteRows`
  and `wjGridDraft`;
- the contexts of the templates that name a column or a control of Angular: `WjGridCellContext`,
  `WjGridEditorContext`, `WjGridCardContext`, `WjGridColumnGroupLabelContext`.

`WjGridColumn`, `WjGridColumnGroup` and `WjGridEditor` are made from `WjGridColumnBase`,
`WjGridColumnGroupBase` and `WjGridEditorBase`, which take the type of a template as a parameter. A new
member goes in the base, unless it is a template.

What the types do not say:

- `stateChange` is emitted once per user action that changed a model of `WjGridState`; never for
  `initialState`, `setState` or bindings (#266). `initialState` is read once, before the first render.
- Not in `WjGridState`: `selectedKeys`, `openRows` and `openRowDetails`, which are about rows.
- The content slots (`ng-content`, by attribute) are `[wjGridError]`, `[wjGridLoading]` and
  `[wjGridEmpty]`: `error` shows the first even with rows; without rows, `loading` shows the second,
  else the third.
- A component next to the grid takes it in `for`, a template reference to a `wj-grid`.
- Column presets (spread, grid-wide `map`) are an app pattern documented in the TSDoc of
  `WjGridColumn`, not package API.

### Internal classes and helpers

Internal feature classes (each built with its port from `core/contracts/`, e.g. `FocusPort<T>`
for `GridFocus`; no port holds a `WritableSignal`, `grid/ports.spec.ts`):

- `GridFocus` (`features/focus/grid-focus.ts`): the active cell and DOM focus, the only writer
  of both; `active` (read only), `activate`, `reclaim`, `holds`, `openCellAt`, `closeCell`,
  `focusTarget`, `sync`, `onFocusIn`, `onFocusOut`, `onInteractionKey`, `onKey`, `observeWidgets`.
- `CellTooltip` (`features/tooltip/cell-tooltip.ts`): the truncated-text popover.
- `ColumnResizing` (`features/resizing/column-resizing.ts`): handle drag, double-click fit, keyboard
  resize mode, width resets; a `GestureOwner`. It delegates the press to `HandleDrag` (with `Press`,
  `features/resizing/press.ts`), resize mode to `ResizeMode` and the width math to `ResizeWidths`.
- `MoveMode` (`features/reordering/move-mode.ts`): keyboard and click move mode of a column or a
  group (#447); `unitText`, `confirmMove`; a `GestureOwner`.
- `ColumnDrag` (`features/reordering/column-drag.ts`): mouse drag of a header or a group cell
  (#447), inside its pin side, with the columns in the order of the drop (#857);
  `isDragging`, `unitIds` and `picture` signals; a `GestureOwner`. The cells of the unit follow
  the pointer (`ColumnLift`, #947). Its press is `ColumnPress`
  (`features/reordering/column-press.ts`), and `WjGridDraggedColumn` draws what is dragged.
- `GestureList` (`grid/gestures.ts`): the gesture owners; `register`, `current`, `busy`,
  `tooltipSuppressed`, `endGesture`. `ClickGate` (`grid/click-gate.ts`): `press`,
  `swallowNext`, `clear`, `consume`.
- `KeyRouter` (`grid/key-router.ts`): `route`, the keyboard contract below.
- `ColumnModel` (`grid/column-model.ts`): the columns as shown (`resolved`, `layout`,
  `pinLayout`, `displayOrder`, `solvedWidths`…), the width draft and the move preview; the only writer of
  `order`, `visibility`, `pinning` and `widths` (`move`, `setVisible`, `pin`, `resize`,
  `resetWidth`, `resetAllWidths`, `resetColumns`).
- `ColumnArrangement` (`grid/column-arrangement.ts`, #447): the order part of `ColumnModel`
  (`effectiveIds`, `displayOrder`, the move preview), which `ColumnModel` builds and forwards; it
  writes no model.
- `RowModel` (`grid/row-model.ts`): the rows as shown (`items`, `keys`, cut to the bound
  paginator's range after sorting and filtering, #272), the effective sort keys, `sortState` and
  `secondaryKeys`.
- `GridSortControl` (`grid/grid-sort-control.ts`, #606): the grid's `SortControlPort`, for
  `wj-grid-sort-control`: whether it shows, the columns it offers, and the calls to `GridSorting`
  and `GridFocus`.
- `GridPanel` (`grid/grid-panel.ts`, #292): the grid's `PanelPort`, for `wj-grid-side-panel`: its columns and filters, and
  the calls to `ColumnChooserState`, `GridFiltering` and `FilterDialogState`.
- `GridStatus` (`grid/grid-status.ts`, #292): the grid's `StatusPort`, for `wj-grid-status-bar`: the rows in words,
  the marked cells to add up, and the sum the grid says with their number.
- `GridPager` (`grid/grid-pager.ts`, #269): the grid's `PagerPort`, registered under the grid
  component; `range`, `bind`, `viewChanged` (after a user sort: page 0, D5), `showStart`, `announce`.
- `RowLayout` (`grid/row-layout.ts`, #268): where each row sits (`mode`, `offsetOf`,
  `heightOf`, `indexAt`, `minHeightOf`, `total`), the rendered `range`, where a Page key lands
  (`pageTarget`), and the measured heights of rows sized by their content (`measured`).
- `RowAnchoring` (`grid/row-anchoring.ts`, #282): keeps the rows in view in place when the app changes its rows, through `DataScroll.moveTo`.
  `wjGridChangeRows` (`core/logic/row-changes.ts`): makes the new array, for the app; the grid does not use it.
- `RowMeasure` (`grid/row-measure.ts`, #268): the one `ResizeObserver` of rows sized by their
  content, while that mode lasts; it gives `RowLayout` their heights and keeps the anchor row in
  place (`core/logic/row-anchor.ts`). The `MeasuredRow` directive (`grid/measured-row.ts`)
  registers each rendered data row with it.
- `LayoutSwitch` (`grid/layout-switch.ts`, #328): what happens when the table turns into cards or
  back: it ends the gesture, closes the open menu and keeps the row in view in place.
- `GridFiltering`, `FilterDialogState` (`features/filtering/`, #273): the only writer of `filters`
  for a user action, the filters in words, and the dialog; with `WjGridFilterCell`, a cell of the
  filter row; see its README.
- `CellSelection`, `RangeDrag`, `CellFill`, `CellClipboard` (#277), `CellCommands` (#278), `PointerCells` (`features/cell-selection/`, #276): the only writer of the marked
  range, the gesture that marks with the mouse, and the cell under a pointer.
- `CellEditing`, `WjGridCellEditor` (`features/editing/`, #279): the only writer of the cell that is edited, and its built-in
  controls. `OptionList`, `OptionLoads`, `WjGridOptionSearch` (#786): the list of options that is searched in a cell, the
  questions to the app's function that finds them, and what draws it.
- `RemoteLink` (`grid/`, #283): `remote`. `wjGridRemoteRows` (`core/remote/`): reads the pages of a server.
  With `loadGroups` the server also groups (#785): `GroupContents` (`core/remote/`) keeps what was read of
  each group, `ServerGroups` (`grid/`) makes the group rows of it, `ContentQueue` (`grid/`) asks for those in view.
  `wjGridRemotePivot` (`core/remote/`, #889): the server also makes a pivot; `PivotReader` reads its
  groups and columns, `PivotAnswers` holds the columns. `PivotPlaces` (`grid/`) has the pivot that is asked for and
  the one that is shown.
- `RowEditing` (`features/editing/`, #281): `rowEditEnd`. `wjGridDraft` (`core/draft/`): changes not saved yet, for the app; the grid does not use it.
- `CellHistory` (`features/history/`, #281): undo and redo of cells. `CellClear` (`features/cell-selection/`): Delete.
- `CellErrors` (`features/validation/`, #280): announces the errors of the cells the user changed.
- `RowSelection` (`features/selection/row-selection.ts`, #275): the only writer of `selectedKeys` for a
  user action; `isSelected`, `onKey`, `notePress`, `onMouseDown`, `onClick`.
- `QuickFiltering` (`features/filtering/quick-filtering.ts`, #274): the only writer of `quickFilter`
  for a user action, from `WjGridQuickFilter`, the public search field next to the grid.
- `FindSession` and `FindPainter` (`features/find/`, #882): what is found, the current match and the marks, for
  `WjGridFind`, the public field next to the grid. They write no state of the grid.
- `WjGridCalculatedColumns` (`features/calculated-columns/`, #886): the columns made from `calculatedColumns`, which the grid puts after those of the app.
- `WjGridFormulas` (`features/formulas/`, #887): the results of the formulas in cells, in columns that take the place of the app's, and what a text is as a formula, for the parts that write cells. It writes no state of the grid.
- `WjGridPivotPanel` (`features/pivot/`, #888): the columns of a pivot, which the grid shows in place of the app's, and the rows that each of their cells counts. Its panel writes `groupBy` and `pivot` for a user action. What reads the rows of the app, such as a filter, reads the app's columns, and what draws reads the shown ones: `GridColumns` (`grid/grid-columns.ts`) has both lists.
- `WjGridNotes` (`features/notes/`, #892): the notes of the cells, for the grid to draw, and the dialog that writes them. It writes no state of the grid.
- `WjGridChart` (`features/chart/`, #891): the chart of the marked cells, next to the grid. It writes no state of the grid.
- `WjGridSparkline` (`features/sparkline/`, #890): a small chart for the template of a cell. It knows nothing of the grid;
  its paths and words are in `core/logic/sparkline.ts` and `sparkline-text.ts`.
- `CombinedFiltering` (`features/filtering/combined-filtering.ts`, #787): the only writer of
  `combinedFilter` for a user action, from `WjGridCombinedFilterBar`, the public control next to the grid.
- `RowGrouping` (`features/row-grouping/`, #285): the only writer of `openRowGroups` for a user action, and of `groupBy` with the
  panel of a pivot: Enter and the arrows on a group row, its click, and items of the header menu.
- `ContentLoads` (`features/content-gap/`, #785): asks a server for the rest of a content for the user.
- `TreeToggle` (`features/tree/`, #286): the only writer of `openRows`. `ChildLoads` loads the rows under
  a row the user opens, and is the only writer of what came of each load.
- `RowDetailToggle` (`features/row-detail/`, #287): the only writer of `openRowDetails`.
- `RowMoving`, `RowDrag`, `RowExchange` (`features/row-moving/`, #289): move mode for rows, the drag of a
  handle, and rows given to another grid. They write no model: they ask the app.
- `GridSorting` (`features/sorting/grid-sorting.ts`): the only writer of `sort`;
  `sortFromHeader`, `sortFromMenu`, `sortSentence`, `onKey` (Enter on a sortable header), and the
  sort items of the header menu.
- `GroupCollapsing` (`features/collapsing/group-collapsing.ts`): `toggle` and `onKey` (Enter on
  a collapsible group cell); writes `openColumnGroups` only through `ColumnModel.setGroupOpen`.
- `GridView` (`grid/grid-view.ts`): what the template renders besides the models (`rendered`,
  `headers`, `anyMenu`, `headerHeight`, `bodyPadding`) and `pageTarget`, the `ViewMetrics` of
  `GridFocus`.
- `LateBound` (`grid/late-bound.ts`): a holder bound once in the constructor, for the three values
  built after their readers (`MenuStatus`, `ViewMetrics`, `HeaderTexts`); reading it before `bind` throws in dev
  mode.
- `warnInDevMode` (`grid/dev-warnings.ts`): the dev-mode warnings about corrected inputs, and about
  rows taller in all than a browser lays out (`MAX_ROWS_HEIGHT`, #714).
- `GridAnnouncer` (`core/services/grid-announcer.ts`): `announcement`, `announce`, `announceLater`,
  `cancel`.
- Menus: [menu](./features/menu/README.md) (`HeaderMenuState`, `CellMenuState` (#278), `MenuPress` for right clicks and
  held fingers, `WjGridMenu`). A header's items come from the `MenuContributor`s
  (`core/contracts/menu-contributor.ts`), a cell's from the app, `CellEditing` and `CellCommands`.
- `ColumnPinning` (`features/pinning/column-pinning.ts`): the pin items of the header menu.
- Column chooser: [column-chooser](./features/column-chooser/README.md) (`ColumnChooserState`,
  `WjGridColumnChooser`).

Internal pure helpers:

- `core/logic/column-widths.ts`: `columnWidths` (the CSS flex algorithm, growing only: each
  shown column's width in rem, rounded to 1/64 rem without exceeding the grid, #264),
  `sizingOf`, `sameWidths`; types `ColumnSizing`, `SizedColumn`. Once the grid is measured,
  every column is bound at a fixed rem width from it, so the `flex` ratios are exact whatever
  the cell padding.
- `core/logic/width-draft.ts`: `columnDraft`, `isDraftOf`, `draftedWidth`; type `WidthDraft`, the widths shown
  while a resize goes on. `core/logic/group-widths.ts` (#448): `groupBounds`, `distributeWidth`, how
  the width of a group is shared among its columns.
- `core/logic/column-range.ts`: `columnRange`, the scrolling columns to render.
  `core/logic/body-columns.ts`: `bodyColumns`, those of a data row with the gaps between them.
- `core/logic/column-spans.ts` (#288): `spansIn`, `spanOver`, `spannedColumns`, `nextCellOver`, cells over
  several columns. `core/logic/row-runs.ts` (#288): `joinsRows`, `viewStartAt`, values shown once for
  several rows.
- `core/logic/can-hide.ts`: `canHide`. `core/logic/chooser-tree.ts`: `chooserTree`, the columns of the chooser in
  their groups.
- `core/logic/header-target.ts`: `sameTarget`, `identityOf`; type `HeaderTarget`, the column or the fragment of a
  group that a resize or a menu belongs to. `core/logic/header-description.ts`: `descriptionOf`,
  `repeatsHeader`.
- `core/logic/group-collapse.ts`: which groups can close, one inside the other too
  (`collapseStates`), and the columns their state hides (`hidingGroups`) (#264; #888, D8).
- `core/logic/shown-columns.ts`: `hiddenReasons`, `sameReasons`, `shownColumns`; type
  `HiddenReason`.
- `core/logic/column-order.ts`: `effectiveOrder`, `move`, `duplicateIds`, `applyMoveKey`,
  `sameTarget`, `edgeScrollStep`, `sameShown`, `EDGE_SCROLL_SPEED`; types `MoveTarget`, `MoveSide`, `MoveDirection`, `MoveEffect`,
  `MoveKeyResult`, `MoveContext`, `HeaderBounds`.
- `core/logic/column-moves.ts` (#447): `originOf`, `moveBlock`, `isArranged`, `regather`,
  `unitIds`, `legalPlacements`, `nearestPlacement`, `limitGroup`; types `MoveUnit`,
  `MoveGroups`, `Placement`. A move is legal when the order stays arranged: each kept group in one
  run per pin side.
- `core/logic/pin-layout.ts`: `chosenSides`, `pinSideOrder`, `pinLayout`, `samePinLayout`,
  `wouldPause`, `pinSideOf`, `fragmentPin`, `PIN_SHARE`, `NO_PIN_LAYOUT`; types `PinSide`,
  `PinnedColumn`, `PinLayout`, `FragmentPin`.
- `core/logic/column-groups.ts`: `headerPlan`, `chainOf`, `sameHeaderPlan`, `NO_HEADER_PLAN`;
  types `HeaderPlan`, `GroupCell`, `Spacer`, `GroupRowItem`, `PlannedColumn`, `PlannedGroup`.
- `core/logic/group-navigation.ts`: `nextGroupCell`, `activeFragment`, `recoverGroupFocus`,
  `focusOnFragment`, `fragmentKeyOf`; types `GroupPosition`, `PlacedFragment`.
- `core/logic/filter-navigation.ts` (#273): `nextFilterCell`, `recoverFilterFocus`,
  `filterFocusAt`; type `FilterPosition`.
- `core/logic/control-columns.ts` (#275, #289, #883): `isControlColumn`, a column without data, and `withControlColumns`,
  what the grid reads of a `rowSelector`, `rowHandle` or `rowNumber` column. Every part of the grid gets the columns after it, the development warnings the input.
- `core/logic/row-numbers.ts` (#883): the number of each shown row, closed groups and trees counted, and the
  width of their column.
- `core/logic/cell-range.ts` (#276): `rectBetween`, `isOneCell`, `edgesAt`, `dataColumnNear`.
- `core/logic/clipboard-table.ts` (#277): `writeText`, `writeHtml`, `readTable`.
- `core/logic/parse-text.ts` (#277): `textReader`, how a column takes a pasted text; `isSameText`.
- `core/logic/cell-editor.ts` (#279): `cellEditor`, what a cell is edited with; `canEdit`.
- `core/logic/option-search.ts` (#786): `foldOptions`, `searchOptions`, `activeOption`, `indexOfValue`, `longestLabels`.
- `core/logic/undo-steps.ts`, `core/logic/cell-clear.ts` (#281): the steps of undo, and what emptying cells changes.
- `core/logic/cell-change.ts` (#887): `cellChange`, a change with what the row held; `hasFormulaAt`.
- `core/logic/formula-insertion.ts` (#887): `takesReference`, where a press writes a reference in a formula.
- `core/logic/cell-validation.ts` (#280): `refusalOf`, `errorOf`, `cellName`.
- `core/logic/cell-paste.ts` (#277): `pasteBlock`.
- `core/logic/changed-cells.ts` (#284): `changedColumns`, `looksSame`, the cells that flash.
- `core/logic/table-cell.ts` (#290): `tableCell`, a cell for a file. `core/logic/formula-sign.ts`:
  `FORMULA_SIGN`, a text that a spreadsheet could run.
- `core/logic/cell-fill.ts` (#276): `fillChanges`, `isEditableAt`, `mayBeEditable`.
- `core/logic/row-selection.ts` (#275): `rangeBetween`, `withRange`, `toggleAll`.
- `core/logic/group-rows.ts` (#285): `groupRows`, `shownItems`, `isAppRow`, `appRowsOf`; `GroupRow`, and types
  `GroupItem` and `DataItem`, a row as displayed. `core/logic/group-footer.ts`: `GroupFooter`.
  `core/logic/aggregates.ts`: `totalOf`, `sumOf`. `core/logic/stuck-groups.ts`: `groupSpansOf`,
  `stuckGroupsAt`, the group rows that stay in view.
- `core/logic/row-tree.ts` (#286): `treeLinks`, `rowTree`, `matchesAndAbove`, `shownTree`, `closedAround`.
  `core/logic/tree-selection.ts`: `withDescendants`, `countsUnder`. `core/logic/row-load.ts`: types
  `RowLoad` and `LoadPhase`, what came of loading the rows under one.
- `core/logic/row-places.ts` (#289): `rowPlaces`, `placeBeside`, `outwards`, `areBeside`, where moved rows may
  go. `core/logic/tree-places.ts`: `treePlaces`, the same in a tree. `core/logic/group-moves.ts`:
  `GroupEntry`, the values that put rows in another group.
- `core/logic/row-sections.ts`: `placeOf`, `rowOf`, `lastRow`, `dataIndexOf`, `sectionPageTarget`, the logical
  rows of the pinned and the data rows. `core/logic/kept-row.ts`: `keptRow`, the row in view that a
  change of the rows keeps in place.
- `core/logic/quick-filter.ts` (#274): `wordsOf`, `searchTexts`, `quickTest`; type
  `SearchedColumn`.
- `core/logic/find-matches.ts` (#882): the needle, the matches as numbers in order, the next one from a place,
  and the occurrences in a text. `core/logic/text-fold.ts`: `textFold`, `foldWithPlaces`.
- `core/logic/resize-width.ts`: `roundNearest`, `roundUp`, `clampWidth`, `pointerWidth`,
  `applyResizeKey`, `usableWidth`, and `measureFit` (reads the DOM); types `ResizeModeState`,
  `ResizeEffect`, `ResizeKeyResult`.
- `core/logic/mode-keys.ts`: `IGNORED`, `isHorizontalArrow`, `isIgnoredInModalMode`; type
  `ModeKey` (the key rules resize and move mode share).
- `core/logic/key-modifiers.ts`: `isCtrlOrMeta`, `hasCtrlMetaOrAlt`, `hasAnyModifier`,
  `isShiftF10`; type `ModifierFlags` (CODING_STANDARDS.md, Key modifiers).
- `core/logic/wrap-index.ts`: `wrapIndex`. `core/logic/capture-pointer.ts`: `capturePointer`
  (`setPointerCapture` that ignores a pointer already gone), `followPointer` (its events until the
  press ends, also when the pressed element goes).
- `core/contracts/gesture-owner.ts`: `GestureOwner`, `GestureOwnerBase`, `DRAG_THRESHOLD`.
- `core/contracts/key-handler.ts`: `KeyHandler`, `KeyOutcome`.
- `core/logic/grid-navigation.ts`: `nextCell`, `recoverFocus`, `cellFocusAt`, `cardFocusAt`,
  `RESERVED`; types `GridMode`, `GridPosition`, `ActiveCell` (`CellFocus | GroupFocus |
FilterFocus`),
  `GridDims`, `KeyMods`, `HomeColumn`, `FocusRecovery`.
- `core/logic/detail-navigation.ts` (#287): `nextDetailCell`, `masterCellOf`, `detailUnder`.
  `core/logic/arrow-direction.ts`: `arrowDirection`, an arrow that opens or closes.
- `core/logic/focus-target.ts`: `findFocused`, `focusAfterInput` (the focus given after a render, with its
  ring after a key), `isDateField`. `core/logic/scroll-to-nearest.ts`: `scrollToNearest`, for every
  scroll of the grid to a data cell (#789). `core/services/return-focus.ts`: `returnFocus`, after a dialog
  closes; `core/services/form-dialog.ts`: `FormDialog`, a modal dialog with a form that people may leave unsaved. `core/logic/shadow-root.ts`: `focusedFrom`, `isFrom`, `listenToScrolls`, `topmostAt`,
  `parentAcrossRoots`: use them in place of what stops at a shadow root, as
  `document.activeElement` does.
- `core/logic/grid-layout.ts`: `layoutFor`, table or cards by the grid's width (#328).
- `core/logic/placement.ts`: `isTruncated`, `placeTooltip`, `placeMenu`; types `Size`, `Box`.
- `core/logic/grid-widgets.ts`: `parkWidgets`, `widgetsOf`, `unparkWidgets`, `reparkWidgets`.
- `core/logic/resolve-column.ts`: `resolveColumn`, `ResolvedColumn` (`WjGridResolvedColumn` in
  `core/angular/`, with the column of Angular), `WjGridBounds`,
  `DEFAULT_MIN_WIDTH`, `MAX_RESIZE_WIDTH`.
- `core/logic/sort-rows.ts`: `sortColumn`, `sortRows`, `SortColumn`, `SortSpec`.
  `core/logic/sort-changes.ts` (#282): `orderAfter`, the order after a few rows changed.
  `core/logic/text-order.ts`: `textOrder`, how a locale orders texts.
- `core/logic/grid-state.ts` (#266): `sanitizeState`. `core/logic/same-data.ts`: `isSameData`.
  `core/logic/own-value.ts`: `ownValue`, what a record holds itself, for a key of the app.
- `core/logic/filter-rows.ts` (#272): `effectiveFilter`, `allowedKeys`, `conditionsAlone`, `withoutAndValues` (#884),
  `filterTest`, `filterRows`, `conditionFit`, the operators;
  types `RowTest`, `FilterColumn`, `ConditionFit`. `core/logic/text-fold.ts`: `textFold`, texts that
  match whatever the case and the accents. `core/logic/value-key.ts`: `valueKeyOf`, `dayOf`.
  `core/logic/distinct-values.ts`: the values of a column with their counts (#273).
  `core/logic/combined-filter.ts` (#787): `effectiveCombinedFilter`, `combinedTest`,
  `combinedConditions`, `isCombinedGroup`, on top of `filter-rows.ts`.
  `core/logic/sanitize-filters.ts`: `sanitizeFilters`, `sanitizeCombinedFilter`. `core/logic/blank.ts`: `isBlank`,
  `isOrderedNumber`. `core/logic/plain-object.ts`: `isPlainObject`.
- `core/model/wj-grid-sort.ts` (internal part): `effectiveKeys`, `applySortAction`,
  `applySortChoice`, `applySortCommand`, `WjGridSortCommand`.
- `core/logic/clamp.ts`: `clamp`.
- `core/contracts/sort-control-port.ts`: `SortControlPort`, `SortControlColumn`.
- `core/contracts/panel-port.ts`: `PanelPort`, `PanelColumns`, `PanelFilter`. `core/column-list/`: `WjGridColumnList`,
  `ChooserItem` and its parts (#292); `ColumnListDrag` and `ListPlace`, how its rows are dragged (#858).
- `core/contracts/status-port.ts`: `StatusPort`, `MarkedCells`. `core/logic/marked-totals.ts`: `markedTotals` (#292).
- The chart of the marked cells (#891). `core/contracts/chart-port.ts`: `ChartPort`. `core/logic/chart-cells.ts`: types
  `ChartCells`, `ChartSource`, what the grid gives. `core/logic/chart-plan.ts`: `planChart`, `swapChart`.
  `core/logic/chart-data.ts`: `readChart`, `drawnSeries`. `core/logic/chart-names.ts`: what the names share.
  `core/logic/chart-scale.ts`: `chartScale`, `tickLabels`. `core/logic/chart-text.ts`: `fitName`,
  `wrapText`.
  `core/logic/chart-shapes.ts`: `ChartFrame`, `ChartDrawing`; `chart-axis.ts` and `chart-bands.ts`, what the
  drawings share; `chart-columns.ts`, `chart-bars.ts`, `chart-lines.ts` with `chart-markers.ts`, and
  `chart-pie.ts`: one drawing each. `chart-legend.ts`: `legendOfSeries`, `legendOfPie`. "Save as picture":
  `chart-picture-layout.ts` (`layOutPicture`, where everything is) and `core/export/chart-picture.ts` (`paintPicture`,
  the canvas).
- `core/services/remote-ports.ts` (#283): `registerRemotePort`, `remotePortOf`, how the grid reaches what is behind
  a `wjGridRemoteRows`. `core/services/pointer-drag.ts`: `PointerDrag`, what the drags over cells and
  rows share.
- `core/contracts/find-port.ts`: `FindPort`, `FindRow`, `FindColumn`, `DrawnValue` (#882).
- `core/contracts/calculated-columns-port.ts`: `CalculatedColumnsPort`, `CalculatedColumns` (#886).
- `core/contracts/pivot-port.ts`: `PivotPort`, `Pivot`, `PivotChange` (#888).
- `core/contracts/cell-formulas-port.ts`: `CellFormulasPort`, `CellFormulas`; `core/contracts/formula-editor.ts`:
  `FormulaCell`, `FormulaEditor` (#887). `core/services/editing-popover.ts`: `showAt`, `showOver`, `showUnder`, `whenPageMoves`, what shows over or
  under a cell while it is edited.
- `core/contracts/notes-port.ts`: `NotesPort`, `CellNotes` (#892).
- `core/contracts/pager-port.ts`: `PagerPort`, `BoundPager`, `RowRange`.
  `core/services/grid-ports.ts`: `registerGridPorts`, `gridPortsOf`.
  `features/pagination/pager-math.ts`: the page arithmetic of the paginator.
- `core/logic/dom-id.ts`: `domIdPart`.
- `core/logic/to-date.ts`: `toDate`. `core/logic/visible-range.ts`: `visibleRange`, `VisibleRange`.

## Ownership

Each piece of state has one owner, the only class that writes it. Other classes read it through
their port, or change it by calling one of the owner's commands. No port holds a
`WritableSignal` (`grid/ports.spec.ts` checks this at compile time).

| State                                                                                    | Owner                | Written through                                                                                          |
| :--------------------------------------------------------------------------------------- | :------------------- | :------------------------------------------------------------------------------------------------------- |
| `order`, `visibility`, `pinning`, `widths` models; the width draft; the move preview     | `ColumnModel`        | `move`, `setVisible`, `pin`, `resize`, `resetWidth`, `resetAllWidths`, `resetColumns`, the drafts        |
| `openColumnGroups` model                                                                 | `ColumnModel`        | `setGroupOpen`, from `GroupCollapsing`                                                                   |
| `sort` model                                                                             | `GridSorting`        | `sortFromHeader`, `sortFromMenu`, the sort menu items                                                    |
| `filters` model                                                                          | `GridFiltering`      | `applyFilter`, `clearAll`, from the filter menu items and dialog                                         |
| `selectedKeys` model                                                                     | `RowSelection`       | `onKey`, `onClick`                                                                                       |
| `combinedFilter` model                                                                   | `CombinedFiltering`  | `apply`, from `wj-grid-combined-filter`                                                                  |
| `quickFilter` model                                                                      | `QuickFiltering`     | `apply`, from `wj-grid-quick-filter`                                                                     |
| `groupBy`, `openRowGroups` models                                                        | `RowGrouping`        | its keys, its click and its menu items                                                                   |
| `openRows` model                                                                         | `TreeToggle`         | its keys, its button and the API of the grid                                                             |
| the loads of the rows under a row                                                        | `ChildLoads`         | `follow`, `stop`                                                                                         |
| `openRowDetails` model                                                                   | `RowDetailToggle`    | its key and its button                                                                                   |
| the marked range                                                                         | `CellSelection`      | its keys and presses; `RangeDrag` through `CellRangeCommands`                                            |
| the edited cell                                                                          | `CellEditing`        | its keys and clicks; `dropStale`                                                                         |
| the steps of undo and redo                                                               | `CellHistory`        | the changes of cells the grid asks for; `undo`, `redo`, `clearHistory`                                   |
| row move mode, and where the rows would land                                             | `RowMoving`          | its handlers; `RowDrag` while the pointer drags                                                          |
| the twelve models of `WjGridState`, only to restore a state; the pending `stateChange`   | `GridState`          | `restore` (`setState`), `restoreInitial` (`initialState`); `written` queues the emit                     |
| the rows as shown, their keys, the sort state                                            | `RowModel`           | nothing: all `computed`, from `rows`, `sort`, `filters`, `combinedFilter`, `quickFilter` and `rowFilter` |
| the offset and height of each row, the rendered range, the measured heights              | `RowLayout`          | `measured`; the rest `computed`, from the rows, `rowMinHeight`, `wrap`, the density and the scroll       |
| the row observer, the scroll position pending after a measure                            | `RowMeasure`         | `register`, `unregister`, its observer callback                                                          |
| the columns a data row renders and the gaps between them (#267)                          | `ColumnWindow`       | nothing: all `computed`, from the widths, the pins, the scroll, the active cell and the fit subject      |
| the active cell, `moved`, "holds focus", the open cell, last focused, the pending reveal | `GridFocus`          | `activate`, `reclaim`, `openCellAt`, `closeCell`                                                         |
| the running gesture                                                                      | `GestureList`        | each owner's own start; `endGesture` to end it                                                           |
| resize press (`HandleDrag`), resize mode (`ResizeMode`), both behind `ColumnResizing`    | `ColumnResizing`     | its handlers                                                                                             |
| move mode                                                                                | `MoveMode`           | its handlers                                                                                             |
| column press, column drag, where its copy and its slot are                               | `ColumnDrag`         | its handlers                                                                                             |
| the open header menu (`menuTarget`)                                                      | `HeaderMenuState`    | `openMenu`, `closeMenu` (`MenuStatus.close` for the others)                                              |
| the open menu of a cell                                                                  | `CellMenuState`      | `openAt`, `closeMenu`, its key                                                                           |
| the filter dialog                                                                        | `FilterDialogState`  | its handlers                                                                                             |
| the chooser dialog and its list                                                          | `ColumnChooserState` | `openChooser`, its handlers                                                                              |
| the tooltip                                                                              | `CellTooltip`        | `showTooltip`, `hideTooltip`, `hideIfOpen`                                                               |
| the live region text                                                                     | `GridAnnouncer`      | `announce`, `announceLater`, `cancel`                                                                    |
| whether the click after a press may sort                                                 | `ClickGate`          | `press`, `swallowNext`, `clear`, `consume`                                                               |
| host width, scroll position, viewport height, root font size, last pointer type          | `WjGrid`             | its host listeners and `ResizeObserver`; `RowMeasure` reads the scroll again after it moves it           |

## Construction order

Class fields run in declaration order, so the construction block in `wj-grid.ts` comes after
every field it reads, and each owner is built after everything its port names:

1. Inputs, models and outputs; the host measures (`hostWidth`, `scrollTop`, `viewportHeight`,
   `rootFontSize`); `state`.
2. `ColumnModel`, then `RowModel`, then `RowLayout`.
3. `GridAnnouncer`, `ClickGate`, an empty `GestureList`, the three `LateBound` holders
   (`MenuStatus`, `ViewMetrics`, `HeaderTexts`), the `dom` accessors and the `menuClose` adapter.
4. The features, from `CellTooltip` and `GridFocus` to `ColumnChooserState`.
5. `HeaderMenuState`, with its contributors in menu order: `GridSorting`, `GridFiltering`,
   `RowGrouping`, `ColumnResizing`, `ColumnPinning`, `MoveMode`, `ColumnChooserState`, `AppHeaderItems`.
6. `GridView`, the drags and `CellClipboard`, then `CellCommands`, `CellMenuState`, `menus` (both menus as one `MenuStatus`)
   and `MenuPress`, then `KeyRouter`, then `RowMeasure`, whose effects (one starts and stops the row
   observer, one observes the rows again in a new epoch) are registered before the constructor's,
   then `LayoutSwitch`.
7. The constructor registers the ports of the components next to the grid (`registerGridPorts`),
   binds the late-bound points (`menuStatus.bind(menus)`, `viewMetrics.bind(view)`,
   `headerTexts.bind(view)`) and registers the gesture owners (`ColumnResizing`, `ColumnDrag`,
   `MoveMode`, `RowMoving`, `RowDrag`, `RangeDrag`, `CellFill`). It then registers, in this order among the others:
   - `afterNextRender`: `apiReady`, the first measure, the `ResizeObserver`, the widget observer;
   - the destroy hook: it hides the tooltip, cancels announcements and ends any gesture;
   - the column-removed effect, then the menu-close effect, then the layout-switch effect;
   - the `afterRenderEffect` that runs `GridFocus.sync`;
   - the dev-mode warnings.

Four dependencies point forward, to something built later: the tooltip, resizing and chooser
read `MenuStatus` (the header menu), `GridFocus` reads `pageTarget` (the view), the texts of
the headers come from the view too, and every class
that ends a gesture calls `GestureList`, whose owners are registered last. These are the
late-bound points (see the glossary).

## Event flows

All listeners sit on the host (`wj-grid.ts`, `host:`), except two on each resize handle in the
template. Each flow lists who acts, in order.

- **Pointer down** (`onPointerDown`):
  1. The resize handle's own `pointerdown` runs first (`ColumnResizing.onHandlePointerDown`),
     since it is on a child: it starts a resize press.
  2. The host records the pointer type (`touchPointer`, which sizes the touch targets), clears
     the `ClickGate` and records the pressed cell in it.
  3. `ColumnDrag.startColumnPress` starts a column press on a header, when it may.
  4. Otherwise the running gesture gets `onPointerDownElsewhere`. When it places something
     (resize mode sets the edge, move mode places the column), the gate swallows the next
     click.
- **Click** (`onClick`): a swallowed click ends there. In move mode `MoveMode.onMoveClick`
  takes it. Otherwise a click on a sortable header sorts, through `GridSorting.sortFromHeader`
  (Shift adds a key). It does not sort when the press began on another cell or on a part marked
  `data-wj-grid-no-sort` (a resize handle, a menu glyph), or with Ctrl, Cmd or Alt.
- **Double-click** on a handle: `ColumnResizing.onHandleDblClick` fits the column.
- **Context menu** (`contextmenu`) and a finger held 500 ms: `MenuPress` opens the menu of the header or the cell. It hears
  each press and key first, as a `contextmenu` after a key has no point.
- **Pointer over and out**: `CellTooltip` schedules the tooltip of a truncated cell (500 ms to
  show, 300 ms to hide).
- **Key** (`keydown`): `KeyRouter.route`, see the keyboard map below.
- **Focus in** (`GridFocus.onFocusIn`):
  - Focus on the host itself goes on to the active cell.
  - Focus on a widget inside a cell opens that cell: the grid enters interaction mode.
  - Focus on a cell closes any open cell and makes that cell active.
  - When no gesture suppresses it, the tooltip of a truncated cell is shown at once.
- **Focus out** (`GridFocus.onFocusOut`): the tooltip hides. A microtask then runs, after
  `afterRenderEffect` has run `sync`:
  1. The running gesture gets `onFocusLeft`: resize mode confirms its width, move mode its order.
  2. Focus that left the open cell closes it.
  3. Focus that left the grid clears "holds focus".

  An element that was removed changes neither of the last two: `sync` recovers it.

- **Host resize** (`ResizeObserver` on the host; `wjBlockHeight` on the header rows and on
  `.rem-probe`, which is as tall as the root font size): it updates `hostWidth`,
  which can hide columns through `hideBelow` or switch the layout through `cardBelow`. The running gesture gets `onHostResize`:
  a width drag returns false, so no measure is taken. Otherwise the grid measures
  again: the scroll position, the viewport and the root font size. A column drag compares the
  width and the font with those of its start at its next frame, and cancels when they differ (#857).
- **Layout switch** (#328, D12): an effect gives `LayoutSwitch.rowsChange` the layout, the offsets
  and the keys of each render. When the layout changed, it works in three steps:
  1. Before the render, it ends the gesture, closes the menu and finds the anchor (the active row
     in view, else the first one) from the offsets of the old rows. With focus in the header, the
     anchor becomes the active row.
  2. The render draws the rows around the anchor, and `sync` moves DOM focus.
  3. After the render, it scrolls the anchor back to its place: the grid, or the page with
     `growWithRows`. `RowMeasure.holdAnchor` does it again once the new cards are measured.
- **Render** (`afterRenderEffect`): it reads the resolved and the rendered columns, the rendered rows, the
  layout and the state, then runs `GridFocus.sync`. `sync` gives focus back to the active cell when the grid
  held it and a re-render took it away. Inside an open cell it goes back to the last focused
  widget. Then `sync` reveals the active cell when a key asked for it.
- **Scroll** (`onScroll`): it updates `scrollTop` and `viewportHeight`, from which `RowLayout`
  computes the rendered range, and hides or moves the tooltip.

## Keyboard map

In the card layout (#328, D10) a card is the only cell of its row: Up, Down, the Page keys and
Ctrl+Home or End move between cards, Left, Right, Home and End do nothing, and no key reaches a
header. The rest is as in a table.

The grid is in one mode at a time. What a key does in each mode:

- **Navigation mode** (focus on a cell):
  - arrows, Home and End, Ctrl+Home and Ctrl+End, PageUp and PageDown move the active cell;
  - Enter on a collapsible group header opens or closes the group;
  - Enter on a sortable header sorts (Shift adds a key);
  - Ctrl+Enter (Cmd+Enter) on a resizable header, or on a group cell that spans a resizable
    column, enters resize mode (#448);
  - Alt+ArrowDown, Shift+F10 or ContextMenu on a header, or on a group cell with a menu (#449),
    opens its menu;
  - Enter, F2 or a character on a cell that can be edited edits it (#279); Enter on one with widgets goes to them;
  - Enter or F2 on a cell with widgets opens it (interaction mode);
  - with `cellSelection` (#276), on a data cell of a table outside a column of checkboxes: Shift with the
    arrows, Home, End, Page Up and Page Down, and Ctrl+Shift+Home and End (Cmd) move the active cell and the
    range with it; Escape ends a range; Ctrl+A marks the page, unless rows are selected with `'multiple'`;
    Enter on the number of a row marks its cells, and Ctrl+A there the page (#883);
    Ctrl+D (Cmd+D) repeats the first row of the range where a column is `editable`; Ctrl+C (the browser's `copy`)
    copies the marked cells or the active one, and Ctrl+V (`paste`) writes on the `editable` ones (#277);
  - with `rowSelection` (#275), on a data row: Space selects it or unselects it, Shift+Space a range,
    Shift+Up and Shift+Down move the active cell and the range with it; Ctrl+A (Cmd+A), on any
    cell, selects every view row, as Space on the header of a `rowSelector` column does;
  - on a data cell of a table: Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z (Cmd) undo and redo with `undo`, and
    Delete or Backspace empties the marked cells that are `editable` (#281);
  - Enter on a cell of a group row (#285), or on the cell with the button of a tree row (#286) or of a
    detail (#287), opens or closes it; on the label of a group or tree row the arrow towards the end
    opens it or goes in, the one towards the start closes it or goes up;
  - Enter on a cell with a row handle enters row move mode (#289);
  - Space and Shift+arrows are else reserved and do nothing;
  - Tab leaves the grid, and Alt+key is left to the content.
  - The filter row (#273) is between the header and the rows for the arrows; Home and End go to its
    ends; Enter or F2 goes into the control. Other keys do what they do on the leaf header above,
    without the header's features.
- **Interaction mode** (focus inside an open cell): Tab and Shift+Tab cycle the cell's widgets,
  wrapping, and in the filter row the controls of all its columns; Escape or F2 close the cell
  and focus it. Every other key belongs to the content.
- **A cell that is edited** (#279): Enter (in a large text Ctrl/Cmd+Enter) keeps the value, Tab and Shift+Tab keep it and edit the next
  or previous cell of the row, Escape gives up. Every other key belongs to the control. In a list that is
  searched (#786), Up, Down, Page Up and Page Down move the active option, which Enter and Tab keep.
- **Resize mode**:
  - arrows step 0.5 rem, or 4 rem with Shift;
  - Home goes to the minimum, End fits;
  - Delete or Backspace reset;
  - Enter or Tab confirm, Escape cancels.
- **Move mode**: arrows step one shown column, Home and End go to the edge of the pin side,
  Enter or Tab confirm, Escape cancels.
- **Row move mode** (#289): Up and Down step one place, Page Up and Page Down a page, Home and End
  go to the first and last place, Enter places the rows, Escape gives up, and so does Tab.
- **On a group cell** (#264): Up goes to the parent group, Down to the child group over the
  origin column or to its leaf header, Left and Right to the previous or next group cell of the
  row, Home and End to the row's first and last; Up on a leaf header goes to its innermost
  group; Ctrl+Home goes to the top-left header cell. Ctrl+Enter resizes the group when it spans
  a resizable column (#448); the menu keys open the group cell's menu when it has one (#449); sort
  and move keys do nothing on a group cell; Move group is also in the menu of its columns (#447).
- **Resize press or column press** (a pointer is down): Escape cancels, and every other key
  waits.
- **Header menu and column chooser**: their own popovers handle their keys (see their READMEs).
  Escape closes them and gives focus back to where they were opened from.

### Keyboard contract

`WjGrid.onKeydown` (host `keydown`) hands each key to `KeyRouter.route` (`grid/key-router.ts`),
which takes it in the levels below, top to bottom; the first level that applies ends it. The
guards, the widget target and the order are the router's; each row below is the `onKey` of the
handler named in brackets: a running gesture (`gestures.current()`), an edited cell and interaction
mode take every key, then the handlers of the list in `KeyRouter`'s constructor are asked in turn, from
`HeaderMenuState` to `GridFocus`, until one returns `'stop'`. The rows below are in that order. The router never calls `preventDefault()`. Before it, out of band: `CellTooltip`'s capture listener on the
document takes Escape while a tooltip is open, and `WjGridMenu` and `WjGridColumnChooser`
handle the keys inside their own popovers. The specs marked
"characterization" pin each row's `preventDefault()`.

| Level                                                               | Guard                                                                                                                   | Effect                                                                                                                                                                                                                                                        | `preventDefault()`                                                                                  |
| :------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------- |
| guards                                                              | no active cell, target not one of this grid's cells (a nested grid's cell is not), `defaultPrevented`, or `isComposing` | none                                                                                                                                                                                                                                                          | no                                                                                                  |
| resize press (`HandleDrag`)                                         | a pointer is down on a resize handle                                                                                    | Escape releases the press; after a drag it also restores the width and announces the cancel. Every other key waits                                                                                                                                            | every key                                                                                           |
| column press (`ColumnDrag`)                                         | a mouse is down on a header (`ColumnDrag`)                                                                              | Escape ends the press, or cancels its drag with an announcement; either way the click that follows does not sort. Every other key waits                                                                                                                       | every key                                                                                           |
| fill drag (`CellFill`)                                              | the mouse drags the fill handle (#276)                                                                                  | Escape gives up, and nothing is filled. Every other key waits                                                                                                                                                                                                 | every key                                                                                           |
| drag over cells (`RangeDrag`)                                       | the mouse marks cells (#276)                                                                                            | Escape goes back to the range before the drag. Every other key waits                                                                                                                                                                                          | every key                                                                                           |
| resize mode (`ResizeMode`)                                          | `ResizeMode.isOn()`                                                                                                     | `ResizeMode.onKey`, through `applyResizeKey`: arrows step, Home goes to the minimum, End fits, Delete or Backspace reset, Enter confirms, Escape cancels, Tab confirms; `IGNORED` keys, Shift+F10 and modified arrows do nothing. Exclusive, whatever the key | as `applyResizeKey` says: every key but Tab, Alt+Enter and the keys it passes on (letters, for one) |
| move mode (`MoveMode`)                                              | `MoveMode.moveMode`                                                                                                     | `onMoveKey`, through `applyMoveKey`: arrows step, Home/End go to the pin side's edge, Enter confirms, Escape cancels, Tab confirms; `IGNORED` keys (Space among them), Shift+F10 and modified keys do nothing. Exclusive, whatever the key                    | as `applyMoveKey` says: every key but Tab, Alt+Enter and the keys it passes on                      |
| row move mode (`RowMoving`)                                         | the user moves rows by keys or by two taps (#289)                                                                       | Up, Down, Page Up, Page Down, Home and End choose the place, Enter places the rows, Escape gives up. Every other key waits                                                                                                                                    | every key but Tab and those with Ctrl, Cmd or Alt                                                   |
| drag of rows (`RowDrag`)                                            | the pointer drags rows by their handle (#289)                                                                           | Escape gives up. Every other key waits                                                                                                                                                                                                                        | every key                                                                                           |
| edited cell (`CellEditing.onFieldKey`)                              | a cell is edited (#279)                                                                                                 | Enter keeps the value (Ctrl/Cmd+Enter in a large text), Tab keeps it and goes on, Escape gives up; every other key is the control's                                                                                                                           |
| the list of a cell (`WjGridOptionSearch`)                           | a cell is edited by searching a list (#786), no modifier                                                                | its field hears them first: Up, Down, Page Up and Page Down move the active option; Enter asks again when the options did not load. Any other Enter, Tab and Escape are those of the edited cell; the others are the text's                                   |
| interaction mode (`GridFocus.onInteractionKey`)                     | the active cell is open                                                                                                 | from the open cell only (a key from another cell is ignored): Tab and Shift+Tab cycle the cell's widgets, wrapping (in the filter row, those of all its columns); Escape or F2 close the cell and focus it. Every other key is the content's                  | Tab when the cell has widgets, Escape, F2                                                           |
| widget target                                                       | navigation mode, the target is inside the cell, not the cell                                                            | none: the key stays with the widget                                                                                                                                                                                                                           | no                                                                                                  |
| menu key (`HeaderMenuState`)                                        | a header or group cell with a menu, and Alt+ArrowDown, Shift+F10 or ContextMenu                                         | opens the header menu (not on a repeat)                                                                                                                                                                                                                       | yes                                                                                                 |
| Shift+F10, ContextMenu (`CellMenuState`)                            | a data cell of a table with `cellMenu`, and items for it                                                                | opens the menu of the cell (not on a repeat)                                                                                                                                                                                                                  | yes                                                                                                 |
| Enter (`RowMoving`)                                                 | the cell of a row handle, no modifier                                                                                   | enters row move mode (#289; not on a repeat)                                                                                                                                                                                                                  | yes                                                                                                 |
| Enter, Left, Right (`TreeToggle`)                                   | the label cell of a tree row, or its card, no modifier                                                                  | Enter opens or closes the row; the arrows open it or go in, close it or go up; passed on when there is nothing to do (#286)                                                                                                                                   | yes                                                                                                 |
| Enter (`RowDetailToggle`)                                           | the label cell or the card of a row with a detail, no modifier                                                          | opens or closes the detail (#287; not on a repeat)                                                                                                                                                                                                            | yes                                                                                                 |
| Enter, F2, a character (`CellEditing`)                              | a data cell of a table that can be edited (#279); Enter only without widgets                                            | opens its control; a character is written in it by the browser; a held Enter or F2 does nothing                                                                                                                                                               |
| Ctrl/Cmd+Enter (`ResizeMode.onShortcut`)                            | a resizable header, or a group cell spanning a resizable column, no Alt or Shift, not a repeat                          | enters resize mode, announced at once                                                                                                                                                                                                                         | yes                                                                                                 |
| Enter, Left, Right (`RowGrouping`)                                  | a group row or its footer, no modifier; Left and Right on the label only                                                | Enter opens or closes the group (not on a repeat); the arrows open it or go in, close it or go up (#285)                                                                                                                                                      | yes                                                                                                 |
| Enter (`GroupCollapsing`)                                           | a collapsible group cell, no Shift, Ctrl, Cmd or Alt                                                                    | opens or closes the group, keeps focus on it, announces (not on a repeat)                                                                                                                                                                                     | yes                                                                                                 |
| Enter (`GridSorting`)                                               | a sortable header, no Ctrl, Cmd or Alt                                                                                  | sorts from the active cell (Shift adds a key; not on a repeat)                                                                                                                                                                                                | yes                                                                                                 |
| Ctrl/Cmd+Z, Y, Shift+Z (`CellHistory`)                              | the `undo` input, in a table, no Alt                                                                                    | asks the app for the values before, or after, the last change (#281; a held key goes on)                                                                                                                                                                      | yes                                                                                                 |
| Ctrl/Cmd+D (`CellFill`)                                             | a range of more than one row with an editable column, no Shift or Alt                                                   | asks the app to repeat its first row (#276; not on a repeat)                                                                                                                                                                                                  | yes                                                                                                 |
| Delete, Backspace (`CellClear`)                                     | an editable column that can be emptied among the marked cells, no modifier                                              | asks the app to empty them (#281; not on a repeat)                                                                                                                                                                                                            | yes                                                                                                 |
| Ctrl/Cmd+V, repeated (`CellClipboard`)                              | `cellSelection` is set, in a table                                                                                      | nothing, and the browser pastes no more (#277)                                                                                                                                                                                                                | yes                                                                                                 |
| Shift with the keys that move, Ctrl/Cmd+A, Escape (`CellSelection`) | `cellSelection` is set, in a table, no Alt                                                                              | marks cells (#276): at the edge nothing happens; Escape only with a range; on a column of checkboxes, and Ctrl+A with `rowSelection="multiple"`, passed on to `RowSelection`                                                                                  | yes                                                                                                 |
| Escape (`RowEditing`)                                               | the active row has changes, with `rowEditing`; no range                                                                 | gives them up: `rowEditEnd` with `isKept: false` (#281)                                                                                                                                                                                                       | yes                                                                                                 |
| Space, Shift+Up/Down, Ctrl/Cmd+A (`RowSelection`)                   | `rowSelection` is set; but for Ctrl+A, a data row is active                                                             | selects (#275; Space and Ctrl+A not on a repeat); at the edge of the page Shift+arrow does nothing                                                                                                                                                            | yes                                                                                                 |
| Enter or F2 (`GridFocus`)                                           | no modifier                                                                                                             | opens the active cell (from `active`, which may be ahead of DOM focus) and focuses its first widget; a cell without widgets ignores the key                                                                                                                   | only when the cell has widgets                                                                      |
| `nextCell` returns `null`                                           | a key `nextCell` does not take (Tab, letters, Alt+key)                                                                  | none                                                                                                                                                                                                                                                          | no                                                                                                  |
| `nextCell` returns `RESERVED`                                       | a key the grid reserves without moving                                                                                  | none; the active cell stays                                                                                                                                                                                                                                   | yes                                                                                                 |
| a move                                                              | an arrow, Home/End, Ctrl+Home/End, PageUp/PageDown; from the active cell, header only when there are no rows            | moves the active cell and reveals it (Ctrl+Home to the top)                                                                                                                                                                                                   | yes                                                                                                 |

## Global Invariants

- The grid never writes `order`, `visibility` or `pinning` on its own: only user actions (move,
  drag, chooser, Hide column, the pin items) do, through `MoveMode`, `ColumnDrag`,
  `ColumnChooserState` and `HeaderMenuState`. `widths`
  is written only when a resize ends with a width different from the original
  (`ColumnResizing.commit` / `fit`), never during a drag (`draft`).
- Pinning: the display order is `pinSideOrder` of the order (start, unpinned and unknown,
  end), so DOM order is visual order and `aria-colindex` follows it; `order` stays one list.
  Moves (keys, click, chooser, mouse drag) stay inside the column's pin side (`pinSideOf`). A drag
  of a stuck column measures its pin side in visible-box coordinates and never scrolls the grid; a
  drag of a scrolling column scrolls from the inner edges of the stuck areas, and its slot
  is cut there. A stuck column has a fixed width (`pinnedWidth`); when the stuck
  widths pass `PIN_SHARE` of the grid the end side pauses, then the start side, without writing
  `pinning`. Reset columns clears `pinning` with `order` and `visibility`. With `pinColumns`, the
  header menu's Pin left, Pin right and Unpin write `pinning` once per choice; a pin that would
  pause its side is disabled.
- One gesture at a time: each owner registered in `GestureList` keeps its own mode, and none starts
  while `GestureList.busy()`, so they never overlap (dev mode warns if two are active); a pointer drag starts only past
  `DRAG_THRESHOLD` (4 px).
- Single Tab stop: one cell is tabbable (`GridFocus.active`, recovered after row or column
  changes by `recoverFocus`; only `GridFocus` writes it); widgets inside cells are parked out of the Tab order by
  `core/logic/grid-widgets.ts` (original `tabindex` kept in `data-wj-grid-tabindex`, `inert` never
  used).
- The header rows sit in one `role="rowgroup"` (`.header-rows`): the group rows of the header
  plan, then the leaf row. With the top rows' rowgroup (`.pinned-rows.top`) it forms the top
  block, one sticky wrapper (`.stuck-top`, a generic element) before the data rows' rowgroup
  (`.sizer`); the bottom rows' rowgroup (`.pinned-rows.bottom`) sticks after it (#270). Logical
  rows follow visual order: 0 is the header, then the top rows, the data rows and the bottom
  rows; the filter row (#273) is the last of the header block, has no logical row, and has a least
  height of its own, the same in each density (`FILTER_ROW_HEIGHT`, #859).
  `aria-rowindex` is the logical row plus `GridView.rowsAboveBody` (`headerPlan().rowCount`, and
  one with the filter row), and `aria-rowcount` counts them all. `topBlockHeight` (the header
  rows and the top rows) and `bottomBlockHeight` give the host its block `scroll-padding`
  (`wj-grid-pinned-rows.scss`), so a revealed cell is never under a stuck block; the page distance of
  PageUp and PageDown is the shown height less both blocks. A focus move into a stuck row never
  scrolls the data rows: the grid writes `scrollTop` back after revealing it, and the cells of the
  stuck blocks take a negative `scroll-margin` as deep as the padding, so focus the browser moves
  does not scroll either. WebKit ignores that margin when the focus moves (#789, D8): while the
  active cell is in a stuck row, the host class `active-in-stuck-row` sets the padding to 0, for Tab
  into the grid. So the grid scrolls to the data with `scrollToNearest` only, which takes the class
  off meanwhile, and shows what gets the focus when it comes from a stuck row. Ctrl+Home shows the top of the data,
  Ctrl+End its end. In a host too short for both blocks and one base row, the host class
  `bottom-unstuck` lets the bottom rows follow the data rows instead of sticking (D11). In a host
  too low for the header, the top rows and one base row, `top-unstuck` lets the whole top block
  scroll away with the data (#605): the data then start `GridView.bodyStart` further down, and
  `DataScroll` (`grid/data-scroll.ts`) alone turns the host's `scrollTop` into the position in the
  data rows and back. The row in view stays when the block sticks or no longer does.
- Pinned rows (#270) take the columns, the column window, the cell templates, `rowClass` (with
  their index in their own section) and `cellClass` of the data rows, are never sorted, never
  striped, and are drawn only while the grid has data rows (not empty, loading or in error).
  Their heights come from `rowMinHeight` or their content, measured by `wjBlockHeight`, never
  by `RowLayout`. Focus stays on its row's key within its own section when the rows change (a pinned
  key may equal a data row's key), else keeps its index there, clamped; a section left empty
  sends it to the nearest data row, or to the leaf header when there is none.
- Column groups (#264): `order`, `visibility`, `pinning` and `widths` hold leaf column ids
  only; moving never changes a column's group, only `columns` does. The header plan and the
  widths are derived from data only, never from the DOM. Data row indices do not depend on the
  number of header rows. A group with no shown column is not drawn. A group cell triggers no
  column feature (sort, resize, menu) and carries `data-wj-grid-group` (its fragment key),
  never `data-wj-grid-cell`. `GridFocus` writes group focus too. Amended by #447: a mouse press
  on a group cell drags the group, and in move mode a click on one confirms. Amended by #448: a
  group cell that spans a resizable column resizes its fragment, by its handle or in resize
  mode. Amended by #449: a group cell has a header menu when some contributor offers it items
  (width items on its fragment, Move group, Columns…), opened by its glyph or the menu keys.
- `nextCell`: logical row 0 is the header; arrows clamp and never wrap, Left/Right swap in RTL;
  Alt+key is left to the content; PageUp never goes from a data row to the header. Arrows cross
  the sections; Ctrl+End goes to the last cell of the last row, a bottom row when there is one.
  Page keys move through the data rows only: PageDown from the header or a top row lands as
  from the header, PageUp from a bottom row one page above the end of the data, and neither
  leaves the data rows for a pinned row.
- The always-shown column (`alwaysShown`: the first `rowHeader` column, else the first declared
  column that has data, so not one of the grid's own) is never hidden; `hideBelow` hides a column
  below a grid width, then `visibility` applies.
- `WjGridCellContext.column` and the `cellClass` column argument are the effective column;
  identity with the declared column is not guaranteed. `WjGridResolvedColumn.source` is internal
  and not covered.
- In dev mode `WjGrid` warns (`console.warn`), each problem once, when:
  - the grid has no accessible name (neither `ariaLabel` nor `ariaLabelledby`);
  - the always-shown column sets `hideBelow`, which is ignored;
  - row keys repeat within the data rows, the top rows or the bottom rows (set a unique `rowId`;
    a key shared across sections is allowed);
  - a resizable column's `maxWidth` is below its minimum (the maximum is raised);
  - a `widths` entry is not a positive number (ignored) or lies outside the column's bounds
    (clamped);
  - `order` repeats an id (the first wins);
  - the columns of a kept group are not declared next to each other (#447);
  - a column has `visible: false` but the user cannot hide it (it is shown);
  - `rowMinHeight` gives a value that is not a finite number of rem at least the density's row
    height, for one of the first 1 000 rows (the row takes the row height; #268);
  - `growWithRows` draws more rows than `GROW_WITH_ROWS_LIMIT` (1 000: the most rows, with 10
    columns, whose first paint stays under 200 ms; #268, D9);
  - `cardBelow` is not a finite number above 0 (the grid stays a table; #328).
- `effectiveOrder` keeps saved ids (deduplicated, unknown ids in place) and slots missing declared
  columns next to their declared neighbours; `regather` then gathers each kept group in one run
  per side, without writing `order` (#447). Every function in `core/logic/column-order.ts`,
  `core/logic/column-moves.ts`,
  `core/logic/grid-navigation.ts`, `core/logic/sort-rows.ts`, `core/logic/visible-range.ts`,
  `core/logic/to-date.ts`, `core/logic/dom-id.ts` and `core/logic/resolve-column.ts` is pure.
- Widths are rem on a 1/16 rem grid, clamped to the column's `bounds` (`resolveColumn`: min
  `DEFAULT_MIN_WIDTH` 5 rem unless set, max `MAX_RESIZE_WIDTH` 100 rem unless set); a keyboard step
  is 0.5 rem, 4 rem with Shift.
- `sortRows` is stable, computes each key once per row, and puts empty values (`null`,
  `undefined`, `''`) last in both directions; a custom `compare` only sees non-empty values.
  `toDate` reads a `YYYY-MM-DD` string as a local date.
- Only header and menu sorts are announced; `aria-sort` is set on the primary key only.
- `visibleRange` renders the visible rows plus overscan (`OVERSCAN` 6 in `grid/row-layout.ts`) and
  keeps the active row rendered; a stale scroll position still fills the viewport.
- Row heights (#268): `RowLayout` owns every offset and height. Fixed rows (no `rowMinHeight`)
  never build an array of heights and keep the arithmetic of one height; rows of given heights
  take `rowMinHeight` once per row object while the function stays, sum their heights in
  `core/logic/row-offsets.ts` (pure) and follow one another in the body's flow, below a top
  padding; the active row out of view stays at its offset, outside the flow. PageUp and
  PageDown move by height (`pageTarget`), at least one row. While a shown column has `wrap`,
  rows take the height of their content: `RowMeasure` measures them as they render, and
  `RowLayout` keeps the heights by key, estimates the others at their minimum and sums again
  from the lowest changed row only; the scroll position moves by as much as the anchor row
  moved (the active row in view, else the row at the top), after the next render.
- Cards (#328): below `cardBelow` the grid has no header rows and one column; the header is not
  hidden but absent, so `headerRowCount` and `headerBlockHeight` are 0. Logical rows keep their
  numbers: the first card is row 1. Rows are always in content mode, with `rowBase` as the least
  height. A card not measured yet counts as tall as the mean of the first ones measured in the
  epoch. The active cell keeps its table column, for the way back. While there are no cards, one
  state row stands in for them and holds focus. No column model changes on a switch.
- A grid with `growWithRows` (#268, D9) renders every row and has no vertical scroll: its host
  is as tall as its content, its header scrolls away with the page, and measured rows move no
  scroll position. Its page (PageUp and PageDown) is the part of the host its nearest scrolling
  ancestor, or the visual viewport, shows (`shownHeight`). A change of its height alone is no
  resize: the host observer reacts only to its width, so a gesture goes on while rows grow.
- `GridAnnouncer.announce` appends a no-break space to repeat the same text; `announceLater`
  waits 300 ms and replaces any pending announcement.
- Nothing outside `public-api.ts` is part of the package's API.

## Global Side Effects

- `WjGrid` emits `apiReady` once after the first render, observes the host, the header rows and the
  root font size (`ResizeObserver`s; `.rem-probe`, #328), observes the rendered rows while they are sized by their content (a second
  `ResizeObserver`, #268), observes each pinned rowgroup (`wjBlockHeight`, one `ResizeObserver`
  each, #270), and cleans up observers, listeners, timers and animation frames on destroy.
- `GridFocus` re-parks cell widgets when cells change (`MutationObserver`, from the first render
  to destroy), and, from the component's `afterRenderEffect`, moves DOM focus to the active cell
  and scrolls it into view.
- `WjGrid` writes the polite live region
  (`aria-live="polite"`, `aria-atomic`) from `GridAnnouncer.announcement`; the error, loading and
  empty slot sits in a second polite region, so a state change is read too.
- Feature classes add pointer listeners with pointer capture during a gesture, use
  `requestAnimationFrame` for drag frames and edge auto-scroll (`host.scrollLeft`), and
  `setTimeout` for the tooltip (500 ms show, 300 ms hide) and delayed announcements.
- `CellTooltip` shows and hides a popover (`showPopover` / `hidePopover`) and adds a capture
  `keydown` listener so Escape closes it first; while it is open, a capture `scroll` listener
  on the document follows the cell when any box around the grid scrolls (#268).
- `measureFit`, `isTruncated` and the feature classes read layout (`getBoundingClientRect`,
  `scrollWidth`, `clientWidth`, `getComputedStyle`, `Range`).
- Writes to the models reach the consumer through two-way binding.
- With `cellSelection`, `CellClipboard` listens to `copy` and `paste`, and writes the marked cells in
  the clipboard. The dialogs of the filters and of the column chooser open in the top layer.

## Glossary

- **Pinned row**: a row of `pinnedTopRows` or `pinnedBottomRows` (#270), stuck below the header
  or at the bottom while the data rows scroll. Not to be confused with a pinned column.
- **Section**: the header, the top rows, the data rows or the bottom rows: the four runs of
  logical rows, in this order.
- **Top block**: the header rows and the top rows, stuck together at the top.
- **Card layout**: the grid with each row as one card, below `cardBelow` (#328).
- **State row, state cell**: in the card layout, the row in place of the cards while there are
  none (loading, empty, error), and its one cell.
- **Epoch**: the time during which measured row heights stay valid: until the layout, the density
  or the content mode changes (`RowLayout.epoch`).
- **Pin side**: the columns pinned to the start, the unpinned columns, or the columns pinned to
  the end (`pinSideOf`). "Group" is kept for column groups.
- **Owner**: the one class that writes a piece of state (see Ownership).
- **Port**: the interface a feature is built with (`core/contracts/*-port.ts`). It lists only
  what the feature reads and calls, and never a `WritableSignal`.
- **Navigation mode**: focus is on a cell, and keys move the active cell.
- **Interaction mode**: focus is inside an open cell, and keys go to its widgets. `ActiveCell.mode`
  is `'interaction'`.
- **Open cell**: the cell whose widgets are in the Tab order, in interaction mode. Only one cell
  is open at a time, and `GridFocus` closes it when focus leaves it.
- **Widget parking**: in navigation mode the widgets inside cells (buttons, links, inputs) get
  `tabindex="-1"`, so the grid stays a single Tab stop. Their original `tabindex` is kept in
  `data-wj-grid-tabindex` and given back when their cell opens (`core/logic/grid-widgets.ts`).
  `inert` is not used, because it would hide the content from assistive technology.
- **Last focused**: the element inside the grid that last had focus. When a re-sort moves the
  row of an open cell, `sync` gives focus back to it.
- **`moved`**: whether the user has moved to or focused a cell yet. Before that, rows that
  arrive after an empty state put the active cell on the first row; after it, the active cell
  stays where it is (`recoverFocus`). It is a plain field, read inside the `active` linked signal.
- **`RESERVED`**: what `nextCell` returns for a key the grid keeps without moving (Space,
  Shift+arrows). The grid prevents the key's default and nothing moves.
- **Gesture**: a resize press, resize mode, move mode, a column press, row move mode, a drag of
  rows, a drag over cells or a fill. At most one runs at a time (`GestureList.current()`).
- **Exclusive level**: a level of `KeyRouter` that takes every key, whatever its handler returns.
  There are three: the running gesture, the edited cell and interaction mode. They come before the navigation
  handlers.
- **Late-bound point**: a dependency on something built after its reader. The reader holds a
  `LateBound` holder, or an adapter that reads it on each call, and the constructor binds it once.
  Reading it before `bind` throws in dev mode.
- **The live examples**: the small apps of the documentation (`projects/wj-grid-examples/`), one
  feature each: `npm run start:docs`. Check by hand there.
- **The bench app**: `projects/wj-grid-bench/` (#271), one grid on 50,000 generated rows,
  production-built; `npm run bench:grid:serve`. Its README lists what it measures.
- **Large-row scroll check**: in the bench app, "Measure" scrolls for 4 s
  (`GridMeasure.scrollFrames`) and counts the frames above 1.5 × the median as dropped. Compare three runs
  before and three after a change to `RowModel`, `GridView` or the template, in the same browser
  and window size. The median count after must not be higher.

## How to add a key, a gesture, a menu item

- **A key**:
  1. Choose the handler that owns the state the key changes, and add the key to its `onKey`.
     Return `'stop'` when it acts and `'pass'` otherwise, and call `preventDefault()` only where
     it acts. The router never prevents a default.
  2. For a key in navigation mode the order of `KeyRouter`'s handlers decides who sees it first:
     see the list in its constructor. A new handler is a `KeyHandler` added to that list.
  3. Add a row to the keyboard contract above, and a spec on the handler. When the key changes
     focus or announces something, add a DOM spec in `grid/`.
- **A gesture**:
  1. Extend `GestureOwnerBase` (`core/contracts/gesture-owner.ts`). Implement `isActive`, `end`,
     `onKey` and `columnId`, and override only the hooks the gesture uses.
  2. Refuse to start while `gestures.busy()`, and end through `gestures.endGesture`.
  3. Register the owner in `WjGrid`'s constructor, with the other owners. It then gets the keys,
     the pointer presses elsewhere, the host resizes and the focus-outs while it runs, and it
     ends on destroy or when its column goes.
  4. Write a unit spec for the owner, as for the other gesture owners.
- **A menu item**:
  1. Give the feature that runs the item a `MenuContributor` (`core/contracts/menu-contributor.ts`):
     `offersItems`, `menuItems` and `runMenuItem`. Its items use one `MenuGroup`, and the menu
     puts a separator between groups.
  2. Add the contributor to the list `HeaderMenuState` is built with, at its place in menu
     order.
  3. Give it an `icon` of the set (`core/logic/icon-paths.ts`): every item but a caption has one (#856).
     When none fits, draw one: [icon](./core/icon/README.md).
  4. Add the item's label to `WjGridTexts`, in every text set.
  5. Write a contributor spec (see `*-menu-items.spec.ts`) and a DOM spec of the menu.

## System Verification

- Run: `ng test wj-grid`, `ng lint wj-grid`, `npm run build:grid`, and
  `npm run api:grid`, whose report (`etc/wj-grid.api.md`) must not change unless the API does.
- Then `npm run lint` and `npm test`: the examples and the bench compile against the grid through
  the path alias.
- The DOM specs in `grid/` read the grid only as a user and assistive technology do (roles,
  names, the live region, focus). The specs marked "characterization" pin the exact
  `preventDefault()` of each key.
- By hand, on the live examples: a keyboard-only pass (Tab in and out, Enter or F2 into a cell,
  Escape out, the menu and the chooser giving focus back), a screen reader pass of move mode and
  resize mode; in the bench app, the large-row scroll check after a change to rendering.
