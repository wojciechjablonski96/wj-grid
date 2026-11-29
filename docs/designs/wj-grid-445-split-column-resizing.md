# wj-grid: split ColumnResizing into HandleDrag, ResizeMode, ResizeWidths and a facade

*   **Author:** Wojciech Jablonski
*   **Status:** Implemented ([PR #446](https://github.com/wojciechjablonski96/rota/pull/446))
*   **Date:** 2026-11-29
*   **Issue:** [#445](https://github.com/wojciechjablonski96/rota/issues/445)
*   **Related:** [ADR-0007](../analysis/adr/0007-wj-ui-library.md) (the wj-ui and wj-grid
    libraries), [`CODING_STANDARDS.md`](../../client/projects/wj-grid/CODING_STANDARDS.md),
    [`column-resizing.ts`](../../client/projects/wj-grid/src/features/resizing/column-resizing.ts),
    [folder README](../../client/projects/wj-grid/src/features/resizing/README.md)

--------------------------------------------------------------------------------

## Overview

`ColumnResizing` (`client/projects/wj-grid/src/features/resizing/column-resizing.ts`, 681 lines)
resizes grid columns in four ways: dragging a header edge, double-clicking it to fit, keyboard
resize mode (Ctrl+Enter or Cmd+Enter) and the width items of the header menu. This change splits
the class so that the pointer press and keyboard resize mode each live in their own file with
their own state, behind the same `ColumnResizing` facade. Grid behaviour, the public API and
`grid/wj-grid.ts` stay as they are.

The reason is locality, not size. `CODING_STANDARDS.md` says: "A file above 400 lines is split
when a change adds a new job to it, not by this rule alone." No new job is added here; the file is
split because two jobs that are already in it are interleaved (see The Problem). That every file
ends up under 400 lines is a result, not the goal.

## Background

The terms below are used throughout. All paths are relative to `client/projects/wj-grid/src/`.

*   **Gesture owners.** A gesture is anything that holds the grid until it ends: a resize press,
    resize mode, a column drag, move mode. Each feature that runs one implements `GestureOwner`
    (`core/contracts/gesture-owner.ts`), usually by extending `GestureOwnerBase`, which gives
    every hook a do-nothing default. The hooks:
    *   `isActive()` and `columnId()`: whether this owner's gesture runs, and on which column.
    *   `onKey(event)`: keys while the gesture runs (and, for resizing, the Ctrl+Enter entry when
        idle); returns `'stop'` or `'pass'`.
    *   `end(how)`: ends the gesture from outside. `'commit'` keeps what the gesture shows, as a
        release or a confirm would; `'cancel'` drops it silently.
    *   `onPointerDownElsewhere(event)`: a press outside the owner's own elements; returns
        whether the owner used it.
    *   `onHostResize()`: whether the grid should measure again after its host changed size.
    *   `onFocusLeft(focused)`: focus moved; `focused` is the new active element.
    *   `suppressesTooltip()`: whether the cell tooltip must stay closed.
*   **`GestureList`** (`grid/gestures.ts`) holds the registered owners. Its `current` and `busy`
    are computed signals over the owners' `isActive()`, so `isActive()` must read signals to
    keep them up to date. `register` adds a dev-mode effect that warns when two owners are
    active at once. `endGesture(how)` calls `end` on the current owner.
*   **`MenuContributor`** (`core/contracts/menu-contributor.ts`): a feature that adds items to
    the header menu (`offersItems`, `menuItems`, `runMenuItem`).
*   **`ResizingPort<T>`** (`core/contracts/resizing-port.ts`): everything the grid hands
    `ColumnResizing` (column model, focus, announcer, tooltip, gate, host element, gestures and
    more). It is the feature's only way into the grid.
*   **The draft.** `columnModel.draft()` is the width shown while a gesture runs:
    `{ columnId, width, inMode }`. The grid renders the draft instead of the stored width until
    the gesture writes the width or clears the draft. `inMode` tells resize mode's draft from a
    drag's.
*   **The gate.** `gate` (the grid's `ClickGate`) remembers the cell a pointer pressed, so the
    click that follows a press on a header does not also sort or select. Finishing a resize
    clears it.
*   **The announcer** (`core/services/grid-announcer.ts`) writes a polite live region.
    `announce(text)` writes at once; `announceLater(text)` writes after 300 ms; `cancel()` drops
    only the pending delayed text. A text already written stays.
*   **Stale mode.** Resize mode whose draft is gone or now belongs to another column (a column
    model update cleared it). Today the mode notices at the next key and finishes.
*   **Placing the edge.** In resize mode, a primary press elsewhere in the header row sets the
    width so the column's trailing edge sits under the pointer, then confirms.
*   **The dragged flags.** `lastPressDragged` and `previousPressDragged` record whether the last
    two presses on a handle went past the drag threshold. Every time a press is detached, the
    last value moves into `previousPressDragged` and the press's own result into
    `lastPressDragged` (the shift). A double-click fits only when neither press dragged, because
    a double-click is two clicks and either may have been a short drag.

## The Problem

To change one way of resizing, a reader has to keep both in mind.

*   **One union for two modes.** The class stores the gesture under way in one signal whose
    value is either a pointer press (`{ kind: 'press' } & Press`) or resize mode
    (`{ kind: 'mode', columnId, original }`). Two getters (`pressed`, `resizeMode`) pick the
    variant with `Extract<>`. Most methods start by asking which variant is active.
*   **Interleaved members.** About 40 members of both modes sit in one file in no particular
    order. Lines 375–412 run `detachPress` (pointer), `widthAt` (shared) and `enterResizeMode`
    (keyboard) back to back; `end()` handles both modes; and the two dragged flags sit at the top
    of the class next to the mode's state.
*   **A buried hand-off.** The two modes pass control to each other in three places. Two are
    already named (`settleOtherGesture`, `onHandleDblClick`), though they read both modes'
    state. The third is buried: when a press that did not drag ends, `onHandleUp` enters resize
    mode inline, after the drag branch, in an order that matters (enter the mode before moving
    focus, so the focus move does not open the tooltip).

The state itself is small: one signal and two booleans. The cost is locality. Reading the
keyboard path means skipping pointer ids, animation frames and drag flags, and the reverse.

## Goals

*   A reader can read and change resize mode without meeting `Press`, pointer ids, animation
    frames or the drag flags, and can read and change the pointer press without meeting the key
    table or the mode's original width.
*   Each hand-off between the two modes is one named method in the facade.
*   No behaviour change, checked by:
    *   the existing specs, which pass unchanged;
    *   new characterization tests, written before the split, which pass before and after it;
    *   `npm run api:grid`, which leaves `etc/wj-grid.api.md` unchanged.
*   The folder `README.md` describes the four classes, the hand-off order and the invariants the
    union used to enforce through its type.

## Non-Goals

*   No change to `grid/wj-grid.ts`, `grid/wj-grid.html` or `core/contracts/` (including
    `ResizingPort`, `GestureOwner`, `GestureOwnerBase`, `MenuContributor`).
*   No existing test is changed. The new tests go in a describe block of their own.
*   No change to the public API in `etc/wj-grid.api.md`, and no renamed member that the grid,
    the template or a spec calls (`enterResizeMode`, `finishResize`, `fitColumn`, `resetWidth`,
    `resetAllWidths`, `confirmResize`, `onHandlePointerDown`, `onHandleDblClick`).
*   No generic state-machine framework, no base class shared with `ColumnDrag`, no event
    emitters or Subjects between the parts.
*   No change to step sizes or key bindings: the key table stays in `core/logic/resize-width.ts`.
    Only the Ctrl+Enter check moves, into `resize-mode.ts`.
*   No tidying that changes numbers, such as replacing `fitWidth`'s `clamp` with `clampWidth`
    (that adds rounding).
*   No split of `grid/wj-grid.ts` or any other large file.

## Critical User Journeys (CUJs)

The journeys belong to the developer maintaining wj-grid; the grid's users see no difference.

### CUJ 1: Change a resize-mode key

*   **Given**: a developer wants Page Up and Page Down to step by 4 rem in resize mode.
*   **When**: they open `core/logic/resize-width.ts` (the key table) and `resize-mode.ts` (the
    effect switch).
*   **Then**: they find the key table and the switch that applies its effects without reading
    pointer code, and the change touches no other file in `features/resizing/`.

### CUJ 2: Change the drag threshold behaviour

*   **Given**: a developer wants a pen press to drag only past a larger threshold.
*   **When**: they open `handle-drag.ts`.
*   **Then**: press start, move, release and cancel are all in that file, and the mode's state
    does not appear in it.

### CUJ 3: Understand what a click on a handle does

*   **Given**: a developer wonders why a click on a resize handle enters resize mode.
*   **When**: they open `column-resizing.ts`.
*   **Then**: one named method shows what happens and in which order: enter the mode, activate
    the header, focus it; the press is cleared after the method returns.

## Technical Plan (Architecture)

### Shape

`ColumnResizing` stays the one `GestureOwner` and `MenuContributor` the grid registers. It builds
its three parts in its constructor, after `super()`, and keeps no gesture state of its own.

```text
                 grid/wj-grid.ts, wj-grid.html   (unchanged callers)
                                |
                                v
   +---------------------- ColumnResizing<T> (facade) -----------------------+
   |  GestureOwner hooks, template entries, menu, public commands,           |
   |  the hand-offs, commit, finishResize, the mode-outcome switch            |
   +-----------+------------------------------+------------------------------+
               |                              |                    |
               v                              v                    |
        HandleDrag<T>                   ResizeMode<T>              |
        press signal,                   mode signal,               |
        dragged flags,                  Ctrl+Enter, effect switch, |
        listeners, frame,               steps, fit draft, cancel,  |
        Escape during a press           confirm, place edge,       |
               |                        reveal edge                |
               |                              |                    |
               +---------------+--------------+--------------------+
                               v
                        ResizeWidths<T>   (no state)
                        columnOf, currentWidth, fitWidth,
                        widthAt, share, say
```

Imports point down only:

*   `handle-drag.ts` imports `resize-widths.ts`, `press.ts` and `core/`.
*   `resize-mode.ts` imports `resize-widths.ts` and `core/`.
*   `resize-widths.ts` imports only `core/`.
*   No part imports `column-resizing.ts` or another part. An ESLint override enforces this
    (Detailed Implementation Plan, item 10).

Each part takes `ResizingPort<T>` itself, as every other feature in the library does; no narrower
port types are declared.

### How the parts talk to the facade

The two parts reach the facade in different ways, because their work starts in different places:

*   **`ResizeMode` returns an outcome.** Every call into it comes from the facade (a key, a
    confirm, a press elsewhere), so it can return what the facade must do next:

    ```text
    type ModeOutcome<T> =
      | { kind: 'none' }                                      // stay in the mode
      | { kind: 'finish' }                                    // the mode is over
      | { kind: 'commit'; columnId; original; width }         // write the width, then finish
      | { kind: 'reset'; column: WjGridResolvedColumn<T> }    // reset this column's width
    ```

    The facade handles it in one private method with an exhaustive `switch`.
*   **`HandleDrag` calls back.** Its work starts in pointer listeners on the handle, with no
    facade call to return to, so it receives a `DragCallbacks` object of arrow functions:

    ```text
    interface DragCallbacks {
      commit(columnId: string, original: number, width: number): void;  // a drag ended
      finish(): void;                                                   // a drag was dropped
      clicked(columnId: string, original: number): void;                // a press did not drag
    }
    ```

    `DragCallbacks` is the only new type of this kind in the library; no other feature takes
    callbacks today. The arrow functions keep the facade's hand-off methods private.

### ResizeWidths<T>

The width operations both modes use, with no gesture state:

*   `columnOf(columnId)`: the resolved column with that id. It replaces the six copies of
    `resolved().find(...)` (lines 152, 199, 318, 385, 418, 553).
*   `currentWidth(column)`, `fitWidth(column)`, `share(rem)`: moved unchanged.
*   `widthAt(columnId, clientX)`: today's body, with `columnOf` in place of its `find`.
*   `say(text, timing)` and the `AnnounceTiming` type: moved unchanged.

### HandleDrag<T>

The pointer press:

*   **State**: `press = signal<Press | null>`, plus the two dragged flags. The `Press` object put
    in the signal is the one the listeners and the frame close over; it is mutated in place
    (`lastX`, `dragging`, `frame`) and never copied, as today.
*   **Queries**: `isPressing()`, `isDragging()`, `columnId()`, `canFitOnDoubleClick()` (neither
    of the last two presses dragged).
*   **`accepts(event)`**: a primary mouse or pen press that nothing handled, while no press is
    on. The facade calls it first, so the order of checks stays as today.
*   **`start(event, columnId, original)`**: captures the pointer, sets the press, listens.
*   **Pointer handlers** (private), as today. On up the press is detached first. After a drag
    the press is cleared, then `callbacks.commit(...)` runs. Without a drag
    `callbacks.clicked(columnId, original)` runs, and the press is cleared after it returns.
*   **`onKey(event)`**: during a press every key is stopped; Escape cancels the press.
*   **`end(how)`**: today's press branch of `end()`.

`HandleDrag` clears its own press on every path: the facade never touches it.

### ResizeMode<T>

Keyboard resize mode:

*   **State**: `mode = signal<{ columnId: string; original: number } | null>`.
*   **Queries**: `isOn()`, `columnId()`, `originalFor(columnId)` (the original width when the
    mode is on that column, else null), `isFocusOutside(focused)` (the mode is on and `focused`
    is not its header cell).
*   **`enter(column, width, timing)`**: today's `enterResizeMode`.
*   **`onShortcut(event)`**: with no gesture, Ctrl+Enter (Cmd+Enter) on a resizable header
    enters the mode; returns `'stop'` or `'pass'`.
*   **`onKey(event)`**: today's `onResizeKey`. Steps, limits and fit stay in the mode and return
    `none`; Enter returns what `confirm()` returns; Escape announces the cancel and returns
    `finish`; reset returns `reset`; a stale mode returns `finish`.
*   **`confirm()`**: today's `confirmResize`. With the draft on the mode's column it returns
    `commit`; with no matching draft, `finish`; with the mode off, `none`.
*   **`placeEdge(event)`**: sets the draft at the pointer; returns whether it did.
*   **`leave()`**: clears the signal.

### The facade

`ColumnResizing<T>` keeps every member the grid, the template or a spec calls, with the same
signature. Every member asks the press first, then the mode, then handles the idle case; today
the union made the first two exclusive, so the order changes nothing:

| Member | Press on | Mode on | Idle |
| --- | --- | --- | --- |
| `isActive()` | true | true | false |
| `columnId()` | `drag.columnId()` | `mode.columnId()` | null |
| `onKey` | returns `drag.onKey(event)` | runs the outcome of `mode.onKey(event)`, returns `'stop'` | returns `mode.onShortcut(event)` |
| `end('commit')` | `drag.end('commit')` | `confirmResize()` | `confirmResize()` (does nothing) |
| `end('cancel')` | `drag.end('cancel')` | `finishResize()` | `finishResize()` |
| `onPointerDownElsewhere` | false | on a handle false; else `mode.placeEdge`, then `confirmResize()`, returns whether placed | false |
| `onHostResize` | `!drag.isDragging()` | true | true |
| `onFocusLeft` | nothing | `confirmResize()` when `mode.isFocusOutside(focused)` | nothing |

`isActive()` and `columnId()` read the two parts' signals, so the `GestureList` computeds that
read them stay up to date.

**The hand-offs:**

1.  **`handOverToMode(columnId, original)`**, private, the new name for the buried block of
    `onHandleUp`. `HandleDrag` calls it through `clicked`. Find the column's index; if it is
    gone, stop. Otherwise, in this order: `mode.enter(column, original, 'after-focus-move')`,
    `focus.activate({ row: 0, column: index })`, focus the header cell. `HandleDrag` clears its
    press after this method returns, so `isActive()` is true throughout, and the tooltip is
    already hidden and suppressed (the mode's draft is set) when the focus move would open it.
2.  **`settleBeforePress()`**, private, today's `settleOtherGesture` renamed. If another owner
    is busy, end its gesture and report that the press is used up. If resize mode is on, confirm
    it and go on.
3.  **`onHandleDblClick(columnId)`**, public (the template calls it at `wj-grid.html:78`).
    Ignore it when the column is gone, a press is on, or `drag.canFitOnDoubleClick()` is false.
    Otherwise fit with `mode.originalFor(columnId) ?? widths.currentWidth(column)` as the
    original width.

**Writing and finishing** stay in the facade, so there is one path for both modes:

*   `commit(columnId, original, width)`, private, is today's `commit`: when the width changed,
    write it and announce `widthSet`; then `finishResize()`.
*   `finishResize()` is today's body with `if (this.resizeMode) this.gesture.set(null)` replaced
    by `mode.leave()`: cancel the pending announcement, leave the mode, clear the gate, clear the
    draft, then (unless the grid is being destroyed) offer the focused header's tooltip after
    the next render. `announcer.cancel()` drops only the pending delayed text, so the `widthSet`
    that `commit` has just written stays. Like today it leaves a press alone: every press path
    clears its press itself.

`fitColumn`, `resetWidth`, `resetAllWidths`, `enterResizeMode`, `confirmResize`, the menu members
and `suppressesTooltip` stay in the facade and delegate.

**A dev-mode check.** The type no longer forbids a press and resize mode at the same time. The
facade's constructor adds, in dev mode only, an effect on `port.injector` that warns when both
are on, as `GestureList.register` does for two owners. Effects run after synchronous code, so
the hand-off's synchronous window never triggers it.

### Invariants the union used to enforce

The folder README states these:

*   At most one of press and mode is on, except inside `handOverToMode`, where both are on the
    same column for one synchronous step.
*   A press always starts with the mode off (`settleBeforePress` confirms it first).
*   Each press shifts the dragged flags exactly once: detaching shifts them, clearing the press
    does not.
*   A finished resize runs write, announce, cancel the pending announcement, leave the mode,
    clear the gate, clear the draft, in that order. Detaching a press runs before releasing the
    pointer capture.

### API and size impact

*   No change to `etc/wj-grid.api.md`: `ColumnResizing` is internal and its called members keep
    their signatures.
*   Members with no outside caller become private or move into a part: `release`, `widthAt`,
    `commit`, `share`, `currentWidth`, `onResizeKey`, `pressed`, `resizeMode`.
*   Expected sizes: facade about 230 lines, `resize-mode.ts` about 220, `handle-drag.ts` about
    180, `resize-widths.ts` about 100. The total grows by about 50 lines of signatures, the
    outcome type and the callbacks.
*   Actual sizes: facade 315 lines, `resize-mode.ts` 249, `handle-drag.ts` 221,
    `resize-widths.ts` 81. The facade keeps the menu contributor (`offersItems`, `menuItems`,
    `runMenuItem`), `fitColumn`, `resetWidth`, `resetAllWidths` and the dev-mode check, which
    the estimate left out; each part keeps its TSDoc. Every method stays within the limits of
    `CODING_STANDARDS.md`.

## Risks & Mitigations

*   **The compiler no longer forbids press and mode together.** Mitigation: every facade member
    checks the press first, the invariants are in the folder README, and the dev-mode effect
    warns if both stay on.
*   **The hand-off order regresses.** If the focus move ran before the mode was on, focus-in
    would open the tooltip, and the mode would hide it a moment later: the end state looks the
    same. Mitigation: characterization test 2 watches for the tooltip opening at all, and is
    checked once by hand to fail when the order is swapped.
*   **A synchronous reader sees both on.** During `handOverToMode` a focus-in handler could read
    the facade. Every member gives the same answer as today in that window (`isActive` true,
    `columnId` the same column, `onHostResize` true because the press did not drag). The
    focus-out handling in `features/focus/grid-focus.ts` (`onFocusOut`) runs in a microtask,
    after the press is cleared.
*   **`GestureList` stops updating.** If `isActive()` read a plain field, `current` and `busy`
    would go stale. Mitigation: both queries read the parts' signals; the existing gesture
    lifecycle specs fail if they do not.
*   **Field initialisers run before the constructor body.** The parts need `port`, a constructor
    parameter property. Mitigation: build them in the constructor after `super()`, not in field
    initialisers.
*   **Lint limits.** The new describe block must stay under `max-lines-per-function` (200 for
    specs); each new method under cognitive complexity 15.
*   **Coverage only through the DOM.** The parts have no unit specs of their own. The DOM specs
    drive every branch through the grid, read the grid as a user does, and so keep working
    through the split; unit specs for the parts would pin the new internal shape and need
    rewriting at the next refactor.

The change has no security, data or performance impact: it moves code inside one internal
feature and allocates the same objects per gesture as today.

## Alternatives Considered

### Alternative A: Two nullable signals in the same file

*   **Pros**: Removes the union and the `Extract<>` getters with the smallest diff; no new files.
*   **Cons**: The file stays about 680 lines with both modes' members interleaved; a reader
    still meets pointer code while reading keys.
*   **Reason for Rejection**: it fixes the type, not the locality, so it fails the first goal.

### Alternative B: Two-way split (pull out only the press, or only the mode)

*   **Pros**: One new file and one fewer class to learn.
*   **Cons**: What stays in `column-resizing.ts` is about 470–490 lines.
*   **Reason for Rejection**: the remaining file still mixes one mode with the shared width code
    and the hand-offs, so a reader of that mode still meets code that is not its own.

### Alternative C: Register press and mode as two `GestureOwner`s, as reordering does

*   **Pros**: Mirrors `features/reordering/`, where `ColumnDrag` and `MoveMode` are separate
    owners; no facade needed.
*   **Cons**: Needs changes in `grid/wj-grid.ts` (registration, key routing, menu list,
    `finishResize` call), which the Non-Goals exclude. The click hand-off becomes a switch
    between two owners that must know each other.
*   **Reason for Rejection**: it brings `wj-grid.ts` into scope. Reordering can register two
    owners because its drag and move mode never hand off; resizing hands off three times.

### Alternative D: Three files, shared width helpers kept in the facade

*   **Pros**: One file fewer; the helpers stay next to the public commands that use them.
*   **Cons**: Both parts would call back into the facade for every width read and announcement,
    so the callbacks would grow to most of the facade.
*   **Reason for Rejection**: a stateless fourth file gives the parts a dependency with no back
    edge and keeps the callbacks to three.

### Alternative E: A composite owner whose parts each extend `GestureOwnerBase`

*   **Pros**: Each part answers the hooks that concern it; the facade forwards by loop.
*   **Cons**: Each part carries hooks it never uses; the idle branches (Ctrl+Enter, `end` when
    idle) belong to neither part and need special cases anyway.
*   **Reason for Rejection**: dead hooks and no gain while `wj-grid.ts` is out of scope. Worth
    reconsidering if `wj-grid.ts` is split later.

### Alternative F: A short-lived state object per gesture, held in `current` by the facade

*   **Pros**: A classic state pattern; each state class holds only its own methods.
*   **Cons**: The facade keeps one signal of gesture state again; an object is allocated per
    gesture; the shape departs from the sibling folders (`ColumnDrag`, `MoveMode`).
*   **Reason for Rejection**: it moves the union into a class hierarchy instead of removing it.

### Alternative G: Derive resize mode from `draft.inMode` instead of a signal

*   **Pros**: One piece of state fewer.
*   **Cons**: The draft can clear without the mode ending (a column model update). Today a stale
    mode ends at the next key; with a derived mode it would end at once.
*   **Reason for Rejection**: a behaviour change, which the goals exclude.

### Alternative H: Type each part's dependency as `Pick<ColumnResizing<T>, …>`

*   **Pros**: No callbacks interface; the part names the facade members it calls.
*   **Cons**: The part imports the facade, which imports the part.
*   **Reason for Rejection**: it breaks the one-way imports and makes the hand-offs public.

### Alternative I: The facade passes `this` and satisfies the callbacks by structure

*   **Pros**: No callbacks object.
*   **Cons**: The members the parts call (`commit`, `finishResize`, the click hand-off) must be
    public, so `handOverToMode` becomes callable by the grid.
*   **Reason for Rejection**: an object of arrow functions keeps them private for three lines in
    the constructor.

### Alternative J: Callbacks for `ResizeMode` too

*   **Pros**: Both parts reach the facade the same way.
*   **Cons**: Every call into the mode comes from the facade, so a callback would hide in the
    mode a step the facade could see in its own `switch`.
*   **Reason for Rejection**: an outcome keeps the next step visible in the facade and needs no
    second callbacks type.

## Resolved Decisions

Settled in the brainstorm (its brief is not committed; its conclusions are listed here) and in
the design review:

*   Four files: `handle-drag.ts`, `resize-mode.ts`, `resize-widths.ts`, `column-resizing.ts`;
    facade fields `drag`, `mode`, `widths`.
*   The Ctrl+Enter entry lives in `ResizeMode`, next to the mode it enters.
*   Comment and README edits outside the folder (`press.ts`, `src/README.md`) are allowed; no
    delegate is kept only to keep a doc line true.
*   Characterization tests land first, in the same PR, in a describe block of their own.
*   `widthAt` is reused for placing the edge (today a line-for-line copy) and `columnOf`
    replaces the six `find` copies; both give the same results.
*   The two characterization tests below are the only split-sensitive behaviours no test pins
    today: the brief's risk review listed every hand-off and order dependency and matched each
    against `wj-grid-resizing.spec.ts`.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

All paths are relative to `client/projects/wj-grid/`. One issue, branch
`445-wj-grid-split-column-resizing` off the latest `develop` (the integration branch; `master`
is the release branch), one PR to `develop`. Two commits: the characterization tests first (green
on today's code), then the split with its doc and lint changes.

### Target Files to Create/Modify

#### 1. `src/grid/wj-grid-resizing.spec.ts` (Modify, commit 1)

*   **Type / Scope**: DOM spec, Vitest browser mode.
*   **Proposed Changes**: add a new top-level
    `describe('WjGrid resizing, hand-offs between press and mode')` at the end of the file. No
    existing test changes. If the new block needs `LONG` or `tooltipOpen`, move them from the
    characterization describe to file level (a move, not a change to any test). Helpers used:
    `setUp`, `handle`, `clickHandle`, `drag`, `at`, `headerCell`, `bodyCell` and the host's
    `widths`/`widthsChange` from this file; `inResizeMode`, `pointer`, `settle`, `active` from
    `src/grid/testing/grid-dom.ts`.
    *   `'a double-click after a click then a drag does not fit'`: `clickHandle('Name')`,
        `drag('Name', at('Name', 14))`, dispatch `dblclick` on the handle, settle. Expect
        `widthsChange` called once and `widths()` equal to `{ name: 14 }`. This covers the case
        where only `lastPressDragged` is true; the existing test at line 483 covers the case
        where only `previousPressDragged` is.
    *   `'a click on the handle of a truncated header enters resize mode without opening the
        tooltip'`: set up a column whose header text is `LONG` in a 10 rem column, so the
        header is truncated. Focus a body cell first, so the click moves focus to the header.
        Spy on `HTMLElement.prototype.showPopover` (restored after the test), then
        `clickHandle(...)` on that column and settle. Expect focus on the header,
        `inResizeMode()` true and the spy never called. The final `tooltipOpen()` alone would
        not do: with the wrong order the tooltip opens and is hidden again at once.
*   **Mutation check (by hand, once, not committed)**: in today's `onHandleUp`, move
    `enterResizeMode(...)` after the two focus lines; test 2 must fail. Put the line back.
*   **Why**: these two behaviours depend on the order the split rewrites. They must pass on
    today's code before any move.

#### 2. `src/features/resizing/resize-widths.ts` (Create)

*   **Type / Scope**: TypeScript class, no Angular decorators, about 100 lines.
*   **Proposed Changes**:
    *   `export type AnnounceTiming` with its JsDoc (today's lines 22–26), moved.
    *   `export class ResizeWidths<T>`, constructor `(private readonly port: ResizingPort<T>)`.
    *   Public: `columnOf(columnId): WjGridResolvedColumn<T> | undefined` (new),
        `currentWidth`, `fitWidth` (was private), `widthAt` (with `columnOf`), `share`, `say`
        (was private). Bodies unchanged otherwise.
*   **Why**: one home for the width code both modes call, with no gesture state.

#### 3. `src/features/resizing/handle-drag.ts` (Create)

*   **Type / Scope**: TypeScript class, about 180 lines.
*   **Proposed Changes**:
    *   `export interface DragCallbacks` as in the Technical Plan.
    *   `export class HandleDrag<T>`, constructor `(port: ResizingPort<T>, widths:
        ResizeWidths<T>, callbacks: DragCallbacks)`.
    *   Private state: `readonly press = signal<Press | null>(null)`, `lastPressDragged`,
        `previousPressDragged` (both `false`), with today's JsDoc.
    *   Public: `isPressing()`, `isDragging()`, `columnId()`, `canFitOnDoubleClick()`,
        `accepts(event)` (`isPrimaryMousePress(event) && !this.isPressing()`), `start(event,
        columnId, original)` (today's capture, `press.set`, `listenToPointer`),
        `onKey(event): KeyOutcome` (today's press branch: prevent default, Escape runs
        `cancelPress`, returns `'stop'`), `end(how)` (today's press branch: `release()`; then
        `cancel` calls `callbacks.finish()`, or a dragged `commit` calls `callbacks.commit(
        columnId, original, widths.widthAt(columnId, lastX) ?? original)`).
    *   Private, bodies moved with these substitutions:
        *   `listenToPointer`; `onMove`, `onUp`, `onCancel` (today's `onHandleMove`,
            `onHandleUp`, `onHandleCancel`); `detach` (today's `detachPress`).
        *   `release()`: today's body (clear the press, then detach).
        *   `cancelPress(press)`: keeps its leading `release()` and its early return when the
            press never dragged; then announces `widthCancelled` through
            `columnModel.headerOf` and `widths.share`, then `callbacks.finish()`.
        *   `onUp`: detach first; after a drag, `press.set(null)`, then `callbacks.commit(
            columnId, original, widths.widthAt(columnId, event.clientX) ?? original)`; without
            a drag, `callbacks.clicked(columnId, original)`, then `press.set(null)`.
        *   `onCancel`: `release()`, then `callbacks.finish()` when the press dragged.
        *   `this.widthAt` becomes `widths.widthAt`; `this.pressed` becomes `this.press()`.
    *   Module function `isPrimaryMousePress`, moved.
*   **Why**: the whole pointer press in one file, with no key table, no mode and no import of
    the facade.

#### 4. `src/features/resizing/resize-mode.ts` (Create)

*   **Type / Scope**: TypeScript class, about 220 lines.
*   **Proposed Changes**:
    *   `export type ModeOutcome<T>` as in the Technical Plan.
    *   `export class ResizeMode<T>`, constructor `(port: ResizingPort<T>, widths:
        ResizeWidths<T>)`.
    *   Private state: `readonly mode = signal<{ readonly columnId: string; readonly original:
        number } | null>(null)`.
    *   Public:
        *   `isOn()`, `columnId()`, `originalFor(columnId): number | null`,
            `isFocusOutside(focused: Element | null): boolean`.
        *   `enter(column, width, timing): void`: today's `enterResizeMode` body.
        *   `onShortcut(event): KeyOutcome`: today's idle branch of `onKey`, with
            `activeHeader` and `widths.currentWidth`.
        *   `onKey(event): ModeOutcome<T>`: today's `onResizeKey` body. The stale check returns
            `{ kind: 'finish' }`; `step`/`limit` and `fit` call `applyStep`/`applyFit` and
            return `{ kind: 'none' }`; `reset` returns `{ kind: 'reset', column }`; `confirm`
            returns `this.confirm()`; `cancel` calls `cancel(column, original)`, which
            announces `widthCancelled`, and returns `{ kind: 'finish' }`.
        *   `confirm(): ModeOutcome<T>`: today's `confirmResize`; returns `commit` with the
            draft's width, `finish`, or `none`.
        *   `placeEdge(event): boolean`: today's `onPointerDownElsewhere` body between the guard
            and `confirmResize()`. The facade has already checked that the mode is on and the
            target is not a handle. The width is `widths.widthAt(columnId, event.clientX)`; the
            draft is set and `true` returned only when it is not null (the same `null` cases as
            the inline copy: column or header cell gone).
        *   `leave()`: `mode.set(null)`.
    *   Private, bodies moved: `activeHeader`, `applyStep`, `applyFit`, `cancel` (today's
        `cancelResize`, without its `finishResize()`), `revealEdge`. `this.share` and
        `this.fitWidth` become `widths.share` and `widths.fitWidth`.
    *   Module function `isResizeModeShortcut`, moved.
*   **Why**: the whole keyboard mode in one file, including the key that enters it, with no
    `Press`, pointer ids, frames or dragged flags.

#### 5. `src/features/resizing/column-resizing.ts` (Modify)

*   **Type / Scope**: TypeScript class, from 681 to about 230 lines.
*   **Proposed Changes**:
    *   Remove `ResizeGesture`, the `gesture` signal, the `pressed` and `resizeMode` getters,
        the two dragged flags, the orphaned JsDoc on line 21 (lines 22–25 move with
        `AnnounceTiming`), and every member moved above.
    *   Fields `private readonly widths: ResizeWidths<T>`, `mode: ResizeMode<T>`, `drag:
        HandleDrag<T>`, assigned in the constructor after `super()`: `widths` first, then
        `mode`, then `drag` with `{ commit: (columnId, original, width) => this.commit(columnId,
        original, width), finish: () => this.finishResize(), clicked: (columnId, original) =>
        this.handOverToMode(columnId, original) }`. Then, when `isDevMode()`, an `effect` on
        `port.injector` that calls `console.warn('wj-grid: a resize press and resize mode are
        on at once')` when `drag.isPressing() && mode.isOn()`. The constructor signature
        `(port: ResizingPort<T>)` stays, so `wj-grid.ts` is untouched.
    *   GestureOwner members as in the Technical Plan table: `isActive`, `columnId`, `onKey`,
        `end`, `onPointerDownElsewhere`, `onHostResize`, `onFocusLeft`, `suppressesTooltip`
        (unchanged).
    *   Template entries: `onHandlePointerDown` (`drag.accepts`, `widths.columnOf`,
        `settleBeforePress`, then `drag.start(event, columnId, widths.currentWidth(column))`),
        `onHandleDblClick`.
    *   Public commands, signatures unchanged: `enterResizeMode` (`mode.enter`),
        `confirmResize` (runs the outcome of `mode.confirm()`), `fitColumn`, `resetWidth`,
        `resetAllWidths`, `finishResize` (as in the Technical Plan). `fitColumn` uses
        `widths.fitWidth`, `widths.share` and `widths.say`.
    *   Menu members unchanged except `runMenuItem` uses `widths.columnOf` and
        `widths.currentWidth`.
    *   Private: `commit` (today's body), `handOverToMode`, `settleBeforePress`, and
        `runModeOutcome(outcome)`: `none` does nothing, `finish` calls `finishResize()`,
        `commit` calls `commit(...)`, `reset` calls `resetWidth(column)`.
    *   Members dropped from the class (no outside caller, checked by grep over `src/`):
        `release`, `widthAt`, `share`, `currentWidth`, `onResizeKey`, `cancelResize`. `commit`
        becomes private.
*   **Why**: the facade keeps the grid's contract and holds only the hand-offs, the write and
    the finish.

#### 6. `src/features/resizing/press.ts` (Modify, comment only)

*   **Proposed Changes**: line 4, "never leaves `ColumnResizing`" becomes "never leaves
    `HandleDrag`".
*   **Why**: the press now lives in `HandleDrag`.

#### 7. `src/features/resizing/README.md` (Modify)

*   **Proposed Changes**:
    *   Overview: one paragraph per class (`ColumnResizing`, `HandleDrag`, `ResizeMode`,
        `ResizeWidths`), and why resizing registers one owner where reordering registers two
        (its modes hand off).
    *   Interface (line 23): replace "`pressed` and `resizeMode`" with "`isActive` and
        `columnId`, derived from the two parts"; keep the command list.
    *   Line 39: `commit` stays (now private to the facade).
    *   Lines 49–50: "`onResizeKey` is a `switch`…" becomes "`ResizeMode.onKey` is a `switch`
        over the key table's effect, one named step per row (`applyStep`, `applyFit`, `cancel`),
        returning a `ModeOutcome` the facade runs (reset, confirm, finish)".
    *   Invariants: add the four from the Technical Plan, and that the parts never import the
        facade or each other (enforced by lint).
    *   Verification: add the two new tests by name.
*   **Why**: the folder README is the map a reader opens first, and it names members that move.

#### 8. `src/README.md` (Modify, doc only)

*   **Proposed Changes**:
    *   Line 14 area (the layer rules): add one sentence on the resizing import override.
    *   Lines 85–87: list `HandleDrag`, `ResizeMode` and `ResizeWidths` under `ColumnResizing`.
    *   Line 166 (state ownership): resize press is owned by `HandleDrag`, resize mode by
        `ResizeMode`, both behind `ColumnResizing`.
    *   Line 293: the resize press row names `HandleDrag`.
    *   Line 295: `ColumnResizing.resizeMode` becomes `ResizeMode.isOn()`; `onResizeKey`
        becomes `ResizeMode.onKey`.
    *   Line 300: the Ctrl/Cmd+Enter row names `ResizeMode`.
    *   Line 313: `ColumnResizing.commit` stays correct (private now); no change unless the
        sentence calls it public.
*   **Why**: these lines name members or places that change.

#### 9. `etc/wj-grid.api.md` (Unchanged, checked)

*   **Proposed Changes**: none. After the build, run `npm run api:grid` and confirm `git diff
    --exit-code etc/wj-grid.api.md`. The extractor can reorder the members of a union type
    without any real change (it happened in #443, the previous PR). Such a diff is harmless only
    if every changed line is a reordered union member; revert it with `git checkout`. Any other
    diff is a real API change and stops the PR.

#### 10. `eslint.config.js` (Modify, commit 2)

*   **Proposed Changes**: after the `features/**` layer block, add one block per part, built by
    a small helper in the same file, so the imports in the Technical Plan are checked. ESLint
    flat config replaces a rule's options in a later block instead of merging them, so each
    block repeats `PACKAGE_ALIAS` and the feature-layer pattern (lift that pattern into a
    `FEATURE_LAYER` constant shared with the existing block) and adds forbidden `paths`:
    *   `handle-drag.ts`: `./column-resizing`, `./resize-mode`.
    *   `resize-mode.ts`: `./column-resizing`, `./handle-drag`, `./press`.
    *   `resize-widths.ts`: `./column-resizing`, `./handle-drag`, `./resize-mode`, `./press`.
    Each with a message such as "A resizing part may not import the facade or another part."
*   **Why**: the one-way imports are the point of the split; a rule keeps them, where a grep in
    the PR checks them once.

### Verification Plan

From `client/`, after each commit:

*   **Compilation/Build**: `npx ng build wj-grid`; from `projects/wj-grid`, `npx tsc -p
    tsconfig.spec.json --noEmit`.
*   **Unit Tests**: `npx ng test wj-grid --watch=false`. On 2026-11-29 (commit 7dc1160) this is
    51 files and 821 tests; expect 823. Commit 1 must be green on today's code.
*   **Static Analysis & Linting**: `npx ng lint wj-grid` (includes the new import rule);
    `npx prettier --check projects/wj-grid/src`.
*   **Import rule check (once, by hand)**: add `import './column-resizing';` to
    `resize-mode.ts`, run `npx ng lint wj-grid`, expect an error, remove the line.
*   **API report**: `npm run api:grid`, then no diff on `etc/wj-grid.api.md` (item 9).
*   **Size**: `wc -l projects/wj-grid/src/features/resizing/*.ts`, recorded in the PR.
*   **E2E/Integration**: none beyond the DOM specs; CI and the Sonar quality gate on the PR.

--------------------------------------------------------------------------------

*Drafted with EGM*
