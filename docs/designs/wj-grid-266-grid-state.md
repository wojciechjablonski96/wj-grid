# wj-grid #266: grid state save and restore

- **Author:** Wojciech Jablonski
- **Status:** Accepted
- **Date:** 2026-12-03
- **Issue:** [#266](https://github.com/wojciechjablonski96/wj-grid/issues/266)
- **Builds on:** [#260 sorting](./wj-grid-260-sorting.md),
  [#261 resizing](./wj-grid-261-resizing.md),
  [#262 column reorder](./wj-grid-262-column-reorder.md),
  [#263 pinning](./wj-grid-263-column-pinning.md),
  [#264 column groups](./wj-grid-264-column-groups.md)
- **Related designs:** [#402 internal architecture](./wj-grid-402-internal-architecture.md)
- **Library rules:** [ADR-0007](../analysis/adr/0007-grid-library.md),
  [`CODING_STANDARDS.md`](../../projects/wj-grid/CODING_STANDARDS.md)

---

## Overview

Each column feature keeps its own two-way model: `sort`, `widths`, `order`, `visibility`,
`pinning` and `openColumnGroups`. An app that wants a view to survive a reload binds all six,
listens to six change events and saves six values. The analysis (`10-wj-grid.md`, "Grid state is
data", "Per-feature models") asks for one serialisable `WjGridState` that composes these models
rather than replacing them.

This design adds:

- **`WjGridState`**, a plain object with one optional field per model, safe to store as JSON;
- **`initialState`**, an input read once, before the first render, so a saved view is shown
  without first showing the declared one;
- **`stateChange`**, an output emitted once per user action that changed the state;
- **`getState()`** and **`setState(state)`** on `WjGridApi`, to read and restore the state at
  any time (a "Saved views" menu, a "Reset view" button).

The per-feature models do not change: an app may keep binding them, and `WjGridState` is a
second way in, built on them.

The behaviour follows the saved state of existing data grids (an initial state read once, a get and
a set call, an event after changes), used as a reference for behaviour only. No code, text or option names come
from another grid.

### Delivery

| PR | Content | Visible change |
| :--- | :--- | :--- |
| 0 | This design | none |
| 1 | `WjGridState`, its sanitising, `initialState`, `stateChange`, `getState`, `setState`, docs and the demo on `/dev/patterns` | save and restore a view |

### Terms

- **Model:** one of the six two-way inputs above.
- **State field:** the member of `WjGridState` that carries one model's value, with the model's
  name and type.
- **User action:** what the user does with the pointer or the keyboard that the grid answers by
  writing models: a sort, a confirmed resize or move, a menu item, a chooser change, a group
  toggle.

## The Problem

- **Six bindings to save one view.** Saving a view means binding six models and six change
  events, and the list grows with filters (phase 3) and grouping.
- **No single moment to save.** One action can write two models (Reset columns writes `order`
  and `visibility`, #262 D12): an app saving on each change event saves twice.
- **No restore in one step.** A "Saved views" menu must set six signals; it cannot hand the grid
  one object.
- **Saved data is not checked.** Models come from storage the app does not control (an old
  version, a hand-edited value). A wrong type today ends inside the grid's layout code.

## Goals

- One object to read, save and restore every model, now and when later phases add models.
- A saved view restored at load without a flash of the declared view.
- One save per user action.
- Saved data checked on the way in: what is malformed is dropped with a warning in development,
  never thrown.
- No change for an app that binds the models.

## Non-Goals

- **Storage.** The app chooses where and when to save (local storage, a server, the URL). The
  grid never touches storage.
- **Widths per breakpoint** (#261 D14). An app that wants different widths on a phone keeps two
  states and passes the one that fits; the grid stores one.
- **Scroll position, focus, the open menu or chooser.** They belong to a session, not to a view.
- **A version number.** Every field is optional and keyed by stable ids, so an older saved state
  still restores; a later field is added as optional. If a field ever changes meaning, it gets a
  new name.
- **Column presets by name** (#307). The state stores values, not preset names.

## Decisions

- **D1. `WjGridState` composes the models, field by field.** Its fields are `sort`, `widths`,
  `order`, `visibility`, `pinning` and `openColumnGroups`, each optional and with its model's
  type. It is plain data: no class, no functions, no `Map`. Filters (phase 3) add a field.
- **D2. `getState()` returns every field.** It returns a fresh object with all six fields, each
  the model's current value (an empty value included), so the saved object is complete and a
  restore gives back exactly that view.
- **D3. `setState(state)` replaces the whole view.** Every model is written: from its field when
  present, else with its empty value (`[]` or `{}`). A partial state such as `{ sort }` therefore
  also resets widths, order and the rest: restoring a view never keeps pieces of the one before.
  A model whose value would not change is not written, so it emits no change event.
- **D4. `initialState` is read once, before the first render.** In `ngOnInit` the grid writes
  each field present in it to its model; absent fields leave the model as bound. Later changes
  to `initialState` are ignored, with a warning in development. When a field overwrites a bound
  model that is not empty, the field wins and development gets a warning ("bind either the model
  or the `initialState` field"). Its model writes emit the models' change events, so two-way
  bindings stay in step, but not `stateChange`.
- **D5. `stateChange` is emitted once per user action.** The grid writes models in two owners
  (`ColumnModel` and `GridSorting`). A write from a user action schedules one emission in a
  microtask; more writes in the same task join it. The value is `getState()`. Writes from
  `setState`, `initialState` or the app's bindings never emit it: the app already knows.
- **D6. Saved data is sanitised.** `setState` and `initialState` pass the state through one pure
  function, `sanitizeState(value: unknown)`, that keeps what has the right shape and drops the
  rest:
  - a field that is not of its type (an array, an object) is dropped whole;
  - `sort`: entries with a string `columnId` and a direction `'asc'` or `'desc'`, the first per
    column;
  - `order`: strings, the first of each;
  - `widths`: finite numbers above zero;
  - `visibility`, `openColumnGroups`: booleans;
  - `pinning`: `'start'`, `'end'` or `'none'`.

  Unknown ids are kept, as each model keeps them (#262): a column the app removed today may come
  back. Development gets one warning per call that names the dropped fields and entries; the
  call goes on with what is left. Widths are not clamped here: `minWidth` and `maxWidth` apply as
  they do to a bound `widths` (#261).
- **D7. `setState` ends what is in progress.** As `openColumnChooser` does, it ends a resize, a
  move, or a drag in progress first, cancelling it and writing nothing; then it writes the
  models. An open menu or chooser follows its existing rules: the menu closes when its column or
  group is no longer shown, the chooser's rows follow the new models.
- **D8. Focus and announcements.** `setState` keeps the active cell when its column is still
  shown; otherwise the existing rule for a column that goes applies (#262). The grid announces
  nothing: the app knows what it restored and names it ("View Weekly restored") in its own
  words and language.
- **D9. Calls after destroy do nothing**, as `openColumnChooser` already does; `getState()` then
  returns the last state.

## Critical User Journeys (CUJs)

### CUJ 1: A view survives a reload

The app reads the saved state from storage, binds `[initialState]="saved"` and
`(stateChange)="save($event)"`. The user sorts by Amount and narrows Name. After a reload the
grid shows the sorted, narrowed view on its first paint.

### CUJ 2: Saved views from the keyboard

A "Views" menu outside the grid lists "Default" and "Weekly". The user picks Weekly with the
keyboard; the app calls `api.setState(weekly)` and announces "Weekly view". Focus stays in the
menu's trigger; Tab goes back to the grid's active cell, which is still on the same row and
column, or on the nearest shown column when Weekly hides it.

### CUJ 3: A restore during a resize

The user is resizing Name with the keyboard (resize mode) when a restore arrives (another tab
synced the view). The resize is cancelled without a write, the restored widths apply, focus stays
on the Name header, and the next arrow moves focus, not the width.

### CUJ 4: Old or broken saved data

The stored state holds `widths: { name: "12" }` and `pinning: { amount: "left" }` from a hand
edit. The grid drops both entries, warns once in development, and shows the rest of the view.
Production gets no error.

## Technical Plan (Architecture)

### 1. `WjGridState` (`core/model/wj-grid-state.ts`)

```ts
export interface WjGridState {
  readonly sort?: readonly WjGridSortKey[];
  readonly widths?: Readonly<Record<string, number>>;
  readonly order?: readonly string[];
  readonly visibility?: Readonly<Record<string, boolean>>;
  readonly pinning?: Readonly<Record<string, WjGridPin>>;
  readonly openColumnGroups?: Readonly<Record<string, boolean>>;
}
```

Exported from `public-api.ts`, with TSDoc: the fields, JSON storage, ids as the contract, and the
breakpoint note of the Non-Goals.

### 2. `sanitizeState` (`core/logic/grid-state.ts`)

A pure function `sanitizeState(value: unknown): { state: WjGridState; dropped: string[] }`,
`dropped` listing what was removed (`'widths.name'`, `'pinning'`) for the warning. One helper per
field shape (list of strings, record of booleans, record of numbers, record of sides, sort keys).
Internal, not exported.

### 3. `GridState` (`grid/grid-state.ts`)

An owner built before `ColumnModel` and `GridSorting`, with the six models as its port. It
holds:

- `read(): WjGridState`, a fresh object (D2);
- `restore(value)` for `setState`: writes each model that changes, from the field or with the
  empty value (D3);
- `restoreInitial(value)` for `initialState`: writes only the fields it holds (D4);
- `written()`: called by `ColumnModel` and `GridSorting` after each write; it schedules one
  `queueMicrotask` that emits `stateChange` with `read()` (D5). The restores write the models
  themselves, not through those owners, so they never call it and need no flag.

`ColumnModel` and `GridSorting` get a `written` callback in their ports and call it after each
`set` or `update` of a model. No `effect` watches the models: an effect cannot tell a user write
from an app binding.

### 4. `WjGrid`

- `initialState = input<WjGridState>()`, applied in `ngOnInit` through `sanitizeState` and
  `restore(state, false)`, with the D4 warnings (`dev-warnings.ts`).
- `stateChange = output<WjGridState>()`.
- `WjGridApi` gains `getState(): WjGridState` and `setState(state: WjGridState): void`; `setState`
  ends the gestures (`GestureList`), as `openColumnChooser` does, then sanitises and restores
  (D6, D7).

### 5. Interaction with other features

| Feature | Effect |
| :--- | :--- |
| #260 sorting | `sort` field; ineffective keys (an unsortable or unknown column) kept, as in the model. |
| #261 resizing | `widths` field; clamped at layout, not at restore. |
| #262 reorder, chooser | `order` and `visibility` fields; Reset columns emits `stateChange` once. |
| #263 pinning | `pinning` field; a restored side that would pause pinning pauses it, as a bound value does. |
| #264 groups | `openColumnGroups` field; `initiallyOpen` still applies where the field has no entry. |
| #447 kept groups | A restored `order` that splits a kept group is shown gathered, as a bound one is. |

## Risks

- **Model writes in `ngOnInit`.** `initialState` writes models during the parent's change
  detection. The models are signals, so Angular re-checks the parent; a spec with a two-way bound
  host checks there is no `ExpressionChangedAfterItHasBeenChecked` error.
- **A microtask is late for a synchronous test.** Specs await a microtask (`await
  Promise.resolve()`) before reading the emitted state.
- **A forgotten `written()` call** in a future writer would skip `stateChange`. The README of the
  grid lists the rule: every model write goes through `ColumnModel` or `GridSorting`, which call
  it; a spec per writer checks the emission.

## Alternatives Considered

- **A two-way `state` model replacing the six models.** One input, one event. Rejected by author:
  it breaks every app that binds the models today, and two-way state with six sources of change
  needs its own merge rules. The analysis already decided to compose, not replace.
- **A two-way `state` model beside the six.** Rejected by author: two inputs could set the same
  value, and keeping them in step needs effects that write models, which the library avoids.
- **`stateChange` from an `effect` over the models.** Rejected by author: it fires for the app's
  own bindings and for `setState`, which causes save loops, and it fires after render, not after
  the action.
- **Restore only through `setState` after `apiReady`.** Rejected by author: `apiReady` comes
  after the first render, so a reload would show the declared view for one frame.
- **A `version` field.** Rejected by author: optional fields keyed by ids already restore old
  states, and a version alone would not tell the grid how to migrate.

## Detailed Implementation Plan

### PR 1: save and restore

- `core/model/wj-grid-state.ts` (new): `WjGridState` with TSDoc and an example.
- `core/logic/grid-state.ts` and `grid-state.spec.ts` (new): `sanitizeState` and its specs, one
  per field shape and per dropped case.
- `grid/grid-state.ts` and `grid-state.spec.ts` (new): the owner of § 3.
- `grid/column-model.ts`, `features/sorting/grid-sorting.ts`: the `written` callback after each
  model write.
- `grid/wj-grid.ts`: `initialState`, `stateChange`, `getState`, `setState`, the owner.
- `core/model/wj-grid-api.ts`: the two methods, with TSDoc.
- `grid/dev-warnings.ts` and spec: dropped entries, overwritten models, a changed
  `initialState`.
- `grid/wj-grid-state.spec.ts` (new): CUJ 1 to 4 on a real grid: first paint with the restored
  view, one emission per action (Reset columns included), no emission for `setState` or
  bindings, a restore during resize mode and move mode by keyboard, focus kept or moved.
- `public-api.ts`, `src/README.md`, `grid/README.md` (the `written()` rule), the API report.
- `/dev/patterns`: Save view, Restore view and Reset view buttons, the saved state kept in local
  storage and shown as JSON, an announcement after a restore.
- `docs/analysis/10-wj-grid.md`: phase 2 entry for #266 marked done, with a link to this design.

## Verification Plan

- Specs as above; full `ng test wj-grid`, lint, build and the API report.
- On `/dev/patterns` at 360, 840 and 1280 px, light and dark, 200 % font size: save, change,
  reload, restore, reset; keyboard only; with a screen reader, the app's announcement after a
  restore.
