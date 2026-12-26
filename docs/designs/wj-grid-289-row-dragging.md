# wj-grid #289: rows the user moves

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two passes)
- **Date:** 2026-12-25
- **Issue:** [#289](https://github.com/wojciechjablonski96/rota/issues/289)
- **Builds on:** [#262 moving columns](./wj-grid-262-column-reorder.md), [#268 row heights](./wj-grid-268-row-height.md), [#275 selected rows](./wj-grid-275-row-selection.md), [#276 drags over cells](./wj-grid-276-cell-selection.md), [#278 cell menu](./wj-grid-278-context-menu.md), [#282 rows that change](./wj-grid-282-row-changes.md), [#285 groups](./wj-grid-285-row-grouping.md), [#286 trees](./wj-grid-286-tree-data.md), [#328 cards](./wj-grid-328-card-layout.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

The user puts rows in another order, in another group, under another parent or in another grid: by dragging a handle with the mouse, a pen or a finger, or with keys. The grid changes no row: it says what the user asked for, and the app writes it.

```html
<wj-grid [rows]="tasks()" [rowId]="idOf" [columns]="columns" moveRows (rowsMove)="onMove($event)" />
```

```ts
readonly columns: WjGridColumn<Task>[] = [
  { id: 'handle', header: 'Move', rowHandle: true },
  { id: 'title', header: 'Title', field: 'title' },
];

onMove(move: WjGridRowsMove<Task>): void {
  this.tasks.update((tasks) => wjGridMoveRows(tasks, move));
}
```

**Words.** A *place* is where moved rows would go. *Move mode* is moving with keys, or by two taps. The *held row* is the one whose handle started the move.

## Goals

- Reordering by mouse, pen, finger and keys, one row or the selected ones, with virtual rows and in cards.
- The same between groups, between the parents of a tree, and between two grids.
- Every drag has an alternative with keys, and one with single taps (WCAG 2.5.7).
- A grid without `moveRows` does no more work than today.

## Non-Goals

- Dragging a row from any of its cells: there a press marks cells (#276) or text, and a finger scrolls.
- Moving to another page, or rows of other pages: a move is about the rows of the page. An app that wants more shows the rows without pages.
- Scrolling the page around a grid with `growWithRows` during a drag: the drag reaches what is on screen, keys and two taps the rest.
- Moving pinned rows, and full-width rows (#288), which have no handle; rows move past the latter.
- Undo by the grid (#281 is about cells): the app has the order, and can offer it.
- Dragging files or other things of the app into the grid.

## Decisions

### Order (PR 1: keys; PR 2: pointer)

- **D1. `moveRows = input<boolean | ((row: T) => boolean)>(false)`** says which rows the user may move, and `rowsMove = output<WjGridRowsMove<T>>()` what they asked:

  ```ts
  interface WjGridRowsMove<T> {
    readonly rows: readonly T[];        // as displayed, top to bottom
    readonly anchor: T | null;          // the row they go next to; null for last
    readonly side: 'before' | 'after';
    readonly changes: readonly WjGridCellChange<T>[]; // another group (D9), else empty
    readonly parent?: T | null;         // in a tree (D10); null at the top
  }
  ```

  - `wjGridMoveRows(rows, move)` is a pure function that gives the new array: without the moved rows, then with them together at the anchor, or last without one. Rows are found by identity, so the app calls it before it writes `changes`. Moved rows that are not in the array are left out, and an anchor that is not there gives the same array back, so an answer of a server that came in between neither doubles nor loses a row.
  - Like `cellsChange`, the grid waits for `rows`: until the app writes, nothing has moved. A move is not told to the app when the moved rows are already together at that place on the page, whatever rows a filter hides between them.
- **D2. Off while a sort is in effect.** The handle is dimmed and `aria-disabled`; the menu item is disabled with the hint "Remove the sort to move rows", which Enter or a press on the handle announces. Rows of a server (`remote`) follow the same rule: without a sort the app tells the server and reloads. Without `rowId` moving is off, with a dev warning; so there is for `moveRows` with neither a handle (D4) nor `cellMenu`.
- **D3. What moves:** the held row; when it is selected, all the selected rows of the page that `moveRows` allows, those in closed groups too. They end up together, in displayed order. When no row of the page stays there is no place, and the move does not start.
- **D4. The handle is a column, `rowHandle: true`,** as the checkboxes are (`rowSelector`): 3 rem wide, 48 px, keeping only what makes sense for it, left out without `moveRows`. In cards it is at the end of the card, with the checkbox at the start: two targets a finger does not confuse. It is a `<button tabindex="-1">` named "Move" and the row's name; as the button of a tree it is no widget of its cell. A row that may not move has none.
  - One predicate, `isControlColumn` (`rowSelector` or `rowHandle`), takes the place of each test of `rowSelector` that means "has no data": the label column, the title and facts of a card, spans, runs, ranges, copy, paste, "changed" marks and "Group by". So a handle as the first column does not take the button of a tree or the label of a group.
- **D5. One ordered list of places.** A pure function in `core/logic/row-places.ts` gives every place of the page, top to bottom, as if the moved rows were not there, for flat rows, groups and trees, and `start`, the index of the held row's own place. Keys step through it and the pointer picks from it, so both reach the same ones.

  ```ts
  interface RowPlace {
    readonly kind: 'before' | 'after' | 'inside';
    readonly key: unknown;              // of the displayed row it is drawn at
    readonly anchorKey: unknown;        // null inside a parent without rows
    readonly side: 'before' | 'after';
    readonly level: number;             // where the line starts; 0 in flat rows
  }
  ```

  - `level` comes with trees (PR 4). Each displayed row has the index of the place on its upper side and on its lower one, so the pointer finds it without a search.
  - In flat rows: before each row that stays, and after the last. A full-width row (#288) is one of them.
  - The anchor of a place between two rows is the one the held row came from the direction of: going down the row above, going up the row below, so that with rows hidden by a filter in between, it lands next to the row it was seen to reach. At the held row's own place, where several rows come together, it is the row above, else the one below.
  - The list is built when a move starts and when the rows of the page change, not for each frame. The place is kept by `kind`, `key` and `level`; when it is gone, the place is `start` again. When a moved row is gone, or a sort comes, the move ends as cancelled.
  - `before` and `after` are drawn as a line, `inside`, which a closed group is too, as an outline on their row; `Highlight` in forced colours. The moved rows are dimmed.
- **D6. Move mode.** Enter on the handle's cell, a click or tap on the handle, or "Move row" in the menu starts it, always. The key handler of the rows comes before that of trees and details; repeats of a held Enter do nothing.

  | Key | Move mode |
  | :--- | :--- |
  | Up, Down | the place before or after |
  | Page Up, Page Down | a page of places |
  | Home, End | the first or the last place |
  | Enter | moves the rows there |
  | Escape | gives up |
  | Tab, or focus that leaves the grid | gives up |
  | others | nothing |

  - A moved row under a click or the pointer gives the place of the gap it is in. A click on a widget of a row gives up the move, and the widget does what it does.
  - Nothing moves until it ends. Showing rows in their new place, as columns do, would mean another order in `RowModel`, measures and focus for each key.
  - A click on a row takes the place before or after it, by the half clicked, and moves the rows: with a finger, two taps. A click elsewhere gives up, but not the one that chose the menu item; so does a press that starts another gesture, such as a resize. Columns confirm when focus leaves, as they are shown moved; here nothing is.
  - When a move starts, by key, tap, menu or drag, the handle's cell of the held row (the card, in cards; the cell of the menu, without a handle) takes the focus of the page without scrolling; it is drawn, as it was just pressed. A mouse down on the handle is prevented, as on the button of a tree. After a click that placed, that cell is made active by key, and the next render focuses it. It stays drawn, and focus follows it by key when `rows` change. The view scrolls to the line at each key, and stays where the user scrolled it when rows change or are measured. The row is revealed at the first `rows` in which it has moved, unless the user moved the focus before.
  - Said: "Moving {row}, position 3 of 40. Arrows to move, Enter to confirm, Escape to cancel", then each position, then "cancelled", or "moved" once `rows` show it: the held row is next to the anchor, on its side. The wait for that ends with the next key, press or move, so an app that refuses or answers late moves neither the view nor the words later. With several rows, their number for the name. The total is the rows that stay and one, counted on all pages; it is left out when a server does not tell it.
- **D7. The menu of the row.** "Move row" is an item of the cell menu (#278). Without `cellMenu` the menu opens all the same on the handle's cell, with the items of the row only, not those of cells. In cards, which have no cell menu, Shift+F10 and ContextMenu on the card open it, with those items too: `CellMenuState` learns to open on a card, by key, right click or long press anywhere but on its widgets; there it has the items of the row only, never those of the app, and looks at no column. The commands of the row are a contributor of their own, and one left out gives an empty list, so the places of the others hold. `MenuPress` lets a long press and a right click on the handle through, as on the checkbox.
- **D8. Dragging.** What `CellDrag` does with a press (listeners on the document, threshold, capture, frames) moves to a base, `PointerDrag<Target>`, (`core/services/pointer-drag.ts`), with the hooks `isMainPress(event)`, `targetAt(x, y)` and `scrollAt(x, y, elapsed)`. `CellDrag` keeps cells and the mouse; `RowDrag` has places and every pointer, and scrolls up and down only.
  - The handle has `touch-action: none`: a finger on it drags, one beside it scrolls. A finger's press is captured by the handle itself, so the loss of that capture, whose target is not the host, is ignored: the host takes it when the drag starts. A held finger that does not move opens the menu.
  - Each frame finds the row under the pointer with `RowLayout.indexAt`. The half is that of the row without its open detail (`heightOf`); the detail counts as after. Escape, or a pointer that is lost, cancels.
  - A finger or a pen drags after 10 px, as far as a held one may move for the menu, so a tap that wobbles stays a tap. A drag of the handle takes the place of a running move mode. What takes over a drag ends it without moving rows, and without a word.
  - A drag says nothing when it starts: the words of the mode are about keys. At the end it says "moved" or "not moved", as the mode does. A grid that grows with its rows does not scroll the page: keys and two taps reach what is out of view.
  - `RowMoving` (`features/row-moving/`) holds what moves, the list and the place; move mode and the drag set the place, and it alone emits. It is a running gesture in move mode; in a drag `RowDrag` is. A new gesture is told to each part of `wj-grid.ts` that keeps a list of them: the gestures, the presses that an open menu ends, the drags during which rows are not anchored (#282), the end of the grid, and the branches of press, mouse down and click.

### Groups (PR 3)

- **D9.** Within its group a row moves as above. A place in another group asks for that group's values too: `changes` holds, for each row and each column of `groupBy` whose key differs, the anchor's value.
  - Another group has places only when every moved row may take each value: `editable`, `mayWrite` and `validate` allow it, as for a fill. A column whose key says less than its value, is a date with a time, or has a `valueKey` over a plain value: a group in which that key differs has no places, as the row would get a day or an hour nobody chose. An app that groups by month can get its own rule later.
  - A group with no other row than those that move keeps one place, where the held row is, and going there moves nothing: there is no anchor to name. Selected rows cannot gather in such a group: hold one of a group where another row stays. A group open with none of its rows on the page has none.
  - A group takes the rows only when the value of each row that stays in it is whole (not a date with an hour, say), so every place in it can be used.
  - Under a pointer or a click, a group the rows may not go to gives back where the held row is, so letting go there moves nothing.
  - The anchor is always a row of the same group. A closed group is one place, `inside`, whose anchor is its last row that stays. A group row, or a footer, under the pointer gives the nearest place of its group. Groups themselves do not move: their order is that of their values (#285). Said: "Position 2 of 5 in {group}".

### Trees (PR 4)

- **D10.** Rows move with all that is under them; a selected row under another selected one goes along with it. `parent` is the row they go under. Places, as if the moved rows were not there: before each row; inside each row that shows none under it; after the last row at each level that ends there, from the innermost to the top.
  - With the pointer, the middle half of a row that shows none under it is "inside", and the quarters are before and after. Where several places share a line, how far to the side the pointer went from the press picks the level: each 1.5 rem towards the end of the line is one more than that of the held row. The distance from the start edge would not do: the handle is there, so a drag straight down would always go to the top. This holds on both sides of the line. From its own place a row also goes under the one above, one level in. A click takes the side it is on, and under a row the innermost level. The lower half of an open parent is the place before its first row.
  - A page that cuts the rows of a parent ends with the places after its last shown row, at its level and at each level that ends there, and with that beside the row after the page. When its last shown row is an open parent whose rows are on the next page, the place under it is before the first of those. When no place of the page is where the held row is, as its parent is on the page before, that is a place too, and going there moves nothing.
  - Inside a closed row with others, or one that loads them (#286), the rows go last: the anchor is the last one known, or `null`. Said: "Position 2 of 5 in {parent}", without the total under a row that has more to load.

### Two grids (PR 5)

- **D11. `rowExchange = input<WjGridRowExchange>()`** with `{ group: string; id: string; label: string }`. Every grid of a `group` gives and gets rows, which must have the same type; two with the same `id` give a dev warning. The grid that gets them emits `rowsReceive`, a `WjGridRowsReceive<T>`: a `WjGridRowsMove<T>` with `from`, the `id` of the other. One event, on one side, so the app writes both lists at once. `wjGridMoveRows` knows it by `from`: it puts in the rows that are not there, last when the anchor is gone, so none is lost.
  - `RowExchanges`, a root service, holds the grids of each group, and the drag as one signal: source, target and rows. The place is the target's own, found from it, and each grid draws its own line, so a grid that goes away clears both. The target is the grid of the topmost element under the pointer, looked up at each frame and at the release; it finds the place in its own list, and only it scrolls. The source keeps the capture, the keys and the end.
  - A grid that is empty, sorted, or in a tree has one place, with `anchor: null` and an outline on the whole grid. In a grid with groups the rows go to a group as in D9.
  - A sort stops moving within a grid, not giving: with another grid in the group the handle is not dimmed. `moveRows` is about the order: a grid with `rowExchange` only has handles too, and its own rows have no places in it.
  - A grid that is given rows it cannot place (no group of it takes them) shows nothing, and a drop there moves none.
  - With another grid in the group, a release outside both moves nothing: the edge of a grid is no longer the nearest row.
  - From a tree go all the rows under the moved ones, also those a filter hides or another page has. They are in `rows`, and `parent` is for those whose own parent is not.
- **D12. With keys and taps:** a handle whose rows have no place here (no `moveRows`, a sort, or no other row) opens this menu. "Move to {label}" in the menu of the row (D7), one item for each other grid of the group. The rows go last, `anchor: null`, with no `changes`; so a grid with groups shows them in their own. Focus stays in the source, on the first row that stays after the held one, else before it; "moved to {label}" is said there.

## Alternatives

- **HTML drag and drop.** Not with a finger in most browsers, no keys, and no say over the scroll.
- **`@angular/cdk/drag-drop`.** The grid has no such dependency (roadmap), and it wants every item in the DOM.
- **An event with two indexes,** as many grids have. They are of the displayed rows, which are not those of the app with a filter, a page or a group.
- **Showing the new order while moving.** See D6.
- **The grid writes `rows`.** It never changes the app's rows (#276); a server may refuse.
- **`changes` left to the app** (it could read the anchor). Each app would write the same loop over `groupBy`, and forget `editable`.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| A finger drag fights scrolling | only on the handle, with `touch-action: none`; a spec sends the lost capture of the handle (D8); specs cannot show the rest, so a person tries it on a real phone before release |
| The rows change under a drag | the place is held by key (D5), and the rows are not anchored during a drag; a spec for each: anchor gone, moved row gone, sort, filter |
| Two drags on one cell: marking and moving | the handle starts no range; the gesture list allows one at a time |
| A long list is slow to drag over | a frame costs one search in the offsets, and the list is built once; bench with 50 000 rows |

## Implementation Plan

1. **PR 1:** D1 to D7, for rows without groups or parents: the handle, the list of places, move mode, the menu, cards; demo of tasks in an order. The roadmap says that a handle is the one place where a finger drags.
2. **PR 2:** D8: the drag.
3. **PR 3:** D9; until it, moving is off while the rows are in groups.
4. **PR 4:** D10.
5. **PR 5:** D11 and D12; demo of two lists. Closes the issue.

Each with README, TSDoc and API report. Specs, test first, with real keys and pointers: every key of the table at both ends; one row, and several on both sides of the place; hidden rows between; the last row of a page; all rows selected; a held Enter; a sort that comes during the mode; a place and a moved row that go; rows of different heights, and one with an open detail; the handle as first column in a tree, in groups and with details; the menu on a handle without `cellMenu`, and on a card; focus after a click that placed, after the app writes at once, late and never; the lost capture of a finger; `wjGridMoveRows` alone. Later: a group whose column is not editable, not valid, or coarser than its value; every place of a tree with three levels, by keys and by pointer; an empty and a sorted grid that get rows; a grid that goes away during a drag, on either side. By hand: 360, 840 and 1280 px, dark, forced colours, 200 % font size.
