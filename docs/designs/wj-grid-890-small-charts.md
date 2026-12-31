# wj-grid #890: small charts in cells

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm, two rounds)
- **Date:** 2026-12-31
- **Issue:** [#890](https://github.com/wojciechjablonski96/wj-grid/issues/890)
- **Builds on:** [#451 header descriptions](./wj-grid-451-group-header-customisation.md) and
  [#280 wrong values](./wj-grid-280-cell-validation.md) (the tooltip), [#290 export](./wj-grid-290-export.md),
  [#854 the default look](./wj-grid-854-default-look.md) (the accent), [#892 notes](./wj-grid-892-cell-notes.md) (the
  tooltip of a cell with a template)

Code paths are relative to `projects/wj-grid/src`.

## Overview

A row often has a series: the sales of twelve months, the visits of a week. As a list of numbers nobody reads it. A
small drawing in the cell shows at a glance whether it goes up or down, and rows can be compared.

`wj-grid-sparkline` is a component that the app puts in the template of a column. It draws the numbers of the row as a
line, an area or columns. `wjGridSparklineText` says the same in words, for copies, files and search.

```html
<ng-template #trend let-product="row">
  <wj-grid-sparkline [values]="product.sales" />
</ng-template>
```

```ts
protected readonly salesText = wjGridSparklineText(inject(WjGridIntl));

{ id: 'sales', header: 'Sales, 12 months', field: 'sales', cell: this.trend(), format: this.salesText }
```

## Terms

- **Series:** the numbers of one row, from the first to the last.
- **Blank:** a place of the series without a number: `null`, `undefined`, `NaN` or an infinite number.
- **Scale:** the two numbers at the bottom and at the top of the drawing, its ends.

## Goals

- A line, an area or columns from a list of numbers of the row.
- The colours are those of the grid, in light, dark and forced colours, without work in the app.
- Who does not see the drawing has the same trend in words: with a screen reader, in a copy, in a file.
- Scrolling stays smooth with such columns.
- An app without it pays at most 150 bytes gzip: one text, one variable and a few lines of the tooltip. The PR
  measures it on a built app.

## Non-Goals

- Reading the values one by one in the cell (D7).
- Axes, labels, a legend, more than one series in a cell, marks on single values.
- A chart of the marked cells, which is #891.
- Drawings in the Excel file and on the printed page. They have the words.
- Thinning out a series of thousands of numbers.

## Decisions

- **D1. A component for the template of the app, not an option of the column.** An option would bring the code of the
  drawing to every grid, or need a registration. A template is already how a cell shows more than a text, and the app
  can put a number beside the drawing. The component knows nothing of the grid, so it also works in a card, in the
  detail of a row and outside a grid.

  ```ts
  /** How a series is drawn. */
  export type WjGridSparklineType = 'line' | 'area' | 'columns';
  ```

  | Input    | Type                                                                         | Default              |
  | :------- | :--------------------------------------------------------------------------- | :------------------- |
  | `values` | a readonly list of `number`, `null` or `undefined`; or `null` or `undefined` | required             |
  | `type`   | `WjGridSparklineType`                                                        | `'line'`             |
  | `min`    | `number`, optional                                                           | from the series (D3) |
  | `max`    | `number`, optional                                                           | from the series (D3) |
  | `text`   | `string`, optional                                                           | the words of D5      |

- **D2. One SVG that stretches, with one path, two for an area.** Its view box is 100 by 100 with
  `preserveAspectRatio="none"`, and the line keeps its thickness (`vector-effect: non-scaling-stroke`). So the
  component never measures its cell: a resized column costs nothing, and there is no `ResizeObserver`. A canvas would
  have to be measured, and drawn again at each zoom and change of colours.
  - Each of the n places has 1/n of the width, and a number is drawn in the middle of its place, for every type. So a
    line and the columns of the same months match.
  - The SVG has `overflow: visible`: half of the line is over the edge at the lowest and the highest number.
- **D3. Each row has its own scale, unless the app gives `min` and `max`.** A trend is about the shape. To compare the
  rows the app gives all of them the same two numbers, which it can compute once; the grid would have to read every
  row at each change, and does not have them all when they come from a server. The scale is found in this order:
  1. An end that is not given, or not a finite number, is the lowest or the highest number of the series.
  2. If the low end is not under the high one, the ends that were given are dropped, and both are from the series.
  3. For an area and for columns the scale is widened to have zero in it, as their size is what people read.
  4. If both ends are still the same, they are zeros for an area and for columns, and the scale is from 0 to 1. For a
     line the number is at half the height.

  A number out of the scale is drawn at its edge.

- **D4. What is drawn in the special cases:**

  | The series        | Line               | Area                                  | Columns                        |
  | :---------------- | :----------------- | :------------------------------------ | :----------------------------- |
  | a blank           | a gap              | a gap                                 | an empty place                 |
  | one number alone  | a flat dash        | a flat dash, with the wash            | a column                       |
  | all numbers equal | flat, at its place | flat, at its place                    | equal columns                  |
  | negative numbers  | as the others      | the wash is between the line and zero | the column hangs from zero     |
  | a zero, or nearly | as the others      | as the others                         | a column of 1/20 of the height |
  | no number at all  | nothing            | nothing                               | nothing                        |
  - "Alone" is also a number between two blanks. Its dash is half as wide as its place.
  - Every number has a column of at least 1/20 of the height, on its own side of zero, so that it differs from a
    blank. A zero goes up, or down when nothing in the scale is over zero. Such a column may pass the edge by less
    than 1/20.
  - A blank keeps its place, so a month without data does not move the others. It is never drawn as zero, nor joined
    over: both would invent data.

- **D5. The words:** "12 values: first 3, last 18, lowest 2, highest 20". With blanks it is "10 of 12 values: first
  …". With one number it is "1 of 12 values: 3", and "3" in a series of one place. Without a number it is an empty
  text.
  - `wjGridSparklineText(intl, options?)` gives a function to use as the `format` of the column. Without it a copy, a
    CSV and the quick filter would have "3,5,8,…". The numbers are written in the locale of `WjGridIntl`, or by
    `options.format`, for money or a unit.
  - The component has `role="img"` and the words as its label. They are the ones of `wjGridSparklineText` without
    options. An app with other words gives the same function to both: `[text]="salesText(product.sales)"`.
  - What counts is the words, those of `text` too. When they are empty the component has no role and no label, and is
    hidden from assistive technology, as an image without a name is an error.
  - `intl` is a `WjGridSparklineIntl`, `{ texts(): WjGridTexts; locale(): string }`, which `WjGridIntl` is, so the
    function has no Angular in it.

  ```ts
  /** What is no list of numbers, as the blank of a cell, gives an empty text. */
  function wjGridSparklineText(
    intl: WjGridSparklineIntl,
    options?: WjGridSparklineTextOptions,
  ): (values: unknown) => string;

  export interface WjGridSparklineTextOptions {
    /** The text of one number; by default as the locale writes it. */
    readonly format?: (value: number) => string;
  }

  /** What the text `sparkline` of `WjGridTexts` gets: the numbers already written. */
  export interface WjGridSparklineSummary {
    /** How many numbers there are, and how many places. */
    readonly count: number;
    readonly places: number;
    readonly first: string;
    readonly last: string;
    readonly lowest: string;
    readonly highest: string;
  }

  // In WjGridTexts. Called when there is a number, but for a series of one place.
  sparkline: (summary: WjGridSparklineSummary) => string;
  ```

- **D6. The tooltip of the grid shows the words,** when the pointer rests on the cell and when it has the focus. Who
  sees the drawing wants its numbers too, and for a template the grid shows only a problem and a note. The tooltip
  takes the label of the first `wj-grid-sparkline` of the cell that has one as the text of the cell, before the
  problem and the note. So the words are in the page once.
  - It is so in the cells of data rows and pinned rows. In a card, in the detail of a row and in a full-width row the
    grid shows no tooltip for texts, and does not for these. There the docs put the last number beside the drawing.
  - As for a text that is cut off, a tooltip that is open keeps its words when the data changes.
- **D7. The values are not read one by one.** In a column 8 rem wide a month is 9 px, too small for a finger (WCAG
  2.5.8), and the arrows belong to the grid. The words have what the eye takes from the drawing. An app that needs
  each number shows them in the detail of the row (#287); the chart of #891 will have its own way to read them.
- **D8. Time goes with the writing.** From right to left the first number is at the right, as the columns of the grid
  and the months in a header are. The drawing is mirrored with `:dir(rtl)`; there is no text in it.
- **D9. One colour, `--wj-grid-sparkline-color`,** by default the accent. The default accent has 3:1 on every
  background of a row (WCAG 1.4.11), and a spec measures it; an app with a pale accent sets this variable. The wash of
  an area is the same colour at 15 %. Forced colours use `CanvasText`. Negative numbers have no colour of their own:
  they are under the zero. An app can set the variable on one drawing, but the words must say what that colour means.
  - The line is 0.09375 rem thick, 1.5 px, so it grows with the text, and has round joins. A column takes four fifths
    of its place.
  - The Material theme sets its variables also on a `wj-grid-sparkline` that is not in a grid.
- **D10. It is a block, as wide as its box and 1.25 rem high,** which fits every density, and in the middle of the
  line of its cell: `margin-block: max(0px, (1lh - 1.25rem) / 2)`, as in rows of fixed height the line of a cell is as
  high as its row. Elsewhere the margin is 0. Beside a text in a flex box it takes the rest (`flex: 1`), and under one
  it keeps its height, unless the app sets a greater `min-block-size`. It is at least 2 rem wide, what the narrowest
  column has left beside the icon of a problem.
  - "Fit to content" keeps the width of such a column, or widens it for the header: a drawing has no width of its own.
    An app that wants one sets `inline-size` on the component.
- **D11. Sorting, filters and totals are the app's.** A series has no order of its own. The docs give:
  - a `value` that is `null` without a number, so the grid puts such a row last, and a `compare` by the last number;
  - `quickFilter: false`, for who does not want "12" to find every row. The find of #882 still looks in the words;
  - an `aggregate` that adds the series up. A group row shows its total as text, by `aggregateFormat`, as for every
    template;
  - for new lists at each load, a `valueKey` that accepts a missing series, or changed cells would flash (#284)
    without a change.

### How it is built

- `core/logic/sparkline.ts` is pure: from the numbers, the type and the two ends to the text of the paths. It has the
  scale, the runs between blanks and the rounding to two decimals, so that the paths stay short.
- `core/model/wj-grid-sparkline.ts` has the public types.
- `core/logic/sparkline-text.ts` is pure: `wjGridSparklineText` and the default words. An `Intl.NumberFormat` is slow
  to make, so one is kept for the last locale, for all the components.
- `features/sparkline/` has the component. Its paths and its words are `computed`: a list that is the same object is
  not drawn again. It takes no port, and the grid does not import it.

## Alternatives

- **`sparkline: { type: 'line' }` on the column.** Shorter for the app. See D1.
- **The words from the component only.** The grid cannot ask a template that is not drawn, and a file has every row.
- **`text` required.** Then the label cannot differ from the file by mistake: with `options.format` and a forgotten
  `[text]` the file says "€ 3" and the label "3". But it would burden the simple case, and the cost is small.
- **A dot for a number alone.** One as thick as the line can hardly be seen, and a bigger one needs a path of its own.
- **A shared scale computed by the grid.** See D3.
- **The native `title` of SVG for the tooltip.** It does not come with the keyboard or a finger, and would be a second
  tooltip over that of a note.
- **A mark on the last number, or on the lowest and the highest.** It needs one more element for each cell. It can
  come later as an input, without breaking anything.

## Risks

| Risk                                                          | Mitigation                                                                  |
| :------------------------------------------------------------ | :-------------------------------------------------------------------------- |
| Many cells drawn while scrolling                              | one or two paths, no measuring; the PR compares with a template of one text |
| Rows with their own scale are compared by mistake             | the docs say it first, and the example shows `min` and `max`                |
| Going down the column with the keys opens a tooltip each time | as with texts that are cut off; Escape closes it                            |
| A language of an app has not the new text                     | TypeScript says it, as for each new text; the release notes too             |

## Implementation Plan

One PR.

| File                                                                                                | Change                            |
| :-------------------------------------------------------------------------------------------------- | :-------------------------------- |
| `core/logic/sparkline.ts`                                                                           | the paths (D2, D3, D4)            |
| `core/model/wj-grid-sparkline.ts`                                                                   | the types                         |
| `core/logic/sparkline-text.ts`                                                                      | the words (D5)                    |
| `core/i18n/sparkline-texts.ts`, `core/i18n/wj-grid-texts.ts`                                        | the text in English and Italian   |
| `features/sparkline/wj-grid-sparkline.{ts,html,scss}`                                               | the component                     |
| `core/styles/_tokens.scss`                                                                          | the colour (D9)                   |
| `projects/wj-grid/theme/material.scss`                                                              | the theme outside a grid (D9)     |
| `features/tooltip/cell-tooltip.ts`                                                                  | the words in the tooltip (D6)     |
| `public-api.ts`, the API report, the READMEs                                                        | the component, function and types |
| `wj-grid-docs`: a page "Small charts" under "Cells"; `wj-grid-examples`: `cell-charts`; the roadmap | docs and example                  |

Specs, test first.

- **Paths:** each line of the table of D4 for each type; one place, two places; each step of D3, with ends in the
  wrong order, equal and not finite; only zeros; numbers out of the scale; numbers as `1e-12` and `1e300`; an empty
  list, `null`.
- **Words:** each form of D5, in English and Italian; `format`; a value that is no list; one number among blanks; a
  locale that changes.
- **Component, on a real page:** the role and the label; none without words; the line whole at the edges; in the
  middle of the row in each density; a list that changes; a list changed in place, which is not seen; from right to
  left; the contrast on the backgrounds of a row; forced colours; the Material theme outside a grid.
- **In a grid:** the text in a copy, in `getTable()` and in the quick filter; the tooltip with the pointer and the
  focus, with a note and a problem too, and in a pinned row; "Fit to content" does not narrow the column;
  accessibility.

By hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark, right to left, the three densities, the
three engines.
