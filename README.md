<div align="center">

<img src="assets/banner.svg" alt="wj-grid: a data grid for Angular. Angular signals, keyboard first, 100,000 rows." width="100%">

[![npm](https://img.shields.io/npm/v/%40wojciechjablonski%2Fgrid-angular?logo=npm)](https://www.npmjs.com/package/@wojciechjablonski/grid-angular)
[![CI](https://github.com/wojciechjablonski96/wj-grid/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/wojciechjablonski96/wj-grid/actions/workflows/ci.yml)
[![Quality gate](https://sonarqube.wojciechjablonski.com/api/project_badges/measure?project=wojciechjablonski96_wj-grid_0180148b-d0cd-432f-bf56-4bcb4be01d1a&metric=alert_status&token=sqb_8f6235d36ae7b0250378b92a43184f228991975c)](https://sonarqube.wojciechjablonski.com/summary/new_code?id=wojciechjablonski96_wj-grid_0180148b-d0cd-432f-bf56-4bcb4be01d1a)
[![Coverage](https://sonarqube.wojciechjablonski.com/api/project_badges/measure?project=wojciechjablonski96_wj-grid_0180148b-d0cd-432f-bf56-4bcb4be01d1a&metric=coverage&token=sqb_8f6235d36ae7b0250378b92a43184f228991975c)](https://sonarqube.wojciechjablonski.com/summary/new_code?id=wojciechjablonski96_wj-grid_0180148b-d0cd-432f-bf56-4bcb4be01d1a)

![Angular 22.2 or later](https://img.shields.io/badge/Angular-%E2%89%A5%2022.2-0F0F11?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![WCAG 2.2 AA is the aim](https://img.shields.io/badge/aim-WCAG%202.2%20AA-2b5bb5)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue)](LICENSE)

**Sort, filter, group, select, edit and export, in one Angular component.**<br>
It works from the keyboard, on small screens and with 100,000 rows.

[Quick start](#quick-start) · [Features](#features) · [Guides](projects/wj-grid-docs/src/content/docs/start/introduction.md) · [Roadmap](docs/analysis/10-wj-grid.md)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/overview-dark.png">
  <img src="assets/overview-light.png" alt="People in groups by role, with the hours of each group added up, two people selected and the menu of a column open." width="100%">
</picture>

> [!NOTE]
> `wj-grid` is at `0.x`: its API can still change. See [What is stable](projects/wj-grid-docs/src/content/docs/start/stability.md) and [Status](#status).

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
  <img src="assets/filter-light.png" alt="A row of filters under the headers: only people with at least 36 hours are shown." width="100%">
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
</table>

## Quick start

Install [the package](https://www.npmjs.com/package/@wojciechjablonski/grid-angular) in your application
(Angular 22.2 or later):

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

|                     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Columns**         | [define](projects/wj-grid-docs/src/content/docs/columns/define.mdx), [size](projects/wj-grid-docs/src/content/docs/columns/size.mdx), [pin](projects/wj-grid-docs/src/content/docs/columns/pin.mdx), [move](projects/wj-grid-docs/src/content/docs/columns/move.mdx), [group](projects/wj-grid-docs/src/content/docs/columns/group.mdx), [choose](projects/wj-grid-docs/src/content/docs/columns/choose.mdx)                                                                                                                                                                                                                                                                     |
| **Rows**            | [sort](projects/wj-grid-docs/src/content/docs/rows/sort.mdx), [filter](projects/wj-grid-docs/src/content/docs/rows/filter.mdx), [filter by several columns](projects/wj-grid-docs/src/content/docs/rows/combined-filter.mdx), [search](projects/wj-grid-docs/src/content/docs/rows/search.mdx), [select](projects/wj-grid-docs/src/content/docs/rows/select.mdx), [group](projects/wj-grid-docs/src/content/docs/rows/group.mdx), [trees](projects/wj-grid-docs/src/content/docs/rows/tree.mdx), [details](projects/wj-grid-docs/src/content/docs/rows/details.mdx), [pin](projects/wj-grid-docs/src/content/docs/rows/pin.mdx), [move](projects/wj-grid-docs/src/content/docs/rows/move.mdx), [cards on small screens](projects/wj-grid-docs/src/content/docs/rows/cards.mdx) |
| **Cells**           | [templates](projects/wj-grid-docs/src/content/docs/cells/template.mdx), [cells over rows](projects/wj-grid-docs/src/content/docs/cells/span-rows.mdx) and [columns](projects/wj-grid-docs/src/content/docs/cells/span-columns.mdx), [ranges](projects/wj-grid-docs/src/content/docs/cells/select.mdx), [copy and paste](projects/wj-grid-docs/src/content/docs/cells/copy.mdx), [colours](projects/wj-grid-docs/src/content/docs/cells/color.mdx), [menus](projects/wj-grid-docs/src/content/docs/cells/menu.mdx), [tooltips](projects/wj-grid-docs/src/content/docs/cells/tooltip.mdx)                                                                                          |
| **Editing**         | [edit](projects/wj-grid-docs/src/content/docs/editing/edit.mdx), [search a list of options](projects/wj-grid-docs/src/content/docs/editing/options.mdx), [your own editor](projects/wj-grid-docs/src/content/docs/editing/editor.mdx), [check](projects/wj-grid-docs/src/content/docs/editing/check.mdx), [undo](projects/wj-grid-docs/src/content/docs/editing/undo.mdx), [save](projects/wj-grid-docs/src/content/docs/editing/save.mdx)                                                                                                                                                                                                                                                                                                                               |
| **Data**            | [pages](projects/wj-grid-docs/src/content/docs/data/pages.mdx), [rows of a server](projects/wj-grid-docs/src/content/docs/data/server.mdx), [rows that change](projects/wj-grid-docs/src/content/docs/data/changing.mdx), [many rows](projects/wj-grid-docs/src/content/docs/data/many.mdx), [loading and errors](projects/wj-grid-docs/src/content/docs/data/states.mdx)                                                                                                                                                                                                                                                                                                        |
| **Out**             | [Excel and CSV](projects/wj-grid-docs/src/content/docs/out/files.mdx), [print](projects/wj-grid-docs/src/content/docs/out/print.mdx), [saved state](projects/wj-grid-docs/src/content/docs/out/state.mdx)                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **Beside the grid** | [sort control](projects/wj-grid-docs/src/content/docs/beside/sort-control.mdx), [status bar](projects/wj-grid-docs/src/content/docs/beside/status-bar.mdx), [side panel](projects/wj-grid-docs/src/content/docs/beside/side-panel.mdx)                                                                                                                                                                                                                                                                                                                                                                                                                                           |

Pivot tables, charts, formulas and PDF export are out of scope, on purpose.

## Status

|            |                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| ✅ Checked | Chromium, with the keyboard, in light and dark, with text at 200 %, from 360 px wide                      |
| ✅ Checked | Firefox, and WebKit, the engine of Safari: every spec on each change, and the examples once with scripts    |
| ⏳ Not yet | Safari itself, a real phone, and a full pass with a screen reader                                         |
| 📦 Next    | The documentation site with its live examples                                                             |

[What is checked](projects/wj-grid-docs/src/content/docs/accessibility/checks.md) says more, and [Keyboard](projects/wj-grid-docs/src/content/docs/accessibility/keyboard.mdx) lists every key.

## Development

```sh
npm ci
npx playwright install chromium   # once: the specs run in a browser
npx ng serve wj-grid-examples     # the live examples
npm test
```

[Developing wj-grid](docs/development.md) has the projects, every command, CI and the history of the code.

## License

[MIT](LICENSE)
