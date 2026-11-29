# wj-grid #259: phone layout (columns that hide below a width)

*   **Author:** Wojciech Jablonski
*   **Status:** Implemented (revised after an EGM review; card layout split into #328)
*   **Later changes:** `syncFocus` is now `GridFocus.sync` ([design 402](./wj-grid-402-internal-architecture.md)).
*   **Date:** 2026-11-12

--------------------------------------------------------------------------------

## Overview

`wj-grid` (`client/projects/wj-grid`, `docs/analysis/10-wj-grid.md`) is a virtual, keyboard
navigable WAI-ARIA grid. Phase 1 is done except for one item: the phone layout. At 360 px the
grid today keeps every column at its minimum width and scrolls sideways, so a reader sees two or
three columns of a row at a time and loses the row as soon as they scroll.

This design covers issue #259. A column can be flagged `hideBelow: 26` (rem): while the grid is
narrower than 26 rem the column is not rendered, not counted in `aria-colcount` and not a stop
for the arrow keys. The width is the grid's own, not the window's, so a grid in a narrow pane
of a wide screen behaves like a grid on a phone.

The roadmap and the issue offer "hide columns **or** a card per row through a slot". The card
layout is split into its own issue, #328 (phase 3, after content-sized rows in #268): see
"Alternatives Considered", Alternative E. The work ships as one PR that closes #259.

**Terms.** A column is *hidden* when its `hideBelow` is above the grid's width, and *shown*
otherwise; "visible" is not used, to keep it apart from "in view" (scrolled into the
viewport). The *grid width* is the border-box width of the `<wj-grid>` host, in rem. A
*threshold* is a column's `hideBelow` value.

## The Problem

**For the people using it.**

- At 360 px a row of a members list (name, home unit, contract, status) does not fit. The reader
  scrolls sideways and the name, which tells them whose row it is, leaves the screen.
- Rota already solves this by hand. The members table (`manage/members/members.scss:59-76`)
  hides Status below a 38 rem container and Home unit below 26 rem with CSS container queries,
  and swaps the table for a list below 1200 px with `BreakpointObserver`
  (`manage/members/members.ts:131-137`). Each table adopting the grid (#295, #296) would repeat
  that logic outside the grid, where CSS cannot keep the grid's ARIA counts and keyboard model
  right.

**For the code.**

1.  **The ARIA model counts columns.** `aria-colcount`, `aria-colindex`, the keyboard model
    (`nextCell` in `grid-navigation.ts`) and focus recovery (`recoverFocus`) all work on the
    resolved column list (`resolved` in `wj-grid.ts:137-139`). A column hidden only by CSS
    would still be announced and still be a stop for ArrowRight. Hiding must happen in the
    model, which rules out container queries.
2.  **The grid already measures itself.** A `ResizeObserver` on the host and on the header row
    (which resizes with the root font size) calls `measure()` (`wj-grid.ts:253-263, 303-309`).
    The width is one more reading in the same place.

**The proposed solution, in short.** `measure()` also stores the grid width in rem. A computed
list of hidden column ids changes only when the width crosses a threshold; `resolved` is built
from the shown columns only. Everything downstream (template, ARIA counts, `nextCell`, focus
recovery) already reads `resolved`, so it follows without change.

## Goals

1.  A column can be hidden below a grid width; a hidden column is absent from the DOM, from
    `aria-colcount`/`aria-colindex` and from keyboard navigation.
2.  Hiding follows the grid width at runtime, including at 200 % font size: thresholds are in
    rem, so they scale with the user's font size like the app's `em` media queries.
3.  Focus survives a column hiding under it, with no scroll and no lost Tab stop (#258).
4.  The grid never loses all its columns.
5.  With suitable thresholds a grid is usable at 360 px; the phase 1 quality bars of the roadmap
    are met (Verification Plan).

## Non-Goals

- **A card per row.** #328.
- **Showing hidden values elsewhere** (expandable row, detail panel): master/detail, #287. The
  app chooses which columns may hide: ones that are secondary or reachable elsewhere.
- **Automatic hiding by priority.** Alternative C.
- **Changing density by pointer type.** See Resolved during drafting.
- **Adopting the grid in Rota's pages.** #295 and #296.

## Resolved during drafting

*   **Scope.** Card layout split into #328 (EGM review: it needs content-sized rows, a header
    model without row 0 and its own template contract; no consumer needs it before #295).
*   **Which column never hides.** The `rowHeader` column, or the first column when none is a
    row header, ignores `hideBelow`: the row stays identifiable and `resolved` is never empty
    (with no columns, `recoverFocus` returns `null` and `activeAt` reads `resolved()[col]` of an
    empty list, `grid-navigation.ts:109-110`, `wj-grid.ts:666`). A dev-mode `console.warn` fires
    once, at the first render, when that column sets `hideBelow`.
*   **Focus when its column hides.** The row is kept by key; the column falls back to the
    clamped index, that is the column now at the hidden column's index, or the last column
    (`recoverFocus`, `grid-navigation.ts:123-124`). This is the data-change path of #258: no
    announcement, no scroll, interaction mode ends. The new count is exposed through
    `aria-colcount`; nothing is announced, so no `WjGridIntl` text is added.
*   **Touch targets.** Phase 1 has no control of the grid's own: rows are not action targets (a
    click only moves focus) and widgets in cells are the app's content. Density stays the app's
    choice; the TSDoc of `density` and the README recommend `spacious` (3.5 rem, 56 px at a
    16 px root) for touch screens. Recorded in the roadmap as a deliberate reading of the 48 px
    principle for phase 1; header controls (#260, #265) will meet 48 px themselves.
*   **Width loops.** The host takes its width from its parent (`contain: inline-size`), so
    hiding a column cannot shrink the grid and hide the next one (see § 1).

## Critical User Journeys (CUJs)

### CUJ 1: A list on a phone

*   **Given** a shift-types grid with Name (row header), Start, End and Unit, where Unit has
    `hideBelow: 26`,
*   **when** a member opens it at 360 px (22.5 rem),
*   **then** Name, Start and End are shown, the grid announces three columns, and the row fits
    without horizontal scroll if the three minimum widths fit in 22.5 rem.

### CUJ 2: A table that narrows beside a detail

*   **Given** a members grid at 1280 px with Name, Home unit (`hideBelow: 26`), Contract and
    Status (`hideBelow: 38`), focus on a Status cell of row 12,
*   **when** the manager opens a person and the list pane shrinks to 25 rem,
*   **then** Status and Home unit are hidden, `aria-colcount` is 2, and focus is on row 12 in
    Contract (the last shown column, since Status's index 3 is past the end), with no scroll.

### CUJ 3: Large text

*   **Given** the members grid of CUJ 2 at 1280 px,
*   **when** the user sets 200 % font size (the 1280 px window is now 40 rem wide),
*   **then** with no person open all four columns stay shown (40 rem is above 38); with a
    person open, an 800 px pane is 25 rem and Status and Home unit hide, as they would at 100 %
    on a 400 px pane. No reload is needed.

### CUJ 4: Keyboard across hidden columns

*   **Given** CUJ 2's narrow pane,
*   **when** the user presses End, then ArrowLeft,
*   **then** End goes to Contract and ArrowLeft to Name: hidden columns are not stops.

## Technical Plan (Architecture)

### Data flow

```
ResizeObserver(host, header) → hostWidth (px, host entry), measure() → rootFontSize (px)
  → widthRem = hostWidth / rootFontSize
  → hiddenIds  (string of ids, changes only when a threshold is crossed)
  → resolved   (shown columns) → template, aria-colcount, nextCell dims, active recovery
  → tableMinWidth (shown columns)
```

### 1. The grid width

- The resize observer's entry for the host gives its border-box width
  (`borderBoxSize[0].inlineSize`: fractional px, not affected by transforms on ancestors, read
  with no extra layout) into a `hostWidth` signal; `offsetWidth` is the fallback where
  `borderBoxSize` is missing. `widthRem` is a `computed` of `hostWidth() / rootFontSize()`.
  Fractional px keep the exact threshold reliable (37.9 rem hides a 38 rem column; an integer
  width could round it back to 38).
- **Border box, not `clientWidth`.** A change of rows can add or remove the grid's own vertical
  scrollbar; `clientWidth` would move by the scrollbar's width and could cross a threshold back
  and forth. The border box includes the scrollbar.
- **`contain: inline-size` on `:host`.** Without it, a host whose width follows its content (a
  flex item with `flex-basis: auto`, an `auto` grid track, `width: fit-content`) would shrink
  when `.table`'s `min-width` (`tableMinWidth`, `wj-grid.html:11`) shrinks, hide the next
  column, and never grow back. With it, the host's width comes from its parent only, as its
  height already does ("give it a height", TSDoc of `WjGrid`). Breaking change, listed in the
  PR: a grid in a flex row needs `flex: 1` or a width. No hysteresis is needed: hiding a column
  changes neither the host's width (contained) nor its height (fixed by the parent, rows of
  fixed height), so nothing feeds back.
- **Font size.** The header row is always rendered in every state (`wj-grid.html:12-30`,
  outside `@switch`), and the observer already watches it; a root font size change re-runs
  `measure()`, which re-reads `rootFontSize`.
- **Before the first measurement** `hostWidth` is 0 and `widthRem` is treated as `Infinity`
  (nothing hidden), so the first paint is the full table, as today. On the server
  `afterNextRender` never runs, so nothing hides there. On a phone the first measured frame
  hides columns; `afterNextRender` runs before the first paint the user sees in the browser, so
  no visible flash is expected (checked manually, Verification Plan).
- **Strict "less than".** A column with `hideBelow: 26` is hidden when `widthRem < 26`, like the
  app's `width < …` media queries.
- **Assumption.** `rootFontSize` is the computed font size of `<html>`; media-query `em` uses
  the initial font size. They agree while the app does not set `html { font-size }`, which Rota
  does not. Stated in the TSDoc.

### 2. Hiding columns

- `WjGridColumn.hideBelow?: number`: the grid width, in rem, below which the column is hidden.
  TSDoc: in rem of the grid's own width; hide only what is secondary or reachable elsewhere;
  ignored on the row-header column (or the first column).
- A private `alwaysShown` id: the first column with `rowHeader: true`, else the first column.
- `hiddenIds = computed(...)`: the ids of the columns with `widthRem() < (hideBelow ?? 0)`,
  except `alwaysShown`, joined with `'\u0000'` into one string. Being a string, it is equal by
  value, so a resize that crosses no threshold stops here.
- `resolved` reads `hiddenIds()` (never `widthRem`) and resolves the columns not in it. It
  keeps its current identity across a resize that crosses no threshold, so `active`'s source
  (`wj-grid.ts:183-190`) and the focus effect (`wj-grid.ts:275-281`) do not re-run.
- `tableMinWidth` sums the shown columns, also through `hiddenIds`.
- **Focus** follows the existing recovery (Resolved during drafting). Since `resolved` changes,
  the `afterRenderEffect` re-runs `syncFocus`, which moves DOM focus to the recovered cell if the
  grid had focus.
- **Tooltips.** A tooltip open on a cell of a column that hides is closed with its cell (the
  element is removed); nothing new.

### 3. Demonstration (`/dev/patterns`)

- The first demo grid gets `hideBelow` on two columns (values in the Implementation Plan) and a
  width control: a range input, 20 to 90 rem in 1 rem steps, labelled "Grid width", that sets
  the grid's `width` in rem; its value is shown next to it.
- **Readout fix.** `onGridFocus` (`patterns.ts:216-222`) maps `data-col` to the full column
  list, so with a hidden column it would name the wrong column. It reads the header cell's text
  instead (`[data-row="0"][data-col="n"]` of the same grid). README note for consumers:
  `data-col` indexes shown columns.
- New i18n keys in `client/projects/rota/public/i18n/en.json` and `it.json`
  (`patterns.gridWidth`).

### 4. Public API added

- `WjGridColumn.hideBelow`.
- Behaviour changes listed in the PR: `contain: inline-size` on the host; `data-col` and
  `aria-colindex` index shown columns.

### 5. Interaction with later phases

| Issue | Interaction |
| --- | --- |
| #262 visibility | User visibility and `hideBelow` combine in one predicate inside `hiddenIds`. `hideBelow` wins: a column the user shows stays hidden below its threshold; the column chooser marks it "hidden at this width" (decided in #262). |
| #266 state | Responsive hiding is derived from the width and never stored. |
| #263 pinning | A pinned column can still hide; whether pinning should override `hideBelow` is decided in #263. |
| #264 column groups | A group whose columns are all hidden is not rendered; decided in #264. |
| #260, #265 header controls | Header cells of hidden columns do not exist; sorting by a hidden column stays in the state and is shown in the header menu (#265). Header controls meet 48 px. |
| #267 column virtualisation | Works on the shown columns. |
| #328 card layout | Builds on `widthRem`; decides whether `hideBelow` also applies to cards. |

### 6. Documentation changes

- `docs/analysis/10-wj-grid.md`:
  - Phase 1 intro line: add #259 and this design.
  - Phase 1 bullet: "Phone layout (#259): columns can be flagged to hide below a grid width
    (`hideBelow`, rem)"; remove "or the grid can switch to a card list" and "No issue yet".
  - Phase 3: add "Card layout per row on narrow widths (#328), after content-sized rows".
  - Decisions to take: new entry "Phone layout (taken, #259)": grid width, not window width;
    hiding in the model, not CSS; `contain: inline-size`; the row-header column never hides;
    density stays the app's choice in phase 1 (touch reading of the 48 px principle); cards
    split into #328. One line per rejected alternative (A–E).
- `client/projects/wj-grid/README.md`: `hideBelow`, `contain: inline-size` and the width
  requirement, `data-col` indexing shown columns, density advice for touch.
- TSDoc on `density` (`wj-grid.ts:109`): the touch advice.

## Alternatives Considered

### Alternative A: the window width (media queries, or the app's breakpoints)

*   **Pros:** matches the app's CSS and needs no measurement.
*   **Cons:** a grid in a list-detail pane is narrow on a wide window (CUJ 2); the package
    cannot import the app's breakpoints.
*   **Reason for rejection:** the grid's own width covers both cases.

### Alternative B: CSS container queries (what the members page does today)

*   **Pros:** no JavaScript; already used in `members.scss`.
*   **Cons:** the hidden column stays in `aria-colcount`, in `aria-colindex` and in `nextCell`'s
    column count (Problem, fact 1).
*   **Reason for rejection:** breaks the accessibility model of #258.

### Alternative C: priorities instead of thresholds

*   **Pros:** no numbers to choose; the grid hides the lowest priority until the minimum widths
    fit.
*   **Cons:** which columns show depends on every column's minimum width, so a change to one
    column changes the others; the app cannot reproduce a precise rule such as the members
    page's.
*   **Reason for rejection:** less predictable. It can be added later next to `hideBelow`
    without breaking it.

### Alternative D: let every column hide, show an empty grid when all are hidden

*   **Pros:** no special column.
*   **Cons:** a grid with no columns has no Tab stop and no identifiable rows; the code paths
    for zero columns would need guarding everywhere.
*   **Reason for rejection:** the row-header (or first) column is what identifies a row.

### Alternative E: card per row in this issue

*   **Pros:** the roadmap item would be complete in phase 1.
*   **Cons:** the keyboard model and focus recovery fall back to the header row (row 0) when
    there are no rows (`grid-navigation.ts:113-118`, `wj-grid.ts:367, 622`), which a card list
    does not have; `ActiveCell` cannot hold a card position and remember the table column; fixed
    card heights clip text at 200 % until #268; the truncation tooltip works per cell, not per
    line; no page needs cards before #295.
*   **Reason for rejection:** moved to #328, with these points as its starting list.

### Alternative F: hysteresis on thresholds

*   **Pros:** guards against flip-flopping near a threshold.
*   **Cons:** a column's state would depend on the direction of the resize.
*   **Reason for rejection:** with `contain: inline-size` and the border-box width, nothing feeds
    back (§ 1); a spec checks it.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Performance.** A resize that crosses no threshold recomputes `widthRem` and one string;
    nothing re-renders. Crossing a threshold re-resolves the columns once, like a change of the
    `columns` input. The #258 harness (50 000 rows × 30 columns) with eight columns given
    `hideBelow`: scrolling numbers are recorded at 1280 px (nothing hidden) and at 600 px
    (columns hidden), same build, machine and protocol as #258 (`docs/designs/
    wj-grid-258-aria-keyboard-texts.md`, Non-Functional Requirements). Pass: at 600 px, dropped
    frames ≤ the 1280 px share + 2 points and p95 frame time ≤ 1280 px × 1.10. On a miss the PR
    is not merged and the author decides.
*   **Accessibility.** WCAG 2.2 AA: 1.3.1 and 4.1.2 (counts and indices of the shown columns),
    1.4.10 (360 px), 1.4.4 (200 %), 2.1.1, 2.4.3, 2.4.7, 2.4.11 (focus kept and not obscured when
    a column hides). Screen readers: NVDA with Chrome, VoiceOver with Safari on macOS and iOS.
*   **Dependencies.** None added; peers stay `@angular/core` and `@angular/common`.
*   **Rollout and rollback.** The package is unpublished and only `/dev/patterns` consumes it.
    The PR reverts on its own.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Paths are relative to the repository root. Branch `259-phone-layout` from the latest `develop`;
commit messages start with `#259`; the PR closes #259. Specs that cover a CUJ or a WCAG
criterion name it.

#### 1. `docs/analysis/10-wj-grid.md` (Modify), first commit, with this design

*   All the edits of § 6.

#### 2. `client/projects/wj-grid/src/wj-grid-column.ts` (Modify)

*   `hideBelow?: number` with TSDoc (§ 2).

#### 3. `client/projects/wj-grid/src/wj-grid.ts` (Modify)

1.  `hostWidth` signal, written by the resize observer from the host's `borderBoxSize`;
    `widthRem` computed (`Infinity` while `hostWidth` is 0).
2.  `alwaysShown`, `hiddenIds`; `resolved` and `tableMinWidth` over the shown columns.
3.  Dev-mode warning in `warnInDevMode()`: `hideBelow` set on the always-shown column.
4.  TSDoc of `WjGrid` (width from the parent) and of `density` (touch advice).

#### 4. `client/projects/wj-grid/src/wj-grid.scss` (Modify)

*   `contain: inline-size` on `:host`, with a comment pointing to § 1.

#### 5. Specs: `wj-grid.spec.ts`, `wj-grid-focus.spec.ts` (Modify, Chromium browser mode)

*   Goal 1 / CUJ 1: a column hides below its threshold and returns above it; exact threshold
    (38 rem shown, 37.9 rem hidden); `aria-colcount` and `aria-colindex` follow.
*   Goal 2 / CUJ 3: at a doubled root font size the same pixel width hides by rem.
*   Goal 3 / CUJ 2: focus on a column that hides moves to the clamped index, same row, scroll
    unchanged, DOM focus kept; interaction mode ends.
*   CUJ 4: ArrowLeft/Right, Home/End skip hidden columns.
*   Goal 4: all thresholds above the width keep the row-header column (and the first column
    when there is none); dev-mode warning when it sets `hideBelow`.
*   `resolved` keeps its identity across a resize that crosses no threshold.
*   No feedback: the host's computed `contain` includes `inline-size` (with it, a
    content-sized host has no width from its columns, so there is no loop to reproduce); adding
    rows that bring a vertical scrollbar does not change which columns are hidden at a width
    exactly on a threshold.
*   `tableMinWidth` (the `min-width` of `.table`) counts only shown columns.

#### 6. `client/projects/rota/src/app/dev/patterns/` (Modify: `patterns.ts`, `patterns.html`, `patterns.scss`)

*   Notes column `hideBelow: 38`, Date `hideBelow: 26` (the members page's values) on the
    first grid; width range control (§ 3); readout reads the header cell.

#### 7. `client/projects/rota/public/i18n/en.json`, `it.json` (Modify)

*   `patterns.gridWidth`: "Grid width (rem)" / "Larghezza della griglia (rem)".

#### 8. `client/projects/wj-grid/README.md` (Modify)

*   § 6 items.

### Verification Plan

*   **Format and lint:** `cd client && npm run format:check && npm run lint`.
*   **Tests:** `cd client && npm test -- --watch=false` (`wj-grid` in Chromium headless).
*   **Build:** `cd client && npm run build && npm run build:grid`; the built `package.json`
    lists only `@angular/core` and `@angular/common` as peers, and
    `grep "from '" dist/wj-grid/fesm2022/*.mjs` shows only `@angular/*` and `tslib` (no import
    from the app).
*   **Backend:** untouched.
*   **Manual checks, recorded in the PR (full phase 1 quality-bar checklist):**

| Check | Expected |
| --- | --- |
| 360 px (phone or device emulation) | Notes and Date hidden; no flash of the full table on load |
| 840 px, 1280 px | Grid wider than 38 rem: all columns shown (actual grid width recorded) |
| Width control 20 → 90 rem and back | Columns hide and return at 26 and 38 rem exactly; focus kept |
| 200 % font size at 1280 px | Hiding follows rem (CUJ 3) without reload |
| Keyboard only | CUJ 2 and CUJ 4 |
| NVDA + Chrome; VoiceOver macOS and iOS | Column count and indices of shown columns announced; focus kept when a column hides |
| Light, dark, forced colors | Nothing new to see; focus ring visible after a hide |
| EN/IT switch at runtime | Width label translated; hidden columns unchanged |
| Performance | Table of § Non-Functional Requirements |

--------------------------------------------------------------------------------

*Drafted with EGM*
