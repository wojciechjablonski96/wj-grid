# row-grouping

## Overview

Rows in groups (#285, design in `docs/designs/wj-grid-285-row-grouping.md`): `RowGrouping` opens and
closes groups and changes what the rows are grouped by. The groups themselves are made in
`core/logic/group-rows.ts` and held by `grid/row-groups.ts`.

## Interface

- Reads `RowGroupingPort`: the row at an index, whether a group is open, the levels in effect, the
  active cell and the texts; the grid writes `openRowGroups` and `groupBy` for it.
- Implements `KeyHandler`, between resizing and collapsing: Enter on any cell of a group row; Left and Right
  on its label, or on the whole card.
- Implements `MenuContributor`: "Group by", "Stop grouping by" and "Stop grouping"
  (`group-menu-items.ts`).
- `onClick`: a click on a label. `setAllOpen`: for the grid's API. `groupOnlyBy`: the select beside the
  sort control. `openAround`: opens the closed groups around a row, silently, for the find (#882, D7).
- `StuckGroups` (`stuck-groups.ts`): the copies of group rows that stay under the header, for the eyes only; the
  positions are computed in `core/logic/stuck-groups.ts`.
- `GroupLoads` (`group-loads.ts`, #785): asks a server for the content of a group that the user opens,
  or for more of it, and announces what comes of it; `WjGridGroupGap` is the row for the rest of a
  group, with its button.
- `WjGridRowGroupLabel`: the public directive of the template of a label.

## Invariants

- A key or a click on a label writes `openRowGroups` once, and says what it did.
- A user who groups goes to the first page; one who opens a group stays on the page.
- The footer of a group (`GroupFooter`) opens and closes nothing: Left on its label goes to the group.
- The row for the rest of a group (`GroupGap`) opens and closes nothing either: Enter and a click ask
  for more, Left goes to the group.
- Rows that come because of scrolling are not announced, only those the user asked for.
- Left and Right do what they do in other cells when there is nothing to open, close or go up to.
- Entries of `groupBy` without effect are kept.

## Side Effects

- Writes the two models through the port, and announces.

## Verification

- `../../grid/row-grouping.spec.ts`, `../../grid/stuck-groups.spec.ts`, `../../grid/row-groups.spec.ts`,
  `../../grid/remote-row-groups.spec.ts`, `../../grid/remote-group-gap.spec.ts`,
  `../../grid/remote-group-reload.spec.ts`, `../../grid/remote-group-rows.spec.ts`,
  `wj-grid-group-gap.spec.ts` and
  `../../core/logic/group-rows.spec.ts`
- Run: `ng test wj-grid --include='**/row-group*.spec.ts'`
