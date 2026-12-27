# wj-grid #263: column pinning

- **Author:** Wojciech Jablonski
- **Status:** Implemented
- **Later changes:** the pin items are `features/pinning/pin-menu-items.ts` and `MenuState` is
  `HeaderMenuState` ([design 402](./wj-grid-402-internal-architecture.md)).
- **Date:** 2026-11-20
- **Issue:** [#263](https://github.com/wojciechjablonski96/wj-grid/issues/263)

---

## Overview

`wj-grid` (`projects/wj-grid`, roadmap in
[`docs/analysis/10-wj-grid.md`](../analysis/10-wj-grid.md)) is a virtual, keyboard-navigable
WAI-ARIA grid. Phase 2 has delivered sorting (#260), resizing (#261), the header menu (#265) and
column order, visibility and the column chooser (#262). On a wide table the person using the grid
scrolls sideways and loses the column that says which row they are on (a name, a date). The
roadmap's phase 2 lists "Pinning left and right" for this.

This design lets a column stay in view at the start or the end of the grid while the others
scroll under it. It adds:

- **A column option and a two-way model**, like `visible` and `visibility`: `pinned: 'start' |
  'end'` declares a column pinned; `pinning`, a sparse record `{ [id]: 'start' | 'end' | 'none' }`,
  holds the user's choices. Sides are logical, so they mirror in right-to-left. The app persists
  the model; the grid never writes it on load.
- **An opt-in switch**, `pinColumns: true` on the grid, for the user to pin and unpin. Without it a
  declared `pinned` still applies, and the user cannot change it.
- **Pin groups:** the grid shows the columns pinned to the start, then the unpinned ones, then
  those pinned to the end, each group in the effective `order`. `order` stays one list; `pinning`
  only groups. Unpinning puts a column back at its place in `order`.
- **Moves stay inside the group.** Move mode, mouse drag and the chooser's Move up and Move down
  never change pinning; they stop at the edges of the column's group.
- **Pin items in the header menu:** Pin left, Pin right (radio items, the current side checked)
  and Unpin. Labels are physical, the model logical.
- **A width rule for narrow grids (WCAG 1.4.10):** when the pinned columns would take more than
  half of the grid's width, pinning pauses for a whole side, without writing the model, and comes
  back when the grid is wide enough, as `hideBelow` does. The menu shows why it cannot pin.
- **CSS only for the layout:** pinned cells are `position: sticky` in the same rows, with a fixed
  width and offsets computed in rem. No second viewport, no scroll synchronisation, no new
  dependency.

### Delivery

One design, three PRs, in this order. Each PR leaves the grid usable and documented.

| PR   | Content                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR 1 | Model and layout: the `pinned` option, the `pinning` model, `pinColumns`, the pure `column-pinning.ts` (effective sides, groups, the pause rule, offsets) with table specs, sticky cells with opaque backgrounds and the edge line, `scroll-padding-inline`, focus reveal, group-aware move mode and chooser moves, Reset columns clearing `pinning`, the README contract and the roadmap edit. Mouse drag is off while a side is pinned (§ 8). |
| PR 2 | The menu's pin group: Pin left, Pin right, Unpin, the disabled state with its hint, announcements, the chooser's "Pinned left/right" text, the new text keys. This is the first PR in which a user can pin.                                                                                                                                                                                                                                 |
| PR 3 | Mouse drag with pinned columns: header bounds per group, the drop line over a sticky group, edge auto-scroll at the inner edges of the pinned areas. It removes the guard of PR 1 and may ship after #263 is closed.                                                                                                                                                                                                                        |

### Terms

- **Effective order, shown column, declared column, always-shown column, move mode, chooser,
  header menu:** as in [#262](./wj-grid-262-column-reorder.md#terms).
- **Side:** where a column is pinned: `start`, `end` or `none`. Start is the left in
  left-to-right and the right in right-to-left.
- **Declared side:** the column's `pinned`, else `none`.
- **Chosen side:** the column's entry in `pinning` when the grid has `pinColumns`, else its
  declared side.
- **Pin group, group:** the shown columns with the same chosen side. The display order is the
  start group, the unpinned group, then the end group.
- **Pinned width:** the fixed width of a pinned column, in rem: its resized width, else `width`,
  else `minWidth`, else `DEFAULT_MIN_WIDTH`. It is the width `tableMinWidth` already counts for
  each column (`wj-grid.ts:622-629`).
- **Paused side:** a side whose columns keep their group and place but do not stick, because the
  grid is too narrow (§ 5). A paused column is laid out like an unpinned one.
- **Stuck column:** a pinned column of a side that is not paused.

## The Problem

### For people using the grid

- On a 1280 px screen with twelve columns the user scrolls to Notes and no longer sees whose row
  it is. Screen reader users hear the row header, sighted users do not see it.
- Moving the column to the start (#262) does not help: it scrolls away like the others.
- Pinning that ignores the screen width makes things worse on a phone: two pinned columns of
  8 rem fill a 360 px grid, and the other columns scroll in a slit, or not at all (WCAG 1.4.10).

### In the code

- Every cell of a row is a flex item in one row (`wj-grid.scss:39-80`); rows are absolutely
  positioned in `.sizer` with a static transform. Nothing stays put sideways except the header,
  which is sticky on the block axis only.
- The display order is a single chain: `effectiveIds` → `displayOrder` (pending move) →
  `shownColumns` (hidden ids dropped) → `resolved` (`wj-grid.ts:408-445`). Grouping must happen
  in this chain, once, so that `aria-colindex`, focus, the DOM order and the visual order agree.
- `move`, `shownStep`, `shownEdge`, `listStep` and `dropTarget` (`column-order.ts`) count every
  shown or declared column; they know nothing of groups.
- Focus reveal uses `scrollIntoView({ inline: 'nearest' })` (`wj-grid.ts:~1296`): with sticky
  columns it would leave a cell under them unless the scroll port knows their width.

## Goals

1. A column declared `pinned` stays at its side while the grid scrolls sideways, in the header
   and in every rendered row, in both directions of text.
2. With `pinColumns`, the user pins and unpins from the header menu, by keyboard, pointer and
   touch, and the grid writes `pinning` once per choice.
3. The DOM order, the visual order and `aria-colindex` stay the same order (WCAG 1.3.2, 2.4.3).
4. Unpinning puts the column back where `order` says; pinning never writes `order`.
5. Moves never change pinning and never leave the group; at its edge they say so, as at the
   grid's edge today.
6. A focused cell or header is never left under a pinned column (WCAG 2.4.11 focus not obscured).
7. At 360 px and at 200 % text, the unpinned columns keep at least half of the grid's width
   (WCAG 1.4.10), without changing the model.
8. A grid that pins nothing renders and behaves as today; a grid without `pinColumns` offers no
   new menu items.
9. Scrolling a 10 000-row demo with three pinned columns stays within the frame times measured
   before the change (§ 12).

## Non-Goals

- **Pinned rows** (totals, section headers): phase 2 later item, separate issue.
- **A configurable pause threshold.** It is a constant until a real case asks for another value.
- **Pinning by drag** across the edge of a group. Pinning changes only from the menu (D6).
- **Pin controls in the chooser.** The chooser shows the side as text (D9).
- **A shadow that appears only when content scrolls under the pinned area.** It needs a scroll
  listener or scroll-state container queries; a fixed edge line is enough now (Alternatives).
- **`WjGridState`** (#266): it composes `pinning` with the other models later.
- **Flexible pinned columns.** A pinned column does not grow or shrink with the grid (D4).

## Open Questions

- **`scrollIntoView` on a stuck cell.** For a stuck cell, `inline: 'nearest'` should not scroll
  sideways, since the cell is in view. If a browser scrolls to the cell's static position instead,
  the grid reveals a stuck cell on the block axis only, by setting `scrollTop` from the row
  offset it already knows (§ 6). PR 1 checks Chrome, Firefox and Safari.
- **Sticky cells inside rows positioned with a transform.** Rows are absolutely positioned and
  translated (`.sizer > .row`). Sticky positioning works against the nearest scroll container,
  the host; PR 1 confirms it in the three engines before anything else is built on it.

## Decisions

| ID  | Decision                                                                                                                                                                                                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | `pinned?: 'start' \| 'end'` on `WjGridColumn`; `pinning = model<Readonly<Record<string, WjGridPin>>>({})` with `type WjGridPin = 'start' \| 'end' \| 'none'`. `'none'` is explicit, so a user can unpin a declared-pinned column. A missing entry means the declared side. Unknown entries are kept, as in `widths`, `order` and `visibility`.                       |
| D2  | `pinColumns = input(false, { transform: booleanAttribute })`. Without it the grid reads only declared sides and ignores `pinning`, as `visibility` is ignored for a column that is not `hideable`. Every column with a menu gets the pin items; there is no per-column switch.                                                                                      |
| D3  | `order` stays one list. The display order is a stable partition of the order shown (with the pending move applied) into start, none and end groups. Unpinning needs no bookkeeping: the column is already at its place in `order`.                                                                                                                                 |
| D4  | A stuck column has a fixed width, `flex: 0 0 <pinned width>rem`, with no `min-width` or `max-width`. Its sticky offset is then a pure sum in rem, computed without measuring the DOM, and cannot feed back into the host width (`contain: inline-size`). A paused column goes back to its normal layout.                                                            |
| D5  | Pause rule (§ 5): with W the grid width in rem, if the stuck width of both sides is more than W / 2, the end side pauses; if the start side alone is still more than W / 2, it pauses too. The threshold is the constant `PIN_SHARE = 0.5`. `pinning` is not written. Until the grid is measured, W is unbounded and nothing pauses, as with `hideBelow`.           |
| D6  | Moves never change pinning. `shownStep`, `shownEdge` and `listStep` receive the ids of the moving column's group instead of every shown or declared id; a click in move mode on a header of another group places the column at the near edge of its own group; a drag past the group's edge drops at that edge, as `dropTarget` already does beyond the last header. |
| D7  | The menu gets a fourth group, `pin`, between `width` and `column`: Pin left and Pin right are radio items (the current side checked, as the sort direction is), Unpin is a command shown only for a pinned column. Choosing the checked radio does nothing. Labels are physical: in right-to-left, Pin left writes `end`.                                           |
| D8  | A pin radio that would pause its side under D5 is disabled with the hint "Not enough space". A pinned column of a paused side keeps its checked radio and Unpin, and its checked radio shows the hint "Paused: not enough space". `MenuItem` gets an optional `hint`, shown under the label and linked with `aria-describedby`.                                       |
| D9  | The chooser lists the columns in display order and shows "Pinned left" or "Pinned right" (physical, as D7) next to the reason texts of #262. Move up and Move down stay inside the group (D6). It has no pin control in this design: the menu is reachable by keyboard, pointer and touch, so no user is left without a path.                                     |
| D10 | Reset columns (chooser, #262 D12) also writes `pinning = {}` when it is not empty, and counts it when it decides whether it is enabled. Widths and sort stay.                                                                                                                                                                                                      |
| D11 | Stuck cells paint an opaque background: the grid's background under the row's tint, through a private custom property the row states set (§ 7). The last stuck cell of the start group and the first of the end group draw a 1 px line on the inner edge, `--wj-grid-pinned-border-color`, `CanvasText` in forced colours.                                       |
| D12 | The host gets `scroll-padding-inline-start` and `-end` equal to the stuck widths, so `scrollIntoView` and keyboard scrolling never leave a cell under a stuck column.                                                                                                                                                                                              |
| D13 | New text keys are required in every set, as in #260, #261, #262 and #265 (§ 10).                                                                                                                                                                                                                                                                                   |
| D14 | Pin and unpin keep focus on the column's header, which moves; the header is revealed after render (`revealPending = 'nearest'`) and the change is announced: "Name pinned left", "Name unpinned".                                                                                                                                                                 |

## Critical User Journeys

1.  **The app pins the row header.**
    Given a grid whose Name column is declared `pinned: 'start'` and twelve columns wider than
    the screen, when the user scrolls sideways, then Name stays at the left edge in the header and
    in every row, the other columns pass under it, and its inner edge shows a line. Tab and the
    arrows reach every cell, and a cell focused next to Name is fully visible.
2.  **Pin a column with the keyboard.**
    Given focus on the Date header of a grid with `pinColumns`, when the user presses
    Alt+ArrowDown and chooses Pin left, then Date moves to the end of the start group, focus stays
    on it, "Date pinned left" is announced and `pinning` becomes `{ date: 'start' }`. When they
    open the menu again, Pin left is checked and Unpin is offered; choosing Unpin puts Date back
    at its place in `order`, announces "Date unpinned" and writes `{ date: 'none' }`.
3.  **Pin on a phone.**
    Given a touch user on an 840 px grid with Name pinned left, when they tap the Unit glyph and
    tap Pin right, then Unit sticks at the right edge and panning moves the columns between Name
    and Unit.
4.  **The grid becomes narrow.**
    Given Name (10 rem) and Unit (8 rem) pinned, when the window shrinks to a 30 rem grid, then
    18 rem is more than 15 rem, so the end side pauses: Unit stays last but scrolls with the
    others; Name stays stuck. `pinning` is not written. In Unit's menu, Pin right is checked with
    "Paused: not enough space"; in Date's menu both pin radios are disabled with "Not enough
    space". When the window widens again, Unit sticks again.
5.  **Move a pinned column.**
    Given Name and Date pinned left and a grid with `reorderColumns`, when the user enters move
    mode on Date and presses ArrowLeft, then Date goes before Name; another ArrowLeft announces
    "Date, column 1 of 12" and does nothing more. ArrowRight from column 2 also stops: Date never
    leaves the start group.
6.  **Right-to-left.**
    Given an Arabic page and Name declared `pinned: 'start'`, then Name sticks at the right edge,
    and its menu shows Pin right checked.
7.  **Reset columns.**
    Given a user who pinned two columns and hid one, when they choose Reset columns in the
    chooser, then pinning goes back to the declared sides, `pinning` becomes `{}` and "Columns
    reset" is announced once.

## Technical Plan

This section gives the shape of the change and the public contract; file-level steps are in the
Detailed Implementation Plan.

### 1. Components and data flow

```text
 columns, pinColumns, pinning ──► chosenSides (column-pinning.ts) ─────────┐
                                                                          │
 effectiveIds ──► displayOrder (pending move) ──► pinGroups(order, sides) ─┤
                                                     (stable partition)   ▼
 hiddenIds ───────────────────────────────────────────────────────► shownColumns ──► resolved()
                                                                          │
 widths (+ resize preview), widthRem ──► pinLayout(resolved, sides, widths, W)
                                           ├─ stuck side per column (pause rule, D5)
                                           ├─ sticky offset per stuck column (rem)
                                           └─ stuck width per side ──► scroll-padding-inline
```

- `chosenSides` is a `Map<string, WjGridPin>` computed from `columns`, `pinColumns` and
  `pinning`. It does not read the width, so a resize does not regroup.
- Grouping happens in `shownColumns`, after the pending move and the hidden ids, so
  `resolved()` is in display order and everything downstream (`aria-colindex`, focus, the
  `@for` over columns, `tableMinWidth`) is unchanged.
- `pinLayout` is a computed with a value equality, as `layout` is: a resize that changes nothing
  stuck stops there. Paused columns are reported as `none`, so the layout, the edge line and the
  scroll padding all follow one answer.
- The active cell keeps its column by id (`recoverFocus`), so pinning a column keeps focus on it.

### 2. Public surface

| Where          | Addition                                                                                                                                                                         |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WjGridColumn` | `pinned?: 'start' \| 'end'`: shown pinned until the user chooses otherwise. TSDoc: a pinned column has a fixed width; `flex` and `maxWidth` apply only while it is not stuck.    |
| `WjGrid`       | `pinning = model<Readonly<Record<string, WjGridPin>>>({})`; `pinColumns = input(false, { transform: booleanAttribute })`.                                                        |
| Types          | `WjGridPin = 'start' \| 'end' \| 'none'`, exported from `public-api.ts`.                                                                                                         |
| `WjGridTexts`  | The keys of § 10, required.                                                                                                                                                      |
| Styles         | `--wj-grid-pinned-border-color` (default: the header border colour). The Material theme maps it to `--mat-sys-outline-variant`. Backgrounds reuse the existing tokens.          |
| README         | `projects/wj-grid/src/README.md`: the new option, model and input; the invariant "pinning never writes `order`, moves never write `pinning`"; the pause rule.              |

### 3. `column-pinning.ts`

A new pure file next to `column-order.ts`, with a table spec.

- `chosenSides(columns, pinning, enabled): Map<string, WjGridPin>`: `pinning[id]` when
  `enabled` and present, else `column.pinned ?? 'none'`.
- `pinGroups(order, sides): string[]`: the ids of `order` with `start` ones first, then `none`
  (and unknown), then `end`, each in their order. Returns `order` itself when nothing moves.
- `pinLayout(columns: { id; width }[], sides, widthRem): { side: Map; offset: Map; start; end }`:
  applies D5, then the offsets: for the start group the sum of the widths before the column, for
  the end group the sum of the widths after it. Values are kept on the 1/16 rem grid the widths
  already use, so no rounding drifts between cells.
- `wouldPause(columns, sides, widthRem, id, side): boolean`: whether pinning `id` to `side`
  pauses a side, for the menu (D8).
- `groupOf(ids, sides, id): ReadonlySet<string>`: the ids with `id`'s side, for the move
  functions (D6).

### 4. Layout

- `layout` (`wj-grid.ts`) gives a stuck column `{ flex: '0 0 <w>rem', minWidth: null,
  maxWidth: null }`, where `w` is its pinned width (resized width, including the resize preview,
  else `width`, else `minWidth`, else `DEFAULT_MIN_WIDTH`), the expression `tableMinWidth`
  already uses, extracted as one private method so the two cannot disagree.
- Each stuck header cell and body cell binds `position: sticky` through a `stuck` class and
  `inset-inline-start` or `inset-inline-end` in rem. Logical properties mirror in right-to-left
  with no code. The header row is already sticky on the block axis; its stuck cells are sticky on
  the inline axis against the same scroll container.
- Rows already span the content width, so a sticky cell has room to stay put across the whole
  scroll range.

### 5. The pause rule

- Inputs: the stuck widths of each side, and `widthRem` (the host width in rem, `Infinity` before
  the first measure).
- If `start + end > W × PIN_SHARE`, the end side pauses. If then `start > W × PIN_SHARE`, the
  start side pauses as well. The end side goes first because the start side usually holds the
  row header (the always-shown column when it is declared first).
- Only stuck widths count; a paused side's widths drop out. Because the widths of stuck columns
  are fixed in rem and the host width comes from the parent (`contain: inline-size`), pausing
  cannot change W, so the rule cannot oscillate.
- The model is never written. A wider grid makes the side stick again on the next measure.
- Nothing is announced when a side pauses or resumes, as with `hideBelow`.

### 6. Focus and scrolling

- The host binds `scroll-padding-inline-start` and `-end` to the stuck width of each side (D12).
  `scrollIntoView({ inline: 'nearest' })` then stops an unpinned cell beside the stuck area, and
  Page and arrow scrolling by the browser respect it too.
- A stuck cell is always in view sideways. If a browser scrolls it on the inline axis anyway
  (Open Questions), the reveal of a stuck cell sets `scrollTop` from the row index and row
  height instead of calling `scrollIntoView`.
- Pin and unpin (PR 2) keep focus on the column's header and set `revealPending = 'nearest'`
  (D14), as move mode does.

### 7. Styles

All in `@layer wj-grid`, with `--wj-grid-*` tokens only:

- Row states (`:hover`, stripe, focus within) set a private `--_wj-row-tint` instead of only
  `background`. Stuck cells paint `linear-gradient(var(--_wj-row-tint), var(--_wj-row-tint)),
  var(--wj-grid-background)`, so translucent Material tints stay translucent on the row but
  opaque on the stuck cell. Header stuck cells paint the header background.
- `z-index: 1` on stuck cells. Each body row is its own stacking context (it has a transform),
  so this only lifts stuck cells over their own row's cells. In the header row (already
  `z-index: 1` against the body), stuck cells lift over the other header cells. The drop line
  stays at `z-index: 2`.
- The edge line is a `border-inline-end` (start group) or `border-inline-start` (end group) of
  1 px, inside the pinned width (`box-sizing: border-box`).
- The end side is at the end of the grid also when the columns do not fill it: the space left is
  before it (`margin-inline-start: auto` on its first column, #718). So its outer edge never
  moves, and its columns are resized by their inner edge, where their handle is.
- Forced colours: the stuck cells get `Canvas`, the edge line `CanvasText`; the hover outline
  of rows is unchanged.
- The focus ring is drawn inside the cell (`outline-offset: -0.125rem`), so it is not clipped by
  a neighbouring stuck cell.

### 8. Moves with groups

- Move mode passes `groupOf(...)` to `applyMoveKey` instead of every shown id, so arrows, Home
  and End stop at the group's edges and report `limit` there, with the same announcement.
- Click or tap to place in move mode: a header of another group places the column at the near
  edge of its own group (D6).
- The chooser's Move up and Move down call `listStep` with the declared ids of the column's
  group; the buttons are disabled at the group's edges, as at the list's edges today.
- `move(order, id, anchorId, side)` is unchanged: an anchor in the same group keeps the
  partition stable, so the result is the same column order within the group.
- Mouse drag (PR 3): bounds are measured for the moving column's group only. A stuck group does
  not scroll, so its bounds are in viewport coordinates and the drop line is placed at
  `scrollLeft` plus that x on each frame; an unpinned group keeps content coordinates. Edge
  auto-scroll starts at the inner edges of the stuck areas, not at the host's edges; a stuck
  group does not auto-scroll. The drop line of an unpinned group is kept out of the stuck areas,
  which would cover the header it marks. Until PR 3,
  a press on a header does not start a drag while any side is stuck; move mode and the chooser
  still move columns.

### 9. Header menu: the pin group (PR 2)

- `MenuState` gets `pin: { enabled; side: WjGridPin; paused: boolean; canPin: Record<'start' |
  'end', boolean> }`, filled by the grid from `chosenSides`, `pinLayout` and `wouldPause`, and
  mapped to physical sides with `isRtl()`.
- Items, in the order Pin left, Pin right, Unpin (D7), with the disabled state and hints of D8.
- Choosing an item writes `pinning` once (`update` with one entry), announces (D14) and closes
  the menu.

### 10. Texts

New required keys, in English and Italian:

| Key                    | English                     | Italian                           |
| ---------------------- | --------------------------- | --------------------------------- |
| `menuPinLeft`          | Pin left                    | Fissa a sinistra                  |
| `menuPinRight`         | Pin right                   | Fissa a destra                    |
| `menuUnpin`            | Unpin                       | Sblocca                           |
| `pinNoSpace`           | Not enough space            | Spazio insufficiente              |
| `pinPaused`            | Paused: not enough space    | In pausa: spazio insufficiente    |
| `columnPinnedLeft(h)`  | {h} pinned left             | {h} fissata a sinistra            |
| `columnPinnedRight(h)` | {h} pinned right            | {h} fissata a destra              |
| `columnUnpinned(h)`    | {h} unpinned                | {h} sbloccata                     |
| `chooserPinnedLeft`    | Pinned left                 | Fissata a sinistra                |
| `chooserPinnedRight`   | Pinned right                | Fissata a destra                  |

### 11. Documents to update

- `docs/analysis/10-wj-grid.md`: the phase 2 bullet "Pinning left and right" becomes a line that
  links this design and states the delivered scope (PR 1).
- `projects/wj-grid/src/README.md`: public surface and invariants (PR 1, PR 2).
- `projects/wj-grid/src/header-menu/README.md` and `column-chooser/README.md`: the pin
  group and the pinned text (PR 2).

### 12. Performance

Sticky cells are composited by the browser; with three stuck columns and about forty rendered
rows that is some 120 sticky boxes. PR 1 measures scroll frame times on the 10 000-row demo with
and without three pinned columns, with the method of the #293 re-measure, and records both in
the PR description. If the pinned run drops frames the plain run does not, the stuck cells get
`contain: paint` first, before any change to the approach.

## Risks

- **Engine differences in sticky inside transformed, absolutely positioned rows.** Mitigation:
  the first commit of PR 1 is a spike page checked in Chrome, Firefox and Safari (Open Questions).
- **Translucent theme tints behind opaque cells.** An app theme that sets `--wj-grid-background`
  to a translucent colour would show content through stuck cells. Mitigation: documented in the
  README; the defaults and the Material theme are opaque.
- **A pinned flexible column looks narrower than before.** Pinning fixes its width at `minWidth`
  when it has no resized width. Mitigation: the user can resize or Fit it; the TSDoc says so.
- **Pinned columns that nearly fill the threshold leave a narrow scroll area** (just under half).
  Accepted: the rule guarantees half, and the user can unpin.

## Alternatives Considered

- **Three viewports (start, centre, end), each with its own rows**, as several data grids do.
  Rejected: each row would exist two or three times in the DOM, splitting `role="row"` and the
  reading order; scroll positions must be synchronised in script; focus and virtualisation would
  run three times.
- **Pinning encoded in `order`** (three lists, or markers). Rejected (Q2 of the analysis): unpinning
  would need a remembered place, and every move function would have to keep markers.
- **Offsets measured from the DOM with a `ResizeObserver`.** Rejected: fixed rem widths make the
  offsets a pure function, testable without layout, and free of feedback.
- **Pausing one column at a time.** Rejected: harder to understand and to explain in the menu; a
  whole side pauses.
- **A configurable threshold.** Rejected for now (Non-Goals).
- **A shadow shown only while something scrolls under the pinned area.** Deferred: it needs a
  scroll listener on every scroll or scroll-state container queries, not yet in every engine.
- **Pin controls in the chooser.** Deferred (D9): the menu already gives every input method a
  path, and a third control per row would crowd the narrow chooser.

## Detailed Implementation Plan

### PR 1: model, layout, groups

1. Spike: one stuck cell in the demo grid, checked in Chrome, Firefox, Safari, LTR and RTL.
2. `wj-grid-column.ts`: `pinned`. `public-api.ts`: `WjGridPin`.
3. `column-pinning.ts` and `column-pinning.spec.ts`: `chosenSides`, `pinGroups`, `pinLayout`,
   `wouldPause`, `groupOf`, with tables for: no pins; declared only; user overrides including
   `'none'`; unknown entries; hidden pinned columns; both sides over the threshold; start alone
   over it; unmeasured width.
4. `wj-grid.ts`: `pinning`, `pinColumns`, `chosenSides`, grouping in `shownColumns`, the pinned
   width method shared with `tableMinWidth`, `pinLayout`, stuck layout in `layout`, host
   `scroll-padding-inline` bindings, stuck reveal fallback if the spike needs it, the drag guard.
5. `wj-grid.html`: `stuck` class, inset binding and edge class on header and body cells.
6. `wj-grid.scss` and `theme/material.scss`: § 7.
7. `move-mode.ts`, `column-chooser-state.ts`: group-aware steps (D6, D9) and Reset columns
   (D10).
8. Specs (`wj-grid-pinning.spec.ts`): CUJ 1, 4, 5, 6 and 7 through the models; DOM order equals
   visual order; `aria-colindex`; nothing written on load; a resize across the threshold writes
   nothing; focus reveal leaves a cell beside, not under, a stuck column.
9. README contract and roadmap edit.

### PR 2: the menu's pin group

1. `menu-item.ts`: `pin` group, item ids `pin-left`, `pin-right`, `unpin`, `hint`; table specs in
   `menu-item.spec.ts` for every side, paused state, RTL and `pinColumns` off.
2. `wj-grid-header-menu.html/.scss`: the hint line and `aria-describedby`.
3. `header-menu-state.ts`: run the items, write `pinning`, focus, announce (D14).
4. `wj-grid-texts.ts`: § 10 keys in both sets.
5. Chooser: the pinned text per row.
6. Specs: CUJ 2, 3 and 4 (menu part); menu README.

### PR 3: mouse drag

1. `column-drag.ts`: bounds per group, the stuck-group drop line, the inner auto-scroll edges;
   remove the PR 1 guard.
2. `column-order.ts`: no change expected; `dropTarget` already clamps beyond the last header.
3. Specs in `wj-grid-dragging.spec.ts` for a stuck group, an unpinned group with stuck sides, and
   RTL.

### Verification plan

Automated, in every PR, from `client/`:

- `npx ng test wj-grid --watch=false`;
- `npm run lint` and `npm run format:check`;
- `npm run build:grid` and `npx ng build rota`.

By hand on `/dev/patterns` (`npx ng serve rota --port 4317`), recorded in each PR description.

PR 1:

| Check                                          | Expected                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------- |
| Chrome, Firefox, Safari; LTR and RTL: CUJ 1, 6 | Stuck in header and rows; no gap or overlap between stuck cells  |
| 360 px, 840 px, 1280 px; 200 % text: CUJ 4     | A side pauses and resumes; nothing written                       |
| Keyboard: Tab, arrows, Page, Home/End          | No focused cell under a stuck column (WCAG 2.4.11)               |
| Light, dark, Material, forced colours          | Opaque stuck cells on hover, stripe and focus; edge line visible |
| Scroll frame times (§ 12)                      | Before and after in the PR description                           |

PR 2:

| Check                                                | Expected                                                |
| ---------------------------------------------------- | ------------------------------------------------------- |
| Keyboard only: CUJ 2                                 | Focus follows the header; one write per choice          |
| NVDA + Firefox, JAWS + Chrome, VoiceOver + Safari    | Radio states, hints and announcements read once         |
| Touch on a phone: CUJ 3                              | Items reachable; hint visible on disabled radios        |
| RTL                                                  | Pin left writes `end`; labels match what the user sees  |

PR 3:

| Check              | Expected                                                              |
| ------------------ | --------------------------------------------------------------------- |
| Mouse, LTR and RTL | Drag inside each group; the line follows; never leaves the group      |
| Edge auto-scroll   | Starts at the inner edge of a stuck area                              |

### Non-functional requirements

- **Bundle:** one pure file, a few bindings and styles; no new dependency.
- **Rendering cost:** grouping runs when `columns`, `order`, `pinning` or the pending move change;
  `pinLayout` when widths or the grid width change, with value equality. Scrolling runs no script
  for pinning.
- **Public surface:** § 2. Breaking only for apps that build a full `WjGridTexts` set (D13).
- **Accessibility:** WCAG 2.2 AA: 1.3.2 and 2.4.3 (one order, D3); 1.4.10 (pause rule, D5);
  1.4.11 (edge line 3:1 against both backgrounds); 2.1.1 (menu items by keyboard); 2.4.11 (D12);
  4.1.2 (radio items with checked state and hints); 4.1.3 (announcements).
