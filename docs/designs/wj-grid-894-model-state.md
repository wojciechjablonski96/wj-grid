# wj-grid #894: a language model of the app drives the grid

- **Author:** Wojciech Jablonski
- **Status:** Reviewed
- **Date:** 2026-12-31
- **Issue:** [#894](https://github.com/wojciechjablonski96/wj-grid/issues/894)
- **Builds on:** [#266 state](./wj-grid-266-grid-state.md), whose `getState()` and `setState()` do the work, and the words of the filters ([#273](./wj-grid-273-filter-interface.md))

Code paths are relative to `projects/wj-grid/src`.

## Overview

A person writes "the open orders above 1,000, by customer", and the grid shows them. The app asks a language model of
its own choice; the grid gives the two pieces around that call, and never makes it:

```ts
private readonly schema = wjGridStateSchema(this.columns, inject(WjGridIntl));

protected async ask(question: string): Promise<void> {
  const now = this.schema.write(this.api()!.getState());
  const answer = await this.model.ask(question, now, this.schema.jsonSchema); // the app's own call
  const before = this.api()!.getState();
  const read = this.schema.read(answer, before);
  if (read.problems) {
    this.failed.set(true); // or ask once more, with the problems
    return;
  }
  if (read.changes.length > 0) {
    this.api()!.setState(read.state);
    this.page.set(0);
  }
  this.done.set({ ...read, before }); // the words, `cannot`, and a button to take it back
}
```

Without it an app writes by hand the list of its columns and operators for the model, and passes the answer to
`setState`, which checks the shape alone: a column that does not exist, or "contains" on a number, gives a grid that
shows the wrong rows and says nothing to the person.

## Terms

- **Model:** the language model the app calls. It is never a writable signal here.
- **Answer:** the JSON the model gives back.
- **Part:** one of the four things an answer can change: sort, filters, groups, shown columns.
- **Schema service:** a service that makes a model answer in a given JSON schema ("structured outputs").
- **Offered column:** a column that the schema names in at least one part (D2).

## Goals

- One JSON schema, made from the columns, that the schema services of the large providers accept as it is.
- An answer is either applied whole or refused with reasons that the app can send back to the model.
- What changed is said in the words the grid already has, in the language of the grid, and one call takes it back.
- Nothing of the data of the app is in the schema unless the app puts it there. The library sends nothing.
- No cost for an app that does not import it.

## Non-Goals

- The call to a model, a chat, a component (from the issue).
- Changing data, selecting rows, exporting.
- Pivot, combined filter, search, calculated columns, order, widths and pinned columns as parts. A combined filter is
  a tree, and not every schema service takes a recursive schema. The others can be parts later: a new part is a new
  property, and an answer without it stays right.
- Resolving "last month": the app writes the date of today in its prompt, and the docs page says so.

## Decisions

### The function

**D1. One function gives the schema and reads the answer.** They must agree on columns, parts and operators, so they
are made from the same arguments:

```ts
export function wjGridStateSchema<T>(
  columns: readonly WjGridColumnBase<T>[],
  intl: WjGridTextSource,
  options: WjGridStateSchemaOptions = {},
): WjGridStateSchema;

export interface WjGridStateSchemaOptions {
  /** What the model may change; by default all that the columns allow. */
  readonly parts?: readonly WjGridStatePart[];
  /** Ids of columns that the model must not know. */
  readonly without?: readonly string[];
  /** The values of a column that the model may know, by column id. */
  readonly values?: Readonly<Record<string, readonly WjGridFilterValue[]>>;
  /** What else the model should know of a column, such as its unit, by column id. */
  readonly hints?: Readonly<Record<string, string>>;
  /** The most sort keys, for a server that takes few. */
  readonly maxSortKeys?: number;
}

export type WjGridStatePart = 'sort' | 'filters' | 'groupBy' | 'shownColumns';

export interface WjGridStateSchema {
  readonly jsonSchema: Readonly<Record<string, unknown>>;
  read(answer: unknown, state: WjGridState): WjGridStateAnswer;
  write(state: WjGridState): Readonly<Record<string, unknown>>;
}
```

It is a plain function without Angular, with `intl` second as `wjGridSparklineText` has it first. Both take the same
small type, now `WjGridSparklineIntl`; it becomes `WjGridTextSource`, in `core/i18n`, which breaks nobody, as no
release has it yet. `jsonSchema` is plain data, so the app can send it to its own server, where the key of the model
is. An app whose columns change calls the function again, in a `computed`.

**D2. A column is offered for what a person can do with it.** `sort` names the columns with `sortable`, `filters`
those with `filterable`, `groupBy` those with `groupable`, `shownColumns` those that `canHide` allows, with
`alwaysShownId` of the declared columns. Control columns (`isControlColumn`) are never offered: the grid ignores such
flags on them. A part without columns is not in the schema.

`parts` is for what the columns do not tell: rows that are a tree, or a server that does not group.

**D3. Values and hints only from the app.** The schema has ids, headers, header descriptions and types of the columns,
never a value of a row nor the `filterValues` a column declares for its dialog.

- `values: { status: STATUSES }` puts the keys and labels of that list in the schema. The docs page says that they go
  to the service of the model, and that a key is what `valueKey` gives, not the label. A `null` key is left out: blank
  has its own operator. An id whose column cannot be filtered, or an empty list, counts as not given. `without` wins
  over `values` and `hints`, and a column in it is nowhere in the schema, also where it is always shown.
- `hints: { discount: 'A fraction: 0.25 is 25 %' }` is needed where numbers are shown in another form than they are
  stored, because a filter compares the stored number. Without it "above 20 %" gives 20, a valid filter that finds
  nothing.

### The schema

**D4. The shape of an answer.** It is flat, and not the shape of `WjGridState`, whose filters are a record by column
id: schema services take no object with free keys.

```json
{
  "sort": [{ "columnId": "total", "direction": "descending" }],
  "filters": [
    { "columnId": "status", "operator": "oneOf", "values": ["open"] },
    { "columnId": "total", "operator": "greaterThan", "value": 1000 }
  ],
  "groupBy": ["customer"],
  "shownColumns": null,
  "cannot": null
}
```

- `null` leaves a part as it is, a list replaces it (D9 has the detail for filters), and `[]` empties it.
- `ascending` and `descending` are the `asc` and `desc` of the state, spelled out for the model.
- `cannot` is a sentence of the model, in the language of the person, on what was asked and has no place here ("the
  orders of Anna or above 1,000" needs a combined filter). Without it a model that must fill the schema gives
  something near, and the person believes it.

**D5. An item of `filters` is one of these.** Each row is a branch of the schema, there only when a column needs it,
with an `enum` of its column ids and one of its operators:

| Branch         | Columns                                           | Fields after `columnId`, `operator`                             | Filter of the grid                                                                                  |
| -------------- | ------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| text           | text                                              | the six of text; `values`, strings                              | one condition for each; from two on with `join: 'or'`, or `'and'` for `notContains` and `notEquals` |
| number         | number                                            | the six of order; `value`, a number                             | one condition                                                                                       |
| number between | number                                            | `between`; `value`, `to`                                        | one condition                                                                                       |
| date           | date                                              | the six of order; `value`, `YYYY-MM-DD`                         | one condition                                                                                       |
| date between   | date                                              | `between`; `value`, `to`                                        | one condition                                                                                       |
| boolean        | boolean without `valueKey`                        | `is`; `value`, true or false                                    | `{ values: ['true'] }` or `{ values: ['false'] }`                                                   |
| values         | one branch for each column in the option `values` | `oneOf`; `values`, keys of its list, whose labels are described | `{ values }`                                                                                        |
| blank          | all that can be filtered                          | `blank`, `notBlank`                                             | one condition                                                                                       |

A column in the option `values` is in no other branch but the last, so there is one way to say a thing. A key that
comes twice counts once. One condition has no `join`, as when a person sets it, and a `join` beside one condition in a
saved state counts as none.

**One item for each column.** Two items on one column are a problem, and it names the cure: "use one item with several
values, or between". Contradictions ("is Rossi" and "is Bianchi") cannot be said then. What needs two conditions, such
as "contains A but not B", goes into `cannot`.

**D6. Only what all large schema services take,** by the documentation of
[Claude](https://platform.claude.com/docs/en/build-with-claude/structured-outputs/schema-rules), [Azure
OpenAI](https://learn.microsoft.com/en-us/azure/ai-services/openai/how-to/structured-outputs) and
[Gemini](https://aistudio.google.com/docs/structured-output), read on 2026-12-31:

- the root is an object; every object has `additionalProperties: false` and all its properties in `required`;
- a part that may be left as it is has `type: ["array", "null"]`, never `nullable`;
- `anyOf` only for the items of `filters`, never beside `type`; no `oneOf`, `$ref`, recursion, `pattern`, `format`,
  lengths or bounds. What these would say is in a `description`, and `read` checks it;
- few of what is limited: at most 6 unions (16 allowed in older models of one service), 29 properties and 3 more for
  each column in `values` (100 allowed), 4 levels of objects and lists (5 allowed).

The `description` of the root lists the offered columns once, with id, header, type, header description and hint, and
the rules that hold for all: text is compared as shown and without regard to case and accents, numbers and dates as
stored. Descriptions are in English; headers and hints are as given. These columns, with `values` for `status`, give
the schema below:

```ts
[
  { id: 'customer', header: 'Customer', sortable: true, filterable: true, groupable: true },
  { id: 'status', header: 'Status', filterable: true, hideable: true },
];
```

```json
{
  "type": "object",
  "description": "What to change in a table. Text is compared as people see it, whatever its case and accents; numbers and dates as they are stored. Days are written YYYY-MM-DD. Columns: customer (\"Customer\", text); status (\"Status\", text).",
  "properties": {
    "sort": {
      "type": ["array", "null"],
      "description": "The whole sort, first key first. null: as it is. []: no sort.",
      "items": {
        "type": "object",
        "properties": {
          "columnId": { "type": "string", "enum": ["customer"] },
          "direction": { "type": "string", "enum": ["ascending", "descending"] }
        },
        "required": ["columnId", "direction"],
        "additionalProperties": false
      }
    },
    "filters": {
      "type": ["array", "null"],
      "description": "All the filters, one for each column; a row passes all. null: as they are. []: no filter at all.",
      "items": {
        "anyOf": [
          {
            "type": "object",
            "description": "Text that has any of the values; none of them for notContains and notEquals.",
            "properties": {
              "columnId": { "type": "string", "enum": ["customer"] },
              "operator": {
                "type": "string",
                "enum": ["contains", "notContains", "startsWith", "endsWith", "equals", "notEquals"]
              },
              "values": { "type": "array", "items": { "type": "string" } }
            },
            "required": ["columnId", "operator", "values"],
            "additionalProperties": false
          },
          {
            "type": "object",
            "description": "One of these values: open (\"Open\"), late (\"Late\").",
            "properties": {
              "columnId": { "type": "string", "enum": ["status"] },
              "operator": { "type": "string", "enum": ["oneOf"] },
              "values": { "type": "array", "items": { "type": "string", "enum": ["open", "late"] } }
            },
            "required": ["columnId", "operator", "values"],
            "additionalProperties": false
          },
          {
            "type": "object",
            "description": "Whether there is a value.",
            "properties": {
              "columnId": { "type": "string", "enum": ["customer", "status"] },
              "operator": { "type": "string", "enum": ["blank", "notBlank"] }
            },
            "required": ["columnId", "operator"],
            "additionalProperties": false
          }
        ]
      }
    },
    "groupBy": {
      "type": ["array", "null"],
      "description": "The columns to group by, outermost first. null: as they are. []: no groups.",
      "items": { "type": "string", "enum": ["customer"] }
    },
    "shownColumns": {
      "type": ["array", "null"],
      "description": "Of the columns that can be hidden, those to show. null: as they are. Always shown: customer.",
      "items": { "type": "string", "enum": ["status"] }
    },
    "cannot": {
      "type": ["string", "null"],
      "description": "What was asked and cannot be said here, in the language of the question. Else null."
    }
  },
  "required": ["sort", "filters", "groupBy", "shownColumns", "cannot"],
  "additionalProperties": false
}
```

### Reading the answer

**D7. All or nothing.** `read` takes the parsed answer or its text:

```ts
export type WjGridStateAnswer =
  | {
      /** The state to give to `setState`. */
      readonly state: WjGridState;
      /** What is different from the state before, in words; empty when nothing is. */
      readonly changes: readonly string[];
      /** The filters that stay beside those of the answer, in words (D9). */
      readonly kept: readonly string[];
      /** What the model says it could not do, or null. It is text from a model. */
      readonly cannot: string | null;
      readonly problems?: never;
    }
  | { readonly problems: readonly string[]; readonly state?: never };
```

An answer with one wrong filter and one right one would show rows that nobody asked for, so nothing of it is applied.
`problems` are English sentences, all of them, in the order of the answer, each with its place first. They are for the
developer and for a second try of the model; people do not see them.

**D8. What is a problem.**

| Problem                                                       | Sentence                                                                                         |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| The text is not JSON, or the root is not an object            | `The answer is not a JSON object.`                                                               |
| A property that is not in the schema, `null` or not           | `filters.0.unit: not in the schema.`                                                             |
| A property missing in an item                                 | `filters.0.value: missing.`                                                                      |
| A value of another type, also `"1000"` for a number           | `filters.0.value: expected a number.`                                                            |
| An id, operator, direction or key that is not offered there   | `filters.0.columnId: no "amout" here; one of status, total.`                                     |
| In an item: an empty text or list, a day that does not exist  | `filters.0.value: "2026-02-30" is not a day.`                                                    |
| A column twice in a part                                      | `filters.1.columnId: "total" is already filtered; use one item with several values, or between.` |
| More sort keys than `maxSortKeys`                             | `sort: at most 1.`                                                                               |
| A change of `sort`, `groupBy` or `shownColumns` under a pivot | `groupBy: the table shows a pivot; only filters can change.`                                     |

- An item is checked in order: its column, its operator, then the fields of that branch. After a wrong column or
  operator the rest of it is not checked.
- A missing part, or a missing `cannot`, counts as `null`: services without a schema leave them out. So does `cannot:
""`. `{}` changes nothing.
- Ids, operators, directions and keys: one that is equal wins, else the only one that is equal in lower case. The
  documentation of Claude says that its older models can give an `enum` back with other capitals.
- The column that is always shown is taken in `shownColumns`, unless it is in `without`, and changes nothing: "only
  customer and total" is a fair answer.
- A condition is taken only if `conditionFit` says `'fits'`, with `textFold` of the locale, as for a filter of a
  person.
- The rule for a pivot holds only for a part that differs from the state (D9). It is there because a pivot draws its
  own columns, has one sort key, and `groupBy` is its rows. An app that has one can offer `parts: ['filters']` while
  it is on.

**D9. The new state is the old one with the parts replaced.** Widths, order, pinning, open groups, pivot and
calculated columns stay as they are.

- A part that is `null`, or equal to what `write` gives for it (D10), stays exactly as it is. They are compared after
  ids and keys are those of the grid and the always-shown column is dropped: `sort` and `groupBy` in their order;
  `shownColumns`, the items of `filters` and the keys of `oneOf` in any order.
- `filters` with items replaces the filters that `write` can say, and those of the columns it names. The others stay:
  the combined filter, the search, and what a person set and `write` cannot say, such as customers ticked in the
  dialog. `kept` has them in words, or a person who asked for the open orders would not know why some are missing. It
  is filled whenever `filters` has items, also when they change nothing, and names only filters that take effect
  (`effectiveFilter`, on a column that can be filtered).
- `filters: []` removes all filters, the combined one and the search too, so "show everything" does.
- `shownColumns` writes `visibility` only for the columns it offers and whose state differs.

**D10. `write(state)` gives the state in the shape of an answer,** for the prompt: "only those of March too" needs the
filters there are, also those set by hand. It names only offered columns, so nothing of a column in `without`. It is
exact or silent:

- A filter is written only if D5 turns the item back into the same filter and D8 accepts it. So three ticked keys of
  which the option `values` has two are not written, nor are the combined filter and the search. If there are filters
  and none can be written, the part is `null` and not `[]`.
- The sort and the groups are written only if every key is offered, and there are not more than `maxSortKeys`.
  Otherwise the part is `null`.

So `read(write(state), state)` gives the same state and no `changes`, for any state, with a pivot or without; `kept`
can have words. Both first drop from the state what `setState` would drop (`sanitizeState`, #266): an app may give a
state from its own storage, and a stored condition can hold properties that `write` must not repeat. The filters of a
person can be data (a name): the app decides whether to send them, and the docs page says so.

### Words and going back

**D11. The words are those of the grid.** `changes` has one sentence for each change: first the sort, then the filters
in the order of the columns, the groups, the columns. They come from the texts the grid announces with: `sortedBy`,
`notSorted`, `filterSet`, `filterRemoved`, `quickFilterRemoved`, `combinedFilterRemoved`, `rowsGroupedBy`,
`notGrouped`, `columnHidden`, `columnShown`. For `oneOf` the labels are named, by `joinedText` ("Status: Open or
Late"), where the grid says "2 values". `kept` uses `filterSet` too, for the search with its name ("Search: anna"),
and `combinedFilterSet`. No new text, so English, Italian and the texts of an app work at once. A column is named by
its header, also a calculated one, and a column that is gone by its id.

They are made by comparing the two states and not from the answer, so a sort that was already there is not said. They
say what changed in the state: a column that `hideBelow` hides on a narrow grid is "shown" here as it is in the column
chooser.

**D12. The app shows the words and keeps the state before.** `setState` announces nothing (#266), so the app puts
`changes`, `kept` and `cannot` in an element with `role="status"`, and, only if something changed, a button beside it
that calls `setState(before)`. The docs page has this, and three things an app would miss:

- `setState` emits no `stateChange`. An app that saves the state there saves it here by itself.
- The next `stateChange` mostly means that the person went on by hand. The button goes then, or it would take back
  their work too.
- The page stays. With `pagination` the app goes to the first one, as the grid does after a filter of a person.

### Owners

**D13. Files.** `core/state-schema/`, without Angular, with a README. The ESLint rules for the folders of `core`
without Angular, and the text in `README.md` that counts them, get it.

| File                 | Job                                                                      |
| -------------------- | ------------------------------------------------------------------------ |
| `state-schema.ts`    | `wjGridStateSchema`, `write` (D1, D10)                                   |
| `state-offer.ts`     | which columns are offered, and for what (D2, D3)                         |
| `filter-branches.ts` | the ways to filter (D5), which the schema and the reader both follow     |
| `json-schema.ts`     | the JSON schema (D4 to D6)                                               |
| `answer-parts.ts`    | an answer to its parts: JSON, properties, ids (D8)                       |
| `answer-checks.ts`   | the checks of one value, and the problems with their place (D8)          |
| `answer-filter.ts`   | an item of `filters` to a filter, and back (D5, D10)                     |
| `state-parts.ts`     | what of a state an answer can say, and when two parts ask the same (D10) |
| `answer-state.ts`    | the new state (D9)                                                       |
| `state-changes.ts`   | the words (D11)                                                          |
| `state-columns.ts`   | the columns the words name, also the calculated and the gone (D11)       |

The public types are in `core/model/wj-grid-state-schema.ts`.

`filter-text.ts` and `same-filter.ts` move from `features/filtering` to `core/logic`, since `core` cannot import a
feature. Both import only from `core` already.

## Safety

An answer can come from a text that somebody else wrote into the prompt. The worst it can do is another sort, filter,
group or set of columns, all named in words and taken back by one button: ids and operators in the new state are those
of the grid, never copies from the answer.

Free text of the model is in three places: `cannot`, the operands of text filters, which come back in `changes` and in
the next `write`, and `problems`, which quote it. The example and the docs page show them by interpolation, never as
HTML, and the page says that the output of `write` is no more to be trusted in a prompt than the question is.

## Alternatives

- **The JSON schema of `WjGridState`.** Free keys and a recursive filter, which the services refuse, and it could
  change widths and formulas.
- **Dropping what is wrong, as `setState` does.** Right for a saved state, where a column has gone since; wrong here
  (D7).
- **Applying the answer inside the grid** (`api.apply(answer)`): every app would pay for it, and the app could not ask
  before it applies.
- **A list of changes ("add a filter")** in place of parts: the same question would give another result each time, and
  the model would still have to know the state.
- **`filters` replaces everything, always.** Simpler, but "only those of March too" would silently drop what a person
  set by hand and the model never saw.
- **Several items on one column, joined by "and".** It needs rules for contradictions, and a model rarely needs it:
  "between" and several values say most of it.
- **Three separate functions.** The app could give them different options (D1).

## Risks

| Risk                                                   | Answer                                                                                                                                                 |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A service changes the rules of its schemas             | The schema uses the common part only; it is plain data that an app can edit                                                                            |
| Hundreds of columns, or long lists in `values`         | `parts` and `without`; the docs page says to keep lists short and names the limits                                                                     |
| A model picks a wrong but valid filter                 | The words say what was applied, beside the button that takes it back                                                                                   |
| A key in `values` that no row has                      | The grid shows that no row is left; the docs page says what a key is                                                                                   |
| The person changes the grid while the model is working | `before` is read when the answer comes, so the parts the answer leaves alone are safe; a filter it repeats wins over a newer one, and the words say so |

## Checks

- Specs, tests first: the schema of D6 as it is; one that walks the schema of columns of each type and refuses all
  that D6 excludes; each branch of D5 from an answer to the rows that pass (`filterTest`); each problem of D8 with its
  sentence; `read(write(state), state)` for states with all that `write` is silent on: keys offered in part, an empty
  set, `null` keys, `andValues`, another `join`, unfinished conditions, too many sort keys, columns not offered; the
  customer example of D9; `without` in none of `jsonSchema`, `write` and `problems`; the words in English and Italian.
- In a grid: an answer applied by `setState` shows the right rows, and the state before brings them back, without loss
  of the focus.
- The example at 360, 840 and 1280 px, by keyboard only, light and dark, right to left, 200 % font.
- The size of an app without it, measured by hand before and after, does not change.
- Not checked: a call to a real service, which needs a key. The PR says so.

## Implementation Plan

1. **PR 1:** the two files move and `WjGridSparklineIntl` is renamed; `core/state-schema/`; public API
   (`wjGridStateSchema`, `WjGridStateSchema`, `WjGridStateSchemaOptions`, `WjGridStatePart`, `WjGridStateAnswer`,
   `WjGridTextSource`) and its report; README files.
2. **PR 2:** the page "Language models" under "Out of the grid", with the live example `model-state`: a few questions
   with ready answers in place of a model, one of them wrong, one with `cannot`, one that finds nothing; the words,
   the button. The page shows a call to a service in a few lines, as text. Links, both READMEs of the package, the
   roadmap. Closes the issue.
