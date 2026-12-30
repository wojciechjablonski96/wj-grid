# side-panel

## Overview

`WjGridSidePanel` (`wj-grid-side-panel.ts`, #292) is a public sibling of the grid: the list of its columns and its
filters, always in view.

## Interface

- Selector `wj-grid-side-panel`. Inputs `for` (required, a template reference to a `wj-grid`) and `label`.
- Finds the grid's `PanelPort` (`../../core/contracts/panel-port.ts`) with `gridPortsOf`. `GridPanel`
  (`../../grid/grid-panel.ts`) is the grid's side.

## Invariants

- It writes nothing itself: `ColumnChooserState`, `GridFiltering` and `FilterDialogState` do, as from the menus.
- Each action first ends a gesture of the grid, and closes its menu and its tooltip (D8). A drag in the list
  does it at a release that moves; one that is given up leaves the gestures of the grid alone (#858, D2).
- Its ids have a prefix of its own: the column chooser may show the same list over it (D9).
- After a filter is removed focus is on the button of its column; after all, on the first one (D10).
- What the grid says while focus is in the panel is said by the live region of the panel (D11).

## Side Effects

- Registers a voice with the `GridAnnouncer`, until it goes or `for` changes.
- A warning in development when `for` is not a grid, or a filter is opened while the grid is not shown.

## Verification

- `src/grid/side-panel.spec.ts` and `src/grid/drag-in-column-list.spec.ts`, on a real grid.
