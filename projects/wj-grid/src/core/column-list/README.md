# column-list

## Overview

`WjGridColumnList`: every declared column of a grid, with a checkbox to show or hide it, under a row
for each run of a column group (#450). The column chooser and the side panel draw it (#292). With
`moves` each row has Move up and Move down, and with `drag` too a handle that drags it (#858).
Nothing here is exported from `../../public-api.ts`.

## Interface

- `WjGridColumnList` (`wj-grid-column-list.ts`): selector `wj-grid-column-list`.
  - Inputs: `items` and `texts` (required), `idPrefix` (required, unique per list), `moves`, `drag`.
  - Outputs: `toggleColumn`, `toggleGroup`, `moveColumn`, `moveGroup`, and `dragging`, true as a
    drag starts, before the list changes its height, and false once it is over.
- `ChooserItem` and its parts (`chooser-item.ts`): what the list shows.
- `ColumnListDrag` (`column-list-drag.ts`): what a drag asks of its owner. `placesOf(unit)` gives
  each place the unit can go with the list as it would be there (`ListPlace`); `drop(unit, target)`
  moves it, or with `null` only says where it is.

The drag has these parts:

- `ListDrag` (`list-drag.ts`): the gesture, a `PointerDrag`: the place under the pointer, the scroll,
  how it ends;
- `list-places.ts`: pure functions, how tall the list is in each place, where the unit is in it, and
  which place is the nearest;
- `previewItems` (`preview-items.ts`): the items in the order of a place;
- `ListRows` (`list-rows.ts`): the rows, their heights and what scrolls them, read from the page;
- `ListGlide` (`list-glide.ts`): the other rows glide to their new place;
- `ListDragKeys` (`list-drag-keys.ts`): the keys while a drag runs.

## Invariants

- The list writes nothing: it reports, and its owner acts. During a drag the owner hears nothing
  until the release, then one `drop`.
- The place is worked out from the heights of the rows in every place, never from where the rows are
  now, so the rows that make room do not change it back.
- The list has the height of its tallest place all along, so what is around it stays still.
- The copy is moved on its element. A frame that stays in one place checks no row.
- A unit that the app removes ends the drag without a word and without a `drop`.
- Every key is kept from the page during a drag. An Escape that ended it is kept until it is let go,
  or its repeats would close the dialog around the list.
- What a drag changed on the scroller, which may be the app's, is given back at every end.
- Handles are hidden from assistive technology: the buttons do the same from the keyboard.
- A control that cannot act has `aria-disabled` and stays focusable; a handle is dimmed when neither
  button of its row can move it.

## Side Effects

- From a press on a handle, listeners on the document, and pointer capture on the list once the drag
  starts. `requestAnimationFrame`, `element.animate`, and the `scrollTop` and `overflow-anchor` of
  what scrolls the list, during a drag.
- After a move the focus goes to the button pressed, or to the checkbox of the row dragged.

## Verification

- `list-places.spec.ts`, `preview-items.spec.ts`, `wj-grid-column-list.spec.ts`
- `../../grid/drag-in-column-list.spec.ts`, in the chooser and the panel of a grid
- Run: `ng test wj-grid --include='**/core/column-list/**/*.spec.ts'`
