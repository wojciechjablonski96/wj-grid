# wj-grid #786: a cell editor with a searchable list of options

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-29
- **Issue:** [#786](https://github.com/wojciechjablonski96/wj-grid/issues/786)
- **Builds on:** [#279 cell editing](./wj-grid-279-cell-editing.md) (editors, how an editing starts and ends),
  [#280 validation](./wj-grid-280-cell-validation.md) (`validate`), [#277 clipboard](./wj-grid-277-clipboard.md) (`parse`),
  [#283 rows of a server](./wj-grid-283-remote-rows.md) (what a load function gives back)

Code paths are relative to `projects/wj-grid/src`.

## Overview

`editor: { options }` edits a cell with the browser's `select`, which is slow to use with hundreds of options and needs all of them in memory. This design adds a second control for the same editor: a text field with a list under it. Typing narrows the list, and the value kept is always that of an option.

```ts
// All the options are here: the grid searches them.
{ id: 'city', header: 'City', field: 'city', editable: true, editor: { options: CITIES, searchable: true } }

// The app finds them, usually on its server.
{
  id: 'customer', header: 'Customer', field: 'customerId', editable: true,
  editor: { options: ({ search }, abortSignal) => customers.find(search, abortSignal) },
  format: (id) => customers.nameOf(id),
}
```

## Goals

- Finding one option among thousands with the keyboard alone, starting by typing on the cell.
- Options that the app loads while the user types, with what the user sees while they load, when there are none and when they fail.
- Enter, Tab, Escape, `validate`, `rowEditEnd`, undo and drafts work as with every other editor.

## Non-Goals

- Several values in one cell; adding an option while editing; free text (the issue).
- Editing in cards. Cards have no editors (#279): their template has the app's own form. In a card the cell shows its text, as always (D3).
- Options that depend on the row, such as the cities of its country. The row could join `search` in the request later, without a break.
- The filter of a column: its list of values has its own search (#272).

## Decisions

### The column

- **D1. An option of `{ options }`, not a new kind of editor.** The value, the labels and what a paste takes are those of a list; only the control differs.

  ```ts
  interface WjGridOptionsRequest {
    /** What the user typed, without the spaces around it; `''` when nothing is typed. */
    readonly search: string;
  }

  type WjGridEditorOptionsLoad = (
    request: WjGridOptionsRequest,
    abortSignal: AbortSignal,
  ) => PromiseLike<readonly WjGridEditorOption[]> | WjGridSubscribable<readonly WjGridEditorOption[]>;

  type WjGridEditorBase<Template> =
    | 'largeText'
    | { readonly options: readonly WjGridEditorOption[]; readonly searchable?: boolean }
    | { readonly options: WjGridEditorOptionsLoad; readonly searchable?: never }
    | Template;
  ```

  - `searchable` is `false` by default, so the native `select` stays for every column there is. The grid does not choose by the number of options: a list that grows by one would change the control under the user.
  - Loaded options are always searchable.
  - The function has the form of `load` in `wjGridRemoteRows`: a request, then the signal.
  - `hasOptions` (`core/logic/has-options.ts`) also says yes to a function in `options`. Without that such an editor would be taken for a control of the app.
  - The value of an option is a text, a number, a boolean, a date or `null`, such as an id. Two objects are never the same value (`isSameValue`), so an answer with new objects would not be recognised. The TSDoc and the guide say so.

- **D2. When the function is asked.** The answer to `''` is what the user sees on opening, such as the most used options. An answer is shown as it is, in its order; the grid does not search it again, because a server may match a code or an old name that is not in the label.
  - The first question is asked at once: on opening, for `''`; when typing opened the cell, at the first `input`, since the browser writes the character after the key press. The next ones are asked 300 ms after the last key, as in the search of the grid.
  - The options are on their way from the key on, not from the question on: the old ones leave the list at once, so none can be kept for a text it does not answer.
  - The last answer is kept with its text. When the text is that one again, it is shown again without a question.
  - While an input method composes, the text is searched and asked for like any other, because the keyboards of phones compose every word: a list would stay whole, and a question unasked, until the word ends. But a composed text always waits the 300 ms, also for the first question, so a letter that is half written is not asked for. A composition that is cancelled leaves an empty field, which asks for `''`. Until the first question the list shows the line of loading.
  - A new question, and the end of the editing, abort the one before (`loadOnce`, `core/remote/load-once.ts`), and its answer is dropped.
  - A failure goes to the `ErrorHandler` of the app, as that of the rows of a tree. An answer that is not a list is a failure too.
  - The grid keeps no answer after the editing ends. A cache, and how many options an answer has, are the app's.

- **D3. A cell shows the text of its column, never a label the grid remembers.** The text is that of `format`, else of the value, as for a list today. Sorting, filters, the search, copy, export and cards all read that text, so a label known only to the editor would make them disagree with the cell.
  - With loaded options, the app knows the label in one of three ways, all in the guide: the value is itself readable; the row has the name beside the id (`format: (_, row) => row.customerName`), and the app writes both on `cellsChange`; or the app notes the labels in its function, which sees every option before the user can choose it.
  - The field opens with the label of the option that has the value, when the list is here; else with the text of the cell.

### Searching and choosing

- **D4. How a list is searched.** An option is found when its label contains the text, whatever the case and the accents (`textFold`), and without the spaces around the text. The found ones are ordered: a label equal to the text, then those that start with it, then the others, each in the order of the app.

- **D5. One option is active, and it is what Enter keeps.** The text counts as *not searched* when it is empty or as the cell opened, also when the user has typed it back.

  | The text | The list | The active option |
  | :--- | :--- | :--- |
  | not searched | all the options; loaded: the answer to `''` | the one with the value of the cell; none if it is not there |
  | searched, list here | the found ones | the first |
  | searched, loaded | the answer | the one whose label equals the text (as in D4), else the first |
  | nothing found, on its way or failed | none | none |

  - Of several options whose label equals the text, the one with the value of the cell is active.
  - "The value of the cell" is always the one it has now, also when it changed after the cell opened; when its row is gone, the last one it had.
  - The arrows move the active option; from none, Down goes to the first and Up to the last. The text in the field stays what was typed: only the list shows the active option. Typing forgets the move.
  - The option with the value of the cell has a check mark, active or not.

- **D6. What the field gives at the end.** The first row that fits counts:

  | The field | Enter, Tab, a click on an option | Focus that leaves |
  | :--- | :--- | :--- |
  | not searched, and the user moved to no option | nothing is sent, also while the options load; after a failed load Enter asks again | nothing is sent |
  | options on their way | "The options are loading" | the same |
  | the load failed | Enter asks again; Tab: "The options did not load" | "The options did not load" |
  | no option found | "Choose one of the options" | the same |
  | the active option has the value of the cell | nothing is sent | the same |
  | the user moved to the active option, or its label equals the text | it is checked by `validate` and sent | the same |
  | another active option: only the first of those found | it is checked by `validate` and sent | "Choose one of the options" |

  - A text in quotes is a refusal, like "Not a number": Enter and Tab announce it and leave the field open; when focus leaves, the value stays and the grid announces "Not changed" with the reason.
  - The last row is the one place where the two columns differ. Enter and Tab are pressed with the list in view. A click elsewhere is not: whoever typed "an" to look around must not find the first label with "an" in the cell.
  - Enter is not remembered until the answer comes: it would write a value that nobody has seen. After "The options are loading" the question is asked at once, without waiting out the 300 ms, and an answer that comes within the same key press is shown, not kept.
  - After a failed load Enter asks again even when nothing is searched: the button "Try again" is for the pointer only, and the keyboard needs the same. Escape and Tab still leave.
  - Emptying the field does not empty the cell. An app that allows no value gives an option for it, as with the `select`: `{ value: null, label: 'None' }`.

- **D7. Keys and pointer.** The field listens before the grid and calls `preventDefault()` on what it uses, which keeps those keys from `CellEditing`.

  | Key | What it does |
  | :--- | :--- |
  | a character on the cell | opens the field with that character: `takesTyping` says yes to this editor |
  | Down, Up | the next or previous option, without going round |
  | Page Down, Page Up | as many options as the list shows |
  | Home, End, Left, Right | the caret in the text, as the browser does |
  | Enter, Tab, Shift+Tab | D6. A held Enter does nothing, also after a failed load |
  | Escape | gives up the editing at the first press (#279, D5): the list has no life of its own |

  - A click or a tap on an option keeps it. `mousedown` is prevented on the whole popover, so focus stays in the field; the list still scrolls.
  - A press in the popover is not one on the cell under it, although the popover is inside the cell. Its box has `tabindex="-1"`, which `GridFocus` marks as a widget, so `isInWidget` keeps it from the selection of rows and cells, the drag of a range and the menu.
  - A double click on an option keeps it with its first click; the second falls on the cell that was under the list and does there what a single press does, but opens no cell. `CellEditing` leaves out that one `dblclick`, as `RowMoving` does after a move (`endsWithDoubleClick`).
  - Keys of an input method that composes belong to it.

### The list

- **D8. Drawn in the top layer.** A `popover="manual"` beside the field, as the large text (#279, D7), so neither the edge of the grid nor a box of the app cuts it. It opens with the field and closes with it.
  - It is under the cell when it fits there, else on the side with more room, shortened to that room (`placeMenu`). The side is chosen for the tallest the list can be: 18 rem, or less when all the options are here and need less, with two lines for the reason of a refusal. It is chosen on opening and when the cell or the page moves, never while typing, so the list does not jump. Above the cell its lower edge stays still.
  - The room is that of `visualViewport`, so the keyboard of a phone does not cover the list. `placeMenu` starts from 0,0: the cell is measured from the corner of the visual viewport, and that corner is added to the answer. `whenPageMoves` also hears `resize` and `scroll` of `visualViewport`, and no longer the scroll of the popover itself.
  - When the cell is scrolled out of the grid, the list stays at the nearest edge of the grid (`boxInside`), as the menu of a cell. A render that moves the row closes a popover: it is shown again, with its scroll put back.
  - It is as wide as the cell or as the longest label, whichever is wider, and never wider than the window.
  - A refusal of `validate`, "Choose one of the options" and a `cellError` there from the start are the first line of this popover, not the line under the cell (`WjGridCellMessage`), which would lie under the list. Typing, and moving to another option, take the line away.
  - While options load, when there are none and when the load failed, a line says so in place of the options. For loading and failure this line is already the reason, so `CellEditing` announces it and shows no second one. After a failure the line has the button "Try again", for the pointer. While loading, the popover keeps the height it had.

- **D9. Only the options in view are drawn.** `visibleRange` (`core/logic/visible-range.ts`) gives the window. The active option is drawn on its own when it is outside the window, because the field points at it.
  - An arrow scrolls the active option into view. So does every new text and every new answer; with no active option the list goes to the top.
  - Every option has the same height, or the window could not be computed. No label may be cut without need, at 360 px and 200 % font size too. So the five labels with most characters are drawn once, unseen: first for the width of the list, then, at that width, for the height of every option, up to three lines. They are those of all the options or of the answer, not of the found ones, and are measured again only for new options or a new size of the window.
  - A label that needs more than three lines ends with an ellipsis. When it is that of the active option, its whole text is under the list, in five lines that scroll.
  - A list of 10,000 options opens, and answers a key, in under 50 ms on the bench machine.

- **D10. Roles.** The combobox pattern of ARIA with a list and focus in the field.
  - The field: `role="combobox"`, `aria-autocomplete="list"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, and the name, `aria-invalid` and `aria-describedby` of every field. It is described by the first line and by the one in place of the options.
  - The list: `role="listbox"` with the name of the field; each option `role="option"`, `aria-selected` on the active one, `aria-checked` on the one with the value of the cell, `aria-setsize` and `aria-posinset`, since not all are drawn.
  - The lines and the button are beside the listbox, not in it. With no option to show there is no listbox and no `aria-controls`, and `aria-expanded` is `false`.
  - The announcer says how many options were found once typing rests, "No options", the failure, and "The options are loading" when an answer takes more than 500 ms, as for the rows of a group. On opening it says no number, unless "The options are loading" was said: who heard it must hear the end of it. That text is not said a second time to who just heard it from Enter or Tab. A number that still waits when the editing ends is not said.

### The rest of the grid

- **D11. Paste, fill and Delete.**

  | | A list, searchable or not | Loaded options |
  | :--- | :--- | :--- |
  | paste of cells copied in the same column | the exact values, checked by `validate` | the same |
  | paste of text, with `parse` | what `parse` gives | the same |
  | paste of text, without `parse` | only the value of an option (#779) | not taken, unless the cell already shows it (#277, D4): counted with the cells that could not be pasted |
  | fill, Ctrl+D | copies the values | the same |
  | Delete | leaves the column out without `parse` | the same |

  A paste does not ask the function: it would be a question for each cell, and the answer would come after the paste and its one step of undo are done. Taking any text instead would write values that no option has, so without `parse` the reader refuses.

- **D12. Owners.** `CellEditing` stays the only one that decides how an editing ends and what is sent. It also owns the open list, so the component only draws.
  - `core/logic/option-search.ts`: the folded labels, the search and its order (D4), the active option (D5), the longest labels (D9). No Angular, for #796.
  - `core/logic/cell-editor.ts`: `CellEditor` gets a third form, `SearchEditor { kind: 'search', options }`, with the list or the function. It has no `start` and no `read`, because what it gives is an option and not a text.
  - `features/editing/option-list.ts`: `OptionList`, the state of one open list: the text, the options, the answer awaited, the active option, and what is announced about them. `CellEditing.start` makes it for the kind `search`, with a function that gives the value the cell has now; `close` ends it, and so does `destroy` when the grid goes: that aborts the question and stops its timers. A text of the list that still waits in the announcer then gives `''`; it is not cancelled there, because "changed" may be what waits.

    ```ts
    /** What the list gives at the end; `undefined` when there is nothing to send. */
    type OptionChoice = { readonly value: unknown } | { readonly missing: 'none' | 'loading' | 'failed' };

    choice(end: 'chosen' | 'left'): OptionChoice | undefined;
    ```

  - `features/editing/option-loads.ts`: `OptionLoads`, the questions to the function (D2): the text awaited, the last answer, the wait for typing to rest, and what is slow. `OptionList` makes it when the options are a function. `hurry()` of the list asks at once, `askAgain()` after a failure.
  - `features/editing/wj-grid-option-search.ts`: the component that draws the field and the list, beside `WjGridCellEditor`. Its inputs are `list` (the `OptionList`), `label`, `error`, `errorId` and `rtl`. It tells the list what is typed and where the arrows go. It takes Enter for itself only when the load failed, and tells the list to ask again; every other Enter goes on to `CellEditing`. It has two outputs: `typed`, also for a move to another option, which calls `onInput()`; and `chosen`, for a click, which calls the new `onChosen()`, an `endWith('keep')`.
  - `features/editing/cell-places.ts`: `CellPlaces`, where the cells that can be edited are by now, taken out of `CellEditing`, which was too long for one more job.
  - In `CellEditing`: `hasUnsent` and `outcome` read `choice()` for the kind `search`, `'left'` from `leave` and `'chosen'` from the rest, also from `leave` once a value was sent, or an app that moves the focus in `cellsChange` would hear "Not changed"; a value of `undefined` is allowed, as for `options`; `focusField` also knows the new field; after the refusal "loading" it lets the list ask at once.
  - `CellEditingPort` gets `optionField`, which can only take the focus, `fold` (the `textFold` that `RowModel` has) and, with the function, `errorHandler`.

- **D13. Texts** in English and Italian, in a file of their own, `core/i18n/editor-texts.ts`: `optionsFound(count)`, `noOptions`, `notAnOption` ("Choose one of the options"), `optionsLoading`, `optionsFailed`. "Try again" is `retry`.

- **D14. In the bundle of every app,** as the other built-in editors: the field must be there within the key press that opens it, so it cannot be loaded later. The size before and after is in the text of each PR.

## Alternatives

- **A new kind, `editor: { search: … }`.** Two ways to write a list, and an app that has one and wants to search it would rewrite the column.
- **Searchable by itself above a number of options.** See D1.
- **A `datalist`.** It accepts free text, matches as each browser likes, and cannot be styled or filled reliably while typing.
- **A companion that the app imports**, as the filter across columns. The column would name an editor that may not be there.
- **`{ options, load }`, a list and a function together.** Two sources for one list; an app that wants common options first answers `''` with them.
- **The grid remembers the labels it loaded.** See D3: right until the page is loaded again, then the cells show ids.
- **The label in `cellsChange`.** Useful for one editor alone, and an app that needs it has it from its own function.
- **The arrows write the label in the field.** The text would no longer be what is searched, and one more key would be needed to go back to it.
- **Focus that leaves keeps the active option, as Enter does.** One rule for every end, but it would write a value that the user may never have looked at, and undo is off unless the app turns it on. See D6.
- **The component owns the open list.** `CellEditing` would then ask it for the choice, and tell it when to load, through a contract as large as the list itself.
- **Escape closes the list first.** The pattern allows it, but Escape would then need two presses here and one in every other cell.
- **All the options in the page with `content-visibility`.** Labels of any height, but thousands of elements made at every key.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Enter right after typing, before the answer, does not keep anything: it slows down who types fast | D6: it asks at once and says why; a list that is in memory answers in the same key press |
| A click elsewhere after typing part of a label changes nothing | D6: the grid announces "Not changed" and why; the guide says that Enter or Tab keeps the first option |
| Cells show ids because the app forgot `format` | the guide starts from it; the live example with loaded options has it |
| The function answers with thousands of options | they are drawn in a window; the guide says to answer with a few dozen |
| The keyboard of a phone hides the list | room from `visualViewport`; tried on a real phone |
| The label with most characters is not the tallest | five are measured, and the whole text of the active option is under the list when it is cut |
| `editor.options` is no longer always a list, for an app that reads it from a column | said in the text of PR 2 and in `start/stability.md` |

## Implementation Plan

1. **PR 1, `feat`:** a list with `searchable`: D1 without the function, D3 to D10 without loading and failure, D12 to D14 without what serves them.
2. **PR 2, `feat`:** the function: the rest of D1, D2, loading and failure in D5 to D8, D10, D12 and D13, and D11.
3. **PR 3, `docs`:** a page `editing/options.mdx`, linked from `editing/edit.mdx`; `cells/copy.mdx` and `accessibility/keyboard.mdx`; a live example with a list and with loaded options; the roadmap.

| PR | New files | Changed files |
| :--- | :--- | :--- |
| 1 | `core/logic/option-search.ts`, `core/i18n/editor-texts.ts`; in `features/editing/`: `option-list.ts`, `list-placement.ts`, `cell-places.ts`, `wj-grid-option-search.ts` with its template and styles | `core/model/wj-grid-editor-base.ts`, `core/logic/cell-editor.ts`, `core/contracts/cell-editing-port.ts`, `core/i18n/wj-grid-texts.ts`, `features/editing/{cell-editing,editing-popover}.ts`, `grid/wj-grid.{ts,html}` |
| 2 | `features/editing/option-loads.ts` | `core/model/wj-grid-editor-base.ts`, `core/logic/{has-options,parse-text,cell-editor}.ts`, `core/contracts/cell-editing-port.ts`, `core/i18n/editor-texts.ts`, `core/i18n/wj-grid-texts.ts`, `features/editing/{cell-editing,option-list,list-placement,wj-grid-option-search}.ts`, `grid/wj-grid.ts`, `public-api.ts`; `start/stability.md` of the site |

PR 1 and PR 2 update the TSDoc of `editor` and `parse` (`core/angular/wj-grid-column.ts`, `core/model/wj-grid-column-base.ts`), the report `projects/wj-grid/etc/wj-grid.api.md`, and the `README.md` of `src`, `core` and `features/editing`.

Specs, test first:

- Search: case, accents and a locale with its own letters; equal, then starting, then containing; the order of the app in each; spaces around the text; the same label twice.
- Active option: each row of the table of D5; the text as it opened, typed back; a value that changed after the opening; the arrows from none, at both ends and by a page.
- The end: each row of D6 by Enter, by a held Enter, by Tab, by a click and by focus that leaves; a row that goes, with and without something to send; an app that moves the focus in `cellsChange`; an option whose value is `null` or `undefined`; a value that no option has; a value that `validate` refuses, then another option.
- Starting: the first character with a real keyboard; F2, a double click and the menu with the text marked; composition.
- Pointer on the list: with `selectOnClick`, a right click, a held finger, a drag and Shift with `cellSelection`, a double click.
- Loading, with a promise and with a subscribable: the first question, also when typing or a composition opened the cell; 300 ms, a text typed back, Enter before the question, an answer within the same key press, an answer out of date, the end while one is on its way, a function that throws; a failure, then Enter, the button, and more typing.
- The window: 10,000 options draw only those in view; the active one is drawn after a scroll away; positions and count for assistive technology.
- Popover: a cell at the bottom, at the edge of a grid that cuts what is outside, right-to-left; a render that moves the row, with the list scrolled; a cell scrolled out of the grid; a visual viewport that is moved; the reason in the list and not under the cell.
- Paste, fill and Delete: each cell of the table of D11.
- With drafts, undo and `rowEditEnd`: one change, as with a `select`. The `select` itself: its specs stay unchanged.

By hand: 360, 840 and 1280 px, keyboard only, light and dark, forced colours, right-to-left, 200 % font size, English and Italian; a real phone.
