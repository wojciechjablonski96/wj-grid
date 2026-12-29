# wj-grid #789: the grid tested in Firefox and WebKit too

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 2 rounds
- **Date:** 2026-12-29
- **Issue:** [#789](https://github.com/wojciechjablonski96/wj-grid/issues/789)
- **Builds on:** [#258 keyboard navigation and tooltips](./wj-grid-258-aria-keyboard-texts.md), [#270 pinned rows](./wj-grid-270-pinned-rows.md), [#273 filter interface](./wj-grid-273-filter-interface.md), [#786 searchable options](./wj-grid-786-searchable-options.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

The specs of the grid run in Chromium only. Before this design they were run once in the other two engines, to know what there is to do:

| Engine   | Version of Playwright 1.66.1 | Specs of the library                             | Specs of the examples |
| :------- | :--------------------------- | :----------------------------------------------- | :-------------------- |
| Chromium | 161.0                        | 4255 pass, 43 s                                  | 179 pass              |
| Firefox  | 162.0                        | 52 or 53 of 4255 fail (three runs), 48 s         | 179 pass              |
| WebKit   | 27.2                         | 26 to 29 of 4255 fail (three runs), 49 s         | 179 pass              |

Most of the failures are of the specs, not of the grid. Eight are defects that a user meets, four of them by keyboard. This design fixes them, corrects the specs, and makes CI run the three engines on every pull request.

An **engine** is what a browser is built on: Chromium (Chrome and Edge), Firefox's own, and WebKit (Safari). Playwright's WebKit is the engine of Safari, not Safari itself.

## Goals

- The specs of the library and of the examples pass in the three engines, and `ci-ok` waits for them.
- The defects found are fixed, each with a spec that fails without the fix.
- The documents say which browsers are supported and what was tried, with versions and dates.

## Non-Goals

- Screen readers (#638) and the budgets of the benchmark in other engines, as the issue says.
- The specs of `wj-grid-bench` in other engines: they test the tool that measures, which runs in Chromium.
- Coverage from the other engines: Sonar keeps reading that of Chromium.

## Decisions

### Where the specs run

**D1. Both engines run on every pull request, in a job of their own.** A job `browsers`, with one run for Firefox and one for WebKit, runs beside `build`. Run alone in a container, the specs take less than a minute for each engine. `build` takes about 6 minutes, 3.5 of them for the specs with coverage, so the new job is expected to end before it. If it does not, that is no reason to move it to `main`: a difference between engines is cheap to fix in the pull request that makes it.

- It installs only its own browser (`npx playwright install --with-deps firefox`), and runs the projects `wj-grid` and `wj-grid-examples`.
- One engine that fails does not stop the other (`fail-fast: false`).
- It has no `if`, as `build` has none. `ci-ok` needs it.
- The cache of the browsers names the engine before the hash, in `key` and in `restore-keys`: `${{ runner.os }}-playwright-chromium-…`, and so on. It is done in `build`, `bench`, `browsers` and `grid-bench-calibrate.yml`. With a shared start of the key, a job would restore the browsers of another one, and save them again with its own.

**D2. Locally, one option.** `npm test -- --watch=false` stays on Chromium, so the check before a commit takes as long as today. For another engine:

```sh
npx playwright install firefox webkit
npx ng test wj-grid --watch=false --browsers=FirefoxHeadless   # or WebkitHeadless
```

`docs/development.md` says it. It also says that Smart App Control of Windows 11 blocks the files of Playwright's Firefox and WebKit, which are not signed, and how to run the specs in Playwright's container image instead.

### Defects of the grid

**D3. Firefox: the ring of the focus is seen after a key.** Click a cell, then press an arrow: the next cell has the focus and no ring. The ring is drawn with `:focus-visible`. When a script gives the focus after the key event is over, as the grid does after its render, Firefox copies the state of the element that had it. After a click that state is "no ring", and every arrow passes it on.

`focus()` takes the answer: `focusVisible: true` shows the ring in Firefox 162 also from a later task. Calling `focus()` again on the element that already has the focus does not. So a function of `core/logic`, `focusAfterInput(element, isLastInputKey, options)`, adds `focusVisible: true` when the last input in the grid was a key, and adds nothing otherwise: after a press, the browser decides as it does today.

- `WjGrid` already keeps `isLastInputKey` (#283). It stays there, and reaches `GridFocus` through its port, and `WjGridMenu` through an input that is a function.
- Two places use it: `restoreFocus`, for the cell and for the widget in it, and the two effects of the menu that focus its first item. The second effect goes on letting the menu scroll to the item: `options` is what each caller passes today.
- The other calls stay as they are. Those that run inside the key event are right already. Those that run after a render (the dialogs, the column list) copy the state of the element before, which is right once the cell and the menu have it. One case is left: a menu opened with the mouse, whose first item is then chosen with Enter, opens a dialog with no ring until the next key.
- The flag can be old: the menu handles its own keys, and the grid hears nothing outside itself. If it says "press" after a key, nothing is worse than today. If it says "key", the grid has the focus and the last thing that happened in it was a key.

**D4. Firefox: a text cut at its left is known to be cut.** A Hebrew text in a grid that reads left to right is cut, but `scrollWidth` equals `clientWidth` in Firefox, so there is no tooltip. The same happens to a Latin text in a grid that reads right to left. `isTruncated` also measures the text itself with a `Range`: in the three engines its width is that of the whole text (317 px in a box of 200).

A `Range` over the whole cell would take in what is not text, or not seen: the notes for screen readers, the mark of a changed cell. So:

- it is read only when `scrollWidth` says that nothing is cut;
- it covers only the text nodes that are direct children of the element: the text of the cell, of `.value-text` or of `.header-text`;
- an inline element cuts nothing, and this is asked first: in a column that wraps, `.value-text` is inline and has no width of its own (`clientWidth` 0). Firefox gives it a `scrollWidth` all the same, so there a cell of a tree that wraps had a tooltip it did not need. The name of a header squeezed to nothing has no width either, but it is a box, and is cut;
- the width is divided by the scale of the page (`getBoundingClientRect().width / offsetWidth`), and the text is cut when it is more than 1 px wider than `clientWidth` less the padding.

Specs in every engine: a cell of a tree in a column that wraps, a cell with a hidden note, and a changed cell whose text just fits have no tooltip.

**D5. The label of a chosen option (#786).** Two opposite errors, in `noteCutLabel`:

- WebKit: a label cut at three lines is not known to be cut. WebKit supports the standard `line-clamp`, which does not lay out the lines past the third, so `scrollHeight` is 60 px as `clientHeight`. With `-webkit-line-clamp` alone it is 200 px, as in the others. The line `line-clamp: 3` is removed: `-webkit-line-clamp` is in the CSS standard too, and works in the three engines. Firefox and Chrome already have the standard `line-clamp` in their preview versions, so the same defect would come there.
- Firefox: a label of one line is taken as cut, because the letters are 1 px taller than the line (21 px against 20). A label is cut when it is more than 2 px taller than its box. One more line is 20 px.

**D6. WebKit: a date field that gets the focus.** In WebKit an `<input type="date">` fires `focus` but not `focusin`. The grid listens to `focusin`, so in the filter row Shift+Tab to a date ends on the cell of another column. The grid also listens to `focus` in the capture phase, and passes the event to the same `onFocusIn` when its target is an `input` of type `date`, `datetime-local`, `month`, `week` or `time`. All other targets are left to `focusin`, so nothing changes for them in any engine.

In Chromium and Firefox the grid then hears of a date field twice. The second time changes nothing: the cell is the active one, and it is open. Specs say so, for a date in the filter row, in an open editor, in a cell template, and in a grid inside a row's detail. Angular's host listeners cannot capture, so `WjGrid` adds this one with `addEventListener` in its constructor, and removes it when it is destroyed.

`focusout` is fired when a date field loses the focus: checked, it stays.

**D7. WebKit: a focused widget that is removed.** An app removes the button that was just pressed. In Chromium the grid takes the focus back to the cell. WebKit fires no `focusout`, so nothing wakes the grid and the focus stays on the page: the next arrow key scrolls the page.

`observeWidgets` already has a `MutationObserver` on the whole grid. At the end of its callback the grid checks whether it still holds the focus (`hasFocus`), the element that had it (`lastFocused`) is no longer in the document, and the focus is on the body. If so it calls `sync()`, which is what recovers a removed element today: it closes the cell and focuses it, and leaves a grid in a detail to find its own focus. When an engine or a render did it before, the check is false. It reads three values, so a scroll costs nothing more.

The other things that `focusout` does are not needed here: the focus on the cell updates the tooltip, a field that was removed is already ignored by the editor (`field.isConnected`), and the edited row has not been left, as the focus goes back to it.

**D8. WebKit: Tab into a stuck row does not scroll the data.** With the active cell in the header, Tab into the grid takes the data back to the start (from 51 px to 0 in the example); in a totals row, it moves them from 51 px to 139 px. The cause is the block `scroll-padding` of the grid, which keeps a data cell out of the stuck blocks. #270 (D9) cancels it for the stuck cells with a negative `scroll-margin`, which WebKit does not apply when the focus moves.

While the active cell is in a stuck row, the block `scroll-padding` is 0, not that of the stuck columns. Tried in the example in the three engines, with the active cell in the header, in a top row and in a bottom row: the data stay at 51 px. The negative margins stay, for the focus that goes from a data cell to a stuck one in the other engines.

- **What "in a stuck row" means:** `inStuckRow(activeRow(active))`, as `revealCell` asks it today: header, group and filter cells count, and rows that do not stick (`top-unstuck`, `bottom-unstuck`, `growWithRows`) do not. With no active cell, or with the state cell of the cards, the padding stays.
- **How:** a class of the host, `active-in-stuck-row`. The two block paddings move from the host bindings to the style sheet, which sets them to 0 under that class.
- **The grid's own scrolls to data** that count on the padding (`showRowLine`, `DetailScroll.settle`, `revealCell`, `DataScroll.write`, `layout-switch.ts`) call one function of `core/logic`, `scrollToNearest(host, element)`, that takes the class off while it scrolls, and puts it back if it was there. `revealCell` goes on using `revealing` too, which is about the negative margins.
- **A focus that goes from a stuck row to a data cell, or to a widget in it,** by a script: the browser scrolls before the grid knows, and with no padding the cell may stay covered. So the grid compares the active row before and after `onFocusIn`, and in this case the next `sync()` shows the element that got the focus (`lastFocused`) if it is still in the active cell or detail, else the cell. A reveal that is already waiting stays. A cell that is pressed with the mouse is not shown: no browser scrolls to it, and the data would move under the mouse between press and release, so a checkbox or an arrow would miss its click. `GridFocus` keeps the cell of the last `mousedown` for this. The specs start with the active cell in the header: a press on a button, on a cell or on a checkbox, in a row cut at the bottom, does not change `scrollTop`; `focus()` on a button half under the header, in a detail taller than the grid, shows the button.

One case stays: in WebKit, a script of the app that focuses a stuck cell while a data cell is active scrolls the data. A click of the mouse does not.

**D14. WebKit: a switch to cards keeps the row in view.** Found while the specs were corrected. The grid goes from a table to cards, and the row at the top is left 1.09 px too low, with the row above still in view; the next switch may take that row for the one to keep. WebKit scrolls whole pixels and drops the fraction. The grid writes a position after the switch and again after each measure of the rows, and each measure starts from the position it reads back, so the lost fractions add up.

`DataScroll` keeps the position it wrote, and `read()` gives that one while the element is less than 1 px from it. The error stays under one pixel however many times the rows are measured, and the grid still takes a row with less than 1 px in view as scrolled past. Raising that limit to 2 px was tried first: it hides one switch, and the error still grows with each measure. The specs allow for the pixel, and focus a cell without scrolling to it (D9).

**D15. WebKit: a menu opened with a key starts at its first item.** Found by `menu-contrast`, which failed now and then. When something scrolls under a mouse that rests, WebKit sends a `pointermove` without movement (`movementX` and `movementY` are 0); Chromium and Firefox send none. The menu took it for a hover and focused the item under the mouse. It now ignores a move of 0. A browser that does not know `movementX` gives `undefined`, and its moves count as before.

### The specs

**D9. What a spec gets wrong is corrected in the spec, in all engines.** No spec is written once per engine. The causes, and the correction of each:

| Cause                                                                                                                                          | Specs                                                                             | Correction                                                                                         |
| :--------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| Firefox copies the `DataTransfer` given to `new ClipboardEvent`, and the copy is empty                                                         | the 12 files of `grid/` that make a `ClipboardEvent`, also `shadow-root`, which does not fail                                                          | One helper in `grid/testing/` makes the event and defines its `clipboardData`                      |
| WebKit scrolls to an element focused by script one frame later: that undoes the scroll set by the spec, or closes the menu just opened | `grid/stuck-groups`, `row-detail-nested`, `filter-row` | `focusInPlace` focuses with `preventScroll`, or the spec waits for the scroll |
| WebKit sends a `pointermove` of the real mouse, wherever it was left, after a scroll | `wj-grid-dragging`, and now and then `row-tree-moves`, `grid/row-changes`, `row-dragging` | The synthetic mouse has a `pointerId` that no real one has |
| `locator.click()` of Playwright scrolls a stuck element                                                                                        | `pinned-rows`                                                                     | A click at the coordinates of the cell                                                             |
| `elementFromPoint` finds nothing in an iframe that was just added                                                                              | `core/logic/shadow-root`                                                          | The spec waits a frame                                                                             |
| `Intl` writes 1.234,5 in Italian in WebKit, 1234,5 in the others: both are right | `resolve-column`, `filter-text` | The number has five digits |
| Slower frames under load | `row-exchange` | It waits for what it expects, not for a number of pixels |

`pinned-rows` and `grid/row-runs` also fail in Firefox on the colour of the row with the focus. That is the defect of D3: the row is coloured as the ring is drawn, and D3 corrects both.

**D10. A spec is skipped only with its reason, and only for a limit of the tool.** Forced colours are switched on through a CDP session, which only Chromium has: the four specs of `dialog-forced-colors` are skipped elsewhere, with one `describe.skipIf` and a comment. The check by hand (D12) covers them in Firefox. A spec that fails for a difference in what the user gets is not skipped without a line in the guide of that feature.

No retries. A spec that passes on the second attempt hides either a defect or a wait that is too short.

### What is supported

**D11. The two latest versions of Chrome, Edge, Firefox and Safari; older ones as far as they have what the grid needs.** What the grid needs sets the lower limit: `popover` and `light-dark()`, so Chrome and Edge 123, Firefox 125, Safari 17.5. Checked on 2026-12-29 against MDN's browser compatibility data (8.1.14), for all that the style sheets and the code use. In Firefox 125 and 126 the menus have no Copy (`ClipboardItem` came with 127); Ctrl+C works. The introduction of the site says both, and says that the lower limit comes from those tables, not from a test. A feature of the browser that raises the limit is a breaking change, written in [What is stable](../../projects/wj-grid-docs/src/content/docs/start/stability.md).

CI tests one version of each engine, that of Playwright, which moves with the lock file.

**D12. What the specs cannot see is looked at once, by hand.** In Playwright's Firefox and WebKit, on the examples, and written with version and date in `accessibility/checks`:

- print: header on each page, rows not cut, in the PDF of a browser that makes one, else in a screenshot with the print styles;
- popovers near the edges of the window, and in a page that scrolls;
- copy and paste with real keys (done: works in both);
- a date edited in a cell and in a filter;
- touch: scroll, a long press, a drag of a row;
- the tallest element: `MAX_ROWS_HEIGHT` is 17,895,697 px, the limit of Firefox (#714). Measured again: 100,000,000 px become 33,554,428 px in Chromium and WebKit, and 0 in Firefox;
- forced colours in Firefox.

**D13. Safari itself and a real phone need a person with those devices.** They get an issue of their own, with a list to follow: Safari on a Mac, Safari on iOS, Chrome on Android, and in each the list of options with the on-screen keyboard. #789 closes without them, and until they are done the README and the site go on saying that they were not tried.

## Alternatives

- **The two engines only on `main`, or at night.** A defect would be found after the merge, by whoever comes next. The time saved is nothing, as the job runs beside a longer one.
- **The three engines in one run** (`--browsers` takes a list). Simple, but the longest job of CI would get longer, and the coverage would mix engines.
- **`:focus` in place of `:focus-visible` for the ring (D3).** One line of CSS, but each mouse click would show the ring.
- **A clone of the text to know if it is cut (D4).** It costs a layout for each cell the mouse passes over; the `Range` reads the one that is there.
- **`focus` in the capture phase for every element, in place of `focusin` (D6).** One path in place of two, but a capture reaches the outer grid before the one in its detail, and `focus` comes before `focusin`: the order would change in every engine, for a defect of date fields in one.
- **An observer on the open cell only (D7).** It has to be started and stopped, and the one on the grid is there already.
- **To put the scroll back after WebKit moved it (D8).** The data would be seen to jump, and a real scroll in the same frame would be lost.

## Risks

- **A spec that fails now and then in an engine blocks every pull request.** In step 5 the job is added first, and run again until both engines have passed five times in a row. Only then the same pull request adds it to `ci-ok`.
- **D8 changes the scroll padding with the active cell**, which is in the header until the user moves. The specs that read the padding (`pinned-rows` and `wj-grid-wrapped-headers`) set an active cell in the data first. An app that calls `scrollIntoView` on a data cell by itself while a stuck row is active may leave it under the stuck block. This is accepted: the grid has no public way to scroll to a row yet, and Tab into the grid is far more common.

## Implementation Plan

Each step is a pull request, and tests come first. The first four are run in Firefox and WebKit by hand.

1. `test:` the specs (D9, D10).
2. `fix:` the focus: the ring in Firefox, date fields, a removed widget, Tab into a stuck row (D3, D6, D7, D8). It also corrects `src/README.md` (the scroll padding) and the README of `features/focus`.
3. `fix:` texts that are cut (D4, D5).
4. `fix:` the row in view after a switch to cards (D14). In a pull request of its own, a menu under a mouse that rests (D15).
5. `ci:` the job `browsers`, `ci-ok` and `docs/development.md` (D1, D2).
6. `docs:` the checks by hand and what they find, the supported browsers, the README, the introduction, `accessibility/checks` and `out/print` (D11, D12); the issue for Safari and phones (D13).

A defect that step 6 finds is fixed in a pull request of its own or gets an issue.
