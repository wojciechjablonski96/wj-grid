# pinning

## Overview

`ColumnPinning` (`column-pinning.ts`) puts the pin items in the header menu, of a column or of a
group cell (#449), and runs them.
`pinMenuItems` (`pin-menu-items.ts`) builds the items. `ColumnModel` owns the `pinning` model and
the pin layout (`../../core/logic/pin-layout.ts`). This feature owns no state.

## Interface

- Built with `PinningPort<T>` (`../../core/contracts/pinning-port.ts`):
  - the texts, `announceLater` and `pinColumns`;
  - the column reads (`resolved`, `chosenSides`, `pinLayout`, `pinnedWidth`, `widthRem`,
    `headerOf`, `moveGroups`) and the commands `pin` and `pinMany`;
  - `activate`, `activateGroup` and `isRtl`.
- Implements `MenuContributor`, third in menu order, with `pinColumns` only:
  - Pin left and Pin right, radios with the current side checked;
  - Unpin, for a pinned column.
- On a group cell (#449), the same items act on every shown column of the group, all fragments
  included: the side they all share is checked, none when they differ, and Unpin is offered
  unless all are unpinned.

## Invariants

- The pin items never give a column a menu on their own (`offersItems` is false); with
  `pinColumns` they give every group cell one (`offersGroupItems`, #449 D4).
- Sides are logical (start and end), and labels are physical (left and right, swapped in RTL).
- A pin that would pause its side is disabled, with a hint. The checked radio of a paused side
  says so.
- One write to `pinning` per choice, a group's columns included (`pinMany`).
- A side is disabled when pinning the column, or the whole group, there would pause it
  (`wouldPause` over several ids).

## Side Effects

- Writes `pinning` through `ColumnModel`. Announces the result after focus is back on the
  header, or on the group cell over the group's origin column.

## Verification

- `column-pinning.spec.ts`, `pin-menu-items.spec.ts`
- The DOM specs `../../grid/wj-grid-pinning.spec.ts` and `../../grid/wj-grid-group-menu.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/features/pinning/**/*.spec.ts'`
