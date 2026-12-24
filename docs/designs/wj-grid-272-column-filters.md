# wj-grid #272: column filters by type

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm)
- **Date:** 2026-12-23
- **Issue:** [#272](https://github.com/wojciechjablonski96/rota/issues/272)
- **Builds on:** [#260 sorting](./wj-grid-260-sorting.md),
  [#266 grid state](./wj-grid-266-grid-state.md),
  [#269 pagination](./wj-grid-269-pagination.md) (the view rows)
- **Followed by:** [#273](https://github.com/wojciechjablonski96/rota/issues/273) (what the user
  sees and presses), [#274](https://github.com/wojciechjablonski96/rota/issues/274) (quick and
  external filter)

Code paths are relative to `client/projects/wj-grid/src`.

## Overview

The grid sorts its rows but cannot leave any out: an app that filters must do it before it hands
the rows over, once per column type, with its own rules for accents, days and empty values.

This issue gives the grid the filters themselves: a model the app binds, the rules of each column
type, and the place in the row pipeline. It draws nothing. The header menu and the filter row that
write the same model are #273.

```html
<wj-grid [columns]="columns" [rows]="rows()" [(filters)]="filters" />
```

```ts
const columns: WjGridColumn<Person>[] = [
  { id: 'name', header: 'Name', field: 'name', filterable: true },
  { id: 'hired', header: 'Hired', field: 'hired', type: 'date', filterable: true },
  { id: 'role', header: 'Role', value: (row) => row.role, format: roleName,
    valueKey: (role) => (role as Role).code, filterable: true },
];

const filters: WjGridFilters = {
  name: { conditions: [{ operator: 'contains', value: 'citta' }] },
  hired: { conditions: [{ operator: 'between', value: '2026-01-01', to: '2026-06-30' }] },
  role: { values: ['NURSE', 'LEAD'] },
};
```

## Terms

- **Filter:** what one column asks of a row: a list of conditions, or a set of values.
- **Condition:** an operator and what it compares with.
- **Blank:** a value that is `null`, `undefined` or `''`, whatever the column's type.
- **Effective filter:** a filter the grid applies (D3). The others stay in the model, unused.
- **Key:** the text that stands for a value in a set (D6).

## Goals

- An app filters any column by binding one model, and stores it with the rest of the grid's state.
- Text matches as a reader of the grid's language expects: "citta" finds "Città", while in Swedish
  "a" does not find "å".
- 100 000 rows filter by one text condition in under 200 ms on the machine of #268. A target, not
  enforced in CI. Measured with 50 000 rows, from the write to the next frame: 40 to 53 ms, and
  28 ms on a sorted column.

## Non-Goals

- Any control or announcement for the user: #273. Until then only the app writes the model. The
  only new text is `noMatchingRows` (D8).
- The list of values to choose from, with search and counts: #273 is its only reader, so it is
  designed there, on the keys of D6.
- A filter over all the columns, or a function of the app's own: #274.
- Filtering on a server: phase 7. The model is plain data, a start for that request.
- `parse(text, row)`. See D9.

## Decisions

- **D1. One model, by column id.** `filters`, two-way, `WjGridFilters`: a record from column id to
  `WjGridColumnFilter`, as `widths` and `visibility` are. No entry means no filter. Filters of
  different columns combine with "and", so their order means nothing and a record is enough.
- **D2. A filter is conditions or a set.**

  ```ts
  type WjGridColumnFilter = WjGridConditionFilter | WjGridValueFilter;

  interface WjGridConditionFilter {
    readonly conditions: readonly WjGridFilterCondition[];
    /** How the conditions combine. Default 'and'. */
    readonly join?: 'and' | 'or';
    readonly values?: never;
  }

  interface WjGridValueFilter {
    /** The keys a row may have; `null` is a blank value. An empty list matches no row. */
    readonly values: readonly (string | null)[];
    readonly conditions?: never;
  }

  type WjGridFilterCondition =
    | { readonly operator: WjGridTextOperator; readonly value: string }
    | { readonly operator: WjGridOrderOperator; readonly value: number | string }
    | { readonly operator: 'between'; readonly value: number | string; readonly to: number | string }
    | { readonly operator: 'blank' | 'notBlank' };
  ```

  The issue asks for two conditions. The engine takes any number, as a limit would only add a
  rule; #273 offers two.
- **D3. Which filters take effect.** A filter whose column exists and is `filterable`, with the
  conditions that fit the column's type (D4). The others are ignored, not failed: a half-typed
  filter must not empty the grid. A filter left without conditions has no effect.
  - Unfinished, ignored in silence: a text that folds to `''`; `''`, `null` or `NaN` for the other
    types; a `between` with such an end.
  - Wrong, ignored with a warning in development: an operator or a value of another type, a text
    that is no real day, a filter on a column that is not `filterable`.
  - Hidden columns still filter, as they still sort. Filters without effect stay in the model, so
    a saved one survives a column that comes back.
- **D4. The rules by type.**

  | Type | Operators | Compared with |
  | :--- | :--- | :--- |
  | `text` | `contains`, `notContains`, `startsWith`, `endsWith`, `equals`, `notEquals` | the text shown, folded (D5) |
  | `number` | `equals`, `notEquals`, `lessThan`, `atMost`, `greaterThan`, `atLeast`, `between` | the value, a `number` or `bigint`, ordered as in sorting; the condition has a finite `number` |
  | `date` | the same | the local day; the condition has exactly `YYYY-MM-DD`, a real day |
  | `boolean` | none: use a set, `{ values: ['true'] }` | |
  | every type | `blank`, `notBlank`, and a set | |

  - Dates compare by day in local time, as the grid shows them (`toDate`): "equals 5
    March" finds 5 March at 14:30. A day is JSON and has no time zone, which a timestamp has.
  - `between` includes both ends, in either order.
  - A blank value, or one that is not of the column's type (`NaN`, a day that does not exist),
    matches `notEquals` and `notContains` and no other comparison. "Does not contain" is the exact
    opposite of "contains", so a row is always in one of the two.
  - A column with its own `compare` keeps the rules of its `type`: `compare` orders values and
    cannot say what a typed text means. In a `number` or `date` column its values may be objects,
    which those comparisons do not read: it filters by a set, with `valueKey`, and by `blank`.
- **D5. Case and accents.** `Intl.Collator` decides which letters are the same, but it only
  compares whole texts and cannot search inside one. So the cell's text and the condition's are
  folded first, and the folded texts are compared with `includes`, `startsWith`, `endsWith` and
  `===`. Folding brings a text to NFC, then replaces each character `c`; "equal" is the collator's
  answer with `sensitivity: 'base'`, and case changes follow the language (Turkish "I" is "ı"):
  1. a mark that did not compose, a character with no shape (a soft hyphen) or the Arabic tatweel is
     dropped when it equals `''`, else kept;
  2. the plain form of `c` (upper case, NFKD without marks, lower case) when it equals `c`: "é"
     becomes "e" and "ß" becomes "ss"; "å" becomes "a" in English, not in Swedish;
  3. when `c` is still a Latin letter outside a–z, the letter of a–z that equals it, if any: "ł"
     becomes "l" in English, not in Polish;
  4. else `c` in lower case.

  Each distinct character is asked once per language and kept in a map. Known limit: characters
  are folded one at a time, so letters that only count as equal in a group, and the two Japanese
  syllabaries, do not match each other.
- **D6. Keys, for sets.** A set stores keys, not values: values may be objects, and the texts shown
  change with the language. `valueKey?: (value: unknown, row: T) => string` on the column gives
  the key; the name is neutral, as grouping (#285) needs the same key. Without it a `date` column
  gives its day `YYYY-MM-DD`, when the value has one; else a string, number, bigint or boolean is
  `String(value)`; anything else is the text shown. A blank value (`null`, `undefined`, `''`) is always `null` and never
  reaches `valueKey`. Keys compare exactly. Objects whose text is translated need `valueKey`.
- **D7. `blank` and `notBlank`** follow the same meaning of blank as sets: `NaN` or an object is not
  blank, so its row can be found with `notBlank` and by its key.
- **D8. In the pipeline.** `rows → sort → filter → range`, in `RowModel`. #269 foresaw the filter
  first; the rows shown are the same, as ties keep the input order, but this way the sorted list is
  kept while a user types in a filter. The cost: a sort always covers every row, as today.
  - `viewRows` is the sorted list itself when no filter has effect, so an unfiltered grid pays
    nothing;
  - effective filters are compared by value, so a new but equal `filters` does not filter again;
  - `rowCount` and the paginator count the filtered rows; `aria-rowcount` follows the rows shown, as
    in #269. A page past the end is shown clamped, as when the app hands over fewer rows. A write
    by the app does not go back to the first page: only the user's do, from #273;
  - focus on a row that is filtered out moves as it does when the app removes the row;
  - pinned rows are not filtered: the app computes its totals from the rows it wants. They go
    while no data row is left, as in #270 (D2);
  - with every row filtered out the grid is in its empty state (or loading, while `loading`), with
    the app's `wjGridEmpty` content, which can read `filters`. In cards, the state cell is named
    `noMatchingRows`, "No rows match the filters", in place of `noRows`.
- **D9. `parse` waits.** The issue lists `parse(text, row)` as part of the value pipeline. Nothing
  here would call it: conditions hold typed values, and a filter has no row to pass. Its first
  caller is paste (#277), so it is designed there. The roadmap says so in the same change.
- **D10. State.** `WjGridState` gains `filters`. `sanitizeState` keeps entries of the right shape:
  known operators, finite numbers, strings, `null` in a set. A wrong condition or key drops only
  itself; an unknown `join` drops only `join`; an entry that had items and kept none is dropped, as
  is one with both `conditions` and `values`. An empty `values` is right and stays. It does not know
  the columns, so whether a condition fits a type is D3's. A bound `filters` passes the same function before it is applied, in silence,
  as the app may have read it from storage; the model itself is not changed. As for every field, `setState` with a
  state saved before this release clears the filters.

## Alternatives

- **The app filters the rows itself.** It works today, but every app repeats D4 and D5, and #273
  would have nothing to write.
- **A list of filters, as `sort`.** Needed only if order or two filters per column mattered.
- **Comparing text windows with the collator,** exact in every language, but one collator call per
  position: tens of times slower than folding.
- **Typed `Date` values in conditions.** They do not survive JSON.
- **An operator registry** (#307), for filters an app adds by name. No case for it yet: #274 gives
  the app a function.

## Risks

| Risk | Mitigation |
| :--- | :--- |
| Typing in a filter refolds 100 000 texts per key press | about 60 ms measured for texts of 28 characters in Node, 12 ms to match; if a slower machine needs it, the folded texts of a column are kept |
| A `format` that is slow runs for every row, not only for those in view | same cost as sorting a text column; said in the TSDoc of `filterable` |

## Implementation Plan

One PR: apart, the rules would leave public column members that do nothing.

| File | Change |
| :--- | :--- |
| `core/model/wj-grid-filter.ts` | the types of D2 |
| `core/logic/text-fold.ts` | `textFold(locale)` (D5) |
| `core/logic/filter-rows.ts` | which conditions fit (D3), a predicate per type (D4), `filterRows` |
| `core/logic/value-key.ts` | `valueKeyOf` (D6) |
| `core/logic/blank.ts`, `core/logic/sort-rows.ts` | one reading of a number and of a blank value |
| `core/model/wj-grid-column.ts`, `core/model/wj-grid-state.ts` | `filterable`, `valueKey`, `filters`; TSDoc, also the lists of keys safe as grid-wide defaults |
| `grid/row-model.ts`, `grid/wj-grid.ts` | D8; the model |
| `grid/dev-warnings.ts` | the warnings of D3 |
| `grid/grid-state.ts`, `core/logic/{grid-state,sanitize-filters}.ts` | D10 |
| `core/i18n/wj-grid-texts.ts` | `noMatchingRows`, English and Italian |
| `public-api.ts`, `etc/wj-grid.api.md`, the READMEs, `docs/analysis/10-wj-grid.md` | the public side; D9; how matching uses the collator (D5) |
| `client/projects/rota/src/app/dev/patterns` | a grid with app controls bound to `filters`; #273 replaces them |
| `client/projects/wj-grid-bench` | "Measure filtering", by hand: a probe in the CI script would change the set of measurements #271 is calibrating |

Specs, test first: each operator on each type, with blanks; a fitting and an unfitting condition;
"and" and "or"; the folding table (it, de, sv, en, pl, tr, es, ar, el; composed and decomposed); days across a clock
change; keys of each type and `valueKey`; on a real grid: sort and filter, equal
filters do not run again, page clamped, focus on a row that goes, pinned rows, the message, a
hidden column, state round trip and damaged state.
