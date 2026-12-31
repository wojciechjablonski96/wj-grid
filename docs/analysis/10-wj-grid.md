# `wj-grid`: roadmap of the data grid

Status: draft

Scope, principles and phases of `wj-grid`, a data grid published as its own npm package
(`@wojciechjablonski/grid-angular`, see "Open source"). It was developed inside a private app
until it was extracted into this repository on 2026-12-27 (#298, ADR-0007). It has no
third-party grid code or dependency.

## Goal

An enterprise-class data grid for Angular: it handles tens of thousands of rows smoothly, can be
sorted, filtered, grouped, edited and navigated by keyboard, and is configured declaratively. It
follows ADR-0007 (Material 3 tokens, no text of its own, no import from the app) and the client
conventions.

## Principles

- **Declarative, typed API.** Columns are plain objects (`WjGridColumn<T>`) given with the rows as
  inputs; every feature is an input on the column or on the grid, off by default and switched on one
  at a time. The programmatic interface is a small typed object (`WjGridApi<T>`) emitted once by the
  `apiReady` output; its first member is `openColumnChooser()` (#262), and later phases add more.
  No stringly-typed option bags.
- **Grid state is data.** Sorting, filters, column order, widths, pinning and grouping live in one
  serialisable state object that can be read, saved and restored (`WjGridState`), so a view survives
  a reload and the app can persist it.
- **Content slots over configuration.** Cells, headers, filters and editors are templates or
  components the app supplies; the grid owns layout, scrolling, focus and accessibility.
- **Accessible by construction.** A WAI-ARIA grid (own implementation, see "Focus model") with arrow-key, Home/End,
  Page Up/Down and Ctrl-based navigation; row and column headers announced; every pointer feature
  (resize, reorder, drag, pin) has a keyboard and menu equivalent, and works by touch (a long press
  opens the context menu, resize works by touch through the header menu, columns move by touch
  through move mode and the column chooser, never by a finger drag, which would fight horizontal
  scrolling; rows do by their handle, a target of its own, #289). WCAG 2.2 AA, 48 px
  touch targets, no information by colour alone, no text reachable only by hovering.
- **Virtual by default.** Rows (and, from phase 3, columns) are rendered only when visible; the cost
  of a grid does not grow with its data.
- **No text, no locale of its own: everything is translatable.** Every string the grid shows or
  announces (header menu, filter operators, pagination, empty and error states, editor and
  validation messages, `aria-label`s, screen reader announcements) is a key of the grid's own
  `WjGridIntl`: English built in, overridden by the app. A key is a string, or a function when it
  needs parameters (plurals through `Intl.PluralRules` inside it). Texts and the locale are
  signals, so a language change updates open grids without a reload. The grid does not depend on
  a translation library: for the languages the package ships (`en`, `it`) the app picks the
  package's set and locale, and overrides a key only where its wording differs; any other project
  does the same from whatever it uses. Dates, numbers, sorting and text direction go through
  `Intl` and the active locale. Each phase adds its own keys with their Italian texts; further
  languages are contributions.
- **Tokens only.** No literal colours, sizes or fonts in the component styles, only the grid's own
  `--wj-grid-*` custom properties; a Material 3 theme file maps them to `--mat-sys-*`. Light and
  dark are part of the contract: the defaults use `light-dark()` and follow `color-scheme`
  (the system, or the app forcing it on the grid or an ancestor), and forced-colors (high
  contrast) mode is honoured. Density comes from the tokens too. The grid's styles sit in a CSS
  cascade layer of their own, so any style of the app overrides them without raising specificity.

## Quality bars (every phase)

- Specs for the logic and for keyboard behaviour; an example in the documentation (#297,
  `projects/wj-grid-examples`), which takes the place of the demonstrations on `/dev/patterns`.
- Checked at 360, 840 and 1280 px, keyboard only, screen reader, light and dark (and forced colors), 200 % font size, English and Italian (language switched at
  runtime, no clipped or untranslated text).
- Performance measured with a generated 50 000-row, 30-column data set: smooth scroll (share of
  dropped frames and p95 frame time no worse than the baseline measured before the change, on
  the same machine and display, so the rule holds at 60 and 120 Hz), first paint under 200 ms,
  sort under 300 ms. First paint, sort, and main-thread cost and long frames while scrolling
  run in CI on every PR that changes the grid, on a production build: reported, and gated
  against calibrated budgets (#271, design in
  `docs/designs/wj-grid-271-performance-benchmark.md`); frame rate against the baseline is
  measured by hand, numbers recorded in the PR, protocol in the #258 design.
- A phase delivered in several PRs runs in each PR the bars that PR can affect; the closing PR
  carries the full checklist.
- Public API documented in the code (TSDoc) and in the demonstration; breaking changes wait
  for a major version, and the changelog says what to write instead (#788, D8).

## Phases

Phases 1 to 9 are done; what is left of phase 10 is in #298, #638 and #840.

Each phase is one GitHub issue and one PR (or a few, when large). Order matters: later phases rely
on the model of the earlier ones.

### Phase 1: core

Columns, rows, rendering and accessibility: #255 (columns and rows), #256 (rendering, scrolling
and states), #257 (theme), #258 (keyboard, texts and tooltips; design in
`docs/designs/wj-grid-258-aria-keyboard-texts.md`), #259 (phone layout; design in
`docs/designs/wj-grid-259-phone-layout.md`).

- `WjGridColumn`: `id`, `field` or `value(row)`, `header`, `format(value, row)`, `cell` template,
  width (fixed, min, max, flex), alignment, `type` (text, number, date, boolean) with sensible
  defaults for format and alignment.
- Stable row identity (`rowId`) so updates keep focus, selection and scroll.
- Header row, sticky; vertical and horizontal scroll with the header following.
- Row virtualisation with an own scroller (not the CDK), three densities; rows take the
  density's height, or each its own with `rowMinHeight` (#268).
- Empty, loading and error states as slots.
- Zebra and hover states, row and cell classes from functions.
- ARIA grid with cell focus, keyboard navigation and screen reader announcements.
- Interactive content in cells (buttons, links, inputs in a template): Enter or F2 moves focus
  into the cell, Tab cycles inside it, Escape returns to the cell; content keeps a key by calling
  `preventDefault()`, and a per-column option waits for a real case.
- Truncated text is never lost: a cell or header cut with an ellipsis shows its full text in a
  tooltip on hover and on keyboard focus, and the accessible name carries the full value.
- Phone layout (#259): a column can be flagged to hide below a width of the grid itself
  (`hideBelow`, in rem); the card list per row moved to phase 3 (#328).

### Phase 2: columns

Everything about the shape of the columns.

- Sorting (#260, design in `docs/designs/wj-grid-260-sorting.md`): single and multi-column,
  per-type comparers, custom comparer, stable, accessible sort state in the header.
- Resizing (#261, design in `docs/designs/wj-grid-261-resizing.md`): pointer, keyboard and touch,
  min/max, fit to the rendered content, reset.
- Hiding, showing and moving columns, and the column chooser (#262, design in
  `docs/designs/wj-grid-262-column-reorder.md`): two-way `order` and `visibility` models
  (PR 1), the chooser as a native dialog (PR 2), move mode from the keyboard and the menu (PR 3),
  mouse drag (PR 4). All four PRs are done. Opt-in per column (`hideable`) and per grid (`reorderColumns`); no finger
  drag and no `@angular/cdk`.
- Pinning left and right (#263, design in `docs/designs/wj-grid-263-column-pinning.md`): a
  `pinned` column option and a two-way `pinning` model, sticky cells in the same rows, moves
  kept inside each pin group, and a side paused when pinned columns pass half the grid's width
  (WCAG 1.4.10). PR 1 model and layout (`pinned`, `pinning`, `pinColumns`, groups in the chooser
  and move mode, Reset columns), PR 2 menu items (Pin left, Pin right and Unpin in the header
  menu, disabled with a hint when a side would pause, the pinned side in the chooser), PR 3 mouse
  drag inside each pin group (edge scroll from the inner edges of the stuck areas). All three PRs
  are done.
- Column groups (#264, design in `docs/designs/wj-grid-264-column-groups.md`): a flat
  `columnGroups` input with `parent`, `columnGroup` on each column, multi-level headers in which
  a group splits when a column leaves it or crosses a pin side, and collapsible groups with a
  two-way `openColumnGroups` model. PR 0a widths from a pure solver, PR 0b groundwork, PR 1 static
  groups and PR 2 collapse (all done). Groups that stay together (`keepTogether`) and group
  moves (#447, design in `docs/designs/wj-grid-447-keep-together-group-moves.md`): done. Group
  resizing (#448, design in `docs/designs/wj-grid-448-column-group-resizing.md`): a group cell's
  handle and resize mode share the width among the fragment's resizable columns; done. Header
  menu on groups (#449, design in `docs/designs/wj-grid-449-group-header-menu.md`): width items
  on the fragment, pin and Move group on the whole group, Columns…; done. Phase 2 follow-ups,
  also needed before the package was extracted: groups in the chooser (#450, design in
  `docs/designs/wj-grid-450-groups-in-chooser.md`): group rows with a tri-state box, Hide group,
  and Move up and Move down on group rows; done. Header customisation (#451, design in
  `docs/designs/wj-grid-451-group-header-customisation.md`): a header class and a description
  on columns and groups, a label template on groups. Wrapping header text moves to #268.
- Header menu (#265, design in `docs/designs/wj-grid-265-header-menu.md`): one menu per
  column, opened from a glyph at the end of the header or with Alt+ArrowDown, Shift+F10 or
  ContextMenu. PR 1 offers Resize, Fit to content, Reset width and Reset all widths, closing the
  gap of #261 (WCAG 2.5.8, reset with a pointer, fit and resize on touch); PR 2 adds Sort
  ascending, Sort descending, Add to sort and Remove from sort, under a caption with the whole
  sort, closing the gaps of #260 (multi-sort on touch, a primary key on a hidden column). Done.
- Column defaults and reusable column settings (#307): resolved without new API (column
  presets); see Decisions to take.
- `WjGridState` save and restore for columns (#266, design in
  `docs/designs/wj-grid-266-grid-state.md`): `initialState`, `stateChange`, `getState` and
  `setState` over the models a view is made of, ten today; done. Revisit #307 (registry, `columnDefaults`) if the
  state must store a preset by name or reset a column to its defaults.

### Phase 3: scale

- Column virtualisation for wide grids (#267, design in
  `docs/designs/wj-grid-267-column-virtualisation.md`); done.
- Variable and content-based row height, with measured cache; text that wraps in cells and in
  headers (header height follows the longest label, for translations and 200 % font size)
  (#268, design in `docs/designs/wj-grid-268-row-height.md`); done.
- Auto-height layout: the grid grows with its rows, with no inner scroll and no virtualisation,
  for short tables inside a page (opt-in `growWithRows`, the layout for small data sets; #268); done, with a dev warning above 1000 rows.
- Pagination (client side) as a separate component bound to the grid, plus "load more" (#269, design in
  `docs/designs/wj-grid-269-pagination.md`); done.
- Pinned rows at the top and the bottom, for totals and targets, drawn with the grid's columns
  and reachable with the keyboard (#270, design in `docs/designs/wj-grid-270-pinned-rows.md`);
  done.
- Card layout per row on narrow widths (#328, design in
  `docs/designs/wj-grid-328-card-layout.md`), from an app template or a default card; split
  from #259. A separate component, bound to the grid as the paginator is, sorts the cards (#606,
  design in `docs/designs/wj-grid-606-sort-control.md`). Done.
- A top block taller than the grid stops sticking (#605, design in
  `docs/designs/wj-grid-605-top-unstuck.md`); done.
- Benchmarks against the quality bar in CI, and fixes (#271, design in
  `docs/designs/wj-grid-271-performance-benchmark.md`).

### Phase 4: filtering

- Value pipeline: a column gives a key for object values (`valueKey`, for the set filter, grouping
  and distinct values); done (#272). `parse(text, row)`, from what the user types or pastes to a
  value, came with its first caller, paste (#277).
- Per-column filters by type: text (contains, starts, ends, equals, not), number and date
  (comparisons, range), boolean, set of values (with search and counts). Revisit #307 (registry)
  if a filter must be found by name. The rules and the `filters` model are done (#272, design in
  `docs/designs/wj-grid-272-column-filters.md`); the filter dialog, with conditions or a
  choice by value with search and counts, and the filter row under the header
  (`showFilterRow`), are done too (#273).
- Combination of conditions per column (and/or), floating filter row, filter menu in the header.
- Quick filter over all columns; external filter function. Done (#274, design in
  `docs/designs/wj-grid-274-quick-filter.md`).
- Filter across columns, with all, any and groups, written in a dialog next to the grid. Done (#787,
  design in `docs/designs/wj-grid-787-filter-across-columns.md`).
- Filter model in `WjGridState`; active filters shown with an icon in the header, and in words in
  its menu, tooltip and description (#273, design in
  `docs/designs/wj-grid-273-filter-interface.md`).
- Case and diacritic-insensitive matching: `Intl.Collator` decides which letters are the same, and
  texts are folded by its answers, as it cannot search inside a text (#272).

### Phase 5: selection and clipboard

Done.

- Row selection: single, multiple, checkbox column, shift/ctrl ranges, select all (filtered)
  (#275, `docs/designs/wj-grid-275-row-selection.md`).
- Cell and range selection with the keyboard and the pointer (#276,
  `docs/designs/wj-grid-276-cell-selection.md`); fill handle and Ctrl+D, which bring the column's
  `editable` and the event of changes forward from phase 6.
- Copy cells and ranges to the clipboard (tab separated and HTML); paste into editable cells (#277,
  `docs/designs/wj-grid-277-clipboard.md`).
- Context menu on cells, with the app's items and the grid's commands; the app's items in the header menu (#278,
  `docs/designs/wj-grid-278-context-menu.md`).

### Phase 6: editing

Done.

- Inline cell editing: start on Enter, F2, typing or double click; stop on Enter, Tab, Escape (#279, design in
  `docs/designs/wj-grid-279-cell-editing.md`).
- Built-in editors: text, number, date, select, checkbox, large text; custom editors as slots
  (#279).
  Revisit #307 (registry) if a custom editor must be found by name.
- A list of options that is searched, or loaded from a server while the user types. Done (#786,
  design in `docs/designs/wj-grid-786-searchable-options.md`).
- Validation per cell with messages from the app; async validation; invalid cells marked by icon
  and text (#280, design in `docs/designs/wj-grid-280-cell-validation.md`).
- Full-row editing mode; batch editing with apply/discard; undo and redo (#281,
  design in `docs/designs/wj-grid-281-row-batch-undo.md`: rows are edited cell by cell and saved when the user leaves them).
- Changes emitted as events and applied by the app (the grid never mutates the rows).

### Phase 7: data sources

Done.

- Row data as array or signal (in memory); rows added, updated and removed by a new array with few
  differences, which is cheap and keeps scroll, focus and selection (#282, design in
  `docs/designs/wj-grid-282-row-changes.md`).
- Remote data source (#283, design in `docs/designs/wj-grid-283-remote-rows.md`): server-side
  paging, sorting and filtering, with a typed request/response contract; the last pages kept;
  retry and error states; without a paginator, more rows as the user scrolls. The grid shows the
  sort without reordering the rows, limits the number of keys a server accepts, and an empty sort
  means the server's own order.
- Rows grouped by the server (#785, design in `docs/designs/wj-grid-785-server-row-groups.md`):
  groups with their counts and totals first, the rows of a group when it is opened; pages of
  groups; a group that fails has its own retry.
- Live updates (#284, design in `docs/designs/wj-grid-284-live-updates.md`): values changed by others
  flash in the cell or card, on request; no fade with reduced motion; nothing is announced.

### Phase 8: row structures

Done.

- Row grouping (#285, design in `docs/designs/wj-grid-285-row-grouping.md`) by one or more columns, with expand/collapse, group rows, and aggregation
  (sum, count, min, max, average, custom) shown on group and footer rows; group rows that stick
  while their section scrolls (sticky section headers, split from #270).
- Tree data (#286, design in `docs/designs/wj-grid-286-tree-data.md`): rows that say their parent, and lazy-loaded children.
- Selection over groups and trees: selecting a group or parent selects its children (and shows a
  partial state when only some are selected), and "select all" honours the active filter; both
  behaviours are inputs with these defaults.
- Row details (#287, design in `docs/designs/wj-grid-287-row-details.md`): a row opens into any template, a nested grid too.
- Row and column spanning; full-width rows (#288, design in `docs/designs/wj-grid-288-spanning.md`).
- Row dragging and reordering (#289, design in `docs/designs/wj-grid-289-row-dragging.md`), with keyboard alternative; drag between two grids.

### Phase 9: output and tools

Done.

- Export of the current view (filtered, sorted, grouped) to CSV and XLSX (#290, design in
  `docs/designs/wj-grid-290-export.md`), written by the package without a dependency.
- Print through the browser (#291, design in `docs/designs/wj-grid-291-print.md`): every open row, no
  virtualisation, as a plain table in a document apart.
- Side panel for columns and filters, and status bar with row counts, selection and aggregates (#292, design in
  `docs/designs/wj-grid-292-side-panel.md`): two components an app places next to the grid.
- Out of scope: editable headers. Pivot, charts, formulas, cell notes, PDF export and AI features were
  too, until 2026-12-30: they are phase 11.

### Phase 10: hardening and adoption

- Accessibility checks and right-to-left layout (#293, done; design in
  `docs/designs/wj-grid-293-accessibility.md`); tests with screen readers, put off (#638).
- Firefox and WebKit (#789, done; design in `docs/designs/wj-grid-789-firefox-and-webkit.md`); Safari
  itself and real phones are still to be tried (#840).
- Performance pass on 100 000 rows and 100 columns (#294, done; design in
  `docs/designs/wj-grid-294-performance.md`).
- Adoption in a real app (#295, #296, done): the app picks the package's text set and locale from
  the user's language, and loads the Material 3 theme file (light and dark follow the app). It
  gave the grid the short header (`docs/designs/wj-grid-296-short-header.md`).
- Documentation with live examples (#297, online with each release since #790); API review before
  1.0 (#788, done; design in `docs/designs/wj-grid-788-public-api-review.md`): it changes some names in
  `0.1.0` and adds no `columnDefaults` (#307).
- Versions for React and Vue after 1.0: React first, then Vue. Rules, state and gestures are shared, and
  each framework draws (#796, designed; `docs/designs/wj-grid-796-react-and-vue.md`). The logic, the export,
  the texts and the public types that are the same for every framework do not depend on Angular, and lint
  keeps them so (#797, done). The Angular package is `@wojciechjablonski/grid-angular` since #804.

### Phase 11: after 1.0

Each one starts from a design, adds to the API without breaking it, and costs nothing to an app that does
not use it. The library still has no dependency but Angular.

- Find with the matches marked. Done ([#882](../designs/wj-grid-882-find.md)).
- A column with the numbers of the rows. Done ([#883](../designs/wj-grid-883-row-numbers.md)).
- A column filtered by conditions and by values together. Done ([#884](../designs/wj-grid-884-conditions-and-values.md)).
- A tree whose rows come from a server. Done ([#885](../designs/wj-grid-885-server-tree.md)).
- Columns that people calculate. Done ([#886](../designs/wj-grid-886-calculated-columns.md)).
- Formulas in cells. Done ([#887](../designs/wj-grid-887-cell-formulas.md)).
- Pivot. Done ([#888](../designs/wj-grid-888-pivot.md)), also calculated by a server
  ([#889](../designs/wj-grid-889-server-pivot.md)).
- Small charts in cells. Done ([#890](../designs/wj-grid-890-small-charts.md)).
- A chart of the marked cells. Done ([#891](../designs/wj-grid-891-chart-of-cells.md)).
- Notes on cells. Done ([#892](../designs/wj-grid-892-cell-notes.md)).
- A PDF of the grid. Done ([#893](../designs/wj-grid-893-pdf.md)).
- A language model of the app that drives the grid. Done
  ([#894](../designs/wj-grid-894-model-state.md)).

## Decisions to take

- **Base: own layout.** Taken: a flex layout with ARIA roles (`grid`, `row`, `gridcell`, see "Focus model"; cells are laid out per row, with the column sizes from the model) and a
  virtual scroller of our own (rows, then columns, positioned with `transform`), not the CDK table
  or `cdk-virtual-scroll`: they do not allow variable row heights, column virtualisation, spanning,
  pinned rows or a grid focus model. Canvas rendering is excluded (accessibility, templates,
  theming). The spike (#253, `spikes/wj-grid-base`) confirmed it on the quality-bar data set;
  the result is recorded in ADR-0007.
- **`@angular/aria` (taken, #258: not used).** Its grid navigates only the rows in the DOM (so
  Ctrl+End means "last rendered row"), has no Page Up/Down, and requires `@angular/cdk` at an
  exact version, a peer dependency this package does not take. The keyboard model is the grid's
  own. To reconsider when it is stable and supports virtualisation.
- **Focus model (taken, #258).** Roving `tabindex` with real DOM focus; the logical focus is
  `(rowKey, columnId)`, recovered by key and then by clamped index when the data changes; the
  focused row is always rendered, in the same list as the visible rows, so its element is never
  re-created; a data change never moves the view. Rejected: `aria-activedescendant` (does not
  solve interactive cells, less even screen reader support), dropping focus and restoring it
  (noisy announcements, `blur` on inputs while typing), blocking scroll past the focused row, and
  keeping the focused row in a second block (moving between blocks re-creates it and loses focus).
- **Texts delivery (taken, #258).** `WjGridIntl` holds `texts` and `locale` as signals and swaps
  both in one write; the package ships English and Italian sets; keys are added per phase.
  Rejected: filling it from the app's translation catalogue (the Italian texts would exist twice),
  `{{name}}` template strings with a parser (no key needs parameters yet), a mutable class with a
  `Subject`, and keeping grid keys in `WjIntl` (which the grid cannot import).
- **Material or not (decided).** The grid does not require Angular Material, so any project can
  use it with any look. It depends on `@angular/core` and `@angular/common` only (column drag
  is written in the grid, #262). All its styles read `--wj-grid-*` custom properties, whose defaults
  are a look of its own: slate, with one accent the app can change (#854). An app that wants it loads a small Material 3 theme file, shipped
  with the package, that maps those properties to the `--mat-sys-*` tokens, so the grid looks like
  Material and follows light, dark and density; other themes are the same file with other values.
- **Sorting (taken, #260).** A column opts in with `sortable`; the sort is a two-way `sort`
  model of `{ columnId, direction }` keys, serialisable as is for `WjGridState` and a remote
  request. Plain Enter or click sorts by the column alone and reverses it when already sorted;
  Shift+Enter or Shift+click adds, reverses or removes a key; Enter on a header keeps sorting
  when the header menu arrives (it opens with Alt+ArrowDown or Shift+F10). Keys for a column
  that is missing or not sortable stay in the model without effect. Text columns sort by their
  text with `Intl.Collator` (numeric, base sensitivity), the other types by value; empty values
  last in both directions; ties keep the input order. `aria-sort` on the primary key's header
  only; every sortable header has a description (hint, and the position of a secondary key);
  sorts made from the header are announced. A header with a sortable column is at least 48 px
  tall. The header menu (#265) closes the gaps of multi-sort on touch and of a primary key on
  a hidden column: its sort items work with any pointer, and its caption names the whole sort.
  Rejected: an output-only sort, a button inside the header (Enter would enter it), Enter
  cycling through three states, sorting always by value or always by text, `aria-sort` on every
  key, a Web Worker, and server-side sorting now (phase 7).
- **Resizing (taken, #261).** A column opts in with `resizable`; widths are a two-way `widths`
  model keyed by column id, written once per finished resize. The handle is an 8 px element
  inside the header cell that never sorts; mouse and pen only: a finger resizes through Resize in
  the header menu (#265, which removed the touch drag of #261 PR 3). Bounds are `minWidth` (else min(5 rem, `width`), else 5 rem) and `maxWidth`
  (else 100 rem); the grid clamps when rendering and never writes clamped values back. Resize
  mode is a private field, entered with Ctrl/Cmd+Enter or a click on the handle; arrows step,
  Delete resets, Enter confirms, Escape cancels, and the edge is kept in view. A narrow grid shows
  restored widths as they are and scrolls sideways; widths per breakpoint are left to #266.
  The gap declared until #265 (WCAG 2.5.8 for the 8 px handle, reset with a pointer, fit on
  touch) is closed by the header menu; WCAG 2.5.7 is met by the two-click path.
- **Header keys (#260, #261, #262, #265).** One table:

  | Key on a header                        | Effect                                                  |
  | -------------------------------------- | ------------------------------------------------------- |
  | Enter                                  | sort by this column alone, or reverse it (#260)         |
  | Shift+Enter                            | add, reverse or remove this column as a sort key (#260) |
  | Ctrl/Cmd+Enter                         | enter resize mode on a resizable column (#261)          |
  | Alt+Down arrow, Shift+F10, ContextMenu | open the header menu, on a column that has one (#265)   |
  | Arrows, Shift+arrows (resize mode)     | narrow or widen by 0.5 rem, or 4 rem with Shift (#261)  |
  | Home, End (resize mode)                | minimum; fit to the content (PR 2) (#261)               |
  | Delete, Backspace (resize mode)        | reset to the configured width (#261)                    |
  | Enter, Tab (resize mode)               | confirm (#261)                                          |
  | Menu → Move column                     | enter move mode, with `reorderColumns` (#262)           |
  | Arrows (move mode)                     | one shown position towards the start or the end (#262)  |
  | Home, End (move mode)                  | the first or last shown position (#262)                 |
  | Enter, Tab (move mode)                 | confirm, writing `order` if it changed (#262)           |
  | Escape (move mode)                     | cancel, writing nothing (#262)                          |
  | Escape (mouse drag of a header)        | cancel the drag, writing nothing (#262)                 |
  | Escape (resize mode)                   | cancel (#261)                                           |

- **Per-feature models.** Each feature keeps its own two-way model (`sort`, `widths`, `order`,
  `visibility`, later filters); `WjGridState` (#266) composes them rather than replacing them.
- **Hiding and moving columns (taken, #262).** Scope: hide, show, move and the column chooser,
  with no finger drag (it fights horizontal scrolling; long press is kept for phase 5) and no
  `@angular/cdk` (D0). The order is a two-way `order` of ids, `[]` meaning the declared order;
  the user's choice is a two-way `visibility` map, applied only to `hideable` columns over their
  declared `visible`. Both are opt-in, never written on load, and keep unknown entries. The
  always-shown column (the row header, else the first declared column) is never hideable, so
  one column is always shown, and can be moved (D4). `hideBelow` wins over `visibility` (D14).
  Details in `docs/designs/wj-grid-262-column-reorder.md`.
- **Phone layout (taken, #259).** A column hides below a width of the grid itself, not of the
  window (a grid in a narrow pane of a wide screen behaves like one on a phone), given in rem so
  it follows the user's font size. Hiding happens in the column model, so `aria-colcount`,
  `aria-colindex` and keyboard navigation count only the shown columns. The host takes its width
  from its parent (`contain: inline-size`), so hiding a column cannot shrink the grid and hide
  the next. The row-header column (or the first declared column) never hides. Density stays the app's choice in
  phase 1: rows are not action targets and the grid has no controls of its own yet, so the 48 px
  principle applies to the header controls of phase 2. The card layout is #328. Rejected: the
  window width (wrong in list-detail panes; the package cannot read the app's breakpoints), CSS
  container queries (hidden columns stay in the ARIA counts and the navigation), priorities
  instead of thresholds (which columns show would depend on every column's width), letting
  every column hide (no Tab stop, no identifiable row), and hysteresis (nothing feeds back).
- **Column defaults and types (taken, #307: no API).** The grid adds no column defaults, DI
  provider or type registry. An app reuses settings with column presets (partial columns spread
  into each column, checked with `satisfies`) and applies grid-wide defaults by mapping its typed
  column list once; the recipe and its rules are in the TSDoc of `WjGridColumn`. Callbacks
  receive the effective column, without a guarantee of object identity. "Type" stays
  `WjGridColumnType`, which stays closed; a future registry uses another key. Four APIs are
  deferred (`columnDefaults`, app-wide DI defaults, a named-preset registry, an exported
  `ColumnPreset` alias); their triggers are in `docs/designs/wj-grid-307-column-presets.md`
  (Future Improvements).
- **Cascade layer (taken, #308).** Every style the package ships, the component styles and the
  theme files alike, sits in one layer named `wj-grid` (not nested). An app style outside any
  layer always wins over it, whatever its specificity, so an app sets `--wj-grid-*` or restyles
  a class on any element with a plain selector, no `!important`. The component styles are
  added when the grid is first loaded, and a layer takes its place in the order where it first
  appears: an app that orders its own layers declares the order first (`@layer wj-grid, app;`),
  otherwise the grid's layer may land after them. An app whose styles use no layers needs nothing.
  Angular's emulated encapsulation scopes the selectors inside `@layer` as everywhere else.
  Rejected: `:where()` on every selector (zero specificity, but an app's selector still needs
  to come later in source order, and every new rule must remember it).
- **XLSX export (taken, #290).** A minimal writer of our own, apart from the grid, so only an app
  that imports it has it. The grid gives its view as plain data (`getTable`); the writers know only that.
- **Remote contract (taken, #283).** The shape of the request and of the answer is in
  `docs/designs/wj-grid-283-remote-rows.md`.

## Open source

The grid is meant to be published and maintained as an open-source project, so it is built as if
it were already outside this repository.

- **Standalone from day one.** No import from an app that uses it; the demonstration and the specs
  need nothing of one. It was extracted with its history, after its API had been used in a
  real app (ADR-0007).
- **Small public surface.** One entry point, everything else internal; every exported symbol is
  intentional and documented. Versioned with semver and a changelog from the first release;
  stable since 1.0 (#791).
- **Few dependencies.** Peer dependencies are Angular only (see "Material or not"); no runtime
  dependency, so it can be audited and has a small bundle (a budget per feature, measured in CI).
- **Licence: MIT**, copyright of the author. A permissive
  licence is the norm for Angular libraries and keeps adoption open; copyleft would exclude the
  library from most projects. Contributions use the DCO (`Signed-off-by` on commits), no CLA. The
  repository carries a `LICENSE` and `"license": "MIT"` in `package.json`; nothing
  checks the licences of dependencies in CI, as there are none at runtime but `tslib` (0BSD).
- **Name.** An unscoped `wj-grid` is taken on npm (an unrelated CSS grid system), so the package
  is scoped: `@wojciechjablonski/grid-angular`, under the author's own npm user scope (the npm username
  `wojciechjablonski`), which needs no organization. Up to `0.1.0` it was `@wojciechjablonski/grid` (#804).
  The component keeps the selector `wj-grid`. The `wj-` selector prefix is also used by
  another library (`wj-elements`): to keep in mind if both are ever used in one app. No file may
  contain code or text from another grid.
- **Package.** The grid is a project of its own in the workspace (`projects/wj-grid`,
  built with ng-packagr), so it has its own releases, issues and extraction.
- **Project hygiene** (done but for the code of conduct, which needs a contact: #298). README with a five-minute start, API documentation generated from TSDoc, a
  demonstration site, `CONTRIBUTING`, code of conduct, issue and PR templates, a security contact,
  CI on every PR (lint, specs, accessibility checks, bundle size; the benchmark on PRs that change
  the grid) and a supported
  Angular version policy (current and previous major: #842).
- **Maintenance.** From 1.0 a deprecated name works until the next major version (#788, D8).

## Related

- ADR-0007 (the library, and the accessibility rules it follows).
