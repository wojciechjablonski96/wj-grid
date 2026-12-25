# wj-grid #278: context menu

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-24
- **Issue:** [#278](https://github.com/wojciechjablonski96/rota/issues/278)
- **Builds on:** [#265 header menu](./wj-grid-265-header-menu.md) (the popover, its keys, the contributors),
  [#276 cell selection](./wj-grid-276-cell-selection.md), [#277 clipboard](./wj-grid-277-clipboard.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

A right click, a long press or Shift+F10 on a data cell opens a menu with what the app offers for that row and
with the grid's own commands on the marked cells. The app can add items to the header menu too, which now also
opens with a right click and a long press.

```ts
protected readonly cellMenu = ({ row }: WjGridCellMenuContext<Shift>): readonly WjGridMenuItem[] => [
  { label: 'Open', run: () => this.open(row) },
  { label: 'Delete', startsGroup: true, disabled: row.locked, run: () => this.remove(row) },
];
```

```html
<wj-grid [cellMenu]="cellMenu" [headerMenu]="headerMenu" cellSelection ... />
```

## Goals

- One menu component, with the look and the keys of the header menu.
- With `cellSelection` and `cellMenu`, on a secure page, marking, copying, pasting and filling down can be done with a finger, and with a mouse without dragging (WCAG 2.5.7).
- Nothing changes in a grid that sets neither input, but for the ways to open the header menu.

## Non-Goals

- Cards: their template has the app's own buttons. Pinned rows, filter cells and the space below the rows.
- App items in the menu of a column group; submenus, icons and shown key names.
- Cut, and undo: phase 6.

## Decisions

- **D1. `cellMenu`,** an input: `true` for the grid's own items (D6), or a function that gets the context and returns the
  app's items, which come before them. `false`, the default: the browser's menu, as today.

  ```ts
  interface WjGridCellMenuContext<T> {
    readonly row: T;
    readonly columnId: string;
    /** The marked cells, when the menu was opened on one of them. */
    readonly range: WjGridCellRange<T> | null;
  }
  interface WjGridMenuItem {
    /** Unique among the items returned. */
    readonly label: string;
    run(): void;
    readonly disabled?: boolean;
    /** A line under the label, such as why it is disabled. */
    readonly hint?: string;
    /** A line before the item. */
    readonly startsGroup?: boolean;
  }
  ```

  - `row` and `columnId` are those of the cell the event is on, also in a range.
  - The function is called once, when the menu opens. A menu without items does not open, and the browser's does.
  - A line separates the app's items from the grid's.
- **D2. `headerMenu`,** an input: `(columnId: string) => readonly WjGridMenuItem[]`, for the end of the header menu. A
  column gets a menu, with its glyph (but on a selector column, #275), when the function returns items for it. It is a contributor like the others.
- **D3. How it opens,** on a data cell of a table, and on a header or group cell with a menu:

  | Way | Where the menu is |
  | :--- | :--- |
  | `contextmenu` after a press: right click, Ctrl+click on macOS, a held pen | at the pointer |
  | Shift+F10 or the ContextMenu key, in navigation mode; a `contextmenu` without a press | under the cell, as the header menu |
  | a finger held for 500 ms (D4) | at the finger |

  - A cell out of view has its menu at the nearest edge of the scrolling part: nothing scrolls, as that would close the menu.
  - Alt+ArrowDown stays the header's: on a cell it is kept for editors.
  - On a widget of the cell, a link above all, every way is the browser's; the checkbox of a selector column is no
    widget. So is a right click on text of the cell that was marked before the press. When the grid's menu opens, marked text is
    dropped: on macOS the right click itself marks a word.
  - A press elsewhere closes the menu and then acts as a first one. The `contextmenu` that belongs to the press or the key that opened
    the menu is cancelled.
  - None opens while a gesture runs or a dialog of the grid is open. Opening one gives up a press that is not yet a drag.
- **D4. The long press** ends when the finger moves more than 10 px, is lifted or lost, when a second one comes, or when something scrolls.
  Android sends `contextmenu` by itself, iOS does not, so the grid counts the time and takes whichever comes
  first. When the menu opens, the `touchmove`s and the `touchend` of that finger are cancelled, or it would scroll the menu away or
  its `mousedown` take the focus. Text of a cell with `cellMenu`, and of a header with a menu, cannot be marked by finger, as iOS would
  do it at the same moment.
- **D5. Active cell and focus.** The cell the menu opens on becomes the active cell; in a range (#276, D4) range
  and active cell stay. The first enabled item gets the focus, else the first item. When the menu closes the focus goes back to the
  active cell, before the item runs: a dialog the app opens gives it back there. On a press
  outside it goes back at `pointerdown`, before the start of D6 is noted; the press then moves it as usual.
  - The menu closes when the key of its row or its column is gone, when the range it was opened on ends, when the grid
    turns to cards, on a scroll and when the width of the window changes. A change of height only, as from the on-screen keyboard,
    places it again. New row objects with the same key leave it as it is.
- **D6. The grid's own items,** only with `cellSelection`, on a data cell of a data column:

  | Item | In the menu when, else left out | What it does |
  | :--- | :--- | :--- |
  | Copy | the browser has `ClipboardItem` | as Ctrl+C, both formats |
  | Paste | a data column from the first marked one on is `editable`, and the browser can read the clipboard | as Ctrl+V |
  | Fill down | a range of more than one row with an `editable` column | as Ctrl+D |
  | Select up to here | opened by a press, and the start is another cell | marks from the start to this cell |

  - Copy and Paste use `navigator.clipboard`, which needs a secure page, and may ask for permission. When a copy fails the grid
    announces "Could not copy"; a paste that is refused, "Nothing pasted".
  - A paste waits for the browser. If the marked cells, the row keys or the column ids changed meanwhile, or there is no
    text, it announces "Nothing pasted" and does nothing.
  - The start of Select up to here is the one Shift+press would use (#276, D4), noted at `pointerdown` by row key and column id.
    With a finger: tap the first cell, hold the last one, choose it; then hold any marked cell to copy or fill.
- **D7. Shown and said.** `role="menu"`, named "Cell menu"; items as in the header menu, 48 px tall after a touch. Cells get no
  `aria-haspopup`, which a screen reader would say on each of them: the README asks the app to mention the menu.
- **D8. Owners.** `features/header-menu/` becomes `features/menu/`:
  - `WjGridMenu`, the header menu's component, gets the box to be placed at and the element whose presses it leaves alone (the glyph).
    `isInsideMenu` of `move-mode.ts` follows its selector. `MenuItem` gets `startsGroup`; the items of the app become `MenuItem`s,
    with the label as `id`, as the header menu makes its items anew while open.
  - `CellMenuState`, a `KeyHandler`: which cell has the menu open, its items, how it closes. `HeaderMenuState` keeps the header's. One
    `MenuStatus` covers both, so a dialog, a tooltip or the switch to cards treats them alike, and opening one closes the other.
  - `MenuPress`: `contextmenu` and the timer of D4; it tells the grid the element and the point.
  - `CellSelection`, `CellFill` and `CellClipboard` offer the commands of D6 through ports: `extendFromPress(cell)`, `fillDown()`,
    `copy()` and `paste()`. The events of #277 and these two share all but how the text travels.

## Alternatives

- **An event with the chosen item's id,** as the header menu does inside. The app would match ids in a second place; a function in the item is shorter.
- **One input for cells and headers.** Its context would be a union, and the grid must ask for each header, not only on opening, to
  draw the glyph.
- **The menu on by default with `cellSelection`.** It would take the browser's menu away from apps that did not ask.
- **`execCommand('copy')`,** which would reuse the events of #277. It is deprecated, and Safari wants marked text.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| The browser's menu is lost on cells | off by default; it stays on links, widgets and marked text |
| Long presses differ between Android and iOS | the first of two signals counts; a person checks on a real phone |
| A browser may clean the HTML of a menu copy, so "007" may reach a spreadsheet as 7 | the README names Ctrl+C as the exact way |
| `headerMenu` runs for every column when drawing | the TSDoc says to keep it cheap |

## Implementation Plan

**PR 1, the menu:** D1 to D5, D7, D8 without the commands: first the move to `features/menu/`, then `CellMenuState`, `MenuPress`, both inputs,
`core/model/wj-grid-menu.ts`, template, styles, texts, demo on `/dev/patterns`, READMEs, analysis, API report.

**PR 2, the grid's items:** D6 and its texts, demo, READMEs.

Specs, test first: items built and run, groups, disabled, none; each row of D3 with its exceptions; every end of a long press, the
two signals in either order; focus after each way to close, before `run`; a range kept or ended; a row that goes, new
row objects, cards; the header's items and glyph; right click on a header with and without a menu; each row of D6 with its condition;
clipboard refused, absent, late; RTL, near the edges of the window. By hand: 360, 840 and 1280 px, 200 % text, forced colours, dark;
a phone with Android and one with iOS, also right after typing in a filter; "007" copied from the menu into Excel, from Chrome and Safari.
