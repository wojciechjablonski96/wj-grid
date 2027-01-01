# The package

What the library is and keeps to, for who develops it. The [README](README.md) beside this file is the
page of the package on npm, so its links and pictures are absolute.

## System Overview

The Angular data grid `@wojciechjablonski/grid-angular`; roadmap in [`docs/analysis/10-wj-grid.md`].
Source in `src/`, entry point `src/public-api.ts`, which exports:

- the grid, `WjGrid`, and its templates: `WjGridCard`, `WjGridRowDetail`, `WjGridFullWidthRow` and
  `WjGridRowGroupLabel`;
- the components beside it: `WjGridPaginator`, `WjGridQuickFilter`, `WjGridFind`, `WjGridNotes`,
  `WjGridCalculatedColumns`, `WjGridFormulas`, `WjGridPivotPanel`, `WjGridChart`, `WjGridCombinedFilterBar`, `WjGridSortControl`, `WjGridStatusBar` and `WjGridSidePanel`;
- a small chart for its cells, `WjGridSparkline`, with `wjGridSparklineText` for its words;
- the texts: `WjGridIntl`, `WJ_GRID_EN` and `WJ_GRID_IT`;
- functions for the app: `wjGridRemoteRows`, `wjGridDraft`, `wjGridChangeRows`, `wjGridMoveRows`,
  `wjGridCsv`, `wjGridXlsx`, `wjGridPdf`, `wjGridPrint`, `wjGridDownload` and `wjGridStateSchema`;
- the public types.

ng-packagr builds it into `dist/wj-grid` (`ng-package.json`);
`theme/material.scss` ships alongside as a stylesheet.

## Usage

```ts
import { WjGrid, type WjGridColumn, type WjGridSortKey } from '@wojciechjablonski/grid-angular';

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      [columns]="columns"
      [rows]="people()"
      [rowId]="idOf"
      [(sort)]="sort"
      [(widths)]="widths"
      reorderColumns
      pinColumns
      ariaLabel="People"
    />
  `,
})
export class People {
  readonly people = input.required<readonly Person[]>();
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', sortable: true, rowHeader: true },
    { id: 'born', header: 'Born', field: 'born', type: 'date', sortable: true },
  ];
  readonly idOf = (p: Person) => p.id;
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly widths = signal<Readonly<Record<string, number>>>({});
}
```

- Start: [introduction] and [first grid], in five minutes. The [documentation site] has all the
  guides, with live examples.
- Inputs, models and outputs: `columns` and `rows` are required; the features are off
  by default. In a grid that groups its rows, groups start open (`rowGroupsOpenByDefault`) and, with
  `rowSelection="multiple"`, have a checkbox (`rowGroupSelection`). All of them, with every other export, are in [`etc/wj-grid.api.md`].
- Columns: how to define, size, pin, move, group and choose them is in the guides,
  [`columns/`].
- Rows: how to sort, filter, search, select, group, pin and move them, trees, details, heights and
  cards, is in the guides too, [`rows/`].
- Cells: templates, long texts, cells over rows and columns, marking, copying, colours, menus and
  tooltips are in [`cells/`]. How to edit, check, undo and save is in [`editing/`].
- Data: loading, pages, rows that change, rows of a server, many rows and the API are in [`data/`].
  The sort control, the status bar and the side panel are in [`beside/`]; Excel, CSV, PDF, print,
  the saved state and language models are in [`out/`].
- Texts: English by default. `inject(WjGridIntl).use(WJ_GRID_IT)` switches them at runtime, and
  `use(WJ_GRID_EN, overrides)` replaces some of them. A text set written in full needs every text
  of `WjGridTexts`, so also those a new version adds; one that begins with `...WJ_GRID_EN.texts`
  has them in English.
- Accessibility: every key, right to left, and what is checked are in [`accessibility/`].
- Theme: set the `--wj-grid-*` properties, or import `theme/material.scss` in an app that uses
  Material 3.

## What is stable

Only a new major version may break an app; the changelog and [What is stable] say what to write
instead.

- **You can rely on** the exports, selectors, inputs, outputs and slots, their defaults, the names of
  the `--wj-grid-*` properties, the keys of `WjGridTexts`, and the keyboard. To style states: the
  classes `top-unstuck` and `bottom-unstuck` on the grid, and `aria-sort`, `aria-expanded` and
  `data-pin` on headers.
- **You cannot rely on** the other class names and the elements in the grid, `-internal` properties,
  the exact colours and sizes, the words of the texts, or on extending the classes.
- **A saved state** is read by every later version of the same major version, and by the next one.
- **A deprecated name** works until the next major version.

## Subdirectories & System Boundaries

- [src]: the architecture (owners, ports, event flows, keyboard map,
  glossary). Its three layers have their own READMEs:
  - [core]: public types, texts, pure logic and the contracts;
  - [features]: one folder per interaction, each with its README;
  - [grid]: the `WjGrid` component and the models it builds.
- `theme/material.scss`: optional Material 3 values for the `--wj-grid-*` properties, in the
  `wj-grid` cascade layer; no code.

## Global Invariants

- The public API is exactly what `src/public-api.ts` exports; internal files can change in any
  release.
- Peers are `@angular/core` and `@angular/common` only, 21 or 22 (#842); the one dependency is `tslib`.
- The grid imports nothing from the apps beside it, nor from an app that uses it.
- Every user-facing string comes from `WjGridIntl` texts (`WJ_GRID_EN`, `WJ_GRID_IT` or the
  consumer's overrides).
- Every shipped style sits in the `wj-grid` cascade layer and reads `--wj-grid-*` properties.

## Global Side Effects

- None at import time. A rendered `WjGrid` writes only its own models, its DOM and live region (a
  `WjGridPaginator` writes its own `pageIndex` and `pageSize`), its own popovers and dialogs, and the
  clipboard when the user copies (see [src]). It never changes the rows: it asks the app to.

## System Verification

- `grid/accessibility.spec.ts` checks the main parts of the grid with axe-core against WCAG 2.2 A and AA, left to right in light and right to left in dark (#293). A new part of the grid gets a scene there. It is not a test with a screen reader: those are in #638.

From the root:

- `ng test wj-grid`
- `ng lint wj-grid`
- `npm run build:grid`

Coding rules, measured and not: [CODING_STANDARDS.md].

[`docs/analysis/10-wj-grid.md`]: https://github.com/wojciechjablonski96/wj-grid/blob/main/docs/analysis/10-wj-grid.md
[`etc/wj-grid.api.md`]: https://github.com/wojciechjablonski96/wj-grid/blob/main/projects/wj-grid/etc/wj-grid.api.md
[documentation site]: https://wojciechjablonski96.github.io/wj-grid/
[introduction]: https://wojciechjablonski96.github.io/wj-grid/start/introduction/
[What is stable]: https://wojciechjablonski96.github.io/wj-grid/start/stability/
[first grid]: https://wojciechjablonski96.github.io/wj-grid/start/first-grid/
[`columns/`]: https://wojciechjablonski96.github.io/wj-grid/columns/define/
[`rows/`]: https://wojciechjablonski96.github.io/wj-grid/rows/sort/
[`cells/`]: https://wojciechjablonski96.github.io/wj-grid/cells/template/
[`editing/`]: https://wojciechjablonski96.github.io/wj-grid/editing/edit/
[`data/`]: https://wojciechjablonski96.github.io/wj-grid/data/states/
[`beside/`]: https://wojciechjablonski96.github.io/wj-grid/beside/sort-control/
[`out/`]: https://wojciechjablonski96.github.io/wj-grid/out/files/
[`accessibility/`]: https://wojciechjablonski96.github.io/wj-grid/accessibility/keyboard/
[src]: https://github.com/wojciechjablonski96/wj-grid/blob/main/projects/wj-grid/src/README.md
[core]: https://github.com/wojciechjablonski96/wj-grid/blob/main/projects/wj-grid/src/core/README.md
[features]: https://github.com/wojciechjablonski96/wj-grid/blob/main/projects/wj-grid/src/features/README.md
[grid]: https://github.com/wojciechjablonski96/wj-grid/blob/main/projects/wj-grid/src/grid/README.md
[CODING_STANDARDS.md]: https://github.com/wojciechjablonski96/wj-grid/blob/main/projects/wj-grid/CODING_STANDARDS.md
