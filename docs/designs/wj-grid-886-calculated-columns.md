# wj-grid #886: columns that people calculate

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-31
- **Issue:** [#886](https://github.com/wojciechjablonski96/wj-grid/issues/886)
- **Builds on:** [#266 state](./wj-grid-266-grid-state.md), [#265 header menu](./wj-grid-265-header-menu.md), [#283 rows of a server](./wj-grid-283-remote-rows.md), [#892 notes](./wj-grid-892-cell-notes.md) (a sibling bound with `for`, and its dialog)
- **Used by:** #887, formulas in cells, which takes the language of this design

Code paths are relative to `projects/wj-grid/src`.

## Overview

To see "price × quantity" people take the rows to a spreadsheet, unless the app thought of that column. With this
feature they write it themselves: a name and an expression, `[Price] * [Quantity]`.

`wj-grid-calculated-columns` is a component next to the grid. It adds its commands to the menus of the headers, has
the dialog in which a column is written, and turns each expression into a column of the grid. The list of the
calculated columns is a model of the grid, `calculatedColumns`, and a part of its state, so what saves a view today
saves them too.

```html
<wj-grid #grid [columns]="columns" [rows]="rows()" (stateChange)="save($event)" />
<wj-grid-calculated-columns [for]="grid" />
```

## Terms

- **Calculated column:** a column that a person made in the grid, from an expression.
- **App column:** one of the `columns` of the app, calculated by the app or not.
- **Expression:** the text that says how the value of a row is calculated.
- **Stored text, shown text:** the same expression as it is saved, with ids, and as a person reads and writes it, with
  headers (D4).
- **Kind:** number, text, date or yes/no: the `type` of a column, and what each part of an expression gives.
- **Wrong:** said of an expression that cannot be calculated for any row, by its form, its kinds or its columns. A
  blank in one row is not that.

## Goals

- People add, change and remove a column with the pointer, the keyboard and a finger.
- It sorts, filters, groups, has a total and goes in files with the code that does it for an app column.
- While people write, the dialog says what is wrong, and shows the result for a row.
- It works under a Content Security Policy without `unsafe-eval`. An expression from a shared view can neither run
  code nor stop the page.
- An app without the component pays at most 1 kB gzip, measured on a built app: a model, its cleaning, a port and its
  place in the header menu. The three PRs came to 0.91 kB, above the 0.8 kB first set here: the port for writing needs
  the menu, the focus and the first row in view, which only the grid has. Each PR says the size before and after.

## Non-Goals

- Formulas in single cells (#887), and expressions on other rows: a running total, the share of a total.
- Changing the value of a calculated cell.
- A format chosen by people, such as a currency or a number of decimals. The app can give one (D10), and `ROUND`
  rounds the value.
- Functions of the app, times of the day, regular expressions.

## Decisions

### The list

- **D1. A model of the grid, and a field of its state.**

  ```ts
  /** A column that a person calculates from the others. */
  export interface WjGridCalculatedColumn {
    /** Made by the grid and never reused: the other fields of the state name the column by it. */
    readonly id: string;
    readonly header: string;
    /** With the ids of the columns, such as `[price] * [quantity]`. */
    readonly expression: string;
    /** The total on the rows of the groups. */
    readonly aggregate?: WjGridAggregateName;
  }
  ```

  - `calculatedColumns` is a two-way model of `wj-grid`, `[]` by default, and `WjGridState.calculatedColumns` has its
    name and type. `stateChange` is emitted when a person changes it.
  - What the app gives is cleaned, bound or restored: an entry without the three texts, or with an `id` that came
    before, is left out. A wrong `aggregate` is dropped alone. A restore reports it as it does for the other fields.
  - `setState` empties the fields that are not there, but leaves this list as it is. A view saved before this feature
    has no such field, and would delete what people wrote. `calculatedColumns: []` empties it.
  - The grid itself only holds the list. Without the component nothing is calculated.
  - An `id` is `calculated-` and the time it was made in base 36, moved on by one while it is taken. An id made from a
    counter would come back after a removal, and the new column would have the width and the filter of the old one.

- **D2. It becomes an ordinary column.** The component makes a `WjGridColumn` of each entry, with a `value` function,
  and gives the list to the grid, which puts it after the app columns. Sort, filters, groups, totals, find, copy,
  export and cards need no change: they read columns.
  - Its place among the others is that of any column that is not in a saved `order`: after the column that is declared
    before it, wherever that was moved. "Reset columns" keeps the calculated columns and puts them back there.
  - A calculated column whose id is that of an app column is left out, with a warning in development.
  - In the pinned rows its cells are blank. Such rows are mostly totals that the app made, and the total price times
    the total quantity is a wrong figure in a place that people trust. A pinned row that is also a data row, the same
    object, is still calculated: its figures are those of its row.

### The language

- **D3. Small, and that of a spreadsheet.**

  | Part         | What there is                                                               |
  | :----------- | :-------------------------------------------------------------------------- |
  | Columns      | `[Price]`; a `]` in a name is written `]]`                                  |
  | Numbers      | `12`, `0.5`; `22%` is 0.22                                                  |
  | Texts        | `"paid"`; a `"` in it is written `""`; `""` alone is a blank                |
  | Calculations | `+` `-` `*` `/`, `-` before a value, round brackets                         |
  | Texts joined | `&`                                                                         |
  | Comparisons  | `=` `<>` `<` `<=` `>` `>=`                                                  |
  | Conditions   | `IF(condition, then, else)`, `AND`, `OR`, `NOT`, `ISBLANK`                  |
  | Numbers      | `MIN`, `MAX`, `ROUND(number, decimals)`, `ABS`                              |
  | Dates        | `TODAY()`, `DATE(year, month, day)`, `YEAR`, `MONTH`, `DAY`; dates are days |
  - From weak to strong: comparisons, `&`, `+ -`, `* /`, the sign, `%`. Those of the same strength go from left to
    right.
  - One comparison without brackets: `1 < [A] < 5` is wrong, and the message proposes `AND`.
  - The sign and `%` can be repeated. There is no `+` before a value, no `.5`, no `1e5`, no yes or no as a word, and
    an empty argument is wrong.
  - Names of functions are the same in capitals or not. An `=` at the start, as people type in a spreadsheet, is
    dropped.
  - `AND` and `OR` take one or more conditions, `MIN` and `MAX` two or more values.

- **D4. Stored with ids, shown with headers.** An app renames and translates its headers, and two people with two
  languages share a view. So the stored text has the id of a column, a point for decimals and a comma between
  arguments. The shown text has the headers, and the decimal sign of the grid's `locale`.

  | Stored                        | Shown in an Italian grid            |
  | :---------------------------- | :---------------------------------- |
  | `IF([qty] > 1.5, [price], 0)` | `IF([Quantità] > 1,5; [Prezzo]; 0)` |
  - A header is shown only if it leads back to the same column. When two columns have it, or it is empty or starts
    with `#`, the id is shown instead: `[#price]`. So a text that is opened and saved is the same as before.
  - What a person types in brackets is a header, whatever the case, or an id after `#`. A header that two columns have
    is wrong, and the message gives the two ids. A name is never looked for among the ids: a column that goes away
    would hand its expressions to another that has its name.
  - A `;` is between arguments in every language, and a `,` as well. Where the comma is the decimal sign, it is that
    one directly between two digits, so `ROUND([A],2)` and `MIN(1, 5)` are read as they look. `MIN(1,5)` has one value
    there, and is wrong. A point in a number is wrong too in such a language, and the message says which sign to use.
  - Names of functions are in English in every language. Translated ones can be added without a change of what is
    stored.
  - The translation goes token by token, so spaces and brackets stay as the person wrote them.

- **D5. Kinds are checked before anything runs.** The kind of a column is its `type`, which is `text` without one: the
  grid sorts and filters it as such already. So `[Name] * 2` is wrong while it is written, not blank in every row.

  | Expression                       | Takes                        | Gives            |
  | :------------------------------- | :--------------------------- | :--------------- |
  | `+` `-` `*` `/` `%` and the sign | numbers                      | a number         |
  | date `+` `-` number              | days are added or taken      | a date           |
  | date `-` date                    |                              | a number of days |
  | `&`                              | any kind                     | a text           |
  | `=` `<>`                         | two of one kind              | yes/no           |
  | `<` `<=` `>` `>=`                | two numbers, texts or dates  | yes/no           |
  | `IF`                             | yes/no, then two of one kind | that kind        |
  | `AND`, `OR`, `NOT`               | yes/no                       | yes/no           |
  | `ISBLANK`                        | any kind                     | yes/no           |
  | `MIN`, `MAX`                     | numbers, or dates            | that kind        |
  | `ROUND`, `ABS`                   | numbers                      | a number         |
  | `DATE`                           | three numbers                | a date           |
  | `YEAR`, `MONTH`, `DAY`           | a date                       | a number         |
  - A blank written as `""` fits any kind: `IF([Quantity] = 0, "", [Price])` is a number. An expression that is only
    that is a text.
  - The kind of the whole expression is the `type` of the column, so it gets the right filter, alignment and format. A
    column that is only `YEAR(…)` shows 2026, not 2,026.
  - An app column of text gives its text as shown, with its `format`: people see "Paid", not the code `P`. The others
    give their value. A column without `field` and `value`, such as one of buttons, cannot be used, nor can those of
    the grid.
  - The value of a cell is read as the sort reads it: one that is not of the kind of its column, such as `"12"` in a
    column of numbers, is blank. A `bigint` becomes a number, exact up to 2^53.
  - `&` writes a number with the decimal sign of the grid and no groups of thousands, and a date and yes/no as the
    grid does by default.

- **D6. A blank stays blank.** A missing price is not a price of zero, and its row must not lower an average. A blank
  is `null`, `undefined` or an empty text, before any format, as for the grid. Every blank result is `null`.

  | With a blank                                    | Result                                    |
  | :---------------------------------------------- | :---------------------------------------- |
  | `+ - * / %`, `ROUND`, `ABS`, functions of dates | blank                                     |
  | `&`                                             | the blank is an empty text                |
  | `MIN`, `MAX`                                    | the blanks are left out; blank if all are |
  | `=`                                             | yes if both are blank, else no            |
  | `<>`                                            | the contrary of `=`                       |
  | `<` `<=` `>` `>=`                               | no                                        |
  | a condition in `IF`, `AND`, `OR`, `NOT`         | it counts as no                           |
  - A division by zero, a number too large and a day out of the years 1 to 9999 give a blank too: there is no value to
    show, to sort or to add up.

- **D7. Details that people notice.**
  - Numbers are equal when their first 15 digits are, as `0.1 + 0.2` is not `0.3` in a computer; `<` and `>` follow.
    `ROUND` starts from the same digits, rounds a half away from zero, and has zero decimals when they are not given;
    with a negative number it rounds to tens and hundreds.
  - Texts are equal as for the filter "equals": whatever the case and the accents. `<` and `>` have the order of the
    sort.
  - A date is a day here, `yyyy-mm-dd` as value. A difference counts days of the calendar, whatever the clock did in
    between. Part of a day in a number is dropped. `DATE` goes over the end of the year and of the month, so
    `DATE(2026, 13, 1)` is the first of January 2027 and day 0 is the last of the month before.
  - Texts that come from a `format`, a date or yes/no depend on the language of the grid, and so do a comparison with
    them and a saved filter on them. The docs say it.
- **D8. Columns can use each other, but not in a circle.** An expression may name another calculated column. One that
  names itself, also through others, is wrong.
- **D9. A wrong expression shows blanks and says why.** The dialog does not save one, but the app may take away a
  column, change its type, or restore any text. The column stays, of type `text`, with blank cells and the reason as
  its `headerDescription`: "Cannot be calculated: there is no column “cost”". A column that uses it is wrong too, and
  says so: "“Margin” cannot be calculated". The text is not lost: when the column comes back, so do the values.
  - The `headerDescription` is otherwise the expression, "= [Price] * [Quantity]", cut at 200 characters. So the
    tooltip of a header and a screen reader tell a calculated column from the others.

### Writing one

- **D10. The app has the last word on a column.** By default a calculated column can do what at least one app column
  can: `sortable`, `filterable`, `groupable`, `resizable`, `hideable`. The input `column` is a function that gets the
  column and its entry, and gives the column to use: another width, a group of columns, a currency for `format` and,
  for the sum and the average, `aggregateFormat`.

  ```ts
  readonly column = input<
    (column: WjGridColumn<unknown>, calculated: WjGridCalculatedColumn) => WjGridColumn<unknown>
  >((column) => column);
  ```

  `id`, `value` and `type` stay those of the grid, and so does what would make it a column to edit, or one of the
  grid's own. Its `minWidth` is 8 rem and not the 5 of the others: people write the header, and nobody chooses a
  width for it.

- **D11. In the menu of the headers.** "Add calculated column…" comes after "Columns…", in the menu of each header
  that has one, and gives a menu to the column that always stays. A calculated column has a menu in any case, with
  "Edit calculation…" and "Remove column" too. Cells of column groups have none of them.
  - "Remove column" asks nothing. It cannot be chosen while another expression uses the column, and its hint says
    which: "Used by Margin". What the state says of the removed column stays there and has no effect, as for a column
    that the app removed.
  - There are 50 calculated columns at most. Then "Add calculated column…" cannot be chosen, and its hint says why.
  - With `[editable]="false"` the columns are calculated and none of these commands is there.
  - Cards have no headers. The component has the same as methods, `add()` and `edit(id)`, for a button of the app.
    They give `false`, and nothing opens, without a grid, with `editable` off, with a dialog of the grid open, at the
    limit, and for an `id` that is not there.
- **D12. The dialog is modal,** a `<dialog>` as that of a note: the same keys, the same question when Escape is
  pressed on a changed text, the focus back where it was.
  - **Name**, required. Not the header of another column, whatever the case. This is checked only when the name was
    changed: a header that the app renamed must not stop a change of the expression.
  - **Expression**, a field of several lines, in a font of one width, left to right in every language, without
    spelling and capitals corrected by a phone. At most 1,000 characters of stored text.
  - **Insert**: a `<select>` with the columns and the functions, in two groups, and a button that puts the chosen one
    at the cursor. Under it, one line says what the chosen function does. A native list works with a finger and a
    keyboard, and a choice made with the arrows inserts nothing by itself.
  - **Total**, a `<select>`, there when an app column can be grouped and the rows are not of a server. It has those
    that suit the kind: all for a number, `min` and `max` for a date, the count for all. A total that no longer suits
    goes back to none.
  - "Save" and "Cancel".
- **D13. A line under the expression** says how it goes. It is a `role="status"`, describes the field, and changes
  half a second after the last key, so that it does not speak at each one.

  | The expression is                  | The line                                                                                            |
  | :--------------------------------- | :-------------------------------------------------------------------------------------------------- |
  | empty                              | empty                                                                                               |
  | right                              | the result for the first row in view, "First row: 36.00", or "First row: blank"; empty without rows |
  | wrong                              | the first thing that is wrong, quoting it: "“Prise” is not a column"                                |
  | wrong because something is missing | what is missing, and after what: "A value is missing after “*”"                                     |
  - "Save" checks at once. With something wrong it does not save: the first wrong field, name before expression, is
    `aria-invalid`, has its message and takes the focus. In the expression the wrong part is selected; where a part is
    missing, the cursor is there. Places are those of the shown text.
  - The dialog closes and writes nothing if the grid goes, `for` changes, or the entry is no longer in the list.
    "Save" otherwise puts the entry in the list as it is at that moment.

- **D14. After "Save"** the list changes, and "Column Margin added", or changed, or removed, is announced. The focus
  goes to the header of the new column, which scrolls into view; after a removal, to the header that takes its place,
  as "Hide column" does.

### Rows of a server

- **D15. Shown at once; sorted and filtered when the app says so.** The values are calculated in the browser from the
  rows that are loaded, so the column is right on every page. To sort, filter and group is for the server, which does
  not know the column. With remote rows `sortable`, `filterable`, `groupable` and `aggregate` are therefore off, and
  the request names no calculated column. The quick filter goes to the server as a text, which does not search them
  either.
  - An app whose server can do it turns them on with `column` (D10), and sends the expressions with `params`, which it
    already has for its own data. A change of `params` loads the rows again, so only what the server uses goes in: a
    new name must not do it.

  ```html
  <wj-grid #grid [columns]="columns" [rows]="rows" [(calculatedColumns)]="calculated" />
  ```

  ```ts
  protected readonly calculated = signal<readonly WjGridCalculatedColumn[]>([]);
  protected readonly rows = wjGridRemoteRows({
    params: () => ({
      calculated: this.calculated().map(({ id, expression }) => ({ id, expression })),
    }),
    load: (request, signal) => this.api.load(request, signal),
  });
  ```

  - The docs have the grammar of the stored text and D5 to D7, which a server has to follow. They say that it must
    check names and ids against its own lists, and never put them in a query as they are.

### How it is built

- **D16. An interpreter in four steps,** pure and without Angular, in `core/logic/expression-*.ts`: tokens, tree,
  check, functions. The check walks the tree once and gives for each node its kind and a closure `(row) => value`.
  Nothing makes code from text, so the strictest policy is respected. A drawn cell and a sort call the closure; the
  tree is not walked again.
  - What is wrong is `{ code, start, end, … }`; the component makes the words.
  - Expressions that use each other are checked in the order of their use, which finds the circles.
  - Limits, for the restored texts as well: 1,000 characters, 100 levels of brackets and calls, 50 columns, and 1,000
    nodes for a row, those of the used columns counted each time. Twenty columns, each with the one before it twice,
    would be a million nodes. Past a limit the expression is wrong, "too long". Entries of the list past the fiftieth
    are left out, by the cleaning of D1: each would be a column of the grid, and a shared view with thousands of them
    would stop the page.
  - `TODAY()` is the day on which the expression was checked, one for all the rows. A page left open overnight has the
    new one when the columns or the list change.
- **D17. The texts come with the component.** Those of the grid are in the bundle of every app, and this feature has
  about 50: messages and a line for each function. So they are a set of their own, `WjGridCalculatedTexts`, with
  `WJ_GRID_CALCULATED_EN` as the default of an input, and `WJ_GRID_CALCULATED_IT`.

  ```html
  <wj-grid-calculated-columns [for]="grid" [texts]="italian" />
  ```

- **D18. The grid gives a port,** as for notes. `GridPorts` has no row type, so the port is of `unknown`, with one
  cast in the grid.

  ```ts
  /** What `wj-grid-calculated-columns` gives the grid. */
  export interface CalculatedColumns extends Pick<
    MenuContributor<unknown>,
    'offersItems' | 'menuItems' | 'runMenuItem'
  > {
    /** The columns it made, in the order of the list. */
    readonly columns: Signal<readonly WjGridColumn<unknown>[]>;
    /** The dialog is open: a row that is edited does not end. */
    isOpen(): boolean;
  }

  /** What a grid gives `wj-grid-calculated-columns` next to it. */
  export interface CalculatedColumnsPort {
    /** Takes the one place there is; `null` when it is taken. `onGone` runs if the grid is destroyed. */
    bind(calculated: CalculatedColumns, onGone: () => void): (() => void) | null;
    /** The columns of the app. */
    readonly appColumns: Signal<readonly WjGridColumn<unknown>[]>;
    /** The list, cleaned. */
    readonly list: Signal<readonly WjGridCalculatedColumn[]>;
    readonly isRemote: Signal<boolean>;
    /** A row that the app pinned: nothing is calculated for it. */
    isPinnedRow(row: unknown): boolean;
    readonly intl: Pick<WjGridIntl, 'locale' | 'texts'>;

    // For writing.
    /** Writes the list for the user, with a `stateChange`. */
    write(list: readonly WjGridCalculatedColumn[]): void;
    /** Opens a dialog from outside the menu, after what the user is doing; `false` with one open. */
    act(run: () => void): boolean;
    /** The first row in view; `null` without rows. */
    firstRow(): unknown;
    /** The ids of the columns shown, in their order. */
    readonly shown: Signal<readonly string[]>;
    readonly alwaysShown: Signal<string | undefined>;
    /** Focus on the header of a column once it is drawn, or on the active cell when it has none. */
    focusHeader(columnId: string): void;
    /** Focus on the active cell, when what had it before the dialog is gone. */
    focusCell(): void;
    readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  }
  ```

  - `columns` reads `appColumns`, `list`, `isRemote` and `intl` only. What the grid makes from all the columns, such
    as `alwaysShown`, would be a circle.
  - `grid/calculated-places.ts` has the port, and is the contributor of the menu that passes on to the one that is
    bound, between the chooser and the items of the app.
  - `gridColumns` in `grid/wj-grid.ts` is where the two lists become one, before `withControlColumns`. Without
    calculated columns it is the app's own list, so nothing is made again.
  - Three warnings would become false, as a calculated column can be the only one that filters, or that is in a group:
    "no column is filterable", "column group has no column" and those of `showWhen`. They read the one list, after a
    render. The others go on reading the input of the app.
  - The component binds in `ngOnChanges`, before the grid is drawn, so a saved sort by a calculated column is right
    from the first render, with the component before the grid in the template or after it. In a `@defer` block the
    column comes later, and its sort and filter wait for it: ids that are not here are kept. "Clear all filters" and
    "Reset columns" forget them meanwhile.
  - One for each grid, as for notes.

## Alternatives

- **A function that adds the columns,** `[columns]="withCalculated(columns, list())"`. Nothing in the grid, but the
  dialog, the menu and the state would each be work for the app.
- **An existing language, or a library for it.** The library has no dependencies, and what they offer goes far beyond
  a column.
- **JavaScript with `new Function`.** Refused by a strict policy, and a shared view could run code.
- **Headers in the stored text.** Readable, but a renamed or translated header would break every saved view.
- **Zero for a blank,** as spreadsheets do. See D6.
- **Marks such as `#DIV/0!` in cells.** The column would have texts among its numbers, for each sort, filter, total
  and file.
- **Suggestions while typing.** Good with a keyboard, hard with a finger and a screen reader in a field of several
  lines. The list of D12 does the same for all; suggestions can come later.
- **The expression in the request of the grid.** Every server would get a field that few use, and `params` does it
  today.
- **The parsed expression as JSON for servers.** It would freeze the nodes before #887 adds its own. It can be added
  when a server needs it.
- **`^` for powers.** Rare in rows of a business, and `-2^2` has two answers in the programs people know.

## Risks

| Risk                                                             | Mitigation                                                                             |
| :--------------------------------------------------------------- | :------------------------------------------------------------------------------------- |
| A sort of 50,000 rows by a long expression is slow               | closures and the limits of D16; the bench compares it with a `value` of the app        |
| An app forgot `type: 'number'`, and people cannot use the column | the message says that it is text; the docs name the cause                              |
| People expect zero for a blank                                   | the result of a row is shown while they write; the docs say `IF(ISBLANK([A]), 0, [A])` |
| An Italian grid with English messages in the dialog              | the docs page and its example show `texts` next to the texts of the grid               |
| A total that means nothing, such as the sum of percentages       | none by default; people choose it                                                      |
| The language grows with #887                                     | cells and ranges are new tokens and nodes; the rest stays                              |

## Implementation Plan

Three PRs, which go out in the same release.

**1. The language** (D3 to D8, D16). Nothing uses it yet.

| File                                                     | Change                                           |
| :------------------------------------------------------- | :----------------------------------------------- |
| `core/logic/expression-{tokens,tree,check,functions}.ts` | the steps of D16                                 |
| `core/logic/expression-notation.ts`                      | stored to shown and back (D4)                    |
| `core/logic/expression-set.ts`                           | expressions that use each other, circles, limits |

Specs: each operator and function with each kind and with blanks, by the tables of D5 and D6; the order of the
operators; each thing that is wrong, with its place; circles and each limit; random texts never throw; and for each
text that is right, stored to shown to stored gives the same, in English and Italian, with `]`, `"`, same headers,
headers that are ids of others, and columns that are gone.

**2. The columns** (D1, D2, D9, D10, D15, D17, D18 up to "For writing").

| File                                                                                      | Change                                          |
| :---------------------------------------------------------------------------------------- | :---------------------------------------------- |
| `core/model/wj-grid-calculated-column.ts`, `core/model/wj-grid-state.ts`, `public-api.ts` | the types, the field of the state               |
| `core/logic/grid-state.ts`, `grid/grid-state.ts`                                          | the field is cleaned, restored and emitted      |
| `core/contracts/calculated-columns-port.ts`, `core/services/grid-ports.ts`                | the port, without the menu                      |
| `grid/calculated-places.ts`, `grid/wj-grid.ts`, `grid/dev-warnings.ts`                    | the model, the port, the one list, the warnings |
| `features/calculated-columns/calculated-columns.ts`                                       | the columns made from the list                  |
| `features/calculated-columns/wj-grid-calculated-columns.ts`                               | the component: `for`, `column`, `texts`         |
| `core/i18n/calculated-texts.ts`                                                           | why a column is wrong, in English and Italian   |
| `wj-grid-bench`                                                                           | a sort by a calculated column                   |

Specs on a real grid: a sort, a filter, a group with a total, a file, a card, a pinned row; the state field by field,
`setState` without it, a restored sort before the first render with the component before and after the grid; a bound
list that is wrong; a column of the app that goes and comes back; a renamed header; what `column` can and cannot
change; remote rows, and their request; the three warnings; a second component, `for` that changes, a destroyed grid;
the type test of the port.

**3. Writing** (D11 to D14, the rest of D18).

| File                                                                                        | Change                                          |
| :------------------------------------------------------------------------------------------ | :---------------------------------------------- |
| `features/calculated-columns/wj-grid-calculated-dialog.{ts,html,scss}`                      | the dialog                                      |
| `features/calculated-columns/wj-grid-calculated-columns.ts`                                 | the items, `add`, `edit`, `editable`            |
| `core/contracts/calculated-columns-port.ts`, `grid/calculated-places.ts`, `grid/wj-grid.ts` | the menu, and the part of the port for writing  |
| `core/i18n/calculated-texts.ts`, `core/logic/icon-paths.ts`                                 | the texts of the dialog; an icon                |
| `wj-grid-docs`: a page "Calculated columns"; `wj-grid-examples`: `calculated-columns`       | docs, with the grammar for servers; the example |

Specs: the items, their order and when they are there; add, edit and remove by pointer and by key; ids; each state of
D13, for the name too; insert at the cursor; Escape with and without a changed text; where the focus is after each and
what is announced; each case in which `add` and `edit` give `false`; the grid, `for` or the entry that goes with the
dialog open; accessibility.

PRs 2 and 3 update the READMEs and the API report; the third one the roadmap and `docs/designs/README.md`.

By hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark, right to left, touch, the three engines; a
page with a strict policy; the size of a built app without the component; the time of a sort of 50,000 rows.
