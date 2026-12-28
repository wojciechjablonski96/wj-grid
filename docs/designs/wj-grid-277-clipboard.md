# wj-grid #277: copy and paste

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm)
- **Date:** 2026-12-24
- **Issue:** [#277](https://github.com/wojciechjablonski96/wj-grid/issues/277)
- **Builds on:** [#276 cell selection](./wj-grid-276-cell-selection.md) (range, `editable`, `cellsChange`),
  [#272 filters](./wj-grid-272-column-filters.md), which left `parse` to this issue
- **Followed by:** [#278](https://github.com/wojciechjablonski96/wj-grid/issues/278) (context menu), phase 6 (editing)

Code paths are relative to `projects/wj-grid/src`.

## Overview

Ctrl+C copies the marked cells, or the active one, so that a spreadsheet or a text editor takes them. Ctrl+V
writes a block of cells, from a spreadsheet or from the grid, into the editable cells. The grid works out which
cell gets which value and tells the app, which writes them, as with fill.

```ts
{ id: 'day', header: 'Day', field: 'day', type: 'date', editable: true, parse: (text) => parseDay(text) }
```

## Terms

- **Marked cells:** the range of #276, or the active cell when there is none, in the data rows and data columns.
- **Block:** the rows of texts read from the clipboard, as wide as the longest of them.
- **Target:** the rectangle a paste covers, whether or not each cell is written.

## Goals

- What is copied is what is marked, as its text.
- Cells copied and pasted inside one column keep their exact value, not the rounded text.
- Copying 10 000 rows of 10 columns takes under 200 ms, recorded in the PR.

## Non-Goals

- Cut, and Delete to empty cells: phase 6, with undo.
- Copying headers, and buttons for copy and paste on touch: #278 can add them to its menu.
- Reading the HTML of the clipboard: every spreadsheet writes the same cells as plain text.
- Copying cards, headers, filter cells, pinned rows or the selected rows of #275, and a paste that adds rows.
- Showing on the screen what a paste left out: the editors of phase 6 bring error states.

## Decisions

- **D1. With `cellSelection`,** in a table; there is no other option. Without it nothing below exists.
- **D2. The browser's `copy` and `paste` events,** not keys and not `navigator.clipboard`. They ask for no
  permission and need no secure page.
  - The grid listens on the document, since a browser may send the event to `body` or to a marked text instead of the
    focused cell, and only while `cellSelection` is on. It takes an event when it holds the focus on a data cell of a
    data column in navigation mode, no gesture runs, the event is not `defaultPrevented`, and a paste has text.
  - Text marked in the active cell stays the browser's to copy, unless there is a range.
  - An event taken is cancelled; any other is left alone.
  - A held Ctrl+V or Shift+Insert pastes once: the grid cancels its repeated `keydown`. Else, when the app's answer ends the range, the
    next paste would start from the active cell and write over other rows.
- **D3. What is copied:** for each marked cell its text, `column.text(row)`, in the order of the screen. A column of
  buttons usually gives an empty text, so the others keep their place. A selector column is left out, as in the range.
  - `text/plain`: tabs between cells and `\r\n` between rows, none at the end, unless the last row is one empty text, which
    gets one, or it would be lost (D6). A text with a tab, a line break, or a quote at its start is put in quotes, its quotes
    doubled, as spreadsheets do.
  - `text/html`: a bare `<table>`, escaped, with `white-space:pre-wrap` to keep spaces in a row. Cells of columns of type `text`, or without `type`, and any text a spreadsheet could run (the signs of [the export](wj-grid-290-export.md), D7; a number with a sign stays a number, whatever its format adds, unless it holds a function or a reference to another sheet or program, #719), carry `mso-number-format:'\@'`, which tells Excel
    they are text: "007" keeps its zeros, "1-2" is no date and "=1+1" no formula. A line break is
    `<br style="mso-data-placement:same-cell">`, or Excel would start a new row.
  - The grid announces "3 rows, 2 columns copied", with singulars, or "Cell copied".
- **D4. `parse`,** a column option `(text: string, row: T) => unknown`: the value for a text the user pasted, or
  `undefined` when it cannot be read. `row` is the row to change. Without it:

  | Column | Reads |
  | :--- | :--- |
  | `text`, or no `type` | the text as it is, line breaks as `\n`, when the cell holds a string or is empty; else `undefined` |
  | `number` | a number written as the grid's locale does, with or without groups, up to the largest safe integer; else, and for a `bigint` cell, `undefined` |
  | `boolean` | the grid's words for yes and no, `true` and `false`, in any case; else `undefined` |
  | `date`, or any column with `format` | nothing: it needs `parse` |

  - Added by #779: in a column with `editor: { options }` (#279) the value read must be that of one of the options, else it
    is `undefined`. A `parse` is not checked so.

  - For each cell the first that applies decides:
    1. not `editable`: not pasted;
    2. the exact value of D5, when there is one;
    3. a text equal to the one the cell shows, line breaks compared as equal: no change, but pasted. In a `number` column
       without `format` or `parse` a text that reads as the same number is equal too. So cells that go through a
       spreadsheet and come back as they were are not rounded;
    4. `parse`, or the table above.
  - An empty text is `null` for a `number` or `boolean` without `format`; a `parse` gets it as `''`.
  - Numbers: groups must have the locale's sizes, also in four digits where it writes none, so "1.5" is `undefined`, never 15, where the point groups
    thousands. Any space or apostrophe stands for the locale's own, the minus is `-` or U+2212, digits are the
    locale's or 0 to 9, and spaces around and direction marks (U+061C, U+200E, U+200F) are ignored.
- **D5. Exact values inside a column.** The grid remembers its last copy: the text, the column ids and the values. While the
  clipboard holds that text, line breaks compared as equal, a cell pasted in the column it was copied from gets the
  value itself, even `undefined`, without `parse`. So a date needs no `parse` to be repeated, and 0.12345 shown as 0.123 stays whole.
  Into another column it goes through D4.
- **D6. Reading a block.** Tabs and line breaks (`\r\n`, `\n`, `\r`) split it; one line break at the end is dropped, as
  Excel writes it. A cell that starts with a quote ends at the next quote that is not doubled, and doubled quotes become one.
  If there is none, or no tab, line break or end follows it, the cell is plain text.
  Quotes around a text with no tab, line break or quote inside belong to the text, as Excel writes them.
- **D7. The target** starts at the top start cell of the range, or at the active cell, when pasting. In each direction on
  its own, when the range is a whole number of times the block, the block repeats to fill it; else it is written
  once, over the edge of the range if it is larger. It ends at the last row of the page and the last data column.
  - So one cell pasted on a range fills it all, and a row of three on five marked rows fills the five.
  - Only data columns are counted and written, and a selector column between them is stepped over.
  - A cell missing at the end of a short row keeps its place, changes nothing and is not counted.
- **D8. After a paste** the changes are computed, the target is marked, the event emitted and one text announced, in the
  order of fill (#276, D10).
  - `cellsChange` with `source: 'paste'`, once. Cells that are not `editable`, cannot be read or have the value
    already are left out, and without any change there is no event.
  - The target becomes the range, unless it is one cell; the active cell is at its bottom end, as after fill, with no scroll.
  - "12 cells pasted", or "12 cells pasted, 3 not". The second number counts the cells of the target that are not editable or
    cannot be read, and those that fall outside the grid, each repeat counted. An editable cell that had the value already counts as pasted.
  - When no cell is pasted the text is "Nothing pasted", and range and active cell stay as they are.
- **D9. Owners.** `CellClipboard` in `features/cell-selection/`, with its port, is given the events by the grid. Pure
  rules in `core/logic`: `clipboard-table.ts` (write and read the two formats), `parse-text.ts` (the defaults of D4) and
  `cell-paste.ts` (target and changes). `isEditableAt` and `isSameValue`, exported for it, are those of `cell-fill.ts`.

## Alternatives

- **`navigator.clipboard`.** Reading asks for permission, and Firefox shows a button for each paste.
- **Copying raw values.** A spreadsheet would show ids and ISO dates the user never saw.
- **A private clipboard format with the values.** It would live across tabs, but values are any object, and a page could
  forge them. The memory of D5 needs neither.
- **An apostrophe before "=".** It protects plain text too, but the text would come back changed.
- **`parse` for every editable column.** Safer, but text and plain numbers have one right answer.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Plain text starting with "=", "+", "-" or "@" can become a formula in a program that ignores the HTML | the user copies what they see and pastes it themselves; the README says so |
| The app refuses a paste the grid announced | the TSDoc of `cellsChange` says the app tells the user |
| Numbers from a spreadsheet in another locale: "1,234" reads as 1234 in `en` | the README says so; a `parse` can be stricter |
| A spreadsheet that shows fewer decimals than the grid gives back rounded numbers | cannot be told from an edit; the README says so |
| The same text copied in another program pastes the remembered value | it is the value the grid shows as that text |
| A column with a `cell` template copies a text nobody sees | the README asks for a `format` |
| Safari and Firefox treat events without marked text in their own way | the listener is on the document; a person checks both |
| A very large copy blocks the page | measured in the PR; the texts are joined once, not appended |

## Implementation Plan

One PR, in this order:

**Copy:** D1 to D3 for `copy` only, `clipboard-table.ts` (writing), `CellClipboard` with its port, texts, the grid's
listeners, README, analysis, API report, bench number.

**Paste:** D4 to D8, reading in `clipboard-table.ts`, `parse-text.ts`, `cell-paste.ts`, `parse` in
`core/model/wj-grid-column.ts`
(where the TSDoc of `editable` says only fill changes cells), `'paste'` in `core/model/wj-grid-cells-change.ts` and the TSDoc of `cellsChange`, `cell-fill.ts`, `grid/key-router.ts` (the held key), texts, the demo, README, analysis, API report.

Specs, test first. Pure: quoting there and back, escaping, a trailing line break, unclosed quotes, short rows, an empty last cell; numbers in
`en`, `it`, `fr`, `de-CH` and `ar-EG`; each row of D4; repeating in each direction, clipping. On a real grid, with real events:
each condition of D2, marked text, a widget in a cell, two grids, the page's own fields, the text of a formatted column, a selector column,
RTL, exact values after rounding, a clipboard changed meanwhile, the event, the range and the texts after a paste, cards,
no `cellSelection`. In Chromium the real clipboard, by keyboard. By hand: Excel or LibreOffice (a text of two lines, "007", a text in quotes, spaces in a row), Safari, Firefox.
