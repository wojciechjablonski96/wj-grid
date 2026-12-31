# wj-grid #891: a chart of the marked cells

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-31
- **Issue:** [#891](https://github.com/wojciechjablonski96/wj-grid/issues/891)
- **Builds on:** [#276 cell selection](./wj-grid-276-cell-selection.md), [#278 the menu of a cell](./wj-grid-278-context-menu.md), [#292 the status bar](./wj-grid-292-side-panel.md) (a sibling that reads the marked cells), [#888 pivot](./wj-grid-888-pivot.md), [#890 small charts](./wj-grid-890-small-charts.md), [#892 notes](./wj-grid-892-cell-notes.md) (a sibling with items in the menu)

Code paths are relative to `projects/wj-grid/src`.

## Overview

People mark cells and want to see them as a chart. Today they copy them to a spreadsheet. `wj-grid-chart` is a
component that the app puts near the grid. It draws the marked cells as columns, bars, lines or a pie, and follows
them.

```html
<wj-grid #grid cellSelection cellMenu [rows]="cities()" [columns]="columns" [rowId]="cityId" />
<wj-grid-chart [for]="grid" />
```

It takes no room until the user chooses "Chart of these cells" in the menu of the cells.

## Terms

- **Place:** one position on the axis of the names: a city, a month.
- **Series:** the numbers drawn in one colour, one for each place.
- **Band:** the length that one place has on its axis.
- **Group:** a row that the grid makes for rows with the same value (#285). The rows of a pivot are groups too.
- **The chart's cells:** the cells it draws. The chart _takes_ them from the mark, and keeps them after the user stops
  marking (D4).

## Goals

- From the menu of the marked cells, a chart of them, in four kinds.
- It follows the cells when their values change, and when others are marked.
- The same data as a table, for who cannot see the chart or wants the numbers.
- A picture of it, as a PNG file.
- It works on a pivot and on closed groups, where a chart is wanted most.
- An app without the component pays little: about 1.2 kB gzip, measured, for the port and the reading of the cells.
  The goal was 1 kB. The texts and the warnings are with the component for that reason.

## Non-Goals

- Stacked columns, areas, points, two axes, an axis of time, zoom, a trend line.
- Editing the colours, the title or the axes by the user.
- Keeping a chart in the state of the grid (#291), or several charts of one grid.
- A chart in the Excel file.
- A window over the grid, that one moves and resizes.
- Another chart library inside. For cells of rows an app that has one can use `cellRangeChange`, today. It says
  nothing of groups, and so of a pivot.

## Decisions

### The component

- **D1. The library draws, in SVG, and has no interface for the chart library of the app.** Four kinds are little
  code, and an app gets a chart with one tag. An interface would ask every app to write an adapter.

- **D2. A component of its own, sibling of the grid,** as the status bar. Who does not import it does not have its
  code. The grid has only a port: the marked cells, how to read them, and a place for the item of the menu.

  | Input      | Type                                                                  | Default                     |
  | :--------- | :-------------------------------------------------------------------- | :-------------------------- |
  | `for`      | a template reference to a `wj-grid`                                   | required                    |
  | `open`     | `boolean`, two-way                                                    | `false`                     |
  | `type`     | `WjGridChartType`: `'columns' \| 'bars' \| 'lines' \| 'pie'`, two-way | `'columns'`                 |
  | `label`    | `string`                                                              | "Chart of the marked cells" |
  | `fileName` | `string`, without the ending                                          | `'chart'`                   |

- **D3. It is shown where the app puts it, under the grid or beside it.** While it is closed it is `display: none`. A
  window over the grid would cover the cells that one is marking, and need moving and resizing by mouse, finger and
  keyboard.
  - The item "Chart of these cells" comes after the commands on cells and before those that move the row, with an icon
    `chart` of its own. It is there when the menu is about two cells or more, those of a row number included. Only
    cells of columns with data count, and only those of rows and groups: a group and its footer are one row. An app
    without the menu binds `open` to a button.
  - From the menu the focus goes to the chart after the next render, as it is not visible before. The browser scrolls
    it into view. The chart is a `role="group"` with `tabindex="-1"` and the name of `label`. It is no landmark, as no
    sibling of the grid is one (#292, D8). When the app opens it, the focus stays.
  - Escape in the chart, or its button "Close", closes it. If the focus was in it when it closes, whoever closed it,
    `focusCell()` gives the focus back to the grid.
  - With the chart open the item is still there: it takes the focus to the chart.
  - An app that wants a window puts the component in a dialog of its own, and then looks after opening it and the
    focus.

- **D4. It keeps its cells when the mark goes.** A press on another cell ends the range, and so do an edit, a sort and
  a filter. The chart must stay then, as the edit is what one wants to see in it. It remembers the keys of the rows
  and groups, and the ids of the columns.

  | When                                                | The chart                                                                                           |
  | :-------------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
  | two cells or more are marked, and it is open        | takes them, 100 ms after the last change of the mark, as a drag changes it often                    |
  | it opens                                            | takes the marked cells at once                                                                      |
  | the mark goes                                       | keeps its cells                                                                                     |
  | it closes                                           | forgets its cells; opened again without a mark, it is empty                                         |
  | the rows, the groups, the columns or a value change | reads its cells again 100 ms after the first change, and at most twice a second while changes go on |
  | another `for`                                       | forgets its cells, and stays open or closed                                                         |
  | the grid is destroyed                               | is empty                                                                                            |
  | another chart has the grid already                  | stays empty, and a warning says so in development; so does a `for` that is not a grid               |
  - **One rule says which of its rows it shows: those that the grid has now, after the filters.** A row that is
    deleted, filtered out, or of a server's page that is not loaded, leaves the chart, and comes back with it. "8 of
    12 rows are not in the grid now." A group follows the same rule, as the grid makes groups of the rows after the
    filters: with another `groupBy` or another pivot, those that are no more leave. The parent of a filtered tree that
    is shown for its children is there.
  - **What is only out of sight stays:** rows on another page of the grid itself or in a closed group, columns that
    are hidden, and those of a closed column group. A window made narrower may hide columns, and the chart must not
    lose series by it. Only a column that the grid no longer has leaves. "1 of 4 columns is not in the grid now."
  - The order is that of the grid when the cells were taken. A sort does not move them; marking again does.
  - Following an edit needs `rowId`, as every key does: without it, a row that is replaced is another row.
  - When nothing is left, or nothing was marked, it says "Mark cells with numbers to see them here."

### From cells to a chart

- **D5. What the chart is made of is decided once, when it takes its cells:** which rows, columns and names it uses,
  which way round, and the colour of each series. After that only the values and the texts change, those of the names
  too. Else an edit to "n/a" would throw out a column, and a deleted row would turn the axes round and give other
  colours to the rest. A value that is no number any more is a blank. Of more than six series the first six are
  drawn; once all of them have left the grid, the next six that has one left. The steps, in this order:
  1. **The rows.** Of the marked rows, those of the app and the groups. The footer of a group is that group. Gaps and
     rows drawn whole are left out by the grid: they have no key.
  2. **Nothing counts twice.** A group is left out when one of its rows, or of the groups in it, is among the marked
     ones. So an open group gives its rows and the closed one next to it gives its total. In the same way, a column of
     a pivot that is the total of others, or of other totals, is left out when one of those is marked. "Totals are
     left out, as their parts are here."
  3. **The names** (D6) **and the series** (D7).
  4. **Which way round** (D8), and then the first six series. "6 of 9 series are shown."
  - The rows of a tree (#286) are all drawn, parents and children: a parent has values of its own, and the grid does
    not know if they are a sum. The docs say so.
  - A pivot without row fields has one row, which is a total at the bottom and cannot be marked. So it has no chart.
    The docs say this too.

- **D6. Names are those that the grid draws.**
  - A row has the text of the first shown `rowHeader` column, marked or not. Without one, that of the first marked
    column that has texts and no numbers. Without that, "1", "2", "3". A blank name is its number too.
  - A group has its value, and a column its header, with the names of the groups around it before them: "2025, Q1".
    The parts at the front that all these names share are left out, but never the last part. So the quarters of one
    year are "Q1", "Q2", and those of two years have the year, and so does the total of a closed year beside them.
    What was left out is written once: before the legend, in the label of the drawing and in the picture.
  - Two series with the same name get a number: "Rossi (1)", "Rossi (2)". So do two parts of a pie.

- **D7. A series is a marked column that has numbers:** at least one value is a number or a `bigint`, and every other
  is blank. The column of the names is never one. The rest is left out: a column of texts between two of numbers is
  nothing one could draw.
  - The values of a row are those of `value`, as for the totals of the status bar. Those of a group are its totals,
    wherever the grid shows them: on the group row, on its footer, or, for an open group, nowhere. Without an
    `aggregate` they are blank.
  - A formula that is wrong, a number that is not finite and a cell covered by one that spans columns (#288) are
    blank. Cells that are joined over rows keep their value. The status bar has no totals at all with a wrong formula,
    as a sum would look right and not be. Here a gap shows where the number is missing. A pie would hide it (D9).
  - A column of years, or of codes that are numbers, would be drawn as a series. The app makes it the `rowHeader`, or
    gives it a `value` that is a text.

- **D8. The longer side is on the axis.** With as many rows as columns of numbers, or more, the rows are the places
  and each column is a series. Else it is the other way round: one city with twelve months is one line, not twelve
  lines of one point. The button "Swap rows and columns" chooses the other way, until other cells are taken: these may
  need the first way again.

### The drawing

- **D9. The four kinds.**
  - **Columns** and **bars** have zero in their scale. The series of a place are side by side.
  - **Lines** show the change, so zero is in their scale only when the numbers are on both sides of it, or the nearest
    to it is less than half of the farthest. A blank is a gap, as in a small chart, and a number alone between blanks
    is its marker (D12).
  - **A pie** has the parts of one series, from the top, clockwise, in the order of the places. It shows all of them
    up to six; of more, the five largest and the sum of the others as "Other". A blank is no part. It is drawn of all
    the places that the grid has now, never only of the first that fit, or not at all. The reason is then in its
    place, and the first of these that is true: more than one series is there; a wrong formula; a negative number;
    nothing over zero.

- **D10. The scale is of what is drawn, and one for all the series.** Its ends are round numbers: steps of 1, 2 or 5
  times a power of ten, about one every 3 rem.
  - When all the numbers are the same, it goes from zero to that number. When all are zero, from 0 to 1.
  - The axis writes numbers short, in the locale of the grid, with as many digits as it takes to write each label
    exactly: "950K", "1M", "1.05M", never twice "1M". From 10<sup>15</sup> on, and for steps under 10<sup>-6</sup>, it
    writes them as "1E18", as the short form has no word for them. It does not use the `format` of a column, which
    wants a row: an axis of parts of one says 0.25 where the cells say 25 %.
  - Two columns as prices and pieces do not fit one chart: people mark one of the two.
  - A `bigint` becomes a number here. The legend and the table have the text of its cell.

- **D11. What does not fit is said, not squeezed.** The first places that fit are drawn, and a sentence has the count:
  "The first 40 of 300 are shown." Drawing every tenth would hide a peak without a word.

  | Kind    | The least room of a place                                  | At most                                   |
  | :------ | :--------------------------------------------------------- | :---------------------------------------- |
  | Columns | 3 px for each series, 2 px between them, and a gap of 4 px | what the width holds                      |
  | Lines   | 1 px                                                       | what the width holds                      |
  | Bars    | one line of text, or that of columns if it is more         | 50 places; the box of the drawing scrolls |
  | Table   | a row                                                      | 1,000 places                              |
  - Under columns and lines, a name wider than its band is written at every second, third … place. Names are cut at 8
    rem; for bars, which have them at the side, at two fifths of the width. A name of several parts loses the first
    ones: "… Q1".

- **D12. Colours are six variables,** `--wj-grid-chart-color-1` to `-6`. The first is the accent, so a chart of one
  series looks like the rest of the grid.

  |       | 1      | 2         | 3         | 4         | 5         | 6         |
  | :---- | :----- | :-------- | :-------- | :-------- | :-------- | :-------- |
  | Light | accent | `#dd5a1c` | `#009079` | `#b57d00` | `#d94f8f` | `#006b14` |
  | Dark  | accent | `#e76624` | `#00a888` | `#d28e05` | `#e24d8b` | `#0aac23` |
  - A script checked them. All have at least 3:1 on the background. Neighbours are at least 9 apart for the kinds of
    colour blindness (OKLab, times 100), where 8 is the aim. **Any two are not:** the second and the fourth look alike
    to some people. So the colour is never alone:
    - with two lines or more, each has markers of its own shape, about one every rem, and the legend has them too:
      circle, square, triangle, diamond, cross, plus;
    - columns and bars are in the order of the legend, with 2 px between them;
    - slices are in the order of the legend, have 2 px between them, and the percentage beside them where it fits.
  - "Other" has the grey of the secondary text. An app with an accent like another of the six sets that variable.
    Texts have the colours of the grid's texts, never that of a series.
  - In forced colours the marks have an edge in `CanvasText`. Lines have their markers.

- **D13. The legend is also where one reads the values.** It is over the drawing, there with one series too, in equal
  columns of at least 8 rem. Each series has its mark, its name and, under it, a line for a value.
  - When the pointer is over a place, or after a tap on it, the place gets a light band behind it, its name is before
    the legend, and each series has the text of its cell there. They stay until another place is pointed at, or the
    pointer leaves the chart. A tap or a click keeps them, until another one, or until the place leaves the chart. A
    value longer than its column is cut, and so is a name longer than the chart, first in
    the part that all names share, so the place stays in sight. In the picture both go on in more lines.
  - The lines are always there, so nothing moves when they fill. Nothing covers the drawing: no box follows the
    pointer, that one would have to dismiss or reach (WCAG 1.4.13).
  - By keyboard one reads the table. The legend of a pie always has the values and the percentages.

- **D14. Written from right to left,** the first place is at the right and the axis of the numbers too. Bars grow from
  the right. The pie still goes clockwise.

- **D15. The size is of the app.** The chart is a block as wide as its box. The drawing is 20 rem high, unless the app
  sets a `block-size` on the component; then it takes what is left. Bars may need more, and then the box scrolls. It
  is a stop of the keyboard only then, with a role and a name, so that the keys scroll it; one with the focus stays a
  stop until the focus leaves. Under 12 rem of width the axis of the numbers goes. It is drawn again when a font
  arrives, and when `dir`, `class` or `style` of the `html` element change. A `dir` set on another element while the
  chart is open is seen when the size changes.

### Around the drawing

- **D16. The head of the chart** has `label` as a visible title, and then, in this order:

  | Control               | What it is                                   | Not there                                                       |
  | :-------------------- | :------------------------------------------- | :-------------------------------------------------------------- |
  | Kind                  | a native `select`: Columns, Bars, Lines, Pie | in the table, or when it is empty                               |
  | Swap rows and columns | a button                                     | when it is empty                                                |
  | Table                 | a button with `aria-pressed`                 | when it is empty                                                |
  | Save as picture       | a button                                     | in the table, with a reason in place of a pie, when it is empty |
  | Close                 | a button                                     |                                                                 |
  - It wraps on narrow screens. When a control that has the focus goes, as an edit empties the chart, the focus goes
    to the chart. The sentences of D4, D5 and D11 are under the drawing.

- **D17. The table is the other way to read it, and it is for everybody.** It takes the place of the legend and the
  drawing: names in the first column, a column for each series, the texts as the cells have them. It has every series
  that was taken, not only six. It scrolls in its box, as D15 says of bars.
  - It has 1,000 places and 100 series at most, as it is on the page whole; a sentence tells how many there are.
  - The drawing has `role="img"` and a label: "Columns: Sales, Costs. 12 places, from Bergen to Porto. The table has
    the values." Its texts are not read one by one.
  - The empty message and the reasons without a pie are in a `role="status"` that is there while the chart is open.
    It describes the chart too, so it is read when the focus enters the chart; an app that opens an empty chart
    with a button of its own keeps the focus, and nothing is said. The counts are plain text: they change with the
    size of the window and with edits, and would be read each time.

- **D18. The picture is what is on the screen.** "Save as picture" gives `<fileName>.png` with the title, the names of
  the legend, the percentages of a pie, and the drawing without the band of the place that is pointed at, in their
  colours and on the background of the chart. A list of bars that scrolls is there whole.
  - It is drawn on a canvas from the shapes of the drawing, not from the SVG as an image: so the font of the page is
    right, and a strict content policy does not stop it. The legend is laid out again for it, as on the page the
    browser does that. The colours are read from the page, as a canvas knows no variables.
  - It has twice the pixels, or fewer when it would pass 16 million, where some phones give an empty picture. If the
    browser still gives none, nothing is saved, and the status says "The picture could not be made."

### Texts

They are a set of their own, `WjGridChartTexts`, as those of the pivot are: only an app with a chart has them in its
bundle. The input `texts` takes them, `WJ_GRID_CHART_EN` by default; `WJ_GRID_CHART_IT` has the Italian ones.

|         | English                                                                           | Italian                                                                                |
| :------ | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------- |
| Menu    | Chart of these cells                                                              | Grafico di queste celle                                                                |
| Title   | Chart of the marked cells                                                         | Grafico delle celle evidenziate                                                        |
| Kind    | Kind: Columns, Bars, Lines, Pie                                                   | Tipo: Colonne, Barre, Linee, Torta                                                     |
| Buttons | Swap rows and columns; Table; Save as picture; Close                              | Scambia righe e colonne; Tabella; Salva come immagine; Chiudi                          |
| Empty   | Mark cells with numbers to see them here.                                         | Evidenzia celle con numeri per vederle qui.                                            |
| No pie  | A pie shows one series, and there are 3.                                          | Una torta mostra una sola serie, e qui sono 3.                                         |
|         | A pie needs every value, and a formula is wrong.                                  | A una torta servono tutti i valori, e una formula è errata.                            |
|         | A pie cannot show negative numbers.                                               | Una torta non può mostrare numeri negativi.                                            |
|         | A pie needs a number over zero.                                                   | A una torta serve un numero maggiore di zero.                                          |
| Series  | 6 of 9 series are shown.                                                          | Sono mostrate 6 serie su 9.                                                            |
| Places  | The first 40 of 300 are shown.                                                    | Sono mostrati i primi 40 di 300.                                                       |
| Totals  | Totals are left out, as their parts are here.                                     | I totali sono esclusi, perché ci sono le loro parti.                                   |
| Gone    | 1 of 12 rows is not in the grid now. / 8 of 12 rows are not in the grid now.      | 1 riga su 12 ora non è nella griglia. / 8 righe su 12 ora non sono nella griglia.      |
|         | 1 of 4 columns is not in the grid now. / 2 of 4 columns are not in the grid now.  | 1 colonna su 4 ora non è nella griglia. / 2 colonne su 4 ora non sono nella griglia.   |
| Slices  | Other                                                                             | Altro                                                                                  |
| Label   | Columns: Sales, Costs. 12 places, from Bergen to Porto. The table has the values. | Colonne: Vendite, Costi. 12 posizioni, da Bergen a Porto. I valori sono nella tabella. |
|         | Columns: Sales. 1 place, Bergen. The table has the values.                        | Colonne: Vendite. 1 posizione, Bergen. I valori sono nella tabella.                    |
| Boxes   | Drawing; Values of the chart; Name (the header of the first column)               | Disegno; Valori del grafico; Nome                                                      |
| Picture | The picture could not be made.                                                    | Non è stato possibile creare l'immagine.                                               |

### How it is built

Four steps. The first three are pure functions with specs of their own; only the last knows the page.

1. **Plan,** when cells are taken: which rows, columns and series, which way round, and where each name comes from:
   the column, the group, and how many parts are left out (D5 to D8). `core/logic/chart-plan.ts`.
2. **Read,** at each change: from the plan to the numbers and the texts of now. `core/logic/chart-data.ts`.
3. **Lay out:** from the data, the kind, a size in px, the size of the font, the direction and a function that
   measures a text, to a list of shapes: rectangles, paths, lines, markers and texts, each with the number of its
   colour. `core/logic/chart-scale.ts` (the round numbers), `chart-columns.ts`, `chart-bars.ts`, `chart-lines.ts`,
   `chart-pie.ts`, and what they share: `chart-shapes.ts`, `chart-axis.ts`, `chart-bands.ts`.
4. **Draw:** the template writes the shapes as SVG; `core/export/chart-picture.ts` writes them on a canvas (D18).

```ts
// core/logic/chart-cells.ts, as core/logic may not import from core/contracts

/** Cells of a chart, by what stays the same when the grid changes. */
export interface ChartCells {
  /** The keys of rows of the app and of groups, in the order of the grid. */
  readonly rowKeys: readonly unknown[];
  readonly columnIds: readonly string[];
}

export interface ChartColumn {
  readonly id: string;
  /** As drawn: the headers of the groups around it, the outermost first, and its own. */
  readonly names: readonly string[];
  readonly isRowHeader: boolean;
  /** Not hidden, by the user, by the width or by a closed group. Only the plan asks. */
  readonly isShown: boolean;
  /** The columns that this one is the total of, in a pivot, other totals too; empty for others. */
  readonly parts: ReadonlySet<string>;
}

export interface ChartRow {
  readonly key: unknown;
  /** The keys of the groups around it, the outermost first. */
  readonly groupKeys: readonly unknown[];
  /** Of a group: the values of the groups around it and its own; `null` for a row of the app. */
  readonly names: readonly string[] | null;
  cell(columnId: string): ChartCell;
  /** The text of a cell, apart from its value: only the table and the names need it. */
  text(columnId: string): string;
}

export interface ChartCell {
  /** `null` when it is covered, wrong, or a group has no total there. */
  readonly value: unknown;
  readonly isWrong: boolean;
}

/** The grid as it is now. */
export interface ChartSource {
  /** All that the grid has, hidden ones too. */
  readonly columns: readonly ChartColumn[];
  /** Those of the rows that the grid has, in the order of the keys. Reads values only when asked. */
  rowsOf(keys: readonly unknown[]): readonly ChartRow[];
}

// core/contracts/chart-port.ts

/** What a grid gives `wj-grid-chart` next to it. */
export interface ChartPort {
  readonly intl: Pick<WjGridIntl, 'locale'>;
  /** The marked cells, two at least; `null` without any. The same object while they are the same. */
  readonly marked: Signal<ChartCells | null>;
  /** Another object once the rows, the groups or the columns change. Cheap: it reads no value. */
  readonly source: Signal<ChartSource>;
  /**
   * Takes the one place there is, until the function it returns is called; `null` when it is taken.
   * `onGone` runs when the grid is destroyed before that.
   */
  bind(chart: CellMenuCommands, onGone: () => void): (() => void) | null;
  /** Gives the focus to the active cell, or to what stands for it. */
  focusCell(): void;
}
```

- `marked` is made of `CellSelection.rect` and the rows of the page, as `range` is `null` for groups alone. It is
  compared by its keys and ids, so an edit does not take the cells again.
- The mark and the data have a wait each, in an effect each. A `computed` would read again at once at every change,
  with rows that the grid has already replaced.
  - The first effect takes the cells, once the mark rests. It writes the cells and their plan together, and reads
    `source` untracked, so that no other change makes a new plan. A mark that goes is not copied.
  - The second one has a timer that reads the data into a signal. It reads them tracked: a formula, a total or a
    `value` may read signals of the app, and these are followed too. When it runs for a change it only starts the
    timer.
  - Only the shapes are `computed`, from the data. Closed, nothing is read.
- `grid/grid-chart.ts` is the side of the grid. The rules of D5 to D8 are the component's, so the grid does not carry
  them.
- The size comes from a `ResizeObserver` on the box of the drawing, and the font from its computed style. The first
  drawing is after the first measure, so nothing is drawn on a server.

| File                                                                   |                                                                                                                                 |
| :--------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| `core/logic/chart-*.ts`                                                | new: `cells`, `plan`, `names`, `data`; `scale`, `text`, `shapes`, `axis`, `bands`, `markers`; `columns`, `bars`, `lines`, `pie` |
| `core/logic/marked-totals.ts`                                          | `isUsableNumber`, which knows `bigint`, is exported                                                                             |
| `core/logic/aggregates.ts`, `grid/group-texts.ts`                      | a total says that a formula in its group is wrong, and is not only blank                                                        |
| `core/logic/icon-paths.ts`                                             | the icon `chart`                                                                                                                |
| `core/contracts/chart-port.ts`, `core/services/grid-ports.ts`          | new; the port is registered                                                                                                     |
| `core/i18n/chart-texts.ts`                                             | new; the texts                                                                                                                  |
| `core/model/wj-grid-chart-type.ts`                                     | new                                                                                                                             |
| `core/export/chart-picture.ts`                                         | new                                                                                                                             |
| `features/chart/wj-grid-chart.{ts,html,scss}`, `README.md`             | new                                                                                                                             |
| `features/pivot/pivot-layout.ts`                                       | says which columns a total is of                                                                                                |
| `grid/grid-chart.ts`                                                   | new                                                                                                                             |
| `grid/row-groups.ts`                                                   | the total of a group with its value, wherever it is shown                                                                       |
| `grid/wj-grid.ts`                                                      | the port, the commands of the menu                                                                                              |
| `_tokens.scss`, `theme/material.scss`, `public-api.ts`, the API report | the variables, the component, the exports                                                                                       |

## Alternatives

- **A small interface to the chart library of the app.** See D1. It can still come: the data of step 2 would be what
  it gets.
- **An entry point of its own** (`grid-angular/chart`). Nothing is gained: a component that is not imported is left
  out of the bundle already, as the measures of #292 and #890 show.
- **The chart goes when the mark goes,** as the numbers of the status bar do. One could not edit a cell and see the
  chart change.
- **Keeping the last values of rows that are not loaded.** The chart of a server would not shrink when the page turns,
  but would mix old values with new ones and not say which.
- **Following the grid's sort.** The rows of a chart would jump when one looks for something else in the grid.
- **A box of values that follows the pointer.** It covers its neighbours, and has to be reachable, dismissed by Escape
  and kept after a tap. The legend has room for the values.
- **A stretched SVG without measures,** as in the small charts. It cannot have texts: they would be stretched too.
- **The kinds that do not fit are disabled.** One would not know why, and a disabled option cannot be explained well.
- **The user chooses the names and the series from lists.** It is what one does after a wrong guess, and the guess can
  be put right by marking other cells. It can come later without breaking anything.

## Risks

| Risk                                                                   | Mitigation                                                                                                                      |
| :--------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| Many marked rows are read at each change                               | only while it is open, and with the waits above; on the bench, 100,000 rows with three columns are to be read in 100 ms at most |
| After a sort or an edit nothing in the grid shows what the chart is of | the names and the table say it; marking again starts over                                                                       |
| A chart that is far from the grid is not seen to open                  | the focus goes there, and the browser scrolls to it                                                                             |
| Who marks one series after the other loses the first                   | the chart is of what is marked; several areas are not in the cell selection (#276)                                              |
| The texts of the axis overlap with a wide font                         | they are measured with the font of the page, and specs run in three engines                                                     |
| The library grows                                                      | four kinds and no options; the list of the non-goals is the limit                                                               |

## Implementation Plan

1. **The logic:** `core/logic/chart-*.ts` with their specs. Nothing uses them yet.
2. **The component and the port,** with columns, bars and the table, the legend without the values, the menu and the
   texts.
3. **Lines, the pie, the values in the legend, the picture.** The component is not in `public-api.ts` before this
   step, so that a release never has half of it.
4. **The docs:** a page "Chart of cells" under "Cells", the live example `cell-chart` with cities and months, a note
   in the page of the pivot, the roadmap. It closes the issue.

Specs, test first.

- **Plan:** a closed group beside an open one, two levels, footers, gaps; a pivot with totals and their parts, with
  totals of totals, and with a closed year; names from each of the three sources, shared parts, equal ones, blank
  ones; `bigint`, blanks, wrong formulas and spans; more columns than rows, as many, and swapped.
- **Data:** a value that is no number any more, a deleted row and a removed column change neither the names, nor the
  way round, nor a colour.
- **Layout:** scales with only negatives, only zeros, one value, equal values, `1e-12` and `1e300`, and labels that
  never repeat; gaps, dots and markers; the four reasons without a pie; six parts, seven, "Other"; closed groups, one
  with a wrong formula; the most series and the most places at three widths; names cut and skipped; from right to
  left.
- **On a grid:** the item in the menu, with one cell, two, a row number, a footer alone; the focus there and back, by
  Escape, by the button and by the app; each row of the table of D4; an edit, a filter on rows and on groups, a sort,
  a page, a column that is hidden, by the width too, and one that is removed; a year of a pivot that is closed later;
  a server that loads another page; a filtered tree; values that change all the time while cells are marked; an app's
  signal in a `value`; the values after a tap; two charts.
- **Look:** contrast of the texts, forced colours, the picture has the size and is not empty.

By hand: 360, 840 and 1280 px, 200 % text, light and dark, right to left, forced colours, the three engines.
