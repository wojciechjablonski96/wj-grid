# wj-grid #262: column reordering, visibility and column chooser

- **Author:** Wojciech Jablonski
- **Status:** Implemented
- **Later changes:** [design 402](./wj-grid-402-internal-architecture.md) replaced the shared `Gesture` (`gestureView`, `setGesture`) with
  `GestureList` and one `GestureOwner` per feature (`ColumnDrag`, `MoveMode`), `placeClick`
  with the `ClickGate`, and `menu-item.ts` (`MenuItemId`, `columnItems`, `widthItems`,
  `runMenuCommand`) with `MenuContributor` and `*-menu-items.ts` per feature; `MenuState` is
  `HeaderMenuState`. `ResizeKey` is `ModeKey` (#430); resizing is in [design 445](./wj-grid-445-split-column-resizing.md).
- **Amended by #447** ([design 447](./wj-grid-447-keep-together-group-moves.md), § 10): D1, the grid shows the arranged order (`regather` of
  `effectiveOrder`); D8, Move group enters move mode too; D9, `moveBlock` moves a unit's ids to
  a legal placement; D10, a grouped column has a menu when the grid has `reorderColumns`; D15,
  a group unit's gesture ends when its origin column stops being shown.
- **Date:** 2026-11-14
- **Issue:** [#262](https://github.com/wojciechjablonski96/rota/issues/262)

---

## Overview

`wj-grid` (`client/projects/wj-grid`, roadmap in
[`docs/analysis/10-wj-grid.md`](../analysis/10-wj-grid.md)) is a virtual, keyboard-navigable
WAI-ARIA grid. Phase 2 has delivered sorting (#260), resizing (#261) and the header menu (#265).
Today the columns are shown in the order the app declares them, and a column is hidden only
when `hideBelow` (#259) says the grid is too narrow for it. The person using the grid cannot
change either.

This design lets that person move columns, hide and show them, and manage both in one column
chooser. The motivation is that the grid be complete before its open-source release (#298), not
a specific Rota table. The roadmap still forbids extracting the package before the phase 1-2 API
has been used in Rota (`10-wj-grid.md:306-307`); this design does not change that gate.

The design adds:

- **Two new two-way models**, like `sort` and `widths`: `order`, the column ids in display order
  (`[]` means "the declared order"), and `visibility`, a sparse record `{ [id]: boolean }` of the
  user's choices (a missing entry means the column's declared `visible`, default `true`). The
  app persists them; the grid never writes them on load.
- **Opt-in switches**, like every feature so far: a column can be hidden only with
  `hideable: true`; the grid lets columns move only with `reorderColumns: true`. A grid that
  sets neither looks and behaves as it does today.
- **The always-shown column** (the `rowHeader`, else the first declared column) can be moved but
  never hidden, by the user or by `hideBelow`. So a grid always shows at least one column, by
  construction.
- **`hideBelow` wins.** A user cannot show a column that is too wide for the grid; the user's
  choice stays saved and applies again when the grid is wide enough.
- **The column chooser:** a modal dialog listing every column, with a checkbox for each hideable
  column, Move up and Move down, a "hidden for lack of space" hint and Reset columns. It opens
  from the header menu (Columns…) or from the app through a small API object, `WjGridApi`.
- **A column group in the header menu:** Move column, Hide column, Columns….
- **Move mode**, which works like resize mode: arrows move the column, Enter keeps the new place,
  Escape puts it back. A click or tap on another header places the column before or after it.
  Move mode is a convenience; the chooser is the path every user can rely on.
- **Mouse drag** of a header, written with pointer events, without `@angular/cdk`. Pen and touch
  move columns through move mode and the chooser.

### Delivery

One design, four PRs, in this order. Each PR leaves the grid usable and documented.

| PR   | Content                                                                                                                                                                                                                                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PR 1 | Models and visibility: `order`, `visibility`, the `visible` and `hideable` column options, `reorderColumns`, the pure `column-order.ts` (effective order, move, steps) with table specs, the always-shown rule, dev-mode warnings, and the roadmap edits (touch, CDK, models). No new UI: an app can drive both models from outside. |
| PR 2 | The column chooser, `WjGridApi` with `openColumnChooser()`, and the menu's Hide column and Columns… items: checkboxes, Move up and Move down, the reason texts, Reset columns. This is the first PR a user can see.                                                                                                                  |
| PR 3 | Move mode: the Move column item, the move keys, click or tap on a header to place, the shared gesture state, RTL, the header keys table.                                                                                                                                                                                             |
| PR 4 | Mouse drag: the drag threshold shared with resize, the drop position from measured headers, the drop line, edge auto-scroll, cancel by Escape, `pointercancel` or a grid resize, RTL. It may ship after #262 is closed.                                                                                                              |

### Terms

- **Declared column, declared order:** an entry of the `columns` input, and the order of that
  input.
- **Effective order:** the order the grid starts from for display: the saved `order`,
  deduplicated, with declared columns missing from it merged in (D3). Unknown ids stay in it;
  they are skipped only when the order is mapped to columns. With `order` empty it is the
  declared order.
- **Shown column:** a declared column the grid renders now. A column is shown when the user has
  not hidden it and `hideBelow` does not hide it. Shown columns are the entries of `resolved()`
  (`wj-grid.ts:319`), and they are what `aria-colindex` counts.
- **Hidden by the user / hidden for lack of space:** the two reasons a column is not shown. A
  column can be both.
- **Always-shown column:** the `rowHeader` column, else the first declared column
  (`alwaysShown`, `wj-grid.ts:294-297`). It is chosen from the declared order, never from the
  user's order.
- **Hideable column:** a column with `hideable: true` that is not the always-shown column.
- **Unknown entry:** an id in `order` or `visibility` that matches no declared column. The grid
  keeps it, as `widths` does ([#261 § 1](./wj-grid-261-resizing.md#1-public-api)), so a column
  that comes back finds its place and choice.
- **Move mode:** the state in which the arrows move one column, entered from the menu's Move
  column item.
- **Pending move:** what move mode holds: the moving column and its target (an anchor column
  and a side), or no target yet. The grid shows the effective order with the pending move
  applied, and writes `order` only when the mode is confirmed.
- **Column chooser, chooser:** the dialog of this design that lists every declared column.
- **Header menu, item, glyph, opener:** as in [#265](./wj-grid-265-header-menu.md#terms).
- **Touch mode, resize mode:** as in [#265](./wj-grid-265-header-menu.md#terms) and
  [#261](./wj-grid-261-resizing.md#terms).
- **No-sort part:** an element inside a header marked `data-wj-grid-no-sort` (today the resize
  handle and the menu glyph, `wj-grid.html:58, 68`); a click on it never sorts.
- **Header tooltip:** the tooltip that shows a truncated header's full text on hover (#258);
  it is hidden during gestures.

## The Problem

### For people using the grid

- A person who works mostly with three columns of a ten-column table cannot hide the other
  seven. On a laptop the table scrolls sideways for columns they never read.
- A person who compares two columns that the app declared far apart cannot bring them next to
  each other.
- An app that hides a column by default gives the user no way to see it; the grid needs a way
  for the user to show it.
- When `hideBelow` hides a column on a narrow screen, nothing tells the person that the column
  exists. They cannot tell a column that is hidden from one that is not there.
- A keyboard or screen reader user needs a way to move a column that does not depend on a
  pointer, and a pointer user needs one that does not depend on dragging (WCAG 2.5.7): both have
  to exist before mouse drag does.
- A touch user cannot drag a header without fighting the grid's horizontal scrolling, so touch
  needs its own way to move a column far, in a few taps.

### In the code

Line references in this document are relative to `client/projects/wj-grid/src/` at `bb907ca`,
unless a path says otherwise.

1.  **The display order is the declared order.** `shownColumns` (`wj-grid.ts:313-317`) filters
    `columns()` and keeps its order; the `columns` input is documented "in display order"
    (`wj-grid.ts:227`). Every index the grid uses (focus, `aria-colindex`, the header row, the
    cells) comes from `resolved()`, which is built from `shownColumns`. There is no place to put
    a user order today without changing what `columns` means.
2.  **Hiding has one cause.** `hiddenIds` (`wj-grid.ts:303-310`) hides a column only when the
    grid is narrower than its `hideBelow`, and never hides the always-shown column. A user's
    choice is a second cause, and the two have to combine without letting a grid show nothing.
    If a user could hide the always-shown column and the only column left had `hideBelow`, a
    narrow grid would show no column, `recoverFocus` would return nothing
    (`grid-navigation.ts:109-111`) and the grid would lose its Tab stop.
3.  **Sorting reads `columns()`.** The sort keys and the row comparison use the declared
    columns, not the shown ones, so a key on a hidden column keeps working (#260 D3). Moving or
    hiding a column must not re-sort the rows.
4.  **The header menu has two closed groups.** The item and group types in
    `header-menu/menu-item.ts:6-26` are closed unions (`sort`, `width`), and `runMenuCommand`
    (`wj-grid.ts:1048-1080`) switches over them. `hasMenu` (`wj-grid.ts:983-985`) gives a menu,
    a glyph, `aria-haspopup` and the menu hint only to sortable or resizable columns, and the
    header row grows only when some column is sortable or resizable (`wj-grid.ts:548-552`).
5.  **A hidden column has no header.** Every command so far starts from a column's header. Once
    a column is hidden by the user, nothing in the grid can bring it back unless something
    outside the header lists it.
6.  **Header gestures are separate flags.** Resize mode (`resizeMode`, `wj-grid.ts:495`), the
    pressed handle (`pressed`, `:497`), the `placeClick` suppressor (`:505`) and the rule "no
    menu in resize mode" (`openMenu`, `:1004`; #265 D9) are separate state. A move mode and a
    drag added the same way would double the checks each key and pointer handler makes.
7.  **Every text key is required.** `WjGridTexts` has 28 keys, all required. New keys break an
    app that builds a full text set at compile time, as #260, #261 and #265 already did.
8.  **The roadmap promises finger drag and lists the CDK.** `10-wj-grid.md:30-31` and the issue
    promise drag on touch, which fights horizontal scrolling (D7). `10-wj-grid.md:228-229` lists
    `@angular/cdk` as an optional dependency "for drag and drop", which contradicts
    `10-wj-grid.md:213` (no CDK peer).
9.  **There is no programmatic interface.** The roadmap (`10-wj-grid.md:19-22`) plans "a small
    typed object (`WjGridApi<T>`) handed out through an output", but `wj-grid.ts` has no
    `output()` yet. An app button that opens the chooser needs it.

## Goals

1.  A user can hide a hideable column from its header menu (Hide column) and from the chooser,
    and show it again from the chooser. The always-shown column and columns without
    `hideable: true` cannot be hidden.
2.  On a grid with `reorderColumns: true`, a user can move any column, including the
    always-shown one:
    - in the chooser, by Move up and Move down, with keyboard, pointer or touch;
    - by keyboard, in move mode, one shown position per arrow press, with Home and End to the
      first and last shown position;
    - by pointer or finger, in move mode, by clicking or tapping another header: the column goes
      before or after it depending on which half was hit;
    - with a mouse, by dragging the header past a 4 px threshold (PR 4).
3.  Moving one column never changes the relative order of the others, hidden and unknown ones
    included. Worked example: order A B C, B hidden, shown A C; moving C one place left in the
    header passes A, so the order becomes C A B.
4.  Each confirmed move writes `order` once, as the full order with unknown ids kept. Each show
    or hide writes `visibility` once. Nothing is written on load, on a definition change, or
    while a move is pending.
5.  At least one column is always shown, and the always-shown column is always the one the
    declared order names, whatever the user's order.
6.  `hideBelow` wins over the user's choice. The chooser lists a column hidden for lack of space
    with a text that says so; the user's choice for it stays saved.
7.  A column the app adds later appears visible (unless it declares `visible: false`) and next
    to its declared neighbour. A column the app removes keeps its entries. An app reorder of
    `columns` applies until the user's first move, and again after Reset columns.
8.  Reset columns empties `order` and `visibility` (writes `[]` and `{}`), is announced once,
    leaves `widths` and `sort` alone, and is disabled when both are already empty.
9.  Moving or hiding a column does not re-sort the rows, and keeps focus on the same cell when
    that cell is still shown; when it is not, focus moves as it does when `hideBelow` hides the
    focused column.
10. Every move, hide, show and reset is announced. In the header, positions count shown columns
    ("column 3 of 8"), as `aria-colindex` does; in the chooser, positions count every listed
    column.
11. Move mode, the chooser and mouse drag work in RTL, mirrored.
12. New texts exist in English and Italian, as required keys like those of #260, #261 and #265.
13. The roadmap's quality bars
    ([`10-wj-grid.md` § Quality bars](../analysis/10-wj-grid.md#quality-bars-every-phase)) are
    met: specs, 360 / 840 / 1280 px, keyboard only, NVDA, JAWS and VoiceOver, light and dark,
    forced colours, 200 % text, both languages. The chooser fits at 360 px with 200 % text.
    On the 50 000 rows × 30 columns measure grid of `/dev/patterns`, a move and a hide are
    measured before and after the change; the numbers go in the PR description.
14. After PR 1, the roadmap and the earlier designs say what the grid does: no finger drag, no
    CDK, the per-feature models listed; after PR 2, the menu's column group and `WjGridApi` are
    in the roadmap and the #265 design.

## Non-Goals

- **Finger and pen drag on a header.** Finger drag conflicts with horizontal scrolling, and
  long press is left to the phase 5 context menu. Touch and pen move columns through move mode
  and the chooser (D7).
- **`@angular/cdk`** or any new dependency (D5).
- **Locking a column's position**, per column or for a group of columns: that is pinning, #263.
  There is no per-column `movable` flag.
- **Column groups and pinning.** They will add their own constraints on moves; `order` stays a
  list of leaf column ids, and its format may change while the package is unpublished.
- **Showing a column that `hideBelow` hides** ("show anyway"): a declared gap, owned by the card
  layout (#328).
- **Drag inside the chooser.** Its move buttons cover the same moves without a pointer gesture.
- **Row drag:** phase 8 decides it for itself.
- **A new header key for move mode.** Move mode is entered from the menu;
  Ctrl/Cmd+Shift+Enter is noted as the candidate if one is needed later.
- **Saving or combining state:** the app persists `order` and `visibility`; #266 composes the
  per-feature models and can batch the two writes that Reset columns makes.
- **Undo for Reset columns:** the app owns both models and can keep history.
- **A side panel or tool panel:** phase 9. The chooser is a dialog, not a panel.
- **More API members.** `WjGridApi` has one member in #262; later phases add theirs.
- **Adoption in Rota's members table**, and the conflict between the extraction gate
  (`10-wj-grid.md:306-307`) and that adoption in phase 10 (`10-wj-grid.md:195`): raised
  separately, outside #262.

## Open Questions

- **How screen readers announce a column that moves while it has focus.** Move mode keeps focus
  on the moved header, whose `aria-colindex` changes on every arrow press. The design announces
  the new position through the live region; NVDA, JAWS and VoiceOver are checked in PR 3 for
  double or missing announcements.
- **Whether the browser keeps DOM focus on a header that `@for` moves.** The design refocuses the
  moved header after each render (§ 6) and checks it with a spec and by hand in Chrome, Firefox
  and Safari in PR 3.

## Decisions

| ID  | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Why                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D0  | Scope: #262 delivers hide, show, move and the chooser, with no finger drag and no `@angular/cdk`. This reverses `10-wj-grid.md:30-31` (touch drag) and removes `10-wj-grid.md:228-229` (CDK "for drag and drop"); the issue's "Done when" is edited to match (§ 12).                                                                                                                                                                                                                                                                                                                                                                                    | A finger drag fights horizontal scrolling and long press is reserved for phase 5; the package peers only `@angular/core` and `@angular/common` (`10-wj-grid.md:213`).                                                                                                                                                                                                                                                                                           |
| D1  | `order` is a two-way model of column ids, `[]` by default, meaning "the declared order". The grid reads it through `effectiveOrder` (§ 3) and never writes it on load or on a definition change. A confirmed move writes the full order, unknown ids kept, once. Invalid entries (duplicates) are ignored and kept, as `widths` does.                                                                                                                                                                                                                                                                                                                   | An empty default lets app reorders apply until the user's first move, and again after Reset columns. Writing the full order on a move makes the saved state self-contained. One model per feature (`10-wj-grid.md:272-273`).                                                                                                                                                                                                                                    |
| D2  | `visibility` is a sparse two-way record `{ [id]: boolean }`, `{}` by default. A missing entry means the column's declared `visible` (default `true`). Show and Hide always write an explicit entry. Unknown entries, and entries of a column that cannot be hidden, are ignored and kept.                                                                                                                                                                                                                                                                                                                                                               | Same shape and rules as `widths`. An explicit entry keeps the user's choice when the app later changes the declared default; a missing entry covers first load and new columns. A list of hidden ids cannot say "the user showed a column declared hidden".                                                                                                                                                                                                     |
| D3  | Merge rule, applied by `effectiveOrder` to each declared column missing from the saved order, in declaration order: after its nearest declared predecessor that is placed; else before its nearest declared successor that is placed; else at the end. Duplicate ids: the first wins, with a dev-mode warning. A column removed and added again finds its old entry, which wins.                                                                                                                                                                                                                                                                        | A column the app adds between two related columns stays near them; processing in declaration order keeps several new adjacent columns in their declared relative order, including new columns at the start.                                                                                                                                                                                                                                                     |
| D4  | Opt-in: `hideable: true` per column, `reorderColumns: true` per grid. The always-shown column (the `rowHeader`, else the first declared column, chosen from the declared order) is never hideable and ignores `hideBelow`, as today; it can be moved. A column that declares `visible: false` but cannot be hidden is shown, with a dev-mode warning.                                                                                                                                                                                                                                                                                                   | Every feature so far is off by default (`10-wj-grid.md:19-21`). Making the always-shown column not hideable guarantees at least one shown column by construction (Problem, point 2), with no counter and no greyed-out last checkbox. A column the user cannot show again must not start hidden.                                                                                                                                                                |
| D5  | Mouse drag is written with pointer events, pointer capture and one `requestAnimationFrame` loop, in the grid; no new dependency. The drop position comes from header boundaries measured at drag start (D6).                                                                                                                                                                                                                                                                                                                                                                                                                                            | `@angular/cdk` would be a new peer dependency, which `10-wj-grid.md:213` refuses; the resize gesture (#261 § 4.1) already shows the pattern: threshold, capture, frame, cancel. Phase 3 (column virtualisation) will not render every header and replaces the measurement with a model of column widths (Risks).                                                                                                                                                |
| D6  | (PR 4) A primary press of a mouse (`pointerType === 'mouse'`) on a header of a grid with `reorderColumns`, outside no-sort parts, starts a press; past `DRAG_THRESHOLD` (4 px, measured on x only) it becomes a drag. The drop position is computed from header boundaries measured at drag start plus the scroll offset, shown as one drop line; the column moves only on release. Escape, `pointercancel`, lost capture and a grid resize cancel. The release of a drag never sorts.                                                                                                                                                                  | Below the threshold a click sorts as today, so sorting and dragging share the header without a timer. Measuring once and adding `scrollLeft` keeps the position right while the grid auto-scrolls. A drop line, without moving body cells during the drag, avoids re-rendering every row on each frame. Pen users get move mode and the chooser: a pen press often drifts past 4 px while tapping to sort.                                                      |
| D7  | No finger or pen drag. On touch a column moves through menu → Move column → a tap on another header, or through the chooser. A finger press on a header keeps panning and tapping to sort.                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Three taps for any distance; tap to place and the chooser are also the single-pointer alternatives WCAG 2.5.7 asks for once mouse drag exists.                                                                                                                                                                                                                                                                                                                  |
| D8  | (PR 3) Move mode is entered only from the Move column item. Its keys are a pure reducer, `applyMoveKey`, next to `move` (§ 6), with the result shape of `applyResizeKey`. The pending move is shown at once; Enter or Tab confirms and writes `order` if the order changed; Escape drops the pending move. While in move mode, a click on another header places the column before or after it by the half hit, and confirms; a click elsewhere confirms. A touch pan sends no click, so it neither moves the column nor ends the mode.                                                                                                                  | The same shape as resize mode (#261 § 4.3, `applyResizeKey`), so a user who knows one knows the other. Acting on `click`, not on `pointerdown`, lets a touch user pan to an off-screen header while the mode stays on (CUJ 4). Resize still acts on press; the two differ because a resize press is on a handle, not on a header the user may pan. No new header key: phases 5 and 6 need the free combinations; Ctrl/Cmd+Shift+Enter is the candidate.         |
| D9  | One move function, `move(order, id, anchorId, side)`, over the full order. Header moves count shown columns and pick a shown anchor; chooser moves count declared columns and pick a declared anchor; drag and tap pick the shown column under the pointer. Hidden and unknown ids never move unless they are the column being moved.                                                                                                                                                                                                                                                                                                                   | One rule for four inputs (Problem, point 1); the worked example of Goal 3 follows from it.                                                                                                                                                                                                                                                                                                                                                                      |
| D10 | The menu gets a third group, `column`, after `sort` and `width`: Move column (grid has `reorderColumns`; disabled when one column is shown), Hide column (column is hideable), Columns… (the chooser is available: some column is hideable or the grid has `reorderColumns`). A column has a menu when it is sortable, resizable or hideable, or when it is the always-shown column and the chooser is available. Columns… appears only in those menus; other columns move through the chooser or through the menu of a column that has one.                                                                                                            | The always-shown column is never hidden, so Columns… stays reachable after the user hides every hideable column (Problem, point 5), without adding a menu and a taller header to every column. #263 adds a `pin` group after `column`.                                                                                                                                                                                                                          |
| D11 | (PR 2) The chooser is a private child component, `WjGridColumnChooser`, rendered in a native `<dialog>` opened with `showModal()`, outside `role="grid"`. It lists every declared column in effective order (§ 8). Every action applies at once; there is no Apply. It has its own live region. Openers: the Columns… item, and `openColumnChooser()` on the `WjGridApi` object that the grid emits through its `apiReady` output after first render. The grid alone returns focus on close: to the header the menu came from (by column id), else to the element that had focus when `openColumnChooser()` was called, else to the grid's active cell. | The platform gives the focus trap, Escape and the inert background. Applying at once matches every other grid command and keeps one write per action. A modal dialog makes the grid's live region inert, so the chooser announces from inside itself. An opener outside the grid is the fallback #265 recorded for screen reader users on touch. An API object matches the roadmap (`10-wj-grid.md:19-22`) and keeps commands off the component's public class. |
| D12 | Reset columns, in the chooser only, writes `order = []` and `visibility = {}` (two writes), announces once, leaves `widths` and `sort`, and is disabled (focusable, `aria-disabled`) when both models are already empty. Emptiness is checked on the raw models, so `{ notes: true }` on a column declared visible still enables Reset.                                                                                                                                                                                                                                                                                                                 | Widths keep their own Reset all widths (#265 D12). Two writes are accepted until #266 composes the models. Checking the raw models keeps the rule simple: Reset is enabled whenever it would write.                                                                                                                                                                                                                                                             |
| D13 | New text keys are required, in every set, as in #260, #261 and #265 D3 (§ 10).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | The package is not published yet; `WjGridIntl.use(set, overrides)` takes partial overrides.                                                                                                                                                                                                                                                                                                                                                                     |
| D14 | `hideBelow` wins: a column too wide for the grid is not shown whatever `visibility` says, and the user's entry is kept. The chooser reports it with a reason text, not a third checkbox state. Declared gap, owner #328 (card layout).                                                                                                                                                                                                                                                                                                                                                                                                                  | `hideBelow` is the app's layout decision for narrow grids; a "show anyway" would need a third value and would travel from desktop to phone through saved state (#266).                                                                                                                                                                                                                                                                                          |
| D15 | (PR 3) One private gesture state replaces `resizeMode`, `pressed` and the move and drag flags: `idle`, `resize-press`, `resize-mode`, `move-mode`, `move-press` (PR 4: a press that may become a drag). Only `idle` opens the menu or the chooser and starts a gesture. When the column of a gesture stops being shown, the gesture ends silently, as resize does today (`wj-grid.ts:671-682`). PR 3 moves resize onto it without changing its behaviour.                                                                                                                                                                                               | Each key and pointer handler checks one value instead of four flags (Problem, point 6); Escape, release and "the column left" share one path.                                                                                                                                                                                                                                                                                                                   |

## Critical User Journeys

1.  **Hide a column with a mouse, then bring it back.**
    Given a grid whose Notes column is hideable, when the user clicks the Notes glyph and
    chooses Hide column, then Notes disappears, focus moves to the neighbouring header, "Notes
    hidden" is announced, and `visibility` becomes `{ notes: false }`. When the user opens the
    menu of the always-shown Name column and chooses Columns…, then the chooser lists Notes
    unchecked; when they check it, Notes reappears behind the dialog and `visibility` becomes
    `{ notes: true }`.
2.  **Move a column with the keyboard.**
    Given focus on the Date header (column 3 of 6) of a grid with `reorderColumns`, when the user
    presses Alt+ArrowDown, chooses Move column, presses ArrowLeft twice and Enter, then Date
    moves two shown positions towards the start; the first step announces "Date, column 2 of 6",
    the second "Date, column 1 of 6", Enter announces "Date moved to column 1 of 6", focus stays
    on Date, and `order` is written once. Pressing Escape instead of Enter puts Date back,
    announces "Move cancelled, Date stays in column 3 of 6" and writes nothing.
3.  **Move a column on a phone.**
    Given a touch user and a grid with `reorderColumns`, when they tap the Unit glyph, tap Move
    column, then tap the right half of the Shift header, then Unit is placed after Shift, the
    tap does not sort Shift, and `order` is written once.
4.  **Move a column to a header that starts off screen.**
    Given a touch user on a 360 px grid in move mode for Unit, where Location is scrolled out of
    view, when they pan the header row sideways, then nothing moves and move mode stays on; when
    they tap the left half of Location, then Unit is placed before Location, the moved header is
    scrolled into view, and `order` is written once.
5.  **Open the chooser from an app button on a narrow screen.**
    Given a 360 px grid where Location is hidden by `hideBelow` and the app has a "Columns"
    button that calls `openColumnChooser()` on the grid's `WjGridApi`, when a screen reader user
    activates it, then the dialog opens full width, Location is listed checked with "Hidden: not
    enough space", and unchecking it writes `{ location: false }`. When they close the dialog,
    focus returns to the app's button.
6.  **Drag a column with a mouse.**
    Given a grid with `reorderColumns`, when the user presses on the Status header text and moves
    more than 4 px, then a drop line follows the pointer between headers, and near the grid's
    edge the grid scrolls sideways. On release the column moves and the click does not sort.
    Pressing Escape before release cancels, and nothing moves.
7.  **The app adds a column after the user moved some.**
    Given a saved `order` of `[date, unit, name]` and an app release that declares
    `name, unit, role, date`, when the grid loads, then it shows `date, unit, role, name`: Role
    goes after its declared predecessor, Unit. The grid writes nothing until the user moves a
    column.
8.  **Reset columns.**
    Given a user who hid two columns and moved three, when they choose Reset columns in the
    chooser, then the grid shows the declared order and declared visibility, "Columns reset" is
    announced once, `order` becomes `[]` and `visibility` `{}`, and widths stay as they were.

## Technical Plan

This section gives the shape of the change and the public contract; file-level steps are in
the Detailed Implementation Plan.

### 1. Components and data flow

```text
 inputs / models                     pure functions                 grid computeds
 ───────────────                     ──────────────                 ──────────────
 columns ─────────────┐
 order ───────────────┼──► effectiveOrder(declaredIds, saved) ──► effective
                      │        (column-order.ts)                     │
 pending move ────────┴──────────► move(effective, …) ──────────► displayOrder
                                                                     │
 visibility ──────────┐                                              ▼
 hideBelow + width ───┼──► userHidden / spaceHidden ──────────► hiddenIds ──► shownColumns
 always-shown ────────┘                                                         │
                                                                                ▼
 sort ──► sortKeys / rows comparison (reads columns(), unchanged)            resolved()
                                                                    (focus, aria-colindex,
 keys ──► applyMoveKey ─┐                                            header row, cells)
 chooser / tap / drag ──┼──► move(order, id, anchorId, side) ──► pending move (move mode)
                        │        (column-order.ts)                 or order.set(...) once
```

- `displayOrder` reads `columns`, `order` and the pending move. With no pending target it is the
  effective order.
- `hiddenIds` reads `columns`, `visibility` and the grid width. It stays a string compared by
  value, so a resize that changes nothing stops there.
- `shownColumns` maps `displayOrder` to declared columns (unknown ids skipped) and drops the ids
  in `hiddenIds`. Everything downstream of `resolved()` is unchanged.
- Sorting keeps reading `columns()`: a move or a hide never re-sorts.
- The active cell keeps its column by id (`recoverFocus`, `grid-navigation.ts:123-124`), so a
  move keeps focus on the same cell, and a hide clamps to the same index, as `hideBelow` does.
- `@for` tracks columns by id (`wj-grid.html:19, 89`), so a move moves DOM nodes. The expected
  behaviour is that focus stays on the moved header: move mode refocuses it after each render
  (§ 6), and a spec checks `document.activeElement` after each step.

### 2. Public surface

| Where                                            | Addition                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WjGridColumn`                                   | `visible?: boolean` (default `true`): shown until the user chooses otherwise. `hideable?: boolean` (default `false`): the user can hide it.                                                                                                                                                                                                                                        |
| `WjGrid`                                         | `order = model<readonly string[]>([])`; `visibility = model<Readonly<Record<string, boolean>>>({})`; `reorderColumns = input(false, { transform: booleanAttribute })`; `apiReady = output<WjGridApi<T>>()` (PR 2), emitted once after first render.                                                                                                                                |
| `WjGridApi<T>` (new, `wj-grid-api.ts`, exported) | `openColumnChooser(): void`. The type parameter is the row type, as in the roadmap; later phases add row members.                                                                                                                                                                                                                                                                  |
| `WjGrid` TSDoc                                   | `columns`: "the declared columns; the display order is `order`" (was "in display order", `wj-grid.ts:227`). `order`: `[]` means declared order, unknown ids are kept, a partial order places missing columns by their declared neighbours (D3), a stale entry wins for a column added again. `visibility`: `{}` means declared visibility, unknown entries kept, `hideBelow` wins. |
| `WjGridTexts`                                    | The keys of § 10, required.                                                                                                                                                                                                                                                                                                                                                        |
| Styles                                           | The chooser uses the `--wj-grid-menu-*` custom properties of #265 (§ 8 there) for its surface; the drop line uses `--wj-grid-focus-ring-color`. No new custom property.                                                                                                                                                                                                            |

`openColumnChooser()` does nothing, with a dev-mode warning, when the chooser is not available
(no hideable column and no `reorderColumns`), and does nothing when the chooser is already open.
Called during a gesture, it first ends the gesture (§ 8).

### 3. `column-order.ts`

A new pure file next to `column-resize.ts` and `sort-rows.ts`, with a table spec. It is the
contract the grid and its specs rely on.

- `effectiveOrder(declaredIds, saved): string[]`: the saved ids first, deduplicated (first
  wins), unknown ids kept in place; then each declared id missing from it, in declaration order,
  placed by the rule of D3. With `saved` empty it returns `declaredIds`. It never mutates its
  inputs.
- `move(order, id, anchorId, side): string[]`: removes `id` and inserts it before or after
  `anchorId`. Returns the same array when the result equals the input, so "nothing changed" is
  an identity check. Because `id` is removed first, the result is the same whether the input is
  the effective order or the order with the pending move applied.
- `shownStep(order, shownIds, id, direction)` and `shownEdge(order, shownIds, id, edge)`: the
  anchor and side for one shown position towards the start or the end, and for the first or
  last shown position; `null` at an edge. Towards the end the column goes after the next shown
  column; towards the start, before the previous one.
- `listStep(order, declaredIds, id, direction)`: the same over declared ids, for the chooser.
- `duplicateIds(ids)`: for the dev-mode warning.
- PR 3 adds `applyMoveKey` (§ 6); PR 4 adds `dropTarget(bounds, x, rtl, movingId)` and
  `edgeScrollStep(x, left, right, zone, elapsedMs)` (§ 9).

### 4. Visibility

- A column is **hidden by the user** when it is hideable and
  `(visibility[id] ?? column.visible ?? true) === false`.
- A column is **hidden for lack of space** with today's rule: the grid is narrower than its
  `hideBelow`, and it is not the always-shown column.
- Hide writes `{ ...visibility, [id]: false }`, Show writes `{ ...visibility, [id]: true }`.
  An unchanged value writes nothing.
- After Hide from the menu, focus is on the header (the shared `closeMenu(true)`), which then
  leaves the DOM: focus falls to the clamped index after render, and "Notes hidden" goes through
  `announceLater` (`wj-grid.ts:975`) so the focus move does not swallow it.

### 5. Gesture state

```text
          menu: Move column                   Enter / Tab / click / focus leaves
 idle ──────────────────────► move-mode ────────────────────────────────────────► idle (write if changed)
  │  ▲                            │ Escape, column left
  │  └────────────────────────────┘ (no write)
  │
  │ mouse press on header              moved ≥ 4 px              release
  ├─ (reorderColumns, PR 4) ──► move-press ──────────► (dragging) ──────────► idle (write if changed)
  │                         │ release < 4 px: click sorts   │ Escape, pointercancel, lost capture, grid resize
  │                         ▼                               ▼
  │                        idle                            idle (no write)
  │
  ├─ press on handle ──► resize-press ──► (dragging) ──► idle        (#261, unchanged)
  └─ Ctrl+Enter / menu: Resize ──► resize-mode ──► idle               (#261, unchanged)
```

- `placeClick` (`wj-grid.ts:505`) stays: it is set by every drag that drops, so the following
  click never sorts.
- In any state but `idle` the menu does not open, the glyph takes no presses (extends #265 D9),
  and the header tooltip does not show.

### 6. Move mode

Entered by the Move column item: the menu closes with focus on the header, the header gets a
`moving` class (dashed outline, like `resizing`), and "Moving Date, column 3 of 6. Arrows move,
Enter keeps, Escape cancels" is announced later. The mode holds the column id and a target
(`{ anchorId, side }` or none); `displayOrder` applies the target to the current effective order.

| Key in move mode                                                                                 | Effect                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ArrowLeft, ArrowRight                                                                            | one shown position towards the start or the end (mirrored in RTL); held keys repeat; at the first or last position nothing moves and the position is announced again |
| Home, End                                                                                        | to the first or last shown position                                                                                                                                  |
| Enter                                                                                            | confirm: write `order` if the displayed order differs from the effective order; held Enter (`repeat`) is ignored                                                     |
| Tab, Shift+Tab                                                                                   | confirm; default not prevented, so focus leaves as usual                                                                                                             |
| Escape                                                                                           | cancel: drop the target, announce, write nothing                                                                                                                     |
| Arrows with Shift, Ctrl, Meta or Alt; ArrowUp, ArrowDown, PageUp, PageDown, Space, F2, Shift+F10 | ignored, default prevented                                                                                                                                           |
| Alt+Enter                                                                                        | passed on (not handled by move mode, default not prevented), as in resize mode                                                                                       |
| Any other key                                                                                    | passed on                                                                                                                                                            |

- Each step announces "Date, column 2 of 6" through `announceLater`; confirm announces "Date
  moved to column 2 of 6" when the order changed and nothing when it did not; cancel announces
  "Move cancelled, Date stays in column 3 of 6".
- After each step and after a place, the moved header is refocused after render and scrolled
  into view with the existing `revealPending = 'nearest'` path.
- A click on another header places the column before or after it by the half hit (mirrored in
  RTL) and confirms; a click on the moving header confirms; a click elsewhere in the grid
  confirms. The header click handler checks move mode before it sorts. A press on a resize
  handle confirms and starts nothing. A touch pan sends no click: nothing moves and the mode
  stays on.
- A click that starts inside the header menu (the one that chose Move column) is ignored by
  the move-mode click handling.
- Focus that moves to another header of the same grid does not confirm (the click that follows
  places). Focus that leaves to a body cell or out of the grid confirms. A step that blurs the
  moved header while `@for` moves it does not confirm.
- If the app writes `order` while the mode is active, the target is applied to the new effective
  order; if the anchor id is no longer in it, the target clears. Confirm writes the order the
  user sees, once. If the moving column is removed, the mode ends without a word and a pending
  step announcement is dropped.

### 7. Header menu: the column group

- Items `move` (PR 3), `hide` and `columns` (PR 2) in a new `column` group after `sort` and
  `width`, shown under the rules of D10.
- `hasMenu` follows D10. The header row height and the menu hint (`${gridId}-menu-hint`,
  `wj-grid.html:137`) depend on whether any column has a menu: some column is sortable or
  resizable, or the chooser is available. Since the always-shown column has a menu whenever the
  chooser is available, every `aria-describedby` that points at the hint finds it.

### 8. Column chooser

A private component in `column-chooser/` (component, template, styles, spec), like
`header-menu/`, rendered by the grid only while open, outside `role="grid"`.

```text
┌─ Columns ────────────────────────────────────┐
│     Name      Cannot be hidden     [Up] [Dn] │
│ [x] Date                           [Up] [Dn] │
│ [ ] Notes                          [Up] [Dn] │
│ [x] Location  Hidden: not enough space       │
│                                    [Up] [Dn] │
├──────────────────────────────────────────────┤
│ [Reset columns]                       [Done] │
└──────────────────────────────────────────────┘
```

- **Rows:** every declared column in effective order. Each row has a native checkbox labelled by
  the header, enabled only for a hideable column; for any other column it is checked and
  `aria-disabled`. The reason text, referenced by `aria-describedby`, is "Hidden: not enough
  space" when `hideBelow` hides the column, else "Cannot be hidden" when it is not hideable,
  else none. With `reorderColumns`, every row (the always-shown one too) has Move up and Move
  down, labelled with the column ("Move Date up").
- **Disabled controls** use `aria-disabled` and stay focusable, so focus is not lost when a move
  makes a button inert at the first or last position.
- **Focus:** it opens on the first enabled control, else on Done. After a move, the same button
  of the moved row is focused again after render (rows are tracked by id). Escape and Done
  close it. On close the chooser emits `closed`, and the grid returns focus as D11 says.
- **Announcements:** the chooser's own polite live region says "Date, position 2 of 9" after a
  move, "Notes hidden" or "Notes shown" after a toggle, and "Columns reset" after Reset.
- **Size:** at most 30 rem wide and 80 % of the viewport height, the list scrolling inside;
  full width below 40 rem; at 200 % text a row's buttons wrap under its label.
- **Opening during a gesture:** `openColumnChooser()` ends a resize press (committing a drag in
  progress, as a release does), confirms resize mode, closes the menu, hides the header tooltip,
  confirms move mode or a move press, and then stores the focused element as return target.

### 9. Mouse drag

- Starts on a primary mouse press on a header cell when the state is `idle` and the grid has
  `reorderColumns`, outside no-sort parts. The header captures the pointer; Escape before the
  threshold ends the press, and its click does not sort either (the user gave the press up).
- Below 4 px on x nothing changes: release, and the click sorts as today.
- At 4 px: the header tooltip hides, the host gets a `wj-grid-moving-column` class (cursor
  `grabbing`, no text selection), the shown headers' start and end offsets are measured once in
  the grid's content coordinates, and the drop line appears. Keys are swallowed while dragging,
  except Escape, which cancels.
- Each frame: the pointer's content x gives the header under it and the half hit, hence the
  anchor and side. A target that leaves the order unchanged hides the line. The line is kept
  inside the header row (its centre at least half its width in from both ends), so it never
  widens what scrolls. Within 3 rem of the
  scroll container's visible start or end edge the grid scrolls at a constant speed, scaled by
  the time since the last frame, and the target is recomputed.
- A grid resize during the drag cancels it.
- Release with a changed target writes `order` once through `move` and announces "Status moved
  to column N of M"; with no change it writes nothing. `placeClick` stops the click.
- Opening the column chooser during a drag (through `WjGridApi`) drops the column where the
  pointer is, as a release would. A removed column ends the drag without a word.
- Escape, `pointercancel`, `lostpointercapture` and a grid resize cancel: the line goes, nothing
  is written, and "Move cancelled, Status stays in column N of M" is announced.

### 10. Texts

New required keys in `WjGridTexts`, with English and Italian texts in `WJ_GRID_EN` and
`WJ_GRID_IT` (`wj-grid-texts.ts`). PR 2 adds the first group, PR 3 the move-mode group; PR 4 adds
none.

| Key                                        | PR  | English                                                                                 | Italian                                                                                                 |
| ------------------------------------------ | --- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `menuHide`                                 | 2   | Hide column                                                                             | Nascondi colonna                                                                                        |
| `menuColumns`                              | 2   | Columns…                                                                                | Colonne…                                                                                                |
| `columnHidden(header)`                     | 2   | {header} hidden                                                                         | {header} nascosta                                                                                       |
| `columnShown(header)`                      | 2   | {header} shown                                                                          | {header} mostrata                                                                                       |
| `columnsReset`                             | 2   | Columns reset                                                                           | Colonne ripristinate                                                                                    |
| `chooserTitle`                             | 2   | Columns                                                                                 | Colonne                                                                                                 |
| `chooserMoveUp(header)`                    | 2   | Move {header} up                                                                        | Sposta {header} su                                                                                      |
| `chooserMoveDown(header)`                  | 2   | Move {header} down                                                                      | Sposta {header} giù                                                                                     |
| `chooserPosition(header, position, count)` | 2   | {header}, position {position} of {count}                                                | {header}, posizione {position} di {count}                                                               |
| `chooserCannotHide`                        | 2   | Cannot be hidden                                                                        | Non può essere nascosta                                                                                 |
| `chooserHiddenForSpace`                    | 2   | Hidden: not enough space                                                                | Nascosta: spazio insufficiente                                                                          |
| `chooserReset`                             | 2   | Reset columns                                                                           | Ripristina colonne                                                                                      |
| `chooserDone`                              | 2   | Done                                                                                    | Fatto                                                                                                   |
| `menuMove`                                 | 3   | Move column                                                                             | Sposta colonna                                                                                          |
| `moveStarted(header, position, count)`     | 3   | Moving {header}, column {position} of {count}. Arrows move, Enter keeps, Escape cancels | Spostamento di {header}, colonna {position} di {count}. Le frecce spostano, Invio conferma, Esc annulla |
| `columnPosition(header, position, count)`  | 3   | {header}, column {position} of {count}                                                  | {header}, colonna {position} di {count}                                                                 |
| `columnMoved(header, position, count)`     | 3   | {header} moved to column {position} of {count}                                          | {header} spostata alla colonna {position} di {count}                                                    |
| `moveCancelled(header, position, count)`   | 3   | Move cancelled, {header} stays in column {position} of {count}                          | Spostamento annullato, {header} resta nella colonna {position} di {count}                               |

"Up" and "down" match a vertical list; in the header the words are "column N of M". The Italian
participles are feminine because they agree with "colonna".

### 11. Dev-mode warnings

Inside the existing `warnInDevMode()` (`wj-grid.ts:1882-1941`), with the local `warnOnce` and
the `wj-grid:` prefix: duplicate ids in `order` (key `order-duplicates`); `visible: false` on a
column that cannot be hidden (key `visible-not-hideable`, D4). `openColumnChooser()` warns in
dev mode when the chooser is not available. The existing warning about `hideBelow` on the
always-shown column says "first declared column".

### 12. Documents to update

| Where                                                  | Change                                                                                                                             | PR   |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ---- |
| `docs/analysis/10-wj-grid.md:30-32`                    | Touch: columns move through move mode and the chooser; no finger drag (D0).                                                        | 1    |
| `docs/analysis/10-wj-grid.md:105-106, 113, 116`        | Phase 2 entry for #262: what it delivers, opt-in, no CDK.                                                                          | 1    |
| `docs/analysis/10-wj-grid.md:186`                      | Phase 9 tool panel: the chooser is a dialog, the panel may reuse it.                                                               | 1    |
| `docs/analysis/10-wj-grid.md:213-229, 312`             | Remove the optional CDK for drag and drop (`:228-229`); dependencies stay `@angular/core` and `@angular/common`.                   | 1    |
| `docs/analysis/10-wj-grid.md:258-273`                  | Header keys table (`:258-270`): Move column via the menu and the move-mode keys; per-feature models list `order` and `visibility`. | 1, 3 |
| `docs/analysis/10-wj-grid.md:94-95, 279`               | "First column" means first declared column.                                                                                        | 1    |
| `docs/analysis/10-wj-grid.md:19-22`                    | `WjGridApi<T>` exists, emitted by `apiReady`, with `openColumnChooser()` as its first member.                                      | 2    |
| `docs/analysis/10-wj-grid.md` Decisions                | New entry: hide, move and chooser (D0, D4, D14).                                                                                   | 1    |
| `docs/designs/wj-grid-265-header-menu.md:173, 333`, D7 | The menu's groups are sort, width, column; hide and chooser are delivered by #262.                                                 | 2    |
| `docs/designs/wj-grid-261-resizing.md:178`             | The gesture state now covers move and drag (D15).                                                                                  | 3    |
| Issue #262 "Done when"                                 | No finger drag, no CDK, the chooser as a dialog.                                                                                   | 1    |

## Risks

- **A focused header moved by `@for` loses DOM focus.** Move mode refocuses it after render
  (§ 6); if a browser fires a blur that the grid reads as leaving, the mode could confirm early.
  A spec checks that a step does not confirm and that `document.activeElement` is the moved
  header.
- **The grid's live region is inert under the modal chooser.** The chooser has its own live
  region (D11), fed by the grid; the grid does not announce through its own region while the
  dialog is open.
- **Two writes per Reset columns.** An app whose `(orderChange)` and `(visibilityChange)`
  handlers each save runs two saves; #266 composes the models.
- **A stale entry wins for a column added again.** The user's old place and choice come back;
  documented in the TSDoc of `order` and `visibility`.
- **Column virtualisation (phase 3) will not render every header.** Mouse drag measures rendered
  headers, and tap to place and move mode need the target header in the DOM; phase 3 replaces
  the measurement with a model of column widths. The drop computation takes boundaries as input
  and stays unchanged.
- **Columns that are neither sortable, resizable nor hideable have no menu** (D10). They move
  only through the chooser, opened from another column's menu or from the app.
- **Declared gap:** a column hidden by `hideBelow` cannot be shown on a narrow grid. Owner #328.
- **`WjGridTexts` breaks again** for apps that build a full text set (D13).

## Alternatives Considered

1.  **Build drag on `@angular/cdk/drag-drop`.** Rejected: it adds a peer dependency that
    `10-wj-grid.md:213` already refuses, for a gesture the grid can write with the pattern it
    already uses for resize (D5).
2.  **HTML5 drag and drop (`draggable`, `dragstart`, `drop`).** Rejected: it does not fire for
    touch in most browsers, gives no control over the drag image or edge auto-scroll inside the
    grid's scroll container, and fires `dragstart` on text selection inside headers; pointer
    events with capture already work for resize.
3.  **Finger drag on the header.** Rejected: a drag that starts at once fights horizontal
    scrolling, and long press is reserved for the phase 5 context menu; #265 removed touch drag
    for resize for the same reason (D7).
4.  **Pen drag as well as mouse drag.** Rejected: a pen tap often moves more than 4 px, so a
    tap meant to sort would start a drag; pen users have move mode and the chooser (D6).
5.  **Direct reorder shortcuts without a mode** (for example Ctrl/Cmd+Shift+Arrow on a header).
    Rejected: they take key combinations that phases 5 and 6 need, and they give no Escape to
    undo a run of moves. A mode matches resize mode (D8).
6.  **Place and confirm on `pointerdown` in move mode.** Rejected: a touch pan starts with a
    press, so panning to an off-screen header would place the column on the first header
    touched (D8).
7.  **The user's choice wins over `hideBelow`** ("show anyway"). Rejected: `hideBelow` is the
    app's layout decision for narrow grids, a third value would travel from desktop to phone
    through saved state (#266), and the gap goes to #328 (D14). The grid already scrolls
    sideways and `contain: inline-size` stops a shown column from widening it, so the gap is
    avoidable; the design keeps one owner for narrow layouts instead.
8.  **Insert new columns at the end of the saved order.** Rejected: a column the app adds
    between two related columns would land far from them; replaced by the merge rule of D3.
9.  **One combined `columnState` model** (order, visibility and widths together). Rejected:
    `10-wj-grid.md:272-273` asks for one model per feature, composed by #266, and `widths`
    already ships alone.
10. **A list of hidden ids instead of a visibility record.** Rejected: simpler, but it cannot
    say "the user showed a column the app declares hidden", so a later change of the declared
    default would override the user. Dropping `visible` would remove that need, but then an app
    could not hide a column by default (D2).
11. **A per-column "cannot hide" flag plus an "at least one shown" counter** that greys out the
    last checkbox. Rejected: the always-shown column, never hideable, gives the same guarantee
    by construction, with no counter and no checkbox whose state depends on the others (D4).
12. **A menu on every column once the chooser is available.** Rejected: every header would get
    a glyph and the taller row on grids that wanted one hideable column; the always-shown
    column's menu keeps Columns… reachable (D10).
13. **The chooser as an anchored popover menu, like the header menu.** Rejected: it holds
    checkboxes and buttons, not menu items, so a menu role would misdescribe it; it must open
    from an app button outside the grid; and at 360 px a list of nine rows with buttons needs
    the full width a modal dialog gives (D11).
14. **Move to start and Move to end buttons in the chooser.** Rejected: four buttons per row do
    not fit at 360 px with 200 % text without wrapping every row; Move up and Move down reach
    every position, and move mode has Home and End.
15. **An Apply button in the chooser.** Rejected: every other grid command takes effect at once
    and writes once; a pending state would need its own cancel, and the grid behind the dialog
    would show something different from the checkboxes.
16. **A mixed (third) checkbox state for a column hidden by `hideBelow`.** Rejected: the
    checkbox reflects the user's choice, which `hideBelow` does not change; a mixed state would
    not say why, and checking it would do nothing visible. A reason text says it (D14).
17. **A public `openColumnChooser()` method on the component**, called through `viewChild`.
    Rejected: the roadmap plans one API object handed out through an output
    (`10-wj-grid.md:19-22`); starting with a method would leave two styles once phase 4 adds row
    commands (D11).
18. **Move body cells with the header during a drag.** Rejected: it re-renders every shown row
    on each frame, and the move is only certain on release; a drop line shows the target
    without touching the rows (D6).
19. **Keep separate flags for each gesture** (`resizeMode`, `pressed`, plus new move and drag
    flags). Rejected: every handler would check four flags, and "the column left" would need
    four exits; one state does it in one place (D15).
20. **Store an order snapshot in move mode** (the order at mode start and a draft order).
    Rejected: an app write to `order` during the mode would be overwritten on confirm; storing
    the move itself applies it to whatever order is current (§ 6).
21. **Compute the drop target from a model of column widths in pixels**, fed by the existing
    `ResizeObserver`, instead of measuring headers. Rejected: today the grid's layout computed
    holds flex, minimum and maximum widths, not pixels, so #262 would build and keep in sync a
    piece of phase 3; the measurement is replaced there (Risks).
22. **Update cells by column id instead of re-mapping `resolved()`** on a move. Rejected unless
    the Goal 13 measurement regresses: re-mapping is what `hideBelow` already does on resize.

## Detailed Implementation Plan

Paths are relative to the repository root; `src/` below means
`client/projects/wj-grid/src/`. Branch `262-column-reorder-visibility` off the latest `develop`
for PR 1; each later PR gets `262-<slug>` off `develop` after the previous one is merged
(`262-column-chooser`, `262-move-mode`, `262-column-drag`). Commit messages start with `#262`
and cite the D, CUJ and Goal numbers; spec names cite them too, as in #260, #261 and #265.

Text keys arrive with the PR that first uses them (§ 10), so no PR ships an unused required
key. Client work follows the `angular-developer` skill and
[`client/.claude/skills/client-conventions/`](../../client/.claude/skills/client-conventions/).

### PR 1: models, visibility, column order

Order of work: pure functions → column options and models → visibility in the grid → warnings →
docs. No UI changes; an app drives both models from outside.

1.  **Pure order functions** (D1, D3, D9, § 3).
    - New `src/column-order.ts`: `effectiveOrder`, `move`, `shownStep`, `shownEdge`,
      `listStep`, `duplicateIds`. Pure, no Angular import, same style as `column-resize.ts`.
    - New `src/column-order.spec.ts`, table-driven:
      - `effectiveOrder`: empty saved → declared; saved complete → saved; unknown ids kept in
        place; duplicates first wins; one new column in the middle, at the start, at the end;
        two adjacent new columns keep declared order; a new column whose predecessor is new
        too; no placed neighbour → end; a column removed then re-added uses its stale entry
        (CUJ 7); inputs not mutated.
      - `move`: before and after; to the same place returns the same array (identity); unknown
        and hidden ids keep their relative places; Goal 3 example `A B(hidden) C`, C left →
        `C A B`; the same result from the effective order and from an order with a pending move
        applied.
      - `shownStep` / `shownEdge` / `listStep`: `null` at the edges; skip hidden ids for shown
        steps, not for list steps.
2.  **Column options and grid inputs** (D1, D2, D4, § 2).
    - `src/wj-grid-column.ts`: add `visible?: boolean` and `hideable?: boolean` with TSDoc (the
      always-shown column ignores `hideable`; `hideBelow` wins, D14). The `hideBelow` TSDoc
      (`:84-88`) says "first declared column".
    - `src/wj-grid.ts`:
      - `order` and `visibility` models and the `reorderColumns` input, after `widths` (`:263`),
        with the TSDoc of § 2.
      - `columns` TSDoc (`:227`): "the declared columns; the display order is `order`".
      - `alwaysShown` (`:293-297`) keeps reading `columns()` (declared order, D4); its comment
        says "first declared column".
      - New private `displayOrder` computed: `effectiveOrder(declared ids, order())`. PR 3
        applies the pending move.
      - `hiddenIds` (`:303-310`): add the user rule of § 4 to the existing space rule.
      - `shownColumns` (`:313-317`): map `displayOrder()` to declared columns by id, skip
        unknown ids, drop hidden ones.
3.  **Dev-mode warnings** (§ 11). In `warnInDevMode()` (`src/wj-grid.ts:1882-1941`): two
    effects using `warnOnce` with the keys `order-duplicates` and `visible-not-hideable`; the
    `hideBelow` warning text (`:1936`) says "first declared column".
4.  **Grid specs.** New `src/wj-grid-columns.spec.ts`:
    - order: `[]` shows declared order; a saved order reorders headers and cells (both
      `aria-colindex` and DOM order); an app change of `columns` with `order` `[]` applies at
      once; a new declared column lands by the merge rule (CUJ 7); the grid never writes
      `order` or `visibility` on load or on a definition change;
    - visibility: `visible: false` + `hideable` hides; `{ id: true }` shows a column declared
      hidden; `visibility` entries on non-hideable and always-shown columns are ignored and
      kept; `hideBelow` wins over `{ id: true }` (D14); `aria-colcount` follows shown columns;
    - focus: a saved-order change keeps the active cell on its column (`recoverFocus`); hiding
      the focused column clamps to the same index and keeps DOM focus in the grid;
    - sorting: changing `order` or `visibility` does not run the comparison again (spy on the
      column's `compare`);
    - warnings: each warning once, none in a valid definition.
    - `src/wj-grid-hide.spec.ts`: add one case that `hideBelow` still hides with a non-empty
      `order`.
5.  **Public surface.** `src/public-api.ts` needs no change in PR 1 (the new options travel with
    `WjGridColumn` and `WjGrid`).
6.  **Docs.**
    - `client/projects/wj-grid/README.md`: new section "Hiding and moving columns" after
      "Header menu" (`README.md:178`): the two models, `visible`, `hideable`, `reorderColumns`,
      the merge rule, the always-shown column, and that the UI arrives in later versions; "Size
      and narrow screens" (`:219`) says `hideBelow` wins over `visibility`.
    - `docs/analysis/10-wj-grid.md`: the PR 1 rows of § 12.
    - Issue #262 "Done when": edited by hand on GitHub (no finger drag, no CDK, chooser as a
      dialog), recorded in the PR description.
7.  **Demo.** On the "Data grid" sample of `client/projects/rota/src/app/dev/patterns/`
    (`patterns.html:74-92`, columns `name`, `category`, `amount`, `date`, `active`, `notes`,
    `actions`): bind `[(order)]="gridOrder"` and `[(visibility)]="gridVisibility"`; mark
    `category` and `notes` `hideable`, `category` `visible: false`; print both models under the
    grid like `gridWidthsText` (`patterns.html:95`). New keys `patterns.gridOrder` ("Order:
    {{order}}") and `patterns.gridVisibility` ("Visibility: {{visibility}}") in
    `client/projects/rota/public/i18n/en.json` and `it.json`.
8.  **Measurement baseline** (Goal 13). Before the `shownColumns` change, record on the measure
    grid (50 000 rows × 30 columns, `patterns.ts:293`) the time from writing `order` (one column
    moved) and `visibility` (one column hidden) to the next frame, median of 5 runs; repeat
    after. A new button "Measure move and hide" runs it (keys `patterns.gridMeasure.columns` and
    `.columnsResult`), through `columns` (the path before #262) and through `order` and
    `visibility`. The numbers go in the PR description.

### PR 2: column chooser, `WjGridApi`, Hide column, Columns…

Order of work: texts → menu items → chooser component → grid wiring → API → specs → docs.

1.  **Texts** (D13, § 10). `src/wj-grid-texts.ts`: add the PR 2 keys of § 10 to `WjGridTexts`
    with TSDoc, and their values to `WJ_GRID_EN` and `WJ_GRID_IT`. `src/wj-grid-intl.spec.ts`:
    the existing "every set has every key" check covers them; add one case that `chooserMoveUp`
    puts the header in the text.
2.  **Menu items** (D10, § 7).
    - `src/header-menu/menu-item.ts`: `MenuItemId` gains `hide` and `columns`; the group union
      gains `column`; `MenuState` gains `chooser: boolean` (available) and `hideable: boolean`
      (this column); new `columnItems` after `widthItems`.
    - `src/header-menu/menu-item.spec.ts`: Hide only on a hideable column; Columns… present when
      the chooser is available, absent otherwise; group order sort, width, column.
    - `src/header-menu/wj-grid-header-menu.ts`: no change; a separator already goes before an
      item that starts a new group (`wj-grid-header-menu.ts:120-123`).
3.  **Chooser component** (D11, D12, § 8).
    - New `src/column-chooser/wj-grid-column-chooser.ts`, `.html`, `.scss`, `.spec.ts`; selector
      `wj-grid-column-chooser`, standalone, `OnPush`, not exported.
      - Inputs: `rows` (`{ id, header, checked, hideable, reason: 'cannot-hide' | 'space' |
null, position, count }[]`), `moves` (boolean), `canReset` (boolean), `announcement`
        (`{ text, seq } | null`; a new `seq` repeats the same text), `texts`.
      - Outputs: `toggleColumn(id, visible)`, `moveColumn(id, 'up' | 'down')`, `resetColumns()`,
        `closed()` (prefixed so they do not shadow native DOM events, lint
        `no-output-native`).
      - After first render it calls `showModal()` and focuses the first enabled control, else
        Done. `cancel` (Escape) and Done call `close()`; the `close` event emits `closed`. The
        component does not move focus on close.
      - Rows `@for` tracked by id; after a move it refocuses the same button of the moved row
        (`afterNextRender`); buttons are never `disabled`, only `aria-disabled`, so an edge
        button keeps focus.
      - A click on an `aria-disabled` control does nothing.
      - Own polite live region inside the dialog, set from `announcement`.
    - Styles, inside `@layer wj-grid` as `wj-grid.scss:19` does: surface from
      `var(--wj-grid-menu-background, #{$menu-background})` and
      `var(--wj-grid-menu-color, #{$menu-color})`, with the fallbacks of
      `header-menu/wj-grid-header-menu.scss:3-6` moved to a shared partial
      `src/_menu-tokens.scss` used by both; `inline-size: min(30rem, 100%)`,
      `max-block-size: 80dvh`, list scrolls; below `40rem` full width; `::backdrop` background
      `rgb(0 0 0 / 32%)`; forced-colours border `CanvasText`; buttons at least 24 × 24 px
      (WCAG 2.5.8). Units and breakpoints per `client-conventions`.
    - Spec: opens modal, focus on the first enabled control (Done when none); checkbox emits
      `toggleColumn`; non-hideable row has a checked `aria-disabled` checkbox and "Cannot be hidden";
      `space` row shows "Hidden: not enough space" with the checkbox state of its user choice;
      both apply → `space`; move buttons on every row emit with direction, edges
      `aria-disabled` and still focusable, focus kept on the moved row; no move buttons when
      `moves` is false; Reset emits, `aria-disabled` blocks it; Escape and Done emit `closed`;
      live region text per `announcement`, repeated on a new `seq`; labels name the column.
4.  **Grid wiring** (D10, D11, D12, § 4, § 7, § 8).
    - `src/wj-grid.ts`:
      - `chooserAvailable` computed: some declared column hideable or `reorderColumns()`.
      - `hasMenu` (`:983-985`) per D10. New `anyMenu` computed
        (`anySortable() || anyResizable() || chooserAvailable()`), used by `headerHeight`
        (`:548-552`) instead of "any sortable or resizable".
      - `itemsOf` (`:987`): pass `chooser` and `hideable` in `MenuState`.
      - `runMenuCommand` (`:1048`), after the shared `closeMenu(true)`: `hide` →
        `setVisible(id, false)` and `announceLater(() => texts.columnHidden(header))`;
        `columns` → open the chooser with the return target `{ columnId }`.
      - Private `setVisible(id, visible)`: writes `visibility` only on change.
      - `chooserOpen = signal<{ columnId: string } | { element: HTMLElement | null } | null>`
        (`null` while closed); `chooserRows` computed from `displayOrder`, `columns`,
        `visibility` and the space rule; `chooserAnnouncement` signal; handlers
        `onChooserToggle` (`setVisible`, announce shown or hidden), `onChooserMove`
        (`listStep` → `move` → write `order` when it returns a new array, announce the
        position), `onChooserReset` (`order.set([])`, `visibility.set({})`, announce once),
        `onChooserClosed` (set `chooserOpen` to `null`, then focus: the header by column id if
        shown, else the stored element if still connected, else `hasFocus = true` so the
        existing effect focuses the active cell).
      - `canReset`: `order().length > 0 || Object.keys(visibility()).length > 0` (raw models,
        D12).
      - Private `openColumnChooser()` in this order: no-op if `chooserOpen()` is set; warn and
        return when not available; if `pressed?.dragging`, `release()` and commit as
        `onHandleUp` does, else `release()`; `confirmResize()`; `closeMenu(false)`;
        `hideTooltip()`; store `document.activeElement`; open. PR 3 adds "confirm move mode or a
        move press" after `hideTooltip()`.
      - `openMenu` (`:999`) also refuses while `chooserOpen()` is set.
    - `src/wj-grid.html`: `@if (chooserOpen())` renders `wj-grid-column-chooser` after the menu,
      outside `.table`; the `@if` around `${gridId}-menu-hint` (`:137`) uses `anyMenu()`.
    - `client/projects/wj-grid/theme/material.scss`: no new property (the chooser reuses the
      menu's).
5.  **API** (D11, § 2).
    - New `src/wj-grid-api.ts`: `export interface WjGridApi<T> { openColumnChooser(): void; }`
      with TSDoc (the object stays valid for the grid's lifetime; calls after destroy do
      nothing).
    - `src/public-api.ts`: export `WjGridApi`.
    - `src/wj-grid.ts`: `apiReady = output<WjGridApi<T>>()`, emitted once in `afterNextRender`
      from the constructor with an object whose `openColumnChooser` calls the private method.
6.  **Grid specs.**
    - New `src/wj-grid-chooser.spec.ts`, one `describe` per CUJ 1, 5, 8 plus: Columns… on the
      always-shown column and on menu columns, not on plain columns; a hide-only grid gets the
      menu hint and its `aria-describedby` resolves; Hide moves focus to the neighbour header
      and announces after the focus move; hiding every hideable column leaves Columns… on the
      always-shown column (Problem point 5); toggles write one explicit entry each; chooser
      moves count all declared columns and move across hidden ones; Reset writes `[]` and `{}`,
      announces once inside the chooser, leaves `widths` and `sort`, and is `aria-disabled`
      when both are empty; `apiReady` emits once; `openColumnChooser()` returns focus to the
      caller; a second call while open does nothing; closing after the opener header was hidden
      from the chooser sends focus to the active cell; no menu while the chooser is open;
      `openColumnChooser()` during resize mode confirms the resize first and during a handle
      drag commits it; warning when not available.
    - `src/wj-grid-sorting.spec.ts:301-302` and `src/wj-grid-resizing.spec.ts:909`: the header
      height assertions still hold; add one case for a hide-only grid's taller row.
    - `src/header-menu/wj-grid-header-menu.spec.ts`: one case for three groups with separators.
7.  **Docs.**
    - `client/projects/wj-grid/README.md`: "Hiding and moving columns" gets the chooser, Hide
      column, Columns… and which columns have a menu (D10), and a new "API" section on
      `apiReady` and `WjGridApi`; "Header menu" (`:178`) lists the column group.
    - `docs/designs/wj-grid-265-header-menu.md:173, 333` and D7, `docs/analysis/10-wj-grid.md:19-22`:
      per § 12.
8.  **Demo.** On the "Data grid" sample: `(apiReady)="gridApi = $event"` and a "Columns" button
    next to the grid that calls `gridApi?.openColumnChooser()`; key `patterns.gridColumns`
    ("Columns" / "Colonne") in `en.json` and `it.json`.

### PR 3: move mode and the shared gesture state

Order of work: gesture state refactor (resize only, specs unchanged) → `applyMoveKey` → move
mode wiring → tap to place → specs → docs. The refactor lands as its own commit so a reviewer
can see that resize behaviour did not change.

1.  **Gesture state** (D15, § 5).
    - `src/wj-grid.ts`: replace `resizeMode` (`:495`) and `pressed` (`:497`) with one private
      plain field `gesture: Gesture`:

      ```text
      type Gesture =
        | { kind: 'idle' }
        | { kind: 'resize-press'; columnId; pointerId; startX; lastX; dragging; handle; frame; detach }
        | { kind: 'resize-mode'; columnId }
        | { kind: 'move-mode'; columnId; target: { anchorId; side } | null }
        | { kind: 'move-press'; … }   // PR 4
      ```

      The `resize-press` fields are those of `Press` (`:112`). A small private signal
      `gestureView` (`{ kind, columnId, target }`, no pointer data) is set by one `setGesture`
      method on every transition; the template, the host classes and `displayOrder` read it.
      Readers to migrate: `:645`, `:1004` (`openMenu` guard becomes "gesture is idle"), `:1208`,
      `:1664` (`onFocusOut`), the "column left" effect (`:671-682`, one switch over the kind),
      and the resize-mode class bindings. `draft` (`:417`) stays for widths; `placeClick`
      stays.

    - Every existing spec in `src/wj-grid-resizing.spec.ts`, `src/wj-grid-menu.spec.ts` and
      `src/wj-grid-focus.spec.ts` must pass unchanged at the end of this commit.
2.  **Move key reducer** (D8, § 6).
    - `src/column-order.ts`: `MoveKeyResult { state, effect, preventDefault }`, where `state`
      is the next target and `effect` is `step`, `limit`, `confirm`, `cancel`, `ignore` or
      `pass`; `applyMoveKey(state, key, context)` with the key table of § 6. It takes the
      `ResizeKey` shape and reuses `IGNORED` from `column-resize.ts:133` (exported), plus
      Shift+F10. `context` carries the displayed order, shown ids, the column id and RTL.
    - `src/column-order.spec.ts`: every row of the § 6 table, RTL mirror, edges announce again
      without moving, Tab and Shift+Tab confirm without `preventDefault`, Alt+Enter passes
      without `preventDefault`, held Enter ignored, held arrows repeat, Shift+Arrow ignored.
3.  **Texts.** `src/wj-grid-texts.ts`: the PR 3 keys of § 10, EN and IT.
4.  **Menu item.** `src/header-menu/menu-item.ts`: `move` id, first item of the `column` group,
    present when `reorderColumns`, disabled when one column is shown; `MenuState` gains
    `reorder: boolean` and `shownCount: number`. `hasMenu` adds "the grid has
    `reorderColumns`" only through `chooserAvailable` (D10). `src/header-menu/menu-item.spec.ts`:
    those rows.
5.  **Move mode wiring** (D8, D9, § 6).
    - `src/wj-grid.ts`:
      - `runMenuCommand('move')` → `enterMoveMode(columnId)`: after the shared `closeMenu(true)`,
        sets `move-mode` with no target, announces `moveStarted` later.
      - `displayOrder`: `target ? move(effective, columnId, target.anchorId, target.side) :
effective`.
      - `onKeydown` (`:756`): the move-mode branch next to the resize-mode branch, calling
        `applyMoveKey` and applying its effect; after a step set `revealPending = 'nearest'`
        and refocus the moved header in `afterNextRender`.
      - `confirmMove()`: if `displayOrder()` is not the effective order (identity), write it to
        `order` once; announce `columnMoved` or nothing; set `idle`. `cancelMove()`: set
        `idle`, announce `moveCancelled`.
      - Header click handler (`:905-925`): before sorting, if in move mode: on another header,
        set the target by the half hit (RTL mirrored), confirm, refocus the moved header and set
        `revealPending = 'nearest'`; on the moving header, confirm. A click elsewhere in the grid
        confirms (`onClick` body branch).
      - `onHandlePointerDown` (`:1100-1110`): in move mode, confirm and return.
      - `onFocusOut` (`:1655-1678`): a move-mode branch that runs after render: if focus is on
        the moved header, on another header of this grid, or the target was disconnected by the
        move, do nothing; else confirm.
      - `onPointerOver` tooltip guard (near `:1686`) and the one at `:1642`: also skip when the
        gesture is not idle.
      - `openColumnChooser()`: confirm move mode after `hideTooltip()`.
    - `src/wj-grid.html`: `[class.moving]` on the header in move mode; `[class.move-mode]` on the
      header row, like `resize-mode`.
    - `src/wj-grid.scss`: `.moving` outline as `.resizing` (`:229`); `.header.move-mode
.menu-glyph` joins the rule at `:221-224`; header cursor `pointer` in move mode.
6.  **Specs.** New `src/wj-grid-moving.spec.ts`: CUJ 2, 3 and 4; each key of § 6 on the grid;
    after each step `document.activeElement` is the moved header and the mode is still on
    (Risks); announcements for step, edge, confirm (none when unchanged), cancel; Tab confirms
    and leaves the grid; a click on the right half of another header places after and does not
    sort; a click on the moving header confirms; a pan (pointerdown and pointermove with no
    click) moves nothing and keeps the mode; a press on a resize handle confirms and does not
    start a resize; move across a hidden column (Goal 3 example); a column removed by the app
    during move mode ends the mode silently; an app `order` write during the mode keeps the
    pending move on the new order; RTL arrows mirrored; no menu and no tooltip during move mode.
7.  **Docs.**
    - `docs/analysis/10-wj-grid.md:258-270`: header keys table gains Move column via the menu
      and the move-mode keys.
    - `docs/designs/wj-grid-261-resizing.md:178`: the gesture state now covers move and drag.
    - `client/projects/wj-grid/README.md`: "Accessibility and keyboard" (`:32`) gets the
      move-mode keys; "Hiding and moving columns" gets Move column and tap to place.
8.  **Demo.** On the "Data grid" sample: `reorderColumns`.

### PR 4: mouse drag

1.  **Drop geometry** (D6, § 9).
    - `src/column-order.ts`: pure `dropTarget(bounds, x, rtl, movingId)` with
      `bounds: readonly HeaderBounds[]` (`{ id; left; right }`, physical edges in content
      coordinates), returning `{ anchorId, side } | null` (null when `move` would return the
      same array), and `edgeScrollStep(x, left, right, zone, elapsedMs)` returning pixels: 0
      farther than `zone` (3 rem, passed in px) from both edges, else a constant speed
      (`EDGE_SCROLL_SPEED`, px per ms, 0.5) times `elapsedMs`, negative near the left edge.
      Physical left and right, not start and end: `getBoundingClientRect` gives physical edges,
      and `scrollLeft` grows towards the right in both directions, so the scroll step needs no
      `rtl`; only `dropTarget` mirrors the halves. `DRAG_THRESHOLD` (`wj-grid.ts:74-75`) stays where it is; the
      column press reads the same constant as the resize press.
    - `src/column-order.spec.ts`: hits on each half, before the first and after the last header,
      RTL, unchanged-order null; scroll step inside and outside 3 rem, both edges, RTL, scaled
      by elapsed time.
2.  **Grid wiring.**
    - `src/wj-grid.ts`: `onPointerDown` (`:869`) starts `move-press` under the § 9 conditions
      (`pointerType === 'mouse'`): `header.setPointerCapture`, then `pointermove`, `pointerup`,
      `pointercancel` and `lostpointercapture` listeners on the header, removed by the
      gesture's `detach`, as `onHandlePointerDown` does (`:1126-1147`). Pointer data lives in
      the plain `gesture` field; a small signal `columnDrag` (`{ line } | null`, null outside a
      drag) drives the host class and the line. Past the
      threshold on x: measure header boundaries once (content coordinates), `hideTooltip()`,
      add `wj-grid-moving-column` to the host, start one `requestAnimationFrame` loop that reads
      the last pointer x, auto-scrolls by `edgeScrollStep`, recomputes the target and sets
      `columnDrag`. `pointerup` writes via `move` and announces `columnMoved`; Escape
      before the threshold ends the press, after it cancels; other keys are swallowed while
      dragging; `pointercancel`, `lostpointercapture` and the `ResizeObserver` callback
      (`:635-636`, new drag branch) cancel and announce `moveCancelled`. Every path ends through
      one `endColumnPress` that clears the frame, listeners, class and line, and sets `placeClick` when
      a drag happened.
    - `src/wj-grid.html`: one `div.drop-line` inside the scroll container, outside the rows,
      `aria-hidden="true"`, positioned by inline-start offset, rendered only while dragging.
    - `src/wj-grid.scss`: `.drop-line` (2 px wide, `--wj-grid-focus-ring-color`, spanning the
      header and the visible body); `:host(.wj-grid-moving-column)` cursor `grabbing` and
      `user-select: none`; forced colours use `Highlight`.
3.  **Texts.** No new keys: the drag reuses `columnMoved` and `moveCancelled`.
4.  **Specs.** New `src/wj-grid-dragging.spec.ts`: CUJ 6; below 4 px the click sorts; past 4 px
    the release does not sort; vertical movement alone never starts a drag; drop on each half;
    a drop that changes nothing writes nothing and announces nothing; Escape, `pointercancel`,
    lost capture and a grid resize cancel; auto-scroll near each edge changes `scrollLeft` and
    the target; no drag from the glyph or another no-sort part; no drag for `pointerType`
    `touch` or `pen`; no drag without `reorderColumns`; no drag in resize or move mode; no
    tooltip while dragging; RTL; `wj-grid-resizing.spec.ts` still passes.
5.  **Docs.** `client/projects/wj-grid/README.md`: drag with a mouse, Escape cancels, touch and
    pen use move mode and the chooser; `docs/analysis/10-wj-grid.md` Phase 2 entry marks the
    drag done.

### Verification plan

Automated, in every PR, from `client/`:

- `npx ng test wj-grid --watch=false` (the specs above plus every existing one);
- `npm run lint` and `npm run format:check`;
- `npm run build:grid`, then a grep of `client/dist/wj-grid/fesm2022/*.mjs` for `@angular/cdk`
  (absent) and, from PR 2, for `wj-grid-column-chooser` (present);
- `npx ng build rota` (the demo compiles against the library).

By hand on `/dev/patterns` (`npx ng serve rota --port 4317`), recorded in each PR description.

PR 1:

| Check                                     | Expected                                               |
| ----------------------------------------- | ------------------------------------------------------ |
| Edit `order` and `visibility` in the demo | Headers and cells follow; nothing written back on load |
| Measure grid, move and hide (Goal 13)     | Before and after medians in the PR description         |

PR 2:

| Check                                                                  | Expected                                                                             |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 360, 840 and 1280 px; 200 % text at 360 px                             | Chooser full width below 40 rem, list scrolls, row buttons wrap (WCAG 1.4.4, 1.4.10) |
| Keyboard only: CUJ 1, 8                                                | Focus as described; Tab stays inside the chooser until it closes                     |
| NVDA + Firefox and Chrome, JAWS + Chrome, VoiceOver + Safari: CUJ 1, 5 | Dialog name, checkbox states, reasons, move button names, announcements              |
| Focus return from `<dialog>` in Chrome, Firefox, Safari                | To the opener header, or to the app button                                           |
| Touch on a phone: CUJ 5                                                | Chooser usable with taps; buttons at least 24 × 24 px                                |
| Light and dark, forced colours, English and Italian                    | Chooser surface, borders and disabled controls visible                               |

PR 3:

| Check                          | Expected                                                          |
| ------------------------------ | ----------------------------------------------------------------- |
| Keyboard only: CUJ 2           | Focus stays on the moved header; Escape restores                  |
| NVDA, JAWS, VoiceOver: CUJ 2   | Position announced once per step (Open Questions)                 |
| Touch on a phone: CUJ 3, 4     | Tap to place does not sort; a pan scrolls and keeps the mode      |
| Light and dark, forced colours | `moving` outline at 3:1 contrast against the header (WCAG 1.4.11) |
| RTL                            | Arrows and tap halves mirrored                                    |

PR 4:

| Check                          | Expected                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------ |
| Mouse: CUJ 6                   | Line follows, edge auto-scroll, click never sorts after a drag, Escape cancels |
| Pen and touch                  | A press never drags; tap sorts as before                                       |
| Light and dark, forced colours | Drop line at 3:1 contrast against header and body (WCAG 1.4.11)                |
| RTL                            | Drop halves and auto-scroll mirrored                                           |

### Non-functional requirements

- **Bundle:** one small private chooser component, one pure file and one interface; no new
  dependency; `@angular/cdk` stays out (D0, D5).
- **Rendering cost:** `displayOrder` recomputes only when `columns`, `order` or the pending move
  change; `hiddenIds` only when `columns`, `visibility` or the grid width change, and stays a
  string compared by value. A drag touches only the drop line on each frame, never the rows
  (D6). The chooser exists only while open. Goal 13 sets the measured bar.
- **Public surface:** see § 2. Breaking only for apps that build a full `WjGridTexts` set (D13).
- **Accessibility:** WCAG 2.2 AA as the roadmap requires: 2.1.1 keyboard for every move and
  toggle; 2.5.7 a single-pointer alternative to drag (tap to place, chooser); 2.5.8 target size
  for chooser buttons; 4.1.2 name and role for dialog, checkboxes and buttons; 4.1.3 status
  messages through live regions; 1.4.4 resize text to 200 %; 1.4.10 reflow, checked at 360 px;
  1.4.11 non-text contrast of 3:1 for the drop line and the `moving` outline.
