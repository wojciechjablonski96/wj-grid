# resizing

## Overview

Designs: [`wj-grid-445-split-column-resizing.md`](../../../../../docs/designs/wj-grid-445-split-column-resizing.md),
[`wj-grid-448-column-group-resizing.md`](../../../../../docs/designs/wj-grid-448-column-group-resizing.md).

Columns are resized in four ways: dragging a header edge, double-clicking it to fit, keyboard
resize mode (Ctrl+Enter or Cmd+Enter), and the width items of the header menu. A group cell that
spans a resizable column resizes its fragment by the first three (#448): the width is shared
among the fragment's resizable columns. Every resize works on a `ResizeSubject`
(`resize-subject.ts`), read once as it begins. Four classes share the work:

- `ColumnResizing` (`column-resizing.ts`) is the one gesture owner and menu contributor the grid
  registers. It keeps no gesture state of its own: it builds the three parts below, asks the press
  first and the mode second in every hook, and holds what involves both, as named methods: the
  click that hands a press over to resize mode (`handOverToMode`), the press that confirms resize
  mode first (`settleBeforePress`), and the double-click fit (`onHandleDblClick`). It writes the
  width (`commit`) and ends every resize (`finishResize`).
- `HandleDrag` (`handle-drag.ts`) is the pointer press on a handle (`Press`, `press.ts`): its
  listeners, its animation frame, Escape during the press, and the two flags that tell whether
  the last two presses dragged. It reaches `ColumnResizing` through `DragCallbacks`, since its
  work starts in pointer listeners, and clears its own press on every path. `UserScroll`
  (`user-scroll.ts`) tells it how far the user scrolled the grid meanwhile.
- `ResizeMode` (`resize-mode.ts`) is keyboard resize mode, the Ctrl+Enter that enters it
  included: the key switch, steps, the fit draft, cancel, confirm and placing the edge. It returns
  a `ModeOutcome` (none, finish, commit, reset) that `ColumnResizing` carries out.
- `ResizeWidths` (`resize-widths.ts`) holds the width operations all three use, with no state:
  `columnOf`, `currentWidth`, `fitWidth`, `groupSubject`, `currentSubject`, `cellOf`, `edgesOf`,
  `isStuck`, `widthAt`, `draftWidths`, `fitWidths`, `share` and `say`.

`ColumnModel` owns the width draft shown during a gesture and the `widths` model.
`widthMenuItems` (`width-menu-items.ts`) builds the width items.

Reordering registers two owners (`ColumnDrag`, `MoveMode`) because its drag and move mode never
pass control to each other. Resizing registers one: a click on a handle turns the press into
resize mode with no idle moment between them, which only one owner can do.

## Interface

- Built with `ResizingPort<T>` (`../../core/contracts/resizing-port.ts`); each part takes it too:
  - the host, the injector, the texts, the announcer, the declared columns and the root font
    size;
  - the column reads (`resolved`, `widths`, `draft`, `headerPlan`, `resizedWidth`,
    `solvedWidths`) and commands
    (`resizeMany`, `resetWidth`, `resetWidths`, `resetAllWidths`, `setDraft`, `clearDraft`);
  - `busy` and `endGesture`, and the click gate's `clear` and `swallowNext`;
  - the tooltip commands and the focus commands (`active`, `activate`, `activateGroup`,
    `holds`);
  - `MenuStatus.close`, which is late-bound to the header menu;
  - the DOM accessors.
- A `GestureOwner` (`GestureOwnerBase`):
  - `isActive` and `columnId`, derived from the two parts' signals;
  - `onKey`, which takes every key during a press or in resize mode, and Ctrl+Enter on a
    resizable header or group cell otherwise;
  - `end`, `onPointerDownElsewhere` (resize mode places the edge), `onHostResize`,
    `onFocusLeft` (resize mode confirms) and `suppressesTooltip`.
- From the template: `onHandlePointerDown`, `onHandleDblClick`, `onGroupHandlePointerDown`,
  `onGroupHandleDblClick`.
- `fitSubjectIds`: the ids of the columns the press or resize mode changes, which the column
  window keeps rendered so a fit measures their cells (#267, D4).
- Commands: `enterResizeMode`, `confirmResize`, `fit`, `resetWidth`, `reset`, `resetAllWidths`,
  `finishResize`.
- Implements `MenuContributor`, fourth in menu order: Resize, Fit to content, Reset width,
  Reset all widths.

## Invariants

- The resize handle's `pointerdown` runs before the host's, since it is on a child.
- A press drags only past `DRAG_THRESHOLD` (4 px). During the gesture the width lives in the
  draft. `widths` is written once, when the gesture ends with a width different from the
  original (`commit`), never during a drag.
- During a press, Escape releases it. After a drag, Escape also restores the width and
  announces the cancel. Every other key waits.
- A handle that goes during its press or drag ends it, with nothing written (#750).
- Resize mode goes through `applyResizeKey` (`../../core/logic/resize-width.ts`):
  - arrows move the edge 0.5 rem, or 4 rem with Shift: the inner one of a column stuck to the end;
  - Home goes to the minimum and End fits;
  - Delete or Backspace reset;
  - Enter and Tab confirm, Escape cancels;
  - the keys in `IGNORED`, Shift+F10 and modified arrows do nothing (`isIgnoredInModalMode`,
    `../../core/logic/mode-keys.ts`, shared with move mode).
- `ResizeMode.onKey` is a `switch` over the key table's effect, one named step per row
  (`applyStep`, `applyFit`, `cancel`), returning a `ModeOutcome` that `ColumnResizing` runs
  (reset, confirm, finish).
- Fit to content gives the width End gives in resize mode.
- At most one of press and resize mode is on, except inside `handOverToMode`, where both are on
  the same column for one synchronous step: the mode is entered, the header is focused, then the
  press is cleared. In dev mode an effect warns if both stay on.
- A press always starts with resize mode off: `settleBeforePress` confirms it first.
- Each press shifts the dragged flags once: detaching a press shifts them, clearing it does not.
- A finished resize writes, announces, cancels pending announcements, leaves the mode, clears
  the gate, then clears the draft. `announcer.cancel()` drops only a delayed announcement, so
  the width just announced stays. Detaching a press runs before releasing the pointer capture.
- The parts import down only: `HandleDrag` and `ResizeMode` import `ResizeWidths`, none imports
  `ColumnResizing` or another part (`no-restricted-imports` in `../../../eslint.config.js`).
- No resize starts while another gesture runs (`busy`).
- A drag measures from the cell's edge that stays, as it was at the press: the leading one, or the
  trailing one of a column stuck to the end, whose handle is on its inner edge (#718). That edge
  moves too with flexible columns before it, or in a grid scrolled to its end (#544).
- A scroll of the user during the drag is added to the pointer's place, so the edge stays under it
  (#740). `UserScroll` leaves out the scroll the browser moves when the content gets narrower, and
  is read before each draft. A stuck column does not scroll: whether it is stuck is asked at each draft,
  since the drag itself can make its side too wide to stick, or narrow enough.
- A press given up with Escape swallows the click that follows.
- A resize changes one target; a group target changes only the resizable shown children of its
  fragment.
- Every draft of a group resize is computed from the widths when the resize began.
- The children's widths sum to the group width asked for, rounded to 1/16 rem and within the
  group's bounds.
- A finished resize writes `widths` once, with only the entries that changed. Delete in resize
  mode on a group removes its columns' entries in one write (D8).
- In resize mode, focus stays on the header or group cell; focus leaving it confirms.

## Side Effects

- Pointer capture (`capturePointer`, `../../core/logic/capture-pointer.ts`), listeners on the
  document and on the handle from the press to its end (`followPointer`, same file), a `scroll`
  listener on the grid for as long, and `requestAnimationFrame` during a drag.
- Reads layout to fit (`measureFit`) and to place the edge.
- Writes `widths` through `ColumnModel`. Announces through `GridAnnouncer`. Closes the header
  menu when Resize runs from it.

## Verification

- `width-menu-items.spec.ts`, `user-scroll.spec.ts`
- The DOM specs `../../grid/wj-grid-resizing.spec.ts`, `../../grid/wj-grid-group-resizing.spec.ts`
  and `../../grid/wj-grid-menu.spec.ts`. In
  the describe block "hand-offs between press and mode", two tests pin the hand-offs:
  - "a click on the handle of a truncated header enters resize mode without opening the
    tooltip" (the order of the click hand-off);
  - "a double-click after a click then a drag does not fit" (the dragged flags).
- Run: `ng test wj-grid --include='**/features/resizing/**/*.spec.ts'`
- By hand, on the live examples: a screen reader pass of resize mode.
