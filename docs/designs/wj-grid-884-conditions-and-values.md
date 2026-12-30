# wj-grid #884: a column filtered by conditions and by values together

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-31
- **Issue:** [#884](https://github.com/wojciechjablonski96/wj-grid/issues/884)
- **Builds on:** [#272 column filters](./wj-grid-272-column-filters.md) (D2, D3, D10: the model),
  [#273 filter interface](./wj-grid-273-filter-interface.md) (D3, D6 to D12: the dialog and the words),
  [#283 server rows](./wj-grid-283-remote-rows.md) (D10: values given by the app),
  [#787 filter across columns](./wj-grid-787-filter-across-columns.md),
  [#788 the promise of 1.0](./wj-grid-788-public-api-review.md) (D7)

Code paths are relative to `projects/wj-grid/src`.

## Overview

A filter of a column has conditions or a set of values, never both. Who writes "starts with A" cannot then
uncheck two of the names: moving to the list replaces the condition.

With this change a filter by conditions can have a set too, and a row must pass both:

```ts
filters.set({
  customer: { conditions: [{ operator: 'startsWith', value: 'A' }], andValues: ['Ada', 'Anna'] },
});
```

## Goals

- The user sets both in the dialog of the column, and reads both wherever the grid says a filter in words.
- Whoever uses one or the other sees the same dialog as today, with one more choice.
- No app that compiles stops compiling (#788, D7).
- A server behind `wjGridRemoteRows` that does not know the new field never gets it.
- Filters saved by earlier versions mean what they meant.

## Non-Goals

- Conditions **or** values. The filter across columns says it.
- Both in one item of the filter across columns: two items in a group say it already (#787).
- Both in the filter row: its one field cannot show them (D8).
- A set of values left out ("all but these"). A set is what is allowed, here as in a filter by values alone.

## Terms

- **The two halves** of a filter: its conditions, and its set.
- **The filter in force:** what takes effect of the filter of a column (#272, D3), as it was when the dialog opened.

## Decisions

### The model

- **D1. One optional field, `andValues`, in `WjGridConditionFilter`.** It has the keys a row may have, as `values`
  of `WjGridValueFilter` does. An optional field in an object that the app gives is what a minor version may add.
  - `join` is among the conditions only. The set is always one more thing to pass, which the name says.
  - `WjGridValueFilter` gets `andValues?: never`, so that code can read `filter.andValues` before it knows which
    form it has.
  - All code that compiles with the two forms of today still does, checked with the compiler. Code that reads a
    filter and does not know the field reads the conditions alone. The docs show how to read both.
- **D2. What takes effect** (`effectiveFilter`): the conditions that fit, and the set. When no condition fits, or
  there is none, the set alone, in the form of a filter by values: `{ values }`, with nothing else. So the
  request, the words, the dialog and the equality never see a filter with an empty list of conditions. An empty
  set matches no row, as today.
- **D3. Saved filters.** The two forms of today are read as they are, and an entry with `conditions` and `values`
  is still wrong and dropped.
  - A wrong `andValues` drops only itself, and so does a wrong key in it. One whose keys are all wrong is a wrong
    `andValues`, not an empty set, which would match no row.
  - When every condition is wrong and `andValues` is right, the entry stays with no conditions, and D2 makes it a
    set. An entry with `andValues` and no list of `conditions` is dropped, as any without one is today.
  - Beside `values` the field is dropped, and the filter by values stays.
  - `dropped` names them `filters.<id>.andValues` and `filters.<id>.andValues.<index>`.
  - A 1.0 that reads a state saved by this version keeps the conditions and drops the set.

### The server

- **D4. `conditionsWithValues` of `wjGridRemoteRows`, `false` by default**, says that the server reads both in one
  filter. It is beside `maxSortKeys`, which says how many sort keys it reads, and works in the same way.
  - Without it `andValues` has no effect, whoever set it: the user is not offered both, and what the app set or
    restored counts as its conditions alone. The set is left out first, then D2 applies: when no condition fits,
    the column has no filter. A warning in dev mode names the column and the option, in this case too.
  - The request, the words and the dialog all come from the filter in force, so they agree. The model keeps the
    field until the user changes the filter of that column.
  - `loadGroups` gets the same `filters`, and the option speaks for both.
  - With local rows there is no option: the grid itself filters. An app that reads the `filters` model and asks
    its own server, without `wjGridRemoteRows`, has local rows for the grid: its users are offered both, and the
    grid filters again what comes. The docs and the changelog name the case.

### The dialog

- **D5. A third choice under "Filter by": "Condition and values".** It shows the conditions, then the list, each in a
  group with a name, not shown: "Condition" and "Values", the words of the other two choices. Those two show and
  apply what they do today, but for what D7 says of a list whose values go and come back. The names were two
  headings, given up for the limit of D10.
  - The group "Values" is the whole half, with its search and "Select all". Today it is the list of checkboxes
    alone, which gives up its role and its name, so that the name is said once.
  - The dialog learns whether both can be asked when it opens, as it learns where the values come from
    (`FilterSubject`).
  - It is offered when the list has values to show (`valuesFrom` is not `nowhere`), the column is not `boolean`,
    and the server can read it (D4). A set of yes, no and blank says all that a condition on a `boolean` column can.
  - It is offered also when the filter in force has both, as the dialog must show what it edits. On a column without
    a list the choices are then "Condition" and this one. The list has the keys of the set, without a count: the
    grid does not know how many rows they have.
  - The dialog opens on it when the filter in force has both. The focus goes to the first field of the
    conditions, or to the first operator when they have no field, such as "is blank".
- **D6. The list shows all the values of the column, whatever the conditions,** as it does whatever the other
  filters (#273, D11). The counts, where there are any, are those of all the rows.
  - A list that followed the conditions would change at each key typed above it. A value hidden while
    unchecked would have to be remembered, and "Select all" and "all are checked, so no set" would mean another
    thing for each condition.
  - The search of the list already finds the values with a text.
- **D7. Apply** clears the messages of the last one, then:
  1. Takes each half that the choice shows. One that the user did not change is that of the filter in force, or
     nothing: also an empty set, and one that covers the whole list.
  2. Reads each half that they did change, as if it were alone: it asks something, it asks nothing (no condition
     written, every value listed checked), or it has a problem (a field to correct, no value listed checked).
  3. Stops at the first problem, the conditions before the list. The focus goes to the field; for the list, to
     "Select all", else to its search, else to the choice.
  4. Joins what is asked. When that is nothing, and the filter in force has only the half that is not shown, it
     writes nothing: choosing another kind is not removing a filter (#273).
  5. Otherwise it writes the result, or removes the filter when the result is nothing; if that is what the filter
     in force asks already, it writes nothing.
  - So from a filter with both, "Condition" or "Values" and Apply keeps only that half, changed or not.
  - On a column without a list, both with the conditions emptied leaves the set alone, which the dialog cannot show
    again: the header says it, and "Remove filter" removes it, as for a set that the app gives such a column today.
  - Conditions are unchanged when the fields hold what they were filled with, compared as today.
  - A list is unchanged when the checked keys are all those checked at first since the dialog opened. Without a set
    in force, the values that came later are among them; with one, they come unchecked.
    Values that the app takes away and gives again, as while it reads them, are no change by the user. This holds
    for "Values" alone too, where today such a list stops Apply.
  - What the user wrote stays while they move among the three choices.
- **D8. The filter row** shows a filter with both as its words, on the button that opens the dialog, as for any
  filter its field cannot hold (#273, D12); also on a `boolean` column.

### The words

- **D9. Two new texts.** `filterBoth(conditions, values)` gives "starts with “A”, and 2 values", in Italian
  "inizia con «A», e 2 valori". The comma sets the conditions apart: "contains “a” or is blank, and 2 values".
  `filterText` gives it, so the header tooltip, its description, the announcement, the menu, the filter row, the
  cards and the side panel have it. `filterByBoth` names the choice: "Condition and values", "Condizione e valori".

### The cost

- **D10. The limit is 1 kB**: `fesm2022/*.mjs` minified with esbuild, then `gzip -9`, against `main` before the change,
  as in #883. The number goes in the PR. The rules, the cleaning, the words and the dialog are parts that the grid
  imports by itself, so every app pays, as for the filters of today. Above the limit, the headings of the two groups
  are the first thing to give up, for a name that only a screen reader hears.
  - **Measured: +1,026 bytes** (+944 of JavaScript in a built app, the bench: 234.6 to 235.6 kB), without the
    headings. With them it was 1,241 before the code was made simpler, and they weigh about 90.

## Alternatives

- **A third form, `{ conditions, values }`.** The shape one would guess, and the first draft of this design. Code that
  narrows with `if (filter.values)` and passes the filter on would stop compiling, which #788 allows only in a major
  version. Entries with both, dropped until now, would begin to act.
- **`exceptValues`, the values left out.** Short for "all but these two", and a new value would pass. But who checks two
  of 5,000 would save 4,998, and a new value would pass there too. It would also be the opposite of `values`.
- **A list always under the conditions, without a choice.** Fewer controls, but each opening would read every
  row for the list, and the dialog would be long on a phone also for those who write one condition. Who moves
  from a condition to values today replaces it; they would find both in force.
- **An array of filters for a column.** General, but it changes what `filters` holds for everyone.
- **Both sent to every server, with a line in the changelog.** Servers that ignore half of a filter would show wrong
  rows with no error.
- **The second half applied by the grid to the page it has.** Pages would have holes, and the count would be wrong.
- **An option of the grid or of the column.** The limit is of the server, and `wjGridRemoteRows` is where the
  app describes it.
- **A list narrowed by the conditions.** See D6.

## Risks

| Risk                                                                                       | Mitigation                                                                          |
| :----------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- |
| App code that reads `filters` by itself ignores the set, and nothing tells it              | the changelog, the docs of the filters and of the server, with code that reads both |
| The option set on a server that reads one half                                             | the docs of the server have the rule and a tested example                           |
| Two names unchecked among 5,000 save 4,998 keys, and a name that comes later does not pass | as for a filter by values today; the docs say it                                    |
| Values checked that no row passing the conditions has: no row                              | the count of the rows is announced, as for any filter                               |
| "All conditions", or "Select all", read as if it included the other half                   | the names of the two groups, which are not shown (D10)                              |
| The dialog is longer on a phone                                                            | it scrolls as a whole, and the list has its own height                              |

## Implementation Plan

One PR.

| File                                                                                                                                                        | Change                                                                  |
| :---------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------- |
| `core/model/wj-grid-filter.ts`                                                                                                                              | `andValues`, and the comments that say "never both" (D1)                |
| `core/logic/{filter-rows,sanitize-filters}.ts`                                                                                                              | what takes effect, what is read (D2, D3)                                |
| `core/model/wj-grid-remote.ts`, `core/remote/wj-grid-remote-rows.ts`, `core/contracts/remote-port.ts`                                                       | `conditionsWithValues` (D4)                                             |
| `grid/{row-model,wj-grid,dev-warnings}.ts`, `core/contracts/filtering-port.ts`                                                                              | the set without effect, the warning, whether both can be asked (D4, D5) |
| `features/filtering/{filter-dialog-state,wj-grid-filter-dialog,value-draft}.*`                                                                              | the choice, the two groups, the focus (D5)                              |
| `features/filtering/filter-answer.ts` (new)                                                                                                                 | pure: the rule of Apply (D7)                                            |
| `features/filtering/{same-filter,simple-filter,filter-text}.ts`                                                                                             | equality, the filter row, the words (D7 to D9)                          |
| `core/i18n/{wj-grid-texts,filter-texts}.ts`                                                                                                                 | `filterBoth`, `filterByBoth` (D9)                                       |
| READMEs, API report, roadmap                                                                                                                                | documentation                                                           |
| `wj-grid-docs`: `rows/filter.mdx`, `data/{server,server-groups}.mdx`; `wj-grid-examples`: `filter`, `server-rows`, `server-groups`, `data/passes-filter.ts` | docs, examples                                                          |

Specs, test first.

- **Pure:** a row that passes both, one, none; `join: 'or'` with a set; conditions that do not fit, some and all;
  no conditions; an empty set. Reading: each line of D3, and the two old forms. Two filters that differ only in the
  set. The words in English and Italian, with one and two conditions, and with an empty set. The filter row's text,
  also `boolean`.
- **Apply:** each step of D7, and by name: a column without a list where only the condition changes; a set that covers
  the whole list, unchanged; an empty set, unchanged; a list still on its way, with a condition; from conditions, "Values"
  with everything checked; from both, each kind alone, with its half unchanged and emptied.
- **The dialog, on a real grid, by keyboard:** the three choices; both applied, reopened, one half changed; the problems,
  one message at a time, with the focus, also when the search finds nothing; the focus on opening, also with "is
  blank"; what stays while moving among the choices; given values that go and come back, and that shrink; a filter with
  both on a `boolean` column and on one without a list.
- **A server:** without the option, a set by the app and one restored have no effect on the request, the words and the
  dialog, and the warning comes once for each column; a set whose conditions do not fit is no filter there; with it, both are offered and are in the request for rows and
  for groups; another `[remote]` with the other answer.
- **State:** save and restore with both; a state of 1.0.
- **Examples:** `passesFilter` with both.
- Accessibility checks of the dialog with both.

By hand: 360, 840 and 1280 px, 200 % text, forced colours, light and dark, right to left, the three engines.
