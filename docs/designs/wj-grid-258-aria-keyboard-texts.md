# wj-grid #258: ARIA grid, keyboard navigation, texts and truncated-text tooltips

*   **Author:** Wojciech Jablonski
*   **Status:** Implemented (b′ merged, #311; revised after an EGM review before a1)
*   **Later changes:** [design 402](./wj-grid-402-internal-architecture.md) moved the code into layers. `grid-tooltip.ts` is now
    `features/tooltip/cell-tooltip.ts`; the helpers named here (`activeCell`, `colCount`,
    `inOwnCell`, `measureScroll`, `offsetOf`, `windowTop`, `moveBefore`) live in `GridFocus`,
    `ViewMetrics` and the grid component under other names.
*   **Date:** 2026-11-10

--------------------------------------------------------------------------------

## Overview

`wj-grid` is the data grid of this monorepo (`client/projects/wj-grid`), to be published as
`@wojciechjablonski/grid` (ADR-0007, `docs/analysis/10-wj-grid.md`). Phases #255–#257 gave it
columns, virtual rows, states and theme tokens. Today it is a read-only `role="table"`: a
keyboard user can tab past it but cannot move inside it. Its few words are in English only, and
dates and numbers are always formatted in en-US.

This design covers issue #258, the last part of phase 1. It makes the grid a WAI-ARIA `grid`
that can be used cell by cell with the keyboard and a screen reader, including cells that
contain buttons, links or inputs. It gives the grid its own text set, `WjGridIntl`, which
switches language and locale at runtime. It also shows the full text of any cell or header cut
off with an ellipsis.

The work ships as four PRs, in this order:

1.  **b′:** texts and locale.
2.  **a1:** grid role and keyboard navigation.
3.  **a2:** interactive cells.
4.  **c:** tooltips for truncated text.

## The Problem

**For the people using it.** A grid in Rota will hold schedules, people and shifts, often
thousands of rows. Someone who cannot or does not use a mouse needs to reach every cell, know
where they are ("row 1 204 of 5 000, column Date"), and use a button inside a row without
leaving the grid. Today none of this works.

- Cells are not focusable.
- Buttons inside cell templates are reached by Tab one after another, through every rendered
  row.
- A value cut off by the column width can only be read by widening the column, which is not
  possible yet either.
- In Italian, booleans still print "true"/"false", and a date such as 10/11/2026 comes out as
  11/10/2026.

**For the code.** Three facts make this harder than adding `tabindex` and a `keydown` handler.

1.  **Virtualisation removes the focused cell.** Only the rows in view are in the DOM. When the
    focused cell scrolls out of view, its element is destroyed and the browser moves focus to
    `<body>`. The screen reader loses its place, and an input being typed into loses its
    content focus.
2.  **The off-the-shelf keyboard model does not fit.** `@angular/aria`, which the roadmap named,
    navigates only the rows that are rendered. It has no PageUp/PageDown. Its package also
    requires `@angular/cdk` at an exact version, which a package promising "core and common
    only" cannot accept.
3.  **The locale is fixed when the grid is created.** `LOCALE_ID` is read once and Rota never
    provides it. A runtime language switch therefore cannot change how dates and numbers look,
    whatever the texts do.

**The proposed solution, in short.** The logical focus becomes data, a `(rowKey, columnId)`
pair, and the DOM follows it. The focused row is always rendered, even out of view, and no row
is ever moved to another parent element. Keyboard navigation is the grid's own pure function
over row and column indices, so it works on all rows, rendered or not. Texts and locale live
together in two signals, so one write switches the language of every open grid.

## Goals

*   **Every data cell is reachable by keyboard**, over all rows and not only the rendered ones:
    arrows, Home/End, Ctrl+Home/End, PageUp/PageDown. Cmd counts as Ctrl on every platform
    (`ctrl || meta`, no platform detection). The grid is a single Tab stop.
*   **Focus survives scrolling, long jumps and data changes.** Scrolling the focused row out
    of view and back, and jumping 50 000 rows with Ctrl+End, never blur the focused cell. When
    the data is replaced or re-sorted, focus is restored on the same row in the same render;
    a re-sort that moves the focused row's element may cost one blur and focus pair (§ 2,
    "Rows"). If the focused row is removed, focus moves to the row now at the same position.
    Focus is never taken from outside the grid.
*   **A screen reader announces the position and the headers.** The grid has an accessible
    name, plus its row count, row and column indices, column headers and, when the app marks
    one, a row header.
*   **Interactive cells work without a mouse.** Enter or F2 moves into the cell's content, Tab
    cycles inside it, Escape returns to the cell. Keys the content handles are not taken by
    the grid.
*   **No text is lost to truncation.** Text cut off with an ellipsis in a text cell or header
    shows in full in a tooltip on hover, keyboard focus and tap. Its accessible name always
    carries the full value.
*   **EN/IT switch at runtime.** One signal write changes the grid's texts, plurals, dates and
    numbers in every open grid, without a reload. An Italian set ships in the package and
    fails to compile if a key is missing.
*   **The grid adds no dependencies.** Its peers stay `@angular/core` and `@angular/common`.
*   **Phase 1 quality bars met** (`10-wj-grid.md`):
    *   360, 840 and 1280 px;
    *   keyboard only;
    *   screen reader;
    *   light, dark and forced colors;
    *   200 % font size;
    *   English and Italian;
    *   on 50 000 rows × 30 columns: scrolling no worse than the baseline taken before a1, and
        first paint under 200 ms, by the pass rule in Non-Functional Requirements.

## Non-Goals

*   **`@angular/aria` in any form.** It cannot handle virtual rows and would add peer
    dependencies.
*   **Connecting the grid to Rota's active language.** This comes with the first real Rota
    screen that uses the grid. It is a few lines, because `Language.active` is already a
    signal. There is also no Transloco adapter: Rota will use the package's EN and IT sets.
*   **Text keys for later phases** (sort labels, menus, filters, pagination). Each phase adds
    its own keys and their Italian texts.
*   **A template syntax for texts** (`{{name}}`). A key is a string, or a function when it
    needs parameters.
*   **A per-column list of keys the content keeps.** Content claims a key with
    `preventDefault()`. A column option waits for a real case.
*   **Behaviour for Space, Shift+Arrow and editing on Enter/F2.** These keys are reserved and
    do nothing for now; they arrive in phases 5 and 6.
*   **Tooltips on template cells.** The content belongs to the app.
*   **The phone layout from the phase 1 list.** It needs an issue of its own.
*   **Browse mode reading rows that are not rendered.** This is a limit of virtualisation;
    `aria-rowcount` gives the total.

## Open Questions

*   **Performance of per-row positioning.** Each rendered row gets its own static `transform`,
    written once when the row is created: a row's offset depends only on its index, so most
    scroll frames write nothing. No `will-change` is set on rows (one compositor layer per row
    would be the real cost). If the a1 measurement fails the pass rule (Non-Functional
    Requirements), the fallback is ready and keeps the element in place:
    *   `.window` comes back with one `translateY(first × rowHeight)`, and the single `@for`
        over `rendered` sits inside it;
    *   rows in range stay in normal flow;
    *   only the active row, while outside the range, gets `position: absolute` and
        `translateY(offsetOf(index) − windowTop)`.

    The element never changes parent, so the failure of Alternative D cannot happen.

Resolved during drafting:

*   **CI runners and Playwright:** the self-hosted `podman` runner is a persistent Ubuntu 24.04
    container whose runner runs as root, so `npx playwright install --with-deps chromium`
    works there and on GitHub-hosted runners (item 17).

*   **Ctrl+Home** goes to the first header cell. The WAI-ARIA pattern says "first cell of the
    first row", and the header is row 1.
*   **Accessible name:** `ariaLabel` and `ariaLabelledby` inputs, copied to the inner element
    with `role="grid"`. The host and the live region stay as they are. The TSDoc says that an
    `aria-label` written on `<wj-grid>` does not name the grid. A dev-mode warning fires when
    the grid has no name.
*   **Row headers** are off unless a column sets `rowHeader: true`. Every feature is off by
    default (`10-wj-grid.md`, Principles).
*   **Error and loading states:** the grid adds no Tab stop. Focusable content in the app's
    slot, such as a "Retry" button, is reachable on its own. The header cells are still
    rendered (at `tabindex=-1`); if a data cell had focus when the state switched, focus moves
    to the header cell of the active column (§ 2, "Moving DOM focus"). The empty state is
    different: the header is the grid's only content and stays usable (sorting, from phase 2),
    so its first cell is the Tab stop.
*   **Cmd:** `ctrl || meta` on every platform, without platform detection. Win+Home on
    Windows acts as Ctrl+Home; the OS usually takes that combination first.
*   **Ctrl+Home and the sticky header:** the header is always in view, so revealing a header
    cell scrolls nothing vertically. Ctrl+Home therefore also sets `scrollTop = 0`, so the top
    of the data is visible. ArrowUp from row 1 into the header does not scroll: the view keeps
    the rows the user was reading.
*   **Data replaced while a cell has focus:** focus follows the row by `rowKey`, and the view
    does not move. A data update never changes the scroll position. The next navigation key
    brings the row back into view.
*   **Browser tests:** Vitest browser mode with Playwright (Chromium headless) for the
    `wj-grid` test target. Real scroll, sticky header overlap, tooltip placement and truncation
    become specs.
*   **Quality bars per PR:** each PR runs the bars it can affect, and the last carries the full
    checklist. One sentence is added to the roadmap.

## Critical User Journeys (CUJs)

### CUJ 1: Move through a large grid by keyboard

*   **Given**: a grid with 50 000 rows, focus on a cell in row 10, column "Date".
*   **When**: the user presses Ctrl+End, then Ctrl+Home, then PageDown three times.
*   **Then**: focus lands on the last cell of row 50 000, which is scrolled into view and not
    hidden under the sticky header. Then it lands on the first header cell, and the view is
    back at the top of the data. Then it moves down by one
    screen of fully visible rows minus one, in the same column. A screen reader announces
    each new row index and the column header.

### CUJ 2: Scroll away and come back

*   **Given**: focus on a cell in row 200.
*   **When**: the user scrolls with the mouse wheel to row 20 000, then presses an arrow key.
*   **Then**: the focus never left row 200, because that row stayed in the DOM. The arrow key
    moves from row 200 and scrolls it back into view.

### CUJ 3: Data replaced under the focus

*   **Given**: a grid with `rowId` set, focus on row "shift-42" at position 7.
*   **When**: the app replaces the rows: first with a list where "shift-42" is at position 3,
    then with a list without it.
*   **Then**: the active cell follows "shift-42" to position 3, and DOM focus is restored on it
    in the same render. After it is removed, focus moves to the row at position 3, or the last
    row if the list is shorter. Focus moves only if the grid held it.

### CUJ 4: Use a button inside a row

*   **Given**: a column whose template contains an "Edit" button and a "Delete" link.
*   **When**: the user tabs into the grid, presses Enter on that cell, presses Tab, then
    Escape, then Tab again.
*   **Then**: Enter focuses "Edit". Tab moves to "Delete" and wraps back to "Edit". Escape
    returns focus to the cell. The final Tab leaves the grid and does not walk through other
    rows' buttons.

### CUJ 5: Read a truncated value

*   **Given**: a narrow "Notes" column whose text is cut off with an ellipsis.
*   **When**: the user hovers the cell, or reaches it with the arrow keys, or taps it on a
    phone.
*   **Then**: a tooltip shows the full text and stays while hovered. Escape closes it. A screen
    reader reads the full text as the cell's name in every case.

### CUJ 6: Switch language at runtime

*   **Given**: a grid with a boolean column and a date column, in English.
*   **When**: the app's language switch changes to Italian.
*   **Then**: without a reload, "Yes" becomes "Sì" and 11/10/2026 becomes 10/11/2026. Every
    other open grid changes too.

## Technical Plan (Architecture)

### Shape of the change

The grid gets two pieces of state that everything else follows:

- **`activeCell`**: a signal inside the grid holding `{ rowKey, columnId, row, col, mode }`.
  - `row` and `col` are the last known indices, used to recover when the key or the column
    disappears.
  - `row` 0 is the header row; data row *i* is `row` *i + 1*, matching `aria-rowindex` − 1.
  - `mode` is `navigation` or `interaction`.
- **`WjGridIntl`**: an injectable shared by all grids, holding the signals `texts` and
  `locale`.

Pure functions decide what happens; the component only applies their results to the DOM.

```text
          keydown / focusin / click               rows input / columns input
                    │                                       │
                    ▼                                       ▼
        ┌───────────────────────┐              ┌─────────────────────────┐
        │ nextCell()  (pure)    │              │ recoverFocus()  (pure)  │
        │ key + mods + dims     │              │ old activeCell + new    │
        │   → new position      │              │ rows/cols → new position│
        └──────────┬────────────┘              └────────────┬────────────┘
                   └──────────────┐          ┌──────────────┘
                                  ▼          ▼
                          ┌──────────────────────────┐
                          │ activeCell (signal)      │
                          └──┬───────────┬───────────┘
                             │           │
        reveal after focus   │           │ rendered = range ∪ {focused row}
        (keys only)          │           ▼
                             │   ┌──────────────────────────────┐
                             │   │ one @for, rows in data order │
                             │   │ each row translateY(offset)  │
                             │   └──────────────┬───────────────┘
                             ▼                  ▼
                    ┌──────────────────────────────────────────┐
                    │ afterRenderEffect: tabindex 0 on active   │
                    │ cell; focus() it if the grid holds focus  │
                    └──────────────────────────────────────────┘

        WjGridIntl { texts, locale }  ──►  resolved columns (formatters, boolean words)
                                       ──►  tooltip texts
```

### 1. Texts and locale (PR b′)

- **`WjGridTexts`** is an interface listing every key. In phase 1 it has `yes` and `no` (the
  boolean words). Each key is a `string`, or a function when it needs parameters. The phase 1
  inventory is closed at those two: no interaction-mode hint is added, because the
  interaction mode is entered with standard keys and the screen reader announces the focus
  moving into the content.
- **`WjGridTextSet`** = `{ locale: string; texts: WjGridTexts }`. The package exports
  `WJ_GRID_EN` (`locale: 'en'`) and `WJ_GRID_IT` (`locale: 'it'`). Each is typed as a full
  `WjGridTextSet`, so a missing key is a compile error.
- **`WjGridIntl`** (`providedIn: 'root'`) exposes:
  - `texts: Signal<WjGridTexts>` and `locale: Signal<string>`, both read-only;
  - `use(set, overrides?)`, which swaps both in one write.

  Its initial value is the English texts with the app's `LOCALE_ID`, so formatting does not
  change for an app that never calls `use`.
- **`resolveColumn`** takes the locale and the texts. The `resolved` computed reads
  `intl.locale()` and `intl.texts()` instead of the static `LOCALE_ID`, so `use()` rebuilds the
  formatters. The boolean type gets a default format from `yes` and `no`. `null` and
  `undefined` stay empty.
- **`WjIntl`** in `@wj/ui` loses its six "Data grid" keys, in a separate commit.

### 2. Rendering, roles and focus (PR a1)

**Rows.**
- The `.window` block with its single `translateY` is removed.
- `rendered` is a computed: the visible range from `visibleRange()`, plus the active data row
  when it is outside that range, sorted by index.
- One `@for` over `rendered`, tracked by `rowKey`, renders each row positioned absolutely inside
  `.sizer`, with `transform: translateY(offsetOf(index))`.
- `offsetOf(index)` is `index × rowHeight` today. It is the only place that knows row heights,
  ready for phase 3.
- Because the active row is always in the same list and never changes parent, Angular keeps
  its element. Scrolling only adds and removes the other rows around it, so the browser keeps
  focus on it.
- Keeping the element is not the same as keeping focus. When the relative order of rendered
  rows changes (a re-sort), Angular's `@for` may move the active row's element with a detach
  and `insertBefore`, and every browser then drops focus to `<body>`. The grid restores it in
  the same render (see "Moving DOM focus"); the cost is one blur and focus pair. In a2, a
  re-sort while an input in a cell is being typed into blurs that input. `Element.moveBefore`
  would remove this cost once Angular uses it.

**Roles and attributes.**
- The roles change from `table`/`row`/`columnheader`/`cell` to
  `grid`/`row`/`columnheader`/`gridcell`.
- The grid element gets:
  - `aria-readonly="true"` (no editing yet);
  - `aria-label` / `aria-labelledby` from the new inputs `ariaLabel` and `ariaLabelledby`;
  - the existing `aria-rowcount` and `aria-colcount`.
- Every cell and header gets `aria-colindex`.
- A column with the new flag `rowHeader: true` renders `role="rowheader"`.

**Tab stop.**
- Exactly one cell, the active one, has `tabindex="0"`; every other cell has `-1`. The value is
  a template binding (`tabIndexOf(row, col)`), not written by an effect.
- Before any interaction, the active cell is the first data cell, or the first header cell when
  there are no rows.
- In the error and loading states no data cell exists; the header cells are rendered with
  `tabindex=-1`. The grid has no Tab stop, and focusable content in the app's slot is
  reachable on its own.
- The host has `tabindex="-1"`. Chromium otherwise makes a scroll container with no tabbable
  descendant a Tab stop of its own, which would happen in loading and error whenever the
  columns overflow sideways. When the host itself receives focus (a click on its scrollbar or
  padding), it forwards focus to the active cell if that cell is rendered.

**Navigation.**
- `nextCell(position, key, modifiers, dims)` is a pure function in `grid-navigation.ts`, next to
  `visible-range.ts`.
- `dims` = `{ rowCount, colCount, pageRows, rtl }`.
- It returns the new `{row, col}`; `'reserved'` for a key the grid keeps for a later phase;
  or `null` for a key the grid does not handle.
- Key table: as in the Goals; Left and Right swap when `rtl`.
- Space, Shift+Space and Shift+Arrow return `'reserved'`: the handler prevents their default
  (which would page-scroll the host and slide the active cell out of view) and moves nothing.
  Phase 5 gives them behaviour.
- Enter and F2 return `null`; they belong to the interaction mode (section 3). Alt
  combinations, and Ctrl with an arrow or PageUp/PageDown, return `null` and stay with the
  browser and the OS.
- **Since #265** ([header menu](./wj-grid-265-header-menu.md), D1): on a header with a menu,
  Alt+ArrowDown, Shift+F10 and the ContextMenu key open that menu, handled before the navigation
  keys; on any other cell they still stay with the browser.
- `pageRows` = ⌊(viewport height − header height) / row height in px⌋ − 1, minimum 1. The row
  and header height is `rowHeight()` × the existing `rootFontSize` signal; the viewport is the
  existing `viewportHeight` signal. Both follow the font size, so the result is right at 200 %.

**Key handling.**
- One `keydown` listener on the host.
- In navigation mode it handles a key only when `e.target` is the cell element itself. Keys
  typed into a widget inside a cell (an input in a template) are left to the widget, so the
  caret moves and focus stays. Until a2, such widgets stay in the Tab order (README).
- It ignores events already `defaultPrevented`, and, in interaction mode, events from inside the
  cell other than the keys listed in section 3.
- When `nextCell` returns a position, the handler:
  1. calls `preventDefault()`;
  2. updates `active`, taking the keys from the row and column at the new indices;
  3. marks that the new cell must be revealed.
- When it returns `'reserved'`, the handler calls `preventDefault()` only.

**Moving DOM focus.**
- "The grid holds the focus" is the `hasFocus` flag:
  - `focusin` on a cell of this host sets it;
  - `focusout` decides in a microtask. The flag stays set when `document.activeElement` is
    inside a cell of this host, or when the target is no longer connected (a removed node).
    Otherwise it is cleared. A node moved by a re-sort needs no rule of its own: the effect
    has refocused it before the microtask runs, so `document.activeElement` is the cell again.
    (A rule keeping the flag whenever focus is on `<body>` was dropped during a1: a click on a
    part of the page that cannot take focus would leave the flag set, and the next data change
    would take focus back.) Focus moving to a "Retry" button in the state slot clears it,
    because that button is not in a cell.
  - "A cell of this host" means `target.closest('[data-wj-grid-cell]')` whose own
    `closest('wj-grid')` is this host, so a grid nested in a cell template does not cross-talk
    with its parent.
- An `afterRenderEffect` reads `active()`, `rendered()` and `state()`. It looks for the target
  cell: the active cell, or, when that cell is not rendered (error or loading), the header
  cell of the active column.
- It refocuses only when `hasFocus` is set and `document.activeElement` is `<body>`, `null` or
  inside a cell of this host other than the target. If focus is anywhere else on the page, it
  clears `hasFocus` and does nothing, so the grid never takes focus back from an outside
  field. It calls `focus({ preventScroll: true })`.
- `afterRenderEffect` runs in the same tick as the render, before the `focusout` microtask, so
  a re-sort that blurred the active cell is refocused before the flag is decided.
- After focusing, when the key handler asked for it, the same effect reveals the cell:
  - Ctrl+Home sets `host.scrollTop = 0`, then reveals on the inline axis only;
  - every other move calls `scrollIntoView({ block: 'nearest', inline: 'nearest' })`. This
    scrolls both axes (a narrow screen scrolls sideways to the cell), follows RTL, and honours
    `scroll-padding-top`.

  Data changes never ask for a reveal, so they never move the view.
- Key handlers never call `focus()` themselves, so they never race with rendering. The active
  row is always rendered, so the element exists after the next render.

**Syncing from the DOM.**
- A `focusin` listener finds the cell of this host with `closest('[data-wj-grid-cell]')` and
  reads its `data-row` and `data-col`.
- If that is not the active cell, it updates `active`.
- This covers mouse clicks and the app focusing something inside a cell.
- Focus on the host itself is forwarded (see "Tab stop").

**Data changes.**
- `activeCell` is a `linkedSignal` over the row keys and column ids. It calls `recoverFocus`, a
  pure function in `grid-navigation.ts`, in the same computation, so the template never reads a
  stale position.
- Before the first move, rows that arrive after an empty load move the active cell from the
  header to the first data row.
- Row: found by `rowKey`. If gone, the old `row` index clamped to the new count. With no rows,
  the first header cell.
- Column: found by `columnId`. If gone, the old `col` index clamped.
- `rowKey` comes from `rowId`, else from the row object. Without `rowId`, an immutable update
  therefore recovers by index.
- The view does not move. A data update never changes `scrollTop`; the focused row is rendered
  at its new offset, even out of view, and the next navigation key scrolls to it.
- In dev mode the grid warns once about duplicate row keys.

**Sticky header.**
- `scroll-padding-top` on the host equals the header height (bound from the row height), so
  `scrollIntoView` keeps the active cell below the header (WCAG 2.4.11).

**Focus ring.**
- An outline with a negative `outline-offset`, because `.cell` clips with `overflow: hidden`.
- New token `--wj-grid-focus-ring-color`:
  - default `currentColor`;
  - `Highlight` in forced colors;
  - `--mat-sys-primary` in `theme/material.scss`;
  - listed in the README.

**Live region.** The error slot drops `role="alert"` inside the `aria-live` region, so it is
announced once.

### 3. Interactive cells (PR a2)

**Keeping widgets out of the Tab order.**
- In navigation mode, focusable elements inside cells get `tabindex="-1"`:
  - `a[href]`, `button`, `input`, `select`, `textarea`, `summary`, `iframe`, `audio[controls]`,
    `video[controls]`;
  - `[tabindex]`, `[contenteditable]`.
- `data-wj-grid-tabindex` keeps each element's original `tabindex` attribute, or marks that it
  had none.
- One `MutationObserver` on the host (`childList`, `subtree`) parks the unmarked elements as
  soon as they are in the DOM: with new rows, and with content a template renders later (`@if`,
  `@defer`, async data). It was first planned in the `afterRenderEffect`, but a1's effect does
  not run again after the render that follows the first measurement, so the rows added then
  kept their widgets in the Tab order; the observer does not depend on render timing.
- `inert` is not used: it hides content from assistive technology.

**Entering interaction mode.**
- Enter or F2 on a cell with focusable content sets `mode = 'interaction'`. The cell is the
  active one, which may be ahead of DOM focus when keys come fast (an arrow then Enter).
- That cell's widgets get their original `tabindex` back, and the first one is focused.
- On a cell without focusable content, Enter and F2 do nothing.
- A click on a widget in a cell enters interaction mode through the `focusin` sync, as does the
  app focusing one.

**Keys in interaction mode.** The grid handles only:
- **Tab and Shift+Tab:** cycle through that cell's widgets, wrapping at both ends;
- **Escape:** navigation mode again; widgets go back to `-1` and focus returns to the cell;
- **F2:** the same as Escape (a toggle).

Every other key belongs to the content. A key the content handled with `preventDefault()` is
never taken by the grid, in either mode.

**Leaving the cell.**
- If focus leaves the cell in interaction mode (a click elsewhere, or the content's own logic),
  the grid returns to navigation mode and resets the widgets to `-1`.
- With `rowId`, a data update that keeps the row's key updates the template's context and keeps
  its elements, so focus stays on the widget. A re-sort that moves the row blurs the widget
  (§ 2, "Rows"); the grid then refocuses the same widget and stays in interaction mode.
- If the update re-creates the row (its key changed) while focus is inside a widget, the focus
  is lost. The focus flag is still set, so recovery refocuses the cell in navigation mode.

**Focus trap (WCAG 2.1.2).** Cycling inside a cell holds focus on purpose, and Escape always
releases it. The Escape route is shown in the demo and in the TSDoc.

### 4. Tooltips for truncated text (PR c)

**The element.**
- One tooltip element per grid, in the template: a `div` with `popover="manual"`,
  `aria-hidden="true"` and the `--wj-grid-tooltip-*` tokens.
- It sits in the top layer, so the host's `overflow: auto` does not clip it.

**When it shows.**
- A delegated `pointerover` and `focusin` listener on the host finds the cell or header under
  the event.
- Only text cells (no `cell` template) and headers count.
- The test is `scrollWidth > clientWidth` on that one element, at that moment. Nothing is
  measured during scroll and nothing is cached, so resize and 200 % font need no invalidation.
- If the text is cut off, the tooltip gets the full text. It is placed below the cell, or above
  it when there is no room, using `getBoundingClientRect`.

**Showing and hiding.**
- It shows after a short delay on hover, and at once on keyboard focus or tap.
- It hides:
  - when the pointer leaves the cell (`pointerout`, delegated), after a delay, so the pointer
    can move onto the tooltip and keep it open;
  - on `focusout`;
  - on scroll, when opened by the pointer; opened by focus, it follows its cell while the cell
    is in view (a key move scrolls to reveal it), and a resting pointer does not take it over;
  - on Escape.
- The first Escape closes the tooltip and stops the event. The next Escape works as usual, for
  example leaving interaction mode (WCAG 1.4.13).

**Touch.** A tap focuses the cell through the normal `focusin` path, so it shows the tooltip.
Long press stays free for the phase 5 context menu.

**Accessible name.**
- CSS ellipsis does not change the text node, so the accessible name already holds the full
  text, and no `aria-label` is added.
- A spec checks that the text content of a truncated cell equals the full value.

### 5. Demonstration and measurement

`/dev/patterns` gains, per PR:

- **b′:**
  - an effect that follows the app's active language and calls `intl.use(WJ_GRID_IT)` /
    `use(WJ_GRID_EN)`, so the app's existing language switch changes the grid texts, the
    locale and the demo headers together;
  - a boolean column, and a second small grid to show two grids switching at once.
- **a1:**
  - an `ariaLabel`;
  - a `rowHeader` column;
  - a read-out of the last focused cell (row and column header);
  - a performance harness on a generated 50 000 rows × 30 columns data set, with a "measure"
    control:
    - time to first frame: `performance.now()` from setting the rows to the first
      `requestAnimationFrame` after render;
    - frame deltas: sampled during a programmatic scroll, reduced to the share of dropped
      frames, p95 and max (Non-Functional Requirements).

  The baseline is measured on the code before a1's grid changes (commit 2) and recorded in
  its PR. It is the only reference; the spike's numbers in ADR-0007 are not compared.
- **a2:** a column with an "Edit" button and a link.
- **c:** a narrow "Notes" column with long text.

### 6. Public API added

| Item | Kind | PR |
| --- | --- | --- |
| `WjGridIntl`, `WjGridTexts`, `WjGridTextSet`, `WJ_GRID_EN`, `WJ_GRID_IT` | exports | b′ |
| `ariaLabel`, `ariaLabelledby` | grid inputs | a1 |
| `rowHeader` | `WjGridColumn` field | a1 |
| `--wj-grid-focus-ring-color` | token | a1 |
| `--wj-grid-tooltip-background`, `--wj-grid-tooltip-color` | tokens | c |

**Breaking changes:**
- The roles `table`/`cell` become `grid`/`gridcell`.
- Booleans show "Yes"/"No" instead of "true"/"false".
- Six keys are removed from `WjIntl`.

### 7. Documentation changes

**`10-wj-grid.md`**
- Principles:
  - `@angular/aria` becomes "own implementation";
  - the Transloco adapter, here and in Phase 10, becomes "the app picks the package's set and
    locale";
  - `{{name}}` becomes "a string, or a function for parameters".
- Decisions:
  - "@angular/aria maturity" and "Base: own layout" are updated;
  - new entries "Focus model" and "Texts delivery".
- Phase 1: issue numbers on the bullets.
- Quality bars: one sentence on phases split into several PRs.

**ADR-0007**
- One-line amendment: flex, not CSS Grid.
- The "recycled rows" claim is narrowed to what the spike proved.

The documentation lands as the first commit of b′, so the later PRs implement agreed text.

## Alternatives Considered

### Focus model

#### Alternative A: `aria-activedescendant` on the grid container

*   **Pros**: DOM focus stays on one element, so a cell leaving the DOM never drops focus. The
    simplest model while cells hold only text.
*   **Cons**:
    *   It does not solve interactive cells: Enter/F2 must move real focus into the content, and
        then the cell must exist in the DOM anyway.
    *   Screen readers support `aria-activedescendant` in grids less evenly than real focus.
    *   An id that points to a removed cell is invalid ARIA state.
*   **Reason for Rejection**: Rejected by author: it postpones the virtualisation problem to the
    moment the user presses Enter, and adds a less supported announcement path.

#### Alternative B: let focus drop to the host and restore it when the row returns

*   **Pros**: no exception in rendering; the window stays a single translated block.
*   **Cons**:
    *   Each drop moves focus to the grid, and the screen reader announces the whole grid.
    *   An input inside a cell receives `blur` while the user is typing, only because they
        scrolled.
    *   Phase 6 editing would inherit this class of bug.
*   **Reason for Rejection**: Rejected by author: the complexity moves from rendering into focus
    bugs that are harder to test.

#### Alternative C: prevent scrolling past the focused row

*   **Pros**: the focused row can never leave the DOM.
*   **Cons**: it blocks people who scroll only to look, and breaks what a table is expected to
    do.
*   **Reason for Rejection**: Rejected by author: it breaks basic scrolling to protect focus.

#### Alternative D: keep the focused row in a second block outside `.window`

*   **Pros**: a small change; the window block stays untouched.
*   **Cons**: when the focused row re-enters or leaves the window, it moves between two `@for`
    blocks, so Angular destroys and re-creates its element, and focus falls to `<body>`. This
    is the failure the design must avoid. The spike's claim "keeps focus over recycled rows"
    does not cover it, because the spike reused DOM nodes and Angular's `@for` does not.
*   **Reason for Rejection**: Rejected after review: it does not keep focus, which is the reason
    it exists.

### Keyboard model

#### Alternative E: `@angular/aria` behind the grid's own directives

*   **Pros**: a maintained implementation of the WAI-ARIA grid pattern; less keyboard code of our
    own.
*   **Cons**:
    *   Its grid builds cells only from rendered rows, so Ctrl+End means "last rendered row".
    *   It has no PageUp/PageDown.
    *   Its recovery after stale state picks a rendered position, which under virtualisation is
        a different data row.
    *   It imports `@angular/cdk/bidi` and requires `@angular/cdk` at exactly 22.2.5, adding two
        peer dependencies to a package that promises `@angular/core` and `@angular/common` only.
    *   "Working without it" would need a second keyboard implementation and a second test
        matrix.
    *   It is a developer preview.
*   **Reason for Rejection**: Rejected after review: it cannot navigate virtual rows, and it
    changes the package's dependency promise. Reconsider when it is stable and supports
    virtualisation.

### Interactive cells

#### Alternative F: `inert` on widgets inside cells

*   **Pros**: one attribute removes widgets from the Tab order, with no bookkeeping.
*   **Cons**: `inert` also hides the content from assistive technology and blocks clicks.
*   **Reason for Rejection**: Rejected after review: it makes cell content invisible to screen
    readers.

#### Alternative F2: intercept Tab in navigation mode, as well as parking widgets

*   **Pros**: it also covers a widget the app inserts into a cell after render. Such a widget is
    not parked until the set of rendered rows changes.
*   **Cons**: the grid must manage leaving itself, with tab guards before and after it or a
    computed next focusable on the page. That is the fragile part. With widgets parked, it
    changes nothing in the normal case.
*   **Reason for Rejection**: Rejected by author: parking alone gives one Tab stop. The gap for
    widgets added after render is closed in a2 by the `MutationObserver` that parks them, so
    the grid still never manages leaving itself.

#### Alternative G: a per-column list of keys the content keeps

*   **Pros**: explicit, declarative control for unusual widgets.
*   **Cons**:
    *   No phase 1 case needs it.
    *   The platform already has the mechanism: content that handles a key calls
        `preventDefault()`, and the grid ignores such events.
    *   An option shipped now becomes public API to keep.
*   **Reason for Rejection**: Rejected by author: it waits for a real case, and adding it later
    does not break anything.

### Truncated text

#### Alternative H: `aria-label` with the full value on truncated text cells

*   **Pros**: makes the full value explicit to assistive technology.
*   **Cons**: not needed, because CSS ellipsis leaves the text node whole. On template cells it
    would override the content's own accessible name.
*   **Reason for Rejection**: Rejected after review: it adds nothing for text cells and causes
    harm for template cells.

#### Alternative I: the native `title` attribute

*   **Pros**: zero code.
*   **Cons**:
    *   No display on keyboard focus or touch.
    *   No styling through tokens.
    *   Some screen readers read it as well as the text, so the value is heard twice.
*   **Reason for Rejection**: Rejected after review: it fails the keyboard and touch
    requirement.

#### Alternative J: a tooltip positioned inside the grid, or through the CDK overlay

*   **Pros**: inside the grid there is no top-layer API to rely on. The CDK overlay is a known
    positioning engine.
*   **Cons**: the host's `overflow: auto` clips a tooltip placed inside the grid. The CDK would
    become a dependency of the grid.
*   **Reason for Rejection**: Rejected after review: the Popover API puts the tooltip in the top
    layer with no dependency.

### Texts and locale

#### Alternative K: Rota fills `WjGridIntl` from its Transloco catalogue

*   **Pros**: Rota's translators edit grid texts in the same files as the rest of the app. This
    is what the roadmap says today.
*   **Cons**: with an Italian set inside the package, the Italian texts would exist twice and
    drift apart. It also needs an adapter for each key.
*   **Reason for Rejection**: Rejected by author: Rota uses the package's sets and overrides
    only where its wording differs.

#### Alternative L: `{{name}}` template strings with a parser

*   **Pros**: keys are plain strings, so they can be copied from a JSON catalogue. This is what
    #258 asks for.
*   **Cons**:
    *   No phase 1 key has parameters.
    *   A parser and a plural syntax would be infrastructure with no user, and a missing
        parameter fails only at run time.
*   **Reason for Rejection**: Rejected by author: a key is a string, or a function when it needs
    parameters. The cost accepted: an app translating from JSON into a third language writes
    one line of code per parameterised key.

#### Alternative M: a `WjIntl`-style class with mutable fields and a `Subject`

*   **Pros**: the same pattern as the existing `WjIntl` in `@wj/ui`.
*   **Cons**: every grid would have to subscribe and mark itself for check. A single field
    changed on its own leaves the set half-updated.
*   **Reason for Rejection**: Rejected after review: signals update open grids with no extra
    code, and `use()` swaps texts and locale in one write.

#### Alternative N: keep the "Data grid" keys in `WjIntl`

*   **Pros**: no breaking change in `@wj/ui`.
*   **Cons**: a second place for grid texts. Nothing reads it, and `wj-grid` cannot read it,
    because it must not import from `@wj/ui`.
*   **Reason for Rejection**: Rejected by author: it misleads whoever translates the grid.

### Delivery

#### Alternative O: one issue and one PR for all of #258

*   **Pros**: the template is changed once; there is no ordering between PRs.
*   **Cons**:
    *   It mixes four pieces of work with different risks in one review.
    *   Reverting the keyboard work would revert the locale fix too.
*   **Reason for Rejection**: Rejected by author: split into b′ → a1 → a2 → c.

#### Alternative P: fold `WjGridIntl` into the keyboard PR, or defer it to phase 2

*   **Pros**: folding avoids a PR with two keys. Deferring avoids building a text system for two
    keys.
*   **Cons**:
    *   Folding adds an unrelated change to the riskiest review.
    *   Deferring leaves en-US dates and "true"/"false" in Italian through phase 1.
    *   A `locale` input added now and moved into `WjGridIntl` later would be a breaking change.
*   **Reason for Rejection**: Rejected by author: b′ ships first, small and independent.

#### Alternative Q: text keys for later phases added now

*   **Pros**: the catalogue looks complete from the start.
*   **Cons**: keys for menus, filters and pagination that do not exist yet. Their wording would be
    guessed and then changed.
*   **Reason for Rejection**: Rejected by author: each phase adds its own keys.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Performance.**
    *   **Data set:** 50 000 rows × 30 columns, from the harness (item 29).
    *   **Environment:** the bench app (`client/projects/wj-grid-bench`, #271), production-built
        and served by `npm run bench:grid:serve`. Until #271 PR 1 the harness ran on
        `/dev/patterns` under `ng serve` (a development build, which overstates costs); baseline
        and result always run on the same build, machine and display, so the comparison holds.
    *   **Metrics:** share of dropped frames (a frame delta above 1.5 × the median delta of the
        run, so the rule works at 60 and at 120 Hz), p95 and max delta, and time to first
        frame. The mean delta is reported for information only.
    *   **Protocol:** one warm-up run plus 5 runs, median reported; window 1280×800, device
        pixel ratio 1, DevTools closed. The run is manual, not in CI.
    *   **CI:** from #271 PR 2, CI reports first paint, sort, and main-thread cost and long
        frames while scrolling, gated against budgets once calibrated (PR 3)
        ([design](./wj-grid-271-performance-benchmark.md)). Frame rate stays manual.
    *   **End point:** since #271 PR 2, "time to first frame" ends at the settled end point: after
        the layout and paint of the last frame in which Angular rendered, so any re-render that
        `ResizeObserver` callbacks cause is counted (`timeToRender` in `grid-measure.ts`). Medians measured before #271 PR 2
        stopped at the first frame and are not comparable; the #271 PR 2 description records
        both end points' medians on one build.
    *   **Pass rule:** against the baseline measured on a1's commit 2: dropped share ≤ baseline
        + 2 points, p95 ≤ baseline × 1.10, and median time to first frame < 200 ms.
    *   **Recording:** a table in the a1 PR with machine, OS, browser version, refresh rate and
        the numbers per run, for baseline and result.
    *   **On a miss:** apply the fallback in Open Questions and measure again; if it still
        fails, a1 is not merged and the author decides.
    *   **Keyboard:** holding ArrowDown or PageDown keeps up with key repeat.
    *   **Cost of the tooltip:** one layout read per pointer or focus event, on one element.
*   **Accessibility.** WCAG 2.2 AA, including:
    *   2.1.1 and 2.1.2 (keyboard, no trap);
    *   2.4.3 (focus order);
    *   2.4.7 (focus visible);
    *   2.4.11 (focus not obscured);
    *   1.4.13 (content on hover or focus);
    *   1.4.4 and 1.4.10 (200 % text, 360 px).

    Screen readers checked: NVDA with Chrome and with Firefox, and VoiceOver with Safari, using
    a script of expected announcements recorded in each PR.
*   **Dependencies.** Package peers unchanged (`@angular/core`, `@angular/common`). New *dev*
    dependencies in `client/`: `@vitest/browser-playwright` and `playwright`.
*   **Rollout and rollback.**
    *   The package is not published yet, and its only consumer is the `/dev/patterns` demo, so
        breaking changes are listed in each PR rather than versioned.
    *   PRs revert in reverse order (c, a2, a1, b′). Reverting a1 forces reverting a2 and c.
    *   b′ reverts on its own.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Paths are relative to the repository root. Each PR starts from the latest `develop` on a branch
`258-<slug>`. Commit messages start with `#258`. Specs that cover a CUJ or WCAG criterion name
it.

### PR b′ — texts and locale (`258-grid-texts`, "Part of #258")

#### 1. `docs/analysis/10-wj-grid.md` (Modify) — first commit

*   **Type / Scope**: analysis document.
*   **Proposed Changes**: all the edits listed in Technical Plan § 7:
    *   Principles: own keyboard implementation; app picks the package's set and locale; key =
        string or function.
    *   Phase 10: the Transloco adapter becomes "the app picks the package's set and locale".
    *   Decisions:
        *   "@angular/aria maturity": taken, not used; reconsider when it is stable and
            supports virtualisation.
        *   "Base: own layout": `grid`/`gridcell` from #258.
        *   New entry "Focus model (taken, #258)": roving tabindex, logical
            `(rowKey, columnId)`, focused row kept rendered, view does not move on data change.
            One line per rejected alternative A–E.
        *   New entry "Texts delivery (taken, #258)": `WjGridIntl` with `texts` + `locale`,
            package EN/IT sets, keys added per phase. Rejected alternatives K–N.
    *   Phase 1: issue numbers on the bullets (#255, #256, #257, #258). The phone layout gets a
        "no issue yet" note. The interactive-content bullet loses "a column can declare which
        keys its content keeps" and says instead: "content keeps a key by calling
        `preventDefault()`; a per-column option waits for a real case".
    *   Quality bars: "A phase delivered in several PRs runs in each PR the bars that PR can
        affect; the closing PR carries the full checklist."
*   **Why**: CLAUDE.md requires analysis and code to agree in the same change. The later PRs
    implement agreed text.

#### 2. `docs/analysis/adr/0007-wj-ui-library.md` (Modify) — first commit

*   **Type / Scope**: ADR amendment.
*   **Proposed Changes**:
    *   Line 29: "laid out with CSS Grid" becomes "laid out with flex rows".
    *   Lines 53–55: the "recycled rows" claim is narrowed. The spike kept focus by reusing a
        fixed pool of DOM nodes. The Angular implementation keeps focus by always rendering the
        focused row in the same `@for` (#258).
    *   Add a dated amendment line.
*   **Why**: the ADR makes claims the code contradicts.

#### 3. `client/projects/wj-grid/src/wj-grid-intl.ts` (Create)

*   **Type / Scope**: TypeScript, public API.
*   **Proposed Changes**:
    ```text
    // types imported from ./wj-grid-texts (item 4)
    @Injectable({ providedIn: 'root' })
    class WjGridIntl {
      readonly texts: Signal<WjGridTexts>
      readonly locale: Signal<string>
      use(set: WjGridTextSet, overrides?: Partial<WjGridTexts>): void
    }
    ```
    *   The initial state is `WJ_GRID_EN.texts` with `inject(LOCALE_ID)` as locale.
    *   `use` writes a single private signal `{ locale, texts: { ...set.texts, ...overrides } }`.
        `texts` and `locale` are `computed` from it, so they change in the same write.
    *   TSDoc covers:
        *   how to switch at runtime;
        *   how to override one key;
        *   how to set an app-wide default:
            `provideAppInitializer(() => inject(WjGridIntl).use(WJ_GRID_IT))`;
        *   the rule that a key needing parameters is a function, with plurals written using
            `Intl.PluralRules(locale)` and falling back to `other`.
*   **Why**: the single source of the grid's words and locale (Technical Plan § 1).

#### 4. `client/projects/wj-grid/src/wj-grid-texts.ts` (Create)

*   **Type / Scope**: TypeScript constants, public API.
*   **Proposed Changes**:
    *   The types, declared here so that `wj-grid-intl.ts` imports from this file and there is
        no import cycle:
        ```text
        interface WjGridTexts {
          yes: string;   // boolean true, e.g. "Yes"
          no: string;    // boolean false, e.g. "No"
        }
        interface WjGridTextSet { readonly locale: string; readonly texts: WjGridTexts }
        ```
    *   `WJ_GRID_EN: WjGridTextSet = { locale: 'en', texts: { yes: 'Yes', no: 'No' } }`
    *   `WJ_GRID_IT: WjGridTextSet = { locale: 'it', texts: { yes: 'Sì', no: 'No' } }`

    Both are typed `WjGridTextSet`, so a missing key fails `tsc`. Plain constants, so unused
    sets are tree-shaken (`sideEffects: false`).
*   **Why**: the built-in English set, and the Italian set that shows the boolean words and the
    locale come from `WjGridIntl`.

#### 5. `client/projects/wj-grid/src/wj-grid-intl.spec.ts` (Create)

*   **Type / Scope**: unit test.
*   **Proposed Changes**:
    *   The default locale equals `LOCALE_ID`.
    *   `use(WJ_GRID_IT)` changes both signals together: one `effect` run sees the Italian
        texts with the `it` locale, never a mixed state.
    *   Overrides are applied over the set.
    *   Every set has the same keys, and none is empty. The check loops over `WJ_GRID_EN` keys
        against each exported set, covering extra keys and empty strings that types miss.

#### 6. `client/projects/wj-grid/src/resolve-column.ts` (Modify)

*   **Type / Scope**: TypeScript.
*   **Proposed Changes**:
    *   The signature becomes `resolveColumn(column, locale, texts)`.
    *   `defaultFormat` gets a `boolean` case: `true` gives `texts.yes`, `false` gives
        `texts.no`, anything else uses `plain(v)`.
    *   The comment waiting for #258 is removed.
*   **Why**: boolean words and locale come from `WjGridIntl`.

#### 7. `client/projects/wj-grid/src/resolve-column.spec.ts` (Modify)

*   **Type / Scope**: unit test.
*   **Proposed Changes**: pass a locale and texts. The existing locale cases for dates and
    numbers (lines 30-40, including `it-IT` → `1234,5` and `9 mar 2026`) stay, updated only for
    the new signature. New cases:
    *   boolean `true` and `false` with EN and IT texts;
    *   `null` stays empty.

#### 8. `client/projects/wj-grid/src/wj-grid.ts` (Modify)

*   **Type / Scope**: Angular component.
*   **Proposed Changes**:
    *   Replace `inject(LOCALE_ID)` with `inject(WjGridIntl)`.
    *   `resolved` reads `intl.locale()` and `intl.texts()`.
*   **Why**: a language switch rebuilds the formatters of open grids.

#### 9. `client/projects/wj-grid/src/wj-grid.spec.ts` (Modify)

*   **Type / Scope**: component test.
*   **Proposed Changes**: new spec, "switches texts and locale at runtime (CUJ 6)". It renders a
    boolean and a date column, calls `intl.use(WJ_GRID_IT)`, runs change detection, and expects
    `Sì` and the Italian date in the same rendered cells.

#### 10. `client/projects/wj-grid/src/public-api.ts` (Modify)

*   **Proposed Changes**: export `WjGridIntl`, `WJ_GRID_EN` and `WJ_GRID_IT`. Export the types
    `WjGridTexts` and `WjGridTextSet`.

#### 11. `client/projects/wj-grid/README.md` (Modify)

*   **Proposed Changes**: a new "Texts and locale" section covering:
    *   the default behaviour;
    *   `use(WJ_GRID_IT)`;
    *   overriding one key;
    *   the rule for keys with parameters.

    It also notes the boolean default format.

#### 12. `client/projects/wj-ui/src/core/intl.ts` (Modify) — separate commit

*   **Type / Scope**: `@wj/ui`.
*   **Proposed Changes**:
    *   Delete the "Data grid" block (`sortAscending`, `sortDescending`, `selectRow`,
        `selectAllRows`, `noRows`, `loadingRows`).
    *   The `// Data grid` comment goes with the block; the class TSDoc is unchanged.
    *   The commit message lists it as a breaking change of `@wj/ui`.
*   **Why**: one place for grid texts. No code reads these keys.

#### 13. `client/projects/rota/src/app/dev/patterns/patterns.ts` and `patterns.html` (Modify)

*   **Type / Scope**: demo page.
*   **Proposed Changes**:
    *   Add an `active: boolean` field to `GridSample`, with a column of `type: 'boolean'`.
        Values: `true`, `false`, `true` in the three `gridRows`; `index % 3 !== 0` in the
        generated rows.
    *   No toggle of its own. The page adds
        `effect(() => intl.use(this.language() === 'it' ? WJ_GRID_IT : WJ_GRID_EN))`, reading
        the existing `language` signal (`patterns.ts:114`, Transloco's active language). This
        also sets the starting value. The demo headers already follow that signal, so the app's
        existing language switch (`app.ts`) changes texts, locale and headers together. The demo adds no profile write: `Language.choose()` already saves the
        language of a signed-in user, as it does everywhere in the app.
    *   A second grid, "Formats": the three `gridRows`, columns `active`, `date` and `amount`,
        `density="compact"`, under a heading `<h3 id="grid-formats-title">` with the new key
        `patterns.gridFormats`. The `ariaLabelledby` binding to that id is added in a1
        (item 31), when the input exists. It shows that one switch updates two open grids.
    *   `manyRows` stays (the "many" set) and gets the new fields too.
*   **Why**: the CUJ 6 demonstration.

#### 13b. `client/projects/rota/src/app/dev/patterns/patterns.scss` (Modify)

*   **Proposed Changes**: the existing `.sample-grid` rule applies to every demo grid. The
    "Formats" grid also gets a class `.formats-grid` with `height: 10rem`.

#### 14. `client/projects/rota/public/i18n/en.json` and `it.json` (Modify)

*   **Proposed Changes**: keys `patterns.gridSample.active` (header) and
    `patterns.gridFormats` (heading of the second grid).

### PR a1 — grid role and keyboard navigation (`258-grid-keyboard`, "Part of #258")

**Commit order.** Each commit builds and passes the tests.

1.  Items 15-17c and 26a: dependencies, CI, Sonar, README, and the existing specs rewritten
    for real layout, so they pass in Chromium against the current `.window` code.
2.  Items 29, 30 and the "Measure" part of item 31: the harness. The baseline is measured on
    this commit, whose specs already pass in Chromium, and recorded in the PR description.
3.  The rest of a1 (items 18-28 and the remaining parts of item 31).
4.  Measure on commit 3 by the pass rule (Non-Functional Requirements). On a miss, a fourth
    commit applies the fallback in Open Questions, and the measurement is repeated.

#### 15. `client/package.json` and `client/package-lock.json` (Modify) — first commit

*   **Type / Scope**: build configuration.
*   **Proposed Changes**: devDependencies `@vitest/browser-playwright` `^4.1.12` and
    `playwright` pinned to `1.64.1` (exact, so the Chromium build that CI caches follows the lock
    file; 1.65.0 was days old at implementation time). `vitest` is raised from `^4.0.8` to `^4.1.12`, the version the lock
    file already resolves, because `@vitest/browser-playwright` must match it.
*   **Why**: browser mode for the `wj-grid` specs.

#### 16. `client/angular.json` (Modify) — first commit

*   **Proposed Changes**: `projects.wj-grid.architect.test.options.browsers: ["ChromiumHeadless"]`.
    Only the `wj-grid` target changes; `rota` and `wj-ui` stay on jsdom.

#### 17. `.github/workflows/ci.yml` (Modify) — first commit

*   **Proposed Changes**:
    *   In the `frontend` job, after `npm ci`, add
        `npx playwright install --with-deps chromium`. It works on both kinds of runner:
        *   the self-hosted `podman` runner (`wojciech-pc`) is the `gh-runner` container,
            Ubuntu 24.04, with the runner process running as root. Playwright runs `apt-get`
            directly without `sudo`, and the container is persistent, so after the first run
            the packages are already installed and the step only checks them;
        *   GitHub-hosted fallback runners allow `sudo`.

        Chromium's system libraries are not preinstalled in `gh-runner` today; the first run
        installs them.
    *   Cache `~/.cache/ms-playwright` with `actions/cache@v6` (the version `ci.yml` already
        uses), key `${{ runner.os }}-playwright-${{ hashFiles('client/package-lock.json') }}`.
    *   The first commit checks that `--coverage` still produces `lcov` for `wj-grid` in browser
        mode. If it does not, the coverage configuration is fixed before any other change.
*   **Why**: CI must have the browser, and the Sonar gate (item 17b) reads the coverage
    report.

#### 17b. `client/sonar-project.properties` (Modify) — first commit

*   **Proposed Changes**: today Sonar analyses only the app. Add the grid:
    *   `sonar.sources=projects/rota/src,projects/wj-grid/src`
    *   `sonar.tests=projects/rota/src,projects/wj-grid/src`
    *   `sonar.javascript.lcov.reportPaths=coverage/rota/lcov.info,coverage/wj-grid/lcov.info`
*   **Why**: without it, no coverage gate applies to `wj-grid`, and the Verification Plan relies
    on one.

#### 17c. `README.md` (Modify) — first commit

*   **Proposed Changes**: in the Frontend and Testing sections, add: "The `wj-grid` specs run
    in Chromium through Playwright: run `npx playwright install chromium` once in `client/`."
*   **Why**: after a1, `npm test` fails locally without the browser.
*   Also `client/.gitignore`: the failure screenshots (`__screenshots__/`) and attachments
    (`.vitest-attachments/`) that browser mode writes next to the specs.

#### 18. `client/projects/wj-grid/src/grid-navigation.ts` (Create)

*   **Type / Scope**: pure TypeScript, internal (not exported).
*   **Proposed Changes**:
    ```text
    type GridMode = 'navigation' | 'interaction'
    interface GridPosition { row: number; col: number }      // row 0 = header
    interface ActiveCell extends GridPosition { rowKey: unknown; columnId: string; mode: GridMode }
                                                              // rowKey is null on the header row
    interface GridDims { rowCount: number; colCount: number; pageRows: number; rtl: boolean }
    interface KeyMods { ctrl: boolean; meta: boolean; shift: boolean; alt: boolean }

    nextCell(pos: GridPosition, key: string, mods: KeyMods, dims: GridDims): GridPosition | 'reserved' | null
    recoverFocus(active: ActiveCell | null, rowKeys: readonly unknown[],
                 columnIds: readonly string[], moved: boolean): ActiveCell | null
    pageRows(viewportPx: number, headerPx: number, rowPx: number): number
    ```
    *   `rowCount` counts data rows; logical rows run from 0 to `rowCount`.
    *   Ctrl means `ctrl || meta`, on every platform.
    *   Space, Shift+Space and Shift with an arrow key return `'reserved'` (the handler
        prevents their default and moves nothing; phase 5 gives them behaviour).
    *   Any other key with `shift` or `alt` returns `null`.
    *   Keys:
        *   Ctrl or Cmd with an arrow key or PageUp/PageDown: `null` (left to the browser and
            the OS; only Ctrl+Home and Ctrl+End are grid keys).
        *   ArrowUp / ArrowDown: ±1 row, clamped.
        *   ArrowLeft / ArrowRight: ±1 column, swapped when `rtl`, clamped, no wrapping.
        *   Home / End: column 0 / last column.
        *   Ctrl+Home: `{0, 0}`.
        *   Ctrl+End: `{rowCount, colCount − 1}`.
        *   PageUp / PageDown: ±`pageRows`, clamped to 1..`rowCount`. From the header, PageDown
            goes to `min(pageRows, rowCount)`; PageUp on the header stays on the header; PageUp
            on row 1 stays on row 1.
        *   Anything else: `null`.
    *   `recoverFocus`:
        *   no columns: `null` (the grid has no Tab stop);
        *   `active` is `null`: the initial cell, row 1 col 0, or row 0 col 0 with no rows;
        *   `active` is on the header because there were no rows, `moved` is false and rows now
            exist: row 1, same column;
        *   row: the index of `rowKey` in `rowKeys` + 1; else `min(row, rowKeys.length)`; with
            0 rows, row 0 (header, `rowKey` `null`);
        *   column: the index of `columnId`; else `min(col, columnIds.length − 1)`;
        *   if the row key or column id changes, it returns the new cell with mode
            `navigation`; if only the indices change (the same row moved), it returns the new
            indices with the previous mode; if nothing changes, it returns the same object.
    *   `pageRows` = `max(1, floor((viewportPx − headerPx) / rowPx) − 1)`.
*   **Why**: the keyboard model works on all rows, not only the rendered ones, and is testable
    without the DOM (see the rejected Alternative E).

#### 19. `client/projects/wj-grid/src/grid-navigation.spec.ts` (Create)

*   **Type / Scope**: unit test.
*   **Proposed Changes**: a table of key cases covering:
    *   every key at the edges (clamping, no wrapping);
    *   RTL swap;
    *   Cmd as Ctrl;
    *   Space, Shift+Space and Shift+ArrowDown return `'reserved'`; Alt+ArrowDown and
        Shift+Home return `null`;
    *   Ctrl+ArrowDown, Cmd+ArrowLeft and Ctrl+PageDown return `null`;
    *   PageUp/PageDown from the header (PageUp stays) and near the ends.

    `recoverFocus` cases:
    *   found by key at a new index (CUJ 3);
    *   key gone → clamped index;
    *   list shorter than the old index;
    *   empty list → header;
    *   `null` → initial cell; no columns → `null`;
    *   header after an empty load, rows arrive, `moved` false → row 1; `moved` true → stays;
    *   column removed;
    *   unchanged input → same object.

    `pageRows` at a normal and a 200 % font size (row px doubled).

#### 20. `client/projects/wj-grid/src/wj-grid-column.ts` (Modify)

*   **Proposed Changes**: a new optional field `rowHeader?: boolean`, with TSDoc: "Announces
    this column's cell as the row's header. Off by default."

#### 21. `client/projects/wj-grid/src/resolve-column.ts` (Modify)

*   **Proposed Changes**: `WjGridResolvedColumn` gets `rowHeader: boolean`, defaulting to
    `false`.

#### 22. `client/projects/wj-grid/src/wj-grid.ts` (Modify)

*   **Type / Scope**: Angular component.
*   **Proposed Changes**:
    *   **Inputs:**
        *   `ariaLabel = input<string>()` and `ariaLabelledby = input<string>()`.
        *   The TSDoc says that `aria-label` on the host does not name the grid.
    *   **Row keys:** `keys = computed(() => items().map((r) => this.rowKey(r)))`.
    *   **State:**
        *   `active = linkedSignal({ source: () => ({ keys: keys(), ids: resolved().map(c => c.id) }), computation: (s, prev) => recoverFocus(prev?.value ?? null, s.keys, s.ids, this.moved) })`.
            Recovery is synchronous with the data: `active` is never stale when the template
            reads it, and there is no separate data effect. The mode follows the
            `recoverFocus` rule (item 18): back to `navigation` only when the row key or column
            id changes.
        *   `moved` is a plain boolean field, set by the key handler and by `onFocusIn`.
        *   `hasFocus` is a plain boolean field, because nothing renders from it.
        *   `revealPending` is a plain field, `'top' | 'nearest' | null`, set only by the key
            handler.
        *   These three fields are deliberately not signals: nothing renders from them.
    *   **Host bindings:**
        *   `'[style.scroll-padding-top.rem]': 'rowHeight()'`, so `scrollIntoView` keeps the
            cell below the sticky header (WCAG 2.4.11);
        *   `tabindex: '-1'`, so the scrolling host is never a Tab stop of its own (§ 2,
            "Tab stop").
    *   **`inOwnCell(target)`**: returns `target.closest('[data-wj-grid-cell]')` when that
        cell's `closest('wj-grid')` is this host, else `null`. Every listener and the effect
        use it, so a nested grid does not cross-talk with its parent.
    *   **`rendered`** replaces `windowed`: the `range()` rows, plus the data index
        `active().row − 1` when `0 ≤ active().row − 1 < items().length` and that index is
        outside the range. Each entry is `{ row, index, offset }`, sorted by `index`.
        `windowTop` is deleted.
    *   **`offsetOf(index)`** = `index × rowHeight()` in rem.
    *   **Host listeners:**
        *   `(keydown)` → `onKeydown`.
        *   `(focusin)` → `onFocusIn`.
        *   `(focusout)` → `onFocusOut`.
    *   **`onKeydown(e)`:**
        1.  Return if `active()` is `null` (no columns), or if `inOwnCell(e.target)` is `null`,
            so keys from the content of the state slots are left alone.
        2.  Return if `e.defaultPrevented`.
        3.  In interaction mode, return; a2 adds its keys here.
        4.  In navigation mode, return unless `e.target` is the cell element itself, so keys
            typed into a widget inside the cell stay with the widget.
        5.  The dims: row and header height in px = `rowHeight()` × the existing
            `rootFontSize` signal (the header row is one row tall), viewport from the
            existing `viewportHeight` signal, `rtl` from `getComputedStyle(host).direction`.
        6.  Call `nextCell` from the active cell, not from the focused element, so keys pressed
            faster than the grid renders (key repeat) each move on from the previous one. Without
            rows (error, loading), the position is the header row of the active column.
        7.  If the result is `'reserved'`: `preventDefault()` and nothing else.
        8.  If the result is a position: `preventDefault()`, `moved = true`,
            `revealPending = 'top'` for Ctrl+Home or `'nearest'` otherwise, and
            `active.set(...)` with the row key (`null` on the header) and column id at the new
            indices.
    *   **`onFocusIn(e)`:**
        *   If `e.target` is the host itself, focus the active cell when it is rendered, and
            return.
        *   Return if `active()` is `null`, or unless `inOwnCell(e.target)` finds a cell.
        *   Set `hasFocus = true` and `moved = true`.
        *   Read that cell's `data-row`/`data-col`, and `active.set(...)` if the cell differs.
    *   **`onFocusOut(e)`:** decide in a `queueMicrotask`. `hasFocus` stays true if:
        *   `inOwnCell(document.activeElement)` finds a cell (this also covers an element moved
            by a re-sort, already refocused by the effect);
        *   or `e.target` is no longer connected (`!target.isConnected`): the focused element
            was removed, not left.

        Otherwise `hasFocus = false`. Focus moving to content of the state slot (a "Retry"
        button) clears it, because that content is not in a cell.
    *   **`afterRenderEffect`:** read `active()`, `rendered()` and `state()`, and look for
        the target cell: the active cell `[data-row=…][data-col=…]` of this host, or, when it
        is not rendered (error or loading), the header cell of the active column. If
        `active()` is `null` or no target exists, do nothing.
        *   If `hasFocus` is true:
            *   when `document.activeElement` is the target or inside it, do nothing;
            *   when it is `<body>`, `null`, or inside another cell of this host, call
                `target.focus({ preventScroll: true })`;
            *   otherwise focus is elsewhere on the page: set `hasFocus = false` and do
                nothing, so the grid never takes focus back from an outside field.
        *   The effect runs in the same tick as the render, before the `focusout` microtask,
            so a re-sort that blurred the active cell is refocused before `hasFocus` is
            decided.
        *   Then, if `revealPending` is `'top'`, set `host.scrollTop = 0` and call
            `scrollIntoView({ block: 'nearest', inline: 'nearest' })` on the cell, which then
            only scrolls sideways; if it is `'nearest'`, call only `scrollIntoView`. Clear the
            flag. This scrolls both axes, follows RTL, and honours `scroll-padding-top`.
        *   Data changes never set `revealPending`, so they never move the view.
    *   **Dev-mode checks** (`ngDevMode`), each a `console.warn` at most once per grid:
        *   duplicate keys, from an `effect` on `keys()`, so rows loaded later are checked too:
            "wj-grid: duplicate row keys; set a unique rowId.";
        *   no `ariaLabel` and no `ariaLabelledby`, from `afterNextRender`: "wj-grid: the grid
            has no accessible name; set ariaLabel or ariaLabelledby."
    *   **Tab stop:** `tabIndexOf(row, col)` returns 0 for the active cell and −1 otherwise. It
        returns −1 for every cell while `state()` is `'error'` or `'loading'`, or when
        `active()` is `null` (no columns).
*   **Why**: Technical Plan § 2.

#### 23. `client/projects/wj-grid/src/wj-grid.html` (Modify)

*   **Proposed Changes**:
    *   `.table` gets:
        *   `role="grid"`;
        *   `aria-readonly="true"`;
        *   `[attr.aria-label]` and `[attr.aria-labelledby]`.
    *   Both column loops become `@for (column of resolved(); track column.id; let i = $index)`.
    *   The header cells and body cells both get `data-wj-grid-cell`,
        `[attr.aria-colindex]="i + 1"` and `[attr.data-col]="i"`.
    *   Header cells: `role="columnheader"`, `data-row="0"`, `[tabindex]="tabIndexOf(0, i)"`.
    *   Body cells: `[attr.data-row]="entry.index + 1"`,
        `[tabindex]="tabIndexOf(entry.index + 1, i)"`.
    *   Body cells have `role="rowheader"` when `column.rowHeader`, otherwise `gridcell`.
    *   The `.window` wrapper is removed. `@for (entry of rendered(); track rowKey(entry.row))`
        sits directly in `.sizer`, and each row has
        `[style.transform]="'translateY(' + entry.offset + 'rem)'"`.
    *   The error slot drops `role="alert"`.

#### 24. `client/projects/wj-grid/src/wj-grid.scss` (Modify)

*   **Proposed Changes**:
    *   Delete `.window`.
    *   `.sizer > .row` gets `position: absolute; inset-inline: 0; top: 0`. No `will-change`:
        each row's transform is static (Open Questions).
    *   The focus ring:
        `.cell:focus-visible { outline: 0.125rem solid var(--wj-grid-focus-ring-color, currentColor); outline-offset: -0.125rem; }`.
        The outline width is in rem so it scales with the font size. (`scroll-padding-top` is a
        host binding in item 22, because `--wj-grid-row-height` is set on the inner `.table`
        and does not reach `:host`.)
    *   In forced colors, the focus ring uses `Highlight`.
*   **Why**: per-row positioning, header clearance, visible focus.

#### 25. `client/projects/wj-grid/theme/material.scss` (Modify)

*   **Proposed Changes**: `--wj-grid-focus-ring-color: var(--mat-sys-primary)`.

#### 26a. `client/projects/wj-grid/src/wj-grid.spec.ts` and `tsconfig.spec.json` (Modify) — first commit

*   **Type / Scope**: component test, moved to Chromium; still asserts the current `.window`
    code.
*   **Proposed Changes**:
    *   `StatesHost` and the other hosts get a fixed CSS height of `27.5rem`. The
        `defineProperty` fakes of `clientHeight` in the `scrollTo` helper are removed;
        `scrollTop` is set for real, and the spec waits for `fixture.whenStable()` plus one
        animation frame. The expected first and last rendered indices, and the exact
        `aria-rowindex` of the 20 px root-font case, are recomputed for that height.
    *   A spec that changes the root font size restores `documentElement.style.fontSize` in
        `finally`, because all specs share one page.
    *   `tsconfig.spec.json` adds the `vitest/browser` types. Keys and pointers are sent with
        `userEvent` from `vitest/browser` (a synthetic `KeyboardEvent` cannot move focus with
        Tab); `dispatchEvent` is used only where a spec asserts `defaultPrevented`.
*   **Why**: commit 1 switches the specs to Chromium (item 16); they must pass there before any
    grid change, so the baseline of commit 2 runs on green code.

#### 26. `client/projects/wj-grid/src/wj-grid.spec.ts` (Modify)

*   **Type / Scope**: component test in Chromium.
*   **Proposed Changes**:
    *   Rewrites of existing specs, which break under the new roles and the removal of
        `.window`:
        *   `[role=cell]` → `[role=gridcell]`; `[role=table]` → `[role=grid]`;
        *   the `.window` `translateY(235rem)` test becomes "the row with `aria-rowindex` 96 has
            `translateY(235rem)`";
        *   the error test reads the `.live` slot text instead of `[role=alert]`.
    *   New specs:
        *   rows arriving after `loading` give the first data cell `tabindex=0`;
        *   in the error state no cell has `tabindex=0`, and ArrowDown on a button in the error
            slot is not prevented;
        *   in loading and in error, Tab from a button before the grid lands on the button
            after it (the scrolling host is not a Tab stop);
        *   one `tabindex=0` in the grid, and it is the first data cell;
        *   with no rows it is the first header cell;
        *   `aria-colindex` on every cell;
        *   `rowHeader` renders `role="rowheader"`;
        *   `ariaLabel` lands on the `grid` element;
        *   the error slot has no `role="alert"`;
        *   handled keys are `defaultPrevented`; Space and Shift+ArrowDown are prevented and
            the active cell does not move; Alt+ArrowDown and Ctrl+PageDown are not prevented;
        *   ArrowLeft typed into an input in a template cell is not prevented and does not
            move the active cell.

#### 27. `client/projects/wj-grid/src/wj-grid-focus.spec.ts` (Create)

*   **Type / Scope**: component test in a real browser (layout, scroll, focus). The host gives the
    grid a fixed height.
*   **Proposed Changes**:
    *   **CUJ 1:**
        *   Ctrl+End on 50 000 rows focuses a cell whose row has `aria-rowindex=50001`.
        *   That cell's rectangle is inside the viewport and below the header rectangle
            (WCAG 2.4.11).
        *   Ctrl+Home focuses the first header cell, and `host.scrollTop` is 0.
        *   PageDown moves by `pageRows`.
    *   **CUJ 2:**
        *   Focus row 200, set `scrollTop` to row 20 000, and wait for render.
        *   The same element (strict `===`) is still `document.activeElement`.
        *   Scroll back: still the same element.
        *   No `focusout` fired on the cell during either scroll, nor during Ctrl+End (counted
            with a listener).
        *   ArrowDown focuses row 201 and scrolls it into view.
    *   **CUJ 3:**
        *   With `rowId`, reverse the rows while a middle row has focus: `document.activeElement`
            is the cell with the same key at its new index, `scrollTop` is unchanged, and at
            most one `focusout` fired (the one a moved element costs, § 2 "Rows").
        *   Remove the row: focus is on the clamped index.
        *   When focus is outside the grid, replacing the data does not move it.
        *   Removing the focused row keeps focus in the grid: `document.activeElement` is the
            cell at the clamped index (this proves the `onFocusOut` removal rule).
    *   **Error and loading states:**
        *   A data cell has focus and `error` is set with the rows unchanged: focus is on the
            header cell of the active column.
        *   A data cell has focus and the rows are cleared together with `loading`: focus is
            on the header cell of the active column.
        *   A data cell has focus, `error` is set, an input outside the grid is focused, then
            `error` is cleared: the outside input keeps focus.
    *   **Host focus:** focusing the host programmatically moves focus to the active cell.
    *   **Tab:** Tab from a button before the grid lands on the active cell; Tab again lands on
        a button after the grid.
    *   **200 % font:** with the root font size set to 32 px, PageDown still moves by the rows
        fully visible minus one.
    *   **360 px (WCAG 2.4.11):** with the host 22.5rem wide and 30 columns, End brings the last
        column fully into view, and Home brings the first back.

#### 28. `client/projects/wj-grid/README.md` (Modify)

*   **Proposed Changes**:
    *   A "Keyboard" section with the key table, the reserved keys, and a note that widgets in
        cell templates stay in the Tab order until interactive cells arrive (a2).
    *   The `ariaLabel`/`ariaLabelledby` and `rowHeader` docs, and the advice to set `rowId`
        so focus follows a row.
    *   `--wj-grid-focus-ring-color` in the token list.
    *   In "Develop": the specs run in Chromium; run `npx playwright install chromium` once.
    *   The breaking change from `cell` to `gridcell`.

#### 29. `client/projects/rota/src/app/dev/patterns/grid-measure.ts` (Create)

*   **Type / Scope**: demo helper. One injectable class `GridMeasure`, used only by the
    patterns page. Its scroll method follows the spike's `measureScroll`
    (`docs/analysis/spikes/wj-grid-base/index.html`); its data set is its own, and the numbers
    are compared only with the pre-a1 baseline (Non-Functional Requirements).
*   **Proposed Changes**:
    *   `interface MeasureRow { id: number; cells: (string | number | boolean)[] }`, a data set
        of its own, separate from the demo's `GridSample` rows (`manyRows` stays as it is).
    *   `generate(rows: number, cols: number): { rows: MeasureRow[]; columns: WjGridColumn<MeasureRow>[] }`:
        *   deterministic cell values (no random source): `j % 4` gives text, number, date
            string or boolean;
        *   column `j`: `id: 'c' + j`, `header: String(j + 1)`, `type` from `j % 4`
            (`text`, `number`, `date`, `boolean`), `value: (r) => r.cells[j]`, `width: 8`.
    *   `firstPaint(setRows: () => void, injector: Injector): Promise<number>` →
        `performance.now()` before `setRows()`, until `afterNextRender(…, { injector })` plus
        one `requestAnimationFrame`.
    *   `scrollFrames(el: HTMLElement, durationMs = 4000): Promise<readonly number[]>` → the
        spike's `measureScroll`: for a fixed time, move `scrollTop` by 50 px per
        `requestAnimationFrame`, reversing direction at the top and the bottom. It returns the
        frame deltas without the first one.
    *   `frameStats(deltas: readonly number[]): { dropped: number; mean: number; p95: number; max: number }` →
        `dropped` = share of deltas above 1.5 × the median delta; p95 = `sorted[floor(n × 0.95)]`,
        as in the spike.
*   **Why**: the performance bar needs a repeatable measurement (Non-Functional Requirements).

#### 30. `client/projects/rota/src/app/dev/patterns/grid-measure.spec.ts` (Create)

*   **Proposed Changes**: `generate` returns the requested sizes with unique ids. `frameStats`
    returns the expected dropped share, mean, p95 and max on a fixed sample of 20 deltas.

#### 31. `client/projects/rota/src/app/dev/patterns/patterns.ts`, `patterns.html`, `client/projects/rota/public/i18n/en.json`, `it.json` (Modify)

*   **Proposed Changes**, in two commits (see the a1 commit order):
    *   **Commit (2), "Measure":**
        *   A "Measure" section with a third grid, `#measureGrid`, `.sample-grid` height, empty
            until the button is pressed.
        *   A "Measure" button that calls `generate(50_000, 30)`, sets the rows through
            `firstPaint`, then runs `scrollFrames` on the grid element (reached through
            `viewChild('measureGrid', { read: ElementRef })`) and prints the results.
        *   Keys `patterns.gridMeasure.title`, `patterns.gridMeasure.run`, and
            `patterns.gridMeasure.result` (with `{{paint}}`, `{{dropped}}`, `{{p95}}`,
            `{{max}}`, `{{mean}}`).
    *   **Commit (3), with items 18-28:**
        *   The main demo grid gets `[ariaLabel]` (key `patterns.gridLabel`) and
            `rowHeader: true` on "name".
        *   The "Formats" grid gets `ariaLabelledby="grid-formats-title"`.
        *   The measurement grid gets `[ariaLabel]` from `patterns.gridMeasure.title`.
        *   A line shows the last focused cell, read from the focused cell's `data-row` and the
            header of its `data-col` on `focusin` (it does not follow a re-sort). Key
            `patterns.gridFocus`, with `{{row}}` and `{{column}}` (the header text).

### PR a2 — interactive cells (`258-grid-cell-widgets`, "Part of #258")

#### 32. `client/projects/wj-grid/src/grid-widgets.ts` (Create)

*   **Type / Scope**: DOM helpers, internal.
*   **Proposed Changes**:
    ```text
    const FOCUSABLE = 'a[href], button, input, select, textarea, audio[controls], video[controls], summary, iframe, [tabindex], [contenteditable]:not([contenteditable="false"])'
    const WIDGETS = `[data-wj-grid-cell] :is(${FOCUSABLE})`   // descendants only, never the cells
    parkWidgets(root: HTMLElement): void       // unmarked WIDGETS under root: store the original
                                               // tabindex in data-wj-grid-tabindex ("" when none),
                                               // set tabindex="-1"
    widgetsOf(cell: HTMLElement): HTMLElement[]  // marked widgets of the cell, excluding: mark "-1"
                                               // (not focusable by the app's choice), disabled,
                                               // and !el.checkVisibility()
    unparkWidgets(cell: HTMLElement): void     // restore the original tabindex (remove the
                                               // attribute when the mark is ""); keep the mark
    reparkWidgets(cell: HTMLElement): void     // tabindex="-1" again; keep the mark
    ```
*   **Why**: one Tab stop in navigation mode (Technical Plan § 3).

#### 33. `client/projects/wj-grid/src/grid-widgets.spec.ts` (Create)

*   **Proposed Changes**:
    *   Park, then unpark, restores the exact original `tabindex` (ignoring the
        `data-wj-grid-tabindex` mark), including an absent one and an explicit `tabindex="2"`.
    *   A cell's own `tabindex` is never parked.
    *   A widget whose original `tabindex` was `-1` is not returned by `widgetsOf`.
    *   Already-marked elements are not re-parked.
    *   Disabled and hidden elements are skipped by `widgetsOf`.

#### 34. `client/projects/wj-grid/src/wj-grid.ts` (Modify)

*   **Proposed Changes**:
    *   After the first render, `parkWidgets(host)` once, then a `MutationObserver` on the host
        (`childList`, `subtree`) calls it on every change, disconnected on destroy. The
        selector limits it to unmarked cell content, so it is cheap; attribute changes are not
        observed, so its own writes do not trigger it.
    *   **`openCell` and `lastFocused`**, plain fields: the cell whose widgets are unparked, and
        the element in a cell that last received focus. `openCellAt(cell)` reparks a previous
        open cell, unparks this one and sets the active cell to it in interaction mode;
        `closeCell()` reparks and sets navigation mode. The effect closes an open cell that is
        no longer the active one in interaction mode (the data moved it), and, when focus was
        lost with the open cell still active, refocuses `lastFocused` if it is still connected
        inside it (a re-sort), else closes the cell and focuses it (the row was re-created).
    *   **`onKeydown` in navigation mode:** Enter or F2 (no modifiers) on the active cell whose
        `widgetsOf` is non-empty:
        1.  `preventDefault()`;
        2.  set `mode = 'interaction'`;
        3.  `unparkWidgets(cell)`;
        4.  focus the first widget.

        With no widgets, nothing happens.
    *   **`onKeydown` in interaction mode** (events from inside the active cell):
        *   Tab / Shift+Tab: `preventDefault()` and focus the next or previous widget, wrapping.
        *   Escape or F2: `preventDefault()`, `reparkWidgets(cell)`, mode back to navigation,
            focus the cell.
        *   Any other key is left alone.
    *   **`onFocusIn`:** a target inside a cell that is not the cell itself sets
        `mode = 'interaction'` for that cell (click, or programmatic focus) and unparks it.
    *   **`onFocusOut`:** if focus leaves the active cell while in interaction mode, call
        `reparkWidgets` and switch back to navigation mode.
    *   **Data replacement:**
        *   If the active row key or column id changes, `recoverFocus` returns
            `mode = 'navigation'` (item 18).
        *   If the same row only moves, the mode is kept, and the row element survives
            because rows are tracked by `rowKey`.
        *   If a data update re-creates the row while focus is inside a widget, the
            `afterRenderEffect` (it reads `rendered()`) finds `document.activeElement` is
            `body` while `hasFocus` is set. It then closes the open cell (repark, navigation
            mode) and focuses the cell.
        *   Keys during IME composition (`isComposing`) are ignored.
    *   The TSDoc for the `cell` template documents:
        *   Enter/F2 to enter;
        *   Tab cycling;
        *   Escape to leave;
        *   `preventDefault()` to keep a key.

#### 35. `client/projects/wj-grid/src/wj-grid-focus.spec.ts` (Modify)

*   **Proposed Changes**:
    *   **CUJ 4:**
        *   Tab into the grid, then Enter: the first button is focused.
        *   Tab: the link. Tab: the button again (wrap).
        *   Escape: the cell.
        *   Tab: leaves the grid, skipping other rows' widgets.
    *   **Tab order:** before Enter, no widget in any rendered row has `tabindex` ≥ 0.
    *   **Content claiming a key:**
        *   in navigation mode, a `keydown` handler in the cell template calls
            `preventDefault()` on ArrowDown: `active` is unchanged;
        *   in interaction mode, a widget calls `preventDefault()` on Escape: the mode stays
            interaction.
    *   **Click:** clicking a button in a cell enters interaction mode. Clicking outside goes
        back to navigation and re-parks the widgets.
    *   **Data replacement:** with focus inside the template, replacing the rows refocuses the
        cell in navigation mode.

#### 36. `client/projects/wj-grid/README.md` (Modify)

*   **Proposed Changes**: an "Interactive cells" section covering the keys, the
    `preventDefault()` rule and the WCAG 2.1.2 note.

#### 37. `client/projects/rota/src/app/dev/patterns/patterns.ts`, `patterns.html`, `client/projects/rota/public/i18n/en.json`, `it.json` (Modify)

*   **Proposed Changes**:
    *   A column with a `cell` template holding an "Edit" button and a "Delete" link, as in
        CUJ 4. Both only write a message line on the demo page; neither navigates.
    *   A line next to the grid gives the keys: Enter or F2 to enter a cell, Tab to move
        inside, Escape to leave.
    *   Translation keys: `patterns.gridSample.edit`, `patterns.gridSample.delete`,
        `patterns.gridSample.actions` (column header), `patterns.gridKeys` (the key line),
        `patterns.gridAction` (the message line, with `{{action}}` and `{{name}}`).

### PR c — truncated-text tooltips (`258-grid-tooltips`, "Closes #258")

#### 38. `client/projects/wj-grid/src/grid-tooltip.ts` (Create)

*   **Type / Scope**: pure helpers, internal.
*   **Proposed Changes**:
    ```text
    isTruncated(el: HTMLElement): boolean      // el.scrollWidth > el.clientWidth
    placeTooltip(anchor: Box, tip: Size, viewport: Size, gapPx: number, rtl = false): { top: number; left: number }
        // below the anchor, aligned to its start edge (its right edge in RTL); above it when it
        // would overflow the bottom and there is room above; clamped inside the viewport sideways
    ```

#### 39. `client/projects/wj-grid/src/grid-tooltip.spec.ts` (Create)

*   **Proposed Changes**: `placeTooltip` cases:
    *   room below;
    *   no room below → above;
    *   overflow at the right edge → clamped;
    *   a narrow viewport (360 px).

#### 40. `client/projects/wj-grid/src/wj-grid.ts` (Modify)

*   **Proposed Changes**:
    *   `tooltip = viewChild.required<ElementRef<HTMLElement>>('tooltip')`.
    *   Host listeners `(pointerover)` and `(pointerout)`. They are used instead of
        `pointerenter`/`pointerleave` because those do not bubble, and the listener is
        delegated from the host.
    *   **Show** (`focusin` reuses `onFocusIn`):
        1.  Find the target `[data-wj-grid-cell]`.
        2.  Skip cells whose column has a `cell` template; headers always count.
        3.  If `isTruncated`, take the text as the cell's `textContent.trim()`.
        4.  After 500 ms for pointer (0 for focus), set the tooltip's `textContent`, call
            `showPopover()`, and place it with `placeTooltip`.
        *   Moving to another truncated cell while the tooltip is open replaces the text and
            repositions it at once, with no delay. Not while the tooltip was opened by focus:
            scrolling slides other cells under a resting pointer and the browser fires
            `pointerover`, which must not take the keyboard user's tooltip away.
        *   A `focusin` on the cell that has a pending pointer timer cancels the timer and shows
            at once, so a tap (which fires both) shows once.
    *   **Hide:**
        *   `pointerout` to an element outside both the cell and the tooltip, after 300 ms;
        *   `focusout`;
        *   host scroll, inside the existing `onScroll`, for a tooltip opened by the pointer. A
            tooltip opened by focus is repositioned instead while its cell is in view, so the
            reveal scroll of a key move does not close it (review M17); it closes once the cell
            leaves the view.

        All call `hidePopover()` and cancel pending timers.
    *   **Escape:** while the tooltip is open, a capture-phase `keydown` listener on `document`
        closes it on Escape, then calls `stopPropagation()` and `preventDefault()`. It is added
        on show and removed on hide and on destroy. This also covers a tooltip opened by hover
        while focus is outside the grid (WCAG 1.4.13).
    *   **Pointer on the tooltip** (`pointerover` on the tooltip) cancels the hide timer.
    *   Timers are cleared on destroy.

#### 41. `client/projects/wj-grid/src/wj-grid.html` (Modify)

*   **Proposed Changes**: after `.live`, add
    `<div #tooltip class="tooltip" popover="manual" aria-hidden="true"></div>`.

#### 42. `client/projects/wj-grid/src/wj-grid.scss` (Modify)

*   **Proposed Changes**:
    *   `.tooltip`:
        *   `position: fixed; margin: 0; inset: auto;`
        *   `max-width: min(30rem, calc(100vw - 2rem));`
        *   `white-space: normal; overflow-wrap: anywhere;`
        *   `padding: 0.25rem 0.5rem`;
        *   `background: var(--wj-grid-tooltip-background, light-dark(#2f2f33, #e4e1e6))`;
        *   `color: var(--wj-grid-tooltip-color, light-dark(#fff, #1b1b1f))`;
        *   a `border: 1px solid` in forced colors (`CanvasText`).
    *   No animation: the tooltip appears and disappears at once.

#### 43. `client/projects/wj-grid/theme/material.scss` (Modify)

*   **Proposed Changes**:
    *   `--wj-grid-tooltip-background: var(--mat-sys-inverse-surface)`
    *   `--wj-grid-tooltip-color: var(--mat-sys-inverse-on-surface)`

#### 44. `client/projects/wj-grid/src/wj-grid-focus.spec.ts` (Modify)

*   **Proposed Changes**:
    *   **CUJ 5:**
        *   Hover a truncated text cell: after 600 ms the tooltip is open and holds the full
            text.
        *   Moving onto the tooltip keeps it open.
        *   Escape closes it, and a second Escape is not swallowed.
        *   Arrow-key focus onto a truncated cell opens it at once.
        *   A non-truncated cell and a template cell open nothing.
        *   A truncated header opens it.
    *   **Accessible name:** the truncated cell's `textContent` equals the full value, and the
        cell has no `aria-label`.
    *   **Escape order:** enter interaction mode in the template cell, then hover a truncated
        text cell and wait 600 ms. Press Escape on the widget: the tooltip closes and the mode
        stays interaction. A second Escape returns to navigation.
    *   **Escape with focus outside:** focus a button outside the grid, hover a truncated cell
        and wait 600 ms. Escape closes the tooltip.

#### 45. `client/projects/wj-grid/README.md` (Modify)

*   **Proposed Changes**:
    *   A "Truncated text" section: what shows, when, and why template cells are excluded.
    *   The two tooltip tokens.
    *   The full phase 1 breaking-change list.

#### 46. `client/projects/rota/src/app/dev/patterns/patterns.ts`, `patterns.html`, `client/projects/rota/public/i18n/en.json`, `it.json` (Modify)

*   **Proposed Changes**:
    *   A narrow "Notes" column (`width: 8`, in rem) with synthetic long text in a new
        `GridSample.notes` field: three sentences of different length in `gridRows`, and
        `"Note " + index` repeated five times in the generated rows.
    *   Its translated header: `patterns.gridSample.notes`.

### Verification Plan

*   **Format and lint:**
    *   `cd client && npm run format:check && npm run lint`
    *   ESLint, Stylelint (px only for borders, outlines and shadows) and Prettier.
*   **Unit and component tests:**
    *   `cd client && npm test -- --watch=false`
    *   `wj-grid` runs in Chromium headless; `rota` and `wj-ui` stay on jsdom.
*   **Coverage:** `npm test -- --watch=false --coverage`. The new pure modules
    (`grid-navigation`, `grid-widgets`, `grid-tooltip`, `wj-grid-intl`) have 100 % branch
    coverage, checked in the coverage report of each PR. Sonar's new-code gate in CI applies to
    the rest, once item 17b adds `wj-grid` to `sonar-project.properties`.
*   **Build:**
    *   `cd client && npm run build && npm run build:ui && npm run build:grid`
    *   After `build:grid`, the built `package.json` lists only `@angular/core` and
        `@angular/common` under `peerDependencies`, and the FESM bundle imports nothing other
        than `@angular/*` and `tslib` (checked with
        `cd client && grep "from '" dist/wj-grid/fesm2022/*.mjs`).
*   **Backend:** untouched; `./gradlew build` is not needed for these PRs.
*   **Manual checks, recorded in each PR:**
    *   **b′:** EN/IT switch on `/dev/patterns`. Booleans, dates and numbers change without a
        reload, in two grids at once.
    *   **a1:**
        *   NVDA with Chrome and with Firefox, and VoiceOver with Safari. The script covers
            entering the grid, arrows, Ctrl+End and Ctrl+Home, and confirms that the row
            index, column header and row header are announced. With NVDA it also confirms that
            NVDA switches to focus mode; with VoiceOver it checks the announcements only.
        *   Light, dark and forced colors: the focus ring is visible.
        *   Performance: the baseline (commit 2) and the result table, by the protocol and pass
            rule in Non-Functional Requirements.
    *   **a2:** the CUJ 4 script with NVDA reaches navigation mode with Escape from both
        widgets, and the key line next to the demo grid is visible and read.
    *   **c:**
        *   360, 840 and 1280 px; 200 % font size.
        *   Tooltips with touch: Chrome device emulation, plus one real phone. The PR records
            the device, or states that none was used.
        *   Light, dark and forced colors.
        *   The closing PR carries the full phase 1 quality-bar checklist.

--------------------------------------------------------------------------------

*Drafted with EGM*
