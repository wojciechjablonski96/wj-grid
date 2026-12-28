# wj-grid #450: column groups in the column chooser

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-03
- **Issue:** [#450](https://github.com/wojciechjablonski96/wj-grid/issues/450); split from
  [#264](https://github.com/wojciechjablonski96/wj-grid/issues/264)
- **Builds on:** [#262 column chooser and reorder](./wj-grid-262-column-reorder.md),
  [#264 column groups](./wj-grid-264-column-groups.md),
  [#447 kept groups and group moves](./wj-grid-447-keep-together-group-moves.md),
  [#449 header menu on groups](./wj-grid-449-group-header-menu.md)
- **Related designs:** [#263 pinning](./wj-grid-263-column-pinning.md),
  [#402 internal architecture](./wj-grid-402-internal-architecture.md)
- **Library rules:** [ADR-0007](../analysis/adr/0007-grid-library.md),
  [`CODING_STANDARDS.md`](../../projects/wj-grid/CODING_STANDARDS.md)

---

## Overview

The column chooser (#262) lists every declared column with a checkbox and, with
`reorderColumns`, Move up and Move down. It knows nothing of column groups (#264): a grid with
"Details" over Amount and Date shows three flat rows, and hiding Details takes two clicks.

This design adds group rows to the chooser:

- **A group row** above each run of the group's columns in the list, indented by depth, with a
  checkbox that shows or hides every column of the group (checked, unchecked or mixed);
- **Move up and Move down on a group row**, which move the run as one block;
- **A column hidden by its group's state** (#264 collapse) reads as not shown, and ticking it
  opens or closes the group so that it shows;
- **Hide group** in the group cell's header menu, which #449 left to this issue.

The list stays in display order, split by pin side, as today. A group whose columns are not
next to each other (a column dragged out, or a column pinned) has one group row per run, the
way the header has one group cell per fragment.

The behaviour follows the column panel of existing data grids, used as a reference for behaviour only: a
group row with a checkbox that selects its children, three states, and a move of the group as
one block. No code, text or option names come from another grid.

### Delivery

| PR  | Content                                                                                               | Visible change                |
| :-- | :---------------------------------------------------------------------------------------------------- | :---------------------------- |
| 0   | This design                                                                                           | none                          |
| 1   | Group rows and their checkboxes; collapse-hidden rows; Hide group; texts; the demo on `/dev/patterns` | groups in the chooser         |
| 2   | Move up and Move down on group rows                                                                   | move a group from the chooser |

### Terms

Terms from earlier designs, with the same meaning:

- **Declared column, effective order, arranged order** (#262, #447 D2): the columns the app
  gives, the user's order of them, and that order with each kept group in one run per side.
- **Fragment** (#264 D9): a group cell over one run of adjacent shown columns.
- **Kept group** (#447): a group with `keepTogether`, whose columns no move separates.
- **Collapse-hidden** (#264 D5): a column that its group's open state hides (`showWhen`), shown
  in the chooser with the "collapsed" reason.

New terms:

- **Run:** in the chooser's list, a sequence of adjacent rows on one pin side whose columns all
  belong to a group. A group has one run per place where its columns sit together. Runs nest: a
  run of an outer group contains the runs of its inner groups.
- **Group row:** the row at the top of a run, with the group's header, its checkbox and, with
  `reorderColumns`, its move buttons.
- **Counted members:** the columns of a group (inner groups included, all runs) whose checkbox
  the group checkbox drives: those the user can hide and that the group's open state does not
  hide.

## The Problem

- **Many clicks.** Hiding a group of five columns means five checkboxes, and the list gives no
  sign of which columns belong together.
- **A checkbox that seems to do nothing.** A collapse-hidden column shows a checked box with the
  reason "Hidden: depends on its group's state" (#264 D5). Unticking writes `visibility`, ticking
  it again changes nothing on screen. When the group's toggle is gone (every column of the other
  state hidden by the user), there is no way to bring the column back at all.
- **No group move.** #447 left moving a whole group from the chooser to this issue: a kept group
  can only be moved from its header cell or menu.
- **No Hide group.** #449 left it to the rules this issue settles.

In the code, `ColumnChooserState.chooserRows` is a flat `ChooserRow[]`, one per declared column,
and `WjGridColumnChooser` renders one `<li>` per row.

## Goals

- One click shows or hides a whole group, from the chooser or the group cell's menu.
- The chooser shows which columns belong to which group, at 360 px with 200 % text.
- A collapse-hidden column can always be brought back from the chooser.
- With `reorderColumns`, a group moves one place up or down as one block; a kept group moves
  only that way.
- No change to a chooser over a grid without groups.

## Non-Goals

- **A membership tree.** The list does not gather a group's columns under one row when they
  are apart; see D1 and Alternatives.
- **Expand and collapse in the list.** Group rows do not fold their runs: the list is short
  enough to scroll, and a fold would be a second open state next to the group's own.
- **Search or filter in the chooser.** A separate feature.
- **Drag and drop in the list.** Moves stay on buttons, as in #262.
- **Pinning from the chooser.** Pin stays in the header menu (#263, #449); rows keep showing
  the pinned side.
- **Group header customisation** (#451).

## Decisions

- **D1. A flat list with group rows per run.** The list keeps the order the grid shows, split by
  pin side (#262, #263). A group row is inserted above each run of its columns; a group split by
  a move or a pin gets a group row for each run, as it gets a group cell for each fragment. A
  membership tree was rejected: once a column is dragged out of its group, the tree would show
  it inside the group while the grid shows it outside, and a move across tree levels has no
  meaning in the grid (see Alternatives).
- **D2. Runs are built over declared columns.** A hidden column stays in its run, as it stays
  in the list. So a run in the chooser can be longer than the matching fragment in the header,
  never split where the header is not, except by a hidden column of another group (which breaks
  the run in both).
- **D3. Nested lists, shallow indentation.** Each run is a nested `<ul>` inside the group row's
  `<li>`, so screen readers read the level and the count ("list, 3 items"). Each level indents
  by 1 rem; levels past the second do not indent further, so the label keeps room at 360 px with
  200 % text. The group row's header is in the same type as a column's, weight 500.
- **D4. The group checkbox acts on the whole group.** Like pin and move in #449 D5, the group
  checkbox is a choice about the group: it shows or hides every counted member, all runs
  included, in one `visibility` write. Every group row of the group shows the same state:
  - checked when every counted member is checked, unchecked when none is, mixed otherwise
    (`indeterminate` on the input, read as "mixed");
  - ticking an unchecked or mixed box shows all counted members; unticking a checked box hides
    them; choosing a state the members already have writes nothing;
  - with no counted member (every member always shown or collapse-hidden), the box is
    `aria-disabled` with the reason "Cannot be hidden", as a column row.
    The always-shown column is never counted, so a group never hides it.
- **D5. A collapse-hidden column reads as not shown, and ticking it shows it.** This amends
  #264 D5. The row's box is unchecked, with the reason "Hidden: depends on its group's state",
  and stays enabled even for a column the user cannot hide. Ticking it writes, in this order,
  `visibility` (`true`, only when the user had hidden it) and the group's open state, to open
  for a `showWhen: 'open'` column and to closed for a `'closed'` one. Other columns of the group
  may hide as a result; their rows say so. A column the user hid can leave its group no longer
  collapsible, so its row is a plain unchecked one; ticking it also writes the open state when
  the shown column would otherwise be collapse-hidden. Rows hidden by `hideBelow` keep today's
  rule: checked, with the reason, since only width brings them back.
- **D6. Group rows move a run.** With `reorderColumns`, a group row has Move up and Move down.
  They move the run as a group unit (`{ kind: 'group', groupId, originId }`, #447) whose origin
  is the run's first column, one legal place among the declared columns of its side, as column
  rows do (#447 D11). A button that a kept outer group stops is disabled and names it
  (`keptInGroup`). Column rows inside a kept group keep their rule: they move inside the group
  and never leave it.
- **D7. Hide group in the header menu.** `ColumnChooserState` gives a group cell's menu a Hide
  group item, before Columns…, when a counted member is shown. It hides the counted members
  in one write, as D4 unticking. Focus then goes to the group cell over the same origin column if
  it is still shown, else to the leaf header now at the origin column's place (else the previous
  one), as Hide column does (#262). It adds one more item that gives a group cell a menu (#449
  D4).
- **D8. Texts.** New, in English and Italian:
  - `menuHideGroup(group)`: "Hide group Details", "Nascondi gruppo Details";
  - `groupShown(group)`, `groupHidden(group)`: "Details shown", "Details mostrato"; "Details
    hidden", "Details nascosto". The column texts cannot be reused: in Italian they agree with
    "colonna" (feminine), a group is "gruppo" (masculine), as in #449 D8;
  - `chooserShownOpening(column, group)`, `chooserShownClosing(column, group)`: "Start shown,
    Shift opened", "Start mostrata, Shift aperto"; "Hours shown, Shift closed", "Hours
    mostrata, Shift chiuso" (D5).
    The group row's move buttons reuse `chooserMoveUp` and `chooserMoveDown` with the group header,
    and a group move announces `chooserPosition` with the group header and the position of its
    first column.
- **D9. Focus after a move stays on the button.** As for a column row, the same button keeps
  focus once the rows have moved. A group row is tracked by `groupId` and origin column; when a
  move merges two runs of the same group, the button of the merged run's group row takes focus.

## Critical User Journeys (CUJs)

### CUJ 1: Hide a group from the chooser (PR 1)

"Details" spans Amount and Date. The user opens Columns…: the list shows Name, then the group
row "Details" with Amount and Date indented under it. They untick Details: one `visibility`
write hides both, both rows read unchecked, and "Details hidden" is announced. Ticking it again
shows both and announces "Details shown".

### CUJ 2: A group with one column hidden (PR 1)

The user unticks Date only. The Details box reads "mixed". Ticking Details shows Date again;
Amount, already shown, is not written.

### CUJ 3: Bring back a collapse-hidden column (PR 1)

"Shift" is closed, so Start (`showWhen: 'open'`) is hidden and Hours (`'closed'`) shown. In the
chooser Start reads unchecked, "Hidden: depends on its group's state". The user ticks it: Shift
opens, Start shows, Hours hides, and "Start shown, Shift opened" is announced. Hours now reads
unchecked with the same reason.

### CUJ 4: A group split by a pin (PR 1)

The user pinned Amount to the left. The chooser's start side lists Details with Amount; the
unpinned part lists Details again with Date. Both Details boxes show the same state; unticking
either hides Amount and Date.

### CUJ 5: Move a kept group from the chooser (PR 2)

"Contact" is kept together and spans Phone and Email. With `reorderColumns`, the user presses
Move up on the Contact row: Phone and Email move one place up as a block, focus stays on the
button, and "Contact, position 2 of 7" is announced. Move up on the Phone row moves it above
Email but never out of Contact; at the top of Contact the button is disabled with "stays in
group Contact".

### CUJ 6: Hide group from the header menu (PR 1)

On the "Details" cell the user opens the group menu and chooses Hide group: Amount and Date
hide, focus moves to the header now in Amount's place, and "Details hidden" is announced.

## Technical Plan (Architecture)

### 1. The chooser tree (PR 1)

A pure function in `core/logic/chooser-tree.ts` turns the declared columns in list order into
nested runs:

```ts
type ChooserNode =
  | { readonly kind: "column"; readonly id: string }
  | {
      readonly kind: "group";
      readonly groupId: string;
      readonly originId: string; // the run's first column
      readonly depth: number; // 0 for a top-level group
      readonly children: readonly ChooserNode[];
    };

function chooserTree(
  ids: readonly string[], // declared ids in list order (pinSideOrder of effectiveIds)
  chains: ReadonlyMap<string, readonly string[]>, // MoveGroups.chains, outermost first
  sides: ReadonlyMap<string, WjGridPin>,
): readonly ChooserNode[];
```

It walks the ids keeping a stack of open runs. For each column it keeps the open runs that are a
prefix of the column's chain on the same side, closes the others, and opens a run for each
remaining group of the chain. A change of pin side closes every open run. An id with no chain is
a top-level column.

### 2. Rows (PR 1)

`ChooserRow` keeps its fields. Its `checked` changes for a collapse-hidden column (D5), and a new
field says what its box does:

- `boxAction: 'toggle' | 'reveal' | 'none'`: `toggle` writes `visibility` (today's hideable row),
  `reveal` shows a collapse-hidden column (D5), `none` for a column that cannot be hidden
  (`aria-disabled`). `hideable` is replaced by it.

A new `ChooserGroupRow`:

- `key` (`<groupId>:<originId>`), `groupId`, `header`, `depth`;
- `state: 'checked' | 'unchecked' | 'mixed'`, `canToggle` (some counted member, D4);
- `position` and `count`: the run's first column's place in the list of columns, and their
  number;
- `up`, `down`: `ChooserStep`, as for columns (D6).

`chooserRows` becomes `chooserTree: readonly ChooserItem[]`, where a `ChooserItem` is
`{ kind: 'column', row: ChooserRow }` or
`{ kind: 'group', row: ChooserGroupRow, children: readonly ChooserItem[] }`. The group state is
computed once per group (all its runs), then shared by its rows.

### 3. Writes (PR 1, moves in PR 2)

- `ColumnCommands.setVisibleMany(ids, visible)`: one `visibility` update; no write when every
  id already has that value. `setVisible(id, visible)` calls it.
- `ColumnChooserState.onChooserGroupToggle({ groupId, visible })`: the counted members whose
  value differs, one `setVisibleMany`, then `groupShown` or `groupHidden`.
- `onChooserToggle` on a `reveal` row: `setVisible(id, true)` when the user had hidden it, then
  `setGroupOpen(groupId, showWhen === 'open')`, then `chooserShownOpening` or
  `chooserShownClosing`.
- `onChooserGroupMove({ groupId, originId, direction })` (PR 2): the step from
  `legalPlacements(unit, 'declared')`, then `move(orderWith(unit, target, 'declared'))`.
  `orderWith` gains the `among` parameter that `legalPlacements` already has: today it finds the
  unit's ids among the shown columns, which loses a run whose origin is hidden.
- Hide group (D7): `groupMenuItems` adds `hide-group` when a counted member of the fragment's
  group is shown; `runGroupMenuItem` writes as D4 unticking and moves focus.

### 4. Template and styles (PR 1)

`wj-grid-column-chooser.html` renders the items through one `ng-template` that calls itself for
a group's children. A group `<li>` holds the group row (label, checkbox, move buttons, reason)
and a nested `<ul class="list nested">`. The checkbox sets `[indeterminate]` for `mixed` and
`aria-checked` is left to the browser. Ids for descriptions use the item's index path, never a
column or group id.

`wj-grid-column-chooser.scss`: `.nested` has `padding-inline-start: 1rem`, and `0` from the third
level on (D3); the group header has `font-weight: 500`. Touch sizes and forced colours as for
column rows.

`WjGridColumnChooser` gains the outputs `toggleGroup` (`{ groupId, visible }`) and, in PR 2,
`moveGroup` (`{ groupId, originId, direction }`). It never emits `toggleGroup` when `canToggle`
is false, and stops the box changing (`preventDefault`) as for a column that cannot be hidden.

### 5. Interaction with other features

| Feature            | Effect                                                                                          |
| ------------------ | ----------------------------------------------------------------------------------------------- |
| Visibility (#262)  | One more write path: the group box and Hide group, through `setVisibleMany`.                    |
| Collapse (#264)    | The chooser can write the open state (D5); `chooserCanReset` already counts `openColumnGroups`. |
| Kept groups (#447) | Column rows unchanged; group rows move kept groups as one block (D6).                           |
| Header menu (#449) | Hide group on group cells (D7).                                                                 |
| Pinning (#263)     | Pin sides split runs (D1); rows keep the pinned note.                                           |
| Reset columns      | Unchanged: it clears order, visibility, pinning and open groups.                                |

### 6. Invariants added to `features/column-chooser/README.md`

- The list is the declared columns in display order, split by pin side, with a group row above
  each run of a group's columns (D1, D2).
- A group's rows all show the same state, computed over its counted members in every run (D4).
- A group box never writes the always-shown column, a column that cannot be hidden, or a
  collapse-hidden one.
- A collapse-hidden row is unchecked and its box writes the open state that shows it (D5).

## Risks

- **A long list.** Group rows add lines; a grid with many small groups gets a longer list. The
  list already scrolls inside the dialog; folding was left out on purpose (Non-Goals).
- **Repeated group rows can puzzle.** A group split in three shows three "Details" rows. They
  mirror the three cells in the header, and all show the same state, so they read as one group.
- **D5 changes the grid from the chooser.** Ticking a collapse-hidden column hides the other
  state's columns. The announcement names the group's new state, and the affected rows show the
  reason.
- **`indeterminate` support.** All target browsers expose an indeterminate checkbox as "mixed";
  checked with NVDA, JAWS and VoiceOver before PR 1 merges.

## Alternatives Considered

- **A membership tree** (one row per group, every member under it, wherever it sits): simpler
  to read when nothing moved, wrong once a column is dragged out or pinned apart, and Move up
  and Move down across levels have no meaning in the grid. Rejected by author (D1).
- **The group box acting on its run only:** a split group would need one click per run to hide,
  and the boxes of one group could disagree. Rejected by author (D4), following #449 D5.
- **Keeping the collapse-hidden row checked** (#264 D5 as is): leaves no way back when the
  group's toggle is gone. Rejected by author (D5).
- **Folding group rows:** a second open state next to the group's own collapse, more keys, and
  little gain in a dialog that already scrolls. Rejected by author.
- **`role="tree"`:** a tree needs arrow-key navigation and one tab stop, which a list of form
  controls does not have; nested lists give the levels without it. Rejected by author.

## Detailed Implementation Plan

### PR 1: group rows, Hide group

- `core/logic/chooser-tree.ts` (new), `.spec.ts`: `chooserTree` (§ 1): nested groups, a split
  group, a pin side change, columns in no group, a hidden column of another group breaking a run.
- `core/contracts/column-commands.ts`, `grid/column-model.ts`, `.spec.ts`: `setVisibleMany`;
  `setVisible` calls it.
- `core/contracts/column-chooser-port.ts`: `moveGroups`, `setVisibleMany`, `setGroupOpen`,
  `groupHeaderOf`.
- `core/i18n/wj-grid-texts.ts`, `wj-grid-intl.spec.ts`: the D8 texts, English and Italian.
- `features/column-chooser/column-chooser-state.ts`: `chooserTree`, group state, `boxAction`,
  `onChooserGroupToggle`, the reveal path of `onChooserToggle`, Hide group items and run.
- `features/column-chooser/column-menu-items.ts`, `.spec.ts`: `hide-group` before `columns`.
- `features/column-chooser/wj-grid-column-chooser.ts`, `.html`, `.scss`, `.spec.ts`: § 4.
- `grid/wj-grid.html`, `grid/wj-grid.ts`: bind `chooserTree` and `toggleGroup`.
- `grid/wj-grid-column-chooser.spec.ts` or a new `grid/wj-grid-group-chooser.spec.ts`: CUJ 1,
  2, 3, 4, 6; keyboard; announcements; a grid without groups unchanged.
- `features/column-chooser/README.md`: § 6; `features/header-menu/README.md`: Hide group.
- `docs/designs/wj-grid-264-column-groups.md`: D5 amended by #450.
- `projects/app/src/app/dev/patterns`: the grouped grid gets a chooser with a hideable group.
- `src/README.md`: chooser and header menu sections.

### PR 2: group moves

- `grid/column-arrangement.ts`, `grid/column-model.ts`, `core/contracts/column-commands.ts`:
  `orderWith(unit, target, among)`; spec for a run whose origin is hidden.
- `features/column-chooser/column-chooser-state.ts`: `up`, `down` of group rows,
  `onChooserGroupMove`.
- `features/column-chooser/wj-grid-column-chooser.ts`, `.html`: move buttons on group rows,
  `moveGroup`, focus kept after a move (D9).
- `grid/wj-grid-group-chooser.spec.ts`: CUJ 5; a split group merged by a move; a kept outer
  group stopping an inner group's move.
- `docs/designs/wj-grid-447-keep-together-group-moves.md`: the chooser non-goal marked done.
- `docs/analysis/10-wj-grid.md`: #450 done.

## Verification Plan

- Unit specs for `chooserTree`, the group state, `setVisibleMany`, `orderWith` with `among`.
- DOM specs for each CUJ, the keys in the dialog, and focus after each action.
- By hand on `/dev/patterns`: 360, 840 and 1280 px; keyboard only; light and dark; 200 % font
  size; RTL (indentation from the right).
- Screen readers: NVDA with Firefox, JAWS with Chrome, VoiceOver with Safari. A group row reads
  its state ("mixed"), and a nested list reads its level and count.
