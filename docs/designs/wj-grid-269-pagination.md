# wj-grid #269: pagination

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-09
- **Issue:** [#269](https://github.com/wojciechjablonski96/rota/issues/269)
- **Builds on:** [#258 ARIA, keyboard and texts](./wj-grid-258-aria-keyboard-texts.md),
  [#260 sorting](./wj-grid-260-sorting.md), [#266 grid state](./wj-grid-266-grid-state.md),
  [#268 row height](./wj-grid-268-row-height.md), [#270 pinned rows](./wj-grid-270-pinned-rows.md)
- **Related designs:** [#402 internal architecture](./wj-grid-402-internal-architecture.md)
  (layering of `core`, `features` and `grid`)
- **Library rules:** [ADR-0007](../analysis/adr/0007-wj-ui-library.md),
  [`CODING_STANDARDS.md`](../../client/projects/wj-grid/CODING_STANDARDS.md)

Paths in code font are relative to `client/projects/wj-grid/src/` unless they start with
`client/` or `docs/`.

---

## Overview

The roadmap (`docs/analysis/10-wj-grid.md`, phase 3) asks for "pagination (client side) as a
separate component bound to the grid, plus 'load more'". This design adds one component,
`<wj-grid-paginator>`, placed by the app next to a grid and bound to it by a template reference:

```html
<wj-grid #people [columns]="columns" [rows]="rows" growWithRows />
<wj-grid-paginator [for]="people" [(pageIndex)]="page" [(pageSize)]="size" />
```

It has two modes:

- **`pages`** (the default): the grid shows one page of the view rows; the paginator offers
  first, previous, next and last page, a page size and the range shown ("26–50 of 312").
- **`load-more`**: the grid shows the first rows of the view rows; one button shows the next
  batch ("Show 25 more") and the status counts them ("50 of 312 rows shown"). It suits a phone,
  where a long list read from the top is easier to extend than to page.

The grid cuts its view rows to the paginator's range; everything else (sorting, focus, pinned
rows, row windowing, column features) works on the rows of the range as it works today on all
rows. The behaviour follows the common paginator of design systems (Material's among them), used
as a reference for behaviour only; no code, text or option names come from another grid.

### Delivery

| PR  | Content                                                                                                         | Visible change                      |
| :-- | :-------------------------------------------------------------------------------------------------------------- | :---------------------------------- |
| 0   | This design                                                                                                     | none                                |
| 1   | The link to the grid, the row range in `RowModel`, `<wj-grid-paginator>` in `pages` mode, texts, docs, the demo | a paginated grid on `/dev/patterns` |
| 2   | The `load-more` mode, its texts and its demo                                                                    | a "load more" grid                  |

### Terms

- **View rows:** the grid's `rows` as the user sees them ordered: sorted today, filtered then
  sorted after phase 4. The pipeline is `rows → (filter, phase 4) → sort → range`. Pinned rows
  (#270) are never paginated.
- **Row count:** the number of view rows, before the range applies.
- **Range:** the view rows the grid shows, `[start, end)`.
- **Paginator, pager:** the same thing. `WjGridPaginator` is the component; "pager" names the
  role in the internal contract: `PagerPort` is what the grid gives a pager (the library's
  `*Port` convention, #402), `BoundPager` what a pager gives the grid.
- **Page:** in `pages` mode, page _n_ (1-based, `pageIndex` _n_ − 1) is the range
  `[pageIndex × pageSize, (pageIndex + 1) × pageSize)`, cut at the row count.
- **Page count:** `max(1, ceil(rowCount / pageSize))`; **last page index:** page count − 1. In
  `load-more` mode the same numbers count batches.
- **Batch:** in `load-more` mode, `pageSize` rows; the range is `[0, (pageIndex + 1) × pageSize)`,
  so `pageIndex` is the number of batches shown minus one. The **next batch** is
  `min(pageSize, rowCount − end)` rows.
- **Requested and shown index:** `pageIndex` is the requested index; the shown index is the
  requested one clamped to `[0, last page index]` (D5).
- **User sort:** a sort from a header click, its keys, or its menu: the sorting port's `written`
  call (#266), made by `GridSorting` after each such write of `sort`.
- **Scrolling grid:** a grid with a height that scrolls its rows (#267), as against one that
  grows with its rows (`growWithRows`, #268).
- **Web page:** the document around the grid, to keep it apart from a paginator's page.

## The Problem

- **Long lists in a web page.** A grid that grows with its rows (#268) is the layout for short
  tables inside a web page, and warns above 1000 rows; a members list or a log can still be
  longer than a reader wants to scroll. Today the app must cut `rows` itself, and then sorting
  only sorts the cut.
- **Sorting must come first.** Pages of a sorted list are slices of the sorted rows: the cut has
  to happen inside the grid, after its sort, where the app cannot reach.
- **A paginator is one more accessible widget.** Its buttons, its status and its focus have to
  follow the grid's rules (keyboard only, screen reader, 200 % font, 360 px, light and dark,
  `WjGridIntl` texts); every app writing its own would repeat the work.

## Goals

- **G1.** A paginator component, bound to a grid, that pages the view rows, with two modes:
  `pages` and `load-more`.
- **G2.** Two-way `pageIndex` and `pageSize`, so an app can keep or restore the position.
  `pageIndex` is the requested page; the grid shows it clamped to the last page (D5).
- **G3.** A user sort shows the first page in `pages` mode; a page past the end after a change of
  `rows` shows the last page.
- **G4.** Keyboard and screen reader: every control a native button or `select`, focus never lost
  when a control stops applying, the outcome of each paginator action announced politely.
- **G5.** Every text from the grid's `WjGridIntl`, numbers formatted for its locale, English and
  Italian.
- **G6.** Works with every grid layout: a scrolling grid, `growWithRows`, variable row heights,
  pinned rows, and at 360 px.

## Non-Goals

- **Remote pagination.** The rows of one page fetched from a server need the request contract of
  phase 7 (`10-wj-grid.md`, "Remote contract"); this design pages rows the grid already has.
  § 8 says how the contract here extends to it.
- **Infinite scroll.** Loading the next batch when the reader scrolls near the end is a
  different pattern, with its own accessibility problems; `load-more` is the explicit button.
- **Page keys inside the grid.** No grid shortcut changes the page: PageDown keeps its meaning
  (one view down) and the paginator is one Tab away. Revisited if usability tests ask for it.
- **Pagination in `WjGridState`.** The state is "what the user made of a grid's columns" (#266);
  `pageIndex` and `pageSize` are models of the paginator, saved by the app if it wants.
- **A page-number list or a "go to page" field.** First, previous, next and last cover the lists
  the grid is for (hundreds to a few thousand rows); a numbered list does not fit 360 px.
- **Two paginators on one grid** (above and below it). The second is refused (§ 4).
- **Server-side rendering.** The binding needs no browser API (§ 1) and `showStart` runs only on
  a user action, but no SSR or hydration test is added; the library has none yet.

## Decisions

- **D1. A separate component bound with `for`.** The paginator is a sibling the app places where
  its layout wants it (below the grid, in a toolbar, sticky at the web page's bottom). It cannot
  be projected into the grid: the grid's host is its scroll container (#267), so content inside
  it would scroll with the rows. The binding is a template reference, as `<label for>` names a
  control: `[for]="grid"`.
- **D2. No public member on `WjGrid` for the link.** The grid and the paginator meet through an
  internal registry (`core/services/pager-registry.ts`): a module-level `WeakMap<object,
PagerPort>` the grid fills in its constructor and the paginator reads. A `WeakMap` because the
  paginator must find the port of an instance it did not create, and DI cannot reach a sibling:
  the grid is not an ancestor of the paginator. The grid's public surface stays its inputs,
  models, outputs and `WjGridApi`; nothing an app could call by mistake appears on the class.
  The registry and the port types live in `core/`, which features and the grid both may import
  (#402); `for` is typed `object`, since a feature cannot name `WjGrid`.
- **D3. The grid cuts after sorting.** `RowModel.items` becomes the range of the view rows;
  `RowModel` gains `viewRows` (today's `items`) and `rowCount`. Readers of `items` (row keys,
  counts, row layout, focus, the `growWithRows` warning) see the range. The duplicate-key warning
  reads `viewRows`, so a key repeated on two pages is still reported. `rowClass(row, index)`
  receives the index within the range, as `aria-rowindex` does (D8).
- **D4. The paginator owns the position.** `pageIndex` (0-based) and `pageSize` are its models.
  The grid only reads the range: with no paginator bound, or after it is destroyed, the grid shows
  every row, as today.
- **D5. No effect writes a model.** The shown index is
  `clamp(floor(pageIndex), 0, lastPageIndex)`, a `computed` (`NaN` counts as 0): when `rows`
  shrink, the last page shows, and `pageIndex` keeps the requested value until the next user
  action. When the rows come back (the app clears its own search), the requested page shows
  again: the app did not move the reader, so the grid returns where they were. Every action
  (first, previous, next, last, show more, size change) starts from the shown index. In `pages`
  mode a user sort writes `pageIndex` 0 through `BoundPager.viewChangedByUser()`, which the grid
  calls from the sorting port's `written` call: an event, not an effect. A sort the app writes,
  `setState`, a column resize, move or hide do not reset the page: the app owns those changes and
  writes `pageIndex` with them if it wants. The binding writes only the grid's internal
  `boundPager` signal, from lifecycle hooks (§ 1).
- **D6. Controls stay focusable.** A control that stops applying (Next on the last page, "Show
  more" when every row is shown) takes `aria-disabled="true"`, a disabled look and no action; it
  is never `disabled`, which would drop focus to the document when the last Next is pressed.
  First and Previous on the first page stay focusable for the same reason; the four buttons keep
  their places, so the layout does not move.
- **D7. Announced through the grid's announcer.** The visible range ("26–50 of 312") is plain
  text. After each of its own actions the paginator announces the outcome through the port's
  `announce`, which writes the grid's live region (`GridAnnouncer`): one live region per grid, so
  a sort announcement and a page announcement never race in two regions. A user sort announces
  only the sort; app changes of `rows` announce nothing, so a polling app stays quiet. The spoken
  text uses words ("Rows 26 to 50 of 312"), since screen readers may skip the en dash.
- **D8. A range is the whole grid for ARIA and the keyboard.** `aria-rowcount` and
  `aria-rowindex` count the rows of the range (plus the header and pinned rows, as today);
  Ctrl+End reaches the range's last row, or the last bottom pinned row when there is one (#270).
  Absolute indexes would announce "row 300" in a grid where only 25 rows can be reached; the
  paginator's text names the position in the whole list. An app can point the grid's
  `ariaDescribedby` at the paginator's range for that context.
- **D9. A new page starts at its top.** In `pages` mode, the navigation buttons and a size change
  scroll a scrolling grid's host to the top (`scrollTop = 0`, instant) through the port's
  `showStart()`; under `growWithRows` the web page does not scroll, so the paginator stays under
  the pointer. A user sort and a clamp do not call it. In `load-more` mode nothing scrolls: the
  new rows appear below the ones read.
- **D10. Focus stays on the control.** Changing page or loading more keeps focus on the button
  that did it. The grid's active cell is recovered as after any change of rows (#270,
  `recoverFocus`, which looks the active row up by key): in `pages` mode its key is not in the
  new page, so it keeps its position in the range; in `load-more` mode its key is still there, so
  it stays on its row. The grid's roving tab stop stays valid in both.
- **D11. A page size change keeps the first row in view.** Only the paginator's own `select`
  runs this rule, in `pages` mode: the new index is the page that holds the first row shown,
  `floor(start / newSize)`, with `start` from the shown index. An app write of `pageSize` keeps
  `pageIndex` (clamped as in D5). `load-more` mode has no `select`: `pageSize` is its fixed batch
  size.
- **D12. Look from the grid's tokens.** The paginator's styles live in `@layer wj-grid` and read
  the `--wj-grid-*` variables only through `tokens.$…` (`core/styles/_tokens.scss`), with their
  fallbacks, so it matches the grid with no theme. Since it is not inside the grid, variables an
  app sets on its own `wj-grid` element do not reach it: the README asks apps to set them on a
  common ancestor or on `wj-grid-paginator` too. PR 1 adds `wj-grid-paginator` to the selector of
  `client/projects/wj-grid/theme/material.scss`.

## Critical User Journeys (CUJs)

### CUJ 1: Read a long list page by page (PR 1)

A manager opens a list of 312 members, 25 per page. The paginator under the grid reads "1–25 of
312". They press Next: the grid shows rows 26–50 from its top, the text reads "26–50 of 312" and
a screen reader says "Rows 26 to 50 of 312". They sort by name from the header: the grid shows
the first page of the new order and the screen reader announces the sort.

### CUJ 2: Keyboard only (PR 1)

A keyboard user Tabs out of the grid to the paginator, presses Enter on Next until the last page:
Next and Last turn `aria-disabled`, focus stays on Next, the screen reader says "Rows 301 to 312
of 312". Shift+Tab returns to the grid, on the cell its roving tab stop kept.

### CUJ 3: Change the page size (PR 1)

On page 3 (`pageIndex` 2) of 25 rows (51–75), the user picks 50 rows per page: the grid shows
page 2 (`pageIndex` 1, rows 51–100), which holds the first row they were reading.

### CUJ 4: Load more on a phone (PR 2)

At 360 px, a grid that grows with its rows shows 25 rows and a full-width "Show 25 more" button
with "25 of 60 rows shown". Pressing it twice shows all 60 rows; the button reads "Show 10 more"
before the last press, then "All rows shown", `aria-disabled`, with "60 of 60 rows shown".

## Technical Plan (Architecture)

### 1. The link (`core/contracts/pager-port.ts` and `core/services/pager-registry.ts`, new, PR 1)

```ts
/** A range of the view rows: `[start, end)`. */
export interface RowRange {
  readonly start: number;
  readonly end: number;
}

/** What a pager gives the grid it is bound to. */
export interface BoundPager {
  readonly range: Signal<RowRange>;
  /** Called by the grid after a user sort (later, a user filter): the view rows changed. */
  viewChangedByUser(): void;
}

/** What a grid gives the pager bound to it (ADR-0007). */
export interface PagerPort {
  /** The number of view rows, before the range applies. */
  readonly rowCount: Signal<number>;
  /** The grid's texts and locale, so the pager speaks the grid's language. */
  readonly intl: Pick<WjGridIntl, "texts" | "locale">;
  /** The id of the element with `role="grid"`, for `aria-controls`. */
  readonly gridElementId: string;
  /** Binds a pager; returns the call that unbinds it, or `null` when a pager is already bound. */
  bind(pager: BoundPager): (() => void) | null;
  /** Scrolls a scrolling grid to its first data row (D9); nothing under `growWithRows`. */
  showStart(): void;
  /** Writes the grid's live region (D7). */
  announce(text: string): void;
}
```

```ts
// core/services/pager-registry.ts
export function registerPagerPort(grid: object, port: PagerPort): void;
export function pagerPortOf(grid: object): PagerPort | undefined;
```

`PagerPort` joins `grid/ports.spec.ts` (no `WritableSignal` at any depth); the registry's file
comment and `core/README.md` say why a `WeakMap` (D2).

**Binding timing.** The paginator binds in `ngOnChanges` when `for` changes (unbinding the
previous grid) and unbinds in `ngOnDestroy`. Lifecycle hooks of sibling components run during the
parent's template pass, before any child view is refreshed, so the grid's first render already
reads the range, whichever of the two comes first in the template: a 5000-row list under
`growWithRows` never renders 5000 rows. Its warning does not fire either, as it reads `items` in an
`afterRenderEffect`: the grid's view effects run before the parent's template pass, so before the
paginator binds (found in PR 1). An effect would run only
when the paginator's own view refreshes, after a grid placed before it. A paginator rendered by a
later child component (another component's template) binds after the grid's first render: the
grid renders once more with the range. The README recommends siblings.

When `pagerPortOf(for())` is `undefined` (not a `WjGrid`), the paginator warns once in dev mode
and shows a row count of 0. When `for` names another grid, `pageIndex` is kept and clamped there.

### 2. The range in `RowModel` (`grid/row-model.ts`, PR 1)

- `RowModelInputs` gains `range: Signal<RowRange | null>`: the bound pager's range, `null`
  without one.
- `viewRows` (today's `items`) keeps the sort; `items` becomes `viewRows().slice(start, end)`
  when a range is set, else `viewRows()` itself (no copy).
- `rowCount = computed(() => this.viewRows().length)` feeds `PagerPort.rowCount`.
- Pinned rows keep their rule (#270, D2): none while `items` is empty. The shown index is clamped
  (D5), so `items` is empty only with no view rows.

### 3. The grid (`grid/grid-pager.ts`, new, and `grid/wj-grid.ts`, PR 1)

`wj-grid.ts` is past the 800-line limit of #402, so the new job goes to its own class.
`GridPager` holds the `boundPager` signal and the `range` computed, implements `PagerPort` and
registers it. Its `bind` sets the signal and refuses a second pager with a dev warning
(`grid/dev-warnings.ts`), returning `null`, so the refused paginator knows to show a row count
of 0. Its `showStart` writes `host.scrollTop = 0` unless
`growWithRows`.

In `wj-grid.ts`:

- `GridPager` is built in the constructor order, above `rowModel`, whose `range` input it feeds:
  field initialisers run in order.
- The sorting port's `written` becomes
  `() => { this.gridState.written(); this.pager.viewChanged(); }`, and `viewChanged` calls
  `boundPager()?.viewChangedByUser()`. `ColumnModel`'s own `written` (column resize, move, hide)
  does not call it. `sortFromMenu` returns early for an already-checked radio and calls neither.
  The TSDoc of `SortingPort.written` names both uses.
- The `role="grid"` element gets `[id]="gridId"`, exposed as `gridElementId`.
- The `growWithRows` warning reads `items`, now the range, in an `afterRenderEffect` instead of
  an `effect`, so it sees the range on the first render (Binding timing, § 1). The duplicate-key
  warning reads `viewRows` (D3).
- `aria-rowcount` and `aria-rowindex` need no change (D8): they already derive from `counts`.

### 4. The paginator (`features/pagination/`, new, PR 1 and PR 2)

`wj-grid-paginator.ts`, `.html`, `.scss`, `.spec.ts`, a `README.md`, and `pager-math.ts` with its
spec for the pure functions: page count, shown index, range, the index after a size change, the
next batch, the effective size and the offered sizes. `WjGridPaginatorMode` lives in
`core/model/wj-grid-paginator-mode.ts`; PR 1 declares it as `'pages'` alone, and PR 2 adds
`'load-more'`, so no release offers a mode that does nothing.

Inputs and models:

| Member            | Kind             | Default             | Meaning                                                     |
| :---------------- | :--------------- | :------------------ | :---------------------------------------------------------- |
| `for`             | `input.required` |                     | The grid to page (`object`, D2)                             |
| `mode`            | `input`          | `'pages'`           | `pages` or `load-more`                                      |
| `pageIndex`       | `model`          | `0`                 | The requested page; in `load-more`, batches shown minus one |
| `pageSize`        | `model`          | `25`                | Rows per page or per batch                                  |
| `pageSizeOptions` | `input`          | `[10, 25, 50, 100]` | The sizes the `select` offers (`pages` mode)                |

**Sanitising.** The effective size is `floor(pageSize)` when that is at least 1, else 25, with a
dev warning; the model keeps what the app wrote. The shown index is sanitised by D5. The offered
sizes are the options floored, at least 1, without duplicates, with the effective size added,
sorted; the `select` shows with two or more. Option labels use the grid's locale; the chosen
value is read back as a number.

**Mode change.** A runtime change of `mode` keeps `pageIndex`; its meaning follows the new mode,
clamped (D5). A user sort in `load-more` mode writes nothing: the range starts at 0, so the
reader sees the top of the new order with as many rows as before.

**A second paginator.** The grid refuses it (§ 3): it renders, with a row count of 0, and its
actions do nothing; the dev warning names the cause.

Template, `pages` mode, in a `role="group"` named by `texts.pagination`:

- a `select` with a visible label (`texts.rowsPerPage`), shown with two or more sizes (D11);
- the range text, `texts.pageRange(first, last, rowCount)`;
- four buttons with inline SVG icons (`aria-hidden`, `currentColor`, sized in `em`) and an
  accessible name each (`firstPage`, `previousPage`, `nextPage`, `lastPage`), `aria-disabled`
  at the ends (D6), each with `aria-controls` set to `gridElementId`. A click or Enter on an
  `aria-disabled` button does nothing.

`load-more` mode (PR 2): the text `texts.rowsShown(shown, rowCount)` and one button with
`aria-controls`, `texts.showMore(nextBatch)`, or `texts.allRowsShown` with `aria-disabled` when
every row is shown.

During the grid's `loading` and `error` states the paginator stays as the row count makes it: the
rows the grid has are still the rows it pages.

Layout: one flex row that wraps, aligned to the inline end, gaps in `rem`; at 360 px the `select`
and the range take the first line and the buttons the second. Under `@media (pointer: coarse)`
every control is at least `3rem` (48 px) square, the roadmap's touch bar; the grid's own
`.wj-grid-touch` class does not reach a sibling. Focus ring: `0.125rem solid
tokens.$focus-ring-color`, `Highlight` under forced colours, as `wj-grid.scss`. The disabled look:
`tokens.$disabled-opacity`, `GrayText` under forced colours.

### 5. Texts (`core/i18n/wj-grid-texts.ts`, PR 1 and PR 2)

Text functions take numbers and format them inside each set, with module-level formatters as
today's `EN_PERCENT` and `EN_PLURAL` (`EN_NUMBER`, `IT_NUMBER`, plain `Intl.NumberFormat` of the
set's locale: "12,345" and "12.345").

| Key                                   | English                                     | Italian                                              |
| :------------------------------------ | :------------------------------------------ | :--------------------------------------------------- |
| `pagination`                          | Pagination                                  | Paginazione                                          |
| `rowsPerPage`                         | Rows per page                               | Righe per pagina                                     |
| `pageRange(first, last, total)`       | `26–50 of 312`; `26 of 26`; `0 of 0`        | `26–50 di 312`; `26 di 26`; `0 di 0`                 |
| `pageRangeSpoken(first, last, total)` | Rows 26 to 50 of 312; Row 26 of 26; No rows | Righe da 26 a 50 di 312; Riga 26 di 26; Nessuna riga |
| `firstPage`                           | First page                                  | Prima pagina                                         |
| `previousPage`                        | Previous page                               | Pagina precedente                                    |
| `nextPage`                            | Next page                                   | Pagina successiva                                    |
| `lastPage`                            | Last page                                   | Ultima pagina                                        |
| `showMore(count)` (PR 2)              | Show 1 more; Show 25 more                   | Mostra un'altra; Mostra altre 25                     |
| `allRowsShown` (PR 2)                 | All rows shown                              | Tutte le righe mostrate                              |
| `rowsShown(shown, total)` (PR 2)      | 1 of 1 row shown; 50 of 312 rows shown      | 1 di 1 riga mostrata; 50 di 312 righe mostrate       |

Plurals go through the set's `Intl.PluralRules`; `rowsShown` agrees with `total`. In `load-more`
mode the paginator announces `rowsShown` after each press. The new keys are required in
`WjGridTexts`: an app-built text set needs them, which the release notes say.

### 6. Public API (PR 1 and PR 2)

`public-api.ts` exports `WjGridPaginator` and the type `WjGridPaginatorMode`;
`client/projects/wj-grid/etc/wj-grid.api.md` is regenerated. TSDoc on the class gives the binding
example of the Overview and says that a user sort shows the first page; the `pageIndex` TSDoc
says it is the requested page, shown clamped, and its `load-more` meaning.

### 7. Demonstration (`client/projects/rota/src/app/dev/patterns/patterns.html` and `.ts`, PR 1 and PR 2)

PR 1: a grid of 312 generated rows that grows with its rows, with a paginator of 25. PR 2: the
same data with a `load-more` paginator.

### 8. Interaction with other features

- **Sorting (#260, #266):** user sorts reset `pages` mode (D5); app sorts and `setState` do not.
- **Filtering (phase 4):** a user filter calls `viewChangedByUser()` too, and `rowCount` counts
  after filtering; the names here are neutral for it. App-side row changes (the app's own search
  box) do not reset the page: the app writes `pageIndex` 0 itself, as the README says.
- **Selection (phase 5):** selection is keyed by `rowId`, so it survives page changes; a
  Shift range stops at the range's edge (D8). Whether "select all" means the page or every row is
  phase 5's choice.
- **Remote data (phase 7):** `rowCount` will come from the server's total and the grid will not
  cut; the reset becomes a fetch of page 0, and `load-more` a fetch of the next block. The port
  keeps its shape.
- **Fit to content (#262):** it measures the rows rendered, so only the current range; accepted.
- **Pinned rows (#270):** shown on every page, never counted.
- **Row windowing (#267):** windows the range like any rows.

## Risks

- **The paginator moves under the pointer.** Under `growWithRows`, a short last page makes the
  grid shorter and the paginator rises. D9 keeps the web page from scrolling; the jump on the last
  page remains, as in other paged tables. An app can give the grid a `min-height`.
- **A `WeakMap` link is unusual.** It keeps the class's surface clean (D2) at the cost of a
  lookup a reader may not expect; the registry's comment and the paginator's README say why.
- **Large `rows` with `growWithRows`.** The dev warning counts the range; an app that pages
  10 000 rows by 1000 still renders 1000 rows per page, within the limit. Destroying the
  paginator renders every row again (D4); the README says so.
- **A paginator in a later child component** costs one full render before it binds (§ 1).

## Alternatives Considered

- **`pageSize` and `pageIndex` inputs on the grid, with a dumb paginator.** One less component
  link, but the app then wires the total count back from the grid (an output or a public signal)
  and every app repeats the reset on sort. Rejected: the analysis asks for a bound component.
- **The reverse link, `<wj-grid [paginator]="p">` with `<wj-grid-paginator #p>`** (the shape of
  `matAutocomplete` and `cdkMenuTriggerFor`). No registry, no layering question, no timing gap.
  Rejected: it adds a public input to the grid and a public method on the paginator for the grid
  to call, both members an app could misuse (D2); the lifecycle-hook binding closes the timing
  gap for siblings.
- **Binding in an `effect`.** It runs after a grid placed before the paginator has rendered every
  row (§ 1).
- **A paginator projected inside the grid.** It would scroll with the rows (D1).
- **A public `rowCount` signal and `setRange` method on `WjGrid`.** Simpler to read than the
  registry, but they are calls an app must not make while a paginator is bound. Rejected for D2.
- **A `role="status"` range in the paginator.** A second live region next to the grid's: a sort
  and its page reset would race, and every app change of `rows` would be spoken (D7).
- **`disabled` buttons at the ends.** Native and simpler, but focus falls to the document on the
  last page (D6).
- **Absolute row indexes.** "Row 300 of 312" in a 25-row grid (D8).

## Open Questions

None.

## Detailed Implementation Plan

### PR 0: design

This document, reviewed with egm.

### PR 1: link, range and `pages` mode

- Create `core/contracts/pager-port.ts`, `core/services/pager-registry.ts` (with spec),
  `core/model/wj-grid-paginator-mode.ts`, `grid/grid-pager.ts`, `grid/pagination.spec.ts`.
- Modify `grid/row-model.ts` (range, `viewRows`, `rowCount`), `grid/wj-grid.ts` and
  `wj-grid.html` (pager, `written`, grid id), `grid/dev-warnings.ts` (second pager, duplicate keys
  on `viewRows`), `grid/ports.spec.ts`, `core/contracts/sorting-port.ts` (TSDoc).
- Create `features/pagination/` with `pager-math.ts`, the component in `pages` mode, its README.
- Modify `core/i18n/wj-grid-texts.ts` (PR 1 keys in `WJ_GRID_EN` and `WJ_GRID_IT`),
  `client/projects/wj-grid/theme/material.scss` (selector).
- Modify `public-api.ts`, `etc/wj-grid.api.md`, the READMEs (library, `src/`, `core/`, `grid/`,
  `features/`), the demo files of § 7. The benchmark gate runs unchanged.

### PR 2: `load-more`

- The mode in the component and `pager-math.ts`; its texts; the demo.

## Verification Plan

### `pager-math.ts` cases (PR 1, PR 2)

- Page count: 0 rows → 1 page; 25 rows by 25 → 1; 26 → 2.
- Shown index: 9 of 3 pages → 2; −1 → 0; 1.5 → 1; `NaN` → 0.
- Effective size: 0, −5 and `NaN` → 25; 2.5 → 2.
- Range: `pages` index 1 by 25 of 30 → `[25, 30)`; `load-more` index 1 by 25 of 30 → `[0, 30)`.
- Size change: start 50 to size 50 → index 1; start 0 → 0.
- Offered sizes: `[50, 10, 10, 0]` with size 25 → `[10, 25, 50]`.
- Next batch: 60 rows, 50 shown by 25 → 10; 60 shown → 0.

### Behaviour specs (`features/pagination/wj-grid-paginator.spec.ts`, `grid/pagination.spec.ts`)

- The grid shows only the range's rows; without a paginator, all rows; after the paginator is
  destroyed, all rows again.
- First render: 5000 rows, `growWithRows`, a paginator of 25 placed after the grid and placed
  before it: never more than 25 data rows rendered, no `growWithRows` warning.
- A header sort and a menu sort sort every row, show page 0 and write `pageIndex` 0; an app write
  of `sort`, `setState`, a column resize and a move keep the page; in `load-more` a sort writes
  nothing.
- `rows` shrinking past the page shows the last page without writing `pageIndex`; growing back
  shows the requested page; Previous after a clamp writes the shown index minus one. Both modes.
- An app write of `pageSize` keeps `pageIndex`; a runtime `mode` change keeps it.
- Next on the second-to-last page: focus stays on Next, which is `aria-disabled`; Enter and a
  pointer click on it do nothing.
- The range text after each change; `0 of 0` with no rows; the spoken text announced through the
  grid's live region after a paginator action, and nothing after an app change of `rows`.
- Size change keeps the first row (CUJ 3); the `select` hidden with one size.
- A page change scrolls a scrolling grid to the top, with a wrapping column (variable heights),
  and leaves a `growWithRows` web page alone; `load-more` never scrolls.
- `aria-rowcount` counts the range; Ctrl+End reaches the range's last row, and the last bottom
  pinned row when there is one; the active cell is kept in range after a page change.
- `aria-controls` names the `role="grid"` element's id.
- Pinned rows show on every page.
- A key repeated on two pages warns as a duplicate.
- A second paginator on the same grid warns and is ignored; switching `for` to another grid
  unbinds the first, which shows all its rows again.
- `load-more` (PR 2): the range grows, focus stays, the button's next batch, "All rows shown" and
  `aria-disabled` at the end.
- Italian texts, singular forms and a five-digit number format.

### Manual checks (PR 1 and PR 2)

360, 840 and 1280 px; keyboard only; NVDA and VoiceOver (one announcement per page change, and a
sort on page 5 announcing the sort only); light and dark; 200 % font size.
