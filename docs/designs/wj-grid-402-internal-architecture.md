# wj-grid internal architecture: layers, ports and one owner per state

*   **Author:** Wojciech Jablonski
*   **Status:** Accepted
*   **Date:** 2026-11-24
*   **Issue:** [#402](https://github.com/wojciechjablonski96/rota/issues/402); stages 0–10 are
    #403–#413, in order.
*   **Review:** decisions D-1…D-13 of the review of 2026-11-24 are applied, and the
    implementation-readiness findings were resolved on 2026-11-25 (the
    [consolidated review report](https://github.com/wojciechjablonski96/rota/issues/402#issuecomment-7156771905)
    is attached to the issue).
*   **Later changes:** [design 430](./wj-grid-430-readable-code.md) renamed several helpers;
    [design 445](./wj-grid-445-split-column-resizing.md) split `ColumnResizing` into a facade over `HandleDrag`, `ResizeMode` and
    `ResizeWidths`.

--------------------------------------------------------------------------------

## Overview

`@wojciechjablonski/grid` (`client/projects/wj-grid`) is the Angular data grid developed inside
the Rota monorepo. It is planned as a public MIT package
([ADR-0007](../analysis/adr/0007-wj-ui-library.md), roadmap in
[`docs/analysis/10-wj-grid.md`](../analysis/10-wj-grid.md)). It is at version 0.0.1 and has
not been published.

This design reorganises its internals without changing what consumers see:

*   `src/` is split into three layers, `core/`, `features/` and `grid/`. An ESLint rule checks
    that imports only go in the allowed direction.
*   `src/grid/wj-grid.ts`, the root component, keeps inputs, the template, DOM events and the
    wiring. Keyboard routing, focus management, the column, row and sort model and the
    view-only derivations move to their own files.
*   `GridContext` is deleted. Each feature class receives in its constructor a narrow port that
    lists exactly what it reads and which commands it may call.
*   Every piece of shared writable state (signals and models) gets exactly one owner. The other
    classes read it and change it only through that owner's commands.

The public API (`src/public-api.ts`) and the grid's behaviour do not change. The evidence is
automated (the 11 DOM component specs, unchanged in logic, and an API Extractor report) and
manual (keyboard and screen-reader passes, see the Verification Plan).

## Problem Statement

The grid gained its features one at a time (sorting, resizing, keyboard move mode, mouse drag,
header menu, column chooser, pinning, tooltip), and each one was attached to the same component
and the same shared context. It works and has wide DOM spec coverage, but its structure is hard
for a reader who did not write it, and the roadmap adds to the same places:

*   **One component does most of the work.** `wj-grid.ts` has 1546 lines: about 450 of
    keyboard, pointer, click and focus handling, about 330 of column, sort and layout
    derivations, about 80 of context wiring and about 80 of dev-mode warnings, on top of its
    inputs and template logic.
*   **`GridContext` is a shared bag.** It has 45 members, including the 6 feature classes, the announcer and 3
    plain mutable fields (`hasFocus`, `placeClick`, `revealPending`). Features reach each other
    through it, which forms four cycles (tooltip ↔ menu, resizing ↔ tooltip, resizing ↔ menu,
    menu ↔ chooser). The lazy getters in `contextOf` let the features be built in any order
    despite those cycles.
*   **State has many writers.** `gesture` and `active` are written by four features each; the
    `order`, `widths`, `visibility` and `pinning` models by two or three; resizing writes the
    header menu's `menuColumn` signal directly; the component writes the tooltip's public fields
    on scroll. Nothing in the code says who may change what.
*   **Coordination is written by hand in several places.** "End whatever gesture is running"
    exists in four copies (opening the chooser, the destroy hook, the column-removed effect,
    resizing confirming a move), and opening the chooser reads other features' internal press
    records.
*   **`src/` is flat.** 24 non-spec files and 23 specs sit at one level, ordered by name rather
    than by role. Only `header-menu/` and `column-chooser/` have folders. Nothing says which
    files are pure logic, which hold state, and which may depend on which.
*   **The roadmap adds to the same places.** Filtering, grouping, editing, column
    virtualisation and a serialisable `WjGridState` all need keyboard, focus and column-model
    changes. With the current structure each one would grow the component and the context.

Today no feature file imports another feature file directly: every cross-feature reference goes
through `grid-context.ts`. The code follows the client conventions (one class per file; pure
helper modules with several exports are allowed). The problem is that the boundaries between
parts are not written down or checked anywhere.

## Goals

1.  **Layers with a checked direction.** `src/` contains `core/` (types, pure logic, leaf
    services, contracts), `features/` (one folder per stateful feature) and `grid/` (the
    component, its coordination and its DOM specs), plus `public-api.ts` at the root. Files in
    `core/` may not import from `features/` or `grid/`. Files in a feature folder may not import
    from another feature folder or from `grid/`. ESLint `no-restricted-imports` in
    `client/projects/wj-grid/eslint.config.js` checks both rules; at the end it runs at `error`
    with zero violations.
2.  **A smaller component.** `grid/wj-grid.ts` has at most 800 lines (`wc -l`). Keyboard
    routing, focus management, the column/row/sort model, the view derivations and the
    dev-mode warnings live in their own files.
3.  **No `GridContext`.** `grid-context.ts` is deleted. Each feature's constructor takes its own
    port type, so every dependency is visible in the constructor signature. No port has a
    `WritableSignal` or `ModelSignal` member.
4.  **One owner per state.** `active`, `order`, `widths`, `visibility`, `pinning`, `sort`, each
    gesture's mode and every feature's internal state have exactly one class that writes them.
    The fields `hasFocus`, `placeClick` and `revealPending` are replaced by commands on their
    owner. The shared `gesture` signal is deleted.
5.  **One coordination point for gestures.** One `endGesture(how)` replaces the four
    hand-written copies; no feature reads another feature's internal records.
6.  **No feature cycles.** The construction order is one block in `wj-grid.ts`, read top to
    bottom. Every dependency points to something built earlier, except three late-bound points,
    each named in the block and each throwing in dev mode when read before it is bound.
7.  **Same behaviour, same API.** The 11 DOM component specs pass with only their import paths
    changed (and, in stage 10, their test titles). The API Extractor report of the package is
    unchanged. Key handling order, `preventDefault` decisions, focus timing, announcement order
    and the custom signal `equal` functions are preserved.
8.  **Readable by a stranger.** `src/README.md` and each layer's and feature's README explain
    the layers, who owns which state, the keyboard order per mode, and how to add a key, a
    gesture or a menu item. Comments and test titles that point to Rota design notes (`§ 4.1`,
    `D15`, `#261`) state the reasoning instead, so they still make sense outside the monorepo.
9.  **Delivered in small steps.** Each stage is its own issue and PR off `develop`, leaves
    `ng test wj-grid`, `ng lint wj-grid` and `npm run build:grid` green, and can be reverted on
    its own.

## Non-Goals

*   Any change to the public API, the package name, the selectors, or user-visible behaviour,
    performance or accessibility.
*   A plugin system or registration API for keys or features, numeric priorities, or an event
    bus between features.
*   Removing every call between features. The header menu calling the commands of sorting,
    resizing, move mode, pinning and the chooser stays, through the contributor contract. The
    announcer and the tooltip stay services any feature may call.
*   Converting synchronous decisions into effects, or plain fields that must stay untracked
    (such as `moved`, read inside the `active` linked signal) into signals.
*   Abstractions for roadmap features (filtering, grouping, editing, column virtualisation,
    `WjGridState`) beyond leaving room for them in the new structure.
*   Merging the overlapping state fields (`menuColumn`, `chooserOpen`, `openCell`,
    `active.mode`, the gesture modes) into a single mode union. That is a separate decision
    after this refactor.
*   Angular dependency injection for feature classes.
*   Changes to Rota's own app code. The app imports only the package alias, so no app file
    changes.

## Open Questions

*   **Naming of stateful classes**: confirmed by the author with stage 0 (#403); the rule in
    Detailed Implementation ("Naming rules applied in this plan") holds for stages 1–9.

The manual checks each stage requires are listed in the Verification Plan.

## Critical User Journeys (CUJs)

### CUJ 1: A consumer upgrades to the refactored grid

*   **Given**: an app (Rota) that uses `<wj-grid>` with sorting, resizing, reordering, pinning,
    the header menu and the column chooser, and binds the `sort`, `widths`, `order`,
    `visibility` and `pinning` models.
*   **When**: it updates to the version built after the refactor.
*   **Then**: it compiles without changes, and the keyboard, pointer, focus and screen-reader
    behaviour is the same. The DOM component specs pass with unchanged assertions, and the API
    Extractor report is unchanged.

### CUJ 2: A new contributor finds where a behaviour lives

*   **Given**: someone who has never seen the code wants to know why Escape during a column drag
    cancels it.
*   **When**: they open `src/README.md` and follow it.
*   **Then**: the README's keyboard section points to `grid/key-router.ts`. There they see that
    the key goes first to the current gesture owner. They follow `ColumnDrag.onKey` in
    `features/reordering/column-drag.ts`, which cancels the drag on Escape. They do not need to
    read `wj-grid.ts`.

### CUJ 3: The maintainer adds a roadmap feature

*   **Given**: the refactor is complete and the maintainer starts column filtering.
*   **When**: they add a filter feature with its own state, a header menu item and a key.
*   **Then**: the new code goes into `features/filtering/`, and its port type into
    `core/contracts/filtering-port.ts`. In `grid/` it takes three one-line edits: building the
    class in the construction block of `wj-grid.ts`, one entry in the contributor list (same
    file) and one entry in the handler list of `key-router.ts`. No other feature class changes,
    and the import rule passes.

### CUJ 4: A step introduces a forbidden dependency

*   **Given**: the import rule is at `error`.
*   **When**: a change makes `features/resizing/` import from `features/header-menu/` or from
    `grid/`.
*   **Then**: `ng lint wj-grid` fails and names the import, before review.

## Proposed Architecture

### Key decisions

*   **Keyboard routing:** each key handler returns `'pass' | 'stop'` and calls
    `preventDefault()` itself when it needs to. A router in `grid/` calls the handlers in one
    fixed list. The current gesture and interaction mode are exclusive levels before that list.
*   **Gestures:** no shared `gesture` signal. Each feature with a gesture owns its mode and
    implements `GestureOwner`. A reactive `GestureList` in `grid/` knows which owner is current
    and offers `endGesture(how)`.
*   **Header menu items:** each feature supplies its own menu items through `MenuContributor`.
    The header menu shows them without knowing who supplied them.
*   **Ports:** every port type lives in `core/contracts/`, and every type a port names lives in
    `core/`.
*   **View derivations:** what only the template needs (`rendered`, `headers`, `anyMenu`,
    `headerHeight`) moves to `grid/grid-view.ts`, built last.
*   **Late binding:** three points, and only three: the gesture owner list, the menu status and
    the view metrics. Each throws in dev mode when read before it is bound.

### Layers

```text
src/
├── public-api.ts            the only barrel; re-exports public types from core/ and WjGrid from grid/
├── README.md                architecture, ownership, keyboard map, glossary
├── core/                    imports nothing from features/ or grid/
│   ├── README.md
│   ├── model/               public types: column, options, api, sort keys
│   ├── i18n/                WjGridIntl, texts
│   ├── logic/               pure functions: order, pinning layout, resize maths, navigation,
│   │                        sorting, visible range, dates, placement, clamp, canHide, widget
│   │                        parking (DOM helpers without state)
│   ├── services/            leaf classes any feature may hold: GridAnnouncer
│   ├── styles/              _menu-tokens.scss
│   └── contracts/           interface types: GestureOwner, KeyHandler, MenuContributor,
│                            MenuStatus, ViewMetrics, and one port type per feature
├── features/                a feature imports only from core/ and from its own folder
│   ├── README.md
│   ├── focus/               GridFocus
│   ├── tooltip/             CellTooltip
│   ├── sorting/             GridSorting
│   ├── resizing/            ColumnResizing, its press record
│   ├── reordering/          MoveMode, ColumnDrag, the column press record
│   ├── pinning/             ColumnPinning
│   ├── column-chooser/      ColumnChooserState, WjGridColumnChooser
│   └── header-menu/         HeaderMenuState, WjGridHeaderMenu
└── grid/                    may import from core/ and features/
    ├── README.md
    ├── wj-grid.ts/.html/.scss   the root component: inputs, models, template, DOM events, wiring
    ├── column-model.ts      ColumnModel: columns, order, visibility, pinning, widths, layout
    ├── row-model.ts         RowModel: rows, sort order of rows, keys, visible range
    ├── grid-view.ts         GridView: rendered rows and headers, anyMenu, headerHeight, pageRows
    ├── gestures.ts          GestureList: owners, current, busy, endGesture
    ├── late-bound.ts        LateBound<T>: the holder of a late-bound interface
    ├── key-router.ts        KeyRouter: guards, exclusive levels, the handler list
    ├── click-gate.ts        ClickGate: "this press's click does not sort"
    ├── dev-warnings.ts      the dev-mode checks now in warnInDevMode
    ├── ports.spec.ts        compile-time check of the port types
    └── wj-grid*.spec.ts     the 11 DOM component specs (listed in the file map)
```

`core/` is the bottom layer. It holds pure code, and also `WjGridIntl` and `GridAnnouncer`,
which are leaf classes with state that depend on nothing above them. Feature classes see each
other only through interface types in `core/contracts/`. The classes that implement those
interfaces live in `grid/` or in the owning feature.

The import rule (exact patterns in stage 1):

*   files in `core/` may not import from `features/` or `grid/`;
*   files in a feature folder may not import from another feature folder or from `grid/`;
    inside its own folder a feature imports with `./`;
*   files in `core/` and `features/` may not import the package alias
    `@wojciechjablonski/grid`;
*   files in `grid/` have no restriction.

### Ownership

Each row has exactly one writer. Everything else reads, through a read-only `Signal` in its
port, or calls one of the owner's commands.

| State | Owner | Others change it through |
| :--- | :--- | :--- |
| `sort` model | `GridSorting` | `sortFromHeader`, the sort menu items |
| `order`, `visibility`, `pinning`, `widths` models | `ColumnModel` | the commands in "Column model commands" |
| Width draft during a resize | `ColumnModel` | `setDraft`, `clearDraft` (called by `ColumnResizing` and by the component) |
| Move preview during move mode | `ColumnModel` | `previewMove`, `clearPreview` (called by `MoveMode`) |
| Resize press and resize mode | `ColumnResizing` | its own commands; `end(how)` |
| Move mode | `MoveMode` | its own commands; `end(how)` |
| Column press and column drag | `ColumnDrag` | its own commands; `end(how)` |
| Menu open column | `HeaderMenuState` | `openMenu`, `closeMenu`; others through `MenuStatus.close()` |
| Chooser open | `ColumnChooserState` | `openChooser`, `closeChooser` |
| `active` cell, `moved`, focus held, open cell, last focused, pending reveal | `GridFocus` | the commands in "Focus commands" |
| Tooltip target and timers | `CellTooltip` | `showTooltip`, `hideTooltip`, `hideIfOpen`, `onScroll` |
| Swallow-next-click flag, pressed cell | `ClickGate` | `press`, `swallowNext`, `clear`, `consume` |
| Pending announcements | `GridAnnouncer` | `announce`, `announceLater`, `cancel` |

The owner of a model receives the writable signal as a separate constructor argument, never in
a port. `GridSorting` gets the `sort` model; `ColumnModel` gets `order`, `visibility`,
`pinning` and `widths`.

The three fields of today's context disappear:

*   `hasFocus` ("the grid holds DOM focus") becomes private to `GridFocus`. The header menu and
    the chooser, which today set it to `true` before returning focus, pass
    `claimFocus: true` to `activate` or call `reclaim()`. Resizing, which reads it, calls
    `holds()`.
*   `revealPending` becomes an argument: `activate(position, { reveal: 'nearest' })`. Every
    place that writes it today calls `active.set(...)` right after, so the two writes become one
    call.
*   `placeClick` becomes `ClickGate`. Its six write and read sites are mapped in "Click gate".

The width draft and the move preview move into `ColumnModel` so the model never reads a
feature: today `layout` and `pinnedWidth` read `resizing.resizedWidth`, and `displayOrder` reads
the move target from `gesture`. Features write these two values through commands; the model
only stores them. They are the only state in `ColumnModel` that is not the consumer's data, and
its README says so.

#### Focus commands

```ts
interface FocusCommands {
  readonly active: Signal<ActiveCell | null>;
  activate(
    position: GridPosition,
    options?: { reveal?: 'top' | 'nearest' | null; claimFocus?: boolean; moved?: boolean },
  ): void;
  reclaim(): void;                          // hasFocus = true, nothing else
  holds(): boolean;                         // reads hasFocus
  openCellAt(cell: HTMLElement): void;      // enters interaction mode
  closeCell(): void;                        // leaves interaction mode
}
```

Defaults: `claimFocus: false`, `moved: false`; `reveal` left out keeps any pending reveal.
`activate` writes, in this order, `hasFocus` (when `claimFocus`), `moved` (when `moved`), the
pending reveal (when `reveal` is given), then
`active.set(activeAt(position))`, so `syncFocus` sees all three when the linked signal changes.
Today's writes map as follows:

| Today | Becomes |
| :--- | :--- |
| `wj-grid.ts:1044–1048` (`nextCell` result) | `activate(result, { reveal: ctrlHome ? 'top' : 'nearest', moved: true })` |
| `wj-grid.ts:1241–1242, 1257` (`onFocusIn`) | inside `GridFocus.onFocusIn`, unchanged |
| `wj-grid.ts:1214, 1225` (open and close the cell) | `openCellAt`, `closeCell` |
| `column-resizing.ts:141` | `activate({ row: 0, col: index })` |
| `column-resizing.ts:378` (reads `hasFocus`) | `holds()` |
| `move-mode.ts:77–78` | `activate({ row: 0, col }, { reveal: 'nearest' })` |
| `header-menu-state.ts:109–110` (pin) | `activate({ row: 0, col }, { reveal: 'nearest' })`, called by `ColumnPinning` |
| `header-menu-state.ts:144` | `activate({ row: 0, col: index })` |
| `header-menu-state.ts:166` | `reclaim()` |
| `column-chooser-state.ts:139–140` | `activate({ row: 0, col: Math.min(index, shown - 1) }, { claimFocus: true })` |
| `column-chooser-state.ts:215` | `activate({ row: 0, col: index })` |

#### Column model commands

```ts
interface ColumnCommands<T> {
  move(order: readonly string[]): void;
  setVisible(columnId: string, visible: boolean): void;
  pin(columnId: string, pin: WjGridPin): void;
  resize(columnId: string, width: number): void;
  resetWidth(columnId: string): void;
  resetAllWidths(): void;
  resetColumns(): void;                     // order [], visibility {}, pinning {}
  setDraft(draft: WidthDraft): void;        // WidthDraft = { columnId, width, inMode }
  clearDraft(): void;
  previewMove(preview: MovePreview): void;  // MovePreview = { columnId, target: MoveTarget | null }
  clearPreview(): void;
}
```

The check "may this column be hidden, and does the value change" stays in
`ColumnChooserState.setVisible`, which keeps returning `boolean` and calls the command only on
a change. Today's writes map as follows:

| Today | Becomes |
| :--- | :--- |
| `move-mode.ts:152`, `column-drag.ts:220`, `column-chooser-state.ts:175` | `move(order)` |
| `column-chooser-state.ts:127` | `setVisible(columnId, visible)` |
| `header-menu-state.ts:106` | `pin(columnId, pin)`, called by `ColumnPinning` |
| `column-resizing.ts:171, 325` | `resize(columnId, width)` |
| `column-resizing.ts:339` | `resetWidth(columnId)` |
| `column-resizing.ts:360` | `resetAllWidths()` |
| `column-chooser-state.ts:191, 194, 197` | `resetColumns()` |
| `column-resizing.ts:111, 118, 239, 273, 288`; `wj-grid.ts:1071` | `setDraft(...)`; the `wj-grid.ts` write moves into `ColumnResizing.onPointerDownElsewhere` |
| `column-resizing.ts:373` | `clearDraft()` |
| the `target` field of the `move-mode` gesture | `previewMove`, `clearPreview` |

#### Click gate

```ts
class ClickGate {
  press(cell: HTMLElement | null): void;   // the cell the pointer went down on
  swallowNext(): void;                      // the click after this press does not sort
  clear(): void;                            // the click after this press may sort
  consume(): { swallowed: boolean; pressed: HTMLElement | null };  // read and reset both
}
```

| Today | Becomes |
| :--- | :--- |
| `wj-grid.ts:1053–1055` (pointer down) | `gate.clear(); gate.press(cell)` |
| `wj-grid.ts:957` (Escape on a column press) | `gate.swallowNext()`, in place from stage 4, inside `ColumnDrag.onKey` from stage 5 |
| `wj-grid.ts:1087` (after the resize-mode confirm) | `placed ? gate.swallowNext() : gate.clear()` |
| `wj-grid.ts:1097–1101` (`onClick`) | `const { swallowed, pressed } = gate.consume()` |
| `column-drag.ts:213` | `gate.swallowNext()` |
| `column-resizing.ts:372` (`finishResize`) | `gate.clear()` |

The calls happen in the same order as today's writes within one pointer sequence.

### Gestures

Today one `Gesture` union (`idle | resize-press | resize-mode | move-press | move-mode`) in one
signal guarantees that only one gesture runs at a time. After the refactor, each feature with a
gesture keeps its own mode in a private signal and implements `GestureOwner`:

```ts
// core/contracts/gesture-owner.ts
interface GestureOwner extends KeyHandler {
  isActive(): boolean;                          // reads the owner's signal
  end(how: 'commit' | 'cancel'): void;          // 'cancel' never announces; 'commit' announces as today's commit path
  onPointerDownElsewhere(event: PointerEvent): boolean;  // true: the press placed something
  onHostResize(): boolean;                      // false: do not measure the host now
  onFocusLeft(focused: Element | null, targetConnected: boolean): void;
  suppressesTooltip(): boolean;
  columnId(): string | null;                    // the column of the running gesture, read by the column-removed effect
}
```

`core/contracts/gesture-owner.ts` also exports `GestureOwnerBase`, an abstract class whose hooks
do nothing (`onPointerDownElsewhere` returns `false`, `onHostResize` returns `true`,
`suppressesTooltip` returns `false`), and `DRAG_THRESHOLD`. Each owner extends the base and
overrides what it uses:

| Owner | `isActive()` | Overrides |
| :--- | :--- | :--- |
| `ColumnResizing` | a resize press (dragged or undragged) or resize mode | `onKey`, `end`, `columnId`, `onPointerDownElsewhere` (resize mode), `onHostResize` (`false` while a press is dragged), `onFocusLeft` (resize mode confirms), `suppressesTooltip` (a width draft exists) |
| `MoveMode` | move mode | `onKey`, `end`, `columnId`, `onFocusLeft` (confirms when `targetConnected` and focus left the header row), `suppressesTooltip` (move mode) |
| `ColumnDrag` | a column press (dragged or undragged) | `onKey`, `end`, `columnId`, `onHostResize` (cancels a dragged press, returns `true`), `suppressesTooltip` (a column drag is shown) |

`suppressesTooltip` is read on every owner, active or not, because today's predicate
`resizing.draft() || moving.moveMode || drag.columnDrag()` (cell-tooltip.ts:44,
wj-grid.ts:1259) is true for a width draft even when no gesture is running. It is not `busy()`:
an undragged press does not suppress the tooltip today, and still does not.

`Press` and `ColumnPress` move out of `core/` into their feature folders. They stay mutable in
place on every pointer move, as today, because they never leave the feature.

#### GestureList

`grid/gestures.ts`:

```ts
class GestureList {
  register(owners: readonly GestureOwner[]): void;  // once; a second call throws in dev mode
  readonly current: Signal<GestureOwner | null>;    // the first owner whose isActive() is true
  readonly busy: Signal<boolean>;                   // current() !== null
  readonly tooltipSuppressed: Signal<boolean>;      // owners().some(o => o.suppressesTooltip())
  endGesture(how: 'commit' | 'cancel'): void;       // current()?.end(how)
}
```

*   The owners are held in a `signal<readonly GestureOwner[]>`, empty until `register`.
    `current`, `busy` and `tooltipSuppressed` are `computed`s over it.
*   In dev mode, reading `current`, `busy` or `tooltipSuppressed` before `register` throws, and
    an `effect` warns when two owners report active at once.
*   A feature that starts a gesture checks `busy()` from its port first. This replaces
    `gesture().kind !== 'idle'` in `column-drag.ts:60` and `header-menu-state.ts:133`.
*   The single exit of a gesture is the owner's own finish path (`finishResize` with `release`,
    `endColumnPress`, leaving move mode). Today `onHandleUp` releases the press (setting `IDLE`)
    and then enters resize mode in the same synchronous call (column-resizing.ts:128–140), so no
    reader sees the idle state. After the refactor the owner stays active across that step,
    which is a new requirement of `GestureOwner`, not today's behaviour.

#### What `end(how)` does

`end('cancel')` never announces; `end('commit')` announces exactly as today's commit path
(`widthSet`, `columnMoved`). Escape's `widthCancelled` comes from the key path (`onKey`), not from
`end`.

| Gesture kind and phase | `end('commit')` | `end('cancel')` |
| :--- | :--- | :--- |
| Resize press, undragged | `release()` | `release()`; `finishResize()` |
| Resize press, dragged | `release()`; `commit(columnId, original, widthAt(lastX) ?? original)` | `release()`; `finishResize()` |
| Resize mode | `confirmResize()` | `release()`; `finishResize()` |
| Column press, undragged | `endColumnPress()` | `endColumnPress()` |
| Column press, dragged | `dropAt(press, lastX)`; `endColumnPress()`; `dropColumn(...)` when a target exists | `endColumnPress()` |
| Move mode | `confirmMove()` | `announcer.cancel()`; leave move mode; `clearPreview()` |

`end('cancel')` on any resize phase runs `finishResize()`, as the column-removed effect does today
(wj-grid.ts:839–842).

On an undragged press, neither value enters resize mode (that happens only in the pointer-up
handler, column-resizing.ts:140) or sorts.

The four callers and the values they pass:

| Caller | Today | Passes |
| :--- | :--- | :--- |
| Opening the chooser | column-chooser-state.ts:91–111 | `'commit'` (a drag drops or commits where it is, as a release would) |
| A press on a resize handle during move mode: today it confirms move mode and returns | column-resizing.ts:58–62 | `'commit'` (`confirmMove`) |
| Column removed or hidden | wj-grid.ts:825–844 | `'cancel'` |
| Destroy | wj-grid.ts:815–821 | `'cancel'` |

After stage 5 the resize-handle check is: if `busy()` and this owner is not active,
`endGesture('commit')` and return. It differs from today only when a column press on another
pointer is active, which today would let a second gesture start.

The destroy hook today calls only `release()` and `endColumnPress()`. With `'cancel'`, every
resize phase also runs `finishResize()`. A stage-0 spec checks that destroying the grid with an
undragged resize press, a dragged resize press and in resize mode moves no DOM focus and throws
nothing (see Risks).

#### Late binding

Features need `busy` and `endGesture` in their ports, and the owner list holds features. The
component builds `GestureList` empty, gives its members to the features as they are built, and
calls `register` once the three owners exist. Two more points are late-bound for the same reason
(see "Ports and construction order"): `MenuStatus` and `ViewMetrics`. They use
`grid/late-bound.ts`:

```ts
class LateBound<T extends object> {
  bind(target: T): void;   // once; a second call throws in dev mode
  get(): T;                // throws in dev mode before bind
}
```

A port receives a small adapter object (for example `{ isOpen: () => menuStatus.get().isOpen() }`)
built from the holder, so the feature does not know the value is late-bound.

### Keyboard

`grid/key-router.ts` (`KeyRouter`) replaces the body of `onKeydown`. The component's host
listener calls `router.route(event)`.

```text
keydown on the grid host
  │
  ├─ (before, out of band: CellTooltip's capture listener on document takes Escape;
  │   WjGridHeaderMenu and WjGridColumnChooser handle keys inside their own popovers)
  │
  ├─ guards: no active cell · target not one of this grid's cells · defaultPrevented · isComposing
  │          → return, nothing taken
  │
  ├─ exclusive level 1: gestures.current() is set
  │     → current.onKey(event, cell); routing ends, whatever it returns
  │
  ├─ exclusive level 2: the active cell is in interaction mode
  │     → focus.onInteractionKey(event, cell); routing ends, whatever it returns
  │
  ├─ guard: target is a widget inside the cell, not the cell → return (key stays with the widget)
  │
  └─ navigation handlers, in this order; the first that returns 'stop' ends routing:
        headerMenu.onKey    Alt+ArrowDown, Shift+F10, ContextMenu on a header with a menu
        resizing.onKey      Ctrl/Cmd+Enter on a resizable header
        sorting.onKey       Enter on a sortable header (Shift adds a key)
        focus.onKey         Enter/F2 into the cell's widgets, then nextCell navigation
```

`core/contracts/key-handler.ts` defines:

```ts
type KeyOutcome = 'pass' | 'stop';
interface KeyHandler {
  onKey(event: KeyboardEvent, cell: HTMLElement): KeyOutcome;
}
```

*   `'stop'` ends routing; `'pass'` hands the key to the next handler.
*   The router never calls `preventDefault()`. Each handler calls it itself, exactly where
    today's branch does.
*   An exclusive level ends routing whatever its handler returns. This is where today's rule "an
    active mode takes every key, including keys it ignores" lives, written once, in the router.

`GridFocus` has two entry points because it appears at two levels. `onInteractionKey` is called
at exclusive level 2 (Tab cycles the cell's widgets, Escape and F2 close the cell).
`onKey` is its `KeyHandler` entry in the navigation list.

Today's branches of `onKeydown` and their outcomes (the keyboard contract table):

| Branch today (wj-grid.ts) | Handler | `preventDefault()` | Outcome |
| :--- | :--- | :--- | :--- |
| guards (:922–925) | router | no | return, no handler |
| resize press (:928–944) | `ColumnResizing.onKey` | every key | exclusive |
| column press (:945–960) | `ColumnDrag.onKey` (Escape also calls `gate.swallowNext()`) | every key | exclusive |
| resize mode (:961–964) | `ColumnResizing.onKey` (today `onResizeKey`) | only when `applyResizeKey` says so | exclusive |
| move mode (:965–968) | `MoveMode.onKey` (today `onMoveKey`) | as `onMoveKey` does | exclusive |
| interaction mode (:969–972) | `GridFocus.onInteractionKey` | as `onInteractionKey` does (Tab and Shift+Tab when the cell has widgets, Escape, F2) | exclusive |
| widget target (:973–975) | router | no | return |
| menu key (:979–986) | `HeaderMenuState.onKey` | yes | `'stop'` |
| Ctrl/Cmd+Enter (:987–999) | `ColumnResizing.onKey` | yes | `'stop'` |
| Enter on a sortable header (:1000–1008) | `GridSorting.onKey` | yes | `'stop'` |
| Enter/F2, cell with widgets (:1010–1018) | `GridFocus.onKey` | yes | `'stop'` |
| Enter/F2, cell without widgets (:1010–1020) | `GridFocus.onKey` | no | `'stop'` |
| `nextCell` returns `null` (:1037–1039) | `GridFocus.onKey` | no | `'pass'` |
| `RESERVED` (:1040–1042) | `GridFocus.onKey` | yes | `'stop'` |
| a move (:1043–1048) | `GridFocus.onKey` | yes | `'stop'` |

`RESERVED` is the value `nextCell` returns for a key the grid reserves without moving (the
browser default is prevented, the active cell stays). The handler list is a literal array in
`key-router.ts`, so its order is read in one place and pinned by `key-router.spec.ts`.

### Header menu items

`core/contracts/menu-contributor.ts` defines:

```ts
type MenuGroup = 'sort' | 'width' | 'pin' | 'column';

interface MenuItem {
  id: string;                      // unique per contributor, e.g. 'sort-asc'
  label: string;
  kind: 'command' | 'radio' | 'caption';
  group: MenuGroup;
  checked?: boolean;               // radio only
  disabled?: boolean;
  hint?: string;
}

interface MenuContributor<T> {
  offersItems(column: WjGridColumn<T>): boolean;               // declared column, hidden or not
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[];  // built only when the menu opens
  runMenuItem(columnId: string, id: string): void;
}
```

*   **Whether a column has a menu.** `HeaderMenuState.hasMenu(column)` is the OR of
    `offersItems` over the contributors, on the declared column. `anyMenu` in `GridView` calls
    it over every declared column, hidden ones included, as today. No item list is built for
    this. The contributors reproduce today's `columnHasMenu` (header-menu-state.ts:48–54):

    | Contributor | Group | `offersItems(column)` |
    | :--- | :--- | :--- |
    | `GridSorting` | `'sort'` | `column.sortable` |
    | `ColumnResizing` | `'width'` | `column.resizable` |
    | `ColumnPinning` | `'pin'` | `false` (pin items alone never make a menu) |
    | `MoveMode` | `'column'` | `false` (Move alone never makes a menu) |
    | `ColumnChooserState` | `'column'` | `canHide(column, alwaysShown)`, or `column.id === alwaysShown && chooserAvailable` |

*   **The sort caption.** `GridSorting` returns, first in its list, an item of kind `'caption'`
    whose label is the sort sentence. `WjGridHeaderMenu` renders a caption as text and links it
    with `aria-describedby` to the sort items of the same contributor, as it does today for the
    `'sort'` group (wj-grid-header-menu.ts:111, 120).
*   **The Columns… item.** It is the last item of `ColumnChooserState`, present when the chooser
    is available. `menuItems` is only called for a column whose menu exists, which reproduces
    today's `chooser && columnHasMenu(column)`. The contributor list puts the chooser last, so
    Columns… comes after every other item.
*   **Routing a choice.** `WjGridHeaderMenu` emits `{ contributor: number; id: string }`, the
    index of the contributor in the list and the item id. `HeaderMenuState` calls
    `contributors[contributor].runMenuItem(columnId, id)`.
*   **Separators** go between items of different groups. Move (from `MoveMode`) and Hide and
    Columns… (from `ColumnChooserState`) share `'column'`, so no separator falls between them.
*   **Agreement.** Each contributor's spec asserts that `menuItems` returns at least one item
    exactly when `offersItems` is true or when another contributor makes the menu exist and the
    contributor has items for that column (for pin and move, which never open a menu alone).

The contributor order, which is the menu order, is a literal array in `wj-grid.ts`:
`GridSorting`, `ColumnResizing`, `ColumnPinning`, `MoveMode`, `ColumnChooserState`. This gives
today's groups: sort, width, pin, column. `MenuItemId` stops being one union; each contributor
types its own ids.

Items whose state depends on more than one owner read it through the contributor's own port.
For example, `ColumnChooserState` decides "Hide column" from `ColumnModel` (the always-shown
column, the shown count) and its own availability. The decision stays in one file even when the
data comes from several owners.

### Ports and construction order

Each feature class takes one port object in its constructor. Every port type is in
`core/contracts/`, and every type a port names is in `core/`. A port holds read-only signals,
commands of other owners, services (`WjGridIntl`, `GridAnnouncer`), DOM accessors of the
component (functions such as `headerCellOf`) and late-bound adapters. No port has a
`WritableSignal` or `ModelSignal` member.

Three interfaces exist only to break a cycle with late binding:

```ts
// core/contracts/menu-status.ts
interface MenuStatus { isOpen(): boolean; close(): void }   // close() = closeMenu(false)

// core/contracts/view-metrics.ts
interface ViewMetrics { pageRows(): number }                 // rows in one page, for PageUp/PageDown
```

`canHide(column, alwaysShown)` becomes a pure function in `core/logic/can-hide.ts`.
`alwaysShown` and `chooserAvailable` become `computed`s of `ColumnModel`, which calls `canHide`.

`wj-grid.ts` builds everything in one block, top to bottom:

```text
 1. WjGridIntl (injected), GridAnnouncer
 2. ColumnModel     ← columns, order, visibility, pinning, widths, pinColumns, reorderColumns,
                      widthRem, rootFontSize, intl
 3. RowModel        ← rows, rowId, the sort model (read only), ColumnModel, scroll position, viewport,
                      intl, density (for the row height), rootFontSize
 4. GestureList     (empty)
 5. ClickGate
 6. menuStatus = new LateBound<MenuStatus>(); viewMetrics = new LateBound<ViewMetrics>()
 7. CellTooltip     ← host, tooltip element, ColumnModel, gestures.tooltipSuppressed, menuStatus.isOpen
 8. GridFocus       ← host, ColumnModel, RowModel, CellTooltip, gestures.current,
                      gestures.tooltipSuppressed, viewMetrics.pageRows, injector
 9. GridSorting     ← sort model (its own), ColumnModel, RowModel, announcer, GridFocus
10. ColumnResizing  ← ColumnModel, GridFocus, CellTooltip, announcer, gestures.busy,
                      gestures.endGesture, ClickGate, menuStatus.close, injector
11. MoveMode        ← ColumnModel, GridFocus, CellTooltip, announcer, gestures.busy
12. ColumnDrag      ← ColumnModel, MoveMode.placeOf, CellTooltip, announcer, gestures.busy,
                      ClickGate
13. ColumnPinning   ← ColumnModel, GridFocus, announcer
14. ColumnChooserState ← ColumnModel, GridFocus, CellTooltip, announcer, gestures.endGesture,
                      menuStatus.close
15. HeaderMenuState ← contributors [9, 10, 13, 11, 14], ColumnChooserState.chooserOpen,
                      gestures.busy, GridFocus, CellTooltip, announcer
16. menuStatus.bind(HeaderMenuState)
17. GridView        ← ColumnModel, RowModel, GridFocus.active, HeaderMenuState.hasMenu, rowHeight,
                      rootFontSize, viewport, gridId, scrollTop
18. viewMetrics.bind(GridView)
19. gestures.register([ColumnResizing, MoveMode, ColumnDrag])
20. KeyRouter       ← gestures, GridFocus, [HeaderMenuState, ColumnResizing, GridSorting, GridFocus]
```

Every dependency points to something built earlier, except the three late-bound points:

| Late-bound point | Created | Bound | Read by |
| :--- | :--- | :--- | :--- |
| `GestureList` owners | step 4 | step 19 | `CellTooltip`, `GridFocus`, the gesture owners, `ColumnChooserState`, `HeaderMenuState`, `KeyRouter`, the component |
| `MenuStatus` | step 6 | step 16 | `CellTooltip`, `ColumnResizing`, `ColumnChooserState` |
| `ViewMetrics` | step 6 | step 18 | `GridFocus` |

All three are read only in event handlers and effects, which run after the constructor. The
template binds the models and the members it renders, as it does today.

#### How each of today's cycles is broken

| Cycle or back-edge today | Edge removed | Replaced by |
| :--- | :--- | :--- |
| tooltip ↔ menu | tooltip reads `menu.menuColumn()` (cell-tooltip.ts:104) | `MenuStatus.isOpen()`, late-bound; menu → tooltip stays (backwards) |
| resizing ↔ tooltip | tooltip reads `resizing.draft()` (cell-tooltip.ts:44) | `gestures.tooltipSuppressed`; resizing → tooltip stays (backwards) |
| resizing ↔ menu | resizing writes `menu.menuColumn` (column-resizing.ts:237) | `MenuStatus.close()`, late-bound; menu → resizing goes through `MenuContributor` (backwards) |
| menu ↔ chooser | chooser calls `menu.closeMenu(false)` (column-chooser-state.ts:112) and `menu.canHide` (:40, :121) | `MenuStatus.close()`; pure `canHide` in `core/logic/`; menu → `chooserOpen` stays (backwards) |
| chooser → resizing, drag, move internals | reads of `pressed`, `movePress`, `widthAt`, `dropAt` (column-chooser-state.ts:91–111) | `gestures.endGesture('commit')` |
| resizing → move mode | `moving.confirmMove()` (column-resizing.ts:60) | `gestures.endGesture('commit')` |
| component `computed`s → menu | `chooserAvailable`, `anyMenu` call `canHide`, `columnHasMenu` (wj-grid.ts:402–404, 558–560) | `ColumnModel.chooserAvailable`; `GridView.anyMenu` over `hasMenu` |
| focus → view | `pageRows` reads `headerHeight` (wj-grid.ts:1033), which reads `anyMenu` | `ViewMetrics.pageRows()`, late-bound |
| column model → resizing, move mode | `layout`, `pinnedWidth` read `resizedWidth`; `displayOrder` reads the move target | the width draft and the move preview in `ColumnModel` |

#### Port contents

Built from a grep of `this.grid.*` per feature file on 2026-11-24. The stage 9 PR is
authoritative once it lands; this table is not kept in sync after that. "Read" is a read-only
`Signal` or a pure accessor; "command" changes state of another owner; "service" is the
announcer or the texts; "DOM" is a component accessor; "late" is a late-bound adapter. The step
is the construction step of the owner (C = component method, available from the start).

Names changed since: `cancelAnnouncements` is `announcer.cancel`, `clearClick` is `gate.clear`,
`swallowClick` is `ClickGate.swallowNext`, `currentGesture` is `GestureList.current`,
`closeMenu` is `menuStatus.close`. `ResizingPort` also has `columns`, `resizedWidth` and
`focus.active`, and no `activeAt`. The ports in `src/core/contracts/` are the reference.

**`TooltipPort`** (`CellTooltip`, step 7)

| Member | Kind | Owner | Step |
| :--- | :--- | :--- | :--- |
| `host`, `tooltipElement` | DOM | component | C |
| `resolved` | read | `ColumnModel` | 2 |
| `isRtl`, `ownCell` | DOM | component | C |
| `suppressed` | read | `GestureList.tooltipSuppressed` | 4 (contents at 19) |
| `menuOpen` | late | `MenuStatus.isOpen` | 16 |

**`FocusPort`** (`GridFocus`, step 8)

| Member | Kind | Owner | Step |
| :--- | :--- | :--- | :--- |
| `host`, `injector`, `cellAt`, `positionOf`, `ownCell`, `activeAt` | DOM | component | C |
| `state`, `rowHeight`, `rootFontSize`, `viewportHeight` | read | component inputs and measures | C |
| `resolved` | read | `ColumnModel` | 2 |
| `items`, `rowKeys` | read | `RowModel` | 3 |
| `currentGesture`, `tooltipSuppressed` | read | `GestureList` | 4 (contents at 19) |
| `showTooltip`, `hideIfOpen`, `tooltipTarget` | command | `CellTooltip` | 7 |
| `isRtl` | DOM | component | C |
| `pageRows` | late | `ViewMetrics` | 18 |

**`SortingPort`** (`GridSorting`, step 9)

| Member | Kind | Owner | Step |
| :--- | :--- | :--- | :--- |
| `resolved`, `sortableIds`, `headerOf` | read | `ColumnModel` | 2 |
| `sortKeys`, `sortState` | read | `RowModel` | 3 |
| `texts`, `announce`, `announceLater` | service | `WjGridIntl`, `GridAnnouncer` | 1 |
| `active` | read | `GridFocus` | 8 |

**`ResizingPort`** (`ColumnResizing`, step 10)

| Member | Kind | Owner | Step |
| :--- | :--- | :--- | :--- |
| `host`, `injector`, `cellAt`, `headerCellOf`, `ownCell`, `isRtl`, `activeAt` | DOM | component | C |
| `resolved`, `widths`, `draft`, `headerOf` | read | `ColumnModel` | 2 |
| `rootFontSize` | read | component measure | C |
| `resize`, `resetWidth`, `resetAllWidths`, `setDraft`, `clearDraft` | command | `ColumnModel` | 2 |
| `busy` | read | `GestureList` | 4 (contents at 19) |
| `endGesture` | command | `GestureList` | 4 (contents at 19) |
| `clearClick` | command | `ClickGate.clear` | 5 |
| `showTooltip`, `hideTooltip`, `tooltipTarget` | command | `CellTooltip` | 7 |
| `activate`, `holds` | command, read | `GridFocus` | 8 |
| `texts`, `announce`, `announceLater`, `cancelAnnouncements` | service | `WjGridIntl`, `GridAnnouncer` | 1 |
| `closeMenu` | late | `MenuStatus.close` | 16 |

**`MoveModePort`** (`MoveMode`, step 11)

| Member | Kind | Owner | Step |
| :--- | :--- | :--- | :--- |
| `isRtl`, `activeAt`, `ownCell` | DOM | component | C |
| `resolved`, `effectiveIds`, `displayOrder`, `chosenSides`, `headerOf` | read | `ColumnModel` | 2 |
| `move`, `previewMove`, `clearPreview` | command | `ColumnModel` | 2 |
| `busy` | read | `GestureList` | 4 (contents at 19) |
| `hideTooltip` | command | `CellTooltip` | 7 |
| `activate` | command | `GridFocus` | 8 |
| `texts`, `announce`, `announceLater`, `cancelAnnouncements` | service | `WjGridIntl`, `GridAnnouncer` | 1 |

**`ColumnDragPort`** (`ColumnDrag`, step 12)

| Member | Kind | Owner | Step |
| :--- | :--- | :--- | :--- |
| `host`, `headerCellOf`, `isRtl` | DOM | component | C |
| `reorderColumns`, `rootFontSize`, `scrollTop`, `viewportHeight` | read | component inputs and measures | C |
| `resolved`, `effectiveIds`, `chosenSides`, `pinLayout` | read | `ColumnModel` | 2 |
| `move` | command | `ColumnModel` | 2 |
| `busy` | read | `GestureList` | 4 (contents at 19) |
| `swallowClick` | command | `ClickGate.swallowNext` | 5 |
| `hideTooltip` | command | `CellTooltip` | 7 |
| `placeOf` | read | `MoveMode` | 11 |
| `texts`, `announce` | service | `WjGridIntl`, `GridAnnouncer` | 1 |

**`PinningPort`** (`ColumnPinning`, step 13)

| Member | Kind | Owner | Step |
| :--- | :--- | :--- | :--- |
| `isRtl`, `pinColumns` | DOM, read | component | C |
| `resolved`, `chosenSides`, `pinLayout`, `pinnedWidth`, `widthRem`, `headerOf` | read | `ColumnModel` | 2 |
| `pin` | command | `ColumnModel` | 2 |
| `activate` | command | `GridFocus` | 8 |
| `texts`, `announceLater` | service | `WjGridIntl`, `GridAnnouncer` | 1 |

**`ColumnChooserPort`** (`ColumnChooserState`, step 14)

| Member | Kind | Owner | Step |
| :--- | :--- | :--- | :--- |
| `cellAt`, `headerCellOf`, `isRtl`, `activeAt` | DOM | component | C |
| `columns`, `resolved`, `effectiveIds`, `chosenSides`, `order`, `visibility`, `pinning`, `alwaysShown`, `chooserAvailable`, `widthRem`, `headerOf` | read | `ColumnModel` | 2 |
| `move`, `setVisible`, `resetColumns` | command | `ColumnModel` | 2 |
| `endGesture` | command | `GestureList` | 4 (contents at 19) |
| `hideTooltip` | command | `CellTooltip` | 7 |
| `active`, `activate` | read, command | `GridFocus` | 8 |
| `texts`, `announceLater` | service | `WjGridIntl`, `GridAnnouncer` | 1 |
| `closeMenu` | late | `MenuStatus.close` | 16 |

**`HeaderMenuPort`** (`HeaderMenuState`, step 15)

| Member | Kind | Owner | Step |
| :--- | :--- | :--- | :--- |
| `host`, `menuElement`, `headerCellOf`, `activeAt` | DOM | component | C |
| `columns`, `resolved`, `headerOf` | read | `ColumnModel` | 2 |
| `busy` | read | `GestureList` | 4 (contents at 19) |
| `hideTooltip` | command | `CellTooltip` | 7 |
| `active`, `activate`, `reclaim` | read, command | `GridFocus` | 8 |
| `contributors` | command | steps 9, 10, 13, 11, 14 | 9–14 |
| `chooserOpen` | read | `ColumnChooserState` | 14 |
| `texts`, `announceLater` | service | `WjGridIntl`, `GridAnnouncer` | 1 |

### Event flows

```text
pointerdown ──► gate.clear(); gate.press(cell)
            ──► ColumnDrag.startColumnPress (busy() checked) ── started? stop
            ──► gestures.current()?.onPointerDownElsewhere(event)        (resize mode places or confirms)
                   ── placed ? gate.swallowNext() : gate.clear()
click       ──► gate.consume() ── swallowed? stop
            ──► MoveMode active? MoveMode.onMoveClick(event, cell, pressed)
            ──► GridSorting / focus / menu button
keydown     ──► KeyRouter.route (see Keyboard)
focusin     ──► GridFocus.onFocusIn ──► tooltipSuppressed()? no tooltip : tooltip shown (synchronous)
focusout    ──► GridFocus.onFocusOut ──► tooltip hideIfOpen() ──► microtask:
                   gestures.current()?.onFocusLeft(focused, target.isConnected)
                   GridFocus.onFocusLeft: closes the open cell, clears "holds focus"
host resize ──► ResizeObserver: host width
            ──► gestures.current()?.onHostResize() ?? true ── true? measure()
render      ──► afterRenderEffect: GridFocus.sync() (moves DOM focus, reveals)
scroll      ──► CellTooltip.onScroll(), RowModel scroll position
```

*   Resize mode and move mode cannot both run, so calling only the current owner in the
    focus-out microtask keeps today's order (confirm resize, confirm move, close the open cell,
    clear the focus flag). The microtask still runs after `afterRenderEffect`.
*   `ResizeObserver` and `pointerdown` call only the current owner, for the same reason.
    Today's ResizeObserver checks `drag.movePress?.dragging` and `resizing.pressed?.dragging`
    separately; at most one can be true.

### Effects that stay in the component

Two `untracked` effects stay in `wj-grid.ts`, registered in this order:

1.  **Column removed.** When the column of the current gesture leaves the shown columns
    (removed, or hidden by `hideBelow`), the effect calls `gestures.endGesture('cancel')`.
    Columns replaced with the same ids leave the gesture running. The column of the current
    gesture is read through `GestureOwner.columnId()`.

    A width draft with no gesture cannot happen today: every path that releases a dragged press
    finishes it in the same synchronous step. The effect keeps a defensive branch that calls
    `ColumnResizing.finishResize()` (not only `clearDraft()`), with a comment saying it is not
    expected. This departs from D-4, which named `clearDraft()`: `finishResize()` also cancels
    the announcer, resets `placeClick` and re-offers the tooltip, as today's branch does.
2.  **Menu close.** When the open menu's column is no longer shown, or its menu has no items,
    the menu closes (focus to the active cell or to the header), as today.

`ColumnModel` reads no feature and holds no effect.

### What stays in `wj-grid.ts`

Inputs, models and outputs with their documentation; the `@Component` metadata and host
listeners; host measurement (`ResizeObserver`, root font size, scroll); the construction block;
the two effects above and the `afterRenderEffect`; the `apiReady` emission; cleanup on destroy
(tooltip, announcer, `endGesture('cancel')`); and the small helpers the template calls
(`rowKey`, `classOfRow`, `classOfCell`, `tabIndexOf`). The input documentation is about 105
lines; the size target is in Goal 2.

### Behaviour that must not move

The extraction keeps these exactly. Each is listed in the README of the file that holds it after
the refactor.

*   Class fields are created in declaration order: the construction block comes after every
    field it reads.
*   The focus-out microtask runs after `afterRenderEffect(sync)`, in the order above.
*   The resize handle's `pointerdown` runs before the host's.
*   The column-removed effect is registered before the menu-close effect.
*   The custom `equal` functions of the moved `computed`s (`sameLayout`, `samePinLayout`, the
    sort signature, the visible range) move with them unchanged.
*   `moved` stays a plain field read inside the `active` linked signal.
*   The tooltip is shown synchronously in `focusin`.
*   Announcement order: a commit announces, then finishing the resize cancels pending
    announcements.
*   `preventDefault()` is called on exactly the keys of the keyboard contract table.

## Alternatives Considered

### Keyboard routing

*   **Declarative priority registry** (features register key handlers with numeric
    priorities). Rejected by author: the order is spread across files, two features can pick the
    same number, and "an active mode takes every key" becomes a numeric rule that is hard to
    trace.
*   **Mode `switch` on the current gesture, plus one ordered list of navigation bindings in
    `grid/`.** Rejected by author: the router would know every key of every feature, so adding a
    feature means editing the router as well as the feature. With handlers that return
    `'pass' | 'stop'`, each feature keeps its keys in its own file, and the router keeps only the
    order. What the author accepts in exchange: the compiler does not check that every mode is
    handled. The exclusive levels in the router and one spec per gesture owner cover that.
*   **Three outcomes (`'pass' | 'handled' | 'swallowed'`)**, with the router calling
    `preventDefault()`. Rejected by author: today each branch decides `preventDefault()` itself
    (a resize press prevents every key, resize mode only some), so a router-level decision would
    need a fourth case.

### Gesture ownership

*   **One shared `Gesture` union, as today, written by the features through a shared
    `WritableSignal`.** Rejected by author: it is the main reason the features reach into each
    other's state, and it breaks Goal 3 (no writable signal in ports).
*   **One shared `Gesture` union, owned by a coordinator in `grid/` with explicit commands
    (`startResize`, `startMove`, `end`).** Rejected by author: the coordinator would have to know
    each feature's mode shape, so every new gesture would edit both the feature and the
    coordinator. The union guarantees "one gesture at a time" by construction. The chosen design
    loses that guarantee and replaces it with the `busy()` check before a start and a dev-mode
    warning. This is the main cost of the choice (see Risks).
*   **A single exclusive slot that owners claim and release.** Rejected by author: it restores
    the guarantee, but every phase change (press to mode) must keep the claim, and the
    release path becomes a second place where a gesture ends.
*   **Smallest version: `endGesture(how)` plus intent methods, no coordinator, union kept.**
    Rejected by author as a final state. It is stage 2 of the plan, but it leaves the shared
    signal and the menu as a hub.
*   **Hooks called by the component directly on each feature** (`resizing.onHostResize()`,
    `drag.onHostResize()`), with `GestureOwner` limited to `isActive`, `end` and `onKey`.
    Rejected by author: the component would keep one branch per feature for each event.

### Header menu items

*   **The menu keeps building all items** from read-only state passed in its port (today's
    `menuItems(column, state)` with `MenuState`), and calls feature commands through the port.
    Rejected by author: the menu would still know every feature's items and commands, and its
    `switch` and `MenuState` would grow with each new feature (filtering, grouping).
*   **A static table of item descriptors in `grid/`** (id, group, which owner to call). Rejected
    by author: it moves the menu's knowledge of every feature into `grid/` without removing it.

### Wiring and communication

*   **Event bus or reactive effects for calls between features.** Rejected by author: it hides
    the call order, breaks "go to definition" and changes timing (effects run later than the
    synchronous calls the DOM specs rely on).
*   **Angular DI** (`@Injectable` features in the component's `providers`). Rejected by author
    for now: a cycle becomes a runtime error instead of a compile error, and `inject(WjGrid)`
    from a feature would give every feature access to the whole component again. To be revisited
    only if the app must replace features
    ([#307](https://github.com/wojciechjablonski/rota/issues/307), deferred).
*   **View derivations kept in the component.** Rejected by author: `anyMenu` needs the menu,
    built late, and `GridFocus` needs `headerHeight` through `pageRows`. `GridView` makes the one
    remaining back-edge (focus → view) explicit as a late-bound point.

### Shared state

*   **Narrow `GridContext` with `Pick<>` per feature and keep it otherwise.** Kept only as the
    interim state of stages 2–8, not as the result: the feature getters, the mutable fields and
    the lazy getters would remain.
*   **Keep `GridContext` as a read-only model shared by all features.** Rejected by author: one
    object that reaches all state grows back over time. It is deleted, and per-feature ports
    replace it.
*   **Leave the column and sort model in the component.** Rejected by author: `wj-grid.ts` would
    stay at about 1100 lines, and the resizing ↔ model cycle (`layout` and `pinnedWidth` read
    `resizing.resizedWidth`) would remain.
*   **Port types next to their feature.** Rejected by author: a port names types of other
    owners, so it would import across feature folders, which the import rule forbids.

### Folder layout and specs

*   **Folders per feature only, no layers.** Rejected by author: no path pattern exists for a
    linter to check, so the dependency direction would only be written down, never enforced.
*   **DOM component specs spread into feature folders.** Rejected by author: they test the
    component from outside through the package alias. A `wj-grid-resizing.spec.ts` inside
    `features/resizing/` would read as a unit spec of `ColumnResizing`. They stay together in
    `grid/`. Unit specs of pure logic and of feature classes stay next to the file they test.
*   **A lint plugin for import boundaries** (`eslint-plugin-boundaries` or
    `import/no-restricted-paths`). Rejected by author: the core rule `no-restricted-imports` is
    enough for three layers, and it adds no dependency.

## Risks & Mitigations

Security: none. This is an internal refactor of a client-side library with no new input, output
or dependency at runtime.

| Risk | Failure mode | Likelihood / impact | Mitigation | Verified in |
| :--- | :--- | :--- | :--- | :--- |
| Behaviour drift hidden by the extraction | a branch moves with a subtle change (tooltip, click gate, gesture end) | medium / high | stage-0 specs for every case named in this design; frozen DOM specs | every stage |
| Two gestures at once | without the union, a feature starts a gesture while another runs | low / medium | `busy()` check before every start; dev-mode warning in `GestureList`; `gestures.spec.ts` | 5 |
| Late-bound read too early | `current`, `MenuStatus` or `ViewMetrics` read in a constructor or a `computed` before binding | low / high | reactive owner list; dev-mode throw on every late-bound point; "read before register" spec | 5, 9 |
| Effect and microtask order | the column-removed and menu-close effects, or the focus-out microtask, change order | low / high | effects stay in the component with a stated order; listed in "Behaviour that must not move" | 7 |
| `end('cancel')` on destroy | every resize phase runs `finishResize()` after destroy, which may move focus | medium / low | stage-0 spec: destroy during an undragged resize press, a dragged resize press and in resize mode moves no focus and throws nothing | 0, 5 |
| Performance | moved `computed`s lose their `equal` function, or `hasMenu` builds item lists | low / medium | `equal` functions move unchanged; `offersItems` builds nothing; large-row scroll check | 7, 8 |
| Lint gaps | a pattern does not match the import strings, so the rule passes with violations | medium / medium | stage 1 PR shows one deliberate bad import reported per rule | 1, 9 |
| Port types checked only at compile time | a `Signal`-typed member still points at the writable instance at runtime | medium / low | ports built from `.asReadonly()` or `computed`; `ports.spec.ts` checks the types | 9 |
| Menu agreement | `offersItems` and `menuItems` disagree, so a header shows a glyph with an empty menu | low / medium | one agreement spec per contributor; the menu-close effect closes an empty menu | 8 |
| API report noise | protected members of `WjGrid` bound by the template appear in the API Extractor report | high / low | allowed list per PR (see Verification Plan) | every stage |
| Long refactor | ten stages freeze roadmap work on the grid | medium / medium | each stage is revertable and leaves the grid green; work can stop after any stage and resume later | every stage |

## Detailed Implementation

Every stage is one GitHub issue, one branch off `develop` and one PR, revertable on its own. No
roadmap feature work runs on the grid in parallel.

Three path bases are used:

*   `core/…`, `features/…` and `grid/…` are under `client/projects/wj-grid/src/`;
*   `src/…`, `etc/…` and `api-extractor.json` are under `client/projects/wj-grid/`;
*   paths starting with `client/` or `docs/` are from the repository root.

`ng` and `npm` commands run from `client/`; `git` and `grep` commands run from
`client/projects/wj-grid/`, as each command states.

**The demo grid** is the `/dev/patterns` page of Rota (`client/projects/rota/src/app/dev/patterns/`).
It has a 50 000-row set (`patterns.ts`) and `GridMeasure` (`grid-measure.ts`), whose
`scrollFrames` reports dropped frames.

Line references are to `develop` at commit `6a30724`; later stages locate code by content.

### Naming rules applied in this plan

*   A feature that has an Angular component pairs `WjGridX` (the component, with the `wj-grid-`
    selector prefix) with `XState` (its logic, not a component): `WjGridHeaderMenu` +
    `HeaderMenuState`, `WjGridColumnChooser` + `ColumnChooserState`. A feature without a
    component has one class, named for what it does: `ColumnResizing`, `MoveMode`, `ColumnDrag`,
    `CellTooltip`, `GridFocus`, `GridSorting`, `ColumnPinning`.
*   Pure logic files are named for what they compute, never like the stateful class of the same
    feature: `column-resize.ts` becomes `resize-width.ts`, and `column-pinning.ts` becomes
    `pin-layout.ts`, which frees the name for the `ColumnPinning` class.
*   The `wj-grid-` prefix stays only on public-type files, on the Angular component files
    (`WjGrid`, `WjGridHeaderMenu`, `WjGridColumnChooser`) and on the DOM component specs.

### File map: existing files

| Today (`src/`) | After | Stage | Why |
| :--- | :--- | :--- | :--- |
| `wj-grid.ts`, `.html`, `.scss` | `grid/` | 1 | The component is the top layer. |
| The 11 DOM specs: `wj-grid.spec.ts`, `wj-grid-chooser.spec.ts`, `wj-grid-columns.spec.ts`, `wj-grid-dragging.spec.ts`, `wj-grid-focus.spec.ts`, `wj-grid-hide.spec.ts`, `wj-grid-menu.spec.ts`, `wj-grid-moving.spec.ts`, `wj-grid-pinning.spec.ts`, `wj-grid-resizing.spec.ts`, `wj-grid-sorting.spec.ts` | `grid/` | 1 | DOM specs stay together, next to the component. |
| `wj-grid-column.ts`, `wj-grid-api.ts` | `core/model/` | 1 | Public types. |
| `wj-grid-sort.ts`, `wj-grid-sort.spec.ts` (unit spec) | `core/model/` | 1 | Public sort types and their pure helpers. |
| `resolve-column.ts`, its spec, `column-presets.spec.ts` | `core/logic/` | 1 | Pure; `column-presets.spec.ts` tests `resolveColumn`. |
| `wj-grid-intl.ts`, `wj-grid-intl.spec.ts` (unit spec), `wj-grid-texts.ts` | `core/i18n/` | 1 | Leaf service and public texts. |
| `column-order.ts`, its spec | `core/logic/` | 1 | Pure. |
| `column-pinning.ts`, its spec | `core/logic/pin-layout.ts`, `pin-layout.spec.ts` | 1 | Pure; renamed per the naming rules. |
| `column-resize.ts`, its spec | `core/logic/resize-width.ts`, `resize-width.spec.ts` | 1 | Pure; renamed per the naming rules. |
| `grid-navigation.ts`, its spec | `core/logic/`; `clamp` to `core/logic/clamp.ts` | 1 | `clamp` is also used by resize maths and has nothing to do with navigation. |
| `grid-tooltip.ts`, its spec | `core/logic/placement.ts`, `placement.spec.ts` | 1 | It holds tooltip and menu placement; the old name hid `placeMenu`. |
| `grid-widgets.ts`, its spec | `core/logic/` | 1 | DOM helpers with no state ("widget parking": widgets inside cells get `tabindex="-1"` so Tab leaves the grid). |
| `sort-rows.ts`, `visible-range.ts`, their specs; `to-date.ts` (no spec) | `core/logic/` | 1 | Pure. |
| `grid-announcer.ts` | `core/services/` | 1 | Leaf class any feature may hold. |
| `_menu-tokens.scss` | `core/styles/_menu-tokens.scss` | 1 | Shared by the menu and chooser styles; their `@use` paths change. |
| `cell-tooltip.ts` | `features/tooltip/` | 1 | Feature. |
| `column-resizing.ts` | `features/resizing/` | 1 | Feature. |
| `move-mode.ts`, `column-drag.ts` | `features/reordering/` | 1 | Two features of one concern. |
| `header-menu/*` | `features/header-menu/*` | 1 | Feature with a component. |
| `column-chooser/*` | `features/column-chooser/*` | 1 | Feature with a component. |
| `gesture.ts` | `core/contracts/gesture.ts` in stage 1; split and deleted in stage 5 | 1, 5 | `Press` goes to `features/resizing/press.ts`, `ColumnPress` to `features/reordering/column-press.ts`, `DRAG_THRESHOLD` to `core/contracts/gesture-owner.ts`; `Gesture` and `IDLE` are deleted. |
| `grid-context.ts` | `grid/grid-context.ts` in stage 1; deleted in stage 9 | 1, 9 | It imports every feature, so it belongs to `grid/`. While it lives, each feature import of it is an ESLint warning: the list of warnings is the list of couplings left. |
| `header-menu/menu-item.ts`, its spec | split in stage 8 | 8 | `MenuItem` goes to `core/contracts/menu-contributor.ts`; item building moves to each contributor; `MenuItemId`, `MenuState`, `MenuPinState` are deleted. |
| `public-api.ts` | stays at `src/` | 1 | `ng-package.json` and the `tsconfig.json` path alias point to it; only its relative paths change. |
| `README.md` (package), `src/README.md`, `header-menu/README.md`, `column-chooser/README.md` | paths fixed in stage 1, rewritten in stage 10 | 1, 10 | See stage 10. |

### File map: new files

| File | Stage | Content |
| :--- | :--- | :--- |
| `client/projects/wj-grid/api-extractor.json`, `etc/wj-grid.api.md` | 0 | API Extractor config on `client/dist/wj-grid/types/wojciechjablonski-grid.d.ts` (the `typings` field of the built package), and the committed report baseline. |
| `core/logic/clamp.ts` | 1 | `clamp`, out of `grid-navigation.ts`. |
| `core/README.md`, `features/README.md`, `grid/README.md` | 1 | What each layer may import, with the lint rule quoted. Expanded in stage 10. |
| `core/logic/can-hide.ts`, `can-hide.spec.ts` | 2 | `canHide(column, alwaysShown): boolean`, out of `HeaderMenuState`. |
| `core/contracts/menu-status.ts` | 2 | `MenuStatus`. |
| `grid/late-bound.ts`, `late-bound.spec.ts` | 9 | `LateBound<T>`; the spec covers the dev-mode throw before `bind` and on a second `bind`. |
| `features/tooltip/cell-tooltip.spec.ts` | 2 | Unit spec of `onScroll()`, `hideIfOpen()` and of show and hide timing. |
| `features/focus/grid-focus.ts`, `grid-focus.spec.ts` | 3 | `GridFocus` (see "Focus commands"), `sync()`, `onFocusIn`, `onFocusOut`, `onFocusLeft`, `onInteractionKey`. `onKey` is added in stage 6. |
| `grid/click-gate.ts`, `click-gate.spec.ts` | 4 | `ClickGate` (see "Click gate"). |
| `core/contracts/key-handler.ts` | 5 | `KeyHandler` and `KeyOutcome`, needed by `GestureOwner`. |
| `core/contracts/gesture-owner.ts` | 5 | `GestureOwner`, `GestureOwnerBase`, `DRAG_THRESHOLD`. |
| `grid/gestures.ts`, `gestures.spec.ts` | 5 | `GestureList`. The spec covers a read before `register` (throws an `Error` naming `GestureList`), one owner at a time, the overlap warning, `endGesture` with none active, `tooltipSuppressed`. |
| `features/resizing/press.ts`, `features/reordering/column-press.ts` | 5 | The press records, private to their feature. |
| `features/header-menu/menu-key.ts` | 6 | `isMenuKey(event)`, moved out of `grid/wj-grid.ts`. |
| `grid/key-router.ts`, `key-router.spec.ts` | 6 | `KeyRouter`. The spec fixes the guards, the two exclusive levels and the handler order, with stub handlers. |
| `grid/sort-key-handler.ts` | 6 | Temporary `KeyHandler` for Enter on a sortable header; deleted in stage 7 (`TODO(stage 7)`). |
| `grid/column-model.ts`, `column-model.spec.ts` | 7 | `ColumnModel`: resolved columns, effective order, display order, pin layout, layout, widths, `alwaysShown`, `chooserAvailable`, the width draft, the move preview, the commands. |
| `grid/row-model.ts`, `row-model.spec.ts` | 7 | `RowModel`: sorted rows, row keys, visible range, sort keys and state. |
| `features/sorting/grid-sorting.ts`, `grid-sorting.spec.ts` | 7 | `GridSorting`: sort from the header, sort from the menu, the sort sentence, `onKey`. |
| `grid/dev-warnings.ts` | 7 | `warnInDevMode(inputs: DevWarningInputs): void`, today's checks unchanged; `DevWarningInputs` lists the signals they read: inputs and the `ColumnModel`/`RowModel` computeds `keys`, `resolved`, `alwaysShown`. The constructor calls it under `isDevMode()`. |
| `core/contracts/menu-contributor.ts` | 8 | `MenuContributor<T>`, `MenuItem`, `MenuGroup`. |
| `features/sorting/sort-menu-items.ts`, `features/resizing/width-menu-items.ts`, `features/pinning/pin-menu-items.ts`, `features/reordering/move-menu-items.ts`, `features/column-chooser/column-menu-items.ts`, one spec each | 8 | Pure item builders, one per contributor; together their specs hold every case of today's `menu-item.spec.ts`, plus the agreement case. |
| `features/pinning/column-pinning.ts`, `column-pinning.spec.ts` | 8 | `ColumnPinning`: the pin menu items and the pin and unpin commands with their announcements, out of `HeaderMenuState`. |
| `core/contracts/view-metrics.ts`, `grid/grid-view.ts`, `grid-view.spec.ts` | 9 | `ViewMetrics`; `GridView` with `rendered`, `headers`, `anyMenu`, `headerHeight`, `pageRows`, their `equal` functions unchanged. |
| `core/contracts/*-port.ts`: `tooltip-port`, `focus-port`, `sorting-port`, `resizing-port`, `move-mode-port`, `column-drag-port`, `pinning-port`, `column-chooser-port`, `header-menu-port` | 9 | One port type per feature (see "Port contents"). |
| `core/contracts/column-commands.ts`, `focus-commands.ts`, `tooltip-commands.ts`, `gesture-commands.ts` | 9 | Command interfaces: what one owner exposes to others (`TooltipCommands`: `showTooltip`, `hideTooltip`, `hideIfOpen`, `tooltipTarget`; `GestureCommands`: `busy`, `endGesture`). The ports are built from these. |
| `grid/ports.spec.ts` | 9 | One test per port; type-level assertions via `expectTypeOf`. |
| `features/<name>/README.md`, one per feature folder | 10 | See stage 10. |

### Stages

**Rule for the frozen DOM specs.** After stage 0, the 11 DOM spec files may change only in
their import paths, and in stage 10 also in their `describe(`/`it(` titles. No assertion or test
logic changes. In stages 1–9 each of the 11 DOM specs shows as `R100` (the specs import only
`@wojciechjablonski/grid`, so a move needs no edit). The check is in the Verification Plan.

**Rule for temporary code.** Each temporary hop is named in the stage that creates it and in
the stage that removes it, with its file, and carries a `TODO(stage N)` comment naming the stage
that removes it. The removing stage has a bullet "Remove: …" naming the item.

**Interim wiring (stages 2–8).** Each new class is a field of `WjGrid`, declared after every
field it reads. One that needs other owners takes `GridContext`, as today's features do. Each
stage ends with "Context: + … / − …" and "Files changed: …". Context members added only for the
interim carry `TODO(stage 9)`. The context members change as follows (names from
`grid/grid-context.ts`):

| Stage | Context members added | Context members removed |
| :--- | :--- | :--- |
| 2 | `menuStatus: MenuStatus` (getter returning `this.menu`); `endGesture(how): void` | none |
| 3 | `focus: GridFocus`; `rowKeys: Signal<readonly (string \| number)[]>` (`TODO(stage 9)`) | `active` (now `focus.active`, a read-only `Signal`, written through `focus.activate`); `hasFocus`; `revealPending` |
| 4 | `gate: ClickGate` | `placeClick` |
| 5 | `gestures: GestureList` | `gesture` |
| 6 | none | none |
| 7 | `columnModel: ColumnModel`; `rowModel: RowModel`; `sorting: GridSorting` | `order`, `visibility`, `widths`, `pinning` (writes go through commands); `resolved`, `effectiveIds`, `displayOrder`, `chosenSides`, `pinLayout`, `alwaysShown`, `chooserAvailable`, `widthRem`, `pinnedWidth`, `headerOf` (now `columnModel.*`); `sortState`, `sortSentence`, `sortFromMenu` (now `rowModel.sortState`, `sorting.*`) |
| 8 | `pinningFeature: ColumnPinning` | none |

**Stage 0: characterization.** Production code is not changed.

*   Measure branch coverage of `wj-grid.ts` and the feature files with
    `ng test wj-grid --coverage`.
*   Add DOM specs, green on today's code: at least these, plus one case for each branch of the
    code that stages 2–9 move (wj-grid.ts and the feature files) that the coverage report shows
    as never taken. Branches judged not worth a spec are listed in the issue with a reason.

    | Scenario | File | Expected |
    | :--- | :--- | :--- |
    | Key with `isComposing` | `wj-grid-focus.spec.ts` | no handler runs; `defaultPrevented` is false |
    | Nested grid | `wj-grid-focus.spec.ts` | the outer grid ignores keys from the inner one |
    | Move mode, programmatic focus-out | `wj-grid-moving.spec.ts` | the committed order equals the preview shown before focus left |
    | Focus-out with a removed target (`isConnected` false), move mode | `wj-grid-moving.spec.ts` | move mode stays |
    | Focus-out with a removed target (`isConnected` false), open cell | `wj-grid-focus.spec.ts` | the focus-out keeps the cell open; the render that follows closes it and focuses the cell |
    | Arrow keys and Tab with no open cell | `wj-grid-focus.spec.ts` | navigation, not interaction |
    | Interaction mode, an arrow key | `wj-grid-focus.spec.ts` | the active cell does not move |
    | Enter/F2 pressed while `active` points to a cell that does not yet hold DOM focus | `wj-grid-focus.spec.ts` | the active cell opens |
    | Re-sort with focus in a widget | `wj-grid-focus.spec.ts` | focus stays in the widget |
    | Opener header gone when the menu closes (its column removed) | `wj-grid-menu.spec.ts` | the menu closes; focus goes to the header now in its place |
    | Tooltip on focusin during an undragged resize press, and during a column press below `DRAG_THRESHOLD` | `wj-grid-resizing.spec.ts`, `wj-grid-dragging.spec.ts` | the tooltip shows |
    | Open the chooser during an undragged resize press, and during an undragged column press | `wj-grid-chooser.spec.ts` | no resize mode, no width change, no sort |
    | Open the chooser during a dragged resize press, and a dragged column press | `wj-grid-chooser.spec.ts` | the width or order where the pointer is, kept |
    | Column removed during each gesture kind and phase | `wj-grid-resizing.spec.ts`, `wj-grid-dragging.spec.ts`, `wj-grid-moving.spec.ts` | the gesture ends silently; no announcement |
    | Destroy during an undragged resize press, a dragged resize press, and in resize mode | `wj-grid-resizing.spec.ts` | no error, no focus moved |
    | A column whose only menu items are Move column or the Pin items | `wj-grid-pinning.spec.ts` | no menu glyph, no menu |
    | Escape on a column press, then the click | `wj-grid-dragging.spec.ts` | the click does not sort |
    | `preventDefault` per branch of the keyboard contract table | `wj-grid-focus.spec.ts`, `wj-grid-resizing.spec.ts`, `wj-grid-moving.spec.ts` | `defaultPrevented` as in the table |

*   Write the keyboard contract table into `src/README.md`: each level of today's `onKeydown`,
    with its guard, its effect, and whether it prevents the default.
*   Add API Extractor: the `@microsoft/api-extractor` dev dependency in `client/package.json`,
    `client/projects/wj-grid/api-extractor.json`, the npm script `api:grid`
    (`ng build wj-grid && api-extractor run --local -c projects/wj-grid/api-extractor.json`) and
    the committed baseline `client/projects/wj-grid/etc/wj-grid.api.md`. `api-extractor.json`
    sets:
    *   `mainEntryPointFilePath: "<projectFolder>/../../dist/wj-grid/types/wojciechjablonski-grid.d.ts"`;
    *   `compiler.overrideTsconfig` with `files` set to that `.d.ts` only, and no `paths`
        (stage 0, #403: `tsconfig.lib.json` makes API Extractor read the `.ts` sources, which
        fails with `ae-wrong-input-file-type`, and the root `paths` map the package name back to
        `src/`);
    *   `apiReport.enabled: true`, `apiReport.reportFolder: "<projectFolder>/etc/"`,
        `apiReport.reportFileName: "wj-grid"`;
    *   `docModel.enabled: false`, `dtsRollup.enabled: false`;
    *   `messages.extractorMessageReporting["ae-forgotten-export"]` and
        `["ae-missing-release-tag"]`: `{ logLevel: "none", addToApiReportFile: false }` (the
        library uses no release tags), and `tsdocMessageReporting.default.logLevel: "none"` (its
        comments are JSDoc, not TSDoc).

    Stage 0 also confirms that API Extractor runs cleanly on this TypeScript version
    (`client/package.json`: `~6.0.2`; confirmed with API Extractor 7.60.1, which bundles 6.0.3). If it cannot, record that in the issue and fall back to
    diffing the built `.d.ts` file.
*   Record the baseline in the issue: line counts and coverage.

**Stage 1: layers and folder move.** One commit with only `git mv`, so history follows the
files, then one commit with the import edits, `clamp.ts`, the three layer READMEs, the path
fixes in the existing READMEs and the lint rule. The PR is merged with a merge commit, not
squashed, so the `git mv` commit reaches `develop`.

*   Every row of the "existing files" map marked stage 1.
*   `eslint.config.js`: add `no-restricted-imports` at `warn`, with two blocks; `grid/**` has no
    block:
    *   `files: ['**/src/core/**/*.ts']`: forbid the regex `^(\.\./){2,}` (an import that leaves
        `core/`, whose subfolders are one level deep) and the name `@wojciechjablonski/grid`;
    *   `files: ['**/src/features/**/*.ts']`: forbid the regex `^\.\./(?!\.\./core/)` (any
        import that leaves the feature folder, except into `core/`) and the name
        `@wojciechjablonski/grid`.
*   The PR shows, for each block, one deliberate bad import reported by `ng lint wj-grid`
    (run from `client/`), then removed.
*   Verify that the only warnings are the feature imports of `grid/grid-context.ts`.
*   `client/lint-staged.config.js`: the pre-commit ESLint run (`--max-warnings 0`) gets
    `--rule "no-restricted-imports: off"`, with `TODO(stage 9)`: the warnings are the list of
    couplings left and must not block a commit that touches a feature. `ng lint` still reports
    them.

**Stage 2: encapsulation, no new feature types.**

*   `features/tooltip/cell-tooltip.ts`: target and timer fields become private; add `onScroll()`
    and `hideIfOpen()`. `grid/wj-grid.ts` calls `onScroll()` instead of writing the fields, and
    `hideIfOpen()` where it reads `tooltipCell` today (wj-grid.ts:1267, 1274).
*   `core/logic/can-hide.ts`: `canHide` out of `HeaderMenuState`; its callers
    (`header-menu-state.ts`, `column-chooser-state.ts:40, 121`, `wj-grid.ts:403`) call the
    function.
*   `core/contracts/menu-status.ts`: `HeaderMenuState` implements `MenuStatus` (`close()` is
    `closeMenu(false)`). The context gets a `menuStatus` member, a getter returning `this.menu`:
    the lazy getters in `contextOf` already break the cycle, so `LateBound` waits for stage 9.
    `column-resizing.ts:237` calls `menuStatus.close()` instead of writing `menuColumn`;
    `column-chooser-state.ts:112` calls it instead of `menu.closeMenu(false)`;
    `cell-tooltip.ts:104` calls `menuStatus.isOpen()`.
*   `grid/wj-grid.ts`: one `endGesture(how)` over today's `Gesture` union, implementing the
    `end` table. The context gets an `endGesture` member. The four sites call it:
    `column-chooser-state.ts:91–111`, `column-resizing.ts:58–62`, the destroy hook and the
    column-removed effect in `wj-grid.ts`.
    *   The column-removed effect reads the column of a non-idle gesture only. Its idle branch,
        which read `resizing.draft()`, is unreachable: every path that sets `IDLE` clears the
        draft in the same synchronous call, before an effect can run.
    *   `finishResize()` skips its after-render tooltip step once the grid's `DestroyRef` is
        destroyed: the destroy hook now runs it through `endGesture('cancel')`, and
        `afterNextRender` on a destroyed view throws NG0911 (#405).
*   `features/tooltip/cell-tooltip.spec.ts` and `core/logic/can-hide.spec.ts`: unit specs.
*   Context: + `menuStatus`, `endGesture` / − none.
*   Files changed: `grid/wj-grid.ts`, `grid/grid-context.ts`,
    `features/resizing/column-resizing.ts`, `features/column-chooser/column-chooser-state.ts`,
    `features/tooltip/cell-tooltip.ts`, `features/tooltip/cell-tooltip.spec.ts`,
    `features/header-menu/header-menu-state.ts`, `core/logic/can-hide.ts`,
    `core/logic/can-hide.spec.ts`, `core/contracts/menu-status.ts`.

**Stage 3: focus owner.**

*   Create `features/focus/grid-focus.ts`. Move out of `grid/wj-grid.ts`: the `active` linked
    signal and the plain `moved` field, `syncFocus` (renamed `sync()`, still registered with `afterRenderEffect`
    by the component), `onFocusIn`, `onFocusOut` and its microtask, `openCellAt`, `closeCell`,
    `onInteractionKey`, last focused, and widget parking.
    *   Widget parking (the first `parkWidgets` and its `MutationObserver`) is
        `GridFocus.observeWidgets()`, which the component calls from its `afterNextRender`. The
        observer disconnects on the grid's `DestroyRef`, as before (#406).
    *   The host listeners stay in the component's metadata and bind
        `focus.onFocusIn($event)` and `focus.onFocusOut($event)`. In the API report, the
        protected `active`, `onFocusIn` and `onFocusOut` give way to the protected `focus`.
    *   The part of the focus-out microtask after the gestures is the private
        `GridFocus.onFocusLeft(focused, targetConnected)`, the name the event flows use.
    *   `activate` writes the pending reveal only when `reveal` is given: a call without it
        keeps a pending one, as today's sites that set `active` without `revealPending` do.
*   Every `hasFocus`, `revealPending` and `active.set` site maps as in "Focus commands". Touched:
    `features/resizing/column-resizing.ts`, `features/reordering/move-mode.ts`,
    `features/header-menu/header-menu-state.ts`,
    `features/column-chooser/column-chooser-state.ts`.
*   Until stage 5, the focus-out microtask in `GridFocus` calls `ctx.resizing.confirmResize()`
    and `ctx.moving.confirmMove()`, and `onFocusIn` reads
    `ctx.resizing.draft() || ctx.moving.moveMode || ctx.drag.columnDrag()` (`TODO(stage 5)` on
    both).
*   `features/focus/grid-focus.spec.ts`: unit specs over a stub context (recovery, `sync()`,
    reveal, interaction mode, focus leaving the grid).
*   Context: + `focus`, `rowKeys` (`TODO(stage 9)`) / − `active`, `hasFocus`, `revealPending`.
    `rowKeys` is `Signal<readonly unknown[]>`, the type of today's `keys` and of
    `recoverFocus`.
*   Files changed: `features/focus/grid-focus.ts`, `grid-focus.spec.ts`, `grid/wj-grid.ts`,
    `grid/grid-context.ts`, the four feature files above, `src/README.md` and
    `features/README.md`. `grid/wj-grid.html` is unchanged: no binding reads `active`
    (`tabIndexOf` and `rendered` read it in `wj-grid.ts`).

**Stage 4: click gate.**

*   Create `grid/click-gate.ts`. `placeClick` leaves the context; `pressedCell` leaves the
    component.
*   Map the six sites as in "Click gate". The Escape case of a column press (`wj-grid.ts:957`)
    calls `gate.swallowNext()` in place.
*   Context: + `gate` / − `placeClick`.
*   Files changed: `grid/click-gate.ts`, `click-gate.spec.ts`, `grid/wj-grid.ts`,
    `grid/grid-context.ts`, `features/resizing/column-resizing.ts`,
    `features/reordering/column-drag.ts`, `grid/README.md`.
*   `ClickGate` is a private field of the component, built before the features; the context
    exposes it through a getter. The API report does not change (#407).

**Stage 5: gesture ownership.** It comes before the router (stage 6), which sends keys to
`gestures.current()`.

*   Create `core/contracts/key-handler.ts`, `core/contracts/gesture-owner.ts` and
    `grid/gestures.ts`.
*   `ColumnResizing`, `MoveMode` and `ColumnDrag` each keep their own mode in a private signal
    and extend `GestureOwnerBase`. `ColumnResizing.onKey` takes the resize-press branch and
    `onResizeKey`. `MoveMode.onKey` takes `onMoveKey`. `ColumnDrag.onKey` takes the whole
    column-press branch, Escape and `gate.swallowNext()` included. Until stage 6, `onKeydown`
    calls `gestures.current()?.onKey(event)` in place of those branches (`TODO(stage 6)`).
*   The component builds `GestureList` empty and calls `register` right after the last feature
    constructor.
*   `column-drag.ts:60` and `header-menu-state.ts:133` check `busy()`.
*   `endGesture` from stage 2 calls `gestures.endGesture(how)`.
*   The focus-out microtask calls `gestures.current()?.onFocusLeft(focused, target.isConnected)`.
    Remove: the two confirm calls in `GridFocus` from stage 3.
*   `pointerdown` in resize mode and the `ResizeObserver` callback call the current owner's
    `onPointerDownElsewhere` and `onHostResize`.
*   `CellTooltip` and `GridFocus.onFocusIn` read `gestures.tooltipSuppressed`. Remove: the
    three-feature predicate in `GridFocus.onFocusIn` from stage 3.
*   `displayOrder` reads `MoveMode`'s preview through a read-only signal, and `movingId`
    (wj-grid.ts:434–437) reads `MoveMode`'s column id, until stage 7 moves the preview to
    `ColumnModel` (`TODO(stage 7)`).
*   The column-removed effect reads the column of the current gesture through `columnId()`.
*   `gesture` leaves the context. Split `core/contracts/gesture.ts` as in the file map, then
    delete it.
*   Context: + `gestures` / − `gesture`.
*   Files changed: the new files of stage 5, `grid/wj-grid.ts`, `grid/grid-context.ts`,
    `features/resizing/column-resizing.ts`, `features/reordering/move-mode.ts`,
    `features/reordering/column-drag.ts`, `features/header-menu/header-menu-state.ts`,
    `features/tooltip/cell-tooltip.ts`, `features/focus/grid-focus.ts`, the specs of
    `GridFocus` and `CellTooltip` (their context stubs), and the READMEs of `src/`, `core/`,
    `grid/` and `header-menu/`.
*   Departures and details (#408):
    *   `ColumnResizing` keeps one private signal for both phases (press, resize mode). On a
        click on a handle, `onHandleUp` detaches the press without clearing the signal, and
        resize mode replaces it, so the owner stays active across that step.
    *   `GestureList` takes the component's `Injector` for its dev-mode effect. Both dev-mode
        checks throw with `wj-grid:` messages.
    *   `GestureOwnerBase` keeps the parameters of `onPointerDownElsewhere` and `onFocusLeft`
        so owners can override them; two `eslint-disable-next-line` comments allow the unused
        names.
    *   `context.endGesture` stays, now calling `gestures.endGesture(how)`; the component's
        own `endGesture` method is removed.
    *   The component registers the owners in the order resizing, drag, move mode, at the start
        of its constructor. Its pointer-down handler calls `gate.clear()` again when the current
        owner placed nothing; the gate was already cleared at the start of the press, so this
        changes nothing.
    *   The API report does not change.
*   Specs: `grid/gestures.spec.ts` (idle, current, `endGesture`, tooltip suppression, default
    hooks, the dev-mode throws and warning). A `GridFocus` spec checks that focus leaving is
    handed to the running gesture after a microtask.

**Stage 6: keyboard router.**

*   Create `grid/key-router.ts`. `onKeydown` in `grid/wj-grid.ts` becomes one call to
    `router.route(event)`.
*   `onKey` is added on `HeaderMenuState` (menu key), `ColumnResizing` (Ctrl/Cmd+Enter, in the
    same method as its gesture keys) and `GridFocus` (Enter/F2, `nextCell`).
*   `HeaderMenuState.onKey` imports `isMenuKey` from `./menu-key`.
*   Remove: the temporary `onKeydown` call from stage 5.
*   The sort handler is `grid/sort-key-handler.ts` (`TODO(stage 7)`), built as
    `new SortKeyHandler({ headerAt: (col) => this.resolved()[col], active: this.focus.active,
    sort: (id, additive) => this.sortFromHeader(id, additive) })`.
*   `key-router.spec.ts` checks the order against the keyboard contract table.
*   Context: none / none.
*   Files changed: `grid/key-router.ts`, `key-router.spec.ts`, `grid/sort-key-handler.ts`,
    `features/header-menu/menu-key.ts`, `grid/wj-grid.ts`,
    `features/header-menu/header-menu-state.ts`, `features/resizing/column-resizing.ts`,
    `features/focus/grid-focus.ts`; also `grid/grid-context.ts`, the specs below and the READMEs
    of `src/`, `grid/` and `header-menu/`.
*   Departures and details (#409):
    *   Context: + `state`, `pageRows` / − none, not none / none. `GridFocus.onKey` needs the
        row count only when rows are shown, and the page size; both are members of `FocusPort`
        (step 8). `pageRows` is a function the component builds from `viewportHeight`,
        `headerHeight`, `rowHeight` and `rootFontSize` (`TODO(stage 9)`: `ViewMetrics`). The
        row count is `rowKeys().length`, which equals `items().length`.
    *   `KeyRouter` takes its handlers by name (`headerMenu`, `resizing`, `sorting`, `focus`)
        and builds the literal list `[headerMenu, resizing, sorting, focus]` in its constructor.
        `focus` also gives `active()` and `onInteractionKey`; `gestures` gives `current()`.
    *   `ColumnResizing.onKey` takes Ctrl/Cmd+Enter only while it has no gesture. The other
        owners need no change: a gesture owner is asked at level 1 only while its gesture
        runs.
    *   The host listener still calls the protected `onKeydown`, now one line, so the API
        report does not change.
*   Specs: `grid/key-router.spec.ts` (the four guards, both exclusive levels, the widget target,
    the handler order, the first `'stop'` ending routing, no `preventDefault()` from the
    router), `grid/sort-key-handler.spec.ts` and `features/header-menu/menu-key.spec.ts`.

**Stage 7: column, row and sort models.**

*   Create `grid/column-model.ts`, `grid/row-model.ts`, `features/sorting/grid-sorting.ts` and
    `grid/dev-warnings.ts`. Move the column, sort and layout `computed`s (about 330 lines) out of
    `grid/wj-grid.ts` with their `equal` functions unchanged. `chooserAvailable` and
    `alwaysShown` move into `ColumnModel`.
*   Move the width draft out of `ColumnResizing` into `ColumnModel` (`setDraft`, `clearDraft`), and
    the move preview out of `MoveMode` (`previewMove`, `clearPreview`). After this stage
    `ColumnModel` reads no feature.
*   Every write to `order`, `visibility`, `pinning` and `widths` outside `ColumnModel` becomes a
    command call, as in "Column model commands".
*   The column-removed effect stays in `grid/wj-grid.ts`, registered before the menu-close
    effect. Its defensive branch for a width draft with no gesture calls
    `ColumnResizing.finishResize()`, with a comment saying it is not expected.
*   Delete `grid/sort-key-handler.ts`; `GridSorting.onKey` takes its place in the router list.
*   Remove: `displayOrder` and `movingId` reading `MoveMode` (stage 5); `sort-key-handler.ts`
    (stage 6).
*   Where each `computed` and helper of `grid/wj-grid.ts` goes (every `computed` at
    wj-grid.ts:390–711 and every module helper at wj-grid.ts:70–156):

    | Today | Target |
    | :--- | :--- |
    | `widthRem`, `alwaysShown`, `chooserAvailable`, `hiddenIds`, `effectiveIds`, `displayOrder`, `chosenSides`, `shownColumns`, `resolved`, `sortableIds`, `anySortable`, `anyResizable`, `layout`, `pinLayout`, `tableMinWidth`; `pinnedWidth()`; `resizedWidth`, `currentWidth` (from `ColumnResizing`) | `ColumnModel` |
    | `source`, `sortKeys`, `compareText`, `sortColumns`, `items`, `keys`, `sortState`, `secondaryKeys`, `range` | `RowModel` |
    | `rowHeight`, `headerHeight`, `rendered`, `headers`, `anyMenu`, `state` | the component until stage 9, then `GridView` (`state` stays in the component) |
    | `movingId` | `ColumnModel` (from the move preview) |
    | `sameLayout`, `ColumnLayout`, `HIDDEN_SEPARATOR` | `grid/column-model.ts` |
    | `sortSignature`, `OVERSCAN` | `grid/row-model.ts` |
    | `ROW_HEIGHT`, `HEADER_MIN_HEIGHT`, `HeaderView`, `RenderedRow`, `justifyOf` | `grid/grid-view.ts` in stage 9; `ROW_HEIGHT` is exported for `RowModel` |
    | `isMenuKey` | `features/header-menu/menu-key.ts` in stage 6 |

*   Context: + `columnModel`, `rowModel`, `sorting` / − `order`, `visibility`, `widths`,
    `pinning`, `resolved`, `effectiveIds`, `displayOrder`, `chosenSides`, `pinLayout`,
    `alwaysShown`, `chooserAvailable`, `widthRem`, `pinnedWidth`, `headerOf`, `sortState`,
    `sortSentence`, `sortFromMenu`.
*   Files changed: the new files of stage 7, `grid/wj-grid.ts`, `grid/wj-grid.html`, the
    `host` metadata (`[class.wj-grid-dragging]` reads `columnModel.draft()`),
    `grid/grid-context.ts`, and every feature file that writes the four models.
*   Departures and details (#410):
    *   `currentWidth` stays in `ColumnResizing`: it measures the header cell in the DOM,
        which a model must not do. It reads `columnModel.resizedWidth` first.
    *   `RowModel` takes `rowHeight` (rem) as a signal from the component instead of the
        density and an exported `ROW_HEIGHT` (`TODO(stage 9)`: `GridView` owns it). It also
        takes the grid's id as `idPrefix`, for the ids of the secondary sort keys.
    *   `GridSorting` takes the `sort` model and a `SortingDeps` interface (`resolved`,
        `sortableIds`, `headerOf`, `sortKeys`, `sortState`, `intl`, `announcer`,
        `active`), so it imports nothing from `grid/`.
    *   `MoveMode` keeps the column in move mode in a private signal; the target is
        `ColumnModel.preview()`, and `moveMode` combines the two.
    *   `resetColumns` writes each model only when it has entries, and `resetWidth` /
        `resetAllWidths` write only when an entry goes, so the model outputs emit as before.
    *   The column-removed effect: with a gesture, a missing column cancels it; without one, a
        width draft of a missing column calls `finishResize()`.
    *   API report: the protected template members `anyResizable`, `anySortable`, `items`,
        `layout`, `movingId`, `pinLayout`, `resolved`, `secondaryKeys`, `sortKeys`,
        `sortState` and `tableMinWidth` go; `columnModel` and `rowModel` come in.
*   Specs: `grid/column-model.spec.ts` (hiding by width and visibility, equal-by-value
    `resolved`, the commands and their no-op cases, the width draft, the move preview,
    `headerOf`), `grid/row-model.spec.ts` (input order, rows as a signal, collation,
    effective keys compared by value, `sortState`, `secondaryKeys`, `range`) and
    `features/sorting/grid-sorting.spec.ts` (the cases of the removed `sort-key-handler.spec.ts`,
    header and menu sorts with their announcements, `sortSentence`).

**Stage 8: menu contributors.**

*   Create `core/contracts/menu-contributor.ts`, the five item builders and
    `features/pinning/column-pinning.ts`.
*   `GridSorting`, `ColumnResizing`, `ColumnPinning`, `MoveMode` and `ColumnChooserState`
    implement `MenuContributor`, with the groups and `offersItems` of "Header menu items".
*   `HeaderMenuState` takes the contributor list, computes `hasMenu`, and loses the
    `runMenuCommand` switch and `columnHasMenu`. `WjGridHeaderMenu` renders `MenuItem`
    generically, with the caption kind, and emits `{ contributor, id }`.
*   Delete `header-menu/menu-item.ts` and its spec once the builder specs cover every case.
    `features/header-menu/wj-grid-header-menu.spec.ts` replaces `MenuItemId` with string ids. It
    is a unit spec, not one of the frozen DOM specs.
*   Context: + `pinningFeature` / − none.
*   Files changed: the new files of stage 8, the five contributor classes,
    `features/header-menu/header-menu-state.ts`, `features/header-menu/wj-grid-header-menu.*`
    (`menuCaption` is replaced by the caption item; the `(runMenuCommand)` output becomes
    `{ contributor, id }`), `grid/wj-grid.ts`, `grid/wj-grid.html`, `grid/grid-context.ts`.
*   Departures and details (#411):
    *   Context: no `pinningFeature` member. Nothing reads `ColumnPinning` through the
        context, so `WjGrid` keeps it as a private field and hands it to `HeaderMenuState`
        only; `grid/grid-context.ts` does not change.
    *   `items` and `menuItemsOf` are gated on `hasMenu`: a column with no contributor
        offering items has no item at all. Before, the pin items alone kept an open menu
        open when its column stopped being sortable, resizable and hideable; now that menu
        closes onto the header, as the frozen spec for a column that stops resizing expects.
    *   Item DOM ids carry the contributor index (`<prefix>-<contributor>-<id>`), and the
        caption is the sort contributor's `sort-caption` item instead of the `-key` element.
        No frozen spec reads the ids. The caption still describes only the sort radios.
    *   `MenuChoice` lives in `wj-grid-header-menu.ts`, next to the output that emits it.
    *   `data-index` is an index of the flattened entries, captions included; Enter maps the
        focused item to it, as a click does.
    *   API report: only the doc comment of the protected `menu` member changes.

**Stage 9: ports, view, and `GridContext` deleted.**

*   Create `core/contracts/view-metrics.ts` and `grid/grid-view.ts`. Move `rendered`, `headers`,
    `anyMenu`, `headerHeight` and `pageRows` out of `grid/wj-grid.ts`. `GridFocus` reads
    `pageRows` through `ViewMetrics`.
*   Create the `*-port.ts` files and the command interfaces in `core/contracts/`, with the
    members of "Port contents" as the starting point. Each port is checked against the members
    the class reads after stages 2–8, and the PR lists the differences. Each feature
    constructor takes its port.
*   Create `grid/late-bound.ts` for the late-bound points of the construction block.
*   Remove: the `rowKeys` context member (stage 3), with the rest of `GridContext`.
*   `grid/wj-grid.ts` replaces `contextOf` and its lazy getters with the construction block of
    "Ports and construction order".
*   Delete `grid/grid-context.ts`. Turn `no-restricted-imports` to `error`.
*   Remove: the `no-restricted-imports` override in `client/lint-staged.config.js` (stage 1).
*   `grid/ports.spec.ts` holds one `it('<Port> holds no writable signal', …)` per port, each
    calling `expectTypeOf<XPort>().toExtend<NoWritable<XPort>>()` (Vitest). The helper type is
    recursive:

    ```ts
    type NoWritable<P> = {
      [K in keyof P]: P[K] extends WritableSignal<unknown> ? never
        : P[K] extends (...args: never[]) => unknown ? P[K]
        : P[K] extends object ? NoWritable<P[K]> : P[K];
    };
    ```

    `ModelSignal` extends `WritableSignal`, so this one check covers both. `ng test wj-grid`
    compiles the specs with the Angular compiler and fails on a type error, so a failing
    assertion fails `ng test`; no separate `tsc` step is needed.

*   Departures and details (#412):
    *   Ports are grouped, not flat: a feature reads `port.columnModel.resolved()`,
        `port.focus.activate(…)`, `port.gestures.endGesture(…)`, so the feature code kept the
        member names it had on the context. Each group is a `Pick` of an owner's interface,
        and the component passes the owner itself.
    *   `core/contracts/column-commands.ts` holds `ColumnReads<T>` besides `ColumnCommands`:
        the reads a port picks from `ColumnModel`. `WidthDraft` and `MovePreview` move there.
        `ActivateOptions` moves to `focus-commands.ts`.
    *   `GestureCommands` holds `current`, `busy` and `tooltipSuppressed` besides
        `endGesture`: the focus and the tooltip read them.
    *   `intl` and `announcer` are passed as `Pick<WjGridIntl, 'texts'>` and
        `Pick<GridAnnouncer, …>`, not as `texts` and `announce` members: the announcer's
        `announcement` is a public `WritableSignal`, which the `Pick` leaves out.
    *   `HeaderMenuState` keeps the contributor list as its second constructor argument, and
        `GridSorting` keeps the `sort` model as its first: they are not reads, they are what
        the class owns or runs.
    *   Members that differ from "Port contents", each read by the class after stages 2–8:
        `FocusPort` has `rowKeys`, `state` and `activeAt`; `ResizingPort` has `columns`,
        `resizedWidth` and `headerOf`; `MoveModePort` and `ColumnDragPort` have
        `reorderColumns`; `MoveModePort` has `preview`; `ColumnDragPort` has
        `moving.placeOf`; `ColumnChooserPort` has `columns` and `alwaysShown`.
    *   `MenuStatus` reaches the tooltip, resizing and the chooser through adapters that read
        the `LateBound` on each call (`isOpen: () => menuStatus.get().isOpen()`), so a port
        never holds the holder itself. `GridFocus` reads `pageRows` the same way.
    *   `rowHeight` stays in the component, as an input of `RowModel` and `GridView`. The
        template keeps `anyMenu`, `headerHeight`, `rendered` and `headers` as protected
        aliases of the `GridView` signals, so the template does not change.
    *   `ports.spec.ts` also checks that `NoWritable` rejects a nested `WritableSignal`, so
        the nine checks cannot pass vacuously.
    *   API report: only the order of the inferred `state` union changes (`"empty"` first), as
        `state` is now read by the `GridFocus` port before the template.

**Stage 10: documentation.**

*   `src/README.md` follows the package README's sections: System Overview, Subdirectories &
    System Boundaries, Global Invariants, Global Side Effects, System Verification. It covers the
    layers and the lint rule, the ownership table, the event flows (pointer, click, key, focus in
    and out, host resize, render, scroll), the keyboard map per mode (from the keyboard contract
    table), the construction
    order, a glossary, and "how to add a key, a gesture, a menu item".
*   The glossary defines at least: widget parking, interaction mode, open cell, last focused,
    `moved`, `RESERVED`, exclusive level, late-bound point, the demo grid
    (`client/projects/rota/src/app/dev/patterns/`, the page used for manual checks), the large-row scroll check.
*   `core/README.md`, `grid/README.md`, and one `features/<name>/README.md` per feature folder,
    with the sections Overview, Interface, Invariants, Side Effects, Verification: the feature's
    port, what it owns, and the "behaviour that must not move" items it holds.
*   `README.md` (package): consumer-facing usage and the subdirectory list.
*   Rota design references are replaced by the reasoning they point to, in comments and in the
    `describe(`/`it(` titles of every file, the DOM specs included (89 titles in 20 spec files
    today). The check is the stage 10 reference grep in the Verification Plan. Every `TODO(stage N)` is gone.
*   `docs/analysis/10-wj-grid.md` (Rota) gets an Architecture section that links
    `src/README.md`. That file is a draft, so the implementer asks the author before changing
    it.

### Verification Plan

**Every stage**, before the PR:

*   `(client/)` `ng test wj-grid`, `ng lint wj-grid` and `npm run build:grid` pass.
*   **Frozen DOM specs.** From stage 1 on, `(client/projects/wj-grid/)`
    `git diff -M --name-status develop -- src/` lists
    each of the 11 DOM specs as `R` (renamed) or unchanged. `git diff -M -U0 develop -- src/`,
    read for those 11 files, shows only `import` lines (stage 10: also `describe(`/`it(`
    titles). Any other line fails the stage.
*   **API.** `(client/)` `npm run api:grid` regenerates `etc/wj-grid.api.md`. Warning lines are
    not written to the report (`ae-forgotten-export` off), so non-exported internal types do not
    change it. The diff is empty, except
    lines for `protected` members of `WjGrid` that the template binds; the PR lists each such
    line. Any other change fails the stage.
*   `(client/)` `npm run lint && npm test`: Rota still compiles and its tests pass against the
    grid through the path alias.

**Per stage:**

| Stage | Check | Expected |
| :--- | :--- | :--- |
| 0 | coverage report attached to the issue; new specs on unchanged code | all new specs pass; `.api.md` committed |
| 1 | `git log --follow` on a moved file; `ng lint wj-grid` | history follows; the only warnings are imports of `grid-context.ts`; each block reports its deliberate bad import |
| 2 | `cell-tooltip.spec.ts`, `can-hide.spec.ts` | pass; no write to `menuColumn` outside `HeaderMenuState` (grep) |
| 3, 4 | manual keyboard-only pass on the demo grid: Tab in and out, Enter/F2 into a cell, Escape out, menu and chooser return focus | same as on `develop` |
| 5 | `gestures.spec.ts`; manual: start a resize, open the chooser; start a drag, press Escape | pass; same as on `develop` |
| 6 | `key-router.spec.ts` against the keyboard contract table; manual NVDA pass of move mode and resize mode | pass; same announcements as on `develop` |
| 7 | large-row scroll check: on the demo grid with the 50 000-row set, `GridMeasure.scrollFrames`, three runs on `develop` and three on the branch, same browser and window size | the branch's median count of dropped frames is not higher than `develop`'s; the six results are in the PR |
| 8 | menu on a column with every item; a column whose only menu items are Move column or the Pin items | same order, separators, disabled and radio items as on `develop`; no menu for the second |
| 9 | `ng lint wj-grid`; `late-bound.spec.ts`; `ng test wj-grid`; `wc -l src/grid/wj-grid.ts` | rule at `error` with no violations; `ng test wj-grid` passes, and adding a `WritableSignal` member to one port makes it fail with a type error (output shown in the PR, change not committed); at most 800 |
| 10 | the stage 10 reference grep below | no output |

Stage 10 reference grep, run from `client/projects/wj-grid/`:

```sh
grep -rnEI --include='*.ts' --include='*.html' --include='*.md' \
  'docs/designs|#[0-9]+\b|\bD[0-9]+\b|§|TODO\(stage' src/
```

SCSS files are left out because hex colours match `#[0-9]+`; their comments are read by hand.

**Done criteria (whole refactor):** `grid/wj-grid.ts` has at most 800 lines; `GridContext`
deleted; the import rule at `error` with no violations; no port with a `WritableSignal` or
`ModelSignal` member; the API Extractor report unchanged except the listed protected members;
the 11 DOM specs unchanged in assertions and test logic, and passing.

--------------------------------------------------------------------------------

*Drafted with EGM*
