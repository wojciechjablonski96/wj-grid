# wj-grid: readable methods by SonarSource and Angular Components rules (#430)

*   **Author:** Wojciech Jablonski
*   **Status:** Implemented (later split of `ColumnResizing`:
    [design 445](./wj-grid-445-split-column-resizing.md))
*   **Date:** 2026-11-28
*   **Issue:** [#430](https://github.com/wojciechjablonski96/rota/issues/430)
*   **Baseline:** commit `44e6d28` (branch `413-wj-grid-docs`); every line number below refers to it.

--------------------------------------------------------------------------------

## Overview

`wj-grid` (`client/projects/wj-grid`, published as `@wojciechjablonski/grid`) is the Angular data
grid library of Rota. Issues #402 to #413 reorganised its internals into layers (`core`,
`features`, `grid`) that talk through ports: small interfaces that each owner of state hands to
the code that needs it ([ADR-0007](../analysis/adr/0007-wj-ui-library.md)). `wj-ui`
(`client/projects/wj-ui`) is the other generic library of the repository; this change does not
touch it.

A spike on the library's production code (65 non-spec `.ts` files, 7,121 lines) measured what
the reorganisation left behind. At the SonarSource default thresholds, 4 functions fail. At a
stricter level, 14 functions exceed cognitive complexity 10, 10 functions are longer than 40
lines, 7 take 5 parameters and 2 nest 3 levels deep. Issue #430 lists 23 functions by hand with
the same defects: several jobs in one body and domain rules written as unnamed compound
conditions.

This change writes the rules down, enforces the measurable ones with ESLint in the library's own
config, and rewrites the functions on a closed checklist to meet them. It ships as one pull
request towards `develop`, with no change in behaviour and no change to the public API.

### Terms used in this document

*   **Resize mode**: the keyboard mode for changing a column's width. Ctrl+Enter (or Cmd+Enter) on
    a resizable header enters it; arrows change a draft width; Enter confirms, Escape cancels.
*   **Move mode**: the keyboard mode for moving a column. Arrows move a drop target among the
    shown columns of the same pin group; Enter confirms, Escape cancels.
*   **Open cell**: a cell in interaction mode (`GridFocus.openCell`), where Tab cycles the
    widgets inside the cell instead of leaving the grid. Enter or F2 opens a cell; Escape or F2
    closes it.
*   **Gating**: the check at the top of a key reducer that ignores a key carrying modifiers the
    mode does not accept, before the key's own row runs.
*   **Frozen DOM specs**: `src/grid/wj-grid*.spec.ts`. They drive the whole grid through the DOM.
    Since stage 10 of #413 (the last commit series of that issue, which removed design references
    from code and specs), their assertions are not edited; only titles and comments may change.
*   **Protected names**: the names the READMEs and the gesture contract cite, which this change
    never renames: every port member; the `GestureOwner` hooks in
    `src/core/contracts/gesture-owner.ts` (`busy`, `onKey`, `onPointerDownElsewhere`,
    `onHostResize`, `onFocusLeft`, `end`, `cancel`); `GridFocus.sync`;
    `ColumnResizing.onResizeKey`; `MoveMode.onMoveKey`; and `WjGridHeaderMenu.onKeydown`, which is
    `protected` and appears in the API report.

### Paths and commands

Paths are relative to `client/projects/wj-grid/` unless they start with `client/` or `docs/`.
Commands run from `client/`. `ng lint wj-grid` lints the library with its own
`eslint.config.js`; `npm run lint` runs `ng lint` for every project plus Stylelint, and is what
CI runs.

## The Problem

A reader who opens a key method of the grid today has to hold several concerns at once.

*   `applyResizeKey` (`src/core/logic/resize-width.ts:142`, 62 lines, cognitive complexity 23)
    decides what a key means (modifiers, held key, Shift+F10, right-to-left), computes the new
    width (step, clamp, limits) and builds the result through two closures, `stay` and `end`.
*   `GridFocus.sync` (`src/features/focus/grid-focus.ts:258`, complexity 16, depth 3) finds the
    target cell, closes a stale open cell, restores focus through three branches whose conditions
    combine three or four booleans each, and scrolls the cell into view. Comments inside the
    branches stand in for names the code does not have.
*   The `WjGrid` constructor (`src/grid/wj-grid.ts:490`, 79 lines) registers effects whose order
    matters, but nothing in the code says so. The reason is in `src/grid/README.md`: the effect
    that ends the gesture of a column that is no longer shown must run before the effect that
    closes that column's menu, so a gesture ends before the menu closes; `afterNextRender` and
    `onDestroy` callbacks also run in registration order.

The same idea is written in different ways in different places. "A modified key" is written
inline 22 times in 7 files, with five different meanings:

| Where | Today's check | Meaning |
| :--- | :--- | :--- |
| `applyResizeKey` arrows, Home, End | `ctrlKey \|\| metaKey \|\| altKey` | Ctrl, Meta or Alt (Shift allowed: bigger step) |
| `applyMoveKey` arrows, Home, End | `shiftKey \|\| ctrlKey \|\| metaKey \|\| altKey` | any modifier |
| `GridFocus.onKey`, Enter and F2 | `!ctrlKey && !metaKey && !altKey && !shiftKey` | no modifier at all |
| `GridFocus.onInteractionKey`, Tab; `GridSorting.onKey`; `WjGrid.onClick` | `!ctrlKey && !metaKey && !altKey` | no Ctrl, Meta or Alt |
| `ColumnResizing.onKey` entry; `GridFocus.onKey` Ctrl+Home | `ctrlKey \|\| metaKey` | Ctrl or Meta |

The resize and move reducers also repeat the same rules for held keys, `IGNORED` keys and
Shift+F10, and `column-order.ts` imports its key type from `resize-width.ts`.

Nothing stops new code from adding to this. The project's Sonar profile ("Sonar way core") does
not activate the cognitive complexity rule (S3776), and the library's ESLint config has no size
or complexity rule, so each review depends on what the reviewer happens to check.

## Goals

Each goal names the check that shows it is met.

*   **Measured rules from published vendor defaults.** ESLint fails `wj-grid` production code
    above the SonarSource defaults: cognitive complexity 15 (S3776), nesting depth 3, 7
    parameters, 200 lines per function. All rules at `error`, with no baseline file. *Checked by*
    `ng lint wj-grid` with zero errors and zero warnings.
*   **Written rules for what tools cannot measure.** `CODING_STANDARDS.md` at the package root,
    modelled on Angular Components' `CODING_STANDARDS.md`, with before/after examples from this
    library. *Checked by* the review.
*   **A closed checklist, worked through.** Every function in the checklist below is rewritten,
    or kept with a one-line reason in the pull request description. *Checked by* the checklist in
    the pull request.
*   **One meaning, one name.** Modifier checks go through `src/core/logic/key-modifiers.ts`; the
    rules resize and move mode share go through `src/core/logic/mode-keys.ts`. *Checked by* their
    unit specs and by `grep` finding no inline modifier read outside `key-modifiers.ts`,
    `KeyMods` construction and `event.shiftKey` used as a direction or step.
*   **No behaviour change.** *Checked by* the frozen DOM specs passing with no assertion changed,
    the existing unit specs passing with no assertion changed, `npm run api:grid` showing no diff,
    and one new spec pinning the order of the gesture-end and menu-close effects.
*   **Docs stay true.** *Checked by* the closed list of README edits below and a `grep` for every
    renamed or moved identifier.

## Non-Goals

*   Changing any behaviour: keyboard, pointer, focus, ARIA, announcements, rendering.
*   Changing the public API, adding a runtime dependency, or changing the layer import rules of
    ADR-0007.
*   Renaming a protected name (see Terms).
*   Changing assertions in the frozen DOM specs or in the existing unit specs. New cases may be
    added.
*   Making the specs themselves more readable (a follow-up issue).
*   Changing the Sonar quality profile of `rota-frontend`: the gate lives in the library's ESLint
    config (see Alternatives).
*   Applying the new ESLint rules to the Rota app or to `wj-ui`.
*   HTML templates and styles.
*   Functions outside the checklist. A defect found there during the rewrite goes to a follow-up
    issue, not into this pull request.
*   Editing `docs/analysis/10-wj-grid.md` (draft, cites no affected identifier) or the historical
    design documents in `docs/designs/`.

## Open Questions

None. The spike below answered how many functions each rule flags.

## Critical User Journeys (CUJs)

### CUJ 1: A maintainer reads a key handler

*   **Given**: the merged change, and a maintainer who has never seen `applyResizeKey`.
*   **When**: they open `src/core/logic/resize-width.ts` to find what Shift+ArrowRight does in
    resize mode.
*   **Then**: the arrow row of a flat `switch` calls one named helper, `steppedWidth`, whose body
    says Shift selects the bigger step. They find the answer without reading the Tab, Escape or
    Home rows.

### CUJ 2: A contributor adds code that breaks a rule

*   **Given**: a contributor writes a method with cognitive complexity 18 in `wj-grid`.
*   **When**: they commit, or CI runs `npm run lint`.
*   **Then**: the pre-commit hook and CI fail with `sonarjs/cognitive-complexity`, reporting the
    file, line and score. The hook runs a bare `eslint` from `client/`; ESLint `^10.14.0` looks up
    the flat config from each file's directory, so it loads `projects/wj-grid/eslint.config.js`
    for grid files, as it already does for the library's `no-restricted-imports` rule.
    `CODING_STANDARDS.md` tells them how to split the method. A disable directive left unused
    fails lint. Writing a disable on one line with a reason is a review convention, not a lint
    rule.

### CUJ 3: A reviewer checks that nothing changed

*   **Given**: the pull request.
*   **When**: the reviewer runs the Verification Plan.
*   **Then**: `git diff origin/develop -- 'projects/wj-grid/src/grid/wj-grid*.spec.ts'` shows only
    titles and comments, `npm run api:grid` shows no diff, and
    `src/grid/registration-order.spec.ts` passes, checking that the gesture-end effect runs
    before the menu-close effect.

## Technical Plan (Architecture)

### What the spike measured

ESLint with `eslint-plugin-sonarjs` 4.2.3 was run on the production code (specs and
`src/grid/testing/` excluded) at the baseline commit, at two levels:

| Rule | Closest SonarSource rule | Vendor default | Fails at default | Stricter level | Fails at stricter |
| :--- | :--- | ---: | ---: | ---: | ---: |
| `sonarjs/cognitive-complexity` | S3776 | 15 | 4 | 10 | 14 |
| `max-depth` (ESLint core) | S134 | 3 | 0 | 2 | 2 |
| `max-params` (ESLint core) | S107 | 7 | 0 | 4 | 7 |
| `max-lines-per-function` (ESLint core; blank lines and comments skipped) | S138 | 200 | 0 | 40 | 10 |

The ESLint core rules take their values from the SonarSource rules but do not count the same
way: `max-depth` counts nested blocks, S134 counts nested control-flow statements. The values
come from SonarSource; the counting comes from ESLint.

At the vendor defaults only four functions fail: `applyResizeKey` (23), `applyMoveKey` (17),
`GridFocus.sync` (16) and `WjGridHeaderMenu.onKeydown` (16). The stricter level is used once, to
build the checklist below; it is not a gate.

### The checklist

The checklist is the union of the functions that fail at the stricter level and the table in
issue #430. It is closed: no other function is rewritten. "Cog." is cognitive complexity.

| # | File (`src/…`) | Function | Measure | Action |
| ---: | :--- | :--- | :--- | :--- |
| 1 | `core/logic/resize-width.ts:142` | `applyResizeKey` | cog. 23, 62 lines | Rewrite as a key table (see "Shared key rules") |
| 2 | `core/logic/column-order.ts:174` | `applyMoveKey` | cog. 17, 54 lines | Rewrite as a key table |
| 3 | `features/focus/grid-focus.ts:258` | `GridFocus.sync` | cog. 16, depth 3 | Split: `closeStaleOpenCell`, `restoreFocus`, `revealPending…` |
| 4 | `features/header-menu/wj-grid-header-menu.ts:153` | `WjGridHeaderMenu.onKeydown` | cog. 16, 44 lines | Keep the four-step sequence; item moves into helpers |
| 5 | `core/logic/grid-navigation.ts:52` | `nextCell` | cog. 15, 45 lines | Split the reserved-key rule and the Ctrl jumps out of the `switch` |
| 6 | `core/logic/grid-navigation.ts:105` | `recoverFocus` | cog. 15 | Extract `recoveredRow` and `recoveredColumn` |
| 7 | `core/model/wj-grid-sort.ts:77` | `applySortCommand` | cog. 13 | Name the loop's conditions |
| 8 | `core/logic/sort-rows.ts:94` | `sortRows` comparator | cog. 12, depth 3 | Extract `compareByKey` and `compareEmpty` |
| 9 | `core/logic/sort-rows.ts:39` | `sortColumn` | 46 lines | Each `keyOf` becomes a named module function |
| 10 | `features/focus/grid-focus.ts:129` | `GridFocus.onInteractionKey` | cog. 13 | Split; uses `wrapIndex` |
| 11 | `features/focus/grid-focus.ts:154` | `GridFocus.onKey` | cog. 13 | Split |
| 12 | `features/focus/grid-focus.ts:196` | `GridFocus.onFocusIn` | cog. 13 | Split |
| 13 | `features/resizing/column-resizing.ts:68` | `ColumnResizing.onKey` | cog. 15 (#430) | Name the entry condition |
| 14 | `features/resizing/column-resizing.ts:183` | `ColumnResizing.onHandlePointerDown` | 51 lines | Split |
| 15 | `features/resizing/column-resizing.ts:404` | `ColumnResizing.onResizeKey` | cog. 11, 55 lines | Split the effect `switch` into one method per effect |
| 16 | `features/reordering/move-mode.ts:159` | `MoveMode.onMoveClick` | cog. 12 | Split |
| 17 | `features/reordering/column-drag.ts:117` | `ColumnDrag.startColumnPress` | 48 lines | Extract the guard and the capture |
| 18 | `grid/wj-grid.ts:490` | `WjGrid` constructor | 79 lines | Comment headers per registration, plus the order comment |
| 19 | `grid/wj-grid.ts:653` | `WjGrid.onClick` | cog. 13 (#430) | Split; uses the vocabulary |
| 20 | `grid/wj-grid.ts:627` | `WjGrid.onPointerDown` | side effect in a condition | Move the calls out of the `if` conditions |
| 21 | `grid/dev-warnings.ts:27` | `warnInDevMode` | 80 lines; widths effect cog. 11 | One function per check |
| 22 | `grid/grid-view.ts:123` | `headers` map arrow | cog. 17 (#430) | Extract `ariaSortOf` |
| 23 | `features/column-chooser/column-chooser-state.ts:46` | map arrow | cog. 11 (#430) | Extract `reasonOf` |
| 24 | `features/header-menu/menu-key.ts:5` | `isMenuKey` | cog. 11 (#430) | Use the vocabulary; keep the three-way rule |
| 25 | `features/sorting/grid-sorting.ts:28` | `GridSorting.onKey` | inline modifiers | Use the vocabulary |
| 26 | `core/logic/resolve-column.ts:38` | `resolveColumn` | cog. 11 (#430) | Keep: a flat object literal whose score comes from `??` defaults, one per line |
| 27 | `core/logic/column-order.ts:276`, `core/logic/grid-navigation.ts:142`, `core/logic/pin-layout.ts:136`, `core/logic/placement.ts:26` and `:46`, `core/logic/resize-width.ts:28`, `core/logic/visible-range.ts:11` | `edgeScrollStep`, `cellAt`, `wouldPause`, `placeTooltip`, `placeMenu`, `pointerWidth`, `visibleRange` | 5 parameters each | Keep: pure functions of independent numbers, under the limit of 7 |

### The two layers of rules

```text
            measured by tools                        judged by a reader
  ┌───────────────────────────────────┐   ┌──────────────────────────────────────┐
  │ projects/wj-grid/eslint.config.js │   │ projects/wj-grid/CODING_STANDARDS.md │
  │  cognitive complexity 15          │   │  one job per method                  │
  │  max-depth 3, max-params 7        │   │  named domain conditions             │
  │  max-lines-per-function 200       │   │  modifier vocabulary                 │
  │  off for specs and testing/       │   │  flat key tables allowed             │
  │  unused disables are errors       │   │  comments say why                    │
  └────────────────┬──────────────────┘   │  registration order never changes    │
                   │                      │  action names, is/has, no boolean    │
   pre-commit (lint-staged, 0 warnings)   │  "do something extra" parameters     │
   CI `npm run lint`                      └──────────────────┬───────────────────┘
                                                             │
                                                 pull request review
```

The rules live only in `eslint.config.js` of the library. The root `client/eslint.config.js` is
shared with the Rota app and `wj-ui`, so it is not touched. The guide adds to the client
conventions (`client/.claude/skills/client-conventions/`), which link to it.

### New shared code in `src/core/logic`

Three modules remove duplication. All are pure, have no Angular dependency, and get unit specs.

#### `key-modifiers.ts`: the modifier vocabulary

Each function is named by what it tests, not by what a caller wants. The parameter type is
`ModifierFlags`, an interface with only `shiftKey`, `ctrlKey`, `metaKey` and `altKey`, so a
`KeyboardEvent`, the `MouseEvent` of `onClick` and a plain object in a spec all fit.

| Function | True when | Callers |
| :--- | :--- | :--- |
| `isCtrlOrMeta(e)` | Ctrl or Meta | `ColumnResizing.onKey` entry, `GridFocus.onKey` Ctrl+Home, `WjGridHeaderMenu.onKeydown` step 1, `isMenuKey` |
| `hasCtrlMetaOrAlt(e)` | Ctrl, Meta or Alt | `applyResizeKey` gating, `GridFocus.onInteractionKey` Tab, `GridSorting.onKey`, `WjGrid.onClick` |
| `hasAnyModifier(e)` | Ctrl, Meta, Alt or Shift | `applyMoveKey` gating, `GridFocus.onKey` Enter and F2 |
| `isShiftF10(e)` | the key is F10 and Shift is held, whatever the other modifiers | `isIgnoredInModalMode` |

`isShiftF10` takes a `ModifierFlags` plus `key`. It does not replace `isMenuKey`, which tests
three keys with stricter modifier rules (Shift+F10 without Alt, Alt+ArrowDown without Shift,
ContextMenu with neither); `isMenuKey` keeps its rule and reads it through `isCtrlOrMeta`.

Two things stay as they are:

*   **`KeyMods`** (`grid-navigation.ts:36`, `{ ctrl, meta, shift, alt }`) stays the input of
    `nextCell`. `nextCell` is a pure function whose specs build `KeyMods` literals; changing its
    input to `ModifierFlags` would edit every one of those specs for no gain in reading.
*   **The header menu's sequence** (`WjGridHeaderMenu.onKeydown`): Ctrl, Meta or composing →
    return; Escape or Alt+ArrowUp → close; Tab → close without preventing the default; any other
    Alt → return; then the key table. These are four ordered rules, not one gate, so they stay
    four lines.

`event.shiftKey` read as a direction (`GridFocus.onInteractionKey`, Shift+Tab goes back) or as a
choice (`applyResizeKey` bigger step, `sortFromHeader` add to the sort) is not a modifier check
and stays inline.

#### `mode-keys.ts`: the rules resize and move mode share

It holds:

*   `ModeKey`: today's `ResizeKey` (`resize-width.ts:102`), renamed because both modes use it.
    It is not in the public API, so the rename is internal.
*   `IGNORED`: moved from `resize-width.ts`, unchanged: ArrowUp, ArrowDown, PageUp, PageDown,
    Space and F2.
*   `isIgnoredInModalMode(key)`: true when the key is in `IGNORED`, or is Shift+F10 with any
    other modifiers.

Enter, Escape and Tab stay inline in each reducer's `switch`, because the two reducers return
different result types (`ResizeKeyResult`, `MoveKeyResult`) and Escape builds a different value
in each. `column-order.ts` stops importing from `resize-width.ts`.

Both reducers keep today's order of checks, which this change states in a comment above each
`switch`:

1.  Arrows (ArrowLeft, ArrowRight). Gating applies: a key with modifiers the mode does not
    accept is ignored. A held arrow acts.
2.  `repeat`: any other held key is ignored.
3.  The mode's own keys. Gating applies to Home and End only. Resize mode: Home goes to the
    minimum width, End fits the content, Delete and Backspace reset. Move mode: Home and End go
    to the first or last place in the column's pin group, honouring right-to-left.
4.  Shared rows, inline: Alt+Enter passes the key on, Enter confirms, Escape cancels, Tab
    confirms and keeps the browser's default.
5.  `isIgnoredInModalMode(key)`: ignored.
6.  Anything else passes on without preventing the default.

Gating covers only arrows, Home and End, as today. Alt+Enter, Shift+F10 and Shift+Tab reach
their rows.

#### `wrap-index.ts`

`wrapIndex(index, length)` returns `(index + length) % length` for `index` from -1 to `length`:
a step of ±1 past either end wraps. With `length` 0 it returns -1, so `items[-1]?.focus()` stays
a no-op as today's `items[NaN]?.focus()` is. Callers: `GridFocus.onInteractionKey`
(`grid-focus.ts:142`) and `WjGridHeaderMenu.onKeydown` (`wj-grid-header-menu.ts:179`).

### How each kind of method is rewritten

*   **Key tables** (`applyResizeKey`, `applyMoveKey`, `nextCell`): gating first, then a flat
    `switch` with one line per key, each line calling a named helper when it needs more than a
    return. No lookup object whose only purpose is to lower the score.
*   **Mixed-job methods**: split into private methods of the same class, called in the same
    order, placed directly below their caller. The Detailed Implementation Plan names each helper
    in call order.
*   **Side effects inside conditions** (`WjGrid.onPointerDown`, `wj-grid.ts:632` and `:641`;
    the `ResizeObserver` callback in the constructor): the call moves to its own line with a
    named result, so the `if` only reads.
*   **The `WjGrid` constructor**: the registrations stay inline, in today's order, under one
    comment header per registration (bindings, after first render, on destroy, end gesture of a
    column no longer resolved, close menu of a column no longer resolved, sync focus after render,
    dev warnings). One comment above them says the order is fixed and why, and links
    `src/grid/README.md`. Extracting six one-call methods would add names without removing any
    mixed job, and would move `effect` calls away from the constructor's injection context.
*   **`warnInDevMode`**: one module-private function per check, called in today's order inside
    the same injection context. Warning texts, the shared `warned` set and its key formats do not
    change, because six spec files assert them.

### What protects the behaviour

| Invariant | Protection today | Added by this change |
| :--- | :--- | :--- |
| Keyboard, pointer, focus, ARIA behaviour | frozen DOM specs, for the attributes, announcements and focus moves they assert | none |
| Reducer outcomes per key | `resize-width.spec.ts:172-286`, `column-order.spec.ts:123-272` | held Home, End, Delete, Backspace cases, added before the rewrite |
| Public API | `npm run api:grid` (not in CI) | run in the Verification Plan |
| Focus microtask after `afterRenderEffect` | `grid-focus.spec.ts` | none |
| Gesture-end effect before menu-close effect | nothing | `registration-order.spec.ts` |
| Modifier vocabulary | DOM specs, indirectly | `key-modifiers.spec.ts` |
| Two dev warnings ("is not a positive number", "outside its bounds") | nothing | `dev-warnings.spec.ts` |
| Field order, other registration order, `equal` options | nothing a test can see | rule in the guide, checklist item in the pull request |

### Risks

Each risk points to a protection this document already has. Rollback is a `git revert` of the
one pull request.

*   **A behaviour change the DOM specs do not see** (pointer paths, right-to-left branches): the
    existing unit specs stay unchanged, the held-key cases are added before the rewrite, and the
    manual pass in the Verification Plan covers both modes, the header menu and cell focus.
*   **An intermediate commit that does not build or pass**: the rules land in the last commit, so
    no commit needs a temporary disable; `git rebase --exec` checks every commit.
*   **A long review of one pull request**: commits follow the layer direction, and the checklist
    maps every changed function to its commit.
*   **Merge conflicts with other grid work**: the branch starts from the latest `develop` and is
    rebased before review; the checklist is closed, so the touched files are known.
*   **The new dev dependency**: `eslint-plugin-sonarjs` is LGPL-3.0-only and runs only at lint
    time; it is never bundled into `@wojciechjablonski/grid`. Its version is pinned exactly.
*   **The effect order changing later**: the order comment in the constructor, the guide rule and
    `registration-order.spec.ts`.

### One pull request, ordered commits

The change ships as one pull request towards `develop`. Its commits follow the layer direction of
ADR-0007, so each one builds and passes lint and tests on its own:

1.  Guide: `CODING_STANDARDS.md` without examples, and the links to it.
2.  Core: the held-key spec cases first, then `key-modifiers.ts`, `mode-keys.ts`, `wrap-index.ts`,
    the core rewrites and their specs.
3.  Features: focus, header menu, resizing, reordering, column chooser, sorting.
4.  Grid: the constructor, `onClick`, `onPointerDown`, `dev-warnings.ts`, `grid-view.ts`, the new
    specs.
5.  Rules and docs: the plugin, the ESLint rules, `reportUnusedDisableDirectives`, the guide's
    before/after examples and the README updates.

If the Windows pre-commit hook fails on a long file list, a commit is split further; each extra
commit passes the same `rebase --exec` check.

## Alternatives Considered

### Literal Clean Code: functions of 2 to 4 lines, no comments

*   **Pros**: a simple rule, easy to check by eye.
*   **Cons**: a gesture flow (press, drag, drop, cancel) gets spread over many tiny functions, so
    a reader jumps between them to follow one sequence. The comments that explain *why* (a
    browser quirk, an order dependency between effects) hold facts that no name can carry.
*   **Rejected:** the guide keeps "one job per method" and "comments say why" instead.

### Rewrite only the functions ESLint reports at the defaults

*   **Pros**: a small diff with a clear end point.
*   **Cons**: only four functions fail. Functions under the limit (`nextCell` at 15,
    `GridFocus.onKey` at 13) have the same defects: mixed jobs, unnamed compound conditions,
    hidden side effects.
*   **Rejected:** issue #430 lists those functions explicitly; the checklist covers them.

### Lookup objects to lower the complexity score

*   **Pros**: the score drops at once.
*   **Cons**: the logic moves into a map of closures, which is harder to read and to step through
    than a flat `switch` with one line per key.
*   **Rejected:** the guide allows flat key tables.

### ESLint core `complexity` instead of `eslint-plugin-sonarjs`

*   **Pros**: no new dev dependency.
*   **Cons**: cyclomatic complexity counts every `case`, so a flat key table of ten keys scores
    as high as ten nested `if`s. It penalises the shape the guide asks for.
*   **Rejected:** cognitive complexity counts a `switch` once.

### One shared `isModifiedArrow()` for every caller

*   **Pros**: one function instead of five inline checks.
*   **Cons**: "modified" has five meanings (see The Problem). One function forces one meaning and
    changes behaviour for some callers.
*   **Rejected:** the vocabulary names what each check tests; each caller picks its word.

### "Leave it cleaner" rule, or enforce only on touched code

*   **Pros**: no large change; quality improves over time.
*   **Cons**: no measurable end state; old code stays until someone touches it.
*   **Rejected:** issue #430 asks for the library to be fixed now.

### Rules at `warn`, or a baseline of known violations

*   **Pros**: the rules can be added before the rewrite.
*   **Cons**: the pre-commit hook runs `eslint --max-warnings 0`, so a warning blocks an unrelated
    commit; CI's `ng lint` ignores warnings, so they pile up. A baseline file hides debt behind a
    list nobody reads.
*   **Rejected:** every rule is at `error`, added in the last commit when nothing fails.

### Stricter thresholds chosen for this project

*   **Pros**: lint would flag 14 functions for complexity instead of 4.
*   **Cons**: the values would have no published source to point to when a contributor disagrees.
*   **Rejected:** the gate uses the SonarSource defaults.

### Enforce the rule through Sonar ("Sonar way extended" profile)

*   **Pros**: one more quality gate, with no new dev dependency.
*   **Cons**: changes the profile for the whole `rota-frontend` project (app and `wj-ui` too); the
    finding arrives after the push, not at commit time.
*   **Rejected:** the ESLint rule in the library's own config reports at commit time and touches
    only the library.

### Several pull requests, one per layer

*   **Pros**: smaller reviews; a problem in one layer does not block the others.
*   **Cons**: the guide lands before the code that follows it; the library stays half-converted
    between merges.
*   **Rejected:** one pull request, with commits ordered by layer for review.

## Non-Functional Requirements

*   **Runtime**: no change. Extracted private methods and pure helpers add no allocation per
    frame and no new subscription. The size of `dist/wj-grid/fesm2022/*.mjs` after
    `npm run build:grid` is recorded before and after, minified (esbuild `--minify`) and
    compressed (`gzip -9`), which is what a consumer downloads; it may grow by at most 1,024
    bytes. The raw file is not the measure: it keeps every JsDoc comment, and named helpers with
    their JsDoc are what this change adds. Measured against `develop` 5e8fd33: raw +4,303 bytes,
    minified +1,868, minified and compressed +513.
*   **Accessibility**: no change; checked by the frozen DOM specs for what they assert and by one
    screen reader pass.
*   **Developer tooling**: `eslint-plugin-sonarjs` is a dev dependency (LGPL-3.0-only, used only
    at lint time, never bundled). `ng lint wj-grid` runs four more rules; its time is recorded
    before and after in the pull request.

## Future Improvements

*   Apply the same review to the spec files of `wj-grid` (separate issue).
*   Consider the same ESLint rules for `wj-ui` and the Rota app, each with its own spike.
*   Run `npm run api:grid` in CI, so a public API change cannot pass unnoticed.

## Detailed Implementation Plan

Paths and commands follow the convention in the Overview. Line numbers refer to `44e6d28`. The
set of files below is closed: a file not listed is not changed.

### Rules for every rewrite

*   Extracted helpers of a class are `private` methods of the same class, placed directly below
    their first caller. Extracted helpers of a module are non-exported functions of the same
    file, unless a second file needs them.
*   Names follow the guide: actions for methods (`closeStaleOpenCell`, not `handleStale`),
    `is`/`has`/`can` for booleans, full words. No boolean parameter that switches extra work on.
*   Calls keep today's order. Fields keep today's order. No `equal` option, `untracked` block or
    `afterRenderEffect` phase changes.
*   A comment that today stands in for a missing name becomes the name; a comment that explains
    *why* stays, next to the code it explains.
*   No exported identifier of `src/public-api.ts` changes.

### Target Files

#### Commit 1: guide

*   `CODING_STANDARDS.md` (new, at the package root next to `README.md`). Sections:
    1.  Sources: SonarSource rules S3776, S134, S107, S138 and Angular Components'
        `CODING_STANDARDS.md`, with links. This guide adds to `client-conventions`; it does not
        repeat it.
    2.  Measured rules: the four values, where they are set, and the convention for an exception
        (`// eslint-disable-next-line <rule> -- <reason>`, one line, with a reason; checked in
        review).
    3.  Methods: one job per method, one level of detail, action names, no boolean "do something
        extra" parameter, side effects never inside a condition, accessor (getter or `computed`)
        logic over three lines goes in a method. Avoid `try/catch`, except around
        `setPointerCapture`, which throws when the pointer is already gone.
    4.  Names: `is`/`has`/`can`, full words, JsDoc "Whether…" for booleans on the public API.
    5.  Domain conditions: a compound condition with a meaning gets a named `const` or predicate.
    6.  Key modifiers: always through `src/core/logic/key-modifiers.ts`.
    7.  Key tables: gating first, then a flat `switch`, one line per key; no lookup object just to
        lower the score.
    8.  Order: registration order of effects, `afterNextRender` and `onDestroy` never changes;
        fields are never reordered. Why: `src/grid/README.md`.
    9.  Comments say why. New files aim at 200 to 300 lines; a file above 400 lines is split when
        a change adds a new job to it, not by this rule alone. Lines up to 100 columns.

    The before/after examples are added in commit 5, when the code they quote exists.
*   `README.md`: link `CODING_STANDARDS.md` from its verification part.
*   `src/README.md`: next to the sentence on `no-restricted-imports` (line 14), one sentence that
    links the guide.
*   `client/.claude/skills/client-conventions/SKILL.md`: one line in "Enforcement" that links the
    guide for `wj-grid`.

#### Commit 2: core

*   `src/core/logic/resize-width.spec.ts`, `src/core/logic/column-order.spec.ts` (first, before
    any rewrite): add cases that a held (`repeat: true`) Home, End, Delete and Backspace are
    ignored in resize mode, and a held Home and End in move mode. They pass on today's code. No
    existing assertion changes. In `resize-width.spec.ts` the identifier `ResizeKey` becomes
    `ModeKey` (import and the helper's parameter type at line 17).
*   `src/core/logic/key-modifiers.ts` (new): `ModifierFlags`, `isCtrlOrMeta`, `hasCtrlMetaOrAlt`,
    `hasAnyModifier`, `isShiftF10`.
*   `src/core/logic/key-modifiers.spec.ts` (new): for each function, no modifier, each modifier
    alone, and Ctrl with Shift; for `isShiftF10`, F10 alone, Shift+F10, and Shift+F10 with Ctrl.
*   `src/core/logic/mode-keys.ts` (new): `ModeKey`, `IGNORED`, `isIgnoredInModalMode`.
*   `src/core/logic/mode-keys.spec.ts` (new): each `IGNORED` key, Shift+F10, Shift+F10 with Ctrl
    and Alt, F10 alone (false), Escape (false), a letter (false).
*   `src/core/logic/wrap-index.ts` (new) and `wrap-index.spec.ts` (new): -1 wraps to the last
    index, `length` wraps to 0, a middle index is unchanged, length 0 returns -1.
*   `src/core/logic/resize-width.ts`: remove `ResizeKey` and `IGNORED`; import them from
    `mode-keys.ts`. `applyResizeKey` becomes, in this order: `isArrow(key)` → gating with
    `hasCtrlMetaOrAlt` → `steppedWidth(state, key, rtl)` (Shift selects `SHIFT_STEP`, then clamp,
    then the `limit` or `step` effect); `key.repeat` → ignore; a flat `switch` over Home, End,
    Delete, Backspace, Enter, Escape, Tab; `isIgnoredInModalMode` → ignore; else pass. The
    closures `stay` and `end` become module functions `keepResizing(draft, effect,
    preventDefault)` and `endResize(effect)`.
*   `src/core/logic/column-order.ts`: import `ModeKey` and `IGNORED` from `mode-keys.ts`.
    `applyMoveKey` follows the same order with `hasAnyModifier` as its gating, `shownStep` for
    arrows and `shownEdge` for Home and End. The closures `result` and `to` become module
    functions `moveResult(target, effect, preventDefault)` and `moveTo(target)`.
*   `src/core/logic/grid-navigation.ts`: `nextCell` becomes: Alt → null; `reservedOrNull(key,
    mods)` for Space and Shift+arrows; `ctrlJump(key, dims)` for Ctrl+Home and Ctrl+End; then the
    `switch` over arrows, Home, End, PageDown, PageUp. `recoverFocus` extracts
    `recoveredRow(active, rowKeys)` and `recoveredColumn(active, columnIds)`. Line 11: drop the
    stale "(a2)" (a design reference stage 10 missed).
*   `src/core/logic/sort-rows.ts`: in the `sortRows` comparator (line 94), the per-key loop body
    calls `compareByKey(k, i, j)`, and the empty-last rule becomes `compareEmpty(a, b)`; `sortColumn`
    keeps its `switch` and each case returns a named factory (`numberKeyOf`, `dateKeyOf`, `booleanKeyOf`, `textKeyOf`).
*   `src/core/model/wj-grid-sort.ts`: in `applySortCommand`, the conditions get names:
    `isDirectionCommand` (asc or desc, not a key command), `isDropped(key)` (not effective, or
    the same column with remove), `isReplaced(key)` (the same column with a direction), and
    `isAppended` (add, not a key command).

#### Commit 3: features

*   `src/features/focus/grid-focus.ts`:
    *   `onInteractionKey` (129): `cycleWidgets(event, cell)` for Tab without Ctrl, Meta or Alt
        (uses `hasCtrlMetaOrAlt` and `wrapIndex`; with no widgets it returns before
        preventDefault, as today), `closeCellAndFocus(cell)` for Escape and F2.
    *   `onKey` (154): `openCellWidgets(...)` for plain Enter or F2 (uses `hasAnyModifier`);
        `moveActiveCell(event)` for the `nextCell` call and the Ctrl+Home reveal (uses
        `isCtrlOrMeta`). The rule "no rows: focus is on the header" becomes the private
        `focusRowWhenEmpty()`, used where `rows ? active.row : 0` is written today.
    *   `onFocusIn` (196): in today's order, `focusFromHost`, `noteOwnCellFocus`, `openCellOfWidget`,
        `closeOpenCell`, `updateCurrent`, `updateTooltip`.
    *   `sync` (258): finding the target and its early return stay in `sync` (`revealPending`
        stays set when there is no target). Then `closeStaleOpenCell(target)`,
        `restoreFocus(target)` with three named conditions (`shouldRefocusLastWidget`,
        `shouldFocusTarget`, `hasFocusLeftTarget`), then `revealPending(target)`. The order is
        fixed because `restoreFocus` reads `openCell` after `closeStaleOpenCell` may clear it.
*   `src/features/header-menu/wj-grid-header-menu.ts`: `onKeydown` keeps the four steps inline
    (step 1 uses `isCtrlOrMeta`); the `switch` cases call `focusNextItem(step)`, `focusFirstItem`,
    `focusLastItem`, `chooseFocusedItem(event)`. `focusNextItem` uses `wrapIndex`.
*   `src/features/header-menu/menu-key.ts`: `isMenuKey` reads Ctrl or Meta through `isCtrlOrMeta`;
    its three-way rule stays.
*   `src/features/resizing/column-resizing.ts`:
    *   `onKey` (68): the entry condition becomes `isResizeModeShortcut(event)` (uses
        `isCtrlOrMeta`, no Alt, no Shift, no repeat, a resizable header).
    *   `onHandlePointerDown` (183): `isPrimaryMousePress(event)` guard, `columnOfHandle`,
        `settleOtherGesture`, `capturePointer` (the `try/catch` stays here), `listenToPointer`,
        then `gesture.set`.
    *   `onResizeKey` (404): stale-draft check, `applyResizeKey`, preventDefault, then the effect
        `switch` calls `applyStep`, `applyFit`, `applyReset`, `confirmResize`, `cancelResize`.
*   `src/features/reordering/move-mode.ts`: `onMoveClick` (159) becomes `isStaleClick(event)`,
    `isInsideMenu(event)`, `placeFromHeaderClick(event, cell)` (the half clicked, RTL-aware),
    `placeAtGroupEdge(...)`, then `confirmMove`. It has no modifier checks.
*   `src/features/reordering/column-drag.ts`: `startColumnPress` (117) becomes `canStartPress(event,
    cell)` (the seven-part guard), `columnOfCell`, `capturePointer` (the `try/catch` stays),
    `listenToPointer`, `press.set`.
*   `src/features/column-chooser/column-chooser-state.ts`: the map arrow at line 46 calls
    `reasonOf(space, hideable)` instead of the nested ternary for `reason`; `pinned` gets the same
    treatment if it is also nested.
*   `src/features/sorting/grid-sorting.ts`: `noCommand` uses `hasCtrlMetaOrAlt`.

#### Commit 4: grid

*   `src/grid/wj-grid.ts`:
    *   The constructor keeps every registration inline, in today's order, under comment headers,
        with one comment above them that the order is fixed and why (link to
        `src/grid/README.md`). In the `ResizeObserver` callback, `this.gestures.current()
        ?.onHostResize() ?? true` moves to its own line as `const shouldMeasure = …`. The
        `typeof ResizeObserver` guard, the `apiReady` emit and `measure()` stay where they are.
    *   `onPointerDown`: `const pressStarted = cell !== null && this.drag.startColumnPress(event,
        cell)` (line 632) and `const placed = owner.onPointerDownElsewhere(event)` (line 641), each
        on its own line before its `if`.
    *   `onClick` (653): `isSortClick(event, cell)` (uses `hasCtrlMetaOrAlt`; header row; same
        pressed cell; no `[data-wj-grid-no-sort]`), then `sortFromHeader`.
*   `src/grid/dev-warnings.ts`: `warnInDevMode` calls, in today's order, `warnOfDuplicateKeys`,
    `warnOfBadWidths(inputs, warnOnce)`, `warnOfRepeatedOrder(inputs, warnOnce)`,
    `warnOfUnhideableHiddenColumn(inputs, warnOnce)`, `warnAfterFirstRender`. The widths effect's
    loop body becomes `widthProblemOf(column, widths)`. Texts, the `warned` set and the key
    formats (`${id}:max=${maxWidth}`, `${id}=${value}`) do not change.
*   `src/grid/grid-view.ts`: the nested ternary for `ariaSort` (line 139) becomes the
    module-private `ariaSortOf(column, state)`, keeping the condition `sortable && position === 1`
    and returning `'ascending'`, `'descending'` or `null`.
*   `src/grid/registration-order.spec.ts` (new). The state "a column resize is running while that
    column's menu is open" cannot be reached through the DOM: `openMenu` returns while a gesture
    is busy (`header-menu-state.ts:77`), entering resize mode closes the menu
    (`column-resizing.ts:390`), and a handle `pointerdown` first counts as a click outside the
    menu. The spec therefore uses a seam: it renders the grid, sets the state through the
    instances (starts resize mode on a column, then sets `HeaderMenuState.menuColumn` to the same
    column), spies on `GestureList.prototype.endGesture` and `HeaderMenuState.prototype.closeMenu`
    with `vi.spyOn`, removes the column from `columns`, flushes effects, and asserts that
    `endGesture` was called before `closeMenu`. What it protects: if a later change makes the
    state reachable, the gesture ends before the menu closes and steals focus. The file name is
    outside the frozen `wj-grid*.spec.ts` glob.
*   `src/grid/dev-warnings.spec.ts` (new). Setup: signals for every `DevWarningInputs` member,
    `TestBed.runInInjectionContext(() => warnInDevMode(inputs))`, `vi.spyOn(console, 'warn')`,
    `TestBed.tick()` to run the effects. Cases: `widths` `{ a: 0 }` warns "is not a positive
    number" once, and again after a tick with the same value it does not; `widths` `{ a: 9999 }`
    on a column with a smaller maximum warns "outside its bounds" once. The two values differ, so
    the `${id}=${value}` keys do not collide.

#### Commit 5: rules, examples and docs

*   `client/package.json`, `client/package-lock.json`: add `eslint-plugin-sonarjs` at exactly
    `4.2.3` to `devDependencies`.
*   `eslint.config.js`: one new block for `**/src/**/*.ts` that ignores `**/*.spec.ts` and
    `**/src/grid/testing/**`, registers the plugin and sets, all at `error`:
    `sonarjs/cognitive-complexity: 15`, `max-depth: 3`, `max-params: 7`,
    `max-lines-per-function: { max: 200, skipBlankLines: true, skipComments: true }`. Plus
    `linterOptions: { reportUnusedDisableDirectives: 'error' }` for all grid files. The root
    `client/eslint.config.js` is not touched.
*   `src/core/model/wj-grid-api.ts:14`: the existing `eslint-disable-next-line
    @typescript-eslint/no-unused-vars` gets the reason from line 13 after `--`, and line 13 is
    removed.
*   `CODING_STANDARDS.md`: one short before/after example per section, quoted from commits 2 to 4.
*   `src/README.md`: in "Internal classes and helpers" (lines 121 to 129), `ResizeKey` becomes
    `ModeKey` and moves with `IGNORED` to a new `core/logic/mode-keys.ts` entry; add entries for
    `key-modifiers.ts` and `wrap-index.ts`. The "Keyboard contract" table (lines 286 and 287)
    keeps its text, since behaviour does not change.
*   `src/core/README.md`: list the three new modules.
*   `src/features/resizing/README.md`, `src/features/reordering/README.md`: say that the ignored
    keys come from `isIgnoredInModalMode` in `mode-keys.ts`.
*   `src/features/focus/README.md`: name the steps of `sync`.
*   `src/grid/README.md`: in "Behaviour that must not move", point to the constructor's order
    comment.
*   `grep -rn "ResizeKey\|IGNORED\|modalKeyOutcome" projects/wj-grid` finds nothing else to
    update (checked at the baseline: only the files above).

### Differences from this plan

The code took these names and shapes; the behaviour is the one planned.

| Plan | Code | Why |
| :--- | :--- | :--- |
| `reservedOrNull(key, mods)` | `isReservedKey(key, mods)`, a predicate; `nextCell` returns `RESERVED` | A predicate reads as a question in the `if` |
| `moveTo(target)` | `moveTo(target, context, nextTarget)` | Arrows and Home/End share it, each passing how to pick the next target |
| `sortColumn` factories | `customKeyOf` added next to `numberKeyOf`, `dateKeyOf`, `booleanKeyOf`, `textKeyOf` | The custom `sortValue` branch is a factory too |
| `isReplaced(key)` in `applySortCommand` | `isKey`, `isDropped`, `isAppended` | The replaced case reads as `isKey` with a direction |
| `focusRowWhenEmpty()` | Not added | `rows ? active.row : 0` is left in one place only |
| `onFocusIn` steps `focusFromHost`, `noteOwnCellFocus`, `openCellOfWidget`… | `focusActiveCell`, `noteCellFocus`, `activateFocusedCell`, `updateTooltip` | Action names for what each step does |
| `revealPending(target)` | `revealTarget(target)`; `closeStaleOpenCell(target, active)` | `revealPending` was already the field's name |
| `focusFirstItem`, `focusLastItem`, `focusNextItem(step)` | Home and End stay inline; module function `focusNextItem(items, index, step)`; `chooseFocusedItem(event, items, index)` | One-line cases need no helper |
| `columnOfHandle`, `columnOfCell` | Not added | The column is read in one line where it is needed |
| `capturePointer` in each file | One shared `src/core/logic/capture-pointer.ts`, with a spec | Two copies of one `try/catch` |
| `settleOtherGesture` | Returns `true` when it ended another gesture | The caller returns on that result, so the `if` only reads |
| `applyReset` | `resetWidth(column)` | The existing public method already does it |
| `isStaleClick`, `placeAtGroupEdge` | `const isPan`; `placeFromHeaderClick(event, cell, columnId)` with early returns, using `groupEdgeToward` | A pan is the domain word; the edge case is one line |
| `pinned` "same treatment" | Module function `pinnedEdge(side, rtl)` | It was nested |
| `widthProblemOf(column, widths)` | `maxWidthProblemOf(column)` and `widthProblemOf(column, widths)`, each returning `{ key, message }` or `null` | Two checks with two keys |
| `ariaSortOf(column, state)` | `ariaSortOf(sortable, state)` | It needs only the flag |
| `isArrow(key)` in `applyResizeKey` | `isHorizontalArrow(key)` | Up and Down are not resize keys |
| `isDirectionCommand` in `applySortCommand` | `const direction` (asc, desc or `null`) and `direction !== null` | The direction is needed after the check too |
| `openCellWidgets(...)` in `GridFocus.onKey` | `openActiveCell(event, active, cell)` | An action name for what Enter or F2 does |
| `noCommand` in `grid-sorting.ts` | Not added: one `if` with `hasCtrlMetaOrAlt` | The guard is one line |
| `onFocusIn` steps `closeOpenCell`, `updateCurrent` | `closeCell()` inline; the update is in `activateFocusedCell` | `closeCell` already names the step |
| `ColumnResizing.onResizeKey`, one method per effect (`cancelResize`…) | `ResizeMode.onKey` with `applyStep`, `applyFit`, `cancel`, returning a `ModeOutcome` | Moved by [#445](./wj-grid-445-split-column-resizing.md) |

### Verification Plan

Run from `client/`:

1.  Before the first commit: record the size of `dist/wojciechjablonski/grid/fesm2022/*.mjs`
    after `npm run build:grid`, and the time of `ng lint wj-grid`.
2.  `npm ci`, then `ng lint wj-grid`: zero errors, zero warnings.
3.  `ng test wj-grid --watch=false`: all specs pass, the new ones included.
4.  `git diff origin/develop -- 'projects/wj-grid/src/grid/wj-grid*.spec.ts'` shows only titles
    and comments; `git diff origin/develop -- 'projects/wj-grid/src/**/*.spec.ts'` shows no
    changed assertion in an existing case.
5.  `npm run api:grid`: no change to `projects/wj-grid/etc/wj-grid.api.md`.
6.  `npm run build:grid`: the minified and compressed size grows by at most 1,024 bytes over
    step 1 (see Non-Functional Requirements). Then Rota's
    `npm run lint` and `npm test`.
7.  Each commit on its own: `git rebase --exec "cd client && npx ng lint wj-grid && npx ng test
    wj-grid --watch=false" origin/develop` passes.
8.  One-off: swap the two effect registrations in the constructor, run
    `registration-order.spec.ts`, see it fail, and swap them back.
9.  One-off: with the rules in place, stage a grid file with a method of complexity above 15 and
    run the pre-commit hook; it fails with `sonarjs/cognitive-complexity`. Unstage it.
10. The checklist in the pull request description: every row marked "rewritten" or carrying its
    reason, with the commit that changed it.
11. CI green; the pull request and `develop` Sonar gates for `rota-frontend` and `rota-backend`
    pass with no new issues.
12. By hand, on the demo grid: resize mode, move mode, header menu and cell focus with the
    keyboard, and one screen reader pass through resize mode and move mode.

--------------------------------------------------------------------------------

*Drafted with EGM*
