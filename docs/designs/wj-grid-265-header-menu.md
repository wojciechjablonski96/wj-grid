# wj-grid #265: header menu

- **Author:** Wojciech Jablonski
- **Status:** Implemented
- **Later changes:** [design 402](./wj-grid-402-internal-architecture.md) replaced `menu-item.ts` (`itemId`, `runMenuCommand`) with
  `MenuContributor` (`core/contracts/menu-contributor.ts`), `*-menu-items.ts` per feature and
  `runMenuItem`; `MenuState` is `HeaderMenuState`, `syncFocus` is `GridFocus.sync`,
  `column-resize.ts` is `column-resizing.ts` ([design 445](./wj-grid-445-split-column-resizing.md)).
- **Date:** 2026-11-13
- **Issue:** [#265](https://github.com/wojciechjablonski96/rota/issues/265)

---

## Overview

`wj-grid` (`client/projects/wj-grid`, roadmap in
[`docs/analysis/10-wj-grid.md`](../analysis/10-wj-grid.md)) is a virtual, keyboard-navigable
WAI-ARIA grid. Phase 2 has delivered sorting (#260) and resizing (#261). Both designs left gaps
that only a header menu can close, and the roadmap does not let phase 2 end or the package be
extracted before #265 lands.

This design covers the header menu: a short list of the commands a column already supports,
opened from its header. The commands exist today; the menu makes them reachable where they are
not:

- by pointer: reset a width, reset all widths, and a target of at least 24 px for width commands
  (the #261 handle is 8 px);
- on touch: fit a column, resize it, and sort by more than one column;
- for everyone: explicit "sort ascending" and "sort descending" instead of cycling, and the whole
  sort, including keys of hidden columns, shown in one place.

It adds one capability, Reset all widths, and changes the public surface: new required text keys
and new `--wj-grid-menu-*` custom properties (§ 12, D3).

In short:

- The menu belongs to a header cell. It lists sort items when the column has `sortable: true`
  and width items when it has `resizable: true`. A column with neither has no menu.
- On the keyboard, Alt+ArrowDown, Shift+F10 or the ContextMenu key on a focused header opens it.
  Enter keeps sorting, as [#260 D2](./wj-grid-260-sorting.md#decisions) promises, and the header
  stays one grid cell and one tab stop.
- With a mouse, pen or finger, a click on a menu glyph at the end of the header opens it. The
  glyph is not focusable and is hidden from assistive technology, like the resize handle. On
  touch its hit area grows to 48 px, and the resize handle stops taking presses: a finger resizes
  through the menu's Resize item, not by dragging (D6).
- The menu is one private popup per grid, in the top layer, outside `role="grid"`, and outside
  the grid's focus model: it is not a cell, and closing it is the only thing that returns focus
  (D2).

### Delivery

One design, two PRs, in this order:

| PR   | Content                                                                                                                                                                                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR 1 | The menu shell (popup, keys, closing, focus return), the keyboard openers, the glyph with its touch hit area, the removal of the touch drag; width items: Resize, Fit, Reset width, Reset all widths. Closes [#261 D10](./wj-grid-261-resizing.md#decisions). |
| PR 2 | Sort items: Sort ascending, Sort descending, Add to sort, Remove from sort, with `applySortCommand`, and the whole-sort caption. Closes [#260 D8](./wj-grid-260-sorting.md#decisions) and the hidden-key gap of #260 D3.                                      |

### Terms

- **Header menu, menu:** the popup of this design. It belongs to one header cell at a time.
- **Item:** one command in the menu. An item is **left out** when the column cannot do it (no
  sort items on a column that does not sort) and **disabled** when it would change nothing now
  (Reset width on a column that is not resized).
- **Menu glyph, glyph:** the pointer-only control that opens the menu. It is drawn in CSS and is
  not an accessible object.
- **Opener:** anything that opens the menu: the three keys and a click on the glyph. Every opener
  calls `openMenu`.
- **Declared column:** an entry of the `columns` input.
- **Resolved column:** a declared column that is rendered now, an entry of `resolved()`
  (`wj-grid.ts:295`). A column hidden by `hideBelow` is declared but not resolved.
- **`hideBelow`:** a column option from [#259](./wj-grid-259-phone-layout.md): the column is not
  rendered while the grid is narrower than the given width, in rem.
- **Touch mode:** the host has the class `wj-grid-touch` (`wj-grid.ts:188`). `onPointerDown` sets
  it from the last pointer's `pointerType` (`wj-grid.ts:795`); the first touch turns it on and the
  next mouse or pen press turns it off.
- **Resizable column, resized column, resize mode, fit, reset:** as in
  [#261](./wj-grid-261-resizing.md#terms).
- **Sort key, effective key, primary key:** as in [#260](./wj-grid-260-sorting.md).
- **Navigation mode / interaction mode, active cell:** as in
  [#258](./wj-grid-258-aria-keyboard-texts.md).

## The Problem

### For people using the grid

- A touch user cannot sort by a second column: Shift+click has no touch equivalent, so a list of
  shifts cannot be sorted by unit and then by date on a phone.
- A mouse user who widened a column cannot undo it without the keyboard (Delete in resize mode).
  Nobody can return every column to its default width at once.
- The resize handle is 8 px wide and sits next to the sort target. People with tremor or limited
  dexterity miss it or sort by accident (WCAG 2.5.8 asks for 24 px).
- A touch user cannot fit a column to its content: a double-tap on the handle is not reliable
  under `touch-action: none`.
- Sorting cycles: a person who wants "descending" has to click once or twice and listen or look
  for the result. There is no direct way to say what they want.
- Nobody can see the whole sort when its primary key is on a column hidden by `hideBelow`.
- A keyboard or screen reader user who knows menus from other applications expects
  Alt+ArrowDown or Shift+F10 on a column header to list what it can do; today those keys do
  nothing.

### In the code

Line references are relative to `client/projects/wj-grid/src/` at `a96a09a`.

1.  **The sort is a cycle, not a command.** `applySortAction` (`wj-grid-sort.ts:42`) takes only
    "plain" or "additive". Plain reverses a sorted column; additive appends, then reverses, then
    removes. There is no way to ask for "ascending" without knowing the current state, and no
    "remove" for a plain action.
2.  **Sorting and announcing are one private method.** `sortFromHeader` (`wj-grid.ts:859`)
    computes the next sort, writes `sort` and announces. A menu needs the same write and
    announcement after a different computation.
3.  **Width commands exist but only behind keys.** `enterResizeMode` (`wj-grid.ts:1062`),
    `fitWidth` (`wj-grid.ts:1234`) and `resetWidth` (`wj-grid.ts:1160`) are private and reachable
    only from Ctrl+Enter, the handle and the keys of resize mode. There is no "reset all".
4.  **Alt+ArrowDown, Shift+F10 and ContextMenu are free on a header.** The header keydown
    branches run only without Alt (`wj-grid.ts:725-745`), and #258 leaves Alt+ArrowDown
    unprevented. Inside resize mode, however, `applyResizeKey` (`column-resize.ts:142`) takes the
    arrows and Shift+F10 is swallowed by the mode.
5.  **On touch, the end of the focused header is a drag zone.** After a touch, the focused
    header's handle is 48 px wide with `touch-action: none` (`wj-grid.ts:905-907`,
    `wj-grid.scss:171-174`). Any control placed at the end of the header on touch falls inside it.
6.  **Fit measures what is in the header.** `measureFit` (`column-resize.ts:50`) sums the
    header's content and padding, and skips absolutely positioned children. A glyph that takes
    space in one state and not in another would give different fits from the menu and from End in
    resize mode.
7.  **Every text key is required.** `WjGridTexts` has 17 keys, all required. New keys break an
    app that builds a full text set at compile time. `sortAscending` and `sortDescending` are
    lowercase fragments for announcements, not item labels.
8.  **`wj-grid.ts` is 1,691 lines.** Menu state, keys, placement and items written inline would
    grow it further and make #262, #263 and phase 5 edit the same keydown chain.
9.  **Earlier designs promise what this one must deliver.**
    - [#261 § 8](./wj-grid-261-resizing.md) promises a "Resize" item.
    - [#260 D3, § 6, § 7](./wj-grid-260-sorting.md), [#259](./wj-grid-259-phone-layout.md),
      `10-wj-grid.md:238` and the `WjGrid` TSDoc (`wj-grid.ts:158-160`) promise that "the menu
      shows the whole sort". `sortKeys` (`wj-grid.ts:321-327`) already holds the effective keys,
      including those of hidden columns, and `sortFromHeader` (`wj-grid.ts:860-870`) already
      turns them into one sentence.

## Goals

1.  A user can open the menu of any header whose column sorts or resizes:
    - by keyboard with Alt+ArrowDown, Shift+F10 or the ContextMenu key (Option+ArrowDown on
      macOS);
    - with a mouse or pen by clicking the glyph, whose target is at least 24 × 24 px;
    - with a finger by tapping the glyph, whose hit area in touch mode is at least 48 × 48 px
      (or the header's height, if smaller).
2.  The menu offers, for a resizable column: Resize, Fit to content, Reset width and Reset all
    widths; for a sortable column (PR 2): Sort ascending, Sort descending, Add to sort and Remove
    from sort, under a caption that reads the whole sort.
3.  Every item does what its label says regardless of the current state: "Sort descending" on an
    ascending column makes it descending; it never cycles.
4.  Enter on a header still sorts; a click on the header text still sorts; the header is still
    one grid cell and one tab stop; the glyph never sorts and never takes focus; Tab from an open
    menu moves focus past the grid as Tab from the header would.
5.  Opening the menu twice from the same gesture (Shift+F10 or ContextMenu plus the native
    `contextmenu` event on Windows) shows it once. Closing it returns focus to the header it
    came from, found by column id, when focus was in the menu.
6.  Each command is announced as the same command is announced today (sort, fit, reset).
    Reset all is announced once.
7.  Reset all widths removes the entries of every declared resizable column, including those
    hidden by `hideBelow`, and keeps the entries of unknown and non-resizable columns.
8.  Fit from the menu and End in resize mode compute the same width, because both call
    `fitWidth`.
9.  New texts exist in English and Italian, as required keys like those of #260 and #261 (D3).
10. The roadmap's quality bars ([`10-wj-grid.md` § Quality bars](../analysis/10-wj-grid.md#quality-bars-every-phase))
    are met: specs, 360 / 840 / 1280 px, keyboard only, NVDA, JAWS and VoiceOver, light and dark,
    forced colours, 200 % font, both languages. The menu fits at 360 px with 200 % font by
    scrolling inside itself.
11. After PR 1, [#261 D10](./wj-grid-261-resizing.md#decisions) (pointer reset, 24 px target, fit
    on touch) is closed. After PR 2, [#260 D8](./wj-grid-260-sorting.md#decisions) (multi-sort on
    touch) and the hidden-key gap of #260 D3 are closed. The only remaining gap is the one in
    Risks, with an owner.

## Non-Goals

- **Hide, pin and the column chooser:** #262 and #263. #262 delivered Hide column and Columns…
  in a third `column` group, and the chooser as a modal dialog
  ([#262 design](./wj-grid-262-column-reorder.md)); #263 adds pinning.
- **Right-click and long-press on a header:** left to the phase 5 context menu, together with
  cells and rows. The native browser menu stays available on headers.
- **Drag-to-resize on touch:** removed by this design (D6). Resize on touch goes through the
  Resize item.
- **A public menu or item API** (`menuItems` input, item templates, events per item): phase 5.
- **Submenus, icons, typeahead, separators with labels.**
- **An input to turn the menu off:** the menu follows `sortable` and `resizable`.
- **Changing the shape of `sort` or `widths`,** or saving anything new: #266.
- **Undo for Reset all widths:** the app owns `widths` and can keep history.
- **A bottom sheet on narrow screens:** a follow-up issue, opened only if the anchored menu fails
  at 360 px with 200 % font (Alternative 9).

## Open Questions

- **How screen readers announce `aria-haspopup` on a column header** (§ 9): checked with NVDA,
  JAWS and VoiceOver in PR 1. If one reads the header as a button and hides the sort state, the
  attribute is dropped and the hint alone tells the keys.

## Decisions

| ID  | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Why                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D0  | Scope: #265 is the header menu only. The issue is retitled "header menu", the column chooser moves to #262, and the phase 2 gate in `10-wj-grid.md` is restated (§ 13).                                                                                                                                                                                                                                                                                                                                                                                                                                                 | The chooser lists every column; a per-column menu is the wrong place for it. Chosen by the author.                                                                                                                                                                                                                                                                                                                          |
| D1  | Alt+ArrowDown, Shift+F10 and the ContextMenu key on a focused header open its menu; Enter, Shift+Enter and a click on the header text keep sorting.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Enter sorts since [#260 D2](./wj-grid-260-sorting.md#decisions); all three keys are free on a header (Problem, point 4) and are what menus in desktop grids use.                                                                                                                                                                                                                                                            |
| D2  | The menu is a private child component, `WjGridHeaderMenu` (four files, not exported), and is outside the grid's focus model: it is not a cell; while it has focus, the grid does not (`hasFocus` is false); its items and root take `tabindex="-1"`; only `closeMenu` returns focus.                                                                                                                                                                                                                                                                                                                                    | Keeps menu state and keys out of `wj-grid.ts` (Problem, point 8). `hasFocus` (`wj-grid.ts:433`) is read only by `finishResize` (tooltip) and `syncFocus`, and `syncFocus` with `hasFocus` false never steals focus, which is what the menu needs when the app writes `sort` or `widths` while it is open. Every grid handler already ignores events whose target is not one of its cells (`ownCell`). Chosen by the author. |
| D3  | New text keys are required, in every set. This is a breaking change for an app that builds a full `WjGridTexts` at compile time.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | The package is not published yet, #260 and #261 did the same, and `WjGridIntl.use(set, overrides)` already takes partial overrides.                                                                                                                                                                                                                                                                                         |
| D4  | The menu opens while the grid shows its loading or error state.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Header clicks and resizing already work there; the header holds focus in both states.                                                                                                                                                                                                                                                                                                                                       |
| D5  | The glyph is a `span` with `aria-hidden="true"`, no `tabindex` and `data-wj-grid-no-sort`, absolutely positioned in the header's end padding, before the resize handle. It is always drawn, at 3:1 contrast or more against the header at rest, stronger while the header is hovered or focused; it is hidden with `opacity`, never `display`.                                                                                                                                                                                                                                                                          | One tab stop and one grid cell per header (#260 Alt B); `measureFit` skips absolutely positioned children, so fits do not change with the glyph's state (Problem, point 6); always visible so a pointer user can find it (WCAG 1.4.11).                                                                                                                                                                                     |
| D6  | No drag-to-resize on touch. A click on the glyph is the only pointer opener, in every mode. The header's end padding is 2 rem in every mode. In touch mode only, the glyph gets a 48 px hit area through an absolutely positioned `::before`, and the 8 px resize handle gets `pointer-events: none`. A finger resizes with menu → Resize → a tap where the edge should go (the existing touch placement of resize mode, `wj-grid.ts:807-827`). **Reversal:** this removes the continuous touch drag shipped in #335 ([#261 D1, PR 3, CUJ 7](./wj-grid-261-resizing.md#decisions)) and the 48 px focused-header handle. | A glyph and a drag zone cannot share the end of a touch header (Problem, point 5). #261 Alternative I rejected "no touch handle" only because touch then had no resize at all; the Resize item now gives it one. Padding that does not change with the pointer keeps fit widths and the room for header text the same on every device. Chosen by the author.                                                                |
| D7  | An item the column cannot do is left out; an item that would change nothing now is disabled but stays focusable and is read with its state. A column with no items has no menu, no glyph and no opener.                                                                                                                                                                                                                                                                                                                                                                                                                 | APG menu guidance; a disabled item tells the user why nothing happens instead of moving items around.                                                                                                                                                                                                                                                                                                                       |
| D8  | Menu keys follow the WAI-ARIA APG menu pattern: ArrowDown and ArrowUp move and wrap; Home and End go to the first and last item; Enter and Space choose; Escape and Alt+ArrowUp close; Tab and Shift+Tab close and are not prevented.                                                                                                                                                                                                                                                                                                                                                                                   | Wrapping and Alt+ArrowUp are the pattern's common options. Tab is not prevented: focus is put back on the header synchronously, so the browser's Tab moves on from the header and leaves the grid, as a Tab from the header would.                                                                                                                                                                                          |
| D9  | The menu does not open in resize mode, and the glyph takes no presses in resize mode.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | In resize mode the arrows and Shift+F10 belong to the mode (Problem, point 4), and a press anywhere in the header row places the edge.                                                                                                                                                                                                                                                                                      |
| D10 | The popup is one `popover="manual"` element per grid, placed with `placeMenu` under the header, aligned to the header's start edge (above it when there is more room there), with a maximum height capped by the room on its side and scrolling inside. The tooltip is hidden while the menu is open and does not open over it.                                                                                                                                                                                                                                                                                         | Top layer without a dependency; the tooltip's sideways placement, including RTL. Capping the height by the room keeps the last item on screen, which a fixed cap does not when the header is low (200 % font).                                                                                                                                                                                                              |
| D11 | Every opener calls `openMenu(columnId)`, which refuses only a column that is not resolved or has no items. While the menu is open, a `contextmenu` event inside the grid is prevented.                                                                                                                                                                                                                                                                                                                                                                                                                                  | Goal 5. Other states cannot reach an opener: a press on a handle swallows header keys (`wj-grid.ts:696-712`), resize mode takes the keys (`wj-grid.ts:713-716`) and the glyph's presses (D9).                                                                                                                                                                                                                               |
| D12 | Reset all widths removes the entry of every declared resizable column (`columns().filter(c => c.resizable)`, tested with `Object.hasOwn`), keeps every other entry, writes `widths` once, announces once, and is disabled when none of those columns has an entry.                                                                                                                                                                                                                                                                                                                                                      | Goal 7. This is the rule of [#261 D4](./wj-grid-261-resizing.md#decisions) applied to all columns at once: an entry belongs to its column, even while `hideBelow` hides it; entries the grid does not recognise are the app's.                                                                                                                                                                                              |
| D13 | (PR 2) `applySortCommand(sort, columnId, command, isSortable)`, with `command` one of `asc`, `desc`, `add`, `remove`, is a new pure function next to `applySortAction`. It reads the effective keys (`effectiveKeys`) and keeps every entry it does not touch, as `applySortAction` does ([#260 D3](./wj-grid-260-sorting.md#decisions)). Sort ascending and Sort descending are radio items; Add to sort is offered only when the column is not an effective key and there is at least one effective key; Remove from sort only when the column is an effective key.                                                   | Goal 3: each item does what it says, whatever the state (Problem, point 1).                                                                                                                                                                                                                                                                                                                                                 |
| D14 | (PR 2) The sort group starts with a caption that reads the whole sort: the `sortedBy(keys)` or `notSorted` text built from `sortKeys`, the same sentence a header click announces. The caption is not focusable and is referenced by the radio items' `aria-describedby`. No new text key.                                                                                                                                                                                                                                                                                                                              | Closes the hidden-key gap of #260 D3 and `10-wj-grid.md:238` (Problem, point 9) by reuse.                                                                                                                                                                                                                                                                                                                                   |
| D15 | Headers with a menu get `aria-haspopup="menu"`, `aria-keyshortcuts="Alt+ArrowDown Shift+F10"` and a third hint in their description. They do not get `aria-expanded`.                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Not every screen reader reads `aria-keyshortcuts`, so the hint carries the keys; `aria-expanded` would collide with row and group expansion in #264.                                                                                                                                                                                                                                                                        |

## Critical User Journeys

Each journey names the PR that delivers it.

1. **Reset a width with the mouse (PR 1).** Ana uses a mouse. She widened "Notes" by dragging.
   She hovers its header; the glyph darkens. She clicks it: the menu opens under the header with
   Resize, Fit to content, Reset width, Reset all widths, and focus is on Resize. She clicks
   Reset width: the menu closes, the column returns to its default width, focus is on the
   "Notes" header, and the live region says "Notes, automatic width".
2. **Fit a column on a phone (PR 1).** Bo taps the glyph at the end of the "Unit" header. The
   menu opens. He taps Fit to content; the column fits its header and rendered cells and the menu
   closes.
3. **Resize on touch (PR 1).** Bo opens the "Unit" menu and taps Resize. The header enters resize
   mode as it does with Ctrl+Enter today; he taps in the header row where the edge should go, and
   the width is set.
4. **Keyboard and screen reader (PR 1).** Chen uses NVDA. He moves to the "Date" header with the
   arrows. NVDA reads "Date, column header, sorted ascending, has popup menu, … Alt+Down arrow or
   Shift+F10 for the column menu". He presses Alt+ArrowDown: "Date column menu, Resize, menu
   item, 1 of 4". No column has a width entry, so Reset width and Reset all widths are read as
   unavailable. He presses Escape: the menu closes and focus is back on "Date".
5. **Leave the menu without choosing (PR 1).** With the menu open, Escape returns focus to the
   header; Tab closes the menu and moves focus past the grid; a click elsewhere closes the menu
   and focus goes where she clicked; scrolling the grid closes it and puts focus on the header.
6. **Sort descending directly (PR 2).** Ana opens the "Date" menu on a list sorted by "Unit"
   ascending, then "Date" ascending. The caption reads "Sorted by Unit, ascending, then by Date,
   ascending", and "Sort ascending" is a checked radio item. She chooses "Sort descending": "Date"
   becomes descending and stays the second key, and the announcement is the sentence a header
   click would give.
7. **Sort by two columns on a phone (PR 2).** Bo sorts by "Unit" with a tap on its header text.
   He opens the "Date" menu and chooses Add to sort: the list is sorted by unit, then by date, and
   "Date" shows key 2. Later he opens the "Unit" menu and chooses Remove from sort: "Date" becomes
   the only key.

## Technical Plan

Line references are relative to `client/projects/wj-grid/src/` at `a96a09a`.

### 1. Components and data flow

```
WjGrid (host, role="grid" inside)
 ├─ header cell.has-menu [aria-haspopup, aria-keyshortcuts]
 │    ├─ span.header-text
 │    ├─ span.sort-indicator
 │    ├─ span.menu-glyph      (new, aria-hidden, data-wj-grid-no-sort)
 │    └─ span.resize-handle
 ├─ … rows, live regions, hints, tooltip
 └─ wj-grid-header-menu       (new, private; outside role="grid")
        └─ div[popover=manual][role=menu][tabindex=-1]
             ├─ div.caption   (PR 2, not focusable)
             └─ div[role=menuitem | menuitemradio][tabindex=-1] × n

openers ──► WjGrid.openMenu(columnId) ──► menuColumn = signal<string | null>
                                              │ items = computed(menuItems(column, state, texts))
                                              ▼
                     @for over [menuColumn] tracked by columnId:
                     WjGridHeaderMenu [items] [label] [caption] [anchor lookup] [rtl]
                                              │ (choose) item id
                                              │ (close) reason
                                              ▼
                     WjGrid.closeMenu(focus policy), then runMenuCommand(columnId, id)
                     → enterResizeMode | fitColumn | resetWidth | resetAllWidths
                       | applySortCommand (PR 2), then the existing announcement
```

`WjGridHeaderMenu` (`header-menu/wj-grid-header-menu.ts`, `.html`, `.scss`, `.spec.ts`):

- **Inputs:** the items, the menu's accessible name ("Date column menu"), the caption (PR 2), a
  function that returns the header cell for placement, and whether the grid is right-to-left.
- **Outputs:** `choose` (the item id) and `close` (`'escape' | 'tab' | 'outside'`).
- **Owns:** showing the popover, placement on open and when it resizes, which item has focus,
  its keys (§ 4), and the outside-press listener.
- **Does not own:** what items exist, what a command does, announcements, focus after closing,
  or hiding the popover. The grid decides those in `closeMenu`.

The grid renders the menu with `@for` over a list that holds the open column's id, or nothing,
tracked by column id. Opening another column's menu therefore destroys the old component and
creates a new one; nothing stores a header element that a re-render could replace.

The focus model (D2), as rules:

1. The menu is not a cell. While the menu has focus, the grid does not: the grid's existing
   `onFocusOut` sets `hasFocus` to false when focus moves into the menu, and no grid handler
   acts on events from the menu, because each one already filters with `ownCell`.
2. Every item and the menu root have `tabindex="-1"`. There is no roving `tabindex="0"`, so Tab
   never lands on an item, and a press on a part of the menu that is not an item (the caption,
   a separator, the padding) focuses the root, never the grid host.
3. Only `closeMenu` returns focus. It runs synchronously, before the component is removed:
   it calls `hidePopover()`, then, if `document.activeElement` is inside the menu, focuses
   according to its policy, with `preventScroll`: the header of the menu's column (found by id
   with `headerCellOf`), else the active cell, else nothing.
4. The menu is keyed by column (the `@for` above), so a re-render of the header row cannot leave
   it anchored to a removed element.

### 2. Item descriptors

A private type in `header-menu/menu-item.ts`, built by a pure function so it can be tested
without the DOM:

```ts
interface MenuItem {
  id: string; // 'resize' | 'fit' | 'reset-width' | 'reset-all-widths' | 'sort-asc' | …
  label: string; // from WjGridTexts, title case
  kind: "command" | "radio";
  checked?: boolean; // radio items only
  disabled?: boolean;
  group: "sort" | "width"; // groups are separated by a role="separator"
}

function menuItems(
  column: WjGridResolvedColumn<unknown>,
  state: MenuState,
  texts: WjGridTexts,
): MenuItem[];
// MenuState, built by the grid from sortState() and widths():
// the column's effective key (direction and position) or none, whether any effective key exists,
// whether the column has a width entry, whether any declared resizable column has one.
```

Group order: sort, width, then column (Hide column and Columns…, added by #262). #263 adds a
`pin` group to this function;
phase 5 may make the type public. Nothing here is exported from `public-api.ts`.

Which items appear (D7):

| Item                          | Appears when                                                                      | Disabled when                                                  |
| ----------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Sort ascending (radio, PR 2)  | `sortable`                                                                        | never; checked when the column is an effective key, ascending  |
| Sort descending (radio, PR 2) | `sortable`                                                                        | never; checked when the column is an effective key, descending |
| Add to sort (PR 2)            | `sortable`, the column is not an effective key, at least one effective key exists | never                                                          |
| Remove from sort (PR 2)       | `sortable`, the column is an effective key                                        | never                                                          |
| Resize                        | `resizable`                                                                       | never                                                          |
| Fit to content                | `resizable`                                                                       | never; the width is measured only when the command runs        |
| Reset width                   | `resizable`                                                                       | the column has no entry in `widths`                            |
| Reset all widths              | `resizable`                                                                       | no declared resizable column has an entry in `widths`          |

Choosing a checked radio item changes nothing, closes the menu and announces nothing.

How a pointer chooses: a `click` on an enabled item chooses it; a `click` on a disabled item does
nothing and leaves the menu open; hovering an item moves focus to it (`pointermove`), as in
desktop menus, so keys and pointer share one focused item.

### 3. Openers

`openMenu(columnId)` in `WjGrid` returns if the column is not resolved or `menuItems` is empty
(D11). If the menu is already open for the same column, it closes it (a second click on the glyph
toggles). Otherwise it hides the tooltip and clears its timer, sets the active cell to the
header (as a click on the handle does today) and sets `menuColumn`. The menu component focuses
its first enabled item after it is shown.

Openers:

- **Keys** (D1), in `onKeydown`, in the header block, before the Enter branch, on a header cell
  that is the event target and has a menu: Alt+ArrowDown (no other modifier), Shift+F10 (no
  other modifier), or ContextMenu (no modifier). The event is prevented. Repeats are ignored.
- **Glyph** (mouse, pen and touch): `(click)` on `span.menu-glyph`. Because of
  `data-wj-grid-no-sort`, `onClick` does not sort. The outside-press listener of the menu ignores
  a press on the glyph of the open column, so the click can toggle.
- **Dedup** (D11): a host `(contextmenu)` listener calls `preventDefault()` while the menu is
  open. On Windows, Shift+F10 and ContextMenu fire `keydown` and then `contextmenu`; the first
  opens the menu, the second finds it open. A right-click elsewhere first fires `pointerdown`,
  which closes the menu as an outside press, so the browser menu still appears.

### 4. Menu keys

Handled by `WjGridHeaderMenu` on its own element; every key below is prevented except Tab.

| Key                 | Effect                                                    |
| ------------------- | --------------------------------------------------------- |
| ArrowDown / ArrowUp | Next / previous item, wrapping; disabled items are stops. |
| Home / End          | First / last item.                                        |
| Enter, Space        | Choose the focused item; nothing if it is disabled.       |
| Escape, Alt+ArrowUp | `close('escape')`.                                        |
| Tab, Shift+Tab      | `close('tab')`, not prevented.                            |
| Any other key       | Ignored and not prevented. No typeahead.                  |

On macOS, Alt is Option: Option+ArrowDown opens and Option+ArrowUp closes. The event has
`altKey` on both platforms, so the code needs no platform check. The hint says "Alt", which Mac
keyboards also print on the Option key. Shift+F10 needs Fn on most Mac keyboards; it still works
but the hint leads with Alt+ArrowDown.

### 5. Closing

Every close goes through `closeMenu(policy)` (§ 1, rule 3), which sets `menuColumn` to `null`.

| Trigger                                                                   | Who notices                                                                                               | Focus policy                                                                    |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Escape, Alt+ArrowUp                                                       | menu → `close('escape')`                                                                                  | the header                                                                      |
| Tab, Shift+Tab                                                            | menu → `close('tab')`                                                                                     | the header, synchronously in `keydown`; the browser's Tab then moves on from it |
| Choosing an item                                                          | menu → `choose(id)`                                                                                       | the header, then the command runs (§ 6)                                         |
| Press outside the menu (not on the open glyph)                            | menu, capture `pointerdown` on `document` → `close('outside')`                                            | none: focus goes where the press goes                                           |
| The grid, an ancestor or the page scrolls, except scrolls inside the menu | grid, capture `scroll` listener on `document` while open, ignoring events whose target is inside the menu | the header                                                                      |
| The window or visual viewport resizes                                     | grid, `resize` on `window` and on `visualViewport` while open                                             | the header                                                                      |
| The column is no longer resolved (`columns` change, `hideBelow`)          | grid, `effect` on the menu's column and items                                                             | the active cell, as for any hidden column (#259)                                |
| The column loses `sortable` and `resizable`                               | grid, same `effect`: items empty                                                                          | the header                                                                      |
| Resize mode starts some other way                                         | grid, `enterResizeMode`                                                                                   | none (the mode moves it)                                                        |
| Another header's opener                                                   | grid, `openMenu` replaces the column                                                                      | the new menu                                                                    |
| The grid is destroyed                                                     | Angular removes the component and its listeners                                                           | none                                                                            |

Focus that leaves the menu for something outside the grid without a press (a screen reader
cursor, another window) does not close the menu; the next outside press, scroll or Escape does.

Not closing: a change of `rows`, `loading` or `error` (D4), of `sort` or `widths` from the app,
or of the language. The items are a `computed` of these signals, so labels, checked and disabled
states and the caption update in place; the focused item keeps focus by its id, or moves to the
first item if it disappeared.

### 6. Commands

`runMenuCommand(columnId, id)`, after `closeMenu` has put focus back on the header:

- **Resize:** `enterResizeMode(column, currentWidth(column), true)`, the Ctrl+Enter path
  (`wj-grid.ts:1062`), so the mode is announced at once.
- **Fit to content:** a new `fitColumn(column)`: `fitWidth(column)`; if it returns `null`, nothing
  happens; else it writes the width to `widths` when it changes, announces `widthFitted`, and
  calls `finishResize`. `onHandleDblClick` (`wj-grid.ts:995`) calls it after its press checks.
  End in resize mode keeps its own path: it sets a draft from `fitWidth` and waits for Enter or
  Escape (`wj-grid.ts:1112-1121`).
- **Reset width:** `resetWidth(column)` (`wj-grid.ts:1160`).
- **Reset all widths:** a new `resetAllWidths()`, as D12.
- **Sort items (PR 2):** `sort.set(applySortCommand(sort(), columnId, command, isSortable))`, then
  the announcement of `sortFromHeader`, extracted into `announceSort()` and called from both
  (Problem, point 2).

Announcements made while focus moves back to the header use `announceLater`
(`wj-grid.ts:881`), as resize mode does, so the header's own reading does not cut them off.

`applySortCommand` (PR 2) lives in `wj-grid-sort.ts` next to `applySortAction`. "Key" means an
effective key; entries that are not effective (unknown or non-sortable columns) are kept as they
are, in place.

| Command        | Column is a key                      | Column is not a key                       |
| -------------- | ------------------------------------ | ----------------------------------------- |
| `asc` / `desc` | set its direction, keep its position | the column becomes the only effective key |
| `add`          | unchanged (not offered)              | appended, ascending                       |
| `remove`       | removed; the others keep their order | unchanged (not offered)                   |

### 7. The tooltip

- `showTooltip` returns while the menu is open, so hovering another header does not open a
  tooltip over the menu. The capture-phase Escape listener of the tooltip (`wj-grid.ts:466`) is
  not installed while the tooltip is hidden, so it cannot take the menu's Escape.
- When focus returns to a truncated header, its tooltip opens as it does today; a second Escape
  hides it.

### 8. Glyph and styles

- **Header.** Headers with a menu get the class `has-menu`: `position: relative` and
  `padding-inline-end: 2rem` (the glyph's 1.5 rem plus the handle's 0.5 rem), in every mode, so
  text and the sort indicator never sit under the glyph and `measureFit` counts the same padding
  on every device.
- **Glyph.** `span.menu-glyph` is absolutely positioned, vertically centred, at
  `inset-inline-end: var(--wj-grid-resize-handle-width, 0.5rem)`, `1.5rem` square (24 px), drawn
  as three CSS dots (a chevron in the first version; #348 changed it, as it read as a sort arrow) with `--wj-grid-menu-glyph-color` (3:1 against the header at rest), full
  `currentColor` on `:hover`, `:focus` and `:focus-within` of the header. `cursor: pointer`.
- **Touch mode** (`:host(.wj-grid-touch)` only). The glyph's `::before` is absolutely positioned
  and centred on it, `3rem` square (or the header's height), so the hit area is 48 px while the
  layout does not change. `span.resize-handle` gets `pointer-events: none`. The rule that widens
  the focused header's handle to 3 rem with `touch-action: none` (`wj-grid.scss:171-174`) and its
  property `--wj-grid-resize-handle-touch-width` are removed. A tap on the last 1.5 rem of a
  header's text area therefore opens the menu instead of sorting; the rest of the header still
  sorts.
- **Resize mode:** `.resize-mode .menu-glyph { pointer-events: none; opacity: 0 }`, so a press
  there places the edge (D9) and nothing invites a click.
- **Forced colours:** the glyph uses `ButtonText`, with `CanvasText` for the focused header, like
  the handle. The menu uses `Canvas` and `CanvasText`, the focused item `Highlight` and
  `HighlightText`, with a 1 px `CanvasText` border.
- **Menu:** `position: fixed`, `inset: auto`, `margin: 0`, `max-block-size: min(20rem, 100dvh -
2rem)` (lowered from code to the room between the header and the viewport edge),
  `overflow-block: auto`, `font: var(--wj-grid-font, inherit)`; items at least `3rem` tall in touch
  mode and `2rem` otherwise; text wraps (200 % font at 360 px). Colours come from
  `--wj-grid-menu-background`, `--wj-grid-menu-color` and `--wj-grid-menu-focus-background`, with
  `light-dark()` defaults like the tooltip's (for example
  `light-dark(#fff, #2b2b2b)`). Everything stays in `@layer wj-grid`.
- **Minimum width.** At the default 5 rem a menu column keeps 0.75 rem of start padding,
  1.25 rem of sort indicator and 2 rem of end padding, so its text gets 1 rem and truncates with
  a tooltip. An app can raise `minWidth`.

### 9. ARIA

- The menu: `role="menu"`, `aria-label` from `texts.menuLabel(header)`; items `role="menuitem"`
  or `role="menuitemradio"` with `aria-checked`; disabled items `aria-disabled="true"` (never the
  `disabled` attribute, so they stay focusable); groups split by `role="separator"`. Items are
  `div`s with `tabindex="-1"`, not buttons, so Space and Enter are handled once. Item ids are
  `${gridId}-menu-${itemId}`.
- The caption (PR 2): `id="${gridId}-menu-key"`, plain text, no role; each radio item has
  `aria-describedby` pointing to it.
- Headers with a menu: `aria-haspopup="menu"` (supported on `columnheader` through `gridcell`),
  `aria-keyshortcuts="Alt+ArrowDown Shift+F10"`, and `${gridId}-menu-hint` appended to
  `describedBy(column)` (`wj-grid.ts:1290`), after the sort and resize hints.
- No `aria-expanded` (D15), no `aria-controls` (the menu exists only while open).
- The popover is outside `role="grid"` in the accessibility tree because it is outside `.table`
  in the DOM.

### 10. Texts

New required keys in `WjGridTexts`, `WJ_GRID_EN` and `WJ_GRID_IT`. Item labels are title case and
separate from the lowercase fragments `sortAscending` and `sortDescending`, which stay as they are.

| Key                  | PR  | English                                         | Italian                                                |
| -------------------- | --- | ----------------------------------------------- | ------------------------------------------------------ |
| `menuLabel(header)`  | 1   | `${header} column menu`                         | `Menu della colonna ${header}`                         |
| `menuHint`           | 1   | Alt+Down arrow or Shift+F10 for the column menu | Alt+Freccia giù o Maiusc+F10 per il menu della colonna |
| `menuResize`         | 1   | Resize                                          | Ridimensiona                                           |
| `menuFit`            | 1   | Fit to content                                  | Adatta al contenuto                                    |
| `menuResetWidth`     | 1   | Reset width                                     | Ripristina larghezza                                   |
| `menuResetAllWidths` | 1   | Reset all widths                                | Ripristina tutte le larghezze                          |
| `widthsReset`        | 1   | All column widths reset                         | Larghezze di tutte le colonne ripristinate             |
| `menuSortAscending`  | 2   | Sort ascending                                  | Ordina in modo crescente                               |
| `menuSortDescending` | 2   | Sort descending                                 | Ordina in modo decrescente                             |
| `menuAddToSort`      | 2   | Add to sort                                     | Aggiungi all'ordinamento                               |
| `menuRemoveFromSort` | 2   | Remove from sort                                | Rimuovi dall'ordinamento                               |

The caption (PR 2) reuses `sortedBy` and `notSorted`; it needs no key.

### 11. `measureFit` stability

The glyph and its touch `::before` are absolutely positioned, so `measureFit`
(`column-resize.ts:50`) skips them; the 2 rem end padding is counted, the same in every mode.
Fit from the menu and End in resize mode both call `fitWidth`, so they compute the same width
(Goal 8). Fits of menu headers are 1.5 rem wider than in #261, because the end padding grew from
0.5 rem; `widths` saved by an app keep their values.

### 12. Public surface

- **Breaking for consumers:** `WjGridTexts` gains the required keys of § 10; an app that builds a
  full set at compile time must add them.
- **New:** `--wj-grid-menu-background`, `--wj-grid-menu-color`,
  `--wj-grid-menu-focus-background`, `--wj-grid-menu-glyph-color`.
- **Removed:** `--wj-grid-resize-handle-touch-width`, with the touch drag (D6).
- No new input, output or export in `public-api.ts`. The package is unreleased, so there is no
  deprecation alias; the PR descriptions list these changes.

### 13. Documents to update

| Where                                                                                                              | Change                                                                                                                                                                                                                                                                                                              | PR  |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| [#261](./wj-grid-261-resizing.md) D1, D9, D10, PR 3, Non-Goals, § 8, CUJ 7, Alternative I                          | The touch drag is removed (D6); touch resizes through the Resize item; pointer reset ships; D10's gap is closed.                                                                                                                                                                                                    | 1   |
| `wj-grid-column.ts`, `resizable` TSDoc                                                                             | Describe the menu; drop the touch drag and "Pointer users cannot reset a width yet…".                                                                                                                                                                                                                               | 1   |
| [#258](./wj-grid-258-aria-keyboard-texts.md)                                                                       | Alt+ArrowDown, Shift+F10 and ContextMenu on a header open its menu.                                                                                                                                                                                                                                                 | 1   |
| `10-wj-grid.md`                                                                                                    | Phase 2 (lines 106-108): retitle #265, move the column chooser to #262, restate the gate. Resizing (line 244): no touch drag; the gap of line 250 closed. Line 30-31: "resize handles can be used with a finger" becomes "resize works by touch through the header menu". Header keys table: the three opener keys. | 1   |
| [#260](./wj-grid-260-sorting.md) D3, D8, line 94, line 319, line 365, line 376                                     | D8's gap and the hidden-key gap closed by the menu caption.                                                                                                                                                                                                                                                         | 2   |
| `wj-grid.ts:158-160`, `WjGrid` TSDoc; `sortable` TSDoc; [#259](./wj-grid-259-phone-layout.md); `10-wj-grid.md:238` | The whole sort is shown in the menu; mention the sort items.                                                                                                                                                                                                                                                        | 2   |

## Risks

| Risk                                                                                               | Effect                                                                                | Mitigation and owner                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screen reader users on touch cannot reach the glyph, which is `aria-hidden`, and have no keyboard. | They can sort with a double-tap on the header, but have no Add to sort, Fit or Reset. | Declared gap. Owner: the phase 5 context menu, which keeps long-press. Fallback for #262: one opener outside `role="grid"` that targets the active column (Alternative 8); not adopted because the VoiceOver iOS cursor may not move DOM focus, so `active()` may not follow it (unverified). |
| Removing the touch drag (D6) is a reversal of #335.                                                | A finger resize takes three taps instead of one drag.                                 | Accepted by the author; restated in #261 and `10-wj-grid.md` (§ 13).                                                                                                                                                                                                                          |
| A screen reader reads a header with `aria-haspopup` as a button.                                   | The sort state may not be read.                                                       | Open Question; the attribute is dropped if so, and the hint carries the keys.                                                                                                                                                                                                                 |
| The anchored menu does not fit at 360 px with 200 % font.                                          | Items are cut off.                                                                    | Maximum height and scrolling inside; if that fails, the bottom sheet follow-up (Alternative 9).                                                                                                                                                                                               |
| A tap on the last 1.5 rem of a header's text area opens the menu instead of sorting (touch mode).  | A user who meant to sort gets the menu.                                               | The menu has the sort items (PR 2); Escape or an outside tap closes it.                                                                                                                                                                                                                       |

## Alternatives Considered

1. **A click on the header opens the menu.** Rejected by author: the click already sorts
   ([#260 D2](./wj-grid-260-sorting.md#decisions)). Moving sorting elsewhere would break what
   users and the #260 specs rely on.
2. **Right-click and long-press only.** Rejected by author: neither shows on screen, so nobody
   finds them, and neither is an equivalent pointer target under WCAG 2.5.8. Both stay possible
   in phase 5.
3. **A focusable button in each header.** Rejected in [#260 Alt B](./wj-grid-260-sorting.md):
   a widget inside the header makes it a cell with interaction mode, adds a step before sorting
   and breaks the one-cell, one-stop rule.
4. **CDK Menu or CDK Overlay.** Rejected by author: it adds `@angular/cdk` as a peer dependency
   of a package that today needs only `@angular/common` and `@angular/core`. The native
   `popover` attribute and the tooltip's placement helpers cover the placement this menu needs.
5. **A native `<select>` or `<dialog>`.** Rejected by author: a `<select>` cannot be anchored
   as a menu or hold radio items and commands together; a `<dialog>` is not a menu to screen
   readers and returns focus to the opener element, not to a header found by column id.
6. **A glyph shown only on the focused header on touch.** Rejected by author: to open
   another column's menu, a touch user would first tap that header, which sorts it.
7. **The sort indicator doubling as the glyph.** Rejected by author: the indicator sits
   inside the click target that sorts, so a tap meant to open the menu would sort, and columns
   that resize but do not sort have no indicator.
8. **One opener outside the grid** ("Columns" button, or a visually hidden "Column menu: Date"
   button that targets the active column). Not chosen by author: it adds a focus stop outside the
   grid, and the screen reader case it would solve depends on the VoiceOver iOS cursor moving DOM
   focus, which is unverified. Recorded as the fallback for #262 (Risks).
9. **A bottom sheet on narrow screens.** Deferred by author to a follow-up issue, opened only if
   the anchored menu does not fit at 360 px with 200 % font even with its maximum height and
   scrolling.
10. **Keep drag-to-resize on touch, in a 48 px "tools zone" shared with the glyph** (a tap opens
    the menu, a drag resizes). Rejected by author: the end padding had to grow to 3 rem on touch,
    leaving 0 rem of text at the default minimum width, making fits depend on the last pointer
    and moving every header when the pointer changed; and it needed a coarse-pointer media query
    that also matched touchscreen laptops.
11. **The grid treats the menu as owned focus** (one predicate `ownCell(x) || menu.contains(x)`
    in `onFocusOut` and `syncFocus`). Rejected by author: it adds a third branch to `syncFocus`
    and its own spec, while `hasFocus` false while the menu is open is already the wanted state
    (D2).
12. **Show only the column's own key position, and hand the whole sort to #262.** Rejected by
    author: `sortKeys` and `sortedBy` already build the whole sentence (D14).
13. **A long-press spike and a third PR.** Rejected by author: if it passed it would ship
    long-press, which Alternative 2 rejects and #258 reserves for phase 5.

## Detailed Implementation Plan

Paths are relative to the repository root. The branch is `265-header-menu` off the latest
`develop` for PR 1; PR 2 gets `265-header-menu-sort` off `develop` after PR 1 is merged. Commit
messages start with `#265` and cite the D, CUJ and Goal numbers they implement; spec names cite
them too, as in #260 and #261.

### PR 1: menu shell, openers, glyph, width items

Order of work: texts → item builder → menu component → grid wiring and CSS (with the specs they
break) → grid specs → docs. Each step compiles and keeps the specs green.

1. **Texts** (D3, § 10).
   - `client/projects/wj-grid/src/wj-grid-texts.ts`: add `menuLabel`, `menuHint`, `menuResize`,
     `menuFit`, `menuResetWidth`, `menuResetAllWidths`, `widthsReset` to `WjGridTexts`, with
     TSDoc, and their values to `WJ_GRID_EN` and `WJ_GRID_IT`.
   - `client/projects/wj-grid/src/wj-grid-intl.spec.ts`: the existing "every set has every key"
     check covers the new keys; add one case that `menuLabel` puts the header in the text.
2. **Item builder** (§ 2, D7).
   - New `client/projects/wj-grid/src/header-menu/menu-item.ts`: `MenuItem`, `MenuState`,
     `menuItems`, width group only.
   - New `client/projects/wj-grid/src/header-menu/menu-item.spec.ts`: the § 2 width rows: left
     out on a column that does not resize; Fit never disabled; Reset width disabled without an
     entry; Reset all disabled when no declared resizable column has one; empty list for a column
     with neither flag.
3. **Menu component** (D2, D8, D10, § 1, § 4, § 9).
   - New `client/projects/wj-grid/src/header-menu/wj-grid-header-menu.ts`, `.html`, `.scss`,
     `.spec.ts`; selector `wj-grid-header-menu`, standalone, `OnPush`, not exported. After first
     render it calls `showPopover()`, places itself with `placeMenu(header box, menu size,
viewport, 4, rtl)` (next to `placeTooltip` in `grid-tooltip.ts`; it returns the top, the
     left and a maximum height that the menu sets as its `max-block-size`) using the header from
     the lookup input, and focuses the first enabled item. It keeps the focused item id in a
     signal; when items change, focus stays on that id or falls back to the first item. A capture
     `pointerdown` listener on `document` emits `close('outside')` unless the press is inside
     the menu or on the open column's glyph.
     `pointerdown` on the root prevents default when the target is not an item.
   - Spec: the § 4 keys (wrap, Home/End, disabled items as stops, Enter and Space choose, a
     disabled item does not, Escape and Alt+ArrowUp emit `escape`, Tab emits `tab` and is not
     prevented, other keys not prevented); click on an item, on a disabled item, hover moves
     focus; outside press and a press on the glyph; a press on a non-item part does not move
     focus out of the menu (§ 1 rule 2); roles, `aria-checked`, `aria-disabled`, every
     `tabindex` is `-1`; focus kept by id when items change.
4. **Grid wiring and CSS** (D1, D4, D6, D9, D11, D12, D15, § 3, § 5, § 6, § 8).
   - `client/projects/wj-grid/src/wj-grid.ts`: `menuColumn` signal and the items `computed`
     over `resolved()`, `columns()`, `widths()` and `intl.texts()`; `hasMenu(column)` (PR 1:
     `resizable`); `openMenu`, `closeMenu(policy)`, the three opener keys, the `contextmenu`
     dedup, the scroll and resize listeners while open, the closing `effect`;
     `enterResizeMode` closes the menu; `showTooltip` returns while open; `fitColumn`,
     `resetAllWidths`, `runMenuCommand`; `describedBy` appends the menu hint. Remove the
     `canDrag` touch check (`wj-grid.ts:905-907`). Update the `WjGrid` TSDoc resize sentence.
   - `client/projects/wj-grid/src/wj-grid.html`: `has-menu`, `aria-haspopup`,
     `aria-keyshortcuts` on headers with a menu; `span.menu-glyph` before `span.resize-handle`;
     the hints container (`wj-grid.html:124`) also renders when any column has a menu, with the
     `${gridId}-menu-hint` span; the `@for` that renders `wj-grid-header-menu` after the tooltip,
     outside `.table`.
   - `client/projects/wj-grid/src/wj-grid.scss`: § 8; remove `wj-grid.scss:171-174`.
   - `client/projects/wj-grid/theme/material.scss`: map the four `--wj-grid-menu-*` properties to
     `--mat-sys-surface-container`, `--mat-sys-on-surface`, `--mat-sys-secondary-container` and
     `--mat-sys-on-surface-variant`.
   - Specs that break in this step, updated here:
     - `client/projects/wj-grid/src/wj-grid-resizing.spec.ts:394-401` ("a touch press on a handle
       enters resize mode"): becomes "a touch press on a handle does nothing; the glyph opens the
       menu".
     - `wj-grid-resizing.spec.ts:417` onward ("CUJ 7: a finger drags the focused header"):
       rewritten as "CUJ 7: touch resizes through the menu" (Resize, then a tap places the
       edge); the finger-drag cases are deleted.
     - `wj-grid-resizing.spec.ts:907-908` ("describes a header by both hints"): the resizable
       headers also carry the menu hint.
5. **Grid specs.** New `client/projects/wj-grid/src/wj-grid-menu.spec.ts`, one `describe` per
   CUJ 1–5 plus:
   - openers: the three keys, repeats ignored, not in resize mode, not on a column with no
     items, glyph click toggles, no sort from the glyph, opens while loading and after an error;
     Shift+F10 then `contextmenu` shows one menu and the second event is prevented;
   - every row of the § 5 close table, with focus after each; a scroll inside the menu does not
     close it; Tab from the menu moves focus past the grid;
   - focus: `hasFocus` is false while the menu has focus, and an app write to `widths` while it
     is open does not move focus out of the menu;
   - Reset all keeps entries of unknown and non-resizable columns, removes the entry of a column
     hidden by `hideBelow`, writes once and announces once (Goal 7, D12);
   - Fit from the menu and End in resize mode give the same width (Goal 8);
   - the tooltip does not open while the menu is open;
   - `aria-haspopup`, `aria-keyshortcuts` and the hint on menu headers only;
   - touch mode: the glyph's hit area is at least 48 px, the handle takes no presses, the end
     padding is 2 rem in both modes.
6. **Demo.** No change: `client/projects/rota/src/app/dev/patterns/patterns.ts` already has
   columns that sort, resize, do both and do neither.
7. **Docs** (§ 13, PR 1 rows).
   - `client/projects/wj-grid/src/wj-grid-column.ts`: `resizable` TSDoc.
   - `client/projects/wj-grid/README.md`: a "Header menu" section after "Resizing"; the keyboard
     table gets the opener keys and the menu keys; Resizing loses the touch drag and the
     "cannot reset" sentence; the Theming table gets the four menu properties and loses
     `--wj-grid-resize-handle-touch-width`.
   - `docs/designs/wj-grid-261-resizing.md`, `docs/designs/wj-grid-258-aria-keyboard-texts.md`,
     `docs/analysis/10-wj-grid.md`.

### PR 2: sort items

1. `client/projects/wj-grid/src/wj-grid-sort.ts`: `applySortCommand(sort, columnId, command,
isSortable)` and its `WjGridSortCommand` type (not in `public-api.ts`).
   `client/projects/wj-grid/src/wj-grid-sort.spec.ts`: every cell of the § 6 table; entries of
   unknown and non-sortable columns kept in place; the input array is not changed.
2. `client/projects/wj-grid/src/wj-grid-texts.ts`: `menuSortAscending`, `menuSortDescending`,
   `menuAddToSort`, `menuRemoveFromSort` in the type and both sets.
3. `client/projects/wj-grid/src/header-menu/menu-item.ts` and its spec: the sort group and its
   § 2 rows; `MenuState` gains the column's effective key and whether any effective key exists.
4. `client/projects/wj-grid/src/header-menu/wj-grid-header-menu.*`: the radio items and the
   caption input (D14, § 9).
5. `client/projects/wj-grid/src/wj-grid.ts`: `hasMenu` becomes `sortable || resizable`; extract
   `announceSort()` from `sortFromHeader`; the caption from `sortKeys`; `runMenuCommand` handles
   the sort ids; the items `computed` reads `sortState()`.
6. Specs that break in this step, updated here:
   `client/projects/wj-grid/src/wj-grid-sorting.spec.ts:197-200`: sortable headers also carry the
   menu hint.
7. `client/projects/wj-grid/src/wj-grid-menu.spec.ts`: CUJ 6 and 7; a checked radio item changes
   nothing; the announcement equals a header click's; the caption names a key on a column hidden
   by `hideBelow`; items and caption update in place when the app writes `sort` while the menu is
   open.
8. Docs (§ 13, PR 2 rows): `docs/designs/wj-grid-260-sorting.md`,
   `docs/designs/wj-grid-259-phone-layout.md`, `WjGrid` TSDoc, `wj-grid-column.ts` `sortable`
   TSDoc, `client/projects/wj-grid/README.md` Sorting section, `docs/analysis/10-wj-grid.md:238`.

### Target files

| File                                                                                           | PR   | New or changed    |
| ---------------------------------------------------------------------------------------------- | ---- | ----------------- |
| `client/projects/wj-grid/src/header-menu/menu-item.ts`, `.spec.ts`                             | 1, 2 | new               |
| `client/projects/wj-grid/src/header-menu/wj-grid-header-menu.ts`, `.html`, `.scss`, `.spec.ts` | 1, 2 | new               |
| `client/projects/wj-grid/src/wj-grid-menu.spec.ts`                                             | 1, 2 | new               |
| `client/projects/wj-grid/src/wj-grid.ts`, `.html`, `.scss`                                     | 1, 2 | changed           |
| `client/projects/wj-grid/src/wj-grid-texts.ts`                                                 | 1, 2 | changed           |
| `client/projects/wj-grid/src/wj-grid-sort.ts`, `wj-grid-sort.spec.ts`                          | 2    | changed           |
| `client/projects/wj-grid/src/wj-grid-column.ts`                                                | 1, 2 | changed (TSDoc)   |
| `client/projects/wj-grid/src/wj-grid-intl.spec.ts`, `wj-grid-resizing.spec.ts`                 | 1    | changed           |
| `client/projects/wj-grid/src/wj-grid-sorting.spec.ts`                                          | 2    | changed           |
| `client/projects/wj-grid/theme/material.scss`                                                  | 1    | changed           |
| `client/projects/wj-grid/README.md`                                                            | 1, 2 | changed           |
| `docs/designs/wj-grid-265-header-menu.md`                                                      | 1    | new (this design) |
| `docs/designs/wj-grid-258-aria-keyboard-texts.md`, `wj-grid-261-resizing.md`                   | 1    | changed           |
| `docs/designs/wj-grid-259-phone-layout.md`, `wj-grid-260-sorting.md`                           | 2    | changed           |
| `docs/analysis/10-wj-grid.md`                                                                  | 1, 2 | changed           |

### Verification plan

Automated, in every PR, from `client/`:

- `npx ng test wj-grid --watch=false` (the specs above, plus every existing one);
- `npm run lint` and `npm run format:check`;
- `npm run build:grid`, then a grep of the built package for `wj-grid-header-menu` (present) and
  for `--wj-grid-resize-handle-touch-width` (absent);
- `npx ng build rota` (the demo compiles against the library).

By hand on `/dev/patterns` (`npx ng serve rota --port 4317`), per the roadmap's quality bars,
recorded in the PR description:

| Check                                                                                | Expected                                                                                                                   | PR 1 | PR 2 |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ---- | ---- |
| 360, 840 and 1280 px; 200 % font at 360 px                                           | The menu fits, scrolling inside itself; scrolling it does not close it                                                     | ✓    | ✓    |
| Keyboard only: CUJ 4, 5 (and 6), every close trigger of § 5                          | Focus as in the § 5 table; Tab leaves the grid                                                                             | ✓    | ✓    |
| NVDA + Firefox and Chrome, JAWS + Chrome, VoiceOver + Safari on macOS: a menu header | The sort state is still read; `aria-haspopup` does not make it a button (Open Questions)                                   | ✓    |      |
| Same screen readers: the menu                                                        | Menu name, item position, disabled state, radio state, caption, announcements                                              | ✓    | ✓    |
| Touch on a phone: CUJ 2, 3 (and 7)                                                   | The glyph opens the menu at the first tap; a drag on the header edge does not resize; a vertical pan over a header scrolls | ✓    | ✓    |
| Mouse                                                                                | The glyph target is at least 24 × 24 px; clicking the glyph never sorts                                                    | ✓    |      |
| Light and dark, forced colours (Windows contrast themes), English and Italian        | Glyph and menu visible in every theme; focused item marked                                                                 | ✓    | ✓    |
| RTL                                                                                  | The menu aligns to the header's start edge (its right edge); the glyph sits at the inline end                              | ✓    |      |
| Shift+F10 and ContextMenu on Windows                                                 | One menu, no browser menu                                                                                                  | ✓    |      |

### Non-functional requirements

- **Bundle:** the menu is one small private component; no new dependency. `@angular/cdk` stays
  out (Alternatives Considered).
- **Rendering cost:** the menu exists only while open, so a closed grid pays one glyph span and
  one hint per menu header, and one `computed` that is read only while open.
- **Public surface:** see § 12.
- **Accessibility:** WCAG 2.2 AA as the roadmap requires: 2.5.8 target size for the glyph,
  1.4.11 contrast for the glyph, 2.1.1 keyboard for every item, 4.1.2 name and role for menu and
  items, 1.4.10 reflow at 360 px and 200 % font.
