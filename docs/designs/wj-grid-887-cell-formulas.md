# wj-grid #887: formulas in cells

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-31
- **Issue:** [#887](https://github.com/wojciechjablonski96/wj-grid/issues/887)
- **Builds on:** [#886 calculated columns](./wj-grid-886-calculated-columns.md) (the language, and a sibling bound with `for`), [#276 the fill](./wj-grid-276-cell-selection.md), [#277 copy and paste](./wj-grid-277-clipboard.md), [#279 editing](./wj-grid-279-cell-editing.md), [#280 errors of cells](./wj-grid-280-cell-validation.md), [#290 files](./wj-grid-290-export.md)
- **Amends:** [#883 row numbers](./wj-grid-883-row-numbers.md), D2 (see D5 here); #886, D3 (three functions, D11 here) and D17 (the texts, D23 here)

Code paths are relative to `projects/wj-grid/src`.

## Overview

A calculated column gives one expression to every row. People also need a sum of these five cells, or a price that is
that of the row above plus 3%. With this feature they type it in the cell: `=[Price]4 * 1.03`.

The app says which columns allow it, and puts a component next to the grid, which calculates. The cell shows the
result, and the formula while it is edited. The formula is what the app gets and saves, in the same event as any other
value.

```html
<wj-grid #grid [columns]="columns" [rows]="rows()" [rowId]="rowId" (cellsChange)="save($event)" />
<wj-grid-formulas [for]="grid" />
```

```ts
{ id: 'price', header: 'Price', field: 'price', type: 'number', editable: true, formulas: true }
```

## Terms

- **Formula:** a text that starts with `=`, in a cell of a column with `formulas`.
- **Sheet:** the `rows` of the app in their own order, and its columns. Not what is shown: a sort, a filter and groups
  do not change the sheet.
- **Address:** the number of a row in the sheet, from 1.
- **Row key:** what `rowId` gives for a row, as a text.
- **Reference:** the name of a cell in a formula. A **range** is two of them with `:` between.
- **Result:** what a formula gives. For a cell without a formula, its value.
- **Stored, shown text:** as in #886: with ids and row keys, and with headers and addresses.
- **Wrong:** said of a formula that cannot be calculated. A blank result is not wrong.

## Goals

- A formula reads cells of its row and of others, and ranges of a column.
- Everything that reads a cell reads the result: sort, filters, totals, groups, find, copy, files, calculated columns.
- Copy, paste and fill move the references as a spreadsheet does.
- Nobody loses a formula, or gets a wrong number, without being told.
- A formula can be written with the keyboard, the pointer and a finger.
- No text can run code, or stop the page, whoever wrote it.
- One edit in 50,000 rows with a running total is drawn within 100 ms on the machine of the bench.
- An app without the component pays at most 1 kB gzip, measured on a built app before and after each PR. Not met:
  it pays 1.8 kB, 0.7 for the results and 1.1 for copying and writing. What is left is where the grid reads, copies
  and edits cells; the language, the calculation and the field come with the component.

## Non-Goals

- Ranges over several columns: `SUM([Jan], [Feb], [Mar])` does that. A range `[Jan]:[Dec]` would depend on the order
  in which the app declares its columns, so a release of the app could change saved sums. It can be added later.
- Names for a whole column (`SUM` of all the prices): the totals of the grid do that. Named cells, other sheets,
  formulas that give several cells.
- Formulas that read a calculated column of #886. A calculated column can read results.
- References that change column when copied (D8).
- A range written by dragging, coloured frames on the cells that a formula reads, suggestions while typing.
- Formulas as formulas in an Excel file (D17), and formulas with the rows of a server (D18).
- A flash (`flashChanges`) on a result that changed because of another cell.
- An event with the results that changed (D19 says how an app reads them).

## Decisions

### What is kept, and where

- **D1. The formula is the value of the cell.** The row of the app holds the stored text in place of the number:
  `price: '=[price]"R-4" * 1.03'`. `WjGridCellChange.value` is that text. So undo, a draft of the app, a row that is
  edited as a whole and the save of the app work as for any value, and a formula goes away with its row.
  - The app declares the field as `number | string`, and its server has to accept both. The docs start with this.
  - What the app reads from the row itself, such as `rowClass` or a template with `row.price`, sees the text.
    Everything that gets a `value` gets the result: `format`, `cell`, `cellClass`, `aggregate`, `compare`.
- **D2. A column allows formulas with `formulas: true`,** and only with the component next to the grid. In such a
  column every text that starts with `=` is a formula, whoever put it there. In the others it is a text, as today:
  typed text, pasted text and data must not start to calculate because the library was updated.
  - It needs `editable` for people to write one, not for one to be calculated.
  - A column of texts in which a text may start with `=` should not have the flag; there is no way to escape it.
  - The flag is ignored, with a warning in development, in a column of texts with a `format`. Formulas read a text as
    it is shown (#886, D5), so a result would be "Paid" among values such as `P`, for the filter and the groups.
  - **Not calculated,** without the component or with the rows of a server (D18): the grid shows the stored text by
    itself, and the functions of the app get a blank. A `format` such as `(v) => v.toFixed(2)` must not meet a text.
    Development warns.
    - For what writes, such a formula is a wrong one: it can be cleared, and undone, but not opened in an editor. A
      fill or a paste of it is refused and counted, as nothing can move its references. The key `=` and "Write
      formula…" do nothing. Its totals are as in D13. `resolve-column.ts` does this from the flag alone.
- **D3. The kind of a cell is the `type` of its column,** as in #886, D5. A formula must give that kind, or a blank.
  So the column still has one kind for its sort, filter and total, and a formula can be checked before it runs.
  - A day is given as `YYYY-MM-DD`, as a calculated column and the date field in an empty cell give it, also where the
    other cells hold a `Date`: the kind of one result cannot depend on what other rows hold. So `format`, `compare`
    and the template of a column of `Date`s with formulas have to take both, and the docs say it.

### How a cell is named

- **D4. By header and address.**

  | Shown               | The cell or cells                                           |
  | :------------------ | :---------------------------------------------------------- |
  | `[Price]`           | of this row, as in #886                                     |
  | `[Price]12`         | of row 12                                                   |
  | `[Price]$12`        | of row 12, also after a copy (D7)                           |
  | `[Price]2:[Price]5` | from row 2 to row 5                                         |
  | `[Price]$1:[Price]` | from row 1 to this one                                      |
  | `[Price]"R-12"`     | of the row with that key; shown when the key has no address |
  - Not letters such as `B12`: columns are hidden, moved and pinned by each person, so a letter would name another
    column in each view. A header is what people see, and #886 taught them to write it.
  - What names the row is a part of the piece that names the column: `$` and digits, or a key in quotes, directly
    after the bracket. So in `MIN([A]1,5)` the comma is between arguments, also where it is the decimal sign, and `[A]
12` with a space is wrong. `[A]0` and `[A]012` are no addresses.
  - A range is what is between its two ends in the sheet, whichever comes first. Both are of one column. It can be
    only an argument of the functions of D11.
  - `[Name]" kg"`, with a forgotten `&`, is read as a key: "There is no row “ kg”; texts are joined with &".
  - Formulas cannot name a calculated column; the message says so.

- **D5. The address is the place in `rows`, and the column of row numbers shows it.** With a sort or a filter the
  numbers of the sheet stay with their rows, as in a spreadsheet: 7, 2, 12. A number that followed the view would name
  another cell after each click on a header.
  - This amends #883, D2: with `wj-grid-formulas` bound, and a column with `formulas`, a `rowNumber` column shows
    addresses. Otherwise it is as before.
  - They are written without a sign for thousands, 1234, and the column is as wide as the count of `rows` needs, also
    with a filter. A person who types what is on the screen, `[Amount]1,234`, would get row 1 and the number 234.
  - Every row object in `rows` has an address, wherever it is drawn: also a pinned one, and children that a tree
    loaded into `rows`. Pinned rows that are not in `rows`, such as one of totals, have none and no number. They can
    have formulas, `=SUM([Amount]$1:[Amount]$9)`, but no other cell can name theirs.
  - Without a `rowNumber` column people can still write `[Price]`, and use the pointer (D20). The docs put one in.

- **D6. Stored with ids and row keys.** The rows are sorted by the app, inserted and removed, so an address cannot be
  saved. The stored text has the key, in quotes, and `$` stays: `=SUM([price]"R-2":[price]"R-5") * [rate]$"R-1"`.
  - A key is found as a text: `rowId` 12 is stored as `"12"`. If two rows have the same text the first one counts, and
    development warns.
  - An address with no row is wrong when it is written: "There is no row 120".
  - A stored key without a row stays in the text and is shown as `[Price]"R-12"`. The text of a formula that is opened
    and saved without a change is the same. When the row comes back, so does the result.
  - Rows inserted between the ends of a range are in it. When the row of an end is removed the formula is wrong, and
    does not shrink on its own: the grid does not see the removal, only rows without it.
  - Without `rowId` there is no key: then a formula can name cells of its own row only, and the message says that the
    app must give a `rowId`.
  - **What the app must keep,** as formulas are saved. The docs say it first, next to D1:
    - `rows` is the whole sheet, in an order that is saved: a range is what is between two rows. An app that filters
      or pages `rows` itself gets the sums of what it gives.
    - A row key, like the id of a column, is for good. It is not used again for another row, and a key that the server
      replaces must be replaced in the formulas too. The docs have the grammar of the stored text for that.
    - A row dragged to another grid (#289) takes its formulas along, where its keys mean nothing or other rows. The
      app gets the row and decides.

### Copying

- **D7. A fill repeats the formula, and moves its references.** From row 4 to row 6 each `[Price]3` becomes
  `[Price]5`. The distance is the one between the addresses, so it does not depend on the sort and the filters of the
  moment. `$` and references to the own row do not move.
  - A copied block keeps, for each formula, the references as distances, taken when it was copied. So rows that are
    added before the paste do not change what it means.
  - A reference that would leave the sheet has nothing to name: the target cell stays as it is, and is counted among
    the refused ones, which the grid announces today.
  - To or from a row without an address only references to the own row and those with `$` can be copied.
  - A key without a row has no distance. It is copied as it is, and the copy shows the same error.
- **D8. Columns do not move.** `[Price]3` copied two columns to the right is still a price. In a spreadsheet the
  letter moves, because it is a place; a header is a name, and the names of tables in spreadsheets do not move either.
  - The issue asks for references that move "as in a spreadsheet". This is a difference, and the docs say it.
- **D9. What a paste puts in a cell,** by the first line that applies:

  | From                               | To                       | What the cell gets                             |
  | :--------------------------------- | :----------------------- | :--------------------------------------------- |
  | a cell of this grid with a formula | a column with `formulas` | the formula, moved, if it gives the right kind |
  | the same                           | any other column         | the result, read as text, as today             |
  | a text that starts with `=`        | a column with `formulas` | the formula, read as if it was typed           |
  | anything else                      | any                      | as today                                       |
  - These lines come before the one of #277 that leaves a cell alone when it shows the pasted text already. Over a
    formula, 42 takes the place of the formula also if that gives 42, in a column that can read a pasted 42 (#277).
  - The text on the clipboard is the shown result, so other programs get values. The grid knows its own copy by that
    text, as today. If the same text is copied in another program afterwards, the formula is pasted. This is accepted.
  - A formula that is wrong by its form, names or kinds is refused and counted. One that makes a circle is written and
    shows its error (D13): in a block, whether there is a circle is known only when all the cells are in. So is one
    that is right and reads a wrong cell.
  - A formula that is refused leaves its cell as it was, so the rest of the block is read again with that.

- **D10. A formula is a value like the others for what writes.**
  - Delete clears a cell with a formula, right or wrong, if the cell can be edited. In a column whose own cells cannot
    be cleared, such as yes/no, it writes `null`; with no formula among the marked cells the key does nothing there,
    as before.
  - A row dragged to another group gets the group's value, which is a result and never a formula. If the cell that
    would change has a formula itself, the row cannot be dropped there, as with a cell that is not editable.

### The language

- **D11. `SUM`, `AVERAGE`, `COUNT`.** They come to calculated columns as well, where `SUM([Jan], [Feb])` leaves the
  blanks out and `+` does not.

  | Function                        | Takes                              | Gives                             |
  | :------------------------------ | :--------------------------------- | :-------------------------------- |
  | `SUM`, `AVERAGE`                | numbers; blanks are left out       | a number; blank if all are blank  |
  | `COUNT`                         | any kind                           | how many are not blank            |
  | `MIN`, `MAX` (there since #886) | numbers, or dates; blanks left out | that kind; blank if all are blank |
  - Each takes two or more values, or at least one range, with or without values beside it. A single value is wrong,
    as in #886 for `MIN`: `MIN(1,5)` in Italian is one number, and must not pass in silence.
  - In a calculated column a name with a row, and a range, are wrong: "Other rows can be used only in a cell".
  - There a text directly after a column, as in `[Name]" kg"`, stays what it was, a sign that is missing: no key is
    meant, so other rows would explain nothing.

- **D12. The rest is that of #886:** blanks (D6 there), the kinds, equal numbers, days, texts. A division by zero is a
  blank. A formula that is only `""` is a blank of any kind; in a calculated column it stays a text.

### Wrong formulas

- **D13. A formula typed by a person is not accepted while it is wrong; one that becomes wrong is shown as such.** The
  editor says why and stays open (D15). A formula in the rows can be wrong all the same: a column or a row went away,
  the app restored any text, or a paste made a circle. Then:
  - Its result is a blank, and `format` is not asked for it: it could write "€0.00". There is no text such as `#REF!`
    among the numbers, as in #886.
  - The cell has the sign of #280 and its message, "Cannot be calculated: there is no row “R-12”; texts are joined
    with &". The problem of the formula comes before a `cellError` of the app. So the pointer, the keyboard and a
    screen reader reach it in the way they know, and it is announced when a change of the user causes it.
  - **What reads a wrong cell does not go on as if it were empty.** A total without one of its values looks right and
    is not.

    | What reads it                                                         | What it shows                                                        |
    | :-------------------------------------------------------------------- | :------------------------------------------------------------------- |
    | another formula                                                       | it is wrong too, and names the cell: "[Price]4 cannot be calculated" |
    | a calculated column, also through another one                         | a blank in that row, with the sign and the same message              |
    | a total over either of them: of a group, of all rows, of marked cells | a blank; the `aggregate` of the app is not called                    |
    | sort, filter, groups, find                                            | a blank                                                              |
    | a file                                                                | what is on the screen: blanks, for the totals too                    |

  - A key without a row that was in the text when it was opened is accepted: a person may correct one part of a
    formula and leave the other. A new one is refused, also when its row went while the field was open.
  - A formula that is right and reads a wrong cell is accepted too: the other cell can be repaired next.
  - A formula with more than one thing wrong says the first of: its own fault (form, names, kinds, a missing row), a
    circle, a wrong cell that it reads. Of these it names the first one in its text, and in a range the first in the
    sheet. As for circles (D14), a cell counts also when it is in the branch of an `IF` that is not taken.
- **D14. Circles are found from the text,** not while calculating: `=IF([A]1 > 0, [B]1, 0)` reads `[B]1` in any case.
  So whether a formula is right does not change with the values. All the cells of a circle say "This formula reads
  itself, also through others"; the cells that read them name one of them, as in D13. A formula with a missing row
  still has its other references, so its neighbours do not change what they say because of it. One that is past a
  limit of D22 keeps those to single cells, not its ranges.

### Writing one

- **D15. A field for formulas,** a kind of field of its own. It opens in a cell with a formula by the ways that open
  an editor today, and with the key `=` on any cell of a column with `formulas` that can be edited. Also on one of
  dates, yes/no and options, whose own field has no place for a text.
  - It looks like the panel for long texts: several lines, a font of one width, left to right in every language,
    without corrections by a phone. The stored text has at most 2,000 characters; #886 has 1,000, but a key can be
    long.
  - It is under the cell, or above it where there is no room, and not over it as the panel for long texts: a formula
    most often names cells of its own row, which must stay free for a press (D20).
  - Under the text is a line with the result, "Result: 42.00" or "Result: blank", or with what is wrong. It describes
    the field, and is a `role="status"` that changes half a second after the last key, as in the dialog of #886.
  - Enter and Tab keep, Escape cancels, as in the fields of one line. A long formula goes on in the next line by
    itself, and there is no key for a new line.
  - With something wrong it stays open, as after a refusal of `validate`, and the wrong part is selected.
  - Without the `=` at the start, what is typed there is a value, read as the own editor of the column reads it: by
    `parse`, or else as a number or a text, also where the column has a `format`. So a number replaces a formula in
    one step. Yes/no and options are read as a paste reads them, by their text. A day is written `2026-12-31`, as a
    paste cannot read days. An empty text clears the cell.
  - A number or text field in which people typed `=…` by another way, such as F2 and Home, is read as a formula too.
  - What an editor of the app gives (`editor` with a template) and the value of an option are data of the app: a text
    with `=` among them is stored as it is, unchecked, like a formula in its rows.
  - The field closes when nothing calculates any longer, as when `wj-grid-formulas` goes. What was typed is not saved,
    and that is announced. A field of the grid stays, and takes no formula from then on.
  - The menu of the cell (`cellMenu`), where the app has it, has "Write formula…" beside "Edit". It is the way for a
    finger, which has no key `=` before a field is open. A cell with a formula has only "Edit", which opens the
    same field.
  - **Addresses stay as they were when the field opened,** for what is read and for a press on a cell. Otherwise a row
    that comes above meanwhile would turn the `[Price]12` on the screen into another cell. The column of row numbers
    shows those addresses too, for as long as the field is open; a row that came later has no number until then.
- **D16. `validate` gets the result,** as a rule such as "not below zero" is about it. It is not asked for a blank
  one, nor when a cell that the formula reads changes later. `parse` is not used for a formula.
  - In a fill or a paste, the results are those with the whole block in place. It is asked once for each cell: the
    others are not asked again when one is refused.
- **D17. Files have the results,** in Excel and CSV. A formula in the file would need the hidden and filtered rows
  that it reads, and letters for names. And #290 promises that no text of a grid runs in the program that opens the
  file (D7 and D9 there): that stays true for everything, with no exception for the grid's own formulas.
- **D18. With the rows of a server nothing is calculated.** The grid has one page, and an address or a range on it
  would mean something else on the next. See "not calculated" in D2. A server that wants formulas sends results.
- **D19. Results for the app:** `resultOf(row, columnId)`, a method of the component, reads signals, so it works in a
  template and in a `computed`. `getTable()` has results too, as it has what is shown. An app that saves results next
  to the formulas reads them after the change is in its rows. A `value` or `rows` that reads `resultOf` would be a
  circle of signals: the docs forbid it, and Angular's own error ends it.
- **D20. Pointing.** While the field is open and a value can come at the cursor, a press on a cell writes its
  reference there: at the start, after an operator, a bracket, a separator or the `:` of a range. Otherwise a press
  ends the editing, as today.
  - A cell of the same row gives `[Price]`, another one `[Price]12`. A range is a press, `:` and a press, also with a
    finger. Dragging over rows 7, 2 and 12 of a sorted view could not say which rows are meant.
  - Directly after a press, another press replaces that reference. A press replaces what is selected too, such as the
    part that is wrong (D15), if a value can be there.
  - The field keeps the focus. A cell that cannot be named (D4, D5) ends the editing, and so does a press on what is
    in a cell, such as the button that opens a row: it does what it always does.
  - The field covers about three rows next to the cell, over its own width. People write the names of those cells: a
    scroll moves them with the field. When the cell of the field is out of view, the field stays at the edge of the
    grid, over the header or under the last row, so the end of a long range can be pressed.
  - A press leaves people their Ctrl+Z: the reference goes in as if it were typed.
  - With the keyboard people write the header and the number: both are on the screen.
- **D21. A cell with a formula says so to a screen reader,** with `aria-description="Formula"`, after the note of the
  row (#883) where the cell has one. There is no mark: a column of formulas would be a column of marks.

### Calculating

- **D22. An engine in `core/logic`,** pure and without Angular. It works on one **revision** of the sheet: the values
  as they are after a change.
  1. **Read.** One `computed` for each column has the values of all its cells, those of texts as they are shown. The
     `computed` of the revision reads those of the columns with `formulas`, and of the columns that their formulas
     name. So a signal that a `value` of the app reads is seen, whoever asks for a result. Every `value` and
     `resultOf` reads the revision first. A formula in a pinned row, one that is being typed or one in a pasted block
     can name one more column: they read its `computed` themselves.
  2. **Understand.** The tree of a text is kept as long as some cell has that text, so after a change only new
     formulas are read. A name is looked up by row and column. The limit on the ranges of the sheet is counted here,
     by row and then in the order of the columns of the app.
  3. **Calculate** when a cell is asked for, and keep the result for this revision. A drawn page calculates its cells
     and those they read; a sort all.
  - The issue asks to calculate again only what depends on a change. To find that, the grid would keep the reverse of
    every reference, millions with ranges, and save only the running of small functions: steps 1 and 2 are needed
    anyway. So a revision starts without results, and the goal is a time. If the bench misses it, the engine can keep
    them without a change outside it.
  - One pass, without recursion, orders the cells that are needed and finds the circles, which are the strongly
    connected parts. A part of one cell is a circle only if the cell names itself. Whichever cell of a circle is asked
    first, the pass finds all of it. So a running total over 50,000 rows, `=[Total]3 + [Amount]4`, does not end the
    stack, and what a cell says does not depend on which was asked for first.
  - A range is one step in that pass, between the formulas that have it and its cells, and equal ranges are the same
    one. So 50,000 cells with their share of one total, `=[Part]/SUM([Amount]$1:[Amount]$50000)`, are 50,000
    references and not 2.5 billion. A range over a column without formulas has nothing to follow. Its sum, count,
    smallest and largest, and its first wrong cell, are kept for the revision. A function gets it as something to
    walk, not as 100,000 arguments.
  - A row object that is not in `rows` is calculated for itself, with its own cells read from the object: a pinned
    row, or one from before a change that the flash compares. Its ranges are held to the limit of the sheet on top of
    those of the sheet, but not counted for the other such rows: the order in which they are asked for does not
    matter. Its results are not kept: a revision does not end when a signal changes that only this row reads.
  - `TODAY()` is one day for the whole revision.
  - Trying a formula, for the line under the field and for `validate`, is a revision with some cells replaced.
  - Limits, for the texts in the data as well: 2,000 characters stored, with the `=`, 100 levels and 1,000 nodes;
    100,000 cells in the ranges of one formula, and 5 million in the different ranges of the sheet, counted in its
    order. Past a limit the formula is wrong, "too long" or "reads too many cells". One that would pass the last limit
    is refused while it is written. A running total as a range that grows, `SUM([Amount]$1:[Amount])`, gets there at
    about 3,000 rows; the docs show the one above.

### How it is built

- **D23. A component, a port and two values.**
  - `features/formulas/wj-grid-formulas.ts` has `for` and `texts`, binds in `ngOnChanges`, one for each grid, as
    `wj-grid-calculated-columns` does.
  - **The columns.** The component gives the grid its columns, with those that have `formulas` replaced. `value` of a
    replaced one gives the result, and `cellError` the problem of the formula before that of the app. What reads a
    cell calls these today, so most of it needs no change. The list is a new one only when the columns or the language
    change; what changes with the rows is the `computed` of D22.
  - The order is: the `columns` of the app, the replaced ones, the calculated ones of #886, the columns of the grid.
    Both places in `grid/wj-grid.ts` that read `columns` for the calculated ones read the replaced ones. The port has
    only inputs of the app, never what comes from all the columns or from the shown rows: that would be a circle.
  - **The stored value.** `ResolvedColumn` gets `stored(row)`, which is `value(row)` in a column without formulas, and
    `isWrong(row)`. The replaced column carries both under a symbol that is not public, and a calculated column its
    `isWrong`.

    | File                                                            | What changes                                                                                         |
    | :-------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------- |
    | `core/logic/cell-editor.ts`, `features/editing/cell-editing.ts` | a formula can always be edited; the field starts from its shown text; `previous` is stored           |
    | `core/logic/cell-clear.ts`                                      | a formula can always be cleared (D10)                                                                |
    | `core/logic/cell-fill.ts`, `cell-paste.ts`, `parse-text.ts`     | the source, "the same" and `previous` are stored; `validate` gets the result                         |
    | `features/cell-selection/cell-clipboard.ts`                     | keeps lifted formulas beside the exact values; the text and the kind for HTML are of the result      |
    | `core/logic/group-moves.ts`                                     | keys, tests and the written value are results; `previous` is stored; a formula is not writable (D10) |
    | `features/history/cell-history.ts`                              | whether an undo still fits is asked of what is stored                                                |
    | `features/validation/cell-errors.ts`                            | compares what is stored with what was sent                                                           |
    | `grid/cell-flash.ts`, `core/logic/changed-cells.ts`             | a formula cell has changed when its stored text has                                                  |
    | `core/logic/aggregates.ts` and who calls it                     | a total over a wrong cell is a blank                                                                 |
    | `core/logic/marked-totals.ts`, `grid/grid-status.ts`            | the same for marked cells: they get the columns too, not only values                                 |
    | `core/logic/expression-set.ts`, `features/calculated-columns/`  | a row is wrong if a column that its text names is wrong there: a blank, `cellError` and `isWrong`    |

  - One function makes `{ row, columnId, value, previous }` for all that write, so that no one of them can take the
    result for `previous`.
  - **The port,** of `unknown` rows as the others:

    ```ts
    /** What `wj-grid-formulas` gives the grid. */
    export interface CellFormulas {
      /** The columns of the app, those with `formulas` replaced. */
      readonly columns: Signal<readonly WjGridColumn<unknown>[]>;
      /** The number of a row in the sheet, or in the open draft (D15); `null` without one. */
      addressOf(row: unknown): number | null;
      /** Opens a cell for writing, with the addresses as they are now; `null` when nothing is calculated (D2). */
      open(place: FormulaPlace): FormulaCell | null;
      /** Takes the formula of a cell, with its references as distances. */
      lift(place: FormulaPlace): LiftedContent;
      /** Reads what a block writes, with all of it in place. */
      readBlock(entries: readonly FormulaEntry[]): readonly FormulaReading[];
      readonly texts: Signal<WjGridFormulaTexts>;
    }

    export interface FormulaPlace {
      readonly row: unknown;
      readonly columnId: string;
    }

    /** A formula that moves; `null` where formulas are not calculated: it can be placed nowhere (D2). */
    export interface LiftedContent {
      readonly lifted: LiftedFormula | null;
    }

    /** What a block puts in a cell: a formula that moves, a text to read, or a value. */
    export interface FormulaEntry extends FormulaPlace {
      readonly content: LiftedContent | { readonly text: string } | { readonly value: unknown };
    }

    /** What a text is, read as a formula of a cell. */
    export interface FormulaReading {
      /** `null` when the cell may not get it: not the same for what is typed and what a block writes (D9, D13). */
      readonly stored: string | null;
      readonly result: unknown;
      /** Also for one that is accepted: a circle in a block, a wrong cell that it reads. */
      readonly problem: {
        readonly text: string;
        readonly start: number;
        readonly end: number;
      } | null;
    }

    /** A formula that is being written. */
    export interface FormulaDraft {
      /** The text as people read it; empty in a cell without a formula. */
      readonly shown: string;
      read(text: string): FormulaReading;
      /** What a press on a cell writes in place of a part of the text; `null` when it ends the editing. */
      referenceTo(place: FormulaPlace, text: string, part: TextPart): string | null;
      /** The field is gone: kept, cancelled or destroyed. The addresses are live again. */
      close(): void;
    }

    /** A cell in which a formula can be written; the addresses stay as they are until it is closed. */
    export interface FormulaCell {
      /** What a text puts in the cell: a formula if it starts with `=`, or else a value. */
      outcome(text: string): GivenValue | Refusal;
      /** The field for formulas; a field of the grid can be on the cell in its place. */
      field(start: FormulaFieldStart): FormulaEditor;
      close(): void;
    }

    /** The field for a formula, an `EditorField` that the component draws. */
    export interface FormulaEditor extends EditorField {
      readonly kind: 'formula';
      readonly start: string;
      readonly template: TemplateRef<unknown>;
      /** Shows why the text is refused; whether the field did not say it already. */
      explain(refusal: string): boolean;
      /** Whether a press on a cell writes its reference (D20). */
      takes(place: FormulaPlace): boolean;
      point(place: FormulaPlace): void;
    }

    /** What a grid gives `wj-grid-formulas`. */
    export interface CellFormulasPort {
      bind(formulas: CellFormulas, onGone: () => void): (() => void) | null;
      /** The input, as the app gave it. */
      readonly appColumns: Signal<readonly WjGridColumn<unknown>[]>;
      /** The columns that people calculate, which formulas cannot name (D4). */
      readonly calculated: Signal<readonly NamedColumn[]>;
      /** All the rows of the app, in its order. */
      readonly rows: Signal<readonly unknown[]>;
      /** `null` without a `rowId`. */
      readonly rowId: Signal<((row: unknown) => string | number) | null>;
      readonly isRemote: Signal<boolean>;
      readonly intl: Pick<WjGridIntl, 'locale' | 'texts'>;
    }
    ```

  - `grid/formula-places.ts` has the one place for it, as `grid/calculated-places.ts`, and says "no formula" when it
    is empty. The features ask it, and never the component.
  - The field of D15 is drawn by the component: the grid puts the template of a `FormulaEditor` in the cell, and hears
    its keys as those of any other field. So only the apps that use formulas have its code. `FormulaDraft` stays
    behind it, in `features/formulas/`.
  - The selection of the text, to select what is wrong and to write at the cursor, stays between `FormulaField` and
    the component that draws it: the grid needs only `takes` and `point`.
  - `storedExpression` leaves out the `=` and has a fixed limit: the code of formulas puts the `=` back, and gives its
    own limit.
  - **The texts.** The words for what is wrong are needed by both components. They go to a set of their own,
    `WjGridExpressionTexts`, which `WjGridCalculatedTexts` and the new `WjGridFormulaTexts` extend, with
    `WJ_GRID_FORMULAS_EN` and `WJ_GRID_FORMULAS_IT`. `problem-text.ts` moves from `features/calculated-columns/` to
    `core/logic/`. The new functions and faults are new required members of `WjGridCalculatedTexts`. No version with
    that type is on npm yet; if one goes out before PR 1, they are optional, with English in their place.

## Alternatives

- **The formulas in a model of the grid,** by row and column, with the results in the rows. The numbers of the app
  stay numbers. But there would be two things to save, that must agree; the results would be written to the rows by
  the grid after each change, in cells that nobody edited; and undo, paste and a removed row would each need a second
  path.
- **A field of the row for the formula,** named by the column. The same two things to save, in one place.
- **A signal for each cell,** and Angular finds what depends on what. It is less code, but it calculates by recursion,
  which ends the stack in a long chain, and React and Vue (#796) could not use it.
- **Addresses that follow the view.** See D5.
- **`[@Price]` for this row, `[Price]` for the column,** as in tables of spreadsheets. `[Price]` is this row's cell in
  #886, and the two must read the same.
- **Zero for a wrong cell, or an error text as value.** See D13.
- **A bar above the grid with the formula of the active cell.** It takes a line from every grid, far from the cell on
  a wide screen. F2 shows the formula where it is.

## Risks

| Risk                                                                 | Mitigation                                                                                       |
| :------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------- |
| Code of the app reads `row.price` and gets a text                    | D1; the docs show `value` and `resultOf`                                                         |
| A part of the grid that writes reads `value`, and replaces a formula | the table of D23; a spec for each way to write, on a cell with a formula, that checks `previous` |
| A revision is slow in a large sheet                                  | the goal of 100 ms, and a scenario of the bench for it                                           |
| Keys that the app changes or uses again                              | D6; the docs start with what the app must keep                                                   |
| The last row of a sum is removed, and the sum is wrong               | the message names the row; the docs propose a total of the grid for whole columns                |
| Formulas of one person stop the page of another                      | the limits of D22; the interpreter of #886 runs no code                                          |
| People expect the column to move in a copy                           | D8; the docs say it next to the table of the references                                          |

## Implementation Plan

Four PRs. `main` publishes a beta at each push, so nothing of this is exported before fills and pastes move the
references: a formula copied without that would be saved wrong for good.

**1. The language and the engine** (D3, D4, D6, D7, D11, D12, D14, D22). Only calculated columns change: three
functions.

| File                                                                                 | Change                                                |
| :----------------------------------------------------------------------------------- | :---------------------------------------------------- |
| `core/logic/expression-{tokens,tree,check,functions,gathering,notation,set}.ts`      | rows, `$`, `:`, ranges, `SUM`, `AVERAGE`, `COUNT`     |
| `core/logic/formula-text.ts`, `formula-problem.ts`                                   | a formula stored and shown; what can be wrong in it   |
| `core/logic/sheet-rows.ts`, `formula-sheet.ts`                                       | addresses and keys; the values; a try                 |
| `core/logic/formula-reader.ts`                                                       | texts that are understood, kept while a cell has them |
| `core/logic/formula-{node,cell,range,column,links}.ts`                               | the cells and ranges of a revision, and the limits    |
| `core/logic/formula-order.ts`                                                        | what to calculate first, circles                      |
| `core/logic/formula-revision.ts`                                                     | results and problems                                  |
| `core/logic/formula-moves.ts`                                                        | references as distances and back                      |
| `core/i18n/expression-texts.ts`, `calculated-texts.ts`, `core/logic/problem-text.ts` | the shared words, with the new ones                   |

Specs: each row of the tables of D4 and D11, in English and Italian; stored to shown to stored, with keys that have
quotes, and without a row; results compared with those of a plain recursive calculation over random sheets; a chain of
50,000; circles that share cells, asked in each order; 50,000 formulas over the same range; each limit; random texts
never throw.

**2. The results** (D1, D2, D5, D10, D13, D17 to D19, D21, D23). Not exported: `formulas` is `@internal`, and the
specs import the component by its path.

| File                                                                                       | Change                                      |
| :----------------------------------------------------------------------------------------- | :------------------------------------------ |
| `core/contracts/cell-formulas-port.ts`, `core/services/grid-ports.ts`                      | the port                                    |
| `core/model/wj-grid-column-base.ts`                                                        | `formulas`, not public yet                  |
| `grid/formula-places.ts`, `grid/wj-grid.ts`, `grid/row-numbers.ts`, `grid/dev-warnings.ts` | the place, the columns, addresses, warnings |
| `core/logic/resolve-column.ts`, and the table of D23 but for fill, paste and the editor    | `stored`, `isWrong`                         |
| `features/formulas/`, `core/i18n/formula-texts.ts`                                         | the component, `resultOf`, the texts        |
| `wj-grid-bench`                                                                            | a running total: an edit, a sort by results |

Specs on a real grid: sort, filter, quick filter, find, group, total, status, file, copy and a calculated column read
results, right and wrong ones; delete, undo, redo and a drag between groups; an edited cell draws the others that read
it; addresses above 1,000, with a sort, a filter, groups, a tree and pinned rows; `value` with a signal; the component
that comes late, goes, or is a second one; rows of a server.

**3. Copying and writing** (D7 to D9, D15, D16). The feature is exported here.

| File                                                                                    | Change                       |
| :-------------------------------------------------------------------------------------- | :--------------------------- |
| `core/logic/cell-fill.ts`, `cell-paste.ts`, `features/cell-selection/cell-clipboard.ts` | formulas that move           |
| `core/logic/cell-editor.ts`, `features/editing/`, `core/contracts/formula-editor.ts`    | where the field opens        |
| `features/formulas/`                                                                    | the field, the line under it |
| `core/model/wj-grid-column-base.ts`, `public-api.ts`                                    | both are public              |

**4. Pointing and docs** (D20).

| File                                                                   | Change                                  |
| :--------------------------------------------------------------------- | :-------------------------------------- |
| `core/logic/formula-insertion.ts`, `features/formulas/`                | where a press writes, and what          |
| `features/editing/cell-pointing.ts`, `grid/wj-grid.ts`                 | which presses are for the formula       |
| `core/services/editing-popover.ts`                                     | the field under its cell                |
| `wj-grid-docs`: a page "Formulas"; `wj-grid-examples`: `cell-formulas` | docs, with the table of D4; the example |
| `docs/designs/README.md`, `docs/analysis/10-wj-grid.md`                | the entry, the roadmap                  |

Specs of 3 and 4: every line of D15 by key and by pointer, for each kind of column; each line of the table of D9, and
an equal number over a formula; `validate` in a block; a fill in a sorted and filtered view; rows that come while the
field is open; where a press writes and where it ends the editing; a row that is edited as a whole; the focus and what
is announced; accessibility.

Each PR updates the READMEs and the API report.

By hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark, right to left, touch, the three engines; a
page with a strict policy; the size of a built app without the component; the time of a change in 50,000 rows.
