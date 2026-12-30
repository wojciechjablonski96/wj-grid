---
title: What is stable
description: What a new version can change, what it cannot, and how a name goes away.
---

This page says what your application can rely on when it takes a new version of the grid.

**The version is still `0.x`.** Until `1.0.0` a minor version, such as `0.2.0`, may break your code. [What to change](#what-to-change) says what to write instead. The promise below holds from `1.0.0`: a change that breaks it waits for the next major version.

## What you can rely on

| You can rely on                                                                                                                                     | Not on                                                                                                 |
| :-------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------- |
| What the reference lists: names, types, defaults, and what they are documented to do                                                                | Names that start with `ɵ`, `private` members, `ngOnInit` and the like, imports from inside the package |
| Selectors, inputs, outputs, and the slots `wjGridError`, `wjGridLoading` and `wjGridEmpty`                                                          | Extending the classes of the grid, or making one with `new`                                            |
| The names of the [custom properties](../../start/theme/#all-the-properties) and what each is for, `theme/material`, and the cascade layer `wj-grid` | The colours and sizes they have by default, to the pixel; properties that end in `-internal`           |
| The classes `top-unstuck` and `bottom-unstuck` on the grid; `aria-sort`, `aria-expanded` and `data-pin` on headers, to style their states           | The [other class names](../../start/theme/#class-names), `data-` attributes and elements in the grid   |
| The [saved state](#the-saved-state)                                                                                                                 | An older version that reads the state of a newer one                                                   |
| The keys of `WjGridTexts`                                                                                                                           | The words in `WJ_GRID_EN` and `WJ_GRID_IT`, and those of errors and warnings                           |
| What the keys on the page about the [keyboard](../../accessibility/keyboard/) do                                                                    | The keys inside menus and dialogs, which follow the ARIA patterns                                      |
| The versions of Angular in `peerDependencies`, with the TypeScript they take                                                                        |                                                                                                        |
| The oldest [browsers](../../start/introduction/#browsers) the grid works in                                                                         | Browsers that were not tried, and what one does by itself                                              |

A bug fix may change what you see, when the grid did not do what these pages say. So may a fix for security or accessibility. The changelog says so.

## What a minor version may add

A minor version may add an export, an optional input or field, a method, a custom property, a text, a key of the keyboard or a version of Angular. To need a newer browser takes a major version.

Three additions can touch code that compiles today:

- **A value in a list of words that the grid gives you**, such as `source` of [`WjGridCellsChange`](../../reference/types/wjgridcellschange/), or a filter operator that your server receives. Write a `default` in your `switch`.
- **A field in an object that only the grid makes**, such as [`WjGridRowsRequest`](../../reference/types/wjgridrowsrequest/). A test that builds one by hand has to add it.
- **A text.** If you wrote a language of your own, TypeScript names the text that is missing. To have it in English until you translate it, begin your texts with the English ones:

```ts
const FRENCH: WjGridTextSet = {
  locale: 'fr',
  texts: { ...WJ_GRID_EN.texts, sortAscending: 'Tri croissant' },
};
```

A new field in an object that you give to the grid is always optional, also when the grid gives you that object first, as it does with [`WjGridState`](../../reference/types/wjgridstate/). The one exception is a new text, as above.

## Versions of Angular

The grid supports at least the current major version of Angular and the one before: today 22 and 21.

- **A new version is added once it is tested,** in a minor version of the grid, or in a major one when an old version has to be dropped for it. Until then npm refuses to install the two together.
- **A version is dropped only in a major version of the grid,** and not before Angular [stops supporting it](https://angular.dev/reference/releases).

TypeScript is the one your version of Angular takes.

## The saved state

What [`getState()`](../../reference/types/wjgridapi/#getstate) gave you is read by every later version of the same major version, and by the next major version. You can keep it in a database for years. Its fields keep their meaning, and so do the texts the grid writes in them: the path of a group of rows, the values of a filter, a day as `YYYY-MM-DD`.

- A field that is not in the state, because an older version saved it, is empty after `setState`. `initialState` leaves it alone.
- Entries about columns you no longer have are kept, and do nothing. So keep the `id` of a column when you change its header.
- This holds for values that are text, numbers, booleans, or days in a column with `type: 'date'`. If the values of a column are objects, give the column a [`valueKey`](../../reference/types/wjgridcolumn/#valuekey): without one the grid saves the text it shows, which changes with the language.

## How a name goes away

From `1.0.0` an old name works in every later version of the same major version, next to the new one. The next major version removes it. At least one minor version has both.

| What                          | While both work                                                                                     |
| :---------------------------- | :-------------------------------------------------------------------------------------------------- |
| A name in TypeScript          | The old one is `@deprecated`, and your editor says what to use. If you set both, the new one counts |
| A custom property             | The grid reads the new one, then the old one                                                        |
| A text                        | The old one is optional, and is still used if you give it                                           |
| A slot                        | Both work                                                                                           |
| A default, or what a key does | It changes only in a major version. This page says it at least one minor version before             |

## What to change

### 0.4.0

The grid has a new look. An application that loads `theme/material` keeps its own. One that sets a few [custom properties](../../start/theme/#all-the-properties) checks these:

- **`--wj-grid-accent-color` colours more.** It was for checkboxes and the buttons of dialogs. Now the label of a sorted column, the selected rows and the marked cells follow it too, unless you set their colours. A pale accent, chosen for checkboxes, is hard to read as a label: take a darker one, or set `--wj-grid-header-sorted-color` too.
- **`--wj-grid-header-background` alone may need a text.** The labels of the header are now a softer grey. On a background of a middle grey, set `--wj-grid-header-color` and `--wj-grid-menu-glyph-color` too.
- **The grid has a frame with round corners.** If you draw your own box around it, take the frame away:

```css
wj-grid {
  --wj-grid-frame: 0;
  --wj-grid-frame-radius: 0;
}
```

- **The frame is inside the size you give.** A grid exactly as high as its rows has 2 pixels less for them, and may show a scroll bar. Make it 2 pixels higher, or let it [grow with its rows](../../reference/components/wjgrid/#growwithrows).
- **The grid draws its checkboxes and lists.** `accent-color` in your styles does nothing to them: they follow `--wj-grid-accent-color`, and `--wj-grid-field-border-color` when they are not checked.
- **A wrong filter is in the colour of an error,** `--wj-grid-cell-error-color`. It had a dashed border in the colour of the text.
- **The filter row is lower:** 41 pixels in every density. A grid with a height of its own shows more of its rows.

### 0.3.0

- **`options` of a cell editor is a list or a function.** [`WjGridEditor`](../../reference/types/wjgrideditor/) also takes a function that finds the options on a server. Code that gives the grid a list stays as it is. Code that reads `column.editor.options` back checks `typeof options !== 'function'` first.
- **A language of your own has five new texts:** `optionsFound`, `noOptions`, `notAnOption`, `optionsLoading` and `optionsFailed`.

### 0.2.0

- **The package has a new name:** `@wojciechjablonski/grid` is now `@wojciechjablonski/grid-angular`. Change it in your dependencies, in the imports, and in the path of the theme, `@wojciechjablonski/grid-angular/theme/material`. The old package gets no new versions.

### 0.1.0

These names change, and the old ones are gone:

| Before                               | Now                      |
| :----------------------------------- | :----------------------- |
| `withRowChanges`                     | `wjGridChangeRows`       |
| `WjGridOption`                       | `WjGridEditorOption`     |
| `WjGridRowsRequest.page`             | `pageIndex`              |
| `WjGridRowsRequest.size`             | `pageSize`               |
| `WjGridRemoteRows.failure`           | `error`                  |
| input `rowGroupsOpen`                | `rowGroupsOpenByDefault` |
| input `rowsOpen`                     | `rowsOpenByDefault`      |
| `WjGridColumnGroup.initiallyOpen`    | `openByDefault`          |
| input `filterRow`                    | `showFilterRow`          |
| input `cellChanged`                  | `isCellChanged`          |
| input `fullWidthRow`                 | `isFullWidthRow`         |
| `WjGridLazyChildren.toLoad`          | `hasMore`                |
| `WjGridTableOptions.columns`         | `columnIds`              |
| `WjGridColumnGroupLabelContext.open` | `isOpen`                 |
| `WjGridPrintOptions.isLandscape`     | `landscape`              |
| `mode="load-more"` of the paginator  | `mode="loadMore"`        |
| `editor: 'large-text'`               | `editor: 'largeText'`    |

The compiler does not find three of these uses. Search for them:

- **A request sent whole to a server**, as in `http.post(url, request)`. The server now gets `pageIndex` and `pageSize`.
- **`let-open="open"`** in the template of a label of a column group. Write `let-open="isOpen"`; the old one gives `undefined`.
- **`rowsOpen`, `rowGroupsOpen` and `filterRow` without brackets.** Angular ignores an attribute it does not know.

Three more things change:

- The `protected` members of the components, and `template` of the template directives, are no longer in the types. They were for the grid itself. Use the inputs, the outputs and [`WjGridApi`](../../reference/types/wjgridapi/).
- [`WjGridClass`](../../reference/types/wjgridclass/) is a `readonly` list. Code that adds to one, or passes it on as a `string[]`, copies it first.
- `--wj-grid-row-height` is now `--wj-grid-row-height-internal`. Setting it never had an effect: use [`density`](../../reference/components/wjgrid/#density) or [`rowMinHeight`](../../reference/components/wjgrid/#rowminheight).
