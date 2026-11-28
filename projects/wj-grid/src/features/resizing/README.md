# resizing

## Overview

`ColumnResizing` (`column-resizing.ts`) resizes columns in four ways: dragging a header edge,
double-clicking it to fit, keyboard resize mode (Ctrl+Enter or Cmd+Enter), and the width items of
the header menu. It owns the resize gesture: a press on a handle (`Press`, `press.ts`) or resize
mode. `ColumnModel` owns the width draft shown during the gesture and the `widths` model.
`widthMenuItems` (`width-menu-items.ts`) builds the width items.

## Interface

- Built with `ResizingPort<T>` (`../../core/contracts/resizing-port.ts`):
  - the host, the injector, the texts, the announcer, the declared columns and the root font
    size;
  - the column reads (`resolved`, `widths`, `draft`, `headerOf`, `resizedWidth`) and commands
    (`resize`, `resetWidth`, `resetAllWidths`, `setDraft`, `clearDraft`);
  - `busy` and `endGesture`, and the click gate's `clear`;
  - the tooltip commands and the focus commands (`active`, `activate`, `holds`);
  - `MenuStatus.close`, which is late-bound to the header menu;
  - the DOM accessors.
- A `GestureOwner` (`GestureOwnerBase`):
  - `pressed` and `resizeMode`;
  - `onKey`, which takes every key during a press or in resize mode, and Ctrl+Enter on a
    resizable header otherwise;
  - `end`, `onPointerDownElsewhere` (resize mode places the edge), `onHostResize`,
    `onFocusLeft` (resize mode confirms), `suppressesTooltip` and `columnId`.
- From the template: `onHandlePointerDown`, `onHandleDblClick`.
- Commands: `enterResizeMode`, `confirmResize`, `fitColumn`, `resetWidth`, `resetAllWidths`,
  `finishResize`.
- Implements `MenuContributor`, second in menu order: Resize, Fit to content, Reset width,
  Reset all widths.

## Invariants

- The resize handle's `pointerdown` runs before the host's, since it is on a child.
- A press drags only past `DRAG_THRESHOLD` (4 px). During the gesture the width lives in the
  draft. `widths` is written once, when the gesture ends with a width different from the
  original (`commit`), never during a drag.
- During a press, Escape releases it. After a drag, Escape also restores the width and
  announces the cancel. Every other key waits.
- Resize mode goes through `applyResizeKey` (`../../core/logic/resize-width.ts`):
  - arrows step 0.5 rem, or 4 rem with Shift;
  - Home goes to the minimum and End fits;
  - Delete or Backspace reset;
  - Enter and Tab confirm, Escape cancels;
  - the keys in `IGNORED`, Shift+F10 and modified arrows do nothing (`isIgnoredInModalMode`,
    `../../core/logic/mode-keys.ts`, shared with move mode).
- `onResizeKey` is a `switch` over the key table's effect, one named step per row
  (`applyStep`, `applyFit`, `resetWidth`, `confirmResize`, `cancelResize`).
- Fit to content gives the width End gives in resize mode.
- Announcement order: a commit announces, then `finishResize` cancels pending announcements.
- No resize starts while another gesture runs (`busy`).

## Side Effects

- Pointer capture (`capturePointer`, `../../core/logic/capture-pointer.ts`) and
  `requestAnimationFrame` during a drag.
- Reads layout to fit (`measureFit`) and to place the edge.
- Writes `widths` through `ColumnModel`. Announces through `GridAnnouncer`. Closes the header
  menu when Resize runs from it.

## Verification

- `width-menu-items.spec.ts`
- The DOM specs `../../grid/wj-grid-resizing.spec.ts` and `../../grid/wj-grid-menu.spec.ts`
- Run (from `client/`): `ng test wj-grid --include='**/features/resizing/**/*.spec.ts'`
- By hand, on the demo grid: a screen reader pass of resize mode.
