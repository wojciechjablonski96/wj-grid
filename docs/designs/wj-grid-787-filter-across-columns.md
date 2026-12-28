# wj-grid #787: a filter across columns, with all and any

- **Author:** Wojciech Jablonski
- **Status:** Reviewed (egm), 1 round
- **Date:** 2026-12-28
- **Issue:** [#787](https://github.com/wojciechjablonski96/wj-grid/issues/787)
- **Builds on:** [#272 column filters](./wj-grid-272-column-filters.md), [#273 filter interface](./wj-grid-273-filter-interface.md), [#274 quick filter](./wj-grid-274-quick-filter.md), [#283 remote rows](./wj-grid-283-remote-rows.md), [#292 side panel](./wj-grid-292-side-panel.md), [#788 public API](./wj-grid-788-public-api-review.md)

Code paths are relative to `projects/wj-grid/src`.

## Overview

A row passes today when it passes the filter of every column. "Or" exists only inside one column, so nobody can ask for "the role is Lead, or the hours are above 36". With this design the grid gets one more filter, `combinedFilter`, whose conditions are on any `filterable` column and are joined by "all" or "any", with groups inside groups:

```ts
readonly combined = signal<WjGridCombinedFilter | null>({
  join: 'or',
  items: [
    { columnId: 'role', operator: 'equals', value: 'Lead' },
    {
      join: 'and',
      items: [
        { columnId: 'hours', operator: 'greaterThan', value: 36 },
        { columnId: 'city', operator: 'equals', value: 'Rome' },
      ],
    },
  ],
});
```

```html
<wj-grid-combined-filter [for]="grid" />
<wj-grid #grid [rows]="members()" [columns]="columns" [(combinedFilter)]="combined" />
```

`wj-grid-combined-filter` is a companion, a component that the app places next to the grid as it does the search. It is a bar with the filter in words, a button that opens a dialog where the user writes it, and a button that removes it:

> **Filter by several columns…** Role: is “Lead” or all of (Hours: more than 36; City: is “Rome”) **Remove**

Four words are used below:

- A **condition** is one line of the filter: a column, an operator and what it asks for.
- A **group** is some conditions and groups with one join, "all" (`and`) or "any" (`or`). The whole filter is a group too, the outermost, at level 1; a group in it is at level 2.
- An **item** is a condition or a group.
- A condition **takes effect** when its column is there, is `filterable`, and the condition fits the type of the column (`conditionFit`, #272, D3).

## Goals

- The four points that the issue leaves open are decided: how it lives with the other filters (D3), where the interface is (D7), how deep groups go (D6), and what happens to a condition whose column is gone (D4).
- A condition means the same as in the filter of a column: same rules for text, language, blanks, days.
- It is saved and restored with the state of the grid, and sent to a server.
- An app that does not place the companion has none of its interface in the bundle. What it does get is the logic, the small writer (D13) and the texts (D16).

## Non-Goals

- A query written as text, and a condition that compares two columns (both out of the issue).
- Choosing from a list of values in the new dialog. The filter of a column has it. The model can hold a set of values, and the dialog keeps it (D9).
- Moving an item from one group to another. The user removes it and adds it.
- "None of": every operator that needs an opposite has one. It could be added later as one more `join`.
- Turning the column filters into a combined filter.

## Decisions

### The model

- **D1. A tree of plain data.** `core/model/wj-grid-combined-filter.ts`, exported:

  ```ts
  /** Conditions and groups of them; a row passes when it passes all of the items, or any. */
  export interface WjGridCombinedFilter {
    readonly join: 'and' | 'or';
    readonly items: readonly WjGridCombinedFilterItem[];
  }

  export type WjGridCombinedFilterItem = WjGridCombinedFilter | WjGridCombinedCondition;

  /** A condition, or a set of values, on one column. */
  export type WjGridCombinedCondition = { readonly columnId: string } & (
    WjGridFilterCondition | WjGridValueFilter
  );
  ```

  The operators, the operands and the keys of a set are those of #272. A set is needed because a `boolean` column has no other way to ask for "yes". Code tells the two kinds of item apart by `'items' in item`.

- **D2. A two-way input.** `readonly combinedFilter = model<WjGridCombinedFilter | null>(null)` on `WjGrid`; `null` is no filter.

- **D3. It narrows together with the other filters, never in place of them.** A row shows when it passes the app's `rowFilter`, and the filter of every column, and the combined filter, and the search. It runs in that order, so a key press in the search still runs only the search (#274, D6). Each filter stays visible where it is set: the mark in the header, the words in the bar, the text in the search. With a filter that replaces another, the user would have to know which one is on, and would lose the one that is not.

- **D4. What cannot be applied has no effect, and stays in the model**, as in #272, D3. This is the rule for a condition on a column that is not there or not `filterable`, one that does not fit the type, and one that is unfinished.
  - Such a condition is left out before the join is applied: it is neither true nor false. A group without any item that takes effect is left out in the same way. When nothing is left, every row passes. So an "any" with only one unfinished condition does not empty the grid.
  - It takes effect again when its column comes back.
  - The interface says how many conditions have no effect (D8), and shows which (D9).
  - A set of values fits every type, as in a column filter; an empty one lets no row pass.
  - In development the grid warns once of a condition on a column that is not `filterable`, of one that does not fit the type, and of a group dropped for its depth (D6). The keys of these warnings are their own (`combined:…`), so they do not silence those of `filterProblems`, nor the other way round. A column that is not there gives no warning, as today: a saved view may be older than the columns.

  Hidden columns filter, as today.

- **D5. What takes effect is one computed value**, `effectiveCombinedFilter` of `RowModel`, compared by `isSameData` so that an equal filter does not run again. It is the model without what D4 leaves out. A group left with one item is replaced by that item, and an outermost group whose only item is a group is replaced by it, because a join of one thing says nothing. With one condition alone the join is `and`, so changing it does not filter again. Everyone who needs the filter reads this value:

  | Reader                                           | What it does with it                                                                    |
  | :----------------------------------------------- | :-------------------------------------------------------------------------------------- |
  | `RowModel.filteredRows`                          | one more test, after those of the columns; groups, totals and counts follow             |
  | `RowModel.areAllFilteredOut`                     | "no rows pass the filters" instead of "no rows"                                         |
  | `RowModel.userFilters`                           | a tree opens to its matches, and forgets what was closed when the filter changes (#286) |
  | the question of `RemoteLink`                     | D12                                                                                     |
  | the `view` that `WjGrid` gives to `RowAnchoring` | a new filter is another view, not rows that were removed (#282)                         |
  | the companion                                    | words and count (D8)                                                                    |

  These do not read it: the mark, the description and the menu of a header, the filter row, the description of the cards and the side panel. They are about the filter of one column, which the user opens from there. The search is not in them either.

- **D6. Ten levels, in the model and in the interface.** Every reader goes down the tree by recursion, and a saved view may come from another person, so there is a limit: a group below level 10 is dropped as something of the wrong shape (D11). The dialog offers "Add a group" down to there. One limit, not a lower one for the interface, so there is no filter that the dialog shows but could not have made. The number of items has no limit.

### The interface

- **D7. A companion with its own dialog.** `WjGridCombinedFilterBar`, selector `wj-grid-combined-filter`, in `features/filtering/`, bound with `for` through a new port in `GridPorts` (#269, D2), as `wj-grid-quick-filter`. The class has `Bar` in its name because `WjGridCombinedFilter` is the model. Nothing in `grid/` imports it, so an app pays for it only when it imports it. The dialog is a `<dialog>` of the companion, not of the grid. It opens over the whole page, so it needs no room in the app's layout, on a phone too, and it does not need the grid to be drawn, as the dialogs that the side panel opens do (#292, D10).

  The bar has its place next to the grid. In a modal drawer it works, but what the grid announces is silent there, as for the search; only the side panel has a live region of its own (#292, D11).

  The user writes a draft that takes effect with Apply. With "any", a filter applied at each change would show rows that nobody asked for while the second condition is being written.

- **D8. The bar.** A `role="group"` named by the optional input `label`, "Filter by several columns" by default: a page with two grids names each.
  - The button that opens the dialog, "Filter by several columns", is always there.
  - The words of what takes effect, in full and on as many lines as needed.
  - "1 condition has no effect", when there are some, in words and not only by a colour. The number is the conditions of the model less those of what takes effect.
  - Both describe the button (`aria-describedby`), so they are read again when focus comes back to it.
  - "Remove", while the model has a condition at any level, with or without effect. The button goes away with the filter, so focus goes to the other.
  - Without a `filterable` column and without a condition nothing is drawn, unless the dialog is open. So a filter restored on a grid that lets the user filter by no column takes the bar away with it when it is removed, and focus is then on nothing: there is no control left to give it to. When `for` is not a grid nothing is drawn, with a warning in development.

  The words are made by a pure `combinedFilterText`: each condition is `filterSet(header, filterText(…))`, as the grid already says it. A column that is not there is called by its id, as in the announcements of today, and its condition is worded as one on text. The outermost group is joined by `filterJoined`. A group in it with a new text, `combinedFilterGroup(parts, join)`, "all of (…; …)" or "any of (…; …)", which says the join before the parts: brackets alone are not always read out.

- **D9. The dialog.** Title "Filter by several columns", then the outermost group, then Cancel and Apply.
  - **A group** is a `<fieldset>`; the outermost has the title of the dialog as its name, another has the legend "Group 2". It holds the items, "Add a condition" and "Add a group". From two items on it starts with the list "Rows match: all conditions / any condition", the one of the dialog of a column. A group that is not the outermost has "Remove group 2".
  - **A condition** has a list of the `filterable` columns, in the order of `listedColumns()` (that of the side panel) and with the hidden ones; the operator; the fields that the operator needs; and "Remove condition 2.1".
  - **Names.** The number is the place of the item: 2.1 is the first item of the second item. Every control inside a group has it in its name, because the same words are there once for each group: "Condition 2.1, column", "Group 2, rows match", "Add a condition to group 2". The name always has the visible words in it, as they are.
  - **Another column.** A new condition has no column: the first option of its list is "Choose a column", and the rest appears when there is one. Each row keeps one draft for each type until the dialog closes. So a column of the same type finds the operator and the value, and one of another type finds its own; the arrows of a closed list may pass over a column of another type, and what was typed is there again after it. The fields are made anew when the type changes, because the browser keeps the text of a field that stays.
  - **A `boolean` column** has one list and no field: any value, Yes, No, is blank, is not blank. They are the sets `['true']` and `['false']` and the two conditions for blanks; a set `[null]` is shown as "is blank".
  - **Kept items.** What the controls cannot show is in words, with "Remove", and cannot be changed: a set of values, but for those three on a `boolean` column, and a condition whose column is not there, is not `filterable` or does not fit it, or a value that no field holds, such as a text with a line break: the browser would change it, and Apply would write it changed.
  - **No effect.** A kept item and an unfinished condition that have none say "has no effect" next to them.
  - **Apply** writes every item that the user did not change as it was in the model, unfinished ones and kept ones too: correcting one condition never loses another. For the others it follows `readDraft` (#273): a row where nothing was entered is left out, and so is a group without items; a half-filled row, or a value that the browser cannot read, stops it, with the message at the field and focus on it. When nothing is left the filter becomes `null`. A draft that was not changed writes nothing.
  - A filter without conditions opens with one empty condition.

- **D10. Keyboard and focus.** Every control is native, so Tab, the arrows of a list, Enter for Apply and Escape for Cancel work as in the dialog of a column. Escape drops the draft at once, as there; the filter that is applied stays.

  Focus is never put on a button that removes, where a second Enter would remove one more thing:

  | After                 | Focus goes to                                                                                                                                                                        |
  | :-------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | the dialog opens      | its first control that does not remove                                                                                                                                               |
  | "Add a condition"     | the column of the new condition                                                                                                                                                      |
  | "Add a group"         | the column of the first condition in it, which comes with it                                                                                                                         |
  | an item is removed    | the item before, else the one after: its first control that does not remove, or its words when it is a kept item (`tabindex="-1"`). Without one, "Add a condition" of the same group |
  | Apply finds a problem | the field to correct                                                                                                                                                                 |
  | the dialog closes     | the button of the bar                                                                                                                                                                |

  The dialog reads columns, texts and filter from the port when it opens, and keeps that list of columns until it closes. A condition written for a column that went away meanwhile is one without effect (D4). When `for` becomes another grid, or the grid goes away, it closes without writing. If the app writes the model while it is open, a draft that was changed wins: the dialog is modal, so only something that comes late can do it, and the user applies what is in sight.

  "One dialog of the grid is open at a time" stays a rule of the grid. The companion's is not one of them; if app code opens another over it, both work, as native dialogs do.

  **Layout.** The fields of a condition wrap by themselves (`flex-wrap`), one under the other at 360 px. Each group is set in from the one around it by a line and `0.75rem`. Below 40em only the line is left, and the button that removes has a row of its own, so depth takes almost no width from the fields. `min-inline-size: 0` on each fieldset, which by itself does not get narrower than its content. `dialog.frame` gets its width as a parameter, `30rem` by default and `48rem` here, so it still takes the full width below 40em. Touch sizes come from `@media (pointer: coarse)`, because `.wj-grid-touch` is a class of the grid and does not reach what is next to it. Only logical properties and `rem`.

### State, server, writers

- **D11. Saved with the state.** `WjGridState` gets `combinedFilter?: WjGridCombinedFilter | null`, optional as #788 asks. `getState()` always gives it. `setState` without it means no filter, as for every field, and `null` is a right value. Two places need a change for it: `emptyOf` gives `{}` for a field it does not know, and `keep` reports a field cleaned to `null` as dropped.

  `sanitizeCombinedFilter(raw: unknown, path: string, dropped: string[]): WjGridCombinedFilter | null` (`core/logic/sanitize-filters.ts`) keeps what has the right shape, each part by the rules of `sanitizeFilters`: a wrong condition drops only itself, and a group only when it has no list of items or is too deep. A path is `combinedFilter.items[1].items[0]`. A root that is not a group gives `null` and is reported, unless it is `null` itself. What has `items` is a group, also when it has a `columnId`, which is left out. A wrong `join` is read as `and` and reported, so the user finds the conditions and can correct it. It always writes the keys of an object in the same order, so equal filters are equal for `isSameData`. `RowModel` uses it on the bound model too, which may come from storage.

- **D12. Sent to a server.** `WjGridRowsRequest` gets `combinedFilter: WjGridCombinedFilter | null`, what takes effect (D5), beside `filters`; the server applies both. It becomes part of the question, so a new filter gives up what is on its way. A filter that the user applies goes to the first page, and one that the app writes keeps it, as for the others (#283, D3). The fields of the question are listed by name in `RemoteView` (`core/contracts/remote-port.ts`), in `request` of `wj-grid-remote-rows.ts` and in the inputs of `RemoteLink`: each gets the new one. It is always there, like the empty `quickFilter`. As with `group` of #785, an app that posts the whole request to a server that refuses unknown fields has to leave it out, and one whose server does not know it must not offer the companion: the guide and the text of the PR say both. The requests of `loadGroups` (#785) carry the question, so they get it too; whichever of the two issues is built second adds it.

- **D13. One writer.** `CombinedFiltering` (`features/filtering/combined-filtering.ts`), built by the grid with the model and a port, as `QuickFiltering`. It is the only one to write the model after an action of the user, and is itself the `CombinedFilterPort` of the companion. Both ports are in `core/contracts/combined-filter-port.ts`:

  ```ts
  /** What a grid gives the combined filter next to it. */
  export interface CombinedFilterPort {
    readonly intl: Pick<WjGridIntl, 'texts' | 'locale'>;
    /** Every column in the order of `listedColumns()`: a kept item may be on one that does not filter. */
    readonly columns: Signal<readonly CombinedFilterColumn[]>; // id, header, type, isFilterable
    /** The model, with only what has the right shape. */
    readonly filter: Signal<WjGridCombinedFilter | null>;
    /** What takes effect of it. */
    readonly effective: Signal<WjGridCombinedFilter | null>;
    /** `textFold` of the grid's language, to read the fields. */
    readonly fold: Signal<(text: string) => string>;
    /** The user applies a filter, or removes it with `null`. */
    apply(filter: WjGridCombinedFilter | null): void;
  }

  /** What `CombinedFiltering` reads of the grid, beside what it passes on. */
  export interface CombinedFilteringPort extends Omit<CombinedFilterPort, 'apply'> {
    readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
    readonly rowCount: Signal<number>;
    readonly totalCount: Signal<number>;
    /** Runs an action from outside the grid: ends a gesture, closes the menu and the tooltip. */
    act(run: () => void): void;
    /** Called after each write, which the app may store. */
    stateWritten(): void;
    /** Called when a write changed what takes effect, so the rows. */
    rowsChanged(): void;
  }
  ```

  `act` is that of `GridPanel`, which moves to `grid/outside-action.ts` for both. `apply` works in two steps, as the search does:
  1. A filter equal to the bound model, as it is and not as it was cleaned, writes nothing. So "Remove" also clears a model of which nothing has effect, or the right shape. Any other is written, with one `stateChange`.
  2. Only when what takes effect is another than before, the grid goes to the first page and announces it: "Filter by several columns applied. 12 of 200 rows", or "removed" when nothing takes effect any more. The words of the filter are not in the announcement: they may be long, and the button that takes focus is described by them (D8).

- **D14. "Clear all filters" leaves it**, in the header menu and in the side panel, as it leaves the search (#274, D10). It has its own button in the bar. A filter of several conditions takes time to write, and there is no undo for it. While it takes effect the announcement is "Column filters removed", with a text of its own, because "All filters removed" would not be true.

- **D15. Shared code, not copies.**
  - The operator and the fields of one condition leave `WjGridFilterDialog` for an internal `WjGridConditionFields`, `features/filtering/wj-grid-condition-fields.ts`. It is given the row, the type, the texts, the names of its controls and the problem of this row, if any; it says `changed` with the new row, and `read()` gives the row with what is in the fields now, half-typed dates too. It draws the message of a problem. The dialogs keep the draft, ask each `read()` on Apply, and move focus. The names are given because in the texts that exist a position is a number (`filterField(position, field)`), and here it is "2.1".
  - The logic is `core/logic/combined-filter.ts`: `effectiveCombinedFilter`, `combinedTest`. It turns a condition into a filter of one column, `{ conditions: [condition] }` or `{ values }`, and gives it to `effectiveFilter` and `filterTest`. So there is no second set of rules to keep equal.
  - The draft is pure too, `combined-draft.ts`: open, add, remove, change, read. Each item has a key of its own in the whole tree, and what it was in the model, to write it back (D9). There are four kinds: a group; a condition, with its column and one `ConditionDraft` of #273 for each type; the choice of a `boolean` column; a kept item. `readDraft` is split so that the reading of one row, with the type of that row, is a function that both drafts use.
  - Model and logic do not import Angular (#796).

- **D16. Texts** in English and Italian, in `filter-texts.ts`; new keys may come in a minor version (#788). Those of the dialog are in the bundle of every app, because a language is one object, as for the other companions. The rest of the interface is not.

  | Key                                    | English                                              | Italian                                               |
  | :------------------------------------- | :--------------------------------------------------- | :---------------------------------------------------- |
  | `combinedFilterTitle`                  | Filter by several columns                            | Filtra per più colonne                                |
  | `combinedFilterRemove`                 | Remove                                               | Togli                                                 |
  | `combinedFilterSet`                    | Filter by several columns applied                    | Filtro per più colonne applicato                      |
  | `combinedFilterRemoved`                | Filter by several columns removed                    | Filtro per più colonne tolto                          |
  | `combinedFilterWithoutEffect(count)`   | 1 condition has no effect                            | 1 condizione non ha effetto                           |
  | `combinedFilterNoEffect`               | has no effect                                        | non ha effetto                                        |
  | `combinedFilterGroup(parts, join)`     | all of (…; …) / any of (…; …)                        | tutte (…; …) / almeno una (…; …)                      |
  | `combinedFilterGroupName(position)`    | Group 2                                              | Gruppo 2                                              |
  | `combinedFilterField(position, field)` | Condition 2.1, column / operator / value / from / to | Condizione 2.1, colonna / operatore / valore / da / a |
  | `combinedFilterGroupJoin(position)`    | Group 2, rows match                                  | Gruppo 2, le righe soddisfano                         |
  | `combinedFilterNoColumn`               | Choose a column                                      | Scegli una colonna                                    |
  | `combinedFilterAddGroup`               | Add a group                                          | Aggiungi un gruppo                                    |
  | `combinedFilterAddTo(kind, position)`  | Add a condition to group 2 / Add a group to group 2  | Aggiungi una condizione al gruppo 2 / un gruppo al…   |
  | `combinedFilterRemoveItem(position)`   | Remove condition 2.1                                 | Togli la condizione 2.1                               |
  | `combinedFilterRemoveGroup(position)`  | Remove group 2                                       | Togli il gruppo 2                                     |
  | `columnFiltersRemoved`                 | Column filters removed                               | Filtri delle colonne tolti                            |

  `filterJoin`, `filterJoinAll`, `filterJoinAny`, `filterAddCondition`, `filterMissing`, `filterInvalid`, `filterApply` and `filterCancel` are used as they are.

## Alternatives

- **A tree in `filters` itself**, which would be either the record of today or a tree. Every reader of `filters[id]`, in the grid, in apps and in saved views, would have to tell two shapes apart, and a header could not say what its filter is.
- **In place of the column filters while it is on.** Two modes, see D3.
- **A flat list with "and" or "or" between one condition and the next.** Shorter to draw, but "A or B and C" needs a rule of precedence that people do not know.
- **A condition as `{ columnId, filter: WjGridColumnFilter }`.** It reuses the type whole, but adds a second way to write a group, inside a column, that the interface would have to show.
- **The dialog in the grid**, opened from the menu of a header. Always in the bundle, and a filter over all columns does not belong to one of them.
- **A part of the side panel.** An app without a panel could not have it, and an app with one would pay for it.
- **An editor always open on the page, without a dialog.** It needs much room at 360 px, and a draft that was not applied would stay there while the rows show something else.
- **"Clear all filters" removes it too.** The words of the menu promise it, and it would be a way out on a page without the companion. But one press would lose a filter that took minutes to write, while the way out is one line for the app (see the risks).
- **Fewer levels in the interface than in the model.** A dialog that cannot make what it shows, and one more rule to explain.
- **The words in the grid**, for cards, or for an app that writes its own interface. Every app would pay for them; the bar is next to the grid in every layout.

## Risks

| Risk                                                                                   | Mitigation                                                                                                |
| :------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| A saved view brings a filter to a page without the companion, and nobody can remove it | the guide says to place it wherever the state is restored; "Reset the view" with `setState({})` clears it |
| The app's server ignores `combinedFilter`: the grid says it is filtered and it is not  | D12: guide and text of the PR; the live example with a server applies it                                  |
| A server that trusts the tree it is sent                                               | the guide says to check columns, operators, depth and number of conditions before making a query          |
| Taking the fields out of the filter dialog breaks it                                   | first step of PR 2, in a commit of its own, under the specs there are                                     |
| A bigger package for apps that do not use it                                           | the size of a built app with the grid alone is in the text of PR 1 and PR 2, before and after             |
| Many conditions on 100,000 rows                                                        | a join stops at the first item that decides; the cost of a condition is that of a column filter           |

## Implementation Plan

1. **PR 1, `feat`:** D1 to D6, D11 and D12. An app can use it from code. It may be released alone, so what an app must know of saved views and of its server is in the TSDoc and in `out/state.mdx` and `data/server.mdx` in this PR.
2. **PR 2, `feat`:** D7 to D10 and D13 to D16. First commit: `WjGridConditionFields` and the reading of one row, with the dialog of today on them and its specs unchanged.
3. **PR 3, `docs`:** a page `rows/combined-filter.mdx`, a live example, the server example that applies it; roadmap.

| PR  | New files                                                                                                                                                                                                              | Changed files                                                                                                                                                                                                                      |
| :-- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `core/model/wj-grid-combined-filter.ts`, `core/logic/combined-filter.ts`                                                                                                                                               | `core/logic/{sanitize-filters,grid-state}.ts`, `grid/{row-model,grid-state,remote-link,dev-warnings,wj-grid}.ts`, `core/contracts/remote-port.ts`, `core/remote/wj-grid-remote-rows.ts`, the model of the state and of the request |
| 2   | `core/contracts/combined-filter-port.ts`, `grid/outside-action.ts`; in `features/filtering/`: `combined-filtering.ts`, `combined-draft.ts`, `combined-filter-text.ts`, the bar, its dialog, `wj-grid-condition-fields` | `core/services/grid-ports.ts`, `core/i18n/{filter-texts,wj-grid-texts}.ts`, `core/styles/_dialog.scss`, `features/filtering/{filter-draft,grid-filtering,wj-grid-filter-dialog}.ts`, `grid/{grid-panel,wj-grid}.ts`                |

Each PR updates the report of the public API and the READMEs of the folders it touches. PR 1 also notes in `docs/designs/README.md` that a combined filter opens a tree (#286, D3) and that the state has eleven fields (#788).

Specs, test first:

- Logic: a random tree on random rows gives the same rows as a plain evaluation of it; one condition gives the same rows as the same filter on its column, for each type and operator.
- What has no effect, in "all" and in "any", at each level: unfinished, wrong for the type, column missing or not `filterable`, empty group; all of them together is no filter. A column that comes back.
- The sanitiser: wrong items, a wrong join, a group at level 11, an equal filter with its keys in another order; an item with both `items` and `columnId`; a wrong root; the paths of what is dropped.
- With the other filters: a row must pass all four. "No rows pass" with only this one; a tree opens to its matches; row groups and their totals; row anchoring.
- State: saved and restored, `null`, absent; `setState({})` gives `null`, not `{}`.
- Remote: only what takes effect is asked; a condition that has none does not ask again; a filter written by the app keeps the page.
- Draft: add, remove, each problem; a column of the same type and of another, and back; `boolean` with each set that its list shows and those it does not; kept and unfinished items written back as they were after another one is changed.
- Writer: an equal filter; a change without effect is stored but neither announced nor sent to the first page; a bound value of the wrong shape is cleared; the last condition with effect removed says "removed".
- Companion on a real grid: words, count of what has no effect, Apply, Cancel, Remove; each row of the table of focus (D10); the text of a field after a change of type; no two controls with the same name; two grids; `for` that changes with the dialog open, `for` that is no grid; the model written by the app with the dialog open, with and without a changed draft; "Clear all filters" that leaves it, and what it says.

By hand: 360, 840 and 1280 px, keyboard only, light and dark, forced colours, right-to-left, 200 % font size, English and Italian.
