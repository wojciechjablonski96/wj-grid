# content-gap

## Overview

The rest of a content that a server gives block by block (#785, D4, D5; #885, D15): what the user asks for, the row that
stands for what is not here, and what is said when it comes. A content is what is in a group, whose key is the path, or under a row of a tree, whose key is its id.

## Interface

- `ContentLoads` (`content-loads.ts`): `open(key)`, the user opened a content; `more(key)`, the user pressed the row for
  the rest of it; `faceOf(key)`, what that row shows; `onRead`, `onFailed`: what came of a request; `follow()`, in an
  effect: contents that are closed or replaced; `stop()`: with the grid.
- `GapRows` (`gap-rows.ts`): the keys and the click of that row. Enter and a click ask for more, Left goes to the row
  it is under. Implements `KeyHandler`, before `RowGrouping` and `TreeToggle`.
- Reads `ContentLoadsPort`: the port of the remote rows, and what is known of a content.
- `WjGridContentGap`: the text and the button of that row.

## Invariants

- Blocks that come because of scrolling, which `grid/content-queue.ts` asks for, are not announced, only those the user
  asked for.
- A content that is closed gives up what is under way for it.
- It knows neither groups nor trees: a gap row says what it is the rest of (`contentKey`) and what it is under
  (`parentKey`), and the features that have them say which key is opened.

## Side Effects

- Asks the server through the port, announces, and gives failures to the error handler.

## Verification

- `gap-rows.spec.ts`, `wj-grid-content-gap.spec.ts`, `../../grid/remote-group-gap.spec.ts`,
  `../../grid/remote-row-groups.spec.ts`, `../../grid/remote-tree.spec.ts`
- Run: `ng test wj-grid --include='**/*{content-gap,group-gap,gap-rows}.spec.ts'`
