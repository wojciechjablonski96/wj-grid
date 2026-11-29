# wj-grid #260: sorting

*   **Author:** Wojciech Jablonski
*   **Status:** Implemented (revised after an EGM review; decisions D1–D8 taken)
*   **Later changes:** the effective keys are `effectiveKeys` in `core/model/wj-grid-sort.ts` (no
    `isEffective`); sorting is the `GridSorting` feature of [design 402](./wj-grid-402-internal-architecture.md).
*   **Date:** 2026-11-12

--------------------------------------------------------------------------------

## Overview

`wj-grid` (`client/projects/wj-grid`, `docs/analysis/10-wj-grid.md`) is a virtual, keyboard
navigable WAI-ARIA grid. Phase 1 is complete (#255–#259). This design covers issue #260, the
first issue of phase 2: sorting by one or more columns, by keyboard and pointer, with the sort
shown in the header and conveyed to screen readers.

In short:

- A column opts in with `sortable: true`. Enter on its header cell, or a click, sorts by that
  column alone, and reverses it when it is already sorted. Shift+Enter or Shift+click adds the
  column as a further key, reverses it, or removes it.
- The sort is data: `sort` is a two-way input (`model`) holding an ordered list of
  `{ columnId, direction }`. The app can set it, read it and save it; #266 will keep it in
  `WjGridState` and #283 will send it to a server.
- The grid orders the rows itself, stably, with a comparer per column type that follows the
  active locale; a column can bring its own comparer.

### Terms

*   **Sort:** the ordered list of sort keys in the `sort` model.
*   **Effective keys:** the keys that take effect: the first key for each column id whose column
    is in `columns` (shown or hidden by `hideBelow`) and is sortable. The other keys are
    *ineffective* (an unknown column, a non-sortable one, a duplicate); they stay in the model
    (D3) and are ignored everywhere else.
*   **Primary key:** the first effective key. **Secondary keys:** the other effective keys.
*   **Input order:** the order of the rows as the app passes them; with no effective key the grid
    shows the rows in input order.
*   **Shown / hidden column:** as in #259: a column hidden by `hideBelow` is not rendered.
*   **Navigation mode / interaction mode:** #258 § 3: in navigation mode keys move between cells;
    in interaction mode they stay with the widgets inside one cell.
*   **Header cell:** a cell of row 0 (`role="columnheader"`), part of the grid's roving tabindex.

## The Problem

**For the people using it.**

- A list of a few hundred shifts or people is useful only if it can be put in the order the
  reader needs: by name, by date, by status. Rota's members table does this with `matSort`
  (`manage/members/members.html:71-77`).
- A keyboard or screen reader user must be able to find out that a header sorts, sort by it, and
  know the current order without seeing the arrows.

**For the code.**

1.  **Rows are read in one place.** `items` (`wj-grid.ts:185-188`) is the single list that feeds
    row keys, focus recovery, `aria-rowindex`, virtualisation and the keyboard model. Sorting is
    one computed step between the input and `items`; everything downstream already follows the
    order of `items`.
2.  **Focus already survives a reorder.** `active` is recovered by row key (`recoverFocus`,
    `grid-navigation.ts:120-121`), and the focused row is always rendered.
3.  **The header is focusable but inert.** Header cells are row 0 of the roving tabindex
    (`wj-grid.html:13-29`). Plain Enter on a cell without widgets returns without acting
    (`wj-grid.ts:402-414`); there is no click handler. Sorting is the first action the header
    gets.
4.  **Hidden columns are not resolved.** `resolved` maps only the shown columns
    (`wj-grid.ts:173-183`, #259), and it is rebuilt when a resize crosses a `hideBelow`. Sorting
    must therefore read the columns on its own, or it could not sort by a hidden column and
    would re-sort on every such resize.
5.  **The grid has no words for sorting yet.** The hint, the key positions and the announcement
    need `WjGridIntl` keys in English and Italian (ADR-0007).

## Goals

1.  A column can be made sortable; the header actions follow the state table of § 4.
2.  The grid orders the rows stably by the effective keys, with locale-aware comparers per column
    type and an optional comparer per column; empty values come last in both directions.
3.  The sort is a two-way input; the app can set it, read it and react to it. Ineffective keys
    are kept.
4.  Every sortable header says so: a visible arrow (faint when unsorted) and a description read
    by screen readers. The primary key's header carries `aria-sort`; secondary keys show their
    position and carry it in their description. A sort made from the header is announced through
    a polite live region in the user's language.
5.  Focus stays on the header cell that was activated; a focused data row keeps its focus by key
    when the rows reorder, and the view does not move.
6.  When any column is sortable the header row is at least 48 px tall at a 16 px root (D7).
7.  Sorting 50 000 rows completes, from the action to the next frame, in under 300 ms (roadmap
    quality bar).
8.  The phase quality bars of the roadmap are met (Verification Plan).

## Non-Goals

- **Server-side sorting** (`sortMode: 'external'`, a limit on the number of keys, what an empty
  sort means to a server): #283 (D1). Until then the grid always orders the rows; the `sort`
  model is the seam an app can already observe.
- **A header menu with sort entries:** #265. Its menu opens with Alt+ArrowDown or Shift+F10;
  Enter on a header keeps sorting (D2).
- **Multi-column sorting on touch:** without Shift there is no gesture for it here; the #265
  menu adds one (Add to sort, Remove from sort; D8).
- **Saving and restoring the sort:** #266, with `sort` as defined here.
- **Sorting grouped or tree rows:** phase 8.
- **Defaults for every column** (`sortable` once for all): #307 merges defaults under column
  settings, so it covers the new options.

## Decisions

Taken with the product owner after the EGM review.

| # | Decision |
| --- | --- |
| D1 | No `sortMode: 'external'` now; server-side sorting is designed with #283. |
| D2 | Enter on a header always sorts, also after #265 (its menu: Alt+ArrowDown, Shift+F10). |
| D3 | Ineffective keys stay in the model, after the effective ones; a user action moves them to the end (repeated keys of a sortable column are dropped by it). A hidden primary key shows on no header; the #265 menu names it in its caption. |
| D4 | Plain Enter: an effective key's column reverses and becomes the only key; another column becomes the only key, ascending. Shift+Enter: add ascending, reverse, or remove. The input order comes back by removing the last key. |
| D5 | A fixed description on each sortable header (hint, and position for secondary keys) plus the live announcement; the announcement's final form is decided by an NVDA and VoiceOver test (§ 5). |
| D6 | `user-select: none` on sortable header cells, so Shift+click selects no text. |
| D7 | Header at least 48 px whenever a column of `columns` is sortable; the unsorted arrow is always visible, faint, at 3:1 contrast or more. |
| D8 | Multi-sort on touch is left to #265 (its menu's Add to sort and Remove from sort). |

## Resolved during drafting

*   **First direction.** Ascending for every type; a per-column first direction waits for a real
    case.
*   **What a column sorts by.** A `text` column sorts by its text (`text(row)`: the `format`
    when given, else `String(value)`), what the reader sees, so a translated category sorts in
    the reader's alphabet. `number`, `date` and `boolean` columns sort by their value, since
    their text renders a value with its own order. A `compare` on the column receives the values
    (`value(row)`). A column with only a `cell` template should give `format` or `compare`;
    without them its text is `String(value)`.
*   **Empty values.** Judged on `value(row)` before any formatting: `null`, `undefined` and `''`
    are empty for every type; a `number` column also treats a non-number (or `NaN`) as empty, a
    `date` column an invalid date, a `boolean` column a non-boolean. Empty values come last in
    both directions, as the members API does for missing units and contracts
    (`05-api.md:32`). A column's `compare` never sees an empty value.
*   **Ties.** Rows equal on every effective key keep their input order: the comparator falls back
    to the input index, so the result does not depend on the engine's sort.
*   **Text comparison.** `Intl.Collator(locale, { numeric: true, sensitivity: 'base' })`:
    "item 2" before "item 10"; case and accents do not separate words ("avila" and "Ávila" tie
    and keep their input order).
*   **`aria-sort` on one header only.** WAI-ARIA 1.2: "authors SHOULD apply aria-sort to only
    one header at a time". The primary key's header gets it, when shown.

## Critical User Journeys (CUJs)

### CUJ 1: Sort by keyboard

*   **Given** a grid of 200 shifts with sortable Date and Unit columns and focus on the Date
    header,
*   **when** the user presses Enter,
*   **then** the rows are in ascending date order; the Date header shows an up arrow and has
    `aria-sort="ascending"`; the screen reader announces "Sorted by Date, ascending"; focus stays
    on the Date header.
*   **When** they press Enter again, the order is descending ("Sorted by Date, descending").

### CUJ 2: Sort by two columns, then go back to the input order

*   **Given** CUJ 1 sorted by Date ascending,
*   **when** the user moves to the Unit header and presses Shift+Enter,
*   **then** the rows are ordered by Date, then by Unit within the same date; Unit shows "2"
    next to its arrow and its description reads "sort key 2, ascending"; the announcement is
    "Sorted by Date, ascending, then by Unit, ascending".
*   **When** they press Shift+Enter on Unit twice (descending, then removed) and Shift+Enter on
    Date twice, the sort is empty, the rows are in input order and the announcement is "Not
    sorted".

### CUJ 3: Sort with the pointer

*   **Given** the demo grid with sortable Name and Amount,
*   **when** the user clicks the Name header, then Shift+clicks Amount,
*   **then** the rows are ordered by Name, then by Amount; Amount shows "2"; focus is on the
    Amount header; no header text is selected.

### CUJ 4: A focused row moves

*   **Given** focus on the data row of "Mario Rossi" at `aria-rowindex` 4 (data row 3), in view,
*   **when** the app sets `sort` to Name descending,
*   **then** focus stays on Mario Rossi's row at its new index (rendered even if out of view),
    the scroll position does not change, and nothing is announced (the change did not come from
    the header).

### CUJ 5: Italian

*   **Given** the Italian text set and names "Zeno", "Ávila", "andrea", "avila", "Örtel" in that
    input order,
*   **when** sorted by Name ascending,
*   **then** the order is "andrea, Ávila, avila, Örtel, Zeno" ("Ávila" and "avila" tie and keep
    their input order), and the announcement is "Ordinamento per Nome, crescente".

## Technical Plan (Architecture)

### Data flow

```text
rows input ─► source ───────────────────────────────┐
columns ─► sortColumns (every sortable column) ─────┤
sort model ─► effectiveKeys (equal by value) ───────┼─► items ─► keys, active, rendered, ARIA
intl.locale ─► compareText (one collator) ──────────┘
sort model ─► header indicators, aria-sort, descriptions
header action ─► sort model + announcement
```

`items` never reads `resolved` or `hiddenIds`, so a resize that hides a column, or a change of
texts that does not change any sort value, does not re-sort.

### 1. Public API

On `WjGridColumn<T>` (TSDoc in brackets):

- `sortable?: boolean` [off by default; Enter or click on the header sorts by the column, see
  the grid's TSDoc].
- `compare?: (a: unknown, b: unknown, rowA: T, rowB: T) => number` [compares two non-empty
  values of `value(row)` in ascending order; the grid applies the direction, puts empty values
  last and keeps ties in input order].

On `WjGrid<T>`:

- `sort = model<readonly WjGridSortKey[]>([])` [the sort, primary key first; keys for a column
  that is not in `columns` or not sortable, and repeated ids, are kept but have no effect].

New exported types (`wj-grid-sort.ts`, exported from `public-api.ts`):

```ts
/** A sort direction. */
export type WjGridSortDirection = 'asc' | 'desc';
/** One key of the sort: a column and its direction. */
export interface WjGridSortKey {
  columnId: string;
  direction: WjGridSortDirection;
}
```

The class TSDoc of `WjGrid` (`wj-grid.ts:61-87`) gains a paragraph on sorting: the keys of
§ 4, the hint, the announcement, and the known gaps (D3, D8). The TSDoc of `rowClass` says
"its index in the displayed order".

### 2. Sorting the rows

- `source`: today's `items` (the input array, or the signal's value).
- `sortColumns = computed(...)`: a map from column id to `{ kind, valueOf(row), isEmpty(v),
  compare(a, b, rowA, rowB) }` for every sortable column of `columns()`, shown or hidden. `kind`
  is the column's type; `valueOf` is `text(row)` for `text` columns and `value(row)` otherwise;
  `compare` is the column's own or the type's (§ below). It depends on `columns()`,
  `intl.locale()` and `intl.texts()` (the text of a column depends on them), never on the width.
- `effectiveKeys = computed(...)`, compared by value (a joined string of `id:direction`, the
  pattern of `hiddenIds`): a new but equal `sort` array, or an ineffective key added, does not
  re-sort.
- `compareText = computed(() => new Intl.Collator(intl.locale(), { numeric: true,
  sensitivity: 'base' }).compare)`.
- `items = computed(...)`: with no effective key, `source()` itself (same identity: nothing
  downstream re-runs). Otherwise `sortRows(source(), effectiveKeys(), sortColumns(),
  compareText())`.
- **`sortRows`** (`sort-rows.ts`, pure): for each effective key, one pass computes the value
  and the emptiness of every row (an array per key); then an array of indices is sorted with a
  comparator that, per key, puts empty last, else compares and applies the direction; equal on
  every key compares the indices. The rows are then read in that index order.
- **Comparers per type** (`sort-rows.ts`, pure, specified by tests):
  - `text`: `compareText`;
  - `number`: `a < b ? -1 : a > b ? 1 : 0` (no subtraction: `number` and `bigint` may mix);
  - `date`: by time value, through `toDate` (moved with `DATE_ONLY` from `resolve-column.ts` to
    `to-date.ts`, shared by formatting and sorting);
  - `boolean`: `false` before `true`.
- **If the 300 ms bar is missed** (§ NFR), the fallback for text keys is ranking: sort the
  distinct texts once with the collator, then compare rows by integer rank. It changes
  `sortRows` only.

### 3. Header: layout, indicator, size, tokens

- **Layout.** Every header cell (sortable or not) becomes a flex container: a `.header-text`
  span (`min-width: 0`, `overflow: hidden`, `text-overflow: ellipsis`, `white-space: nowrap`,
  `flex: 0 1 auto`) and, on sortable headers, an indicator span (`flex: none`,
  `aria-hidden="true"`, a fixed width of 1.25 rem so the label does not jump when the arrow
  changes). `justify-content` follows the column's `align` (`start`, `center`, `end`).
- **Indicator.** The arrow is drawn with CSS (two borders rotated, no icon font, no text node):
  up for ascending, down for descending, faint up when unsorted (opacity chosen so the arrow
  keeps 3:1 against the header background in the default and Material themes). The position
  number of a secondary key, shown when there are two or more effective keys, is CSS generated
  content (`content: attr(data-sort-position)`), so it adds no text to `textContent` and does
  not reach the accessible name (the span is `aria-hidden`).
- **Tooltip.** `tooltipTarget` (`wj-grid.ts:604-608`) measures the `.header-text` span of a
  header cell (and the cell itself for data cells, as today); `showTooltip` (`:616`) takes a
  header's text from the column's `header`. `isTruncated` is unchanged.
- **Height (D7).** `headerHeight = computed(() => anySortable ? max(rowHeight, 3.0625) :
  rowHeight)`, with `anySortable` read from `columns()` (not the shown columns, so the header
  does not jump when a resize hides the only sortable column). 3.0625 rem is 49 px at a 16 px
  root: the row's 1 px bottom border sits inside its height, so the cell stays 48 px.
  - Bound as `[style.--wj-grid-row-height.rem]="headerHeight()"` on the header row
    (`wj-grid.html:13`): the header's height and line-height follow, data rows keep the
    variable set on `.table` (`:10`).
  - `scroll-padding-top` (`wj-grid.ts:94`) and the header argument of `pageRows` (`:427`) use
    `headerHeight`; the comments at `:43`, `:311` and `:426` say so. `visibleRange` needs no
    change (row offsets are relative to `.sizer`, and the overscan of 6 rows covers the
    taller header).
- **Pointer and hover.** `cursor: pointer` and `user-select: none` (D6) on sortable headers. A
  new token `--wj-grid-header-hover-background` (opaque: the header is sticky), with a neutral
  `light-dark()` fallback and a Material mapping.
- **Tokens.** `--wj-grid-sort-indicator-color` (fallback `currentColor`; Material:
  `--mat-sys-on-surface-variant`). Forced colors: the arrow and the number in `CanvasText`.
  Both tokens are added to the README's token table and to `theme/material.scss`.

### 4. Keyboard and pointer

**State table** (C is the column of the header; "others" are the other effective keys;
ineffective keys always end up after the effective ones):

| Action | C not an effective key | C effective, ascending | C effective, descending |
| --- | --- | --- | --- |
| Enter, click | `[C asc]` | `[C desc]` | `[C asc]` |
| Shift+Enter, Shift+click | others, then `C asc` | C becomes `desc` in place | C removed |

After the action: the announcement of § 5 (`notSorted` when no effective key is left), and
`aria-sort` on the new primary key's header.

- **Keys** (`onKeydown`, navigation mode): when `active.row === 0` and the active column
  (`resolved()[active.col]`, the same "active cell, not DOM focus" rule as the existing Enter
  path at `wj-grid.ts:406`) is sortable, Enter and Shift+Enter apply the table and prevent the
  default. Ignored: `event.repeat` (a held Enter sorts once), Enter with Ctrl, Alt or Meta, and
  Enter on a non-sortable header (unchanged: nothing). `nextCell` is unchanged (it returns
  `null` for Shift+Enter, `grid-navigation.ts:63-65`); Space stays reserved (#275).
- **Pointer.** A delegated `pointerdown` records the header cell it started on; a delegated
  `click` on a sortable header cell applies the table (Shift from `event.shiftKey`) only if the
  press started on the same cell and not inside an element marked `data-wj-grid-no-sort` (the
  resize handle of #261, the menu glyph of #265). A `click` with no `pointerdown` before it
  (activation by a screen reader in browse mode, VoiceOver's VO+Space) is accepted. Clicks with
  Ctrl, Alt or Meta are ignored. The click focuses the cell through the existing focus path
  (no default is prevented, D6).
- **States.** Sorting from the header works in every state: with no rows the model changes and
  is announced; while loading or failed the header has no Tab stop, so only a click sorts.

### 5. Descriptions and announcement (D5)

- **Description.** Each sortable header has `aria-describedby` pointing to elements in a hidden
  container outside `role="grid"` (ids from a per-grid counter):
  - a shared hint: `sortHint` ("Enter to sort, Shift+Enter to add a sort key" / "Invio per
    ordinare, Maiusc+Invio per aggiungere una chiave");
  - for a secondary key, its own element: `sortKey(position, direction)` ("sort key 2,
    ascending" / "chiave di ordinamento 2, crescente").
  The primary key needs no position: `aria-sort` carries its direction.
- **Announcement.** A live region `<div class="visually-hidden" aria-live="polite"
  aria-atomic="true">`, next to the existing `.live` region, outside `role="grid"`, present from
  the first render. Its text is an `announcement` signal. Only the header handlers call
  `announce()`; the app writing `sort` never does, so a restored view is not read out. The text
  is never cleared; when it would repeat, a trailing no-break space is toggled so it is read
  again. A `.visually-hidden` rule is added inside `@layer wj-grid` (the app's class does not
  reach the component's encapsulated template).
- **Test before closing the form.** NVDA and JAWS can read an `aria-sort` change on the focused
  header by themselves. The PR tests NVDA with Chrome and VoiceOver with Safari; if the change
  is read twice with one key, the announcement is kept only when the sort has two or more
  effective keys or becomes empty. The result and the rule chosen are recorded in this design.
- **Texts** (`WjGridTexts`, English and Italian):

| Key | English | Italian |
| --- | --- | --- |
| `sortAscending` (fragment) | ascending | crescente |
| `sortDescending` (fragment) | descending | decrescente |
| `sortedBy(keys)` | Sorted by Date, ascending, then by Unit, descending | Ordinamento per Data, crescente, poi per Unità, decrescente |
| `notSorted` | Not sorted | Nessun ordinamento |
| `sortHint` | Enter to sort, Shift+Enter to add a sort key | Invio per ordinare, Maiusc+Invio per aggiungere una chiave |
| `sortKey(position, direction)` | sort key 2, ascending | chiave di ordinamento 2, crescente |

`sortedBy` receives `readonly { header: string; direction: string }[]` (the direction already
one of the two fragments); the TSDoc of each key says what it is for, and that the two
direction keys are lowercase fragments.

### 6. Known gaps

- **Hidden primary key (D3).** When the primary key's column is hidden by `hideBelow`, no shown
  header carries `aria-sort` and the shown secondary keys start from "2". The announcement still
  names it. Closed by #265: the header menu's caption shows the whole sort.
- **Multi-sort on touch (D8):** closed by #265, whose menu has Add to sort and Remove from sort.
- **Members list adoption (#295)** needs server-side sorting (#283): its API takes one key and
  has no unsorted state.

### 7. Interaction with later phases

| Issue | Interaction |
| --- | --- |
| #261 resizing | The handle carries `data-wj-grid-no-sort`; a drag that starts on it never sorts (§ 4). |
| #262 reordering | A drag that starts on a header and ends elsewhere does not click that header; a drag that ends on the same header must cancel the click (a movement threshold, decided in #262). |
| #265 header menu | Opens with Alt+ArrowDown or Shift+F10 (`aria-haspopup`, `aria-keyshortcuts`); its pointer glyph is not focusable and carries `data-wj-grid-no-sort`; it shows the whole sort and offers multi-sort on touch. Enter keeps sorting (D2). |
| #266 state | `sort` as defined here, ineffective keys included. |
| #283 remote | Server-side sorting, a key limit, and what an empty sort means to a server (D1). |
| #307 defaults | `sortable` and `compare` can be grid defaults or column types. |
| #259 hidden columns | A hidden column keeps sorting; its key shows in the #265 menu's caption (§ 6). |

### 8. Demonstration (`/dev/patterns`)

- The first grid: Name, Category, Amount, Date and Active sortable; `[(sort)]` bound to a page
  signal shown under the grid as JSON. The second grid (`formatColumns`) strips `sortable`, so
  only the first sorts.
- The 50 000-row measure grid: `GridMeasure.generate()` sets `sortable` on every column;
  `[(sort)]` bound. A "Sort" button measures, with `GridMeasure.firstPaint`
  (`grid-measure.ts:69-77`), the time from setting `sort` to the next frame for three keys:
  `c0` (text), `c1` (number), and `c0` with a `format` that prefixes an accented word (the
  collator's slow path); one warm-up and 5 runs each, median shown.
- New i18n keys in `client/projects/rota/public/i18n/en.json` and `it.json`
  (`patterns.gridSort`, `patterns.gridMeasure.sort`, `patterns.gridMeasure.sortResult`).

### 9. Documentation changes

- `docs/analysis/10-wj-grid.md`: the phase 2 sorting bullet gets #260 and this design; "Decisions
  to take" gets "Sorting (taken, #260)": D1–D8 in one paragraph, the text-versus-value rule,
  empty last, `aria-sort` on the primary key only, rejected alternatives in one line each; the
  phase 7 bullet notes that server-side sorting (`external` mode, key limit) is designed there.
- `client/projects/wj-grid/README.md`: a "Sorting" section (keys, pointer, the model, the known
  gaps), the new texts in the key table, the new tokens in the token table.

## Alternatives Considered

### Alternative A: sort state inside the grid, with an output only

*   **Pros:** smaller API.
*   **Cons:** the app cannot set a sort (saved views, #266) without a second input.
*   **Reason for rejection:** a `model` is the Angular idiom for this and serialises as is.

### Alternative B: a button inside each sortable header

*   **Pros:** native button semantics, as in the WAI-ARIA sortable table example.
*   **Cons:** a widget in a header cell enters interaction mode (#258): Enter would move into the
    button instead of sorting.
*   **Reason for rejection:** in a grid the header cell is the focus target; Enter on it acts
    (D2).

### Alternative C: Enter cycles through three states

*   **Pros:** the input order is one key away; what `matSort` does.
*   **Cons:** in a multi-sort, plain Enter on the primary key would not reverse it; every third
    press drops the order the user was reading.
*   **Reason for rejection:** D4.

### Alternative D: always sort by value, or always by text

*   **Pros:** one rule.
*   **Cons:** by value, a translated category sorts by its code; by text, numbers and dates sort
    as strings ("10" before "9").
*   **Reason for rejection:** per type ("What a column sorts by").

### Alternative E: `aria-sort` on every sorted header

*   **Pros:** every key exposed as an attribute.
*   **Cons:** WAI-ARIA 1.2 asks for one header at a time.
*   **Reason for rejection:** primary only, secondary keys in their description.

### Alternative F: sort in a Web Worker

*   **Pros:** no main-thread work for very large data.
*   **Cons:** rows must be reduced to sort values and sent across; a worker is a build artefact
    in a library.
*   **Reason for rejection:** measured against the 300 ms bar; a miss tries ranking first (§ 2),
    then reopens this alternative (#294, 100 000 rows).

### Alternative G: `sortMode: 'external'` now

*   **Pros:** the members list could adopt sorting earlier.
*   **Cons:** its API takes one key and has no unsorted state; a server request per action needs
    the contract of #283.
*   **Reason for rejection:** D1.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Performance.** On the measure grid (50 000 rows × 30 columns), from setting `sort` to the
    next frame: under 300 ms for `c0`, `c1` and accented `c0` (median of 5 runs after a warm-up).
    Scrolling after a sort meets the #258 pass rule against the commit before #260 on the same
    machine; machine, browser, refresh rate and device pixel ratio recorded in the PR. A resize
    across `hideBelow`, an equal `sort` array or an ineffective key does not re-sort (specs).
*   **Accessibility.** WCAG 2.2 AA: 1.3.1 and 4.1.2 (`aria-sort`, descriptions, names unchanged),
    4.1.3 (status messages), 2.1.1 (keyboard), 2.4.7 and 2.4.11 (focus visible and not
    obscured under the taller sticky header), 1.4.1 (arrow and number, not colour), 1.4.11
    (indicator at 3:1), 2.5.8 and Rota's 48 px (header height), 1.4.4 and 1.4.10 (200 % and
    360 px: label truncates with its tooltip, the indicator keeps its width). Screen readers:
    NVDA with Chrome, VoiceOver with Safari.
*   **Provenance.** No code or text from another grid; the arrow, comparers and texts are written
    here.
*   **Dependencies.** None; peers stay `@angular/core` and `@angular/common`.
*   **Rollout and rollback.** The package is unpublished; the demo is the only consumer; the PR
    reverts on its own. Behaviour changes listed in the PR: the header cell's content is a span
    (and an indicator), the header is taller with a sortable column, Enter and click act on
    sortable headers, a second live region.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Paths are relative to the repository root. Branch `260-sorting` from the latest `develop`;
commits start with `#260`; one PR closes #260. Specs name the Goal, CUJ or WCAG criterion they
cover.

#### 1. `docs/analysis/10-wj-grid.md` (Modify), first commit with this design

*   The edits of § 9.

#### 2. `client/projects/wj-grid/src/to-date.ts` (Create), `resolve-column.ts` (Modify)

*   Move `toDate` and `DATE_ONLY`; `resolve-column.ts` imports them. Existing specs unchanged.

#### 3. `client/projects/wj-grid/src/wj-grid-sort.ts` (Create) and `wj-grid-sort.spec.ts`

*   Types; `applySortAction(sort, columnId, additive, isEffective)`, pure, implementing the state
    table with ineffective keys moved to the end; `effectiveKeys(sort, sortable)`.
*   Specs: every cell of the state table (Goal 1), ineffective and duplicate keys (D3), removing
    the last key.

#### 4. `client/projects/wj-grid/src/wj-grid-column.ts` (Modify)

*   `sortable`, `compare` with TSDoc.

#### 5. `client/projects/wj-grid/src/sort-rows.ts` (Create) and `sort-rows.spec.ts`

*   Comparers per type, emptiness per type, `sortRows`.
*   Specs (Goal 2, CUJ 5): collator order and ties, numbers with `bigint`, dates, booleans, empty
    last in both directions per type, stability by input index, custom `compare` receives
    values and never empty ones, multi-key.

#### 6. `client/projects/wj-grid/src/wj-grid-texts.ts` (Modify)

*   The six keys of § 5 in both sets, with TSDoc; `wj-grid-intl.spec.ts` covers the Italian
    `sortedBy`.

#### 7. `client/projects/wj-grid/src/wj-grid.ts`, `wj-grid.html`, `wj-grid.scss` (Modify)

1.  `source`, `sortColumns`, `effectiveKeys`, `compareText`, `items`; `sort` model.
2.  `headerHeight` and its three uses; the header row binding.
3.  Header layout, indicator, `aria-sort`, `data-sort-position`, `aria-describedby` and the
    hidden description container; tooltip target and text.
4.  Key and pointer handling (§ 4); `announce()` and the region; `.visually-hidden`.
5.  Tokens, hover, forced colors; TSDoc of the class and of `rowClass`.

#### 8. `client/projects/wj-grid/src/wj-grid-sorting.spec.ts` (Create)

*   CUJ 1–4 in Chromium; `aria-sort` on the primary only; descriptions; announcement text and
    none on a programmatic sort; repeat toggling; header height (comfortable 49 px, spacious
    56 px, no sortable column unchanged, at a 32 px root); Shift+click: focus on the header and
    no selection; a click that started elsewhere does not sort; `data-wj-grid-no-sort`;
    held Enter sorts once; a hidden column keeps sorting; a resize across `hideBelow` does not
    call the comparer; an equal `sort` keeps `items`' identity; a locale switch re-sorts text
    columns; the header tooltip shows the header text without the digit.

#### 9. `client/projects/wj-grid/theme/material.scss`, `public-api.ts`, `README.md` (Modify)

*   Tokens; exports `WjGridSortKey`, `WjGridSortDirection`; README § 9.

#### 10. `/dev/patterns` (Modify)

*   `client/projects/rota/src/app/dev/patterns/patterns.ts`, `patterns.html`, `grid-measure.ts`,
    `grid-measure.spec.ts`; `client/projects/rota/public/i18n/en.json`, `it.json` (§ 8). The
    focus readout keeps reading the header cell's text: with the digit in CSS content it reads
    the header alone.

### Verification Plan

| Check | Expected |
| --- | --- |
| `cd client && npm run format:check && npm run lint` | pass |
| `npm test -- --watch=false` | pass, new specs included |
| `npm run build && npm run build:grid` | pass; peers only `@angular/core` and `@angular/common`; `grep "from '" dist/wj-grid/fesm2022/*.mjs` shows only `@angular/*` (and `tslib`) |
| 360, 840, 1280 px | Header labels truncate with tooltip; indicator keeps its width |
| Keyboard only | CUJ 1 and 2 |
| Pointer | CUJ 3, no text selected |
| 200 % font size | Header at least 48 px of the new root; indicator visible |
| Light, dark, forced colors | Arrow and number visible, 3:1 at least |
| EN/IT at runtime | Hint, descriptions and announcement in the active language; text columns re-sorted |
| NVDA + Chrome, VoiceOver + Safari | Hint and position read; `aria-sort` read; announcement rule of § 5 decided and recorded |
| Performance | Table of the NFR in the PR |
| Provenance | No code or text from another grid (author's statement in the PR) |

--------------------------------------------------------------------------------

*Drafted with EGM*
