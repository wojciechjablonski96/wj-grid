<div align="center">

<img src="assets/banner.svg" alt="wj-grid: a data grid for Angular. Angular signals, keyboard first, 100,000 rows." width="100%">

[![npm](https://img.shields.io/npm/v/%40wojciechjablonski%2Fgrid-angular?logo=npm)](https://www.npmjs.com/package/@wojciechjablonski/grid-angular)
[![CI](https://github.com/wojciechjablonski96/wj-grid/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wojciechjablonski96/wj-grid/actions/workflows/ci.yml)
[![Quality gate](https://sonarqube.wojciechjablonski.com/api/project_badges/measure?project=wojciechjablonski96_wj-grid_0180148b-d0cd-432f-bf56-4bcb4be01d1a&metric=alert_status&token=sqb_8f6235d36ae7b0250378b92a43184f228991975c)](https://sonarqube.wojciechjablonski.com/summary/new_code?id=wojciechjablonski96_wj-grid_0180148b-d0cd-432f-bf56-4bcb4be01d1a)
[![Coverage](https://sonarqube.wojciechjablonski.com/api/project_badges/measure?project=wojciechjablonski96_wj-grid_0180148b-d0cd-432f-bf56-4bcb4be01d1a&metric=coverage&token=sqb_8f6235d36ae7b0250378b92a43184f228991975c)](https://sonarqube.wojciechjablonski.com/summary/new_code?id=wojciechjablonski96_wj-grid_0180148b-d0cd-432f-bf56-4bcb4be01d1a)

![Angular 21 or 22](https://img.shields.io/badge/Angular-21%20%7C%2022-0F0F11?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![WCAG 2.2 AA is the aim](https://img.shields.io/badge/aim-WCAG%202.2%20AA-2b5bb5)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue)](LICENSE)

**Sort, filter, group, select, edit and export, in one Angular component.**<br>
It works from the keyboard, on small screens and with 100,000 rows.

[Quick start](#quick-start) · [Features](#features) · [Guides and live examples](https://wojciechjablonski96.github.io/wj-grid/) · [Roadmap](docs/analysis/10-wj-grid.md)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/full-grid-dark.png">
  <img src="assets/full-grid-light.png" alt="A thousand products in groups by region, with the units and the revenue of each group added up. The first group is open: states as coloured labels, small trend lines, and two rows selected. Above the grid, a search and switches for more features." width="100%">
</picture>

> [!NOTE]
> The API is stable: only a new major version may break your code. See [What is stable](https://wojciechjablonski96.github.io/wj-grid/start/stability/), and [Status](#status) for what is not tried yet.

## Why wj-grid

- ⌨️ **Keyboard first.** One Tab stop, arrows between cells, a menu on every header. axe checks the grid
  against the rules of WCAG 2.2 A and AA in every build.
- ⚡ **Fast with many rows.** Only the rows and columns in view are drawn. A benchmark on 50,000 rows runs on
  every change to the grid, and [its budgets](projects/wj-grid-bench/budgets.json) stop a slower one.
- 🅰️ **Only Angular.** Signals, no zone.js, no other library to add: 120 to 140 kB compressed.
- 🔒 **Your data stays yours.** The grid never changes your rows. Edits come to you as events; sort, filters,
  widths and selection are two-way bindings that you can save.
- 🎨 **Your look.** CSS custom properties, light and dark, and a ready theme for Material 3.
- 🌍 **Your language.** English and Italian included, any text can be replaced, and right to left works.

## A closer look

<table>
<tr>
<td width="50%">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/filter-dark.png">
  <img src="assets/filter-light.png" alt="A row of filters under the headers: only products of at least 20 euros are shown." width="100%">
</picture>

**Filters** under the headers, in a dialog, or one search over every column.

</td>
<td width="50%">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/side-panel-dark.png">
  <img src="assets/side-panel-light.png" alt="A panel beside the grid lists the columns, to hide and to move, and the filters." width="100%">
</picture>

**A side panel** to show, hide and move columns.

</td>
</tr>
<tr>
<td width="50%">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/cell-templates-dark.png">
  <img src="assets/cell-templates-light.png" alt="Roles drawn as coloured labels, and a button on each row." width="100%">
</picture>

**Your templates** in any cell, reached from the keyboard too.

</td>
<td width="50%">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/select-cells-dark.png">
  <img src="assets/select-cells-light.png" alt="A block of cells is marked, and their hours are added up below." width="100%">
</picture>

**Ranges of cells** to mark, copy, paste and sum up.

</td>
</tr>
<tr>
<td width="50%">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/pivot-dark.png">
  <img src="assets/pivot-light.png" alt="Items ordered, with the cities as rows, the quarters as columns and totals on both sides. Above, the lists that choose the fields." width="100%">
</picture>

**Pivoting**: rows become totals, by the fields you choose.

</td>
<td width="50%">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/chart-dark.png">
  <img src="assets/chart-light.png" alt="The revenues of four products are marked in the grid, and a chart below draws them as columns." width="100%">
</picture>

**A chart** of the cells you mark, which follows them.

</td>
</tr>
<tr>
<td width="50%">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/drag-dark.png">
  <img src="assets/drag-light.png" alt="A task is lifted over the others, and a marked place shows where it lands." width="100%">
</picture>

**Rows and columns move** by drag, or from the keyboard.

</td>
<td width="50%">

**And more**: trees, details, formulas, notes, Excel and PDF files. See [the features](#features), or try
them in [the live examples](https://wojciechjablonski96.github.io/wj-grid/).

</td>
</tr>
</table>

## Quick start

Install [the package](https://www.npmjs.com/package/@wojciechjablonski/grid-angular) in your application
(Angular 21 or 22):

```sh
npm install @wojciechjablonski/grid-angular
```

Then describe the columns and give the grid your rows:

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

For a long list, leave out `growWithRows` and give the grid a height: it then draws only the rows in view.

## Features

What you do not ask for is not there: a column sorts when it is `sortable`, filters when it is `filterable`.

|                     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Columns**         | [define](https://wojciechjablonski96.github.io/wj-grid/columns/define/), [size](https://wojciechjablonski96.github.io/wj-grid/columns/size/), [pin](https://wojciechjablonski96.github.io/wj-grid/columns/pin/), [move](https://wojciechjablonski96.github.io/wj-grid/columns/move/), [group](https://wojciechjablonski96.github.io/wj-grid/columns/group/), [choose](https://wojciechjablonski96.github.io/wj-grid/columns/choose/)                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **Rows**            | [sort](https://wojciechjablonski96.github.io/wj-grid/rows/sort/), [filter](https://wojciechjablonski96.github.io/wj-grid/rows/filter/), [filter by several columns](https://wojciechjablonski96.github.io/wj-grid/rows/combined-filter/), [search](https://wojciechjablonski96.github.io/wj-grid/rows/search/), [select](https://wojciechjablonski96.github.io/wj-grid/rows/select/), [group](https://wojciechjablonski96.github.io/wj-grid/rows/group/), [pivot](https://wojciechjablonski96.github.io/wj-grid/rows/pivot/), [trees](https://wojciechjablonski96.github.io/wj-grid/rows/tree/), [details](https://wojciechjablonski96.github.io/wj-grid/rows/details/), [pin](https://wojciechjablonski96.github.io/wj-grid/rows/pin/), [move](https://wojciechjablonski96.github.io/wj-grid/rows/move/), [cards on small screens](https://wojciechjablonski96.github.io/wj-grid/rows/cards/) |
| **Cells**           | [templates](https://wojciechjablonski96.github.io/wj-grid/cells/template/), [cells over rows](https://wojciechjablonski96.github.io/wj-grid/cells/span-rows/) and [columns](https://wojciechjablonski96.github.io/wj-grid/cells/span-columns/), [ranges](https://wojciechjablonski96.github.io/wj-grid/cells/select/), [charts of them](https://wojciechjablonski96.github.io/wj-grid/cells/chart/), [copy and paste](https://wojciechjablonski96.github.io/wj-grid/cells/copy/), [colours](https://wojciechjablonski96.github.io/wj-grid/cells/color/), [menus](https://wojciechjablonski96.github.io/wj-grid/cells/menu/), [tooltips](https://wojciechjablonski96.github.io/wj-grid/cells/tooltip/), [notes](https://wojciechjablonski96.github.io/wj-grid/cells/notes/)                                                                                                                     |
| **Editing**         | [edit](https://wojciechjablonski96.github.io/wj-grid/editing/edit/), [search a list of options](https://wojciechjablonski96.github.io/wj-grid/editing/options/), [your own editor](https://wojciechjablonski96.github.io/wj-grid/editing/editor/), [check](https://wojciechjablonski96.github.io/wj-grid/editing/check/), [formulas](https://wojciechjablonski96.github.io/wj-grid/editing/formulas/), [undo](https://wojciechjablonski96.github.io/wj-grid/editing/undo/), [save](https://wojciechjablonski96.github.io/wj-grid/editing/save/)                                                                                                                                                                                                                                                                                                                                                |
| **Data**            | [pages](https://wojciechjablonski96.github.io/wj-grid/data/pages/), [rows of a server](https://wojciechjablonski96.github.io/wj-grid/data/server/), [rows that change](https://wojciechjablonski96.github.io/wj-grid/data/changing/), [many rows](https://wojciechjablonski96.github.io/wj-grid/data/many/), [loading and errors](https://wojciechjablonski96.github.io/wj-grid/data/states/)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Out**             | [Excel and CSV](https://wojciechjablonski96.github.io/wj-grid/out/files/), [PDF](https://wojciechjablonski96.github.io/wj-grid/out/pdf/), [print](https://wojciechjablonski96.github.io/wj-grid/out/print/), [saved state](https://wojciechjablonski96.github.io/wj-grid/out/state/), [language models](https://wojciechjablonski96.github.io/wj-grid/out/language-models/)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Beside the grid** | [sort control](https://wojciechjablonski96.github.io/wj-grid/beside/sort-control/), [status bar](https://wojciechjablonski96.github.io/wj-grid/beside/status-bar/), [side panel](https://wojciechjablonski96.github.io/wj-grid/beside/side-panel/)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

## Status

|            |                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------- |
| ✅ Checked | Chromium, with the keyboard, in light and dark, with text at 200 %, from 360 px wide                |
| ✅ Checked | Firefox, and WebKit, the engine of Safari: the specs on each change, the examples once with scripts |
| ⏳ Not yet | Safari itself, a real phone, and a full pass with a screen reader                                   |

[What is checked](https://wojciechjablonski96.github.io/wj-grid/accessibility/checks/) says more, and [Keyboard](https://wojciechjablonski96.github.io/wj-grid/accessibility/keyboard/) lists every key.

## Development

```sh
npm ci
npx playwright install chromium   # once: the specs run in a browser
npx ng serve wj-grid-examples     # the live examples
npm test
```

[Developing wj-grid](docs/development.md) has the projects, every command, CI and the history of the code.

## Contributing

Questions, bugs, ideas and pull requests are welcome: [Contributing](CONTRIBUTING.md) says where and how.
Report a vulnerability [in private](SECURITY.md).

## License

[MIT](LICENSE)
