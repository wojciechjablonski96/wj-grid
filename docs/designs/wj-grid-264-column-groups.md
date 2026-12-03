# wj-grid #264: column groups (multi-level and collapsible headers)

- **Author:** Wojciech Jablonski
- **Status:** Implemented
- **Amended by #447** ([design 447](./wj-grid-447-keep-together-group-moves.md), § 10): D10 and D11, a mouse press on a group cell can drag the
  group (through `[data-wj-grid-group]`), still with no sort, resize or menu; § 10 (Moving row),
  a column cannot leave a kept group and move mode stops at a kept group's edge; § 11, a group
  cell triggers the drag; the #447 Non-Goal is done; the drag part of the rejected alternative
  "Group cells that answer column features" is taken. § 5, § 7 and the Header menu row are
  unchanged.
- **Date:** 2026-12-01
- **Issue:** [#264](https://github.com/wojciechjablonski96/rota/issues/264); follow-ups
  [#447](https://github.com/wojciechjablonski96/rota/issues/447),
  [#448](https://github.com/wojciechjablonski96/rota/issues/448),
  [#449](https://github.com/wojciechjablonski96/rota/issues/449),
  [#450](https://github.com/wojciechjablonski96/rota/issues/450),
  [#451](https://github.com/wojciechjablonski96/rota/issues/451)
- **Related designs:** [#259 phone layout](./wj-grid-259-phone-layout.md),
  [#262 column order and visibility](./wj-grid-262-column-reorder.md),
  [#263 pinning](./wj-grid-263-column-pinning.md),
  [#402 internal architecture](./wj-grid-402-internal-architecture.md)

---

## Overview

`wj-grid` (`client/projects/wj-grid`, roadmap in
[`docs/analysis/10-wj-grid.md`](../analysis/10-wj-grid.md)) is a virtual, keyboard-navigable
WAI-ARIA grid. Phase 2 has delivered sorting (#260), resizing (#261), column order, visibility
and the column chooser (#262), pinning (#263), the header menu (#265) and column presets (#307).
The roadmap's phase 2 still lists "Column groups (multi-level headers) and collapsible groups".

This design adds a header row above the column headers for each level of grouping. A group
header spans the columns that belong to it, for example "Contact" over Phone and Email, and
"Shift" over Start, End and Break. A group can be collapsible: closing it hides some of its
columns and can show others in their place, such as a summary column.

The behaviour follows AG Grid, which is used as a reference for behaviour only. No code, text or
option names come from another grid. Keyboard and ARIA extend wj-grid's own contract
(`client/projects/wj-grid/src/README.md`), not AG Grid's keys.

The design rests on one idea: **a group is data attached to columns, not a container of
columns.** `order`, `visibility`, `pinning` and `widths` keep holding leaf column ids only, as
today. At each render the grid walks the shown columns in display order and draws one group
header cell for each run of adjacent columns that share a group. Three behaviours follow from
this one rule, the header plan (§ 3):

- groups nest to any depth;
- a column moved out of its group, or a group cut by a pin side, splits the group into several
  header cells with the same label (a *fragment* each);
- a group whose columns are all hidden is not drawn.

The cost lies elsewhere. Today every cell takes its width from CSS flex inside its own row, and
the header has exactly one row, logical row 0. A cell that spans several columns needs a width
that flex inside a row cannot give it, and a header with several rows needs focus, ARIA and the
DOM to address cells that are not columns. These two prerequisites are why the work is staged.

### Delivery

One design, four PRs, in this order. Each PR leaves the grid usable and documented. #264 closes
after PR 2.

| PR    | Content |
| ----- | ------- |
| PR 0a | The shown set moved to a pure file, then widths from a pure solver (D1), behind characterization specs: the only change that a grid without groups can see. A demo column set with `flex`, `minWidth` and `maxWidth`, checked for alignment and frame time against `develop`. |
| PR 0b | Groundwork, no behaviour change: the pin "groups" renamed to pin sides, the header wrapped in a `rowgroup`, a header row count (fixed at 1) driving the header ARIA and height. |
| PR 1  | Static groups: the public types and input, development warnings, the header plan, group rows and spacers, the sticky label, the group focus variant (D2) and its keys, ARIA, test helpers for groups, the demo on `/dev/patterns`, the screen-reader check (D8), TSDoc, README invariants, the roadmap edit. |
| PR 2  | Collapsible groups: the open-state model, the show condition per column, Enter and click to toggle, `aria-expanded`, announcements in English and Italian, the collapse rules (D5), the "collapsed" reason in the chooser. |

The rest of the AG Grid-like behaviour is split into follow-up issues, each designed on top of
this one: groups that stay together and group moves (#447), group resizing (#448), a header
menu on groups (#449), groups in the column chooser (#450) and group header customisation
(#451).

### Terms

- **Effective order, shown column, declared column, always-shown column, move mode, chooser,
  header menu:** as in [#262](./wj-grid-262-column-reorder.md#terms).
- **Pin side, chosen side, stuck, paused:** as in [#263](./wj-grid-263-column-pinning.md). The
  *chosen side* of a column is the side its `pinning` entry or `pinned` default names. A side is
  *stuck* while its cells stay in place during horizontal scrolling, and *paused* while the grid
  is too narrow for it to stay in place, so its cells scroll like the others. Design 263 called a
  pin side a "pin group"; PR 0b renames it so that "group" means only a column group.
- **Column group, group:** a named header that spans the columns that belong to it. Groups can
  have a parent group. A column belongs to at most one innermost group, and through it to the
  chain of its ancestors.
- **Depth:** the position of a group in its chain, counted from the outermost group, which has
  depth 1. A group with no parent has depth 1, its children depth 2, and so on.
- **H:** the number of header rows: the longest chain among the shown columns, plus 1 for the
  leaf row. A grid without groups has H = 1.
- **Header row r:** header rows are numbered 1..H from the top. A group of depth d is drawn in
  header row d. Header row H is the **leaf row**, which holds every column's own header, the
  **leaf header**. Header rows 1..H-1 are **group rows**. This numbering is used for layout and
  ARIA only.
- **Logical row:** the `row` of a `'cell'` focus position (`ActiveCell.row`, D2), as today:
  logical row 0 is the leaf row and data row `i` (from 0) is logical row `i + 1`. Group rows have
  no logical row; a group cell is addressed by its group and origin column. "Header row r" and
  "logical row n" are never used for each other.
- **Header plan:** the pure value that lists, for each group row, its group cells and spacers.
- **Fragment:** one header cell of a group. A group drawn in one piece has one fragment; a group
  split by a move, by a column that is not a member, or by a pin side has several.
- **Spacer:** the empty, `aria-hidden` area of header row d above a column whose chain is
  shorter than d.
- **Show condition:** `showWhen` on a column: shown when its innermost group is open, when it is
  closed, or always (PR 2).
- **Member column:** a column whose innermost group (`columnGroup`) is this group. Columns of
  descendant groups are not members.
- **Declared collapsible:** a group with at least one member column, other than the always-shown
  column, whose show condition is not `'always'`. It is a property of the declaration and does
  not change at run time.
- **Collapse applies:** a declared collapsible group in which both the open and the closed state
  would leave at least one member column that the user has not hidden (`visibility`) or that is
  always shown. `hideBelow` is not taken into account, so the grid's width never changes whether
  collapse applies (D5). Only when collapse applies does the group's state hide anything.
- **Hidden by collapse:** a column whose show condition does not match its innermost group's
  state while collapse applies to that group.
- **Shown versus in view:** a shown column is part of the layout; a column in view is scrolled
  into the viewport. Groups are computed over shown columns, never over columns in view.
- **Origin column:** the column of the group focus position (D2), always one of the columns the
  active fragment spans. Up from a leaf header sets it to that column; Up from a group keeps it;
  Left and Right set it to the first column of the new cell; a pointer focus sets it to the
  fragment's first column; recovery resets it (§ 6). Down returns to it.
- **Active fragment:** the fragment of the active group that spans the origin column.
- **`tableMinWidth`:** the sum of the minimum widths of the shown columns, the width below which
  the grid scrolls sideways (`ColumnModel`, design 261).

## The Problem

### For people using the grid

- A wide table has columns that only make sense together: Phone and Email, or Start, End and
  Break of a shift. Without a common header the reader has to infer the relation from the
  labels, and labels get longer to carry it ("Shift start", "Shift end").
- A table with many related columns cannot show a short form and a long form of the same data.
  The reader either scrolls through all of them or the app removes columns for everyone.
- Screen reader users get the relation only if the grid exposes it: a group header has to be a
  real `columnheader` that spans its columns, not a decorative label above the grid.
- The library is meant to be released as open source (#298). Grouped headers are listed in the
  roadmap's phase 2, which must be complete before the package is extracted.

### In the code

- Every header and body row is its own flex container, and each cell gets `flex`, `min-width`
  and `max-width` from `core/logic/resolve-column.ts` through `ColumnModel.sizeOf`. Header and
  body line up only because the same rules run in rows of the same width. A cell that spans
  several columns cannot get a width equal to the sum of its columns once one of them is clamped
  to its minimum or maximum, which happens at 360 px.
- The header is one row. "Logical row 0 is the header" is built into navigation
  (`core/logic/grid-navigation.ts`), the template's `aria-rowindex` and `data-row`,
  `ariaRowCount` in `grid/wj-grid.ts`, the header height in `grid/grid-view.ts`, the
  `active?.row === 0` checks of sorting, the header menu and resize mode, five DOM checks of
  `data-row === '0'` in the gestures, and six `activate({ row: 0, … })` calls.
- Focus, gestures, the header menu, the width draft and the move preview are all keyed by a
  column index. A group cell has no such index, and a split group is several cells.
- "Group" already means two other things in the code: a pin side (`pinGroups`, `groupOf` in
  `core/logic/pin-layout.ts`) and a set of menu items (`MenuGroup`). Row grouping (roadmap phase
  8) will add a third, which is why the public names below say `columnGroup`.
- The only `<wj-grid>` in the app is the `/dev/patterns` demo, so nothing in Rota is waiting for
  this. The value is completeness of the library before phase 2 closes and the package is
  extracted (#298).

## Goals

1. Group headers of any depth, declared as data next to the flat column list. `order`,
   `visibility`, `pinning` and `widths` keep holding leaf column ids only, and their shape does
   not change.
2. Group cells are derived from runs of adjacent shown columns that share a group, and are split
   at chosen pin side boundaries. A group whose columns are all hidden is not drawn.
3. Each group cell lines up with its columns within 1 px at 360, 840 and 1280 px, pinned and
   unpinned, in left-to-right and right-to-left, at 100 % and 200 % text.
4. Every group cell that can be seen can be reached by keyboard: Up and Down between header rows,
   Left and Right by cell, and Down back to the origin column.
5. Group cells are `columnheader` cells with `aria-colspan` counting shown columns and the
   `aria-colindex` of their first shown column; every header row has `aria-rowindex`, and data
   rows and `aria-rowcount` count the header rows. `aria-colcount` keeps counting shown columns.
6. Collapsible groups: a show condition per column, a two-way open-state model the app can
   persist, Enter and click to toggle, `aria-expanded`, and an announcement. A group never hides
   all of its columns.
7. A grid without groups reads (ARIA) and behaves as today, and lines up within 1 px of today's
   layout where its flexible columns share one `flex` and one cell padding. Elsewhere the widths
   follow the `flex` ratios exactly, as in AG Grid, where the browser added each cell's padding
   to its share (§ 4). Its inline `flex` values change from `n 1 0` to fixed rem widths (D1);
   this is listed in the README.
8. Quality bars of the roadmap: 360, 840 and 1280 px; keyboard only; NVDA, JAWS and VoiceOver;
   light, dark and forced colours; 200 % text; right-to-left; TSDoc on the public API; no import
   from the app; the public API report changes by additions only.

## Non-Goals

- **Groups that stay together, and moving a whole group** (#447). In #264 a column can always be
  moved out of its group, and the group splits.
- **Resizing a group header** (#448). Columns inside a group resize as today.
- **A header menu on group cells** (#449). Group cells have no menu glyph and do not answer the
  menu keys.
- **Groups in the column chooser** as a tree or captions (#450). PR 2 only adds the "collapsed"
  reason so that the chooser does not show a column as shown while the grid hides it.
- **Group header customisation:** CSS class, custom tooltip, label template (#451, design in
  [wj-grid-451](./wj-grid-451-group-header-customisation.md)); wrapping text moves to #268.
  The truncation tooltip that already exists applies to group labels.
- **Collapsing a parent group over its child groups.** Only a column's innermost group decides
  its show condition; `showWhen` exists on columns only.
- **A marker on fragments while a pin side is paused.** Two adjacent fragments with the same
  label are accepted (D7).
- **A header that stops being sticky when it is tall.** If the height check of the Verification
  Plan fails, a follow-up issue handles it.
- **Open and close methods on `WjGridApi` and a separate event.** The two-way model covers both.
- **Saving the open state** with the rest of the grid state (#266). The model's shape is fixed
  here so that #266 can store it.
- **Column virtualisation** (#267). The header plan and the widths are computed over all shown
  columns, never from the DOM, so that #267 can clip them later.
- **The card layout on narrow widths** (#328).

## Open Questions

- **D8. Description of split fragments:** whether each fragment of a split group gets a
  "part n of m" description (a new `WjGridIntl` key, English and Italian). Decided in PR 1: no
  description (Decisions, D8).

## Decisions

| ID  | Decision |
| --- | -------- |
| D1  | Widths come from a pure flex solver, for every grid. `sizeOf` always returns `flex: 0 0 <w>rem`, the form it already uses for resized and stuck columns; a group cell binds the sum of its span. The available width is the host's content box. Grid tracks, subgrid and a solver only for grids with groups are rejected (Alternatives Considered). |
| D2  | `ActiveCell` is a union of `CellFocus = { kind: 'cell', row, column, rowKey, columnId, mode }`, today's shape with the leaf header at logical row 0, and `GroupFocus = { kind: 'group', groupId, originColumnId, mode: 'navigation' }`. A group cell has no interaction mode. Focus is on the active fragment. Data rows keep their numbering. |
| D3  | Public API: a flat `columnGroups` input of `WjGridColumnGroup { id, header, parent?, initiallyOpen? }`, and `columnGroup?` (the innermost group) and `showWhen?` on `WjGridColumn`. `columns` keeps its type. |
| D4  | Open state: a two-way model `openColumnGroups: Record<groupId, boolean>`, sparse like `visibility` and `pinning`, never written on load. A group missing from it uses `initiallyOpen`, default `false` (closed). Reset columns clears it. |
| D5  | One shown-set function with a fixed order of reasons: always-shown, then too narrow (`hideBelow`), then hidden by the user (`visibility`), then hidden by collapse. Collapse never writes `visibility` and hides nothing unless collapse applies; the always-shown column ignores collapse. Whether collapse applies is decided without `hideBelow`, so a narrower grid never shows more columns than a wider one; a group whose remaining columns are all hidden by `hideBelow` is not drawn, like any other group. Amended by #450 D5: in the chooser a collapse-hidden column reads unchecked, and ticking it writes the open state that shows it. |
| D6  | The leaf header stays in the leaf row. Above a column with a shorter chain, each group row has a spacer: `aria-hidden`, not focusable, with the header background and no bottom border. |
| D7  | A group is split at the boundaries of the chosen pin sides, also while a side is paused, so pausing and resuming a side never changes the fragments. Fragments change only when the shown columns or their order change, which includes a column hidden by `hideBelow`. |
| D8  | No "part n of m" description: each fragment is its own column header with the group's label and its own indices ([screen-reader spike](../analysis/spikes/wj-grid-264-screen-readers/README.md)). Reopened if the manual NVDA, JAWS and VoiceOver pass disagrees. |
| D9  | Fragment key: `groupId` plus the fragment's ordinal among that group's fragments (`contact#0`). It is used to track DOM nodes and to find the element of the active fragment in the current render, never to store focus. |
| D10 | Group cells do not answer column features in #264: no sort, resize, move, menu or drag. Enter toggles a group when collapse applies (PR 2) and does nothing otherwise. A press on a group cell while move mode or resize mode is on confirms the mode, like a press anywhere outside a leaf header today. |
| D11 | DOM contract: group cells and spacers carry neither `data-wj-grid-cell`, `data-row` nor `data-col`, so the gesture, widget-parking and measuring paths, which select on `data-wj-grid-cell`, ignore them without a new check. A group cell carries `data-wj-grid-group` set to its fragment key. The focus layer (`KeyRouter`, `GridFocus`, `CellTooltip`) selects on a second accessor, `ownFocusTarget`, that matches `[data-wj-grid-cell], [data-wj-grid-group]` (§ 6). |
| D12 | A group of depth d is drawn in header row d, counted from the top. Spacers fill the rows below a shorter chain, above its leaf header. |

## Critical User Journeys (CUJs)

Every CUJ starts from the same grid unless it says otherwise. Its columns, in order, are Name,
then "Contact" (Phone, Email), then "Shift" (Start, End, Break). Name belongs to no group.

### CUJ 1: Reading grouped headers

- **Given:** the grid at 1280 px.
- **When:** the user looks at the header, or a screen reader user moves from a data cell up to
  the header.
- **Then:** the header has two rows. In header row 1, "Contact" spans Phone and Email, "Shift"
  spans its three columns, and Name has a spacer above it. The group cells are `columnheader`s
  with `aria-colspan` 2 and 3. What each screen reader reads is recorded by the check of § 9.

### CUJ 2: Keyboard on header rows

- **Given:** focus on the Email header.
- **When:** the user presses Up, then Right, then Down.
- **Then:** Up goes to "Contact", with Email as the origin column; Right goes to "Shift" and
  makes Start the origin column; Down goes to Start. Had the user pressed Down on "Contact", focus
  would have returned to Email.

### CUJ 3: A column moved out of its group

- **Given:** move mode available from the header menu.
- **When:** the user moves Break to the start of the grid.
- **Then:** the order is Break, Name, Phone, Email, Start, End. "Shift" is drawn twice: once over
  Break, once over Start and End. Both cells have the label "Shift" and their own `aria-colspan`.
  The group membership of Break did not change; `order` was written once, as today.

### CUJ 4: A group cut by pinning

- **Given:** Start is pinned to the start side; End and Break are not. The order shown is Start
  (stuck), then Name, Phone, Email, End, Break.
- **When:** the user scrolls sideways, then narrows the window until the start side pauses.
- **Then:** "Shift" has a stuck fragment over Start and a scrolling one over End and Break; the
  scrolling fragment's label stays in view while the fragment is partly out of view (§ 8). When
  the side pauses, both fragments stay (D7) and focus does not move.

### CUJ 5: Collapsing a group (PR 2)

- **Given:** a fourth column Hours is added to "Shift" after Break, with `showWhen: 'closed'`;
  Start and End have `showWhen: 'open'`; Break has no `showWhen`. `openColumnGroups` is empty and
  "Shift" is not `initiallyOpen`.
- **When:** the grid loads; then the user focuses "Shift" and presses Enter.
- **Then:** on load "Shift" spans Break and Hours, and `openColumnGroups` is not written. Enter
  shows Start and End, hides Hours, writes `openColumnGroups` once (`{ shift: true }`), sets
  `aria-expanded="true"` on every fragment of "Shift", announces "Shift expanded, 3 columns
  shown", and keeps focus on "Shift".

### CUJ 6: A group whose state would hide all its columns (PR 2)

- **Given:** the grid of CUJ 5, and the user has hidden Break and Hours in the chooser.
- **When:** the grid renders with "Shift" closed.
- **Then:** collapse does not apply to "Shift", because the closed state would leave no member
  column. Start and End are shown, "Shift" has no `aria-expanded`, and Enter does nothing. When
  the user shows Hours again from the chooser, collapse applies again and "Shift" closes.

### CUJ 7: Narrow grid

- **Given:** a 360 px window with 200 % text, so the grid is 11.25 rem wide (1 rem = 32 px), and
  Email with `hideBelow: 20`, so that Email is hidden while the grid is narrower than 20 rem.
- **When:** the grid renders.
- **Then:** Email is hidden and "Contact" spans only Phone; every group cell lines up with its
  columns within 1 px, and the grid scrolls sideways because the shown columns' minimum widths add
  up to more than 11.25 rem.

## Technical Plan (Architecture)

### 1. Data flow

```text
 columns ──────────┐
 order ────────────┤
 visibility ───────┤──► shown set (D5) ──► display order ──┬──► header plan (pure, § 3)
 pinning ──────────┤    always-shown >     by chosen pin   │    group rows 1..H-1, leaf row H;
 hideBelow ────────┤    hideBelow >        side (#263)     │    group cells and spacers,
 openColumnGroups ─┘    visibility >                       │    each with a side and a key (D9)
   (PR 2)               collapse (PR 2)                    │          ▲
                                                           │   columnGroups
 host content box ──► contentWidthRem ──► width solver ◄───┘
                                          (D1, § 4): solvedWidths, one rem width per column
                                                │
                                                ▼
                     template: one sticky role="rowgroup" with H header rows, then the data rows

 ActiveCell (D2) = CellFocus { row, column, rowKey, columnId } | GroupFocus { groupId, originColumnId }
```

Everything left of the header plan exists today and keeps its shape. The header plan and the
widths are computed over all shown columns, never read from the DOM, so they work with any number
of columns and with column virtualisation later (#267).

### 2. Public API

- `WjGridColumnGroup` (new type, `core/model/wj-grid-column-group.ts`): `id`, `header`,
  `parent?` (the id of the enclosing group), `initiallyOpen?` (PR 2, default `false`).
- `WjGridColumn` gains `columnGroup?: string`, the id of its innermost group, and
  `showWhen?: 'open' | 'closed' | 'always'` (PR 2, default `'always'`). Both are added to the
  TSDoc list of keys that are not safe as grid-wide defaults.
- `WjGrid` gains `columnGroups = input<readonly WjGridColumnGroup[]>([])` and, in PR 2,
  `openColumnGroups = model<Readonly<Record<string, boolean>>>({})`.
- Group ids and column ids are separate namespaces: the column models never hold group ids.
- `client/projects/wj-grid/etc/wj-grid.api.md`, regenerated by `npm run api:grid`, changes by
  additions only.

Development warnings: `DevWarningInputs` (`grid/dev-warnings.ts`) gains `columnGroups`, and the
checks below go through the `warnOnce` closure that `warnOfBadInputs` builds:

- a column naming an unknown group;
- a `parent` naming an unknown group;
- a cycle of parents: the chain is cut at the first repeated id, the warning names it, and no
  chain is longer than the number of declared groups;
- a duplicate group id;
- a group with no column in it or in any descendant group;
- PR 2: an always-shown column with `showWhen` other than `'always'`;
- PR 2: a declared collapsible group with no member column shown when closed.

### 3. The header plan

A pure function in `core/logic/column-groups.ts`, computed in `ColumnModel` next to `resolved`
and exposed on `ColumnReads` as `headerPlan`:

```ts
interface HeaderPlanInput {
  // The shown columns, in display order.
  readonly columns: readonly { id: string; columnGroup: string | undefined; side: WjGridPin }[];
  readonly groups: ReadonlyMap<string, { header: string; parent: string | undefined }>;
  // PR 2: whether each group is open, from openColumnGroups, else initiallyOpen, else false.
  readonly expanded: ReadonlyMap<string, boolean>;
}
interface GroupCell {
  readonly kind: 'group';
  readonly groupId: string;
  readonly header: string;
  readonly key: string;          // D9, e.g. 'contact#0'
  readonly firstColumn: number;  // index among the shown columns
  readonly span: number;
  readonly side: WjGridPin;
  readonly expanded: boolean | null;  // PR 2; null when collapse does not apply
}
interface Spacer {
  readonly kind: 'spacer';
  readonly firstColumn: number;
  readonly span: number;
  readonly side: WjGridPin;
}
interface HeaderPlan {
  readonly rowCount: number;                                         // H
  readonly groupRows: readonly (readonly (GroupCell | Spacer)[])[];  // header rows 1..H-1
}
function headerPlan(input: HeaderPlanInput): HeaderPlan;
```

- For each shown column, the function builds the chain of its groups, outermost first. A cycle
  is cut at the first repeated id; an unknown group or parent ends the chain.
- H is the length of the longest chain among the shown columns, plus 1. A group whose columns
  are all hidden adds no row.
- For header row d (1..H-1) it walks the columns and starts a new cell when the group at depth d
  changes, when the chosen pin side changes (D7), or when a column has no group at depth d. A run
  of columns with no group at depth d becomes one spacer; a spacer also ends at a pin side.
- Fragment keys number the fragments of each group from 0 in display order.

A group of depth d is always in header row d (D12). A group that holds both direct columns and
subgroups is therefore one cell in its row, spanning all of them, and its subgroups sit under it.

### 4. Widths (D1, PR 0a)

A pure `columnWidths(columns, contentWidthRem)` in `core/logic/column-widths.ts` runs the CSS
flex algorithm and returns `solvedWidths`, one rem width per shown column. Each column is mapped
to `{ grow, basisRem, minRem, maxRem }`:

| Column | grow | basis | min, max |
| --- | --- | --- | --- |
| Stuck (`pinLayout`) | 0 | `pinnedWidth` | none (0, `Infinity`) |
| Resized (`resizedWidth`, which includes the drag draft) | 0 | the resized width, already within its bounds | none |
| Fixed `width` | 0 | `width` | none, as today |
| Flexible | `flex` (default 1) | 0 | `minWidth` (default 5), `maxWidth` |

`sizingOf(column, fixedWidth)` in the same file does this mapping. A grow-0 column keeps its
basis, so its limits never apply: the stuck and resized widths are already clamped.

The free space is shared by grow factors, and a column that crosses its minimum or maximum is
frozen at that limit before the rest is shared again; when the minimums add more than the
maximums take away, only the minimums freeze, as in CSS. Grow factors that sum to less than 1
share only that part of the space. When the starting widths do not fit, every column keeps its
starting width and the grid scrolls sideways (`tableMinWidth`).

**Rounding.** Only shared widths are rounded, and cumulatively: each one is rounded down to
1/64 rem after adding the error carried from the one before. Every shared width is a multiple of
1/64 rem, the total never exceeds `contentWidthRem` (so it never causes a horizontal scrollbar),
and every column edge is within 1/64 rem of the exact one. A fixed, stuck, resized or limited
width is kept as it is.

**Exact ratios.** The basis of a flexible column is 0, not its padding: the shares follow the
`flex` values alone, as in AG Grid. The browser's flex (`n 1 0` with `box-sizing: border-box`)
gave each cell its inline padding plus a share of what was left, so columns with different
`flex` values or paddings (a resizable column's handle adds 2 rem of inline-end padding) were a
few pixels off their ratio. At 1280 px, `flex` 1 and 2 gave 249 and 494 px; the solver gives 248
and 496 px. Where the flexible columns share one `flex` and one padding, both agree.

- `ColumnModel.sizeOf` returns `flex: 0 0 <w>rem` from `solvedWidths` for every column, once
  `contentWidthRem` is finite. The
  template bindings of header and body (`wj-grid.html`) do not change; `minWidth` and `maxWidth`
  become `null` in the binding because the solver applies them.
- `contentWidthRem` is the host's content box, read from the ResizeObserver that already watches
  the host. `hideBelow` keeps using the border box (`widthRem`), as the comment in `wj-grid.ts`
  requires, so the grid's own scrollbar never crosses a `hideBelow`.
- A vertical scrollbar depends on the rows, not on the widths, so widths cannot cause it to
  appear. A horizontal scrollbar appears only below `tableMinWidth`, where every column is at its
  minimum.
- **First paint:** before the first measure, `contentWidthRem` is `Infinity`. `sizeOf` then
  returns today's flex values and H is forced to 1, so no group row is rendered. Group rows appear
  in the frame after the first measure, together with the solved widths.
- `ResizeWidths.currentWidth` reads the column's width from `solvedWidths` instead of
  `getBoundingClientRect`, so a drag starts from the width the solver gave.
- A group cell binds `flex: 0 0 <sum>rem`, the sum of `solvedWidths` over its span.
- Stuck cells already have fixed rem widths and offsets (`pinLayout`); a stuck fragment gets the
  inset of its first column (start side) or its last column (end side), and `pin-edge` when it
  contains the edge column.

### 5. Header rows and spacers (D6, D12)

- One `role="rowgroup"` wrapper, sticky on the block axis, holds every header row; the existing
  header row moves inside it and stops being sticky itself.
- Group rows come first, then the leaf row. Each row has `role="row"` and its `aria-rowindex`
  (`wj-grid.html`).
- Every header row sets `--wj-grid-row-height` to `headerHeight()`, as the leaf row does today,
  so the header is `H × headerHeight()` tall.
- A **pointer target** is a control inside a header cell that answers a click: the menu glyph
  today, the collapse toggle in PR 2. `headerHeight()` is at least 48 px when any header has one:
  `GridView` computes it from `anyMenu() || anyCollapsible()`.
- `GridViewInputs` (wired in `wj-grid.ts`) gains `headerPlan` and `pinLayout`. `GridView` exposes
  `headerBlockHeight = H × headerHeight()`, which the host binding `scroll-padding-top` and
  `pageRows` use. The ResizeObserver that watches `div.header` for root font size changes watches
  the wrapper instead.

### 6. Focus and keyboard (D2, D10, D11)

```ts
type CellFocus = { kind: 'cell'; row: number; column: number; rowKey: unknown; columnId: string; mode: GridMode };
type GroupFocus = { kind: 'group'; groupId: string; originColumnId: string; mode: 'navigation' };
type ActiveCell = CellFocus | GroupFocus;
```

`CellFocus` is today's `ActiveCell` with a `kind`: logical row 0 is the leaf header, data row `i`
is logical row `i + 1`. `nextCell`, `recoverFocus`, `cellAt`, `FocusCommands.activate` and
`FocusPort.activeAt` keep their `GridPosition` signatures; `activeAt` returns `CellFocus`. Every
reader of `active()` narrows on `kind`, with one pattern: `active?.kind === 'cell' && active.row
=== 0` for "a leaf header", and no separate type guard. The readers and what a `GroupFocus` means
to each:

| Reader | With `GroupFocus` |
| --- | --- |
| `grid-sorting.ts`, `header-menu-state.ts` (twice), `resize-mode.ts` | Not a leaf header: no sort, menu or resize key. |
| `grid-view.ts` `rendered` | Counts as the header: no extra data row is rendered. |
| `wj-grid.ts` `tabIndexOf` | Leaf and body cells get `-1`; the active fragment gets `0`. |
| `column-chooser-state.ts` close | Returns focus to `groupCellAt`, or to the leaf header after recovery. |
| `grid-focus.ts` `focusActiveCell`, `openActiveCell`, `sync` | Resolve the element through `groupCellAt`; `openActiveCell` does nothing on a group. |
| `move-mode.ts` `onMoveClick`, `column-resizing.ts` `onPointerDownElsewhere` | A press on a group cell has `cell === null`, so it confirms the mode (D10). Specs pin this. |

**DOM accessors.** `wj-grid.ts` gains two, next to `ownCell` and `cellAt`:

- `ownFocusTarget(target)`: the closest `[data-wj-grid-cell], [data-wj-grid-group]` that belongs
  to this grid.
- `groupCellAt(groupId, originColumnId)`: the element of the active fragment, found by its key
  (D9) in the current header plan.

They are exposed on `FocusPort`, `TooltipPort`, `ColumnChooserPort` (`groupCellAt` only) and
`KeyRouterDeps`. `ownCell` keeps matching leaf
and body cells only, so gestures, widget parking and measuring ignore group cells (D11).

**Group focus** is pure logic in `core/logic/group-navigation.ts` (`activeFragment`,
`focusOnFragment` for the pointer, `fragmentKeyOf` for the element), used by `GridFocus`, which
stays the only writer of focus state; no separate `group-focus.ts` was needed. `FocusCommands`
gains `activateGroup(groupId, originColumnId, options?)`. `FocusPort.columnModel` picks
`headerPlan` as well as `resolved`.

**Routing.** `KeyRouter.route` takes its target from `ownFocusTarget(target)` alone, which
matches leaf cells and group cells; the check `event.target !== cell` uses that element.
`GridFocus.onKey` calls `nextGroupCell` when the active cell is a group, and for Up on a leaf
header; every other key goes through `nextCell` as today. `GridFocus.onFocusIn` and `onFocusLeft` resolve group targets the same way.
`CellTooltip.tooltipTarget` uses `ownFocusTarget`, so group labels get the truncation tooltip.

Group keys live in a new pure `core/logic/group-navigation.ts`:

```ts
function nextGroupCell(active: ActiveCell, key: string, mods: KeyMods, plan: HeaderPlan,
                       shownIds: readonly string[], dims: GridDims):
  GroupPosition | GridPosition | typeof RESERVED | null;
```

It returns a position, not a focus: a `GroupPosition` (`groupId`, `originColumnId`) or a
`GridPosition`, which `GridFocus` turns into focus as it does for `nextCell`; `RESERVED` for a
key that is taken but moves nothing; `null` for a key left to `nextCell` or the browser.

- **Up** from a leaf header goes to the column's innermost group, which is the nearest group cell
  above it; with no group it does nothing, as today. Up from a group goes to its parent, keeping
  the origin column; at depth 1 it does nothing.
- **Down** from a group goes to the child group that spans the origin column, else to the origin
  column's leaf header. Down from a leaf header goes to the first data row, as today.
- **Left and Right** on a group row go to the previous or next group cell of that row, skipping
  spacers; at the row's edge they do nothing. In right-to-left they are mirrored (`dims.rtl`), as
  in `nextCell`. The origin column becomes the new cell's first column.
- **Home and End** go to the first and last group cell of the current row.
- **Ctrl+Home**, from any cell, goes to the top-left header cell: the header row 1 group cell over
  the first shown column, or that column's leaf header when header row 1 has a spacer there.
  `GridFocus` handles it before `nextCell`, because it depends on the header plan.
- **Ctrl+End** from a group cell goes to the last cell of the last data row, as from any cell.
- **PageUp and PageDown** on a group cell do nothing; from a data row they never enter the header,
  as today.
- **Tab and Shift+Tab** leave the grid, as from any cell.
- **Enter** on a group cell toggles it when collapse applies (PR 2); otherwise nothing. The menu
  keys, Ctrl+Enter, F2 and the move keys do nothing on a group cell (D10).
- **Pointer:** a focused element inside `[data-wj-grid-group]` becomes a `GroupFocus`, keeping the
  current origin column when the fragment spans it, else taking the fragment's first column.
- **Roving tabindex:** a group cell has `tabindex="0"` when it is the active fragment, else `-1`.

**Recovery.** The `linkedSignal` behind `GridFocus.current` adds the header plan to its source,
and its computation dispatches on `kind`: a `CellFocus` goes through `recoverFocus` as today; a
`GroupFocus` goes through `recoverGroupFocus` in `group-navigation.ts`:

- if a fragment of the group spans the origin column, focus stays;
- else, if the group still has a fragment (the origin column was moved out or hidden), focus goes
  to the group's first fragment, and its first column becomes the origin;
- else, focus goes to the origin column's leaf header, or, if that column is hidden, through
  today's recovery for a hidden column.

### 7. ARIA

- Header rows: `aria-rowindex` 1..H from the top; data row `i` (from 0) has `aria-rowindex`
  `H + i + 1`; `aria-rowcount` is the data row count plus H.
- Group cells: `role="columnheader"`, `aria-colindex` of the first shown column, `aria-colspan`
  of the shown columns they span. `aria-colcount` keeps counting shown columns (design 259), so
  it does not change when groups are added. No `aria-sort`, no `aria-haspopup`.
- Spacers: `aria-hidden="true"`, no role.
- PR 2: `aria-expanded` on every fragment of a group to which collapse applies, all with the same
  value; none on any other group.
- Toggling announces, once, through `GridAnnouncer`, with the texts of PR 2's table.
- The leaf headers' attributes are unchanged, except `aria-rowindex`, which becomes H.

### 8. The label that stays in view

Unpinned group cells use `overflow: clip` instead of `hidden`, so that they are not scroll
containers, and their label is `position: sticky` with `inset-inline-start` equal to
`pinLayout().start`, the width of the stuck start side. The label slides inside its fragment
while the fragment is partly out of view, in both text directions, with no JavaScript. Stuck
fragments do not scroll, so their label is not sticky. The label carries the `header-text`
class, so `CellTooltip` measures it for truncation with no group-specific code.

As built (PR 1): the start inset is the internal custom property
`--wj-grid-pin-start-internal`, bound on the table from `pinLayout().start`. Group cells draw a
block-end and an inline-end border in `--wj-grid-group-header-border-color`. A stuck header
cell, leaf or group, takes `background: inherit` from its row, so a stuck fragment shows the
group row background with no rule of its own.

### 9. Screen-reader check (D8, PR 1)

On the demo, with NVDA and JAWS on Chrome and VoiceOver on Safari (macOS), record what is read
when: moving from a data cell to its column header and to the group above; moving along a group
row; meeting the two fragments of a split group; meeting a leaf header under a spacer; and, in
PR 2, toggling a group. The results go into this design before PR 1 merges. If a split group is
read in a way a user cannot tell apart from two different groups, D8 adds the "part n of m"
description. Known limits that the grid cannot fix are documented in the README.

Done in PR 1, for the accessibility tree only: see the
[screen-reader spike](../analysis/spikes/wj-grid-264-screen-readers/README.md). D8 is decided
there. The manual pass with each screen reader is still to be done by a person.

### 10. Interaction with other features

| Feature | Effect |
| --- | --- |
| Sorting (#260) | Unchanged; group cells do not sort. Collapse leaves the sort alone, as hiding does. |
| Resizing (#261) | Unchanged for leaf headers; a resize redistributes widths through the solver (D1). Group cells have no handle (#448). Fit to content measures `[data-wj-grid-cell]` only, so it never measures a group cell (D11). |
| Moving (#262) | Unchanged; a column can leave its group and the group splits (CUJ 3). Move mode stops at the grid's edges and pin sides, never at a group's. |
| Visibility, chooser (#262) | Hidden columns are left out of the header plan. PR 2 adds a "collapsed" reason in the chooser (D5). |
| Pinning (#263) | Groups split at chosen pin sides (D7). PR 0b renames pin "groups" to pin sides. |
| Header menu (#265) | Leaf headers unchanged; group cells have no menu (#449). |
| Phone layout (#259) | `hideBelow` hides columns before the header plan runs, so groups shrink or vanish with them (CUJ 7). Whether collapse applies does not depend on `hideBelow` (D5). |
| Tooltip | Group labels use the existing truncation tooltip, through `ownFocusTarget` (§ 6). |
| Grid state (#266) | `openColumnGroups` is the value #266 will store. A renamed group id loses its saved state (TSDoc, PR 2). |

### 11. Invariants added to `client/projects/wj-grid/src/README.md`

- `order`, `visibility`, `pinning` and `widths` hold leaf column ids only; groups never appear in
  them.
- Moving never changes a column's group; only `columns` does.
- The header plan and the widths are derived from data only, never from the DOM.
- Data row indices do not depend on the number of header rows.
- A group with no shown column is not drawn.
- A group cell never triggers a column feature (sort, resize, move, menu, drag), and carries no
  `data-wj-grid-cell` (D11).
- `GridFocus` is the only writer of focus state, for group cells too.
- PR 2: collapse never writes `visibility`; `openColumnGroups` is written only by a user toggle,
  once per toggle.

## Risks

| Risk | Mitigation |
| --- | --- |
| The solver (D1) gives widths that differ from what the browser's flex gave: by design with mixed `flex` values or paddings (§ 4), by mistake elsewhere. | PR 0a lands it alone, behind characterization specs that pass before and after it, and checks alignment within 1 px against `develop` at three widths and two text sizes where both should agree. Only one column in the app uses `maxWidth` (the demo). |
| Screen readers read split or nested groups poorly. | The check of § 9 in PR 1, again in PR 2; D8 adds "part n of m" if needed; known limits documented. |
| Three header rows at 360 px with 200 % text leave little room for data. | The header height is computed (`H × headerHeight()`); the Verification Plan checks it, and a follow-up issue handles a failure. |
| A closed default surprises consumers who add `showWhen`. | TSDoc on `initiallyOpen` and `showWhen`; the dev warning for a declared collapsible group with no column shown when closed. |
| Follow-up issues (#447–#451) find that the header plan lacks something. | The header plan is pure and internal; extending it changes no public type. |
| A host resize now changes every cell's inline `flex`, so Angular rebinds styles on every rendered cell during a window resize or a resize drag. | The solver runs once per change of `contentWidthRem`; `solvedWidths` uses an element-wise `equal`, so unchanged widths rebind nothing. PR 0a measures a resize drag and a window resize at p95 against `develop`. |
| Group focus touches the focus layer, whose readers assume a row and a column. | `CellFocus` and `GroupFocus` are a union, so the type checker lists every reader; § 6 gives each one's behaviour, and `GridFocus` stays the only writer. |

## Alternatives Considered

### Public API: nested `children` inside `columns`

The shape AG Grid uses: a group is an entry of `columns` with its own `children`.

- Rejected by author: it changes the type of `columns`, which every consumer already writes. It
  breaks the preset recipe in the `WjGridColumn` TSDoc (`columns.map(...)` over a flat list), and
  every feature would need a flattening pass first. The flat input of D3 gives the same tree
  through `parent` and leaves `columns` as it is.

### Public API: groups that list their columns

A separate `columnGroups` input in which each group holds the ids of its columns.

- Rejected by author: a column can then be listed by two groups, which needs a warning and a
  rule for which one wins. With `columnGroup?` on the column, a column belongs to one group by
  construction.

### Public API: `group` and `openGroups`

- Rejected by author: phase 8 adds row grouping, where "group" on a column reads as "group rows
  by this column". `columnGroup` and `openColumnGroups` avoid the clash at no cost before the
  first release.

### Open state: methods and an event

`expandGroup(id)`, `collapseGroup(id)` and an `(groupToggled)` output.

- Rejected by author: it adds a second pattern next to the two-way models that already carry
  order, visibility, pinning and widths, and it would need its own hook for saved grid state
  (#266). The `openColumnGroups` model is the API, the event and the saved value in one.

### Open state: collapse writes `visibility`

Closing a group sets its "show when open" columns to hidden in `visibility`.

- Rejected by author: reopening the group could not tell a column the user hid from one the
  collapse hid, so it would show columns the user had hidden, or never show them again. Keeping
  collapse as its own reason in the shown set (D5) leaves the user's choice untouched.

### Open state: Reset columns keeps `openColumnGroups`

- Rejected by author: Reset columns already returns order, visibility and pinning to the
  declared state; keeping the open state would leave the header different from the declared grid
  after a reset, and the user has no other way back to the declared state.

### Open state: open by default

`initiallyOpen` defaulting to `true`, so that a new collapsible group shows its "show when open"
columns on first paint.

- Rejected by author: the closed state is the short form of the data, so a closed default keeps
  the first paint narrow, which matters most at 360 px, and it matches the reference behaviour
  the issue asks for. The cost, that adding `showWhen` hides some columns at once, is stated in
  the TSDoc and caught by a dev warning.

### Collapse: deferred to a follow-up issue

- Rejected by author: the roadmap's phase 2 entry names collapsible groups, and the column chooser
  and the shown set would need a second pass. The rules of D5 keep collapse small.

### Collapse: a parent group collapses its child groups

- Rejected by author: it needs a show condition on groups as well as on columns, and a rule for a
  child that is open inside a closed parent. Only the innermost group counts (Non-Goals).

### Collapse: a toggle that is disabled when collapse does not apply

`aria-disabled` on a group cell whose state would hide all its columns.

- Rejected by author: it adds a state screen readers announce differently, and a disabled control
  that the user cannot enable from the cell. Without `aria-expanded` the cell reads as a plain
  header, which is what it is in that state.

### Widths: measuring leaf headers

Render the leaf headers, measure them with `getBoundingClientRect` or a ResizeObserver, then
size the group cells from the measurements.

- Rejected by author: the group row is one frame behind every width change, so it lags during a
  resize drag; writing the group widths can change the layout that was measured, a feedback
  loop; and it cannot work once columns are virtualised (#267), because columns out of view have
  no element to measure.

### Widths: CSS grid tracks on every row

Every row is a CSS grid with the same `grid-template-columns`; a group cell uses
`grid-column: <first> / span <n>`.

- Rejected by author: an `fr` track has no maximum, so `flex` with `maxWidth` still needs the
  solver, and the grid then has two layout systems for one result. The solver also gives column
  offsets as data, which column virtualisation (#267) needs.

### Widths: CSS subgrid

One grid on the table, with rows as subgrids.

- Rejected by author: body rows are `position: absolute` with a `translateY` for virtual
  scrolling, and an absolutely positioned box has no parent grid, so `subgrid` falls back to
  `none` in the body. An item of a one-row subgrid also cannot span other rows.

### Widths: the solver only for grids with groups

Keep today's flex values for grids without groups and run the solver only when `columnGroups`
is not empty.

- Rejected by author: the grid would have two layout paths, each needing its own specs and
  checks, and adding the first group to a grid would change the widths of every column. One path
  for every grid is checked once, in PR 0a.

### Header layout: chains aligned at the bottom

Every column's innermost group sits directly above its leaf header; spacers go at the top.

- Rejected by author: a group that holds both direct columns and subgroups would be at one depth
  above its direct columns and another above its subgroups, so it would be drawn in two rows.
  Placing a group at its depth (D12) draws each group in one row.

### Header layout: two rowgroups, group rows scroll away

Only the leaf row is sticky; group rows scroll with the data.

- Rejected by author: the group labels leave the screen exactly when the user reads data far
  below them, which is when the labels help. The height of a sticky header is checked instead.

### Header addressing: negative row numbers

Group rows get logical rows -1, -2, …, and the existing `row` field stays a number.

- Rejected by author: every `row === 0` check would silently include or exclude group rows, and
  nothing in the type system would show which.

### Header addressing: header rows in front of the data rows

Rows 0..H-1 are header rows and data row `i` becomes `H + i`.

- Rejected by author: data row indices would change whenever the number of header rows changes
  (a level hidden by `hideBelow`, a group declared later), so the active data cell would move
  during a resize.

### Header addressing: a union with a `level` and a header sub-union

`{ kind: 'header', level, target: column | group fragment, originColumnId }` or
`{ kind: 'cell', row, columnId }`.

- Rejected by author after the review: it drops `rowKey` and the column index, which focus
  recovery after a sort and every index-based focus function need, and it changes all of them in a
  PR that promises no behaviour change. Addressing a fragment by ordinal also moves focus when a
  split changes the ordinals. D2 keeps the leaf header as a cell and addresses a group by id and
  origin column.

### Header addressing: a `level` field on the current `ActiveCell`

Keep `{ row, column, … }` and add `level`, with row 0 for every header row.

- Rejected by author: every existing `row === 0` check would keep matching group cells, so a
  forgotten check would let Enter sort a column from a group cell. D2 makes that mistake a type
  error.

### Leaf header as a real spanning cell

The leaf header of a column under a spacer is placed in row 1 and spans down with
`aria-rowspan`.

- Rejected by author: the leaf header would no longer be in the leaf row, so every feature that
  finds a column's header in that row (sort, resize, move, menu, Fit to content) would need a
  second lookup; `aria-rowspan` on `columnheader` is read inconsistently by screen readers; and a
  header cell would belong to a row other than the one its focus logic uses.

### Empty group cells instead of spacers

Draw an empty `columnheader` above columns without a group at that depth.

- Rejected by author: screen readers would read empty column headers, and the grid would have
  cells that take focus but mean nothing.

### Pin split by the side that is actually stuck

A group is split at a pin boundary only while that side is stuck, and joins again while the side
is paused.

- Rejected by author: crossing the pause threshold would join and split group cells and recreate
  their elements, which a screen reader can re-read, and a window resizing around the threshold
  would redraw the header at every crossing.

### Group cells that answer column features

Enter on a group sorts by its first column, a drag on a group moves all its columns, a handle
resizes them.

- Rejected by author for #264: each of these is a feature with its own design questions (#447,
  #448, #449). Until they land, a group cell that does nothing is safer than one that acts on a
  column the user did not pick (D10).

### One issue with everything

Deliver static groups, collapse, group moves, group resizing, the header menu on groups, the
chooser tree and custom group headers in #264.

- Rejected by author: the change would be too large to review, and every follow-up feature
  depends on the header plan and the focus model, which are best reviewed on their own.

## Detailed Implementation Plan

Paths are relative to `client/projects/wj-grid/src/` unless they start with `client/` or `docs/`;
`src/README.md` is `client/projects/wj-grid/src/README.md`. Every PR is a branch off `develop`
named `264-<slug>` and merges into `develop`; commit messages start with `#264`.

Every PR keeps these passing, run from `client/`:

- `ng test wj-grid`, `ng lint wj-grid`, `npm run build:grid`, then `npm run lint` and `npm test`;
- `npm run api:grid`, then `git diff --exit-code projects/wj-grid/etc/wj-grid.api.md`, which must
  show nothing in PR 0a and PR 0b and only additions in PR 1 and PR 2;
- the large-row scroll check of `src/README.md` (three runs before and after; the median dropped
  count after is not higher), with the p95 frame time reported next to it.

No file grows past 400 lines (`CODING_STANDARDS.md` line 153); a change that would do so splits
the file first, in its own commit.

### PR 0a: widths from a pure solver

Commits, in order: the shown set moved out of `column-model.ts` (412 lines today), so the solver
wiring does not grow it; the characterization specs, passing on `develop`; the solver and its
wiring, with the inline-style assertions it changes.

**Acceptance:**
- the characterization specs assert geometry only (each cell's offset and width from
  `getBoundingClientRect`), and pass unchanged before and after the solver commit;
- every other spec passes, except assertions of inline `flex`, `min-width` and `max-width`, which
  the solver commit updates and the PR lists;
- every cell of the demo lines up with `develop` within 1 px where its flexible columns share one
  `flex` and one padding, and follows the `flex` ratios exactly elsewhere (§ 4), at 360, 840 and
  1280 px, pinned and
  unpinned, LTR and RTL, 100 % and 200 % text, in Chrome, Firefox and Safari;
- first paint: before the first measure the grid renders today's flex values, and the frame
  after the first measure has no cell more than 1 px from `develop`;
- the scroll check passes, and a resize drag has a p95 frame time within 10 % of `develop`;
- the API report is unchanged.

| File | Change and reason |
| --- | --- |
| `core/logic/shown-columns.ts`, `.spec.ts` (new) | `hiddenReasons(columns, alwaysShown, visibility, widthRem): ReadonlyMap<string, HiddenReason>` with `HiddenReason = 'space' \| 'user'` (always-shown, then `hideBelow`, then `visibility`, D5), `sameReasons` for the `equal` guard, and `shownColumns(columns, order, hidden)`. Two functions rather than one, because the reasons change with the width and the order with a move: each has its own computed. Moved from `column-model.ts`, not changed. |
| `grid/column-model.ts` | Call `hiddenReasons` and `shownColumns`; keep the `equal` guard on the hidden ids and reasons (`sameReasons`), so a width change that hides nothing does not recompute the layout. `sizeOf` returns `flex: 0 0 <w>rem` from `solvedWidths`; `Infinity` keeps today's values (§ 4). Expose `solvedWidths` and `contentWidthRem` on `ColumnReads`. |
| `core/contracts/column-commands.ts` | `ColumnReads` gains `contentWidthRem` and `solvedWidths`. |
| `core/logic/column-widths.ts`, `.spec.ts` (new) | `columnWidths(columns: readonly ColumnSizing[], contentWidthRem: number): readonly number[]`, with `ColumnSizing { grow, basisRem, minRem, maxRem }`: freezing and rounding of § 4; `sizingOf(column, fixedWidth)` for the mapping table; `sameWidths` for the `equal` guard. Specs: one per row of the mapping table, min and max freezing, fractions, the rounding rule, a total below the minimums, and `Infinity`. |
| `grid/column-layout.ts` (new) | `ColumnLayout`, `ColumnSize` and `sameLayout`, moved from `column-model.ts` so the solver wiring keeps it under 400 lines. |
| `core/logic/resolve-column.ts` | Expose the grow factor and basis as numbers next to the `flex` string, so the solver does not parse CSS. |
| `grid/wj-grid.ts` | Read `contentBoxSize` from the existing host ResizeObserver into a `contentWidth` signal (px) passed to `ColumnModel`, which turns it into `contentWidthRem`; the border box keeps driving `widthRem` and `hideBelow`. |
| `features/resizing/resize-widths.ts`, `core/contracts/resizing-port.ts` | `currentWidth` reads `solvedWidths` instead of `getBoundingClientRect` (§ 4); the port picks `solvedWidths`. |
| `grid/wj-grid-widths.spec.ts` (new) | The characterization specs: flexible, fixed, `minWidth`, `maxWidth`, resized, pinned and hidden columns, at three host widths and in RTL; a new file, as `wj-grid-columns.spec.ts` is near 400 lines. The solver commit adds one spec of exact ratios (§ 4). |
| `client/projects/rota/src/app/dev/patterns/grid-measure.ts`, `.spec.ts` | `generate` gains a `flexible` variant (`flex` 1 and 2, a `minWidth`, a `maxWidth`, a fixed width, a pinned column) next to today's all-`width: 8` set; a new `cellOffsets(host)` reports each header cell's offset and width against its body column; `p95` already exists. |
| `client/projects/rota/src/app/dev/patterns/patterns.ts`, `patterns.html` | Reuse the existing grid sample (lines 203-262), which already has `flex` 2, `minWidth`, `maxWidth`, fixed widths and pins, and add a switch to the flexible measure set. |
| `client/projects/rota/public/i18n/en.json`, `it.json` | Labels of the new demo switch. |
| `docs/analysis/spikes/wj-grid-264-widths/README.md` (new) | The measurements of this PR against `develop`, following the layout of `spikes/wj-grid-base`. |
| `client/projects/wj-grid/README.md`, `src/README.md` | Columns get fixed rem widths from the solver; the p95 frame time is reported next to the scroll check. |

### PR 0b: groundwork, no behaviour change

**Acceptance:** every existing spec passes unchanged, except: the renamed symbols and titles in
`pin-layout.spec.ts`, `wj-grid-dragging.spec.ts`, `wj-grid-moving.spec.ts`,
`wj-grid-pinning.spec.ts` and `wj-grid-column-chooser.spec.ts`; and `wj-grid.spec.ts` lines
288-308, which assert that the ResizeObserver watches `div.header` and now name the wrapper. The
public API is unchanged: the API report gains only the two protected template members
`headerRowCount` and `headerBlockHeight`. The ARIA tree differs only by the new `rowgroup` around
the header row.

| File | Change and reason |
| --- | --- |
| `core/logic/pin-layout.ts`, `.spec.ts` | Rename `pinGroups` to `pinSideOrder`, `groupOf` to `pinSideOf`, the private `groupKey` to `sideKey`, and "stuck group" to "stuck side" in comments. `pinSideOf` does not collide with the local `sideOf` in `column-chooser-state.ts`. |
| `features/column-chooser/column-chooser-state.ts`, `wj-grid-column-chooser.ts`, `.spec.ts`, `README.md` | Follow the rename; `ChooserRow.groupStart` and `groupEnd` become `sideStart` and `sideEnd`, `shownGroupOf` becomes `shownSideOf`; "pin group" becomes "pin side" in comments, the README and spec titles. |
| `features/reordering/column-drag.ts`, `column-press.ts`, `move-mode.ts`, `README.md` | "pin group" and "stuck group" become "pin side" and "stuck side" in comments. |
| `grid/column-model.ts`, `grid/wj-grid.scss` | The same vocabulary in comments (`column-model.ts` line 42, `wj-grid.scss` line 346). |
| `grid/wj-grid-dragging.spec.ts`, `wj-grid-moving.spec.ts`, `wj-grid-pinning.spec.ts` | Spec titles say "pin side". |
| `client/projects/wj-grid/CODING_STANDARDS.md` | Line 212: "pin group" becomes "pin side". |
| `grid/grid-view.ts`, `.spec.ts` | A `headerRowCount` signal, fixed at 1; `headerBlockHeight = headerRowCount × headerHeight()`. |
| `grid/wj-grid.ts` | The host binding `scroll-padding-top` (line 123) and `pageRows` use `headerBlockHeight`; `ariaRowCount` uses `headerRowCount`; the ResizeObserver watches the header wrapper instead of `div.header`. |
| `grid/wj-grid.html`, `wj-grid.scss` | Wrap the header row in a sticky `role="rowgroup"` (`.header-rows`); the row stops being sticky and keeps its `--wj-grid-row-height`; the data `aria-rowindex` uses `headerRowCount`. `data-row` attributes do not change. |
| `grid/wj-grid.spec.ts` | Lines 288-308 name the wrapper. |
| `features/pinning/README.md`, `src/README.md` | The pin side vocabulary; the header `rowgroup`. |

### PR 1: static groups

**Acceptance:**
- every spec listed below passes, and `column-groups.spec.ts` and `group-navigation.spec.ts` have
  one spec per bullet of § 3 and § 6;
- a keyboard-only run of CUJ 1 to 4 on the demo, in Chrome, reaches every group cell and returns
  to the origin column with Down, with no step needing a pointer;
- the screen-reader check of § 9 recorded and D8 decided;
- a grid without groups passes every PR 0a and PR 0b spec;
- the API report changes by additions only.

| File | Change and reason |
| --- | --- |
| `core/model/wj-grid-column-group.ts` (new) | `WjGridColumnGroup { id, header, parent? }` with TSDoc: ids are their own namespace, `parent` builds the tree. |
| `core/model/wj-grid-column.ts` | Add `columnGroup?: string` with TSDoc; add it to the list of keys that are not safe as grid-wide defaults. |
| `public-api.ts` | Export `WjGridColumnGroup`. |
| `client/projects/wj-grid/etc/wj-grid.api.md` | Regenerated by `npm run api:grid`; additions only. |
| `core/logic/column-groups.ts`, `.spec.ts` (new) | `headerPlan` of § 3. Specs: no groups (H = 1), one level, two levels, a group with direct columns and a subgroup (one cell in its row), a split by move, a split by pin side, a spacer split by pin side, all columns of a group hidden, a depth with no shown column, unknown groups and parents, a cycle cut at the first repeated id. |
| `grid/dev-warnings.ts`, `.spec.ts` | `DevWarningInputs` gains `columnGroups`; `warnOfBadColumnGroups(inputs, warnOnce)` is called from `warnOfBadInputs`, with one spec per warning of § 2. |
| `core/contracts/column-commands.ts` | `ColumnReads` gains `headerPlan`. |
| `grid/column-model.ts` | Hold `columnGroups`; expose `headerPlan` from the shown columns, their chosen sides and the groups; H is 1 while `contentWidthRem` is `Infinity` (§ 4). |
| `grid/wj-grid.ts` | Add the `columnGroups` input and pass it to `ColumnModel` and the dev warnings; `GridViewInputs` gains `headerPlan` and `pinLayout`; add `ownFocusTarget` and `groupCellAt` (§ 6) and pass them to the focus, tooltip and key router ports; `tabIndexOf` and `activeAt` follow § 6. |
| `grid/grid-view.ts`, `.spec.ts` | Takes `headerPlan`, `pinLayout` and `solvedWidths`; exposes `groupRows` (each cell with its column index, span, width and `FragmentPin`) and `activeFragmentKey`. `headerRowCount` becomes `headerPlan().rowCount`; the group cell width is the sum of its span; the inset of stuck fragments from `pinLayout`; `rendered` treats a `GroupFocus` as the header. |
| `core/logic/pin-layout.ts`, `.spec.ts` | `fragmentPin(first, last, layout)`: the inset and `pin-edge` of a stuck fragment, with `side: WjGridPin`. |
| `grid/wj-grid.html`, `wj-grid.scss` | Render group rows inside `.header-rows` (`role="row"`, `aria-rowindex`, `--wj-grid-row-height`); group cells as `role="columnheader"` with `aria-colindex`, `aria-colspan` and `data-wj-grid-group` (the fragment key), tracked by fragment key; spacers with `aria-hidden`; the sticky label of § 8; the focus ring with `--wj-grid-focus-ring-color`. |
| `core/styles/_tokens.scss` | As built, the Material theme needs no entry, because each token falls back to its header token: `--wj-grid-group-header-background` (falls back to `--wj-grid-header-background`), `--wj-grid-group-header-border-color` (falls back to `--wj-grid-header-border-color`), `--wj-grid-group-header-font-weight` (falls back to `--wj-grid-header-font-weight`). |
| `core/logic/grid-navigation.ts`, `.spec.ts` | `ActiveCell` becomes `CellFocus \| GroupFocus` (§ 6); `nextCell` and `recoverFocus` keep `GridPosition` and take or return `CellFocus`. |
| `core/logic/group-navigation.ts`, `.spec.ts` (new) | `nextGroupCell` and `recoverGroupFocus` of § 6. Specs for each key at every depth, LTR and RTL, with spacers and split groups, and each recovery case. |
| `core/contracts/focus-commands.ts` | `activateGroup(groupId, originColumnId, options?)`. |
| `core/contracts/focus-port.ts` | `columnModel` picks `headerPlan`; add `ownFocusTarget` and `groupCellAt`. |
| `core/contracts/tooltip-port.ts` | Add `ownFocusTarget`. |
| `features/focus/grid-focus.ts`, `.spec.ts` | The `linkedSignal` source adds the header plan and dispatches recovery on `kind`; `onKey` calls `nextGroupCell` and handles Ctrl+Home; `onFocusIn`, `onFocusLeft`, `sync`, `focusActiveCell` and `openActiveCell` resolve a `GroupFocus` through `group-navigation.ts` and `groupCellAt`; `activateGroup`. |
| `grid/key-router.ts`, `.spec.ts` | `KeyRouterDeps` gains `ownFocusTarget`; `route` accepts a group cell as the target; column feature keys on a group do nothing (D10). |
| `features/sorting/grid-sorting.ts`, `.spec.ts`; `features/header-menu/header-menu-state.ts`; `features/resizing/resize-mode.ts` | Narrow on `kind === 'cell'` before reading `row` and `column`. |
| `features/column-chooser/column-chooser-state.ts` | On close, a `GroupFocus` returns focus through `groupCellAt`. |
| `grid/wj-grid-groups.spec.ts` | A press on a group cell confirms move mode and resize mode (D10): as built, in the component spec, with a real press, rather than in the feature specs. |
| `features/tooltip/cell-tooltip.ts` | `tooltipTarget` uses `ownFocusTarget`; measure the sticky label of a group cell for truncation. |
| `grid/testing/grid-dom.ts` | Add `groupCell(name)` and `headerRow(index)`. `headerCell(name)` selects `[data-wj-grid-cell][role=columnheader]`, so it finds leaf headers only. |
| `grid/wj-grid-groups.spec.ts` (new) | As built, the fixtures live in the spec itself. Component specs for CUJ 1–4 and 7: ARIA of group rows, cells and spacers; splits by move and pin; focus moves and recovery; every column feature key and every pointer gesture (sort click, drag, resize handle, move mode) on a group cell doing nothing. |
| `client/projects/rota/src/app/dev/patterns/patterns.ts`, `patterns.html` | Add groups to the existing sample: two levels, a column without a group, a split group and a pinned fragment. |
| `client/projects/rota/public/i18n/en.json`, `it.json` | The group headers of the demo. |
| `docs/analysis/spikes/wj-grid-264-screen-readers/README.md` (new) | The check of § 9 and the D8 outcome. |
| `features/column-chooser/README.md`, `features/reordering/README.md`, `features/pinning/README.md`, `features/focus/README.md` | How each feature treats groups (§ 10); the group focus variant. |
| `src/README.md`, `grid/README.md`, `core/README.md`, `client/projects/wj-grid/README.md` | The header plan, the invariants of § 11, the new files, a usage section. |
| `docs/analysis/10-wj-grid.md` | Phase 2: mark static groups done. |

### PR 2: collapsible groups

**Acceptance:** CUJ 5 and 6 pass as component specs; a toggle changes the shown columns and
`aria-colcount` and announces once; focus stays on the group; `openColumnGroups` is never written
on load and is written once per toggle; Reset columns is enabled when only `openColumnGroups` has
a key; the keyboard-only run of CUJ 5 and the screen-reader check of the toggle pass.

| File | Change and reason |
| --- | --- |
| `core/model/wj-grid-column-group.ts` | Add `initiallyOpen?` (default `false`) with TSDoc: first paint, and a renamed group id loses its saved open state. |
| `core/model/wj-grid-column.ts` | Add `showWhen?: 'open' \| 'closed' \| 'always'` (default `'always'`); not safe as a grid-wide default. |
| `client/projects/wj-grid/etc/wj-grid.api.md` | Regenerated; additions only. |
| `core/logic/shown-columns.ts`, `.spec.ts` | The `'collapsed'` reason after `visibility` (D5). `collapseApplies(group, members, reasons)` per the Terms. Specs for CUJ 6, the symmetric case (nothing shown when open), the always-shown column, and a `hideBelow` that does not change whether collapse applies. |
| `core/logic/column-groups.ts`, `.spec.ts` | `HeaderPlanInput.expanded`; each group cell carries `expanded` (§ 3). |
| `grid/column-model.ts` | Hold `openColumnGroups`; feed it to the shown set; `resetColumns` clears it (D4). |
| `grid/wj-grid.ts` | Add the `openColumnGroups` two-way model; register the collapsing feature. |
| `grid/dev-warnings.ts`, `.spec.ts` | The two PR 2 warnings of § 2. |
| `features/collapsing/group-collapsing.ts`, `.spec.ts`, `README.md` (new); `core/contracts/collapsing-port.ts` (new) | `GroupCollapsing`, following design 402: a `KeyHandler` for Enter on a group cell, and `toggle(groupId)`, which writes `openColumnGroups` once, keeps focus on the group, and announces. `CollapsingPort` gives it the column model, focus and the announcer. |
| `grid/key-router.ts`, `key-router.spec.ts`, `ports.spec.ts` | `KeyRouterDeps` gains `collapsing`, placed before `sorting` in `handlers`; `CollapsingPort` holds no writable signal. |
| `grid/wj-grid.html`, `wj-grid.scss` | `aria-expanded` from `expanded`; a toggle glyph inside the group cell, built like the menu glyph: an `aria-hidden` span with `data-wj-grid-no-sort` and its own click handler, so the group cell stays the only focusable element. As built, the glyph is a plus when closed and a minus when open, the same in both writing directions (a chevron would need mirroring), in the menu glyph's color. |
| `grid/wj-grid-groups.scss` (new) | As built, the group-row rules move out of `wj-grid.scss` into their own stylesheet, in the same `wj-grid` layer: with the toggle, `wj-grid.scss` passed the 8 kB component style budget. |
| (no token) | As built, no `--wj-grid-group-toggle-size` token: the toggle takes the menu glyph's color and a fixed 1.5 rem box, so the theme needs no entry. A size token can be added when a consumer asks. |
| `grid/grid-view.ts`, `.spec.ts` | `anyCollapsible()`; `headerHeight()` uses `anyMenu() \|\| anyCollapsible()` (§ 5). |
| `core/i18n/wj-grid-texts.ts`, `wj-grid-intl.ts`, `wj-grid-intl.spec.ts` | `groupExpanded(group, shownCount)` and `groupCollapsed(group, shownCount)`, built with `Intl.PluralRules` ("1 column", "3 columns"), and `chooserHiddenByCollapse`, English and Italian. |
| `features/column-chooser/column-chooser-state.ts`, `wj-grid-column-chooser.ts`, `wj-grid-column-chooser.spec.ts`, `README.md` | `ChooserRow['reason']` gains `'collapsed'`, shown with `chooserHiddenByCollapse`; it works like `'space'`: the checkbox shows and writes `visibility`, the reason explains why the column is not shown. `chooserCanReset` also checks `openColumnGroups`. |
| `grid/wj-grid-groups.spec.ts` | CUJ 5 and 6: load with empty `openColumnGroups`, toggle by key and by click, single write, announcement, `aria-expanded`, Reset columns. |
| `client/projects/rota/src/app/dev/patterns/patterns.ts`, `patterns.html`, `client/projects/rota/public/i18n/en.json`, `it.json` | As built, the sample's "Review" group is collapsible (Active always, Notes when open), and the page shows `openColumnGroups`. |
| `src/README.md`, `features/README.md`, `client/projects/wj-grid/README.md` | Collapse rules, the PR 2 invariants, and `collapsing` in the handler list. |
| `docs/analysis/10-wj-grid.md` | Phase 2: mark column groups (#264) done. |

## Verification Plan

- **Unit specs:** each pure function (`column-widths`, `shown-columns`, `column-groups`,
  `grid-navigation`, `group-navigation`) has at least one spec per rule listed for it in § 3, § 4
  and § 6 and in the Terms; the PR description maps each rule to its spec title.
- **Component specs:** CUJ 1 to 7 in `wj-grid-groups.spec.ts`; the PR 0a and PR 0b specs pass at
  every later PR (Goal 7).
- **API report:** `npm run api:grid` and `git diff --exit-code` as in the Detailed Implementation
  Plan.
- **Performance:** the scroll check of `src/README.md` (median dropped count not higher) with the
  p95 frame time, and a resize drag within 10 % of `develop` at p95, recorded in each PR.
- **Accessibility:** the screen-reader check of § 9 in PR 1 and PR 2. Keyboard-only runs use one
  set: CUJ 1 to 4 in PR 1, CUJ 5 and 6 in PR 2. A run passes when every step is done by keyboard
  and the focus ring is visible at every step. Forced colours and dark theme on the demo.
- **Layout:** the demo at 360, 840 and 1280 px, LTR and RTL, 100 % and 200 % text, every group
  cell within 1 px of its columns, measured with `cellOffsets`.
- **Header height:** at 360 px with 200 % text and three header rows, the header takes at most
  half of the grid's height on the demo; if not, open a follow-up issue (Non-Goals).
- **Sonar:** quality gate of the PR and of `develop` checked before each merge.
