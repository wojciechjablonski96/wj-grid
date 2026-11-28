# pinning

## Overview

`ColumnPinning` (`column-pinning.ts`) puts the pin items in the header menu and runs them.
`pinMenuItems` (`pin-menu-items.ts`) builds the items. `ColumnModel` owns the `pinning` model and
the pin layout (`../../core/logic/pin-layout.ts`). This feature owns no state.

## Interface

- Built with `PinningPort<T>` (`../../core/contracts/pinning-port.ts`):
  - the texts, `announceLater` and `pinColumns`;
  - the column reads (`resolved`, `chosenSides`, `pinLayout`, `pinnedWidth`, `widthRem`,
    `headerOf`) and the command `pin`;
  - `activate` and `isRtl`.
- Implements `MenuContributor`, third in menu order, with `pinColumns` only:
  - Pin left and Pin right, radios with the current side checked;
  - Unpin, for a pinned column.

## Invariants

- The pin items never give a column a menu on their own (`offersItems` is false).
- Sides are logical (start and end), and labels are physical (left and right, swapped in RTL).
- A pin that would pause its side is disabled, with a hint. The checked radio of a paused side
  says so.
- One write to `pinning` per choice.

## Side Effects

- Writes `pinning` through `ColumnModel`. Announces the result after focus is back on the
  header.

## Verification

- `column-pinning.spec.ts`, `pin-menu-items.spec.ts`
- The DOM spec `../../grid/wj-grid-pinning.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/features/pinning/**/*.spec.ts'`
