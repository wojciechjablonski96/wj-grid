# wj-grid #291: print

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two passes)
- **Date:** 2026-12-26
- **Issue:** [#291](https://github.com/wojciechjablonski96/rota/issues/291)
- **Builds on:** [#290 export](./wj-grid-290-export.md), whose table (`getTable()`, `WjGridTable`) this prints

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

An app prints what a grid shows, on every page and not only what is in view, with a button of its own. A function writes the plain data of `getTable()` as an ordinary HTML table in a document apart, and opens the browser's print dialog on it:

```ts
protected async print(): Promise<void> {
  await wjGridPrint(this.gridApi!.getTable(), { title: 'Visits of March' });
}
```

From the dialog the user prints or saves a PDF.

## Background

The grid draws only the rows in view, each at an offset of its own in a box that scrolls. The browser's own print (Ctrl+P) therefore has a screenful of rows, cut where the box ends, between the menus of the app.

## Goals

- Every row the user has open is on paper: all pages, whatever is scrolled, without the app around it.
- The headers are on every sheet, where the browser repeats them, and no row is cut between two sheets unless it is taller than one.
- Black on white, also from a dark theme; readable with the columns of a usual grid on A4 and Letter.
- The grid on the screen does not change: no render, scroll, focus or selection.
- It works under a strict Content Security Policy, without `style` attributes in markup, `<style>` elements or scripts.
- No cost for an app that does not import it.
- 5 000 rows of 10 columns: under 1 s on the reference machine from the call to just before `print()`, with one layout forced on a frame without a size, measured in the PR. The browser's own preview comes on top.

## Non-Goals

- Ctrl+P on the page: it stays as it is. The README says to use the function.
- Rows in closed groups or under closed rows; D7 has the line that prints them.
- What a `cell` template draws, details and full-width rows: the table of #290 has text only.
- Headers of column groups, which the table of #290 has not (where a header needs its group, the app renames it), page numbers of our own (the browser writes them), logos, a layout of the app.
- A button in the grid: the app has it, as for files.

## Decisions

- **D1. `wjGridPrint(table, options?): Promise<void>`** in `core/export/print.ts`, a function beside `wjGridCsv` and `wjGridXlsx`. It knows only `WjGridTable`, so the app can change the table first, and gets selected rows or those of a server as in #290. It resolves on `afterprint`: the browser is done with the document. In some browsers the dialog may still be open, and whether the user printed is not known to a page.

  ```ts
  interface WjGridPrintOptions {
    readonly title?: string;        // above the table on the first sheet, and the title of the document
    readonly isLandscape?: boolean; // asks for landscape
  }
  ```

  Some browsers do not let the user change a sheet the page asks for, and others ignore it. Without a title there is no heading, and the document has the title of the app's page.

- **D2. An `iframe` of its own** (`about:blank`) holds the document, and `print()` is called on its window. In the page itself every style of the app would apply, and the app would have to be hidden. A new window is what popup blockers stop. It is hidden through `iframe.style`: `position: fixed`, no size, no border, `visibility: hidden`, with `tabindex="-1"`; never `display: none`, which prints nothing in some browsers. No `inert` nor `aria-hidden`: they could take away the tags of a PDF. Whether the tags are there with `visibility: hidden` is among the checks by a person. The listener of `load` is set before the `iframe` is added, and the document is taken after it, as Firefox replaces the first one. Rows and columns are copied at the call.

  Tried in Chromium 158 under `style-src 'self'`: the styles apply, `beforeprint` and `afterprint` reach the window of the `iframe` alone, and no violation is reported.

- **D3. Styles by a constructed style sheet** (`adoptedStyleSheets`, made by the window of the `iframe`), which a policy without `'unsafe-inline'` allows. The width of each column and the indent of each level are rules in it too. Everything is built with DOM methods and `textContent`: no text of a cell is ever HTML.
- **D4. The document** has the `locale` of the table as `lang`, and `dir`, a heading with the title that names the table (`aria-labelledby`), and one `<table>`: `<thead>` with a `<th scope="col">` for each column, which browsers repeat, and a `<tbody>` for each outermost group and for the pinned rows. The label of an outermost group is a `<th scope="rowgroup">`; that of an inner one is a plain cell, as `rowgroup` would cover the inner groups after it too. The rules that matter:

  ```css
  :root { color-scheme: light; }
  body { margin: 0; font: 9pt/1.3 system-ui, sans-serif; color: #000; background: #fff; }
  table { width: 100%; border-collapse: collapse; }
  tr { break-inside: avoid; }
  th, td { padding: 2pt 4pt; border: 0.5pt solid #999; vertical-align: top; overflow-wrap: anywhere; white-space: pre-line; }
  .number { text-align: end; font-variant-numeric: tabular-nums; }
  td.number { white-space: pre; }
  ```

  No margin is set in `@page`: browsers write their page numbers in it.
- **D5. Widths** are the shares of the table's `width`s, over the whole sheet. The browser's automatic layout takes them as wishes: a column of numbers is never narrower than its longest number, which has only the line breaks of its own text, and text wraps, inside a word if it must. With many columns text is hard to read: the app picks them with `getTable({ columns })`, or asks for landscape.
- **D6. Cells** have the `text` of the table, as the user reads it on the screen, not `value`. A cell with a usable `value` that is a `number` or `bigint` is a number. The header has their alignment, but wraps as other text; it follows the first cell with a value in rows of kind `row` or `context`, as a group may have a count in a column of names. A missing cell is empty; extra ones are left out.
- **D7. Rows as they are open.** Rows in a closed group, or under a closed row of a tree, are left out: paper cannot open them, and the user closed them. This differs from the files of #290 on purpose, and the README and TSDoc say so. A footer of a closed group stays, as in D10 of #290. An app that wants all of them opens them in the table: `rows.map((row) => ({ ...row, isOpen: true }))`. The first cell is indented by the `level` of the table, so a footer is in line with the rows of its group, as on the screen; after ten levels the indent stays, to leave room for the text. Groups, footers and pinned rows are bold, `context` rows are as others. A group whose next printed row is inside it stays on its sheet (`break-after: avoid`).
- **D8. Which rows are in a closed one, and which are bold,** is decided once, in `core/export/outline.ts`, taken out of the writer of XLSX. It says for each row its level in the outline (one less for a footer) and whether it is in a closed one. Rows on a given level or deeper cannot close: 7 for XLSX, no limit for print. The XML attributes stay in `xlsx-sheet.ts`.
- **D9. Failure.** Without rows the headers are printed. The promise is rejected with an `Error` that starts with `wj-grid: `, and the `iframe` removed, for a table without columns (as after the grid is destroyed), in a browser without `print` or constructed style sheets, and when `print()` throws or no `beforeprint` comes within three seconds of it: a frame in a sandbox without `allow-modals` prints nothing and says nothing.
- **D10. The end.** The listeners are set before `print()`. There is no limit on the time to `afterprint`, as a dialog may stay open for minutes. The `iframe` is removed a minute after it, as `wjGridDownload` does with its URL: phones may still read it. A second call has an `iframe` of its own.

## Alternatives

- **The grid itself draws every row for print.** It would keep templates, but the rows are flex boxes at absolute offsets, which browsers do not break well, headers would not repeat, every scrolling box of the app around the grid would have to grow, and `beforeprint` leaves no time to draw thousands of rows. It would also touch the parts of the grid with the most rules.
- **The same table in the page, with `@media print` hiding the rest.** It prints the top page, which works in more browsers, but it must hide elements that are not ours, and the app's heights, overflow and inherited styles reach it. It is the fallback if a browser that matters does not print the `iframe`.
- **A function that gives the document for the app to print.** Each app would write the `iframe` and its end itself.
- **Only a README with a recipe.** Each app would write the same `iframe`, and trip on the same policy and dark theme.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Thousands of rows make a slow preview | measured in the PR; the README recommends the file for long lists |
| Safari and phones print the page and not the `iframe` | a person tries them before release; the README says what was tried, and to offer the XLSX of #290 elsewhere |
| Many columns: narrow text, or numbers wider than the sheet | D5; a table of 25 columns is among the checks |
| Headers do not repeat in some browsers | tried by a person; the README says where |
| Columns with only a `cell` template are not on paper, and one with a `field` too has its plain text | as in #290, the README says to give a `format` |

## Checks

- Specs of the document (`print-document.ts`): headers, order, levels, closed groups and rows with their footers, one closed on level 7 or deeper, widths, missing and extra cells, landscape only when asked, pinned rows, bold, numbers, direction, language, title, text that looks like HTML.
- Specs of the call (`print.ts`), with a `print` of their own on the window of the `iframe`: an event during it, a late one, none, one that throws, a table changed after the call, nothing left in the page, and focus where it was.
- In Chromium: the document saved with `page.pdf()` as a page of its own, in A4 and Letter, both ways, from a dark theme, and with 25 columns: headers on each sheet, no row cut, every open row once. A page with `style-src 'self'`: no violation.
- By a person before release: Safari, Firefox, a phone, the button's own dialog in Chrome, the tags of a PDF saved from it with a screen reader.

## Implementation Plan

One PR: `outline.ts` out of `xlsx-sheet.ts`; `print-document.ts`, which fills a given `Document` from a table; `print.ts`, with the `iframe` and its end; `public-api.ts`; specs; a "Print" button in the demo of the grouped rows with its texts; READMEs (`core/README.md` says there are only files, and that all else is pure), roadmap, API report. Closes the issue.
