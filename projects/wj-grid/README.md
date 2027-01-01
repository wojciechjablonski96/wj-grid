<div align="center">

<a href="https://wojciechjablonski96.github.io/wj-grid/"><img src="https://raw.githubusercontent.com/wojciechjablonski96/wj-grid/main/assets/banner.svg" alt="wj-grid: a data grid for Angular. Angular signals, pivot and charts, 100,000 rows." width="100%"></a>

[![npm](https://img.shields.io/npm/v/%40wojciechjablonski%2Fgrid-angular?logo=npm)](https://www.npmjs.com/package/@wojciechjablonski/grid-angular)
[![CI](https://github.com/wojciechjablonski96/wj-grid/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wojciechjablonski96/wj-grid/actions/workflows/ci.yml)
![Angular 21 or 22](https://img.shields.io/badge/Angular-21%20%7C%2022-0F0F11?logo=angular&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue)](https://github.com/wojciechjablonski96/wj-grid/blob/main/LICENSE)

**Pivot, charts, formulas, editing, Excel and PDF, in one Angular component.**<br>
Free under the MIT licence, with no other library to add, and at ease with 100,000 rows.

[Guides and live examples](https://wojciechjablonski96.github.io/wj-grid/) · [Your first grid](https://wojciechjablonski96.github.io/wj-grid/start/first-grid/) · [Changelog](https://github.com/wojciechjablonski96/wj-grid/blob/main/projects/wj-grid/CHANGELOG.md) · [GitHub](https://github.com/wojciechjablonski96/wj-grid)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/wojciechjablonski96/wj-grid/main/assets/full-grid-dark.png">
  <img src="https://raw.githubusercontent.com/wojciechjablonski96/wj-grid/main/assets/full-grid-light.png" alt="A thousand products in groups by region, with the units and the revenue of each group added up. The first group is open: states as coloured labels, small trend lines, and two rows selected." width="100%">
</picture>

## Why wj-grid

- 🧰 **All in one package.** Pivot, charts, formulas, trees, undo, Excel and PDF files: every feature is free,
  under the MIT licence.
- ⚡ **Fast with many rows.** Only the rows and columns in view are drawn, and a benchmark stops a
  change that makes the grid slower.
- 🅰️ **Only Angular.** Signals, no zone.js, no other library to add.
- 🔒 **Your data stays yours.** The grid never changes your rows: edits come to you as events.
- 🎨 **Your look.** CSS custom properties, light and dark, and a ready theme for Material 3.
- 🌍 **Your language.** English and Italian included, any text can be replaced, and right to left works.
- ♿ **Made for everyone.** Roles and names for assistive technology, and every build is checked with axe
  against the rules of WCAG 2.2 A and AA.

## Install

```sh
npm install @wojciechjablonski/grid-angular
```

| wj-grid | Angular  |
| ------- | -------- |
| 1.x     | 21 or 22 |

## Quick start

Describe the columns, and give the grid your rows:

```ts
import { Component, signal } from '@angular/core';
import { WjGrid, type WjGridColumn, type WjGridSortKey } from '@wojciechjablonski/grid-angular';

interface Person {
  id: number;
  name: string;
  hired: string;
  hours: number;
}

@Component({
  selector: 'app-people',
  imports: [WjGrid],
  template: `
    <wj-grid
      growWithRows
      ariaLabel="People"
      [columns]="columns"
      [rows]="people()"
      [rowId]="personId"
      [(sort)]="sort"
    />
  `,
})
export class People {
  protected readonly people = signal<readonly Person[]>([
    { id: 1, name: 'Amara Osei', hired: '2017-03-06', hours: 38 },
    { id: 2, name: 'Bruno Keller', hired: '2021-09-13', hours: 40 },
  ]);
  protected readonly sort = signal<readonly WjGridSortKey[]>([]);

  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true },
    { id: 'hired', header: 'Hired', field: 'hired', type: 'date', sortable: true },
    { id: 'hours', header: 'Hours', field: 'hours', type: 'number', sortable: true },
  ];
  protected readonly personId = (person: Person): number => person.id;
}
```

For a long list, leave out `growWithRows` and give the grid a height: it then draws only the rows in
view. [Your first grid](https://wojciechjablonski96.github.io/wj-grid/start/first-grid/) goes on from here.

## Features

What you do not ask for is not there: a column sorts when it is `sortable`, filters when it is
`filterable`.

- **Columns:** [size](https://wojciechjablonski96.github.io/wj-grid/columns/size/), [pin](https://wojciechjablonski96.github.io/wj-grid/columns/pin/), [move](https://wojciechjablonski96.github.io/wj-grid/columns/move/), [group](https://wojciechjablonski96.github.io/wj-grid/columns/group/) and [hide](https://wojciechjablonski96.github.io/wj-grid/columns/choose/) them.
- **Rows:** [sort](https://wojciechjablonski96.github.io/wj-grid/rows/sort/), [filter](https://wojciechjablonski96.github.io/wj-grid/rows/filter/), [search](https://wojciechjablonski96.github.io/wj-grid/rows/search/), [select](https://wojciechjablonski96.github.io/wj-grid/rows/select/), [group](https://wojciechjablonski96.github.io/wj-grid/rows/group/) and [pivot](https://wojciechjablonski96.github.io/wj-grid/rows/pivot/) them, as [trees](https://wojciechjablonski96.github.io/wj-grid/rows/tree/), with [details](https://wojciechjablonski96.github.io/wj-grid/rows/details/), or as [cards](https://wojciechjablonski96.github.io/wj-grid/rows/cards/) on small screens.
- **Cells:** [your templates](https://wojciechjablonski96.github.io/wj-grid/cells/template/), [ranges](https://wojciechjablonski96.github.io/wj-grid/cells/select/) to [copy and paste](https://wojciechjablonski96.github.io/wj-grid/cells/copy/), [charts](https://wojciechjablonski96.github.io/wj-grid/cells/chart/) of them, [menus](https://wojciechjablonski96.github.io/wj-grid/cells/menu/) and [notes](https://wojciechjablonski96.github.io/wj-grid/cells/notes/).
- **Editing:** [editors](https://wojciechjablonski96.github.io/wj-grid/editing/edit/) for each type and [your own](https://wojciechjablonski96.github.io/wj-grid/editing/editor/), [checks](https://wojciechjablonski96.github.io/wj-grid/editing/check/), [formulas](https://wojciechjablonski96.github.io/wj-grid/editing/formulas/) and [undo](https://wojciechjablonski96.github.io/wj-grid/editing/undo/).
- **Data:** [pages](https://wojciechjablonski96.github.io/wj-grid/data/pages/), [rows of a server](https://wojciechjablonski96.github.io/wj-grid/data/server/), and [rows that change](https://wojciechjablonski96.github.io/wj-grid/data/changing/) while they are shown.
- **Out:** [Excel and CSV](https://wojciechjablonski96.github.io/wj-grid/out/files/), [PDF](https://wojciechjablonski96.github.io/wj-grid/out/pdf/), [print](https://wojciechjablonski96.github.io/wj-grid/out/print/), and [the state](https://wojciechjablonski96.github.io/wj-grid/out/state/) of the grid, to save and give back.

<table>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/wojciechjablonski96/wj-grid/main/assets/pivot-light.png" alt="Items ordered, with the cities as rows, the quarters as columns and totals on both sides."><br><b>Pivoting</b> by the fields you choose</td>
<td width="50%"><img src="https://raw.githubusercontent.com/wojciechjablonski96/wj-grid/main/assets/chart-light.png" alt="The revenues of four products are marked in the grid, and a chart below draws them as columns."><br><b>A chart</b> of the cells you mark</td>
</tr>
<tr>
<td width="50%"><img src="https://raw.githubusercontent.com/wojciechjablonski96/wj-grid/main/assets/filter-light.png" alt="A row of filters under the headers: only products of at least 20 euros are shown."><br><b>Filters</b> under the headers, or in a dialog</td>
<td width="50%"><img src="https://raw.githubusercontent.com/wojciechjablonski96/wj-grid/main/assets/side-panel-light.png" alt="A panel beside the grid lists the columns, to hide and to move, and the filters."><br><b>A side panel</b> for columns and filters</td>
</tr>
</table>

## Make it yours

Colours and sizes are [CSS custom properties](https://wojciechjablonski96.github.io/wj-grid/start/theme/):

```css
wj-grid {
  --wj-grid-header-background: #eef2ff;
  --wj-grid-cell-padding: 1rem;
}
```

An application with Angular Material 3 has a theme ready:

```scss
@use '@wojciechjablonski/grid-angular/theme/material';
```

[Texts](https://wojciechjablonski96.github.io/wj-grid/start/language/) are in English until you choose Italian or write your own.

## Good to know

- **Stable.** Only a new major version may break your code: [what is stable](https://wojciechjablonski96.github.io/wj-grid/start/stability/).
- **Accessibility.** The aim is WCAG 2.2 AA. It is tested with the keyboard in Chromium, Firefox and WebKit.
  A full pass with a screen reader is still to be done: [what is checked](https://wojciechjablonski96.github.io/wj-grid/accessibility/checks/).

## Help and contributing

- A question: [Discussions](https://github.com/wojciechjablonski96/wj-grid/discussions/categories/q-a).
- A bug or an idea: [open an issue](https://github.com/wojciechjablonski96/wj-grid/issues/new/choose).
- A vulnerability: [in private](https://github.com/wojciechjablonski96/wj-grid/blob/main/SECURITY.md).
- A pull request: [Contributing](https://github.com/wojciechjablonski96/wj-grid/blob/main/CONTRIBUTING.md) says how.

## License

[MIT](https://github.com/wojciechjablonski96/wj-grid/blob/main/LICENSE): free to use, in commercial products too.
