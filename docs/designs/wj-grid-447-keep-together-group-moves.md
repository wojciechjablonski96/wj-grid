# wj-grid #447: column groups that stay together, and group moves

- **Author:** Wojciech Jablonski
- **Status:** Implemented
- **Date:** 2026-12-02
- **Issue:** [#447](https://github.com/wojciechjablonski96/wj-grid/issues/447); related
  [#449](https://github.com/wojciechjablonski96/wj-grid/issues/449) (group header menu),
  [#450](https://github.com/wojciechjablonski96/wj-grid/issues/450) (groups in the column chooser)
- **Builds on:** [#264 column groups](./wj-grid-264-column-groups.md)
- **Related designs:** [#262 column order and visibility](./wj-grid-262-column-reorder.md),
  [#263 pinning](./wj-grid-263-column-pinning.md),
  [#265 header menu](./wj-grid-265-header-menu.md)
- **Library rules:** [ADR-0007](../analysis/adr/0007-grid-library.md) (the library
  rules wj-grid follows), [`CODING_STANDARDS.md`](../../projects/wj-grid/CODING_STANDARDS.md)

---

## Overview

`wj-grid` (`projects/wj-grid`, roadmap in
[`docs/analysis/10-wj-grid.md`](../analysis/10-wj-grid.md)) shipped column groups in #264. A
group is data attached to columns, not a container: `order` holds leaf column ids only, and at
each render the grid draws one group header cell (a *fragment*) for each run of adjacent shown
columns that share a group.

That design makes a group easy to break, and impossible to move:

- moving one column out of a group, or an outside column into its middle, splits the group into
  two fragments with the same label;
- a group header cell answers no move and no drag (#264 D10), so moving a group means moving its
  columns one at a time.

This design adds two things:

1. **Groups that stay together.** A group can opt in with `keepTogether`. No move can take one
   of its columns out of it or put an outside column into its middle. A column may still go
   between two such groups.
2. **Group moves.** A group can be moved by dragging its header cell, or by keyboard through a
   "Move group" item in the header menu of any of its columns. The move carries the group's
   columns on that pin side, hidden ones included, so a collapsed group does not come back split
   when it is opened.

The behaviour follows existing data grids (groups that stay whole, group-header drags), used as a
reference for behaviour only. No code, text or option names come from another grid. Keys follow
wj-grid's own contract ([`src/README.md`](../../projects/wj-grid/src/README.md)), not
another grid's.

The design rests on two rules, each with a single implementation:

- **One arranged order.** The grid computes the order the user sees: the saved or declared order
  with every kept group gathered into one run. The display, the column chooser and every move
  path read this order. It is never written on load.
- **One legality check.** A place is legal for a move when the arranged order, with the move
  applied, still has every kept group in one run. Arrow keys, Home and End, click to place, drag
  and the chooser all choose among the legal places the same function lists.

### Delivery

| PR | Content | Visible change |
| :--- | :--- | :--- |
| 0 | The order part of `column-model.ts` moves to `column-arrangement.ts` | none |
| 1 | The arranged order and the legality check, on every single-column move path; `keepTogether` exists but is `@internal` | none for apps: no app can declare a kept group yet |
| 2 | Group units: drag from a group cell, "Move group" in the header menu, the texts; `keepTogether` becomes public | kept groups and group moves |

Kept groups and group moves ship together. With kept groups alone, two neighbouring kept groups
could not swap places: no column may leave either group, and no group can be moved.

### Terms

Terms defined by earlier designs, used here with the same meaning:

- **Effective order** (#262 § 3): `effectiveOrder(declaredIds, order)`, the saved `order` with
  declared columns missing from it placed by their declared neighbours.
- **Chosen side** (#263): the pin side a column's `pinning` entry or `pinned` option picks:
  `start`, `none` or `end`. A paused side keeps its chosen side.
- **Fragment, fragment key, origin column** (#264 D2, D9): a group header cell over one run of
  adjacent shown columns; its key is `groupId#ordinal` (`contact#0`); the origin column is the
  leaf column a group cell's focus came from.
- **Shown column** (#264 D5): a column the grid draws, after `hideBelow`, `visibility` and
  collapse.
- **Move mode** (#262 D8): the keyboard mode entered from "Move column", in which arrows show the
  column at a new place and Enter or Tab confirms.

Terms this design adds:

- **Kept group:** a declared group with `keepTogether: true`.
- **The columns of a group:** every declared column whose group chain (`chainOf` in
  `core/logic/column-groups.ts`) contains the group, inner groups' columns included. This is
  wider than `membersByGroup` in `core/logic/shown-columns.ts`, which holds only the columns that
  name the group directly.
- **Side sequence:** the full order, hidden columns included, filtered to the columns of one
  chosen side. `pinSideOrder` (`core/logic/pin-layout.ts`) shows each side sequence as one block.
- **Arranged:** an order is arranged when, in every side sequence, the columns of each kept group
  form one run. Ids that no declared column has are ignored.
- **Arranged order:** the effective order after `regather` (§ 2). `ColumnReads.effectiveIds`
  returns it; this design uses only the name `effectiveIds` for it.
- **Move unit:** what one gesture moves: one column, or one fragment of a group (§ 3). Its *ids*
  are the columns the move carries.
- **Placement:** one place the unit can land, between two shown neighbours of its side (§ 4). The
  unit's own place is one of them.

## The Problem

### Users who need a block of columns to stay a block

An app often shows columns that only make sense side by side: a shift's Start, End and Break; a
person's Phone and Email; the three parts of an address. Since #262 the user can reorder
columns, and since #264 the app can put a header over such a block. Nothing stops the user from
breaking it. Dragging Email to the far end of the grid leaves "Contact" over Phone alone and a
second "Contact" over Email. The app developer has no way to say that this block must not split.

### Users who want to move a block at once

A user who wants the whole "Shift" block before "Contact" must move Start, End and Break one at
a time, in the right order, by drag or through move mode. With a collapsed group the problem is
worse: the hidden columns cannot be moved at all until the group is opened, so after moving the
shown column the group comes back split when it is opened.

### What makes it hard

- **Every move path moves one id.** `move(order, id, anchorId, side)` in
  `core/logic/column-order.ts` moves one column. Drag, move mode and the chooser compute their
  targets for one column (`MovePreview`, `HeaderBounds`, `MoveContext`, `ColumnPress`).
- **The saved order can already split a group.** `order` is written by the user, by the app, and
  by presets (#307). Any of them can hold a kept group in two runs. The grid must show that group
  in one run without writing `order` on load, and the move paths must target what the user sees,
  or drops land away from the drop line.
- **Snapping to the nearest legal place does not work for keys.** If an arrow press that would
  land inside a kept group fell back to the nearest legal place, a column in front of the group
  would fall back to where it already is, on every press, and could never pass the group.
- **#264 ruled group moves out.** #264 D10, its § 10 and § 11 say that group cells answer no move
  or drag and that move mode never stops at a group. This design reverses part of that and says
  where (§ 10).

### What the issue asked for, and where this design differs

Issue #447 lists two choices this design does not take:

- **Pinning.** The issue asks to choose between pinning a member pinning the whole group, and
  disabling pinning on a single member. This design takes a third option, known from other grids:
  pinning still splits a kept group at the pin side, as #264 D7 already does, and `keepTogether`
  governs moves only. Pinning is a choice the user makes per column, and pinning a whole group
  belongs to the group header menu of #449.
- **Group moves from the chooser.** The issue lists the chooser among the move paths. The
  chooser is a flat list of leaf columns until #450 adds group rows, so moving a whole group from
  the chooser waits for #450. In #447 the chooser's single-column moves respect kept groups.
  Done in #450 (D6): group rows move their run.

## Goals

1. **An opt-in option per group.** A column group declares `keepTogether?: boolean`, off by
   default and not inherited by inner groups. With it on:
   - no move takes a column of the group out of it;
   - no move puts an outside column into its middle; a column can go next to it, including
     between two kept groups that are neighbours.

   Pinning, hiding and collapse are unchanged by the option: they still split or shrink the group
   as they do for any group.
2. **The group's columns are one run, whatever the saved order says.** A saved, app-supplied or
   declared `order` that splits a kept group is shown with the group in one run. Nothing is
   written on load. The first move the user confirms writes the order as shown.
3. **Moves never land on an illegal place, and keys never get stuck.**
   - An arrow press crosses a kept group in one step.
   - A drag shows the drop line only at a legal place, the one nearest the pointer.
   - Home and End go to the first or last legal place; for a member of a kept group, that is the
     edge of the group.
   - In the chooser, a step that is not possible shows its button disabled, with the reason.
4. **Any group can be moved**, kept together or not:
   - by drag, with a mouse, from its header cell;
   - by keyboard, touch and pen, through move mode started from a "Move group" item in the
     header menu of any of its columns (WCAG 2.5.7, dragging movements).

   The move carries the fragment's columns, hidden ones included, keeping their relative order.
5. **The user is told what happened.** Screen readers hear the group and the columns it spans
   when a group move starts, at each step, and when it ends; a step stopped by a kept group says
   so ("stays in group Contact"). The texts are in English and Italian, in `WjGridIntl`.
6. **The developer is told when the declaration cannot hold.** In dev mode, the grid warns once
   per group when the declared column order splits a kept group.
7. **The roadmap's quality bars** are met: 360, 840 and 1280 px, keyboard only, screen reader
   (NVDA, JAWS and VoiceOver, as #262 asks for column moves), light and dark themes, forced
   colours, 200 % font size, RTL. A move in a grid of 30 columns, 10 of them in kept groups, picks
   its places in under 1 ms (§ 4). A demonstration on `/dev/patterns` shows a kept group, a group
   move, and a collapsed group being moved.

## Non-Goals

- **Pinning a whole group,** and making `wouldPause` take several ids. Both belong to the group
  header menu of #449. `wouldPause` is called only by the pin menu, not by any move path.
- **A header menu on group cells** (#449). Group cells keep no glyph and no menu keys, as #264
  decided; "Move group" lives in the leaf header menu (D7).
- **Groups in the column chooser,** including moving a whole group from it (#450, done).
- **Resizing a group** (#448) and **group header templates** (#451).
- **Group ids in `order`.** `order`, `visibility`, `pinning` and `widths` keep holding leaf ids
  only (#264 Goal 1), so the saved-state shape of #266 does not change.
- **Changing a column's group by moving it.** A move never changes `columnGroup`. Dropping a
  column or a group into a group that is not kept together splits that group, as today.
- **Inheriting `keepTogether`.** An inner group is kept together only when it declares the
  option itself.
- **Shift+ArrowLeft and Shift+ArrowRight on a header** (the move keys of another grid). Move mode stays the
  only keyboard way to move, for columns and for groups.

## Open Questions

None.

## Decisions

| ID | Decision | Why |
| --- | --- | --- |
| D1 | `keepTogether?: boolean` on `WjGridColumnGroup`, off by default, not inherited. It governs moves only: pinning, hiding and collapse ignore it. | Pinning is a per-column choice; a whole-group pin is #449. |
| D2 | One arranged order: `effectiveIds` returns `regather(effectiveOrder(…))`. It is never written on load; a confirmed move writes `displayOrder`, which contains it. | Every reader sees what the user sees, with one signal. Writing on load breaks #262 D1 and can loop with an app that feeds `order` back. |
| D3 | `regather` works per side sequence, inner kept groups first. A split group gathers around its longest run (the earliest on a tie): its columns before that run move to just before it, those after it to just after it, each keeping their relative order. | The run that stays is the one most columns already form, so a lone column joins its group, not the reverse (CUJ 6, CUJ 7). |
| D4 | One legality check: a placement is legal when the arranged order with the move applied is still arranged. The list of legal placements, in logical order and with the unit's own place, is the only input of every move path. | One rule covers entering, leaving, nested kept groups and hidden members; no path has its own. |
| D5 | Each placement has one `MoveTarget`. Between shown neighbours `p` and `n`, a placement towards the end of the unit's own place tries `after p` first, towards the start `before n` first (the anchor #262 D9 picks for a step), and falls back to the other when the first is illegal. When both are, it takes the first legal place next to a hidden column between them (amended by #987). | Keeps #262's landing among hidden columns wherever it is legal, and finds the legal side of a hidden member at a group's edge. |
| D6 | A group unit is the fragment's run: the columns of the group from the fragment's first to its last shown column, widened over hidden columns of the group next to it. Other hidden columns inside that span stay where they are. | The unit always has one place, one outline and one count. A kept group's run on a side is always one fragment, so for a kept group the unit is the whole group on that side. |
| D7 | "Move group ‹header›" items in the leaf header menu, one per group in the column's chain, innermost first, after "Move column". A column in a group gets a menu when the grid has `reorderColumns` (amends #262 D10). | Keyboard, touch and pen reach a group move without a menu on group cells (#449). Without the D10 change, a group whose columns are neither sortable, resizable nor hideable would move by mouse only. |
| D8 | Move mode on a group unit keeps focus on the leaf header the menu opened from (the origin column), which moves with the unit. The gesture's `columnId()` is that column, so the existing rule ends the gesture when it stops being shown. | No change to `GestureOwner`, to the cancel effect or to group focus. |
| D9 | A drag can start on a group cell (not on its toggle). Drag drops and move-mode clicks pick the legal placement nearest the pointer, by x. | One function for both; with no kept group it gives the same target as today's half-of-header rule. |
| D10 | In move mode, a click on a group cell confirms, as #264 D10 already says; a click on a header of the unit itself confirms without moving. | No new behaviour on group cells beyond the drag. |
| D11 | The chooser's single-column moves use the same legal placements, counting every declared column of the side as shown. A blocked button names the kept group that stops it. | The chooser is a move path like the others (#262 D9). |

## Critical User Journeys

Sample grid, left to right: **Name**, **Contact** (kept: Phone, Email), **Shift** (kept,
collapsible: Start, End, and Break shown only when open), **Notes**.

### CUJ 1: Arrow keys across a kept group

The user opens Name's menu, picks "Move column", presses ArrowRight. Name lands after Email in
one step ("Name, column 3 of 6"), never between Phone and Email. Enter writes the order.

### CUJ 2: A member stops at its group's edge

In move mode on Email, ArrowRight does nothing and the screen reader says "Email, column 3 of 6,
stays in group Contact". Home moves Email before Phone, not to the start of the grid.

### CUJ 3: A drop in the middle of a kept group

The user drags Notes over the right half of Phone. The drop line is drawn at the nearest legal
place, before Phone or after Email, whichever edge the pointer is nearer. Notes lands where the
line was.

### CUJ 4: Moving a collapsed group

Shift is closed: Start and End are shown, Break is hidden. The user drags the Shift cell before
Contact. Start, End and Break all move. Opening Shift shows Break next to End, in one fragment.

### CUJ 5: A group inside its kept ancestor

"Person" (kept) holds "Contact" (not kept) and "Address" (not kept). Through Phone's menu, "Move
group Contact" moves Contact before or after Address, never out of Person.

### CUJ 6: A saved order that splits a kept group

The app restores `order` = Phone, Name, Email, Notes, … from an older release. The grid shows
Name, Phone, Email: the longer run (Email alone ties with Phone alone, so the earliest, Phone,
stays, and Email joins it). Nothing is written. The first confirmed move writes the order as
shown.

### CUJ 7: Unpinning a member after a group move

The user pins Phone to the start, moves Contact (now Email alone) to the end, then unpins Phone.
Phone returns next to Email, at the end: the run Email forms is kept and Phone joins it.

## Technical Plan

All paths below are under `projects/wj-grid/src`.

### 1. Data flow

```
 declared ids ─┐                                        ┌─▶ legalPlacements(unit) ─▶ keys, click, drag, chooser
               ├─▶ effectiveOrder ─▶ regather ─▶ effectiveIds                                  │
 saved order ──┘                   (kept groups,        │                                      ▼  preview {unit, target}
                                    chosen sides)       └──────────────────────────────▶ displayOrder (moveBlock)
                                                                                               │
                                                                   pinSideOrder ─▶ shownIds ─▶ headerPlan, layout, chooser rows
```

- `effectiveIds` keeps its name on `ColumnReads` and its meaning for every reader ("the order the
  grid works with"); it now returns the arranged order. The unarranged effective order becomes
  private to `ColumnArrangement`.
- Nothing writes `order` on load. A confirmed move writes `displayOrder`, which is the arranged
  order with the move applied, so the first move also stores the regathered groups.
- `sameShown(displayOrder, effectiveIds, …)` keeps working: both are arranged, so a confirm with
  no move writes nothing even when the saved order split a group.

### 2. The arranged order

`regather(order, groups, sides)` in the new pure module `core/logic/column-moves.ts`:

- For each side sequence, kept groups are taken innermost first (the deepest chain first, then
  declaration order). For each group whose columns on that side are not one run, the longest run
  is kept where it is (the earliest on a tie). The group's columns before it move to just before
  it, those after it to just after it, keeping their relative order.
- An inner kept group is gathered before its outer one, and the outer gathering moves whole runs
  of the inner group, so the inner run stays one run.
- The rebuilt side sequences are put back into the slots their side held in the full order, so
  the order of the sides relative to each other is kept for a later unpin.
- It is idempotent and returns its input itself when nothing is split, which keeps signal
  equality and makes the step inert in a grid with no kept group.
- A new declared column that `effectiveOrder` places inside a kept group it does not belong to
  splits that group; `regather` keeps the longer side of the split, so the group's columns stay
  together on one side of the new column. A new member of a kept group joins its group's run.

`regather` costs O(n × k) for n columns and k kept groups, and runs once per change of the
effective order, the columns, the groups or the chosen sides.

### 3. Move units

```ts
type MoveUnit =
  | { readonly kind: 'column'; readonly id: string }
  | { readonly kind: 'group'; readonly groupId: string; readonly originId: string };

interface MoveGroups {                               // built in ColumnArrangement once per change of columns or groups
  readonly chains: ReadonlyMap<string, readonly string[]>;   // column id → its group chain, outermost first
  readonly kept: ReadonlySet<string>;                         // the kept group ids
}
```

- A group unit names its group and one shown column of the fragment (`originId`): the column
  whose menu started the move, or the first shown column under the dragged group cell. The
  fragment is the run of that column in the arranged order (D6).
- `unitIds(unit, order, groups, sides, shownIds): readonly string[]` gives the unit's ids, in
  order: `[id]` for a column; for a group, the columns of the group from the first to the last
  shown column of the fragment, widened over adjacent hidden columns of the group. They are
  computed from the order without the preview, at each read, never stored.

### 4. Legal placements

```ts
interface Placement {
  readonly target: MoveTarget | null;    // null: the unit's own place
  readonly previous: string | null;      // the shown column just before it, after the move
  readonly next: string | null;          // the shown column just after it
}

moveBlock(order, ids, target): readonly string[]          // `order` itself when nothing changes
isArranged(order, groups, sides): boolean
legalPlacements(order, unit, groups, sides, shownIds): readonly Placement[]
```

- **`moveBlock`** takes the ids out and puts them back, in their relative order, before or after
  `target.anchorId`. `move(order, id, anchorId, side)` in `column-order.ts` becomes
  `moveBlock(order, [id], { anchorId, side })`, and its callers keep their signature.
- **`isArranged`** checks, per side sequence, that each kept group's columns form one run. It is
  `regather`'s postcondition and the legality check.
- **`legalPlacements`** walks the shown columns of the unit's side, outside the unit, in logical
  order. Each gap between two of them, and each end, is one placement. The gap where the unit
  stands is its own place, `target: null`, always legal because the order is arranged. For any
  other gap it builds the two candidate targets (`after p`, `before n`), tries them in the order
  of D5, and keeps the first one whose `moveBlock` result is arranged; a gap with no legal target
  is left out. Amended by #987: when neither is legal, the places next to the hidden columns of
  the gap are tried too, so a kept group whose edge column is hidden can be crossed.
- Cost: at most 2(m + 1) candidates for m shown columns on the side, and since #987 two more for
  each hidden one, each checked in O(n × k).
  For 30 columns and a few kept groups this is a few thousand steps, once per key press, menu
  open or drag start.

How each path picks one placement:

| Path | Today | With this design |
| :--- | :--- | :--- |
| Arrow keys in move mode | `shownStep` picks the next shown neighbour | the next placement in the list, towards start or end; none: `'limit'`. RTL keeps `towardsEnd = (key === 'ArrowRight') !== rtl` |
| Home and End | `shownEdge` picks the first or last shown column | the first or last placement; for a member of a kept group these are the group's edges |
| Click on a header of the unit's side | the half clicked of that header | the placement nearest the click's x (`nearestPlacement`) |
| Click on a header of another side | the unit's side edge towards it | the first or last placement, towards that side |
| Drag | `dropTarget(bounds, x, rtl, movingId)` | `nearestPlacement(placements, bounds, x, rtl)`: each placement covers the span between the right edge of `previous` and the left edge of `next` in the bounds measured at drag start (mirrored in RTL; open at the ends); the placement nearest x wins, its own place on a tie |
| Chooser, Move up and Move down | `listStep` among the declared columns of the side | the next placement in the list, with every declared column of the side counted as shown |

`shownStep`, `shownEdge` and `listStep` are removed in the PR that stops using them (PR 1).

### 5. The column model

- `grid/column-model.ts` is 484 lines. `CODING_STANDARDS.md` splits a file above 400 lines when
  a change adds a job; kept groups and units add one to the order part. PR 0 moves the order part
  (the private effective order, `previewState`, `preview`, `effectiveIds`, `displayOrder`,
  `previewMove`, `clearPreview`) to a new `grid/column-arrangement.ts`, a plain class the column
  model builds and delegates to, as `ColumnResizing` delegates to its parts since #445. `move`
  stays in `ColumnModel`, the only writer of `order`. The code PRs 1 and 2 add to the order
  part goes to the new file, so `ColumnModel` does not grow.
- `ColumnArrangement` gains `moveGroups` (the chains and the kept set, from `declaredGroups`)
  and `legalPlacements(unit)`, which reads `effectiveIds`, `moveGroups`, `chosenSides` and the
  shown ids of the unit's side.
- `MovePreview` becomes `{ readonly unit: MoveUnit; readonly target: MoveTarget | null }`.
  `displayOrder` computes the unit's ids from `effectiveIds` and applies
  `moveBlock(effectiveIds, ids, target)` at each read. An app write to `order` during a gesture
  then behaves as #262 specifies: the preview's anchor is re-read against the new order.
- The `movingId` computed becomes `movingIds: Signal<ReadonlySet<string>>`, the shown ids of the
  unit, and joins `ColumnReads`. Every header of a moving group gets the `.moving` outline; a
  group cell gets it when all its shown columns are moving.

### 6. Group units in the move paths

- **Drag.** `ColumnDrag.canStartPress` accepts a group cell (`[data-wj-grid-group]`) as well as a
  leaf header, but not a press inside `[data-wj-grid-no-sort]` (the collapse toggle). After a
  drag, `gate.swallowNext()` already swallows the click that would toggle. `ColumnPress` holds a
  `unit` instead of `columnId`. The bounds are those of the shown leaf headers of the unit's side,
  as today. `columnId()` returns the unit's origin column.
- **Menu.** `MoveMode.menuItems(column)` adds, after "Move column", one item per group in the
  column's chain, innermost first: id `move-group:<groupId>`, label `menuMoveGroup(header)`,
  disabled when the unit's only legal placement is its own place. `MoveMode.offersItems(column)`
  returns true when the grid has `reorderColumns` and the column has a group (D7).
- **Move mode.** `MoveMode.columnInMode` becomes `unitInMode: MoveUnit | null`. Focus stays on the
  origin column's leaf header, which `showMoveAt` re-activates after each step, as today.
  `columnId()` returns the origin column for both kinds of unit (D8).
- **Clicks in move mode.** As D10: a click on a group cell reaches `onMoveClick` with
  `cell === null` and confirms; a click on any header of the unit confirms without moving.

### 7. Announcements and texts

New keys in `core/i18n/wj-grid-texts.ts`. `position` is the 1-based index of the unit's first
shown column among all shown columns, `span` the unit's shown column count, `count` the number of
shown columns. Only `span === 1` and `span > 1` differ, so no `Intl.PluralRules` is needed.

| Key | English | Italian |
| --- | --- | --- |
| `menuMoveGroup(group)` | `Move group ${group}` | `Sposta gruppo ${group}` |
| `groupMoveStarted(group, span, position, count)` | `Moving group ${group}, columns ${position} to ${position + span - 1} of ${count}. Arrows move, Enter keeps, Escape cancels` | `Spostamento del gruppo ${group}, colonne da ${position} a ${position + span - 1} di ${count}. Le frecce spostano, Invio conferma, Esc annulla` |
| `groupPosition(group, span, position, count)` | `Group ${group}, columns ${position} to ${…} of ${count}` | `Gruppo ${group}, colonne da ${position} a ${…} di ${count}` |
| `groupMoved(group, span, position, count)` | `Group ${group} moved to columns ${position} to ${…} of ${count}` | `Gruppo ${group} spostato alle colonne da ${position} a ${…} di ${count}` |
| `groupMoveCancelled(group, span, position, count)` | `Move cancelled, group ${group} stays in columns ${position} to ${…} of ${count}` | `Spostamento annullato, il gruppo ${group} resta nelle colonne da ${position} a ${…} di ${count}` |
| `keptInGroup(group)` | `stays in group ${group}` | `resta nel gruppo ${group}` |

With `span === 1` the group texts read "column ${position}" / "colonna ${position}".

- On `'limit'`, the announcement is the position text, then `, ` and `keptInGroup(K)` when a kept
  group stops the step: K is the innermost kept group in the unit's chain (for a group unit, above
  its own group) whose run ends at the unit's edge in that direction. At the side's edge, the
  position text alone, as today.
- The chooser's blocked button gets `keptInGroup(K)` as its description, through a visually
  hidden element whose id is built from the chooser's id, the row's position and the direction,
  never from the column id.
- A drop moved to a legal placement needs no new text: `columnMoved` and `groupMoved` name the
  place where the unit landed.

`WjGridTexts` is public: the new keys are required members, so an app that supplies its own
complete texts must add them. The API report `etc/wj-grid.api.md` is regenerated in PR 2.

### 8. The chooser

`ChooserRow.sideStart` and `sideEnd` are replaced by `up` and `down`, each a
`ChooserStep { readonly possible: boolean; readonly keptIn: string | null }`: `possible` when the
list of placements has a step in that direction, `keptIn` the header of the kept group that stops
it (§ 7), else `null`. `atEdge(row, direction)` becomes `!row[direction].possible`. `ChooserRow`
is internal to the library.

### 9. Developer warnings

In `grid/dev-warnings.ts`, a new check `warnOfSplitKeptGroups`, key `kept-group-split:<groupId>`:
the declared column order (the `columns` input, without `order`) splits a kept group on a side.
It names the group and says the grid shows it in one run. A saved `order` is user data and never
warns. `DevWarningInputs` gains `columnGroups` (already there) and nothing else: the check builds
`MoveGroups` itself from `columns` and `columnGroups`, with every column on side `none`.

A group id declared twice already warns (`group-duplicate:<id>`) and the first declaration wins;
its message gains "including `keepTogether`".

### 10. Decisions of other designs this one amends

Each gets an "Amended by #447" note in the design and, where it states the rule, in
`src/README.md`.

| Design | Decision | Old rule | New rule |
| --- | --- | --- | --- |
| #262 | D1 | `effectiveOrder` is the order the grid shows | the arranged order (`regather` of it) is; writing rules unchanged |
| #262 | D8 | move mode is entered only from Move column | also from Move group |
| #262 | D9 | one function, `move`, moves one id | `moveBlock` moves a unit's ids; targets come from the legal placements |
| #262 | D10 | a column has a menu when sortable, resizable or hideable (or always-shown with a chooser) | also when the grid has `reorderColumns` and the column is in a group |
| #262 | D15 | a gesture ends when its column stops being shown | unchanged, with the origin column as a group unit's column |
| #264 | D10 | group cells answer no sort, resize, move, menu or drag | a press on a group cell can start a drag; no sort, resize or menu |
| #264 | D11 | no column feature reaches a group cell | the drag reaches it, through `[data-wj-grid-group]` |
| #264 | § 10, Moving row | a column can leave its group; move mode never stops at a group's edge | not when the group is kept together; move mode stops at a kept group's edge |
| #264 | § 11 | a group cell triggers no column feature | except the drag |
| #264 | Non-Goals, #447 entry | groups can always be split | done by #447 |
| #264 | Alternatives, "Group cells that answer column features" | rejected for #264 | the drag part is taken by #447 |

Unchanged, and said so in the notes: #264 § 5 and § 7, the Header menu row of § 10, and the
Non-Goal "A header menu on group cells" (#449).

### 11. Rules that are easy to get wrong

- `keepTogether` is not inherited: an inner group is kept together only when it says so. An outer
  kept group still keeps its inner groups inside it, because their columns are its columns.
- A group unit belongs to its ancestors, so a group can move only inside its nearest kept
  ancestor, and an inner group that is not kept together can still be split by single-column
  moves into it.
- Pinning, hiding and collapse are untouched. A pinned member makes the group two runs, one per
  side, and the check holds per side.
- RTL changes only the key mapping and the x of each placement; placements are in logical order.
- No group cell gets `data-wj-grid-cell`; group cells are found through `ownFocusTarget` and
  `data-wj-grid-group` (#264 D11).

## Risks

| Risk | Mitigation |
| --- | --- |
| The first confirmed move rewrites an app's stored `order` with regathered groups, which an app that diffs `order` may not expect. | TSDoc on the `order` input and on `keepTogether`; CUJ 6 in the specs; a release note. |
| `regather` and everything downstream of `effectiveIds` run on every pin change and every column change. | `regather` returns its input when nothing is split, so unchanged orders stop at signal equality. A spec measures `legalPlacements` and `regather` on 30 columns at under 1 ms (Goal 7). |
| PR 1 rewrites every move path at once. | PR 0 moves code first with no behaviour change; PR 1 keeps every existing move, drag and chooser spec unchanged in its expectations, and adds property specs (§ PR 1). |
| Screen readers read group moves poorly. | The NVDA, JAWS and VoiceOver pass of Goal 7 before #447 closes; texts are plain sentences like the column ones. |
| D7 gives a menu, and a 48 px header row, to grouped columns that had none. | Only in grids with `reorderColumns` and groups; the header height is already 48 px whenever any header has a menu, so most such grids see no change. |
| Forced colours hide the `.moving` outline on group cells or the drop line. | Both use the existing forced-colour rules (`Highlight`); Goal 7 checks them. |
| Header bounds are measured at drag start; a reflow during the drag (font load, scrollbar) moves the edges. | Same as today's column drag; unchanged. |

## Alternatives Considered

### Where a split saved order is fixed

- **Write the regathered order to `order` on load.** The saved order would match the screen at
  once. Rejected by author: it breaks #262 D1, under which the grid writes `order` only when the
  user moves something, and it can loop with an app that stores `order` and passes it back as an
  input on every change.
- **Regather for display only, and leave the move paths on the saved order.** The smallest
  change to the column model. Rejected by author: the move paths would compute targets in an
  order the user does not see, so a drop would land away from the drop line.
- **Leave a split saved order split.** No new code on load. Rejected by author: a kept group in
  two runs has no single run to stay inside, so legality is undefined.
- **Gather a split group at its first column.** One simple rule. Rejected by author: after an
  unpin, or with a new declared member, it moves the group to the lone column instead of the lone
  column to the group (CUJ 7), a move the user did not make.
- **Insert a new declared member next to its kept group** as a separate rule in
  `effectiveOrder`. Rejected by author: gathering around the longest run (D3) already gives that
  result, with no second rule.
- **A separate `arrangedIds` signal next to `effectiveIds`.** Rejected by author: every reader
  must use the arranged order, and two signals invite a reader to pick the wrong one.

### How a move meets a kept group

- **Refuse an illegal drop** instead of moving it to the nearest legal place. Rejected by author:
  a drag that ends with nothing happening reads as broken.
- **One "nearest legal place" rule for every path.** Rejected by author: an arrow press that
  would land inside a kept group falls back to the unit's own place, so a column in front of the
  group could never pass it. Keys step through the list of placements instead.
- **Two positional rules ("nobody enters", "nobody leaves") over a list of gaps by index.** The
  first draft of this design. Rejected by author: the rules needed a special case for nested kept
  groups, and a gap index went stale when the app wrote `order` during a gesture. One check over
  `MoveTarget` (D4) covers both.
- **Fold gaps between the same shown columns into one** and pick the one nearest a shown column.
  Rejected by author: it moved the landing among hidden columns away from #262 D9; D5 keeps it.
- **Require each kept group to be one run across pin sides.** Rejected by author: a pinned
  member could then move almost nowhere, and it contradicts #264 D7.
- **Make `keepTogether` also forbid pinning one member,** or pin the whole group with it.
  Rejected by author: pinning may break a group (#264 D7), and pinning a whole group belongs to
  #449.

### How a group is moved

- **Put group ids in `order`.** Rejected by author: it breaks #264 Goal 1 and changes the
  saved-state shape of #266.
- **A group unit that gathers every fragment of the group on its side.** It would also mend a
  group the user split. Rejected by author: the unit would have several places at once, so its
  outline, its position and its own place have no single answer.
- **Group moves only for kept groups.** Rejected by author: a
  plain group is as useful to move; the fragment-run unit (D6) makes it well defined.
- **A header menu on group cells with one "Move group" item.** Rejected by author: it needs the
  glyph, a menu target type, new key routing and the `aria-haspopup` question of #449, for one
  item that the leaf menu can hold.
- **Separate `GroupMoveMode` and `GroupDrag` classes.** Rejected by author: they would repeat the
  drag threshold, the edge scroll, every cancel path and the announcements.
- **Shift+ArrowLeft and Shift+ArrowRight on a header.** Rejected by author: a second keyboard way
  to move next to move mode, which the key contract makes the only one.
- **Ship group moves after #449.** Rejected by author: it blocks #447 on the whole group menu.

### Tie-breaks

- **On a drag tie between two placements, the one in the direction of travel.** Rejected by
  author: the unit's own place wins a tie, which is stable when the pointer rests on an edge.

### Naming

- **`locked`, `fixed`, `pinned` or `moveAsUnit`** instead of `keepTogether`. Rejected by author:
  the first three read as locking a position or as pinning, and `moveAsUnit` does not say that
  outside columns are kept out of the group.

## Detailed Implementation Plan

Paths are relative to `projects/wj-grid/src` unless they start with `client/` or `docs/`.
PR 0 starts after #264's last PR is on `develop`. Each PR is a branch off the latest `develop`
(`447-column-arrangement`, `447-arranged-order`, `447-group-moves`), with commits starting
`#447`, and passes `npm run lint`, `npm test`, the library build and the Sonar quality gate
before merge. Test names cite this design's decisions (`D4`) and the decisions they amend.

### PR 0: split the column model (no visible change)

| File | Change | Why |
| :--- | :--- | :--- |
| `grid/column-arrangement.ts` (new) | `class ColumnArrangement`, constructed with `{ declaredIds, order, chosenSides }` signals. Moved as they are: the private effective order, `previewState`, `preview`, `effectiveIds`, `displayOrder`, `previewMove`, `clearPreview`, `movingId`. | `column-model.ts` is 484 lines and PRs 1–2 add a job to exactly this part (`CODING_STANDARDS.md`, file size). |
| `grid/column-model.ts` | Builds a `ColumnArrangement` and forwards the moved reads and commands, so `ColumnReads` and `ColumnCommands` do not change. `move` stays here. | Features keep reading one column model through their ports (ADR-0007); one writer of `order`. |
| `grid/column-arrangement.spec.ts` (new) | The effective order, preview and `displayOrder` specs of `column-model.spec.ts`, moved unchanged. | Specs follow the code they test. |
| `grid/column-model.spec.ts` | Loses the moved specs. | Same. |
| `grid/README.md`, `src/README.md` (Parts list, next to `ColumnModel`) | Name `ColumnArrangement` and what it owns. | Both READMEs list the parts of `grid/`. |

### PR 1: the arranged order and the legality check (inert for apps)

| File | Change | Why |
| :--- | :--- | :--- |
| `core/logic/column-moves.ts` (new) | `MoveUnit`, `MoveGroups`, `Placement`; `unitIds`, `moveBlock`, `isArranged`, `regather`, `legalPlacements`, `nearestPlacement(placements, bounds, x, rtl)`, `limitGroup(unit, direction, order, groups, sides)` (the kept group of § 7, or `null`). Pure, no Angular import. Reuses `chainOf` and `pinSideOf`. | The single implementation of D2–D6. |
| `core/logic/column-moves.spec.ts` (new) | Table specs per function, including: `regather` keeps the longest run and the earliest on a tie, inner groups first, sides' slots kept, returns its input when nothing is split; `legalPlacements` for an outside column (crosses a kept group in one placement), a member (stops at its edges), nested kept groups (kept outer and plain inner, plain outer and kept inner, both kept), two kept groups side by side, a hidden member at a kept group's edge (the outside column lands before the hidden member), unknown ids, a pinned member; the #262 worked example (A, B hidden, C) in both directions gives the same targets as `shownStep`; `nearestPlacement` with a tie. Property specs over random orders: `regather` is idempotent and its result is arranged; every legal placement's result is arranged. A timing spec: 30 columns under 1 ms. | D2–D6, Goal 3, Goal 7. |
| `core/logic/column-order.ts` | `move` delegates to `moveBlock`. `MoveContext` becomes `{ placements: readonly Placement[]; rtl: boolean }`; `applyMoveKey(target, key, context)` keeps its signature and `MoveKeyResult`, and steps to the next or edge placement. `dropTarget` is removed in favour of `nearestPlacement`; `shownStep`, `shownEdge` and `listStep` are removed in this PR. | Every key, click, drop and list target goes through the placements. |
| `core/logic/column-order.spec.ts` | The key-table and drop specs rewritten on placements, with the same expected targets for a grid with no kept group. | Shows that column moves keep their behaviour. |
| `core/model/wj-grid-column-group.ts` | `keepTogether?: boolean`, marked `@internal` in its TSDoc for this PR. | Specs can declare kept groups; apps cannot rely on it yet. |
| `core/contracts/column-commands.ts` | `MovePreview` becomes `{ unit, target }`; `ColumnReads` gains `movingIds: Signal<ReadonlySet<string>>` and `legalPlacements(unit): readonly Placement[]`; `effectiveIds` TSDoc says it is the arranged order. | The contract of every move path. |
| `grid/column-arrangement.ts` | `effectiveIds` returns `regather(…)`; `moveGroups` from `declaredGroups` (passed in by `ColumnModel`); `legalPlacements(unit)`; `displayOrder` applies `moveBlock` with the unit's ids; `movingId` becomes `movingIds`. | D2, D4. |
| `grid/column-model.ts` | Passes `declaredGroups` to `ColumnArrangement`; forwards `movingIds` and `legalPlacements`. | Same. |
| `grid/column-arrangement.spec.ts` | `effectiveIds` equals the effective order when no group is kept; a split kept group is shown in one run and nothing is written; `displayOrder` with a column preview; `displayOrder` after an app write to `order` during a preview re-reads the anchor; `movingIds`. | D2, CUJ 6. |
| `features/reordering/move-mode.ts` | `columnInMode` becomes `unitInMode` (column units only in this PR); key steps read `legalPlacements`; `placeFromHeaderClick` uses `nearestPlacement`, or the first or last placement for another side; `placeOf` takes a unit; on `'limit'`, `limitGroup` adds `keptInGroup` to the announcement. | D9, D10, Goal 5. |
| `features/reordering/column-press.ts`, `features/reordering/column-drag.ts` | `ColumnPress` holds a `unit`; the drag computes `nearestPlacement` from the measured bounds and draws the line at the chosen placement's edge. | D9. |
| `features/column-chooser/column-chooser-state.ts` | `onChooserMove` steps through `legalPlacements` of a column unit, every declared column of the side counted as shown; `chooserRows` fills `up` and `down`. | D11. |
| `features/column-chooser/wj-grid-column-chooser.ts`, `.html` | `sideStart`/`sideEnd` become `up`/`down` (§ 8); a blocked button with `keptIn` gets its description element and `aria-describedby`. | Goal 3, chooser. |
| `core/contracts/move-mode-port.ts` | `columnModel` picks `movingIds` and `legalPlacements` instead of `preview`'s column field. | Ports name what each feature reads (ADR-0007). |
| `core/contracts/column-drag-port.ts` | `columnModel` picks `legalPlacements`; `moving.placeOf` takes a unit. | Same. |
| `core/contracts/column-chooser-port.ts` | `columnModel` picks `legalPlacements` and `moveGroups`. | Same. |
| `core/i18n/wj-grid-texts.ts` | `keptInGroup` in English and Italian (§ 7). | Goal 5. |
| `core/i18n/wj-grid-intl.spec.ts` | Both languages define `keptInGroup`. | Every key in each language. |
| `grid/wj-grid.html` | `.move-mode` reads `movingIds().size > 0`; `.moving` reads `movingIds().has(column.id)`. | `movingId` is gone. |
| `grid/wj-grid-moving.spec.ts` | Existing specs unchanged in expectations. New: with a kept group, ArrowRight crosses it in one press (CUJ 1); a member stops at its edge and the announcement ends with "stays in group Contact" (CUJ 2); Home and End stop at the group's edges; a click on the middle of a kept group lands at the nearer edge; the same in RTL. | Goal 3, keys. |
| `grid/wj-grid-dragging.spec.ts` | Existing specs unchanged. New: the drop line is drawn only at legal placements; a drop over the middle of a kept group lands at the nearer edge (CUJ 3). | Goal 3, drag. |
| `grid/wj-grid-chooser.spec.ts` | Existing specs unchanged. New: Move down on the column before a kept group lands after the group; Move down on a group's last member is disabled and described by "stays in group Contact". | Goal 3, chooser. |
| `grid/wj-grid-groups.spec.ts` | A saved order that splits a kept group is shown in one run and writes nothing; Enter in move mode with no move writes nothing; the first confirmed move writes the regathered order (CUJ 6); a pinned member splits the group per side; unpinning it brings it back to its group (CUJ 7). | Goal 2, D3. |
| `src/README.md` | `core/logic/column-order.ts` list (line 141) loses `shownStep`, `shownEdge`, `listStep` and `dropTarget`; `core/logic/column-moves.ts` is listed. | The parts list names what exists. |
| `features/column-chooser/README.md` | `onChooserMove` steps through the legal placements (lines 52 and 59). | The README names the removed helpers today. |
| `features/reordering/README.md` | The move paths choose among the legal placements. | Feature READMEs describe each feature's rules. |

### PR 2: group moves and the public option

| File | Change | Why |
| :--- | :--- | :--- |
| `core/model/wj-grid-column-group.ts` | `keepTogether` public. TSDoc: off by default, not inherited, governs moves only; pinning, hiding and collapse still split or shrink the group; a saved `order` that splits it is shown gathered and rewritten on the first confirmed move. The example gains a kept group. | D1, Goal 1. |
| `features/reordering/move-menu-items.ts` | `moveMenuItems(reorder, shownCount, groups, texts)` also builds the "Move group" items of D7; `MoveItemId` becomes `'move' \| \`move-group:${string}\``. | D7. |
| `features/reordering/move-menu-items.spec.ts` | One item per group in the chain, innermost first; disabled when only the own place is legal; none without `reorderColumns`. | Same. |
| `features/reordering/move-mode.ts` | `offersItems(column)` per D7; `runMenuItem` enters move mode on a group unit with the menu's column as origin; group texts for start, step, limit, confirm and cancel. | D7, D8, Goal 5. |
| `core/contracts/move-mode-port.ts` | `columnModel` picks `moveGroups` and `headerOf` for group headers. | The item labels and texts name the group. |
| `features/reordering/column-drag.ts` | `canStartPress` accepts `[data-wj-grid-group]` outside `[data-wj-grid-no-sort]`; the unit is the group cell's group, with the first shown column under the cell as origin. | D9. |
| `grid/wj-grid-dragging.spec.ts` | A press on a group cell starts a drag past the threshold; a press on the toggle never does. | Same. |
| `grid/grid-view.ts` | `GroupRowCell` (lines 32–45) gains `moving: boolean`, true when every shown column of the fragment is in `movingIds`. | The template reads view data, never logic. |
| `grid/grid-view.spec.ts` | `moving` on a group cell. | Same. |
| `grid/wj-grid.html` | Group cells bind `.moving`; the press handler already sends header presses to `ColumnDrag`. | Visible state of a group move. |
| `grid/wj-grid-groups.scss` | The dashed `.moving` outline and its forced-colours rule apply to group cells, as in `wj-grid.scss` for leaf headers. | Not by colour alone; Goal 7. |
| `core/i18n/wj-grid-texts.ts` | `menuMoveGroup`, `groupMoveStarted`, `groupPosition`, `groupMoved`, `groupMoveCancelled`, English and Italian, as § 7. | Goal 5. |
| `core/i18n/wj-grid-intl.spec.ts` | The new keys in both languages; `span` 1 and 2 for each group text. | Same. |
| `grid/dev-warnings.ts`, `grid/dev-warnings.spec.ts` | `warnOfSplitKeptGroups` (§ 9) and its specs: warns once for a declared split, never for a saved `order`, never for a whole kept group; the duplicate message names `keepTogether`. | Goal 6. |
| `grid/wj-grid.ts` | TSDoc of the `order` input: kept groups are shown in one run without writing, and the first confirmed move writes the order as shown. | Apps that store `order` must know why it changes. |
| `grid/wj-grid-groups.spec.ts` | Drag a group cell before another group; hidden members are carried (CUJ 4); a press on the toggle never drags and a drag never toggles; a group moves only inside its nearest kept ancestor (CUJ 5); a plain group split by the user moves only the dragged fragment. Specs asserting #264 D10, D11 or § 10 rewritten and named "amended by #447". | Goal 4. |
| `grid/wj-grid-moving.spec.ts` | "Move group" from the menu; arrows, Home, End, Enter, Escape, Tab and clicks on a group unit; a click on a group cell confirms; a click on a header of the unit confirms without moving; RTL; the announcements; collapsing the group so the origin column is hidden ends the mode silently, collapsing it so another member is hidden does not. | Goal 4, Goal 5, D8, D10. |
| `grid/wj-grid-menu.spec.ts` | A grouped column that is neither sortable, resizable nor hideable has a menu with `reorderColumns` and none without. | D7. |
| `projects/wj-grid/etc/wj-grid.api.md` | Regenerated (`keepTogether`, new `WjGridTexts` keys). | The public API report. |
| `src/README.md` | Column groups section: `keepTogether` and the arranged order; key contract: "Move group"; the invariants at lines 366–371 get "Amended by #447" notes per § 10. | The README is the library's user guide. |
| `features/reordering/README.md` | Group units, the menu items, the drag from a group cell. | Feature README. |
| `docs/designs/wj-grid-262-column-reorder.md` | "Amended by #447" notes on D1, D8, D9, D10 and D15, per § 10. | The amended design says where its rules changed. |
| `docs/designs/wj-grid-264-column-groups.md` | "Amended by #447" notes on D10, D11, § 10 (Moving row), § 11, the #447 Non-Goal and the Alternatives entry "Group cells that answer column features"; a line saying § 5, § 7 and the Header menu row are unchanged. | Same. |
| `docs/analysis/10-wj-grid.md` | #447 marked done in the roadmap. | The roadmap tracks shipped issues. |
| `client/projects/app/src/app/dev/patterns/patterns.ts`, `client/projects/app/src/app/dev/patterns/patterns.html` | A grid with a kept group, a plain group and a collapsible kept group, all movable. | Goal 7, the manual checks. |

### After the last PR

1. Run the manual checks of Goal 7 on `/dev/patterns`, including NVDA, JAWS and VoiceOver on
   group moves and forced colours on the outline and the drop line.
2. Close #447 with the links to the PRs. #448–#451 already track the rest.

---

*Drafted with EGM*
