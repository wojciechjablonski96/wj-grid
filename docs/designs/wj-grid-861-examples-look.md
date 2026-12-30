# wj-grid #861: live examples that look like an application

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (goldfish, 2026-12-30)
- **Date:** 2026-12-30
- **Issue:** [#861](https://github.com/wojciechjablonski96/wj-grid/issues/861)
- **Amends:** [#297](wj-grid-297-documentation-site.md), D2: the examples share a stylesheet for what is around the grid, and the site shows it

Paths are relative to `projects/wj-grid-examples/src`, unless they start with `projects/`, `docs/` or `scripts/`.

## Overview

The live examples are what a visitor sees first of the grid. The buttons and fields around it are the browser's own, and 29 of
the 53 examples show the same eight people as columns of plain text, also where the feature is about something else: a slider
for the hours of a contract, a file of people.

This design gives the examples one stylesheet for what is around the grid, a first example that looks like a page of an application, and
products or orders in eight examples that people do not fit.

## Goals

- No example has an unstyled button or field: light and dark, at 360 px too.
- The first example shows initials, a state, a share as a bar, an amount and a date, and scrolls.
- The code beside an example is only about its feature, and stays within 80 lines (#297, D2).

## Non-Goals

- The look of the grid itself (#854 to #859), and any change of the library.
- New examples, or new features in those there are.
- The examples whose data fits them: shifts, weeks, tasks, visits, units, and the lists of people of D4.
- The language of the browser. The issue asks for amounts and dates in the reader's format, but the examples are in English, as the
  page around them: a date in Italian in an English grid is read with the wrong voice, and a printed page would say it is Italian.
  They keep the format of the grid's locale, `en-US`. The `language` example shows that another locale changes it.

## Decisions

### D1. The shared stylesheet has classes with a name of their own

`styles.scss`, which every example loads already, gets the look of what is around the grid:

| Selector                                                | For                                                                                           |
| :------------------------------------------------------ | :-------------------------------------------------------------------------------------------- |
| `.example-bar`                                          | The controls over or under a grid: a flex row that wraps, with a gap and a margin             |
| `.example-bar > button`, `.example-button`              | Buttons. The class is for one that is not in a bar: in a cell, or in a slot of the grid       |
| `.example-bar > label`                                  | A checkbox or radio button with its text, as high as a button                                 |
| `fieldset.example-bar`, `.example-bar > legend`         | A choice among radio buttons                                                                  |
| `.example-note`                                         | A line under the grid, such as what happened: a margin and a quieter colour                   |
| `.example-badge`, `.example-initials`, `.example-share` | What the cells of the first example draw (D3)                                                 |

`accent-color` on `:root` colours checkboxes, radio buttons and the slider, which stay the browser's. The grid's own have theirs.

**Every class begins with `example-`, and no rule selects a bare element but `:root` and `body`.** The styles of the grid are in
`@layer wj-grid`, so a rule outside a layer wins over them, and the grid has classes called `bar` and `button`, and paragraphs. A rule for
`.bar > button` or `p` would dress the combined filter, the paginator and the note of a tree. A test keeps the rule (D5).

A button has the edge, radius and height of a field of the grid (#859), a background under the pointer, a darker one while pressed, and a ring
on focus. `disabled` and `aria-disabled='true'` look the same. With a coarse pointer it is at least 2.75 rem high, but 1.75 in a cell, whose row has no room for more. Buttons, badges,
circles and bars have a border, which forced colours keep.

The colours are copied from `projects/wj-grid/src/core/styles/_tokens.scss`, as the site does (#860, D1), and for the same
reason. They are custom properties at the top of the file, `--example-*`, never `--wj-grid-*`: an example about the colours of the
grid must not get them from here. When they change there, they are changed here by hand, as a comment says.

The bar replaces the `<p>` around the buttons and the `.bar` that three examples declare each for itself. The `.scss` files that
hold only a margin are deleted.

*Rejected:* a class on every button. It is noise in the code that a reader copies. *Rejected:* a lower layer for the shared styles. The
properties that the grid leaves unset would still reach it.

### D2. The site shows the shared stylesheet beside the examples that use it

A reader who copies an example gets `class="example-bar"` without its styles. `Example.astro` already adds a tab for each file of data that an
example imports. It adds one for `styles.scss` too, when a template of the example has a class that begins with `example-`.

*Rejected:* a link to the file on GitHub, which may be of another version than the site.

### D3. The first example is a sales team

`overview` shows 24 invented sellers in four teams, from `app/data/sellers.ts`:

| Column      | Shows                                                               | `minWidth` | Notes                                                              |
| :---------- | :------------------------------------------------------------------ | :--------- | :----------------------------------------------------------------- |
| Select      | A checkbox                                                          | 3 (fixed)  |                                                                    |
| Name        | The initials in a circle, then the name                             | 11.5       | The row header                                                     |
| Team        | Text                                                                | 8          | Groups the rows. Hidden below 53.5 rem: the rows of the groups say it |
| Target      | `Ahead`, `On track` or `Behind` in a badge                          | 7.5        | Filters, does not sort: its order is that of the next column       |
| Reached     | `84%`, with a line under it as long as the share                    | 8.5        | A `number` of whole percents, with a `format`                      |
| Sold        | An amount in euro, with the sum of the team                         | 7          | `format` and `aggregateFormat`                                     |
| Last sale   | A date                                                              | 8          | Hidden below 45.5 rem                                              |

Without Team the columns take 45.5 rem, with it 53.5. An example in a guide has at least 46 rem in a window of 1280 px, so it shows all
of them but Team; the first page shows Team too. The widths may move a little when they are drawn, and the limits with them. On a phone the
grid scrolls sideways.

- **The state** comes from the percent shown: ahead from 100, behind below 70. So `70%` is never "Behind". The word says it, the colour repeats it.
- **The line** under the number is a pseudo-element, 100% long at most, also for `112%`. No text lies on it.
- **The initials** are drawn from an attribute (`content: attr(data-initials)`) in an `aria-hidden` element. As text they would be in
  the names that the grid makes from the text of the cell, such as that of the checkbox: "Select ARAda Rossi".

The grid has a height of its own and scrolls: the name of a group stays under the header while its rows go by. Sorting, filters, the
menu of the headers, moving and pinning columns and "Selected: n" are as now.

The state, the initials and the amount are functions of `app/data/`, so the component stays under 80 lines. `accessibility/keyboard.mdx` uses the same
example, and gets a new title and height. `first-grid` stays as it is: the simplest code there can be.

`amount()`, in `app/data/amount.ts`, writes a number in euro in `en-US`, and nothing for a value that is not a number: an emptied cell is
`null`, which `Intl.NumberFormat` would write as `€0`.

### D4. Products and orders where people do not fit

`app/data/products.ts` holds eight products of an invented shop. Eight, so the frames keep their height:

| Name            | Category | Cost | Price | Stock | Added      |
| :-------------- | :------- | ---: | ----: | ----: | :--------- |
| Ash desk lamp   | Light    |   24 |    45 |    18 | 2025-03-10 |
| Birch stool     | Seat     |   31 |    58 |     4 | 2024-11-04 |
| Clay mug        | Table    |    4 |    12 |    72 | 2025-06-16 |
| Felt cushion    | Seat     |    9 |    19 |     0 | 2025-09-01 |
| Linen runner    | Table    |   16 |    14 |    25 | 2024-05-20 |
| Oak bench       | Seat     |   96 |   180 |     7 | 2026-01-12 |
| Paper lantern   | Light    |    6 |    16 |    40 | 2025-10-27 |
| Tin candle cup  | Light    |    3 |     8 |     2 | 2026-02-23 |

A stock below `LOW_STOCK`, 5, is low. The one of 0 is sold out.

| Example        | Now                              | Then                                                                                                      |
| :------------- | :------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| `cell-colors`  | Leads, part-time hours           | The row of a product that is sold out, the cell of a low stock                                            |
| `check-cells`  | Hours of an operator             | A price over 500 is refused, one below the cost is marked: "Below its cost"                               |
| `edit-cells`   | A person's contract              | Name, category from a list, price, day                                                                    |
| `cell-editor`  | A slider up to 40 hours          | A slider for the stock, up to 100                                                                         |
| `filter`       | People who work 36 hours or more | Products with a price of 20 or more                                                                       |
| `export-files` | People by role, sum of hours     | Products by category, sum of the stock; `products.xlsx`, `products.csv`                                   |
| `print-rows`   | People by role, sum of hours     | Products by category, sum of the stock                                                                    |
| `pinned-rows`  | The total of the hours           | 20 of the orders of `app/data/orders.ts`, which scroll over the sum of their items                        |

In `cell-colors` the stock is a number that says 0 or 2, so the colour is not the only sign.

The other 21 examples with people keep them or, for `overview`, get D3. Sorting, choosing, searching, selecting or a language read
well with a list of people. *Rejected:* orders in seven more. In frames of eight rows they show less than people do: sorted by status, all the rows in
view are "New".

The guides whose text, titles or snippets name the old data change with it, and so do the labels of `filter` and `edit-cells` on the first page. Their
addresses and headings do not.

### D5. The tests look at the examples, not only at their code

`examples.spec.ts` opens every route already, and the test builder loads the global stylesheet. New checks, for every route:

- **No bare button.** `bareButtons(example)`, in `app/testing/bare-buttons.ts`, gives the buttons that look as the browser draws them. For each it puts a
  `<button>` with the same `type` and `disabled` in the document, compares background, border and radius, and takes it away. It asks nothing
  about whose a button is. It uses no test function, as the build compiles the file too. A button that shows later, "Try again" of `grid-states`, is checked by
  the spec of its example.
- **The accent.** `accent-color` of the root is not `auto`, once: it is inherited.
- **360 px.** The example is put in a block 312 px wide: what a guide leaves on such a phone, without the padding of the page of the example. It is less than the first page leaves. The grid and every visible element that is not in one are
  within its edges, with 1 px of tolerance. What scrolls inside a grid is not measured.
  No header of a column breaks inside a word there. The block is set in Arial, or the font of the same widths that a system has for it: the font of the
  system is wider on some machines of the CI than on any phone.
- **Nothing cut.** No button and no badge goes over the top or the bottom of its cell.
- **Both schemes.** The check of axe runs with `data-theme` of the document set to `light` and to `dark`, and removes it after.

`scripts/examples.test.mjs` reads `styles.scss`: each class in it begins with `example-`, each selector has one or is `:root` or `body`, and no
template of the library has such a class.

## Files

| File                                                                       | Change                                                                                    |
| :------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| `styles.scss`                                                              | The shared look (D1)                                                                      |
| `app/data/sellers.ts`, `amount.ts`, `products.ts`                          | New                                                                                       |
| `app/overview/`                                                            | The sales team (D3)                                                                       |
| The eight examples of D4                                                   | Their data                                                                                |
| The templates with a `<p>` of buttons, a `.bar`, a `fieldset` or a status line | The shared classes; the `.scss` files that are empty then are deleted                     |
| `app/examples.spec.ts`, `app/testing/bare-buttons.ts`, `scripts/examples.test.mjs` | The checks of D5                                                                          |
| The specs of `choose-columns`, `column-sizes`, `filter`, `language`, `move-columns`, `right-to-left`, `select-rows` | They look for `p button`, which goes                                                      |
| `projects/wj-grid-docs/src/components/Example.astro`                       | The tab of D2                                                                             |
| `projects/wj-grid-docs/src/content/docs/`                                  | `index`, `accessibility/keyboard`, `cells/color`, `editing/check`, `editing/edit`, `editing/editor`, `rows/filter`, `rows/pin`, `out/files`, `out/print` |
| `projects/wj-grid-docs/public/share.png`                                   | Drawn again, as it shows `overview` (#860, D6)                                            |
| `projects/wj-grid-examples/README.md`                                      | The shared classes, and which data to take                                                |

## Plan

One pull request, in this order: the checks of D5; the stylesheet and the bars; products and orders; the first example; the guides, the README
and the picture. The check of the buttons fails before the stylesheet. The others may pass at once, so each is seen to fail once, with a fault put in on
purpose.

## Testing

- The checks of D5, and the specs of the examples, changed first where their data or their bar changes.
- `overview`: the checkbox of a row is named after the seller, without the initials; state and share are in words; a group shows the sum of its team; at 40 rem the
  rows are still in groups with Team hidden, and at 60 rem all the columns show.
- `cell-editor` has no spec and gets one: the slider opens and writes the stock.
- `sellers.ts`: the state at 69, 70, 99, 100 and 112. `amount.ts`: an amount, `null` and a text.
- CI runs them in three browsers and against the built package.
- By hand: every example light and dark at 752 and 360 px, forced colours, the site built with `npm run build:docs`, and the first
  page measured again as in #860 (D4).

## Risks

- **A check finds a fault of the library**, such as a contrast in the dark scheme. It gets an issue, and the check an exception that names it.
- **The checks take time** on every route, in three browsers. The jobs have 20 minutes; axe is the slow one, and only it runs twice.
