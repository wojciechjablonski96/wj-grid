# wj-grid #328: card layout per row on narrow widths

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-19
- **Issue:** [#328](https://github.com/wojciechjablonski96/rota/issues/328)
- **Builds on:** [#258 ARIA, keyboard and texts](./wj-grid-258-aria-keyboard-texts.md),
  [#259 phone layout](./wj-grid-259-phone-layout.md) (its Alternative E became this issue),
  [#262 column reorder and chooser](./wj-grid-262-column-reorder.md),
  [#264 column groups](./wj-grid-264-column-groups.md),
  [#268 row height](./wj-grid-268-row-height.md) (content-sized rows),
  [#269 pagination](./wj-grid-269-pagination.md),
  [#270 pinned rows](./wj-grid-270-pinned-rows.md)
- **Related designs:** [#260 sorting](./wj-grid-260-sorting.md),
  [#261 resizing](./wj-grid-261-resizing.md),
  [#263 column pinning](./wj-grid-263-column-pinning.md),
  [#265 header menu](./wj-grid-265-header-menu.md),
  [#267 column virtualisation](./wj-grid-267-column-virtualisation.md),
  [#271 benchmark](./wj-grid-271-performance-benchmark.md),
  [#402 internal architecture](./wj-grid-402-internal-architecture.md),
  [#449 group header menu](./wj-grid-449-group-header-menu.md)
- **Library rules:** [ADR-0007](../analysis/adr/0007-wj-ui-library.md),
  [`CODING_STANDARDS.md`](../../client/projects/wj-grid/CODING_STANDARDS.md)

Code paths below are relative to `client/projects/wj-grid/src`.

---

## Overview

On a phone the grid is a table that hides columns by width (`hideBelow`, #259). The row header
column always stays, and the other columns leave as the grid gets narrower. That works when 2
or 3 columns are shown. It fails for a list whose rows carry 5 to 8 facts the user needs
together, such as name, role, unit, contract, status and actions: the table either drops facts
or scrolls sideways.

This design adds a **card layout**. When the grid is narrower than a width the app sets
(`cardBelow`), each row is shown as one card, and the cards are stacked in one column. The app
draws the card with a template, or the grid draws a default card. The grid stays one widget,
with the same rows, sort, pagination, pinned rows and virtual scrolling. Its focus, keyboard
and screen reader model is the table's, reduced to one column (D8 to D10).

This design adds:

- **`cardBelow`**, a grid input in rem: when the grid's own width falls below it, rows become
  cards (D1, D2);
- **`wjGridCard`**, a directive on `ng-template` whose template draws one card, with a typed
  context `WjGridCardContext<T>`;
- **a default card**, which shows a title and then the other card columns as label and value
  pairs, for when no template is given;
- **`layout`**, a read-only public signal, `'table' | 'cards'`, so the app can show its own
  sort control in card layout;
- the keyboard, focus and ARIA model of a grid with no header row and one column.

In card layout, rows are content-sized (#268). The grid measures each card, and a card is as
tall as its content. A card is never shorter than the card minimum (D6): 3 rem, or the
density's row height if that is taller.

No code, text or option names come from another grid or component library.

### Delivery

| PR | Content | Visible change |
| :--- | :--- | :--- |
| 0 | This design | none |
| 1 | Pure logic and model: `WjGridLayout`, `WjGridCardContext<T>`, the `WjGridCard` directive, `layoutFor`, `GridDims.firstRow`, the card-aware `nextCell`, `recoverFocus`, `recoverGroupFocus` and `cardFocusAt`, `ColumnModel.cardColumns`. Nothing is exported or wired | none |
| 2 | Wiring: the `cardBelow` input, `layout`, rendering, ARIA, the state row, default card, measured heights, the rem probe (D13), focus and keyboard, the layout switch (D12), the tooltip guard (D11); public API and README. Started without the device check, which was skipped (D15) | cards below `cardBelow` |
| 3 | `/dev/patterns` demo, quality bars, benchmark numbers | demo |

PR 2 is large, but splitting it would ship cards that still use the table keyboard (Up would
move focus to a header that is not rendered). PR 1 takes every part that can land without a
visible change.

### Terms

- **Table layout:** the grid as today, with header rows, columns and cells.
- **Card layout:** each row is one card; there is no header row and there is one column.
- **Card:** one row's element in card layout: a `row` with one `gridcell` that holds the
  card's content.
- **Logical row:** a row's number across the sections (`row-sections.ts`): 0 is the header,
  then the pinned top rows, the data rows and the pinned bottom rows. Card layout keeps the
  numbers and has no row 0.
- **Shown columns:** `ColumnModel.resolved()`, the table's columns at the current width, after
  `visibility`, collapsed groups and `hideBelow`.
- **Card columns:** `ColumnModel.cardColumns()` (D5), the columns a card shows: the same as
  the shown columns, except that `hideBelow` is ignored.
- **Active cell:** `GridFocus.current`, a `CellFocus` (row, column index, `columnId`, row key)
  or a `GroupFocus`. It is the one cell with `tabindex="0"` (`WjGrid.tabIndexOf`).
- **State row:** in card layout, the row the grid renders instead of the cards while there are
  none to show (loading, empty, error); its one gridcell is the **state cell** (D8). In the
  empty state the state cell is the grid's Tab stop.
- **Table column:** the column index and `columnId` of a `CellFocus`. Card layout keeps them
  unchanged (D9).
- **Interaction mode:** the mode in which keys go to the widgets inside the active cell
  (#258), entered with Enter or F2 and left with Escape or F2. **Navigation mode** is the
  opposite: keys move the active cell.
- **Layout switch:** the layout changing, in either direction. A rotation, a resized window or
  panel, a font-size change, a new `cardBelow` value or the first measure (D1) can cause one.
- **Density:** the grid's `density` input (`compact`, `comfortable`, the default, and
  `spacious`), which sets the table's row height, `ROW_HEIGHT[density]` in rem.
- **Row base:** `WjGrid.rowBase()`, the base height of one row in the current layout (D6): the
  density's row height in table layout, the card minimum in card layout. Not to be confused
  with `WjGrid.baseRowHeight()`, which stays the density's table row height in both layouts.
- **Body state:** `WjGrid.state()`: `'rows'` when there are rows to show, else `'loading'`,
  `'empty'` or `'error'` (an error wins even with rows), which `.live` shows through its slot.
- **Content mode:** the #268 `RowLayout` mode in which rows are sized by their content and
  measured; `MeasureSource.content` says whether it is on.
- **`growWithRows`:** the #268 mode in which the grid has no scroll of its own and renders
  every row, so the page scrolls.
- **Code names:** `GridView` (`grid/grid-view.ts`) derives the rendered rows and offsets;
  `RowLayout` (`grid/row-layout.ts`) holds row heights and offsets, keyed through its
  `MeasureSource`; `RowMeasure` feeds it the heights the `ResizeObserver` reads;
  `hiddenReasons` and `resolveColumn` (`grid/column-model.ts`) decide why a column is hidden
  and build its resolved form.
- **Epoch:** the time during which the measured heights stay comparable (D6). An epoch starts
  when `content`, `base` or `layout` of the `MeasureSource` changes: a layout switch, a density
  change, or content mode turning on. New keys never start one.
- **Parked focus:** in card layout, the previous `CellFocus` kept as it is while every section
  is empty (D8, rule 2).
- **`moved`:** a `GridFocus` field, set when the user moves or focuses a cell (`noteCellFocus`,
  moves made with keys): before that, recovery follows the data, not the user.
- **The two scroll modes:** a grid that **scrolls itself** (the default, virtual) and a grid that
  **grows with its rows** (`growWithRows`, where the page scrolls).

## The Problem

#259 settled the phone layout as column hiding by width. It moved the card list to phase 3
(its Alternative E) because four things were missing. #268 has since solved item 3.

1. The keyboard model and focus recovery fall back to row 0, the header row, which card layout
   does not have (D8).
2. The active cell (`CellFocus`) holds a row and a column. A card has no columns, yet the
   active cell's table column must survive a round trip from table to cards and back (D9).
3. Fixed row heights clip a card at 200 % font size.
4. The truncation tooltip works per cell, and a card has many lines (D11).

The issue lists more points to settle:

- where the sort state and `aria-sort` live without a header (D7);
- what happens to scroll and focus on a rotation (D12);
- what the font-size observer watches when there is no header (D13);
- whether VoiceOver on iOS and TalkBack can swipe past the rendered cards of a virtual list
  (D15).

The first consumer is the members list:
[#295](https://github.com/wojciechjablonski96/rota/issues/295) adopts the grid there, in place
of a `mat-table`, with `growWithRows` (the roadmap's layout for small data sets, #268). At
360 px it must show each member's name, role, unit and status with the row's actions, and must
not scroll sideways. So both paths ship together and get the same guarantees: a grid that
scrolls itself, with virtual cards, and a grid that grows with its rows, where the page
scrolls.

## Goals

- Below `cardBelow`, every row is a card: data rows and pinned top and bottom rows. At or above
  `cardBelow`, the grid is a table, as today (D2).
- The app draws a card with a template. Without a template, a default card
  shows the card columns.
- At 360 px, with `cardBelow` above 22.5 rem, nothing scrolls sideways, and every card is at
  least 48 px tall at the default font size. At 200 % font size a card's text wraps and the
  card grows: no fixed height clips it.
- The keyboard works as in a one-column table: Up and Down move between cards, Enter or F2
  enter a card's widgets, and from a card, Tab leaves the grid; inside a card, Tab cycles its
  widgets (D10). The grid has at most one Tab stop, under the same rules as table layout (D8).
- A screen reader reads a card as one cell and gives its position in the list, for example
  "row 4 of 120".
- Scrolling is virtual, as in table layout: the grid renders the visible cards plus 6 cards on
  each side (`OVERSCAN`, D15).
- These work in both layouts: sort, pagination, pinned rows, `rowId`, `rowClass`, `loading`,
  `error` and the empty state.
- The column models (`widths`, `order`, `visibility`, `pinning`, `openColumnGroups`) stay
  unchanged through any number of layout switches.
- A layout switch, whatever its cause, keeps the active row and its table column (D9), in
  both scroll modes. The anchor row (the active row if it was in view, else the first row in
  view, D12; with `growWithRows`,
  in view is judged after the resize) keeps its distance from the reference line if its top was below the line
  (or moves up to keep its least height in view, when the grid also got lower), else
  its top lands on the line: within 1 px once the first measured batch is in, or as close as the
  scroll range allows near the end of the list. Back in table layout, focus returns to the
  table column if that column is shown (D9).

## Non-Goals

- Sorting, resizing, reordering, pinning or hiding columns from inside the card layout, which
  has no header. The models stay writable by the app, and the app shows its own controls when
  `layout()` is `'cards'` (CUJ 3). A ready-made sort control is a follow-up issue (D7).
- Cards side by side, in more than one column.
- Expanding and collapsing a card, swipe actions, and dragging cards.
- Editing inside cards beyond what a template does with its own widgets.
- A card layout at every width as a separate mode: set a large `cardBelow`, such as 1000
  (D1).

## Public API

| Name | Kind | Since |
| :--- | :--- | :--- |
| `cardBelow` | `input<number \| undefined>()` on `WjGrid` | PR 2 |
| `layout` | `Signal<WjGridLayout>` on `WjGrid`, read-only | PR 2 |
| `WjGridLayout` | `'table' \| 'cards'` | PR 2 (written in PR 1) |
| `WjGridCardContext<T>` | interface (D4) | PR 2 (written in PR 1) |
| `WjGridCard<T>` | directive, `ng-template[wjGridCard]`, with an optional `wjGridCard` input for the row's type (D4) | PR 2 (written in PR 1) |
| `WjGridTexts.rowsLoading`, `noRows`, `rowsFailed` | the state cell's names (D8), in English and Italian | PR 2 |

Nothing else changes in `WjGridApi`, the state (`getState`, `setState`) or the outputs.
An app that provides its own `WjGridTexts` adds the three texts.

## Decisions

- **D1. `cardBelow: number | undefined`, in rem of the grid's own width.** The grid is in card
  layout when `widthRem < cardBelow`, and in table layout otherwise.
  `widthRem` is the width `hideBelow` uses (#259): the host's border box width divided by the
  root font size. The border box includes the grid's own vertical scrollbar, so that scrollbar
  coming or going cannot flip the layout. At 200 % font size the same `cardBelow` switches at
  a grid twice as wide, as `hideBelow` does.
  - `undefined`, the default, means the grid is never in card layout.
  - A value that is not a finite number above 0 counts as `undefined`, with a dev warning. A
    sanitised signal, `cardBelowRem`, holds the value both the warning and `layout` read.
  - Before the first measure, `widthRem` is `Infinity`, so the first render is a table. The
    first measure runs in `afterNextRender` and also reads the host's widths: `offsetWidth`
    (the border box, as `borderBoxSize` gives it) and `clientWidth` (the content box, as
    `contentBoxSize` gives it). So the cards replace the table in the next render, before the
    first `ResizeObserver` callback. One table frame can paint before the cards. This first
    measure is a layout switch like any other (D12). A test reaches card layout through the
    same measure: the harness sets the host's width.
  - An app that wants cards at every width sets a large value, for example `1000`.
  - A hidden grid (`display: none`, a closed tab or panel) reports a width of 0, which
    `widthRem` reads as `Infinity` (`column-model.ts`). `layout` therefore reads its own width,
    `layoutWidthRem`: a `linkedSignal` over `widthRem` that keeps its previous value while
    `hostWidth` is 0 after a first non-zero measure. Hiding and showing a grid in cards causes
    no switch.
- **D2. `layout` is a public read-only signal, with no hysteresis.** It is `'cards'` when
  `layoutWidthRem < cardBelowRem`, else `'table'`.
  - A pure function, `layoutFor(widthRem, cardBelowRem): WjGridLayout`, in
    `core/logic/grid-layout.ts`, holds the rule, and `layout` is a `computed` over it.
  - No band is needed, for the reason the roadmap gives for `hideBelow` (nothing feeds back,
    `docs/analysis/10-wj-grid.md`, phase 2): the width is the border box, so the grid's own
    scrollbar never changes it (D1), and the host has `contain: inline-size`, so its content
    never sizes it. A page scrollbar settles in the same direction as the switch: cards are
    taller than rows, so a switch to cards can only add a page scrollbar (the grid gets
    narrower and stays in cards), and a switch to the table can only remove one (the grid gets
    wider and stays a table).
  - The reverse case is narrow: cards shorter than the table (one or two rows under a tall
    wrapped header) in a grid that grows with its rows, at a width within one page scrollbar
    of `cardBelow`. The state row is at least one `rowBase` tall, which narrows the empty
    case, and the README asks that UI shown on `layout()` never change the grid's width. A
    spec covers this direction too.
  - The app reads `layout`, for example to show its own sort control (D7). There is no output:
    an app that needs a callback runs an `effect` on the signal.
- **D3. A card is one row with one gridcell.** The grid keeps `role="grid"` in both layouts. In
  card layout:
  - no header rows are rendered, and the grid has `aria-colcount="1"`;
  - every card is a `role="row"` whose `aria-rowindex` is its logical row, since there is no
    header row to count;
  - the row holds one `role="gridcell"` with `aria-colindex="1"`, which holds the card.

  A list (`role="list"`) is rejected in Alternative B: it needs a second keyboard and focus
  model, and the role would change under the user's focus on a rotation.
- **D4. The card template.** The app declares it inside `<wj-grid>` as `<ng-template wjGridCard
  let-row let-text="text">…</ng-template>`, and the grid reads it with
  `contentChild(WjGridCard)`. The directive has a static `ngTemplateContextGuard`, which gives the
  template's variables the shape of the context. It cannot give them the row's type: Angular does
  not infer `T` from the grid around the template, so with a plain `wjGridCard` the row is `any`.
  The optional input `[wjGridCard]="rows()"` takes the rows, an array or a `Signal`, only for that
  type, and nothing reads it at run time: with it a misspelt field is a build error (decided in
  PR 2). The context:

  ```ts
  /** The context of a card template: one row, drawn as one card (#328). */
  export interface WjGridCardContext<T> {
    /** The row. */
    readonly $implicit: T;
    /** The row, by name. */
    readonly row: T;
    /** The card columns in display order, the title column included (D5). */
    readonly columns: readonly WjGridColumn<T>[];
    /** A column's value as its table cell shows it: `format`, else the default text. */
    readonly text: (column: WjGridColumn<T>) => string;
    /** The row's section, so a template can style pinned rows such as totals. */
    readonly section: 'top' | 'data' | 'bottom';
  }
  ```

  `text` calls the resolved column's `text(row)`, so a card and a table cell never format a
  value differently; an internal pure pipe (`features/cards/card-text.ts`) makes it once per row.
  The context is an object literal in the template: Angular memoises it while its parts are the
  same, so no extra memo is needed. `cellClass` does not apply to a card, which is no column's
  cell; `rowClass` does. The template owns its own layout
  and its own tooltips. Its interactive elements are reached in interaction mode (D10).
- **D5. The card columns and the default card.**
  - `ColumnModel.cardColumns` is a computed: the columns for which `hiddenReasons` returns no
    reason when `widthRem` is `Infinity`, in display order, each mapped through
    `resolveColumn`. So a column
    hidden through `visibility` or a collapsed group stays out, and a column hidden only by
    `hideBelow` is in, with its `text` and `cell`. This closes the gap #262 declared and gave to
    this issue: a column that `hideBelow` hides in a narrow table is shown in its card.
  - In card layout the column chooser reads its reasons the same way, so it never says "not
    enough space" for a column the cards show.
  - Without a template, a card is a description list (`<dl>`). Its title is the
    `ColumnModel.alwaysShown()` column: `rowHeader`, else the first declared column. Then there
    is one `<dt>`/`<dd>` pair per other card column, the label above its value. The label is the
    column's `header`. The value comes from the column's `cell` template if it has one (with
    the same `WjGridCellContext<T>`), else from `text`.
  - The default card's text wraps, with no ellipsis, so it needs no truncation tooltip (D11).
  - ADR-0007 asks for ready-to-use components: a grid with `cardBelow` and no template still
    works, which is why the default card is in this issue and not left to each app.
- **D6. Cards are content-sized rows.** In card layout, `RowLayout` is in content mode whether
  or not a column has `wrap`. The existing `wjMeasuredRow` directive and the single
  `ResizeObserver` measure each rendered card, and scroll anchoring (#268 D8) applies.
  - The **card minimum** is `max(3, baseRowHeight())` rem: 3 rem (48 px at the default font
    size), or the density's row height if taller (3.5 rem when spacious). A row's own minimum
    is `max(card minimum, rowMinHeight(row))`. `rowMinHeight` values written for table rows
    stay valid: they only raise the minimum.
  - One computed, `WjGrid.rowBase`, is `layout() === 'cards' ? max(3, baseRowHeight()) :
    baseRowHeight()`. It replaces `baseRowHeight` wherever a row's base height is read: the
    `GridView` and `RowLayout` inputs (including `bottomUnstuck`), the `--wj-grid-row-height`
    variable, the pinned rows' minimum heights and the page targets. `WjGrid.baseRowHeight`
    (the density's height) is unchanged.
  - **What clears the measured heights.** One map holds them. `MeasureSource` is keyed on what
    makes a height wrong: `{content, base, layout, keys}`, where `base` stays
    `baseRowHeight()`, the density's table height, which differs for every density.
    `keptHeights` keeps nothing when `content`, `base` or `layout` changed, and otherwise
    keeps the heights of the keys still shown, as today. So a layout switch and every density
    change clear the map, in both layouts: a table row's height never estimates a card, and a
    compact card's height never stands for a comfortable one. `rowBase` is used only for
    minimums and offsets, never as a cache key: it is 3 rem for both compact and comfortable
    cards, and would hide that change.
  - **The estimate.** A row not yet measured is estimated separately from its minimum. In card
    layout, `allOffsets` takes `max(minHeightOf(index), measured ?? estimate ?? cardGuess)`.
    In table layout
    there is no estimate: `allOffsets` keeps today's `max(minHeightOf(index), measured ?? 0)`,
    so table offsets do not change (#268 D7). A card with 5 to 8 facts is about 8 to 13 rem,
    3 to 4 times its minimum. Estimated at the minimum, the scroll size of 10 000 cards would
    be 3 to 4 times too small: the scrollbar thumb would mislead, and a screen reader's swipe,
    which should scroll by the rendered cards (not tested, D15), would reach a range far from where the scrollbar
    says it is.
    - The cache owns the estimate. The `measuredHeights` `linkedSignal` value becomes
      `{heights, estimate: number | null}`. `keptHeights` returns `estimate: null` only when an
      epoch starts (`content`, `base` or `layout` changed, Terms); otherwise it carries the
      estimate forward, even when it keeps no height. So a load-more, a sort, a reload through
      an empty list and a polling refresh that replaces every key (the default key is the row
      object) all keep the estimate, and the offsets of the new rows do not jump.
    - While `estimate` is `null`, a card is estimated by a guess from the card columns,
      `cardGuess`: 1 rem of padding plus 1.5 rem per card column (`RowLayoutInputs.cardGuess`,
      a computed in `WjGrid`). The guess covers only the first frame of an epoch; with an app
      template it can be far off, which is why the first measure calibrates it.
    - In card layout, the first `measured()` call of an epoch (`estimate` is `null`) with at
      least one key found in the current rows:
      1. writes the batch into the map, in place, as `measured()` already does;
      2. sets `estimate`, in place, to the mean of the batch's found heights after the minimum
         (`max(minHeightOf(index), height)`), so rows that `rowMinHeight` raised count as
         raised;
      3. sets `offsets` to a full rebuild, `allOffsets()` (O(n)), instead of the incremental
         `withHeights`;
      4. returns `true`, so `RowMeasure` keeps the anchor in place as for any measure
         (#268 D8).

      A batch with no found key leaves `estimate` `null`. Every later call of the epoch is
      today's incremental `withHeights`, which never reads the estimate, so nothing overwrites
      the rebuild.
    - The first batch samples the cards in view: after a switch, those around the anchor
      (D12). A first batch of one or two cards (a filtered list) fixes the mean for the epoch:
      a known limit of the 25 % measure. A density change inside cards also starts an epoch
      without a switch, so its offsets fall back to `cardGuess` with no switch anchor, and the
      view can move, as a content-mode table does today on a density change. There is no
      running mean: a mean updated on every measure would rebuild the
      offsets on every scroll.
    - `RowLayout.epoch` is a `linkedSignal` over `content`, `base` and `layout`, never `keys`,
      compared field by field (a mode change from `fixed` to `given` rebuilds the object
      without changing `content`). Its computation returns the previous value plus 1 when a
      field changed (a signal cannot be written inside the `measuredHeights` computation).
      `RowMeasure` reads it, and on each new epoch unobserves and observes every registered
      row, so each gives a first entry, and notes that epoch. A batch that arrives while the
      noted epoch is not the current one (heights measured on the old layout, whose callback
      ran after the host's) is dropped: the re-observed rows report again. The
      single `@for` is tracked by row key, so a row element survives a switch or a density
      change, and a card as tall as its old row would otherwise send no entry.
  - Pinned cards are measured as pinned rows are today (#270): `RowMeasure` never sees them,
    and the top and bottom blocks are measured whole (`topRowsPx`, `bottomRowsPx`).
  - Pinned cards stick as pinned rows do, through `GridView.bottomUnstuck` (#270 D11), with no
    new rule. In card layout the header block is 0 and the row base is `rowBase`, so the
    bottom block stops sticking when the top block, the bottom block and one card minimum
    together are taller than the viewport. In a grid that scrolls itself the top block always
    sticks, in both layouts. A top
    block taller than the viewport hides the rows under it; that limit is shared with table
    layout and goes to a follow-up issue (a `topUnstuck`), opened when PR 2 merges.
- **D7. Sort without a header.** The sort model and the row order do not change; only the
  header that shows and changes the sort is missing.
  - The current sort is still described to screen readers. In card layout the grid's
    `aria-describedby` points at a hidden element, `${gridId}-sort-state`, whose text is
    `GridSorting.sortSentence()` (`sortedBy` or `notSorted`, #258). A grid with no sortable column
    gets no description, as "Not sorted" would tell its user nothing.
  - A sort the app writes stays silent, as the `sort` input's TSDoc says today: only a sort
    made from the grid's own control is announced (#260). Card layout has no such control, so
    the grid announces nothing. The control that changes the sort owns the feedback: the app's
    select states its own value, and a built-in control, if one comes, will call `announce`
    as the header does. Screen readers do not read `aria-describedby` again when its text
    changes, so the description serves the user who arrives at the grid, not the one who just
    changed the sort.
  - Some readers, VoiceOver on iOS among them, may not read a grid's description. This is not
    checked, as the D15 re-check was skipped. Nothing depends on it: the app's own control
    shows the sort, and the row order is the sort.
  - The grid adds no sort control of its own. The app shows its own control, such as a select
    bound to `sort`, and can show it only while `layout()` is `'cards'`. The members list gets
    one in #295. A ready-made sort control in the grid is a follow-up issue, opened when PR 2
    merges. ADR-0007's "ready to use" rule does not make it part of this issue: the grid in card
    layout is usable without it (the sort the app sets applies and is described), and the
    control needs its own design for labels and the column list.
- **D8. No row 0 in card layout.** Logical rows keep their numbers. Row 1 is the first card:
  the first pinned top row if there is one, else the first data row. Row 0 does not exist.
  `GridDims` gets `firstRow`: 0 in table layout, 1 in card layout. Every path that reaches row
  0 today reads `firstRow`, and the paths that never reach it are checked by a spec:

  | Path | Today (table layout) | In card layout |
  | :--- | :--- | :--- |
  | `nextCell`, Up from row 1 | row 0 | stays |
  | `nextCell`, Ctrl+Home | `{0, 0}` | row 1 |
  | `nextCell`, PageUp near the top, through `sectionPageTarget` (`row-sections.ts`), which owns the case | from a body row, the first row of its section, never row 0; from the header or a top row, stays | unchanged: a spec confirms it never returns a row below `firstRow` |
  | `recoverFocus` | the rules of `grid-navigation.ts` | the card recovery order below |
  | `GridFocus.sync`, active cell not rendered | the header cell, `cellAt(0, column)` | the state cell while `state()` is not `'rows'`; otherwise the case cannot happen, since the active row is always rendered, detached if out of range (`GridView`) |
  | `nextGroupCell` (`group-navigation.ts`), group headers | runs first | not called: `GridFocus` skips it in card layout, the one owner of the skip |
  | `recoverGroupFocus` (`group-navigation.ts`) | keeps the group cell, else moves to its first fragment, else `null` | returns `null` (it gains `layout`); the existing fallback in `GridFocus.recover`, `leafHeaderUnder` then `recoverFocus`, makes it a row-0 `CellFocus` with the column under its `originColumnId`, which the order below recovers (rule 2 or 3) |

  **Card recovery order.** In card layout, `recoverFocus` applies the first rule that matches:
  1. no shown columns: `null`, as today;
  2. every section empty: **parked**, the previous `CellFocus` unchanged, row 0 included, or
     `null` if there was none. The pinned sections are always empty when the data section is
     (`row-model.ts`, #270 D2), so this is "no items"; an error with rows keeps its rows and
     follows rule 5, while the state row is shown;
  3. no active cell, or the active cell on row 0 (after a switch from the table, a parked
     header focus, or a converted group cell): row 1;
  4. a parked focus whose key is gone from its section: row 1. An index means something after
     a reorder, not after the list went empty and came back with other rows. `GridFocus` knows
     the focus was parked from the `linkedSignal`'s previous source (no rows), and passes
     `parked: true`;
  5. otherwise, today's section rules: the key in its own section, else the index clamped to
     the section; an emptied pinned section gives the data row next to it (the first for an
     emptied top, the last for an emptied bottom).

  The column, for rules 3 to 5: while the user has not moved (`moved` is false), card recovery takes
  `home` (D9); after that it keeps the active cell's table column. So a grid that opens in cards,
  even after its first render as a table (D1), starts on the home column.

  **The state row.** Today the state messages (`wjGridError`, `wjGridLoading`, `wjGridEmpty`)
  are projected once, inside `.live`, outside the grid. That stays as it is in both layouts:
  `.live` is the only element that announces a state, and an `ng-content` cannot be projected
  twice. In card layout, while `state()` is not `'rows'`, the grid renders the state row inside
  `role="grid"` instead of the cards, so the grid is never empty and focus has a place to stay:
  - one element across loading, empty and error, so a change between them keeps focus: a
    `role="row"` with `aria-rowindex="1"`, at least one `rowBase` tall, holding the state
    cell: one `role="gridcell"` with `aria-colindex="1"` and `data-wj-grid-state`. It has no
    `data-wj-grid-cell`, and `ownFocusTarget` stays as it is, so `cellAt`, the tooltip, the
    key router and the pointer handlers never see it: every key on it keeps the browser's
    behaviour, and no handler that reads `active` runs;
  - the state cell's accessible name is an `aria-label` taken from three new intl texts:
    `rowsLoading` ("Loading"), `noRows` ("No rows") and `rowsFailed` ("Could not load the
    rows"), in English and Italian. It does not point at the projected slot: a slot is
    optional and may be empty, and its subtree may hold a "Retry" button, which would join the
    name. The app's own message is still announced by `.live`;
  - its `tabindex` is its own binding, `state() === 'empty' ? 0 : -1`: in the empty state it
    is the Tab stop (as the header is in an empty table), and while loading or in error there
    is no Tab stop, as today;
  - an app's "Retry" button stays in `.live`, after the grid in Tab order;
  - `ariaRowCount` gets a card branch: `layout() === 'cards' && state() !== 'rows' ? 1 :
    headerRowCount() + (state() === 'rows' ? lastRow(counts) : 0)`.

  Focus in card layout:
  - With rows, the active card is the Tab stop.
  - `FocusPort` gains `stateCell(): HTMLElement | null`. `GridFocus.onFocusIn` checks it first,
    before its `!current()` guard: focus on the state cell sets `hasFocus` and `stateHadFocus`
    and returns. It does not call `noteCellFocus`, so `moved` and `lastFocused` stay as they are.
  - `GridFocus` gets one target resolver, `focusTarget(): HTMLElement | null`, also on
    `FocusCommands`: in card layout while `state()` is not `'rows'`, the state cell; otherwise
    the active cell or group cell element, with no fallback. `sync`, `focusActiveCell` (focus
    on the host) and the chooser's close (D12) all use it. In table layout `sync` keeps its own
    header fallback, `cellAt(0, column)`, after the resolver, so table behaviour does not
    change.
  - `sync` runs its state branch first, before its `!active` return, so a null active cell
    never skips it. The branch:
    1. closes an open cell and drops a pending reveal;
    2. if the active `CellFocus` is in interaction mode, sets it back to `'navigation'` (a
       write to `current` inside the effect that reads it, which re-runs `sync` once, as
       `closeCell` already does; the second run finds navigation mode and writes nothing);
    3. when the grid holds focus (`hasFocus`; the focused card may already be removed, with
       DOM focus on `<body>`), sets the private flag `stateHadFocus` and moves DOM focus to the
       state cell;
    4. returns: the rest of `sync` does not run while the state row is shown.

    Its guard is `port.layout() === 'cards' && port.state() !== 'rows'`.

    So focus in the grid never falls to the page's body. This also covers an error while rows
    exist: the cards go, and focus goes to the state cell.
  - The focus `afterRenderEffect` that calls `sync` also tracks `layout()`, through
    `focusTarget()`, so a switch with an unchanged active object (a parked focus in an empty
    content-mode table) still runs it.
  - When rows come back and `stateHadFocus` is set, `hasFocus` is still set too (`onFocusLeft`
    ignores the removed element), so `sync` moves focus to the recovered card with a
    `'nearest'` reveal, and clears the flag: while the state row was shown the `.sizer` was
    gone and the scroll went to 0, so the card may be out of view. The flag is also cleared
    when focus leaves the grid.

  Table layout keeps today's state message and focus rules.
- **D9. The table column survives the round trip.** In card layout a `CellFocus` keeps the
  `column` index and the `columnId` of the table column it came from; a card's focus matches
  on the row only.
  - `cardFocusAt(row, rowKeys, previous, home)` builds a card's focus: the row from `row`, its
    key from `rowKeys`, and the column index and id from `previous`, or from `home` when
    `previous` is `null`. `home` is `{column: number, columnId: string}`: the id of the
    `ColumnModel.alwaysShown()` column and its position in `resolved()`. With no columns there
    is no home: `recoverFocus` returns `null` before it reads one, as it does today.
    `WjGrid.activeAt` calls it in card layout while there are rows (without them it keeps the
    position as given, for the table that may come back), for keys, clicks and `openCellAt`, with
    `previous` read as `untracked(focus.active())`; a `GroupFocus` counts as `null`. So moving
    between cards never rewrites the table column. A focus that starts in card layout takes
    the home column through recovery (D8, "the column"), since `previous` is already set by the
    table's first render.
  - `FocusPort` gains `layout` and `homeColumn` (a `Signal` of `home`, or `null` with no
    columns), so `GridFocus` passes them to `recoverFocus` as `{layout, home, parked}`.
  - In card layout, `WjGrid.tabIndexOf`, `WjGrid.cellAt` and `GridFocus.activateFocusedCell`
    (through `port.layout`) compare the row only, and every card's gridcell carries
    `data-col="0"`.
  - `cardFocusAt` clamps a row below `firstRow` to `firstRow`: header paths still call
    `activate({row: 0})`.
  - `recoverFocus` in card layout neither looks the column up nor clamps it. Back in table
    layout, the existing recovery finds the column by its id. If that column is shown, the user
    is back in the same column; if not (hidden by width at the new size), recovery keeps the
    column index clamped to the shown columns, as today.
- **D10. Keyboard in card layout.** `nextCell` runs with `columnCount: 1` and `firstRow: 1`,
  and the group steps (`nextGroupCell`, group sync) are skipped:
  - Up and Down move to the previous and next card. At the first or last card they do nothing.
  - Ctrl+Home and Ctrl+End move to the first and last card.
  - PageUp and PageDown use `pageTarget` with the measured offsets, as in #268.
  - Left, Right, Home and End do nothing, since there is one column: they keep the focus, its
    `columnId` included, and still call `preventDefault`, so the page does not scroll. RTL
    changes nothing.
  - Enter and F2 open interaction mode on the card, as on a template cell (#258): focus goes to
    the card's first widget. Tab and Shift+Tab cycle through the card's widgets, wrapping at
    either end; Escape or F2 go back to the card. On a card with no widget, Enter and F2 do
    nothing. A card whose main action is one link needs two Enters, as a template cell does
    today; the template can make the whole card that link instead.
  - Space and Shift+arrows stay reserved.
- **D11. No truncation tooltip on cards.** The default card wraps its text, so nothing is cut.
  A template that cuts its own text provides its own tooltip or `title`. A card's gridcell
  carries `data-wj-grid-card`, and `CellTooltip.tooltipTarget` returns `null` for it: without
  that guard it would treat the card as a text cell. Tooltips per line are rejected in
  Alternative D.
- **D12. The layout switch.** Every cause of a switch (a resize, a rotation, a font-size
  change, the first measure, a `cardBelow` change from the app) goes through the same three
  phases, in this order.
  1. **Teardown and record, in `LayoutSwitch.rowsChange`** (`grid/layout-switch.ts`). An effect,
     registered in the constructor after the gesture and menu effects, reads `layout`, the row
     offsets, the data keys, the root font size and the height of the grid, and passes them on, with everything else `untracked`. The class
     keeps the last ones it got, which are what the DOM shows, and does nothing on its first run.
     The effect runs before the view is refreshed, so the old layout is still in the DOM. On a
     change of `layout` it runs these steps in the order listed:
     - ends a resize, move or drag in progress with `gestures.endGesture('cancel')`, and closes an
       open header menu: they all belong to the header. This comes first: closing a menu puts focus
       back on its header cell, which the activation step below then sees;
     - finds the **reference line**, the top of the area the user reads rows in. In a grid
       that scrolls itself, it is the bottom of the stuck top block (the header and the pinned
       top rows); with `growWithRows` nothing sticks, so it is the client top of
       `scrollingAncestor(host)` (`grid/shown-height.ts`, exported), or the top of the visual
       viewport when the page scrolls;
     - finds the **visible area**: from the reference line down to the host's client bottom
       above the stuck bottom block, in a grid that scrolls itself; to the ancestor's client
       bottom, else the visual viewport's, as `shownHeight` uses, with `growWithRows`;
     - records the **anchor row**, a data row, with `anchorOf` (#268, D8): the active row if a
       part of it is in the visible area, else the row at the reference line. Where the rows are
       comes from the **offsets of the last render**, below the top of `.sizer`, and not from
       their boxes: when the grid changes width the browser has already laid the old cards out
       again at the new width, so their boxes are no longer where the user saw them (found in
       PR 2). The anchor's key, from the old keys, finds its index in the new rows, so a sort in
       the same turn, or between the switch and the first batch, still finds the same row;
     - reads those offsets, which are in rem, with the root font size of the same render, kept
       with them; the target below uses the new one. So a switch caused by larger text keeps
       the row too;
     - records the anchor's **distance**: `max(0, its top minus the reference line)`, in px.
       A card partly scrolled past the line counts as at the line, so its shorter table row is
       not left under the header. In a grid that scrolls itself, whether the active row was
       in view is judged with the height the grid had before the resize: a rotation makes it
       lower too. With `growWithRows` the area is the one after the
       resize, so an active row that the lower screen leaves out is not the anchor;
     - when the old Tab stop, this grid's element with `tabindex="0"`, is inside its
       `.header-rows` (a header or group cell, which cards do not have; this also covers focus
       that went to the header menu or the chooser from there), makes the anchor row the active
       row: `focus.activate({row: the anchor's logical row, column: 0}, {reveal: null})`, which
       clears a pending reveal and leaves `moved` alone. The column has no effect: this step runs
       only on a switch to cards, where `cardFocusAt` keeps the table column of the focus. It
       reads the old DOM, not `focus.active()`: `layout` is in the source of `current`, so the
       active cell already reads as recovered there, even `untracked`. So the focused card is
       the one in view;
     - with no anchor (a hidden grid, no data row in view, or a row that is no longer in the new
       data), stops here: no activation, no target, no switch anchor and no phase 3, and
       `scrollTop` (the signal and the element's) stays as it is;
     - in a grid that scrolls itself, writes the target to the `scrollTop` signal, in px:
       `targetPx = rowLayout.offsetOf(index) * rem - distance`, read `untracked`, where `rem`
       is the new `rootFontSize()`, already written by `measure()`. The offsets already reflect
       the new `layout`, with the estimate or the guess of D6. So the first render of the new
       layout renders the range around the anchor, and the first measured batch (D6) samples
       it;
     - in a grid that scrolls itself, when the new layout is in content mode, prepares the
       one-shot **switch anchor** that phase 3 hands to `RowMeasure`, through `RowMeasure.holdAnchor({key,
       distanceRem, epoch})`: the distance in rem of the new `rootFontSize()`, stamped with the
       epoch that the switch starts (D6);
     - moves no DOM focus (only `sync` does): `GridFocus` already keeps "holds focus" when the
       focused element is removed (`onFocusLeft` ignores a disconnected target), and `sync` recovers
       it in phase 2. Interaction mode closes there too: the card's gridcell is a new element, so
       `closeStaleOpenCell` closes the open cell;
     - leaves the column chooser open, whether the header menu or the API opened it; its dialog
       does not depend on the header. `ColumnChooserPort` gains `layout`: in card layout,
       `onChooserClosed` skips its "back to the header" branch (row 0 and the header cell do
       not exist) and focuses `GridFocus.focusTarget()`: the active card, or the state cell
       while it is shown (D8);
     - registers phase 3 with `afterNextRender(…, {injector})`.

     The pinned blocks need no reset: `wjBlockHeight` reports each block's new height when it
     changes, and a block as tall as before keeps a value that is still right. The rows are
     observed again by `RowMeasure` when the epoch starts (D6).
  2. **Render.** Angular renders the new layout. Focus recovery stays in the `GridFocus.current`
     `linkedSignal`: `layout` joins its source, so the active cell follows D8 and D9. The existing
     `afterRenderEffect` then calls `GridFocus.sync`, which moves DOM focus to the active cell's new
     element when focus was inside. `sync` is the only code that moves DOM focus on a switch; phase
     1 may only set the active cell. The active row is always rendered, detached if it is out of
     range (`GridView`), so `sync` always finds it.
  3. **Restore the scroll, in the `afterNextRender` callback.**
     - **On a switch to the table with focus inside**, it first shows the active cell sideways, as
       the cards had no sideways scroll. The page around a grid that scrolls itself may move too,
       to show the cell.
     - **In a grid that scrolls itself**, it writes the target of phase 1 to the element's
       `scrollTop` and calls `onScroll()`. First it lowers the distance to at most what leaves
       the row's least height in view between the new stuck blocks, whose heights are known only
       now, and hands the switch anchor to `RowMeasure` with that distance.
       Pinned cards too tall to stay stuck still count as stuck here, so the row can move up
       more than it needs to; it stays in view. Near the end of the list the browser can clamp it,
       while the estimate is short.
     - **With `growWithRows`**, it finds the scroller now, after the render, since cards can
       make an ancestor start to overflow: `scrollingAncestor(host)`, else
       `document.scrollingElement`. The anchor's element is the child of `.sizer` at its new
       index, as every row is rendered in order, and the reference line is the one of phase 1. It reads the anchor's new viewport top, in a second forced
       layout (the one other forced layout of a switch), and scrolls that scroller once, with
       `behavior: 'instant'` as `revealCell` does, by
       `newTop - (referenceLine + distance)`, with the reference line and the distance of phase 1. The rows are in normal flow and all rendered, with
       their real heights, so this one correction is exact. For the same reason `.sizer` takes the
       height of its rows there (`bodyHeight` is null in content mode): the estimated height would
       limit how far the page scrolls.
     - **The switch anchor.** `RowMeasureInputs.layout`'s `Pick` adds `epoch` and
       `indexOfKey`. In `RowMeasure.onResize`, the epoch drop (D6) runs first, before the
       `growWithRows` branch; a dropped batch leaves the switch anchor in place. The noted
       epoch starts at the current `epoch()` value, even while the observer is not created.
       On the first batch of its epoch with a key
       found in the rows (as D6's calibration counts it), whatever `measured()` returns (it returns
       `false` when no height changed): the branch calls `layout.measured(heights)` first, so
       `offsetOf` includes D6's rebuild, then scrolls to `max(0, offsetOf(indexOfKey(key)) -
       distanceRem)`, in rem, through `scrollAfterRender`, in place of the `anchorOf` path and its
       early return. `anchorOf` would keep whatever row a clamped restore left at the top.
       `RowLayout.indexOfKey`, a new public reader over its private `indexByKey`, finds the row; a
       key no longer shown drops the anchor. Then it clears the switch anchor. An anchor whose epoch
       is not the current one is dropped unused. Later batches keep the row in view as today
       (`anchorOf`, `scrollAfter`, #268 D8). From cards to a table near the end of the list, the
       table's scroll range can clamp the target for good: the row is then as close as the range
       allows.

     Nothing is announced beyond what the screen reader reads for the new focus.

  Consequences:
  - A switch never jumps the user to the top, whatever its cause.
  - `hostWidth` and `contentWidth` are written by one method, `applyWidth(width, contentWidth)`,
    which `onResize` and the first measure call; `measure()` writes `rootFontSize`. Neither holds
    switch logic.
  - A half-typed value in a card's widget is lost on a switch, as its element is destroyed.
    Editing in cards is a non-goal; form fields in a card template should save each value on
    the `input` event.
  - The column models are not touched.
- **D13. A rem probe watches the font size.** Today the `ResizeObserver` watches the host and
  `.header-rows`, found once after the first render with `querySelector`. The header is sized
  in rem, so a font-size change resizes it, and `onResize` sets `headerBlockPx` and runs
  `measure()`, which reads the new root font size. Card layout has no header, and a header
  created again after a switch would not be observed.
  - The existing `BlockHeight` directive (`grid/block-height.ts`) already observes an element
    that comes and goes, for the pinned row groups. `.header-rows` gets `(wjBlockHeight)`:
    its handler, `onHeaderHeight(px)`, sets `headerBlockPx` and runs what `onResize` runs today
    for the header: `gestures.current()?.onHostResize()` (a column drag is cancelled, a width
    drag is not) and then `measure()`.
  - A hidden, empty element is rendered in both layouts, with `(wjBlockHeight)` too:
    `.rem-probe`, with `block-size: 1rem`, `inline-size: 0`, `position: absolute`,
    `inset-block-start: 0`, `visibility: hidden`, `pointer-events: none` and
    `aria-hidden="true"`, outside the `role="grid"` element; the host is `position: relative`,
    so it is the probe's containing block. Its height changes exactly when the root font size
    changes, and its handler runs the same gesture check and `measure()`, so a font-size change
    during a column drag still cancels it, as today. It is the font-size trigger in both
    layouts. A new root font size also makes `RowMeasure` observe every row again, as heights in
    rem no longer hold. It starts no epoch: the estimate stays.
  - The main `ResizeObserver` then watches only the host, and the `querySelector` goes.
  - In card layout `GridView` reads no header height (Technical Plan, section 3), so the last
    table value of `headerBlockPx` is unused until the header is back and reports its height.
- **D14. No column windowing in card layout.** Card layout has no columns to window (#267). It
  needs no code: only the `#cells` template reads `columnWindow.columns()`, the card template
  does not, and an unread computed is never evaluated.
- **D15. Cards stay virtual; the real-device check was skipped.** The project's owner decided on
  2026-12-23 to start PR 2 without the check below, and to skip its re-check on PR 2. **The
  hypothesis is therefore neither confirmed nor refuted.** PR 2 follows the cautious branch: the
  README says that swiping past the last rendered card is not tested, and gives the app's way
  around it. Whoever runs the check later records it here and corrects the README. Like table
  rows, the rendered cards are the visible ones plus `OVERSCAN` (6 rows) on each side. This applies to a
  grid that scrolls itself; with `growWithRows` every card is rendered, and only the
  re-check's soft-keyboard item applies.

  **The planned check (not run):**
  - The hypothesis: VoiceOver on iOS and TalkBack move by swipe through the accessibility
    tree, which holds only the rendered cards. When the swipe reaches the last rendered card,
    both readers scroll the scrolling ancestor to keep the focused element in view. That
    scroll renders the next cards, and the next swipe goes on.
  - The page: the main grid demo of the `/dev/patterns` page
    (`client/projects/rota/src/app/dev/patterns`), changed locally for the check to 500 rows,
    one wrapping column and a phone width. The change is not committed.
  - The devices: a real iPhone (VoiceOver on iOS, Safari) and a real Android phone (TalkBack,
    Chrome).
  - The criteria: a swipe reaches row 500 and back to row 1, the row position is read, and a
    double tap reaches a widget in a row.
  - The record: the result goes in this design, under D15, with the device, the OS, the
    browser and the reader versions, before PR 2 starts.
  - The re-check, on PR 2, in both modes: the card description (the sort sentence, D7), and
    the soft keyboard (a widget focused in a card stays in view when the keyboard opens).
  - The check gates the start of PR 2, not its merge: whatever its result, PR 2 follows the
    matching branch below.
  - If both readers pass, cards stay virtual, and the README states no limit.
  - If either reader stops at the last rendered row, PR 2 still merges, and the README states
    the limit and the app's way around it: `growWithRows` with pagination (#268 PR 4, #269),
    which renders every card of the page while the page size bounds the cost. The grid never
    switches to it by itself: it is the app's choice, per screen. Other options, such as
    `content-visibility: auto` up to a row count, go to a follow-up issue.

### Dev warnings

- `cardBelow` is not a finite number above 0: "cardBelow must be a positive number of rem; the
  card layout is off." `cardBelow` joins `DevWarningInputs` in `grid/dev-warnings.ts`.

## Critical User Journeys (CUJs)

### CUJ 1: The members list on a phone

A manager opens the members list on a phone. The grid grows with its rows (`growWithRows`),
so the page scrolls. The app sets `cardBelow` to 40 rem; at 360 px (22.5 rem) the grid is
narrower, so it shows cards. Each member is a card: the name as its
title, then role, unit and status, then the actions button. Nothing scrolls sideways. At 200 %
font size the cards are taller and the text wraps; nothing is cut.

### CUJ 2: Keyboard and screen reader in cards

A keyboard user tabs into the list. Focus is on the first card, read, for example, as "Mario
Rossi, role nurse, unit B, active, row 1 of 42" (the exact words depend on the reader). Down
moves to the next card. Enter moves focus to the card's actions button, Escape goes back to
the card, and Tab leaves the grid.

### CUJ 3: Sort without a header (app side in [#295](https://github.com/wojciechjablonski96/rota/issues/295))

On the phone, the app shows a "Sort by" select above the grid while `layout()` is `'cards'`.
The user chooses "Unit", which writes `sort`. The cards change order; the select reads its new
value, and the grid announces nothing. A user who arrives at the grid later hears its
description: "Sorted by Unit, ascending".

### CUJ 4: Rotation or resize

The user is on the 8th data row of the table, in the "Unit" column, and narrows the window: the grid
becomes cards, with the 8th card focused at the same place on screen. Down twice moves to the 10th
card. The user widens the window again: the grid is a table, the 10th row is in view at the same
place, and focus is on its "Unit" cell. Had the grid opened in cards and the user focused a card
there, focus would now be on the row header cell (or the first declared column if there is no
`rowHeader`). The same holds when the grid grows with its rows and the page scrolls instead (D12).

### CUJ 5: Pinned rows and pagination

A grid has a pinned "Totals" bottom row and `load-more` pagination. In card layout the totals
are a card stuck at the bottom, and the paginator stays below the grid, as today. At 200 %
font size on a phone in landscape, if the pinned cards and one card minimum no longer fit in
the viewport, the totals card stops sticking and scrolls after the last card, as a pinned row
does in a table (D6).

## Technical Plan (Architecture)

### 1. Model and logic (PR 1)

- `core/model/wj-grid-card.ts` holds `WjGridCardContext<T>` (D4) and `WjGridLayout`.
- `features/cards/wj-grid-card.ts` holds the `WjGridCard<T>` directive: selector
  `ng-template[wjGridCard]`, it injects `TemplateRef<WjGridCardContext<T>>`, and it has
  `static ngTemplateContextGuard<T>(dir: WjGridCard<T>, ctx: unknown): ctx is
  WjGridCardContext<T>`.
- `core/logic/grid-layout.ts` holds `layoutFor` (D2).
- `core/logic/grid-navigation.ts`: `GridDims.firstRow`; `nextCell` and `recoverFocus` read
  it (D8); `recoverFocus` gets an options object `{layout, home, parked}` and the card
  recovery order (D8); `cardFocusAt` (D9).
- The new fields and parameters are optional, with the table's values as defaults
  (`firstRow ?? 0`, `layout ?? 'table'`), so `grid-focus.ts` compiles unchanged in PR 1 and
  passes the card values in PR 2.
- `core/logic/row-sections.ts`: no change; a spec confirms that `sectionPageTarget` never
  returns a row below `firstRow` (D8).
- `core/logic/group-navigation.ts`: `recoverGroupFocus` returns `null` in card layout, so
  `GridFocus`'s existing fallback converts the group (D8); `nextGroupCell` does not change.
- `grid/column-model.ts`: `cardColumns` (D5).

### 2. Rendering (PR 2)

The body keeps one structure. Next to the `#cells` template, a `#card` template draws one card,
and the three row loops (pinned top, data, pinned bottom) pick one of the two. Only the header
rows are behind an `@if`. The data loop becomes:

```html
@for (entry of rendered(); track rowKey(entry.row)) {
  <div
    class="row"
    role="row"
    [class]="classOfRow(entry.row, entry.index)"
    [class.odd]="entry.index % 2 === 1"
    [attr.aria-rowindex]="entry.logicalRow + headerRowCount()"
    [class.detached]="entry.detached"
    [style.transform]="entry.transform"
    [style.height.rem]="entry.height"
    [style.min-height.rem]="entry.minHeight"
    [wjMeasuredRow]="rowMeasure"
    [wjMeasuredRowKey]="rowKey(entry.row)"
  >
    <ng-container
      *ngTemplateOutlet="
        layout() === 'cards' ? card : cells;
        context: { $implicit: entry.row, logicalRow: entry.logicalRow, section: 'data' }
      "
    />
  </div>
}
```

The `#card` template renders the gridcell (`role="gridcell"`, `aria-colindex="1"`,
`data-wj-grid-cell`, `data-wj-grid-card`, `data-row`, `data-col="0"`, `[tabindex]` from
`tabIndexOf`) and, inside it, the app's template or the default card, with the D4 context as
an object literal. The pinned loops keep `wjBlockHeight` and pass `section: 'top'` or
`'bottom'`. The `.sizer` keeps its padding. Its height is `bodyHeight()`: the
total of the offsets, or none in a grid that grows with its rows in content mode (D12). This
includes a table with a `wrap` column, whose rows give the same height themselves. The `@switch (state())`
in `.live` stays as it is. In card layout, while `state()` is not `'rows'`, the body renders
the state row of D8 instead of the cards.

The grid element's table-only bindings change in card layout:

| Binding | Table layout | Card layout |
| :--- | :--- | :--- |
| `aria-colcount` | `resolved().length` | `1` |
| `aria-rowcount` (`ariaRowCount`) | as today | 1 while the state row is shown, else the last logical row (D8) |
| `min-width` (`tableMinWidth`) | as today | none |
| `--wj-grid-pin-start-internal` and the pinned columns' `scroll-padding-inline` | as today | none |
| `--wj-grid-row-height` | `baseRowHeight()` | `rowBase()` (D6) |
| `aria-describedby` | none | `${gridId}-sort-state` with a sortable column, else none (D7) |

- The default card is an `<ng-template #defaultCard>` in `wj-grid.html` (D5). Its styles and
  `.card`'s go in a new `wj-grid-cards.scss`, as `wj-grid-groups.scss` holds the groups',
  so `wj-grid.scss` stays under the component style budget (`client/angular.json`: a warning
  at 4 kB, an error at 8 kB).
- `.card` takes the full content width of its row. Its padding and gap use the density tokens, a 1 px
  border separates cards as it separates rows, and the gridcell keeps today's focus ring. No
  height is fixed.
- The rem probe (D13) and the sort description (D7) are rendered outside the `role="grid"`
  element.
- A spec at 360 px checks `scrollWidth <= clientWidth` on the host.

### 3. `GridView` and `RowLayout` (PR 2)

- `GridViewInputs` gets `layout`. These computeds branch on it:

  | Computed | In card layout |
  | :--- | :--- |
  | `headerRowCount` | 0 |
  | `headerBlockHeight`, `measuredHeaderBlock` | 0 |
  | `inStuckRow` (a method) | no header rows to test |
  | `bottomUnstuck` | unchanged; reads a header block of 0 and `rowBase` (D6) |
  | `pageTarget` (a method) | its base is `rowBase` (D6); `sectionPageTarget` is unchanged |
  | pinned rows' minimum heights | `rowBase` (D6) |

  `WjGrid.ariaRowCount` gets the card branch of D8.
- `RowLayout`: `RowLayoutInputs` gets `layout`, `rowBase` and `cardGuess`, and keeps
  `baseRowHeight` as the cache key; `contentSized` becomes `layout() === 'cards' || some shown
  column wraps`; minimums, offsets and page targets read `rowBase` (D6); `MeasureSource` gets
  `layout`; the `measuredHeights` value becomes `{heights, estimate}`; the first `measured()`
  of an epoch in card layout sets the estimate and rebuilds the offsets (D6).
- In `WjGrid`, `layout`, `cardBelowRem` and `rowBase` are declared after `columnModel` and
  before `rowLayout`, which reads them.
- The base-height dev warning (`grid/dev-warnings.ts`) keeps reading `baseRowHeight`: it is
  about `rowMinHeight` values written for table rows.

### 4. Focus and the switch (PR 2)

In card layout only; table layout keeps today's rules:

- `GridFocus`: `layout` joins the source of `current`, and `recover` passes
  `{layout, home, parked}` (D8, D9); `focusTarget()` serves `sync`, `focusActiveCell` and the
  chooser; `sync`'s state branch and the `'nearest'` reveal when rows come back;
  `onFocusIn` checks the state cell before its `!current()` guard (D8); `columnCount` is 1 and
  the group steps are skipped (D10); group focus converts by the card recovery order (D8).
- `FocusPort` gains `layout`, `homeColumn` (D9) and `stateCell` (D8). `ownFocusTarget` does
  not change.
- `WjGrid.activeAt` calls `cardFocusAt` while there are cards (D9); `WjGrid.tabIndexOf`, `WjGrid.cellAt` and
  `GridFocus.activateFocusedCell` compare the row only (D9).
- `WjGrid.sortSentence`, a protected computed over the private `sorting`, feeds the sort
  description, and `describesSort` says whether there is one (D7).
- `WjGrid.applyWidth`, `layoutWidthRem` (D1), and `LayoutSwitch` with the effect that calls it
  (D12).
- `RowLayout.epoch`, `indexOfKey` and `rowOffsets` (new); `RowMeasure.keyOf`; `RowMeasure` re-observes the rows on each epoch (D6)
  and applies the one-shot switch anchor (D12).
- `onHeaderHeight` and the probe's handler, through `wjBlockHeight`; `onResize` handles the
  host only (D13).
- `CellTooltip.tooltipTarget` skips `data-wj-grid-card` (D11).
- `ColumnChooserPort` gains `layout`: the chooser reads its reasons from the card columns
  (D5), and `onChooserClosed` focuses `GridFocus.focusTarget()` (D12, phase 1); its `focus`
  `Pick` adds `'focusTarget'`.

### 5. Interaction with other features

| Feature | In card layout |
| :--- | :--- |
| Sorting (#260) | Model and order kept; no control in the grid; described, not announced (D7) |
| Hiding by width (#259) | Ignored by the card columns; the model is unchanged |
| Reorder, visibility, chooser (#262) | No header entry point; `openColumnChooser()` works and reads the card columns' reasons (D5); models kept |
| Header menu (#265, #449) | Not shown; an open one closes on a switch (D12) |
| Resizing (#261), pinning columns (#263) | No header; models kept; gestures cancelled on a switch |
| Column groups (#264) | Not drawn; collapsed groups still hide their columns from the cards; group focus converts (D8) |
| State ([#266](https://github.com/wojciechjablonski96/rota/issues/266)) | `getState` and `setState` unchanged; the layout is not state, it follows the width |
| Column windowing (#267) | Not evaluated (D14) |
| Row height (#268) | Always content mode, `rowBase`, the per-epoch estimate (D6); with `growWithRows`, the switch corrects the page scroll once (D12) |
| Pagination (#269) | Unchanged; the paginator stays below the grid |
| Pinned rows (#270) | Cards in the stuck areas; the bottom block unsticks by `bottomUnstuck` (D6); `section` in the context |
| Truncation tooltip | Not on cards (D11) |

## Risks

| Risk | Likelihood | Mitigation | Measure |
| :--- | :--- | :--- | :--- |
| VoiceOver on iOS or TalkBack stop at the last rendered card | High | Accepted untested (the device check was skipped); the README says so, with the app's way around it, `growWithRows` with pagination (D15) | none now: not measured. If the check is run: the reader reaches row 500 and back to row 1 |
| Focus lost or doubled on a switch or a state change | Medium | `sync` is the only focus owner (D12); the state cell and parked focus (D8); specs with focus inside and outside the grid | `document.activeElement` is never `body` after a switch or a state change with focus inside, and unchanged with focus outside |
| A switch changes the column state | Medium | Specs: every model deep-equal after table → cards → table | the models deep-equal |
| The scroll jumps on a switch | Medium | Anchor recorded from the offsets of the old rows, target set before the render, held by the one-shot switch anchor, or corrected once with `growWithRows` (D12) | the anchor row (the active row if it was in view, else the first row in view) is the same before and after, and keeps its distance (or lands on the reference line, or moves up to stay in view in a lower grid) within 1 px after the first measured batch, in both scroll modes, or as close as the scroll range allows near the end |
| The viewport moves on a refresh that replaces every key | Medium | New keys never start an epoch, so the estimate stays (D6) | a spec: every key replaced while at card 500, the first card in view moves by less than one card |
| A hidden grid switches the layout | Medium | `layoutWidthRem` holds its value while the width is 0 (D1) | a spec: hiding and showing a grid in cards causes no switch |
| The scroll size is wrong with unmeasured cards | Medium | The per-epoch estimate (D6) | after the first batch, the estimated total height is within 25 % of the fully measured total, in a spec with cards of mixed heights |
| The layout flips near `cardBelow` | Low; Medium with `growWithRows` | No feedback path (D2); the state row at least one `rowBase` tall; the README rule on UI shown by `layout()` | specs in both directions with a page scrollbar: one switch |
| Stuck pinned cards fill the viewport | Medium | `bottomUnstuck` (D6); a tall top block is a shared follow-up | a spec at 200 % font size: one card minimum stays in view |
| A half-typed value in a card is lost on a switch | Low | Documented in the README (D12); templates save on `input` | a spec: a value saved on `input` survives a switch |
| PR 2 is too large to review | Medium | PR 1 takes the logic; PR 2's file table is complete | PR 2's diff, specs excluded, under 1500 lines; above that, D7's description and the chooser reasons move to a PR 2b |
| A column hidden by `hideBelow` now shows in the card | Low | Intended (D5); noted in the README | a spec: the card shows it |
| One table frame before the cards | Low | The first measure reads the width (D1) | a spec: cards after the first `afterNextRender` |
| Measured cards or a switch are slow | Low | The same observer as #268; benchmark in PR 3 | with 50 000 rows, the `cards.*` and `switch.*` measurements of PR 3 under their bars |

Security: the card and the default card render through Angular templates and interpolation
only, with no `innerHTML`; nothing in this design reads or writes app data beyond the rows.

## Alternatives Considered

- **A. A separate list component that the app swaps in below a width.** Rejected: the two
  widgets must be kept in sync (sort, pagination, focus, row keys), state is lost on each
  rotation, and the app would build its own virtual scrolling.
- **B. `role="list"` with `listitem` cards in card layout.** Rejected: it needs a second
  keyboard model (no grid navigation, or a custom one), and the widget's role would change
  under the user's focus on a rotation. `aria-setsize` and `aria-posinset` would give the
  position, so that is not the reason.
- **C. Keep a header row with one cell in card layout, as the Tab fallback and the home of the
  sort.** Rejected: a single header cell sorts by one column, so it needs a column picker
  inside the grid, and the empty state already gets a Tab stop from the state cell (D8).
- **D. A truncation tooltip per card line.** Rejected: the grid does not know the lines of the
  app's template, and the default card wraps instead.
- **E. A `cards` boolean input that the app sets from its own breakpoint.** Rejected: the
  grid's width decides, not the viewport's (for example, a grid in a side panel), and #259
  already measures that width.
- **F. A hysteresis band above `cardBelow`.** Rejected: nothing feeds back (D2), as the
  roadmap found for `hideBelow`, and a band makes the layout depend on its history.

## Open Questions

None. The row's type in a card template was settled in PR 2 by the optional type input (D4).

The follow-ups are separate issues:

- `topUnstuck` (#605): a top block taller than the viewport, in both layouts (D6);
- a ready-made sort control (#606, D7);
- the device check itself, if the project's owner decides to run it, and other virtual list
  options if it fails (D15).

## Detailed Implementation Plan

Code is written test first (`tdd-workflow`), with the `angular-developer` and
`client-conventions` skills. Specs reuse the helpers in `grid/testing`.

### PR 1: model and logic

| File | Action | Steps |
| :--- | :--- | :--- |
| `core/model/wj-grid-card.ts` | Create | `WjGridLayout`, `WjGridCardContext<T>` |
| `features/cards/wj-grid-card.ts` | Create | the directive and its context guard |
| `core/logic/grid-layout.ts` | Create | `layoutFor` (D2) |
| `core/logic/grid-navigation.ts` | Modify | optional `GridDims.firstRow`; `nextCell`; `recoverFocus(…, {layout, home, parked})` with the card recovery order; `cardFocusAt` (D8, D9). Optional with table defaults, so `grid-focus.ts` is untouched |
| `core/logic/group-navigation.ts` | Modify | `recoverGroupFocus` gains an optional `layout` and returns `null` in card layout (D8); `nextGroupCell` is unchanged, since `GridFocus` skips it (D10) |
| `grid/column-model.ts` | Modify | `cardColumns` (D5) |
| `core/logic/grid-layout.spec.ts` | Create | case table below |
| `core/logic/grid-navigation.spec.ts` | Modify | the `nextCell` rows of D8's table; each step of the card recovery order, a parked row-0 focus then row 1, parked focus with the same keys and with new keys (row 1), `home` while `moved` is false with the row header not first; `cardFocusAt`, its row-0 clamp and D9's round trip; D10's keys; the table defaults unchanged |
| `core/logic/row-sections.spec.ts` | Modify | `sectionPageTarget` never returns a row below `firstRow`, from every section (D8) |
| `core/logic/group-navigation.spec.ts` | Modify | `recoverGroupFocus` returns `null` in card layout, and is unchanged without `layout` (D8) |
| `grid/column-model.spec.ts` | Modify | `cardColumns` with `visibility`, collapsed groups, `hideBelow` |
| `features/cards/wj-grid-card.spec.ts` | Create | the context guard, as a type test |
| `features/cards/README.md` | Create | the folder's purpose, as the other feature READMEs |
| `src/README.md` | Modify | the `features/cards` folder and `grid-layout.ts` in the module list |

`layoutFor` cases (`cardBelowRem` 40):

| `widthRem` | `cardBelowRem` | result |
| :--- | :--- | :--- |
| 39.9 | 40 | cards |
| 40 | 40 | table |
| 40.1 | 40 | table |
| `Infinity` | 40 | table |
| any | `undefined` | table |

### PR 2: wiring

| File | Action | Steps |
| :--- | :--- | :--- |
| `grid/wj-grid.ts` | Modify | `cardBelow`, `cardBelowRem`, `layout`, `rowBase`, `cardGuess`, `cardTemplate`, declared after `columnModel` and before `rowLayout`; `layoutWidthRem` (D1); `ariaRowCount`'s card branch and the state cell's `tabindex` (D8); the `FocusPort` adds `layout`, `homeColumn`, `stateCell` (D8, D9); the `ColumnChooserPort` adds `layout` (D5, D12); `applyWidth`; the effect that calls `LayoutSwitch`, registered after the gesture and menu effects (D12); `bodyHeight` (D12); `activeAt`, and the row-only `tabIndexOf` and `cellAt` (D9); the `sortSentence` and `describesSort` computeds (D7); `wj-grid-cards.scss` in `styleUrls`; `onHeaderHeight`, the probe's handler, `onResize` on the host only (D13); the focus `afterRenderEffect` tracks `layout()` (D8); the bindings of Technical Plan, section 2 |
| `grid/wj-grid.html` | Modify | `#card`, `#defaultCard`, the three loops, the `@if` on the header and its `wjBlockHeight`, the state row (D8), the probe, the sort description |
| `grid/wj-grid-cards.scss` | Create | `.card`, the default card, the probe (the state row needs no rule of its own) |
| `grid/grid-view.ts` | Modify | the `layout` input and the computeds of Technical Plan, section 3; `rowBase` as the base |
| `grid/row-layout.ts` | Modify | the `layout`, `rowBase` and `cardGuess` inputs; content mode; `MeasureSource.layout`; the `{heights, estimate}` value, `keptHeights`, the `epoch` `linkedSignal`, the first `measured()` of an epoch (D6); the public `indexOfKey` and `rowOffsets` (D12); `minHeightOf` is read by the switch too |
| `grid/row-measure.ts` | Modify | `epoch` in the `RowMeasureInputs.layout` `Pick`; re-observes the rows on each epoch and drops a batch of another epoch (D6); `holdAnchor` and the one-shot switch anchor, applied on the first batch of its epoch whatever `measured()` returns, and `keyOf` (D12); re-observes on a new root font size (D13); reports the scroll it writes after `sync` ran, so the focused row moved by the next render keeps focus |
| `grid/layout-switch.ts` | Create | `LayoutSwitch`: phases 1 and 3 of D12, apart from the component |
| `features/cards/card-text.ts` | Create | the internal pipe behind the context's `text` (D4) |
| `features/cards/wj-grid-card.ts` | Modify | the optional input for the row's type (D4) |
| `grid/shown-height.ts` | Modify | export `scrollingAncestor`, `scrolledSpan` and `clientSpan` (D12) |
| `core/README.md` | Modify | the card types are exported |
| `features/focus/grid-focus.ts` | Modify | the source of `current` and the `{layout, home, parked}` options; `focusTarget()`; `sync`'s state branch first, `stateHadFocus` and the reveal on return; `onFocusIn` on the state cell; the row-only `activateFocusedCell` (D9); group focus (D8); `columnCount` 1 and no `nextGroupCell` call (D10) |
| `core/contracts/focus-commands.ts` | Modify | `focusTarget()`, for the chooser (D12) |
| `features/focus/README.md`, `features/tooltip/README.md`, `features/cards/README.md`, `features/column-chooser/README.md` | Modify | the state cell and parked focus; no tooltip on cards; the directive and the pipe; reasons and closing in cards |
| `core/contracts/focus-port.ts` | Modify | `layout`, `homeColumn` (D9), `stateCell` (D8) |
| `core/contracts/column-chooser-port.ts` | Modify | `layout` (D5, D12); `'focusTarget'` in the `focus` `Pick` |
| `features/column-chooser/column-chooser-state.ts` | Modify | reasons from the card columns in card layout (D5); `onChooserClosed` skips the header branch and focuses `focusTarget()` in card layout (D12) |
| `features/tooltip/cell-tooltip.ts` | Modify | skip cards (D11) |
| `core/i18n/wj-grid-texts.ts` | Modify | `rowsLoading`, `noRows`, `rowsFailed`, in English and Italian (D8) |
| `grid/dev-warnings.ts` | Modify | the `cardBelow` warning |
| `public-api.ts`, `../etc/wj-grid.api.md` | Modify | export the names of the Public API table; the three new texts |
| `../README.md` (the library's) | Modify | card layout, `cardBelow`, the template, the default card, the `hideBelow` behaviour (D5); UI shown on `layout()` must not change the grid's width (D2); a half-typed value lost on a switch (D12); that swiping past the last rendered card is not tested on real devices, and the app's way around it (D15) |
| `src/README.md`, `grid/README.md` | Modify | the card layout in the grid's data flow; the new effect in "Behaviour that must not move" |
| `grid/wj-grid-cards.spec.ts`, `grid/wj-grid-cards-focus.spec.ts`, `grid/wj-grid-cards-switch.spec.ts`, `grid/testing/cards-host.ts` | Create | the component specs below, the reasons and the closing of the column chooser among them (D5, D12), and their host |
| `features/focus/grid-focus.spec.ts` | Modify | the `FocusPort` fake gains `layout`, `homeColumn`, `stateCell`; `sync`'s state branch; `onFocusIn` on the state cell with `active` null; `focusTarget()` (D8) |
| `core/i18n/wj-grid-intl.spec.ts` | Modify | the three new texts in both languages (D8) |
| `grid/ports.spec.ts` | Modify | the type tests of `FocusPort` and `ColumnChooserPort`, `focusTarget` included; a new `FocusCommands` type test |
| `grid/row-layout.spec.ts` | Modify | the cache keys, the estimate and the rebuild (D6) |
| `grid/row-measure.spec.ts` | Modify | re-observing on a new epoch, and a batch of the old epoch dropped (D6); the switch anchor, found by key after a sort, used once on the first batch of its epoch, also when `measured()` returns `false`, then cleared; dropped when stale (D12) |
| `grid/grid-view.spec.ts` | Modify | the computeds of Technical Plan, section 3 in card layout |
| `grid/registration-order.spec.ts` | Modify | the layout-switch effect runs after the gesture and menu effects |
| `grid/dev-warnings.spec.ts` | Modify | the `cardBelow` warning |
| `features/tooltip/cell-tooltip.spec.ts` | Modify | no tooltip target in a card (D11) |
| `features/cards/card-text.spec.ts` | Create | the pipe (D4) |
| `features/cards/wj-grid-card.spec.ts` | Modify | the type input (D4) |
| `grid/wj-grid.spec.ts`, `grid/wj-grid-dragging.spec.ts` | Modify | what is observed; a font-size change cancels a drag (D13) |

The component specs in `wj-grid-cards*.spec.ts`, by group:

- **Rendering (D1 to D5):** cards below `cardBelow` and a table at or above it (D2); the first
  measure reaches cards after the first `afterNextRender`, and an app change of `cardBelow`
  switches (D1); hiding and showing a grid in cards causes no switch (D1); in a page whose
  scrollbar appears with the cards, and in one whose scrollbar goes with the table, one switch
  (D2); the template gets the D4 context; the default card's title and pairs, and a column
  hidden by `hideBelow` shown in it (D5); pinned rows as cards; `rowClass` on cards;
  `load-more` pagination in cards; no sideways scroll at 360 px.
- **ARIA (D3, D7, D8):** `aria-colcount`, `aria-rowcount`, `aria-rowindex`, `aria-colindex`,
  `data-col="0"` on the card cell (D9), the sort description (D7); the state row's role,
  indexes, height, name and `tabindex` in each state, with and without a projected slot, and
  with a "Retry" button that stays out of the name (D8). The repository has no axe; the specs
  check the roles and their nesting instead.
- **Heights (D6):** the card minimum per density; `rowMinHeight` raises it; the heights cleared
  on a switch and on every density change, compact to comfortable included; the rows observed
  again on a new epoch; the first guess; the first batch sets the estimate and rebuilds the
  offsets, a batch with no found key does not, and a later measure does not overwrite the
  rebuild; a load-more and a refresh that replaces every key keep the estimate, and at card
  500 the first card in view moves by less than one card; after the first batch, the
  estimated total is within 25 % of the measured total with cards of mixed heights;
  `bottomUnstuck` with cards at 200 % font size.
- **Focus and keys (D8 to D10):** every D10 key, with Left, Right, Home and End calling
  `preventDefault`; `tabIndexOf`, `cellAt` and `activateFocusedCell` compare the row only; a narrow
  grid that starts empty, then rows arrive: focus is on the home column, with the row header not
  first (D9); the Tab stop in each state; Tab onto the empty state cell with `active` null, then
  rows arrive: focus is on row 1; focus on card 50, then a reload with the same keys: focus goes to
  the state cell, then back to card 50, revealed; with new keys, to row 1; an error with rows moves
  focus to the state cell, and with interaction mode open, clearing the error brings focus back to
  the card in navigation mode; an empty table with focus on a header, switched to cards, keeps focus
  on the state cell, then rows arrive (row 1, same column), then a switch back to the table puts
  focus on that column's cell; Enter, Alt+Down and the resize shortcut on the state cell change
  nothing; in each case `document.activeElement` is never `body`; "Retry" is reached by Tab after
  the grid; focus on the host goes to the state cell while it is shown; group focus converted.
- **The switch (D12):** with focus inside and outside the grid; with interaction mode open; with a
  leaf-header menu open and with a group menu open, focus then on the anchor card; with the column
  chooser open, which stays open, and, opened from the header menu, then closed after a switch to
  cards, returns focus to the anchor card, or to the state cell while it is shown; during a resize
  gesture; mid-scroll, where the anchor row is the same before and after, within 1 px; with the
  active row detached above the range, the anchor is still the first row in view; with focus on a
  header cell, the focused card after the switch is the anchor card, in view; a card partly scrolled
  past the header, switched to the table, leaves its row in view (distance 0), in both scroll modes;
  table to cards on the last card, where the restore is clamped and the switch anchor puts the row
  back on the first measure, even when that batch changes no height; a switch anchor of an old epoch
  is dropped, and so is a batch measured on the old layout; a card as tall as its old row is
  measured again; with `growWithRows` and a pinned top row, to cards and back, the anchor within 1
  px after one correction, with an ancestor that starts to scroll only with the cards; the column
  models deep-equal after table → cards → table; a value a template saves on `input` survives a
  switch.
- **Observers (D13):** a height change of the probe runs `measure()` and cancels a column
  drag; a header created again reports its height; the host observer no longer watches the
  header.
- **The rest:** no tooltip on a truncated card (D11); a sort the app sets in card layout
  changes the description and announces nothing (D7); the dev warning for a `cardBelow` that
  is not a finite number above 0, and card layout off (D1); a 200-column grid in card layout
  renders one gridcell per card (D14).

The device check and its re-check were skipped (D15).

### PR 3: demo and quality bars

Paths in this part are relative to `client/`.

| File | Action | Steps |
| :--- | :--- | :--- |
| `projects/rota/src/app/dev/patterns/cards-demo/cards-demo.{ts,html,scss,spec.ts}` | Create | the card demo below |
| `projects/rota/src/app/dev/patterns/patterns.{ts,html}` | Modify | show `<app-cards-demo>` after the load-more grid |
| `projects/rota/public/i18n/{en,it}.json` | Modify | the texts under `patterns.gridCards` |
| `projects/rota/src/app/dev/patterns/README.md` | Modify | name the component |
| `projects/wj-grid-bench/src/app/{bench-api,bench-window-api,bench,grid-measure}.ts`, `bench.{html,scss}`, their specs, `README.md` | Modify | the card layout and the switch, below |
| `projects/wj-grid-bench/src/app/switch-sample.ts` | Create | one switch sample, for the API and the page |
| `projects/wj-grid-bench/budgets.json` | Modify | the 4 new measurements, budgets `null` |
| `scripts/bench-grid.mjs` | Modify | the 2 new groups, `scrollProbe`'s prefix |
| `docs/designs/wj-grid-271-performance-benchmark.md` | Modify | D4 and § 2: the new groups, sizing and calls; D6: the rule, the JSON and the calibration note |

**The demo** is a component of its own, `CardsDemo` (`app-cards-demo`): `patterns.ts` is long
already, and one component is the example an app copies. It shows made-up people (name, role, unit,
status, actions):

- a width toggle, "Wide" (60 rem) and "Phone" (22.5 rem, 360 px), capped at the page. It sets the
  width of a box around both grids, so both switch together;
- a grid of 200 people that scrolls itself, with `cardBelow` 40, a `[wjGridCard]` template (the
  name as its title, role and unit, status, the Edit and Delete buttons) and `[(sort)]`. Name, role
  and status are sortable;
- above it, only while its `layout()` is `'cards'`, a Material select bound to the same `sort`. Its
  options are "Not sorted" and each sortable column in each direction, with values such as
  `name:asc`. Its value is computed from `sort`: a sort by several keys, which the headers allow,
  shows as a disabled "Several columns" option, present only then. The select never changes the
  grid's width;
- a grid of the first 6 people with `growWithRows`, `cardBelow` 40 and no template: the default
  card, in the other scroll mode.

The buttons write a message in a `role="status"` region and do nothing else, as in the page's
first grid.

**The benchmark** gains two groups, each `load`ed in a fresh page as in #271 (D4), on the 50 000
rows of every data set, so the work that grows with the rows (the offsets, the keys) is in the
time. Their set is a new sizing, `phone`: 8 columns, the first a row header, the second a `text`
of one to three lines with `wrap: true`, so cards differ in height and the table measures its rows
too; and the grid is 22.5 rem wide (360 px)
in both layouts. The cards are default ones, so the library's own card is measured.

| Group | `load` | Measurement | What is timed | Bar |
| :--- | :--- | :--- | :--- | :--- |
| `cards` | `50000, 8, 'phone', 'cards'` | `cards.block.taskPerStep` | as `scroll.block.taskPerStep` | 8 ms |
| `cards` | same | `cards.block.longestFrame` | as `scroll.block.longestFrame` | 150 ms |
| `switch` | `50000, 8, 'phone'` | `switch.toCards` | `cardBelow` written, halfway down the rows → settled end point | 200 ms |
| `switch` | same | `switch.toTable` | the same, back to the table | 200 ms |

- **The switch bar** is a ceiling set by #271's D4, as for `firstPaint.wrapped`, and takes the bar
  of a first paint: a switch draws every row in view anew. The quality bars of `10-wj-grid.md` do
  not change.
- **The trigger is a write of `cardBelow`**, not of the grid's width. Both change `layout` through
  the same computed (D1), and a width would add the wait for the browser's `ResizeObserver`.
- **Each scroll sample measures cards not seen before.** The grid keeps the heights it measured
  until the next epoch (D6), so scrolling the same cards again would measure none. In card layout
  the untimed part, `prepareScroll`, first scrolls to the start, goes to the table and back, and
  scrolls to the start again, settling after each: a switch starts a new epoch. Without the first
  scroll, the switch would keep the last row in view (D12) and measure the cards around it, which
  the timed scroll reaches at its end.
- **A switch sample**, in this order: write the other layout and settle; then write `scrollTop` as
  half of its range and settle, a second write because the switch sets the scroll itself (D12);
  `gc()`, one rAF and message; start the clock, write `cardBelow`, wait for the settled end point.
  It rejects with "no work measured" when `scrollTop` was 0 at the start, when no data row is
  drawn at the end, or when the grid does not show the layout asked for (column headers exist in
  table layout only, D3).
- **Window API.** `load` takes a fourth argument, `layout: WjGridLayout = 'table'`.
  `switchLayout(to: WjGridLayout): Promise<number>` takes one switch sample.
- **Page state**, one for the API and the toolbar (#271, D9): two boolean signals of `Bench`,
  passed in `BenchTarget`. `cards` gives `[cardBelow]` 1000 rem, above any window, or `undefined`;
  `phone` gives the grid its width; `load` and the column-set select both set it to
  `sizing === 'phone'`.
- **The page** gains a "Phone width" option in the column sets, a "Cards" checkbox and a "Measure
  switching layout" button: the median of 5 each way, through the same sample function as the API,
  with "Cards" put back as it was. Dragging, column geometry and sideways need the header, so their
  buttons are disabled while "Cards" is on.
- **The driver:** `scrollProbe(axis, prefix = 'scroll')` names the `cards.block.*` keys;
  `timedProbe` makes the two `switch` probes.
- **Budgets** stay `null` until PR 3 of #271, which needs two calibration runs with the same
  measurements. Its run A (2026-12-23) was taken before these four existed, so run A is dispatched
  again once this PR is merged. #271's rule for first paint and sort (10 ms steps, a floor of
  50 ms) covers `switch.*` too. The numbers of this PR's own run go into its description.

**Specs:**

- window API: `switchLayout` rejects before `load` and while another call runs; it gives a time in
  both directions, twice in a row; `load` without a layout goes back to the table; `prepareScroll`
  in cards ends in cards, at the top;
- the `phone` set: its cards have different heights at 22.5 rem;
- bench page: the three header buttons are disabled in cards; the switch button restores "Cards";
- demo: the width toggle switches both grids; the select shows only in cards, writes `sort`, and
  shows a sort made in the headers, one by several keys included; the card buttons write the
  message.

## Verification Plan

### Automated checks

| Check | When | Decisions covered |
| :--- | :--- | :--- |
| Unit specs of the pure functions (`layoutFor`, `nextCell`, `sectionPageTarget`, `recoverGroupFocus`, `recoverFocus`, `cardFocusAt`, `cardColumns`) and the card directive's type test | PR 1 | D2, D4, D5, D8, D9, D10 |
| Unit specs of `RowLayout`, `RowMeasure`, `GridView`, `GridFocus`, the ports, the intl texts, the registration order, the dev warnings and the cell tooltip | PR 2 | D1, D5, D6, D8, D9, D11, D12 |
| Component specs in `wj-grid-cards*.spec.ts`, by the groups listed under PR 2 | PR 2 | D1 to D14 |
| Benchmark: `cards.*` and `switch.*` with 50 000 rows, reported against their bars, gated once #271 calibrates them | PR 3 | D6, D12 |
| Specs of the demo component, the window API and the bench page | PR 3 | D1, D4, D12 |
| `npm run lint`, `npm test`, the API report and the style budget | every PR | — |

### Device check

Skipped by the project's owner on 2026-12-23 (D15): not run, so nothing about swiping through the
cards with VoiceOver on iOS or TalkBack is known.

### Manual checks

Before PR 3 merges: 360, 840 and 1280 px; keyboard; screen readers (NVDA with Firefox,
VoiceOver on macOS; VoiceOver on iOS and TalkBack only if the project's owner decides to run them
then, as they were skipped for PR 2, D15); light, dark and forced colours; 200 % font
size; EN and IT; a grid that scrolls itself and one with `growWithRows`.

State on 2026-12-23: all done in Chromium but the screen readers. NVDA with Firefox and VoiceOver on
macOS were not run; #328 stays open for them. PR 3 merges without them, as it changes only the
development page and the benchmark.
