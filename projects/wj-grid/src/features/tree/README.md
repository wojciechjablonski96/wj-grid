# tree

## Overview

Rows in a tree (#286, design in `docs/designs/wj-grid-286-tree-data.md`): `TreeToggle` opens and closes rows. The
tree itself is made in `core/logic/row-tree.ts` and held by `grid/tree-rows.ts`.

## Interface

- Reads `TreeTogglePort`: the tree and what is open, the active cell, the name of a row and the texts.
- Implements `KeyHandler`, before editing: Enter, Left and Right on the label cell of a row, or on its card.
- `onMouseDown`, `onClick`: the button of a row. `expanded`, `labelOf`: what the template draws of it. `setAllOpen`: for
  the grid's API.

## Invariants

- Only writer of `openRows`, and of what is closed while the user filters (`closedInFilter`), which never reaches
  `openRows`.
- The button is no widget of its cell: a press on it leaves the focus on the cell, and starts no range, selection or
  edit.
- A key does what it does in other cells when there is nothing to open, close or go up to.

## Side Effects

- Writes the two models, moves the focus to a parent, and announces.

## Verification

- `../../grid/tree-rows.spec.ts`, `../../core/logic/row-tree.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/*tree*.spec.ts'`
