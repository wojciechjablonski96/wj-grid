# tree

## Overview

Rows in a tree (#286, design in `docs/designs/wj-grid-286-tree-data.md`): `TreeToggle` opens and closes rows, and
`ChildLoads` loads what is under one when the user opens it. The
tree itself is made in `core/logic/row-tree.ts` and held by `grid/tree-rows.ts`.

## Interface

- Reads `TreeTogglePort`: the tree and what is open, the active cell, the name of a row and the texts.
- Implements `KeyHandler`, before editing: Enter, Left and Right on the label cell of a row, or on its card.
- `onMouseDown`, `onClick`: the button of a row. `expanded`, `labelOf`: what the template draws of it. `setAllOpen`: for
  the grid's API. `openAround`: opens the closed rows above one, silently, for the find (#882, D7).

- `ChildLoads.start(node)`: asks the app; `follow()`, in an effect: rows that come and go; `stop()`: with the grid. It
  writes what came of each load, which `grid/tree-rows.ts` holds, and tells `TreeToggle` to close a row.

## Invariants

- A load starts from the user only: a row with some to load is closed whatever `openRows` says, or open for a filter.
- One load at a time for a row. It is over at the first answer; what comes later does nothing.
- Only writer of `openRows`, and of what is closed while the user filters (`closedInFilter`), which never reaches
  `openRows`.
- In a tree that a server sends (#885), a row opens at once, and [content-gap](../content-gap/README.md) asks for what
  is under it. `openedByUser` keeps what the user opened: in a grid as tall as its rows only those are asked for.
- The button is no widget of its cell: a press on it leaves the focus on the cell, and starts no range, selection or
  edit.
- A key does what it does in other cells when there is nothing to open, close or go up to.

## Side Effects

- Writes the two models, moves the focus to a parent, and announces.

## Verification

- `../../grid/tree-rows.spec.ts`, `../../grid/tree-loads.spec.ts`, `../../core/logic/row-tree.spec.ts`,
  `../../grid/remote-tree.spec.ts`, `../../grid/remote-tree-view.spec.ts`, `../../grid/remote-tree-rows.spec.ts`
- Run: `ng test wj-grid --include='**/*tree*.spec.ts'`
