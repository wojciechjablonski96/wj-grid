# wj-grid #290: export

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two passes)
- **Date:** 2026-12-26
- **Issue:** [#290](https://github.com/wojciechjablonski96/rota/issues/290)
- **Builds on:** [#269 pages](./wj-grid-269-pagination.md), [#270 pinned rows](./wj-grid-270-pinned-rows.md), [#275 selected rows](./wj-grid-275-row-selection.md), [#277 copy and paste](./wj-grid-277-clipboard.md), [#283 rows from a server](./wj-grid-283-remote-rows.md), [#285 groups](./wj-grid-285-row-grouping.md), [#286 trees](./wj-grid-286-tree-data.md), [#288 spans](./wj-grid-288-spanning.md)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

An app turns what a grid shows into a file, CSV or XLSX, with a button of its own. The grid gives the view as plain data; two functions write that data as a file, and a third saves it. The CSV has only the rows of data; the XLSX also groups, totals and pinned rows.

```ts
protected async export(): Promise<void> {
  const table = this.gridApi!.getTable();
  wjGridDownload(wjGridCsv(table), 'visits.csv');
  wjGridDownload(await wjGridXlsx(table), 'visits.xlsx');
}
```

**Words.** The *table* is that plain data. The *view* is the rows that pass the filters, in the order of the sort and in their groups or tree, on every page; in a tree also the parents shown only for the rows under them.

## Goals

- The file has what the user chose to see: filters, sort, groups, order of the columns, columns the user hid left out.
- It has the same rows, columns and values on every screen, on any page, whatever is scrolled and whichever rows are closed.
- Numbers and dates arrive in a spreadsheet as numbers and dates, the same in both formats.
- A file with data typed by others runs no formula when it is opened.
- XLSX without a dependency, and no cost for an app that does not import it.
- 50 000 rows of 10 columns, `getTable()` included: CSV under 1 s, XLSX under 2 s on the reference machine, measured in the PRs.

## Non-Goals

- A button or a menu item in the grid: the app knows the name of the file, who may export, and what to say. #292 may add one to its panel.
- A CSV for programs: this one is for spreadsheets, in the user's locale. An app that feeds a program has its rows.
- Reading files, PDF, styles of the app, formulas, several sheets, and headers of column groups.

## Decisions

### The table (PR 1)

- **D1. `api.getTable(options?)`** returns a `WjGridTable`, computed when it is called and kept by nobody; after the grid is destroyed, one without columns and rows:

  ```ts
  interface WjGridTableOptions<T> {
    readonly columns?: readonly string[];       // D2
    readonly rows?: 'selected' | readonly T[];  // D3
  }
  interface WjGridTable {
    readonly locale: string;
    readonly isRtl: boolean;
    readonly columns: readonly WjGridTableColumn[]; // id, header, width in rem
    readonly rows: readonly WjGridTableRow[];
  }
  interface WjGridTableRow {
    readonly kind: 'row' | 'context' | 'group' | 'footer' | 'pinned';
    readonly level: number;    // how many groups or rows it is in; 0 at the top
    readonly isOpen: boolean;  // false only for a closed group, or a closed row with rows under it
    readonly cells: readonly WjGridTableCell[]; // one for each column
  }
  interface WjGridTableCell {
    readonly text: string;                      // as the grid shows it without a template
    readonly value?: number | bigint | Date;    // what a spreadsheet gets instead
  }
  ```

  It is data, so an app can change it before writing it: rename a header, drop a column, add a row. A changed `text` counts only without `value`.
- **D2. Columns:** those the user did not hide, in the order of the screen, pinned ones at their side.
  - Those `hideBelow` hides on a narrow grid are there, as the user did not choose that. Those a closed column group hides are not.
  - Left out too: the grid's own controls (`rowSelector`, `rowHandle`), and columns with none of `field`, `value` and `format`, such as one of buttons.
  - A column the rows are grouped by comes first when it is hidden: without it a CSV would not say the group.
  - `columns: ['name', 'day']` gives those ids instead, in that order, hidden ones too; an unknown id, or one of a column left out above, is not there, with a warning in development.
  - The width is the one a pinned column would have, which does not depend on the screen.
- **D3. Rows:** the view, with what is in closed groups and under closed rows.
  - `rows: 'selected'` gives the selected rows that pass the filters, in the order of the view, and `rows: T[]` the given ones, as they are given. Both are a plain list: level 0, without groups, totals or pinned rows.
  - With rows from a server (#283) the view is only what was loaded. There the grid warns in development when it knows that the server has more: the app asks its server for all the rows and gives them.
  - Rows of a tree that did not load yet (#286) are not there. A parent that is shown only for those under it is of kind `context`.
- **D4. Rows that are not data.**
  - A group has its label in the first column of the table, with the number of rows, and its totals in theirs. With `rowGroupFooters` every group has its footer, with a label of its own, and the totals are only there: a closed one too, so the file does not depend on it. The first column joins label and total as the grid does.
  - Pinned rows are first and last, and only when there are other rows, as on the screen.
  - A cell covered by another one of its row (`spanColumns`, #288) is empty: its value is not shown. What covers what is worked out on the columns of the table, with the sides the user chose, so also for cards. As on the screen, the first shown column covers none in rows with groups, a tree or details. `spanRows` changes nothing: each row has its own value. A full-width row is left out, as the grid does not know what its template says; the number beside the label of a group still counts it, and the TSDoc says so.
- **D5. `value`** is there for:
  - a finite number or a `bigint` in a `number` column, with a `format` or not: "€ 12.50" is for reading, 12.5 for computing. A column whose number means something else, such as minutes shown as "1:30", is better a `text` one, or the app takes `value` away; the TSDoc says so;
  - a date in a `date` column without `format`, as the grid then shows a day. With one the text is written, or a time in it would be lost;
  - a total: a number for `count`, `sum` and `average` in any column, and for the others by the rules above. With an `aggregateFormat` in a column that is not `number` it is only text, as the cells above it are.

  A label never has one, nor does a cell that joins it with a total. The writers take a `value` that is no finite number and no real day for none.

### CSV (PR 1)

- **D6. `wjGridCsv(table, options?): Blob`**, of type `text/csv`, UTF-8 with a byte order mark, without which Excel reads another encoding. RFC 4180: `\r\n` after each line, quotes around a cell with the separator, a quote, a line break or a space at an end. The first line has the headers, the others the rows of kind `row`, so each is a record; an app that wants totals too gives them that kind.
  - `separator`, the only option: `';'` where the locale writes decimals with a comma, else `','`, as a spreadsheet in that locale expects.
  - A number has all its digits, no thousands sign, `-` for minus, and a comma for the decimals where the locale has one, else a point; a very large or small one has an exponent, as JavaScript writes it. A date is `2026-12-26`. The texts would lose digits (0.12345 as 0.123), and a spreadsheet does not read "26 Dec 2026" in every language.
- **D7. Formulas.** A spreadsheet runs a cell that starts with `=`, `+`, `-`, `@` or their full-width forms. Each text, and each header, is looked at in pieces, cut at every `,`, `;`, tab and line break, since a program that splits at another separator makes cells of them. When a piece starts with such a sign, after spaces, quotes, control characters or characters without width, an apostrophe goes right before the sign.
  - Free is a piece that is only one signed number, as "-5.20", or `+` with only digits and spaces, as "+39 02 1234". "-5-3" is not: it would be computed. A `value` is never escaped.

### XLSX (PR 2)

- **D8. `wjGridXlsx(table, options?): Promise<Blob>`**, a writer of our own: six XML parts in a ZIP. The browser compresses (`CompressionStream('deflate-raw')`; without it the promise is rejected), so what is left is the headers of the ZIP and a CRC-32. The sheet is written about a million characters at a time, as one string could pass the longest a browser has. `sheetName`, the only option, is `Sheet1` without a name; characters Excel refuses become `_`, an apostrophe at either end too, and it is cut at 31 first.
- **D9. Cells:** a `value` that is a number is a number; an integer whose absolute value is 1e15 or more, or such a `bigint`, is its digits as text, as Excel would round it. A date is the serial of its local day, with format 14: the reader's Excel writes it its way. Days before 1 March 1900, which Excel miscounts, and after 9999 are `2026-12-26` as text. All else is `inlineStr` text with its spaces kept, never a formula, so D7 is not needed.
- **D10. The sheet** has every kind of row: a bold header that stays in view, the widths of the table (a character is 0.5 rem, 255 at most, never less than the longest number), groups, footers and pinned rows in bold, right to left with `isRtl`. Rows in groups or under others have an outline with the summary above (`summaryBelow="0"`), closed where the grid's are. A footer is on the level of its group, not of the rows: it alone has the totals, and shows also when the group is closed. Excel has seven levels, and deeper rows stay on the seventh, open.
- **D11. Limits.** Over 1 048 576 lines, 16 384 columns or 4 GiB the promise is rejected with a `RangeError`: a file with rows missing would be worse than none. A text is cut at 32 767 characters. Characters XML cannot hold are dropped, and a text such as `_x0041_` is escaped, or Excel would read it as "A".

### Saving, and owners

- **D12. `wjGridDownload(file: Blob, name: string)`** saves it with a link that has `download`, and frees its URL later, so that the example above is all an app needs. The grid announces nothing: the browser shows the download.
- **D13. Owners.** `ViewTable` in `grid/` builds the table from the models of rows and columns, the groups, the selection and the texts. `core/export/` has the writers, which know only `WjGridTable`: `csv.ts` and `download.ts` (PR 1), `xlsx.ts` and `zip.ts` (PR 2). The grid imports none of them, so a bundler drops those not used.

## Alternatives

- **`api.exportCsv()`.** Shorter, but the writers would be in every app that uses the grid, and an app could not touch the data.
- **A library for XLSX.** The usual ones are 100 kB and more, and the grid has no dependency (roadmap). What we need is a small part of the format.
- **XLSX left to the app.** Then most apps give a CSV, where Excel guesses: "007" becomes 7, "1-2" a date.
- **An HTML table named `.xls`.** Excel warns that the file is not what it says.
- **The text shown in every CSV cell,** as the clipboard does (#277). There the user sees the result at once and can undo; see D6.
- **The type of the column in the table,** and writers that decide by it. A count in a column of dates would become 1 January 1970.
- **Selected rows in their groups.** Totals and numbers of rows would be of other rows.
- **Options to leave out the byte order mark or the apostrophes.** Only a program wants that, and it has a better source.
- **Group rows in the CSV by default.** A line that is no record breaks filters, sorts and programs.
- **An option for each column on how to export it.** The table is data: the app changes the cells it wants.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| A program other than Excel refuses the XLSX | specs read the parts back as XML and the ZIP with a reader of their own, its checksums against those of the browser; read back in LibreOffice by hand in PR 2; a person opens it in Excel, LibreOffice, Numbers and Google Sheets before release |
| A CSV opens in a spreadsheet of another locale: one column, or numbers as text | the user imports it and picks the separator; the README recommends XLSX, which has no such problem. There a line that starts with a negative number can run on into the text after it, which D7 cannot see |
| The page stops while a large table is written | measured in the PRs; the README shows how to draw a sign of it first |
| The apostrophe of D7 shows in the cell, also in Excel | only before signs that could start a formula, so also in a list as "Bring:", "- gloves"; XLSX has none |
| An export shows data the user may not take away | the app has the button; the file has no more than the view, and no hidden column unless the app names it or the rows are grouped by it |

## Implementation Plan

1. **PR 1:** D1 to D7, D12; demo with a button for CSV.
2. **PR 2:** D8 to D11; a second button. The roadmap's open point on XLSX is closed. Closes the issue.

Each with README, TSDoc, API report and a time from the bench. Specs, test first. Table: pages, filters, sort, closed and nested groups with and without footers, each total in columns of each type, a tree with closed rows and with a filter, spans, pinned and full-width rows, columns that are hidden, narrow, grouped by, in a closed column group or of buttons, cards, selected and given rows, rows of a server, no rows, a destroyed grid. CSV: separators in `en`, `it`, `fr`; quotes, line breaks, each sign of D7 at each place, negative numbers, phone numbers, `bigint`, a date at the edge of a day, `NaN`. XLSX: the ZIP taken apart in the spec with `DecompressionStream` and the parts read by `DOMParser`; 0.1 + 0.2, 1e15 and one less, every limit, half a surrogate pair, a name with refused characters. By hand: the ZIP in another program, and the button with keys at 360, 840 and 1280 px.
