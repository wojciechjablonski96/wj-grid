# wj-grid #893: a PDF of the grid

- **Author:** Wojciech Jablonski
- **Status:** Accepted (egm, two rounds)
- **Date:** 2026-12-31
- **Issue:** [#893](https://github.com/wojciechjablonski96/wj-grid/issues/893)
- **Builds on:** [#290 export](./wj-grid-290-export.md), whose table (`getTable()`, `WjGridTable`) this writes, and [#291 print](./wj-grid-291-print.md), whose rules for paper it keeps

Code paths are relative to `projects/wj-grid/src`.

## Overview

An app makes a PDF of what a grid shows, to save it or to send it. A function writes the plain data of `getTable()`,
as those for Excel and CSV do:

```ts
protected async save(): Promise<void> {
  const file = await wjGridPdf(this.api()!.getTable(), { title: 'Visits of March' });
  wjGridDownload(file, 'visits.pdf');
}
```

Today a PDF comes only from the print dialog of the browser: a person has to choose it there, and the header, the
footer and the page numbers are those of the browser.

## Terms

- **Sheet:** a page of the PDF. "Page" alone is a page of the grid.
- **Room:** what a sheet has for the table: the sheet without its margins, the foot, and the title on the first one.
- **Band:** the columns that are together on one sheet, when they do not all fit.
- **Glyph:** the drawing of a character, or of several that are drawn as one.
- **Built-in font:** one of the 14 that every PDF reader has, so the file does not hold it. Helvetica and Helvetica
  Bold are two of them. With their usual encoding (WinAnsi) they have the characters of the languages of Western
  Europe.
- **Drawn font:** a font in the file whose glyphs the browser of the user has drawn (D6).
- **Tags:** the part of a PDF that says what is a table, a row, a header. Screen readers use it.

## Goals

- Every row the user has open is in the file, on sheets with a size and margins, with the header row on each, a title
  and page numbers.
- Text in any language the browser can draw, without a font from the app. It can be selected, searched and copied,
  with limits that come from the readers. A line of kind 5 in D5 is selected whole, and the reader of Firefox may copy
  its parts in another order, also those of an Egyptian date. The reader of Chromium takes the words of a drawn line
  in the wrong order when its direction is not that of the grid. The page of the docs says so.
- Each sheet is tagged as a table with headers.
- The same rows, order, alignment and bold as in the print (#291).
- It works under a strict Content Security Policy, with no request to the network.
- No cost for an app that does not import it, and no dependency.
- Time and size, measured in the PR on the reference machine for 5 000 rows of 10 columns: 1.5 s and 2 MB with texts
  of Western Europe, 3 s and 2 MB in the alphabets that D5 writes by letter, or by word with up to 1 000 different
  ones. Each 1 000 more words, or lines of kind 5, cost 0.8 s and 1 MB. Each different Egyptian date or Israeli price
  is such a line.

## Non-Goals

- Pictures and `cell` templates (from the issue), colours of cells (#884), small charts (#890), details and headers of
  column groups: they are not in the table of #290.
- Notes (#892). They are in the table, and the Excel file has them; on paper they would need a place of their own.
- A font of the app, a logo, texts of its own at the top or foot of each sheet. Each can be added later as an option.
- The standards PDF/A and PDF/UA: both want every font in the file, and Helvetica is not.
- Texts from top to bottom.
- A button in the grid: the app has it, as for the other files.

## Decisions

### The function

- **D1. `wjGridPdf(table, options?): Promise<Blob>`**, of type `application/pdf`, in `core/export/pdf.ts`. It knows
  only `WjGridTable`, so the app can change the table first.

  ```ts
  interface WjGridPdfOptions {
    readonly title?: string; // above the table on the first sheet, and the title of the document
    readonly paper?: 'a4' | 'letter' | WjGridPaper; // 'a4' by default
    readonly landscape?: boolean; // the longer side of the paper is its width
    readonly margin?: number; // in mm, on each side: 12 by default
  }

  /** In mm. */
  interface WjGridPaper {
    readonly width: number;
    readonly height: number;
  }
  ```

  `title` and `landscape` are those of `wjGridPrint`. The size is not guessed from the locale: `en` is the default of
  the grid and says nothing of the country. Without a title, or with an empty one, the file has none: the title of the
  page of the app, which the print takes, has no place in a file that is sent.

  Rows and columns are copied at the call, as the file is written in steps. The same table and options give the same
  file in the same browser: it has no date.

### Rows and columns

- **D2. Rows as in the print** (#291, D6 and D7): the `text` of each cell, rows in closed groups left out, the first
  cell indented by its level down to the tenth, groups, footers and pinned rows in bold, numbers at the end of the
  line. A header is aligned as its column, by the first value of its rows, or of its groups in a pivot. What both
  writers decide moves out of `print-document.ts`: `isNumber` and `hasNumbers` with its choice of rows into
  `usable-value.ts`; `isOutermostGroup`, `holdsNext` and the deepest level into `outline.ts`.

- **D3. Widths.** All is measured at full size, where text is 9 pt and 1 rem of `width` is 10 pt. Only rows that are
  written count, bold ones in bold. The **natural width** of a column is the largest of its `width`, its longest
  number with the spaces at the sides, and 30 pt; in the first column the last two have also the deepest indent in
  use. A number here is any cell whose value is one. A `width` that is not above 0 counts as 0. **Inner width** is
  what the sheet has between its margins.

  1. If all natural widths fit the inner width, they grow in proportion, as in the print.
  2. If they fit when drawn at two thirds of the size or more, all of the table is drawn smaller: text, widths, spaces
     and lines.
  3. Otherwise each is limited: the first column to half of the inner width, the others to what it leaves; a column
     alone has the whole. Then 1 and 2 are tried again.
  4. Otherwise the table is cut in bands, at full size. Each starts with the first column, which has the names and the
     labels of groups, and takes the next columns in order as long as they fit, but one at least. Bands do not grow.

  To fit is meant within 0.01 pt, or a rounding error could send the last digit of a number to a second line. The
  indent is cut where less than 22 pt would be left for text.

  After the rows of a sheet come the same rows with the next band, and then the next rows. So a row, and the header,
  has one height in all bands: that of its cell with most lines.

  A PDF to read on a screen need not have the size of a paper: with `paper: { width: 600, height: 300 }` more columns
  fit.

- **D4. Sheets.** Rows fill the room of a sheet from the top. Heights are compared with an **empty sheet**, for the
  whole file: the room of a sheet without the title, less the header where that repeats.

  - The header is on every sheet. If it is higher than half of the room of a sheet without the title, it is there
    once, in each band, and is cut as a row is.
  - A row that fits an empty sheet is not cut. If what is left is too little, also under the title, it goes to the
    next sheet.
  - A row higher than an empty sheet starts on the current one if that has no row yet and one line fits, otherwise on
    the next. It is cut between lines, at the same line in all columns and bands.
  - Labels of groups stay with the first row after them, if together they fit an empty sheet. If not, they are placed
    as other rows.
  - The title goes on in more lines, and on the next sheet if it is that long. Where it leaves no space for the header
    and what follows, it is alone.
  - Every sheet after the title takes at least one line of the header or of a row, so the work always ends.

### Texts

- **D5. How a text becomes lines.** First its line breaks part it in paragraphs (`CR LF`, `CR`, `LF`, `U+2028`,
  `U+2029`). Then, in each:

  - `U+200B`, `U+FEFF`, soft hyphens and control characters that are no space are dropped, and half a surrogate pair
    becomes `U+FFFD`. Then each run of white space becomes one space, none at the ends; no-break spaces stay.
  - Its direction is that of its first letter or mark of direction (`U+200E`, `U+200F`, `U+061C`), as in the print.
    What is inside an isolate does not count. Without any it is from left to right, as with "3 / 12" or "−5". All its
    lines keep it.
  - It wraps at spaces, between two words with nothing in between, as `Intl.Segmenter` finds them in Chinese, Japanese
    or Thai, and after their closing signs, such as "。". A word, or a number, that is longer than a line starts on a
    line of its own and is cut between two graphemes (a letter with its marks). A line has at least one, even a wider
    one.

  A cell has at least one line. No line is wider than 3 800 pt, as a canvas has at most 32 767 pixels in Firefox.

  The charts (#891) keep their own `wrapText`, which knows only spaces, and their own rule for the direction, which
  looks at letters only: with this one some of their labels would change side.

  Each line is of the first kind that suits it:

  | Line                                                                                                                                                                                        | How it is written                                                                   |
  | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------- |
  | **1.** from left to right, all characters in WinAnsi                                                                                                                                        | Helvetica                                                                           |
  | **2.** from left to right, only letters that stand alone: Latin, Greek, Cyrillic, Armenian, Georgian, Ethiopic, Thai, Lao, Chinese, Japanese, Korean, with digits and signs of any alphabet | drawn font, by grapheme                                                             |
  | **3.** from left to right, with a letter that joins or changes place, as in Hindi                                                                                                           | drawn font, by word                                                                 |
  | **4.** only letters from right to left, their marks and spaces                                                                                                                              | drawn font, placed from the right: by grapheme if all are Hebrew, otherwise by word |
  | **5.** any other                                                                                                                                                                            | drawn font, the whole line as one glyph                                             |

  The last kind has the lines whose order is not simple: letters from right to left with digits, signs or other
  alphabets, and any line in a paragraph from right to left that is not of kind 4. Three things put a line there
  before kinds 1 to 4 are asked, even if it has no such letter:

  - the marks `U+200F` and `U+061C`, which `Intl` writes in Arabic dates and negative numbers and in Hebrew prices;
  - embeddings and isolates (`U+202A` to `U+202E`, `U+2066` to `U+2069`);
  - Arabic digits (`U+0660` to `U+0669`) with anything but `. , : / ٫ ٬` between or beside them: browsers swap the two
    years of "٢٠٢٥ - ٢٠٢٦".

  A word of kinds 3 and 4 with more than 256 units, as in Khmer, which has no spaces, also puts its line there: D6
  says why. `U+200C` and `U+200D`, which everyday Persian has, count as marks of a letter. `U+200E` is dropped in
  kinds 1 to 3.

  The browser alone puts such a line in order, so it is right by construction. But in a paragraph it also looks at the
  lines around it: in "الفترة من 10-20" the Arabic letters turn the two numbers, also on the next line. So a line that
  starts or ends with digits or signs gets a mark for the letters around it, where these change its order (`U+200E`,
  `U+200F` or `U+061C`), and keeps it when it is copied. Three cases are left out, and may have a sign on the wrong side
  of the line: a broken paragraph with embeddings or isolates, a line that starts with a sign after one that ends with
  Arabic digits, and a pair of brackets that opens on one line and closes on another.

  In Helvetica the narrow no-break space of French numbers is written as a no-break one. The minus sign of Swedish
  ones (`U+2212`) gets a code of its own: WinAnsi has none for it, but every reader has the glyph.

- **D6. The drawn font.** The browser draws each glyph once, on a canvas that is not in the page, in Helvetica, Arial
  or its default font for that alphabet. The black and white picture goes in the file as a glyph of a font (Type 3,
  which is made of drawings), with the characters it stands for (`ToUnicode`), so it is still text.

  - It is drawn 75 pixels high, which is 600 dots per inch at 9 pt, as a laser printer has. Enlarged many times on a
    screen it shows steps; Helvetica does not.
  - A pixel is black if it is at least half opaque. An emoji is asked in its plain form (`U+FE0E`), as the file has no
    colours; without one it comes out as a dark shape. When copied, it is the original.
  - The canvas is as wide as the text at least: Firefox gives a box that is too narrow for a line that mixes
    directions.
  - To know its width a text is only measured. It is drawn when it is written on a sheet.
  - `ToUnicode` has the characters of a glyph in their order on the screen, as readers expect it and turn it. The
    glyph is split in runs: letters from right to left with the spaces and signs between them, and the rest. Runs from
    right to left are turned by code point. In a paragraph from right to left the runs also go last to first. A line
    without letters from right to left is not turned at all. Brackets keep their character. This is simpler than the
    rules of a browser. It has 256 units at most.
  - A line of kind 5 has also its exact text in reading order (`ActualText`), of any length. Kinds 1 to 4 do not: two
    of four readers turn it once more.

- **D7. Nothing is missing in silence.** What the browser cannot draw has its box in the place, as on the screen, and
  the right character when it is copied. Some browsers give false pixels to protect their users, as Firefox does with
  `resistFingerprinting`. So the first time a file needs a drawn font, a known drawing, with its edges on whole
  pixels, is read back and made black and white as a glyph is. The promise is rejected if that picture is not the
  same. A browser that only changes the lowest bits passes, as its glyphs are right.

### The file

- **D8. PDF 1.7**, with a writer of our own. Each sheet is a stream of drawing commands. Each glyph is a picture of
  one bit for each point (`ImageMask`), an object of its own that the resources of its font name. A drawn font has at
  most 255 glyphs, and a `FontDescriptor`, which tags ask for. It also has an empty "m", from whose width Poppler and
  Xpdf take the size of such a font: without it they take a whole line for a letter, and mix the lines. All other
  objects, one or more for each cell because of the tags, are packed by 500 in object streams. Texts are written as
  hexadecimal codes, so nothing in a cell can be read as a command.

  The browser compresses the streams with `CompressionStream('deflate')`, written and read directly. `zip.ts` goes
  through a `Response`, which is right for a few large parts, but in WebKit takes 15 ms for each: 4.6 s for 300
  glyphs, against 0.03 s.

- **D9. Tags, always.** The title is a heading (`H1`). Then **each sheet has a `Table` of its own**, with `THead` and
  `TBody`: headers are `TH` with the scope `Column`, the label of an outermost group is a `TH` with the scope `Row`,
  all else is `TD`. The header and the first column are real cells wherever they come again. Lines, greys and page
  numbers are artifacts, which screen readers skip.

  `THead` and `TBody` are there only when the sheet has such rows, and a sheet with the title alone has no `Table`. A
  part of a cut row is a `TR` with all cells of its band, also the empty ones. A title over two sheets is one `H1`,
  which names the sheet of each part.

  One table over all sheets is more usual, and was tried. In the reader of Firefox every sheet then has the cells of
  all: 55 000 for 5 000 rows, 0.15 s each time, nearly all empty; and from the second sheet on no header is among its
  texts.

  The document has the `locale` of the table as its language, its title in the title bar if it has one, and `R2L` as
  its direction with `isRtl`.

- **D10. The look** is black on white, whatever the theme.

  | What   | Size                                                         |
  | :----- | :----------------------------------------------------------- |
  | text   | 9 pt, lines of 11.7 pt                                       |
  | cell   | 2 pt above and below, 4 pt at the sides, 8 pt for each level |
  | header | bold, on grey `#f0f2f5`, a line of 0.8 pt `#999` under it    |
  | rows   | a line of 0.5 pt `#d0d0d0` under each, none between columns  |
  | title  | bold 14 pt, lines of 18.2 pt, 8 pt under it                  |
  | foot   | 9 pt, in the last 16 pt inside the margin, in the middle     |

  The title and the foot are never drawn smaller. The foot is "3 / 12", the number of the sheet and of all sheets, in
  the digits of the `locale` and without separators. It has no words, so nothing needs a translation. It is a line as
  any other (D5), so "3 / 12" is the same with `isRtl`, and in Arabic digits it has the order that the browser gives
  it.

  The height of a row is 4 pt, plus 11.7 pt for each line of text, plus 0.5 pt for the line under it, which is 0.8 pt
  in the header. Each part of a cut row has its own spaces and line.

- **D11. Right to left.** With `isRtl` the first column is at the right, and texts and numbers change side, as on the
  screen. The bands follow in the same order. The side of a text, and of the title, depends only on `isRtl` and on
  being a number, never on its own direction.

- **D12. Failure.** All errors of ours start with `wj-grid: `. The promise is rejected with

  - an `Error` for a table without columns, and for a browser that gives false pixels (D7);
  - a `RangeError` when a size is not a number, a margin is below 0, a side of the paper is over 5 080 mm (readers
    take no more), or less than 50 mm are left between the margins, across or down;
  - a `RangeError` when the file would pass 4 194 304 objects, the most that the reader of Chromium takes, or 4 GiB.

  A table without rows gives a sheet with the headers. Every browser that the grid supports has `CompressionStream`
  and `Intl.Segmenter`.

- **D13. The page stays alive.** All lines are laid out first, as the first sheet says how many there are. Then sheets
  are written one by one. Both wait for the next task whenever 50 ms have passed, with a `MessageChannel`: a timer
  waits a second in a tab that is not in front.

### Owners

- **D14.** All in `core/export/`, without Angular. The grid imports none of it.

  | File                  | What it has                                                     |
  | :-------------------- | :-------------------------------------------------------------- |
  | `pdf.ts`              | the public function, its options, the order of the steps        |
  | `pdf-paper.ts`        | the paper in points, and its errors (D12)                       |
  | `pdf-rows.ts`         | the rows as copied at the call, without closed groups           |
  | `pdf-columns.ts`      | natural widths, scale, bands (D3)                               |
  | `pdf-lines.ts`        | paragraphs, their direction, wrapping (D5)                      |
  | `pdf-sheets.ts`       | which rows, or lines of a row, are on which sheet (D4)          |
  | `pdf-page.ts`         | the drawing commands of a sheet (D10, D11)                      |
  | `pdf-tags.ts`         | the tree of the tags (D9)                                       |
  | `pdf-fonts.ts`        | the widths of Helvetica, and which font a line gets (D5)        |
  | `pdf-direction.ts`    | which characters go from right to left (D5)                     |
  | `pdf-line-context.ts` | the marks of a line for the letters around it (D5)              |
  | `pdf-line-kinds.ts`   | how a line that Helvetica cannot write is cut in glyphs (D5)    |
  | `pdf-drawn-font.ts`   | the fonts of the glyphs drawn by the browser (D6)               |
  | `pdf-glyph-canvas.ts` | the canvas that measures and draws them, and its check (D6, D7) |
  | `pdf-screen-order.ts` | the characters of a glyph as they are seen (D6)                 |
  | `pdf-file.ts`         | objects, streams and the table of their places (D8)             |
  | `pause.ts`            | when the page gets its turn (D13)                               |

  Three meet in every sheet:

  - `pdf-file.ts` gives the numbers of objects. One can be asked for before its content is there, as sheets come
    before the fonts and tags they name.
  - `pdf-fonts.ts` says how wide a line is and gives the commands that show it. It remembers the glyphs it used, and
    writes them after the last sheet.
  - `pdf-tags.ts` counts the marks of a sheet. The page asks it for one before each cell, and closes the table of the
    sheet at its end.

  `pdf-columns.ts`, `pdf-lines.ts` and `pdf-sheets.ts` get the width of a line as a function, so their specs need no
  browser font: `(line: { text: string; isRtl: boolean }, isBold: boolean) => number`, in pt at 9 pt.

## What was tried

A prototype wrote files in Chromium, Firefox and WebKit. Four engines read them: those of Firefox (pdf.js) and
Chromium (PDFium), MuPDF and Xpdf.

| Table, written in Chromium                                   | Time                             | File               | Glyphs |
| :----------------------------------------------------------- | :------------------------------- | :----------------- | :----- |
| 5 000 rows of 10 columns, Western Europe                     | 0.6 s                            | 1.4 MB, 199 sheets | none   |
| the same with Polish names                                   | 2.5 s, before any care for speed | 1.4 MB             | 16     |
| 1 000 rows with 5 columns of Arabic names, or of Hebrew ones | 0.1 s, 0.4 s                     | 0.3 MB             | 21, 15 |
| 1 000 rows with 5 000 different lines of Arabic and digits   | 2.6 s                            | 5 MB               | 5 000  |
| 1 000 rows with 1 000 different Arabic words                 | 1.1 s                            | 1 MB               | 1 000  |
| 1 000 rows with 5 000 different Hindi words                  | 3.4 s                            | 3.5 MB             | 5 000  |

- All lines look the same from the three browsers, in the weight of Helvetica beside them, after two repairs that are
  now in D6.
- pdf.js, MuPDF and Xpdf give back letters and words from right to left in the right order. PDFium orders the words by
  the direction of the document: they are right with `isRtl`, and swapped without. A drawn line from left to right is
  the other way round, so in a grid with `isRtl` the words of a Polish line are swapped. Writing the words in reading
  order did not help it, and lost the spaces in pdf.js.
- For lines that are one glyph PDFium and MuPDF give the text back as it was. pdf.js does not read `ActualText`, and
  may give the parts in the order of the screen. Xpdf keeps at most 8 characters of a glyph without it.

The code of the library was tried once more (2026-12-31), also with Poppler:

- pdf.js, PDFium and MuPDF read all kinds of lines as above. Poppler and Xpdf keep the rows and the order of the
  words, but turn the letters from right to left of a line of kind 5, and Xpdf with `-layout` those of an Arabic word.
- 5 000 rows of 10 columns take 0.2 s in Chromium and 0.3 s in Firefox and WebKit. With two Polish, Arabic or Hindi
  words in 6 columns, of 1 000 different ones, 0.5 to 1.0 s, and 1.8 MB or 2.3 MB.

## Alternatives

- **A font that the app gives.** It is the usual way: crisp at any size, and the font of the app. But an Italian app
  with one Polish customer would have to know it, find a font and send it to each browser: 300 kB for European
  alphabets, 5 MB and more for Chinese. We would read TrueType files, and still could not write Arabic or Hindi, whose
  letters need rules that are in the font and a large library to follow them. It can come later as an option, for the
  look, with D6 for what the font lacks.
- **Refuse characters that Helvetica has not.** One name would leave all users without a file.
- **Each sheet as a picture.** Simple, but nothing can be selected or read by a screen reader, and files are large.
- **Every line from right to left by words.** The order of words, numbers and brackets in a mixed line has long rules.
  The browser tells it only for text that is in the page, one word at a time.
- **Leave it to the app, with a recipe for a library.** The usual ones are over 100 kB compressed, need a font for
  each alphabet too, and every app would write again the groups, the bands and the alignment.
- **Print to PDF alone (#291).** It stays the way for one person who wants paper. An app cannot use it to send a file.
- **Columns that do not fit left out, or as narrow as needed.** The first loses data in silence, the second makes a
  column of single letters.
- **All rows of the first band, then all of the second.** Whoever reads one row would look for it a hundred sheets
  later.

## Risks

| Risk                                                                                                  | Mitigation                                                                                                                                                                                 |
| :---------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thousands of different words in Arabic or Hindi, or of lines of kind 5: 0.8 s and 1 MB for each 1 000 | measured in the PR; the page of the docs says so and offers the Excel file from about 5 000 on                                                                                             |
| A reader that was not tried shows or copies a drawn font worse                                        | four engines that share no code agree; such fonts are as old as PDF, and common in older scientific papers. A person opens a file in Acrobat and in Preview before the release that has it |
| The file is not valid in a way that tolerant readers hide                                             | specs check with a small reader of our own that every object is where the table of places says, and read all with pdf.js; one file goes through `qpdf --check` by hand                     |
| Many tables where a person expects one                                                                | each has its headers, and the foot says which sheet it is                                                                                                                                  |
| Many tags make large files                                                                            | 50 000 cells: 55 000 objects, packed in less than 1 MB                                                                                                                                     |

## Checks

- Specs with a measure of their own: each case of D3 and D4, with a first column wider than half, a column alone, a
  high header, a row and labels higher than a sheet, a title that fills a sheet, a first row that fits only a later
  sheet, one line for each sheet, a paper of 60 mm with margins of 5; D5 with breaks, spaces, invisible characters,
  Chinese, Thai, a full stop; an `ar-EG` date, a `he-IL` price, "٢٠٢٥ - ٢٠٢٦", Persian with `U+200C`.
- Specs that read the file with **pdf.js, a development dependency**: texts and their order for each line of the table
  in D5, also with less than a third of its letters from right to left, and with brackets; tags with scopes on the
  first and the last sheet, on one with the title alone and with a part of a row; artifacts not among them; language,
  title or none, size of the paper, number of sheets; brackets and backslashes in texts; a table without rows; right
  to left.
- Specs of the drawn font: a glyph is drawn once, wrapping draws none, more than 256 of them, an emoji, false pixels,
  pixels with a noise of one bit.
- One table given to this and to the print: the same rows, sides and bold.
- A page with a strict policy writes a file with Polish and Arabic: no violation and no request.
- The CI runs the specs in Firefox, WebKit and with Angular 21 too, so pdf.js goes also in
  `tools/angular-21/package.json`.
- The size of the library alone and with `wjGridPdf`, in the PR. It adds 10.9 kB compressed to an app that imports it,
  more than the 9 kB first aimed at, mostly for the order of the characters (D5, D6), and nothing to any other app.
- By eye, drawn by pdf.js, PDFium and MuPDF: the example, 25 columns, right to left, all kinds of lines.

## Implementation Plan

1. **PR 1, not public:** `wjGridPdf` from end to end for texts of WinAnsi: rows, widths, bands, sheets, tags, errors;
   what moves out of `print-document.ts`; an `Error` for a line that is not of kind 1 and for `isRtl`, until the next
   step; pdf.js among the development dependencies. First measures.
2. **PR 2:** the other kinds of line, the drawn font with the check of D7, right to left. Then public: `wjGridPdf`,
   `WjGridPdfOptions` and `WjGridPaper` in `public-api.ts`, the API report, the README of the sources, all measures.
3. **PR 3:** the page "PDF" under "Out of the grid" with the live example `export-pdf`, links from "Excel and CSV" and
   "Print", both READMEs of the package, the roadmap and the list in the template for new issues. Closes the issue.
