# collapsing

## Overview

`GroupCollapsing` (`group-collapsing.ts`) opens and closes a collapsible column group (#264,
PR 2) from its header cell: Enter on the focused group cell, or a click on its toggle. It owns no
state: `ColumnModel.setGroupOpen` is the only writer of the `openColumnGroups` model.

## Interface

- Built with `CollapsingPort<T>` (`../../core/contracts/collapsing-port.ts`):
  - the texts and the announcer;
  - the declared column groups, for the header that is announced;
  - `collapsibleGroups`, `resolved`, `moveGroups` and `setGroupOpen` from `ColumnModel`;
  - `busy` from the gestures, and the active cell.
- `canToggle(groupId)`: whether collapse applies to the group.
- `toggle(groupId)`: from a click on the toggle. Does nothing while a gesture is running.
- Implements `KeyHandler`, between resizing and sorting: `onKey` takes Enter on a focused group
  cell that collapse applies to, without Shift, Ctrl, Cmd or Alt. A held Enter toggles once.

## Invariants

- Collapse applies to a group when a member other than the always-shown column has a `showWhen`
  other than `'always'`, and a column stays shown both open and closed (`collapseStates` in
  `../../core/logic/group-collapse.ts`). Its members are its columns and, when one of its child
  groups has such a `showWhen`, the child groups too (#888, D8). Otherwise the group has no toggle, no `aria-expanded`,
  and Enter passes (CUJ 6).
- A group starts closed. A toggle writes `openColumnGroups` once, with the group's new state.
- Each fragment of a split group carries the same `aria-expanded`.
- Focus stays on the group cell. The fragment under the origin column may move, the group does
  not.
- A column is hidden when any group around it hides it. A group inside keeps its own state while
  the one around it is closed.
- The announcement names the group and the number of the columns now shown in it, at any depth.
- The user's visibility wins over `showWhen`: a column the user shows or hides stays so in both
  states. Reset columns clears `openColumnGroups`.

## Side Effects

- Writes `openColumnGroups` through `ColumnModel.setGroupOpen`, which reaches the consumer
  through two-way binding.
- Announces through `GridAnnouncer`.

## Verification

- `group-collapsing.spec.ts`
- `../../core/logic/group-collapse.spec.ts` and `../../core/logic/column-groups.spec.ts`
- The DOM specs `../../grid/wj-grid-groups.spec.ts` (CUJ 5 and 6) and
  `../../grid/wj-grid-nested-groups.spec.ts` (#888, D8)
- Run: `ng test wj-grid --include='**/features/collapsing/**/*.spec.ts'`
