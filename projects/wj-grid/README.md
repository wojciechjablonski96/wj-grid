# wj-grid

## System Overview

The Angular data grid `@wojciechjablonski/grid` (`0.x`); roadmap in
[`docs/analysis/10-wj-grid.md`](../../../docs/analysis/10-wj-grid.md). Source in `src/`, entry
point `src/public-api.ts` (`WjGrid`, `WjGridCard`, `WjGridPaginator`, `WjGridSortControl`, `WjGridStatusBar`, `WjGridSidePanel`, `WjGridIntl`, `WJ_GRID_EN`, `WJ_GRID_IT` and the public
types). ng-packagr builds it into `dist/wj-grid` (`ng-package.json`); `theme/material.scss` ships
alongside as a stylesheet.

## Usage

```ts
import { WjGrid, type WjGridColumn, type WjGridSortKey } from '@wojciechjablonski/grid';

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

- Inputs: `columns` and `rows` (required), `columnGroups`, `rowId`, `density`, `striped`,
  `loading`, `error`, `reorderColumns`, `pinColumns`, `rowClass`, `cellClass`, `rowMinHeight`,
  `cardBelow`, `ariaLabel`, `ariaLabelledby`.
- Columns: how to define, size, pin, move, group and choose them is in the guides,
  [`wj-grid-docs/src/content/docs/columns/`](../wj-grid-docs/src/content/docs/columns/define.mdx).
- Rows: how to sort, filter, search, select, group, pin and move them, trees, details, heights and
  cards, is in the guides too, [`rows/`](../wj-grid-docs/src/content/docs/rows/sort.mdx).
- Cells: templates, long texts, cells over rows and columns, marking, copying, colours, menus and
  tooltips are in [`cells/`](../wj-grid-docs/src/content/docs/cells/template.mdx). How to edit,
  check, undo and save is in [`editing/`](../wj-grid-docs/src/content/docs/editing/edit.mdx).
- Data: loading, pages, rows that change, rows of a server, many rows and the API are in
  [`data/`](../wj-grid-docs/src/content/docs/data/states.mdx). The sort control, the status bar
  and the side panel are in [`beside/`](../wj-grid-docs/src/content/docs/beside/sort-control.mdx);
  Excel, CSV, print and the saved state are in [`out/`](../wj-grid-docs/src/content/docs/out/files.mdx).
- Texts: English by default. `inject(WjGridIntl).use(WJ_GRID_IT)` switches them at runtime, and
  `use({ ...WJ_GRID_EN, ...overrides })` replaces some of them. A text set written in full needs
  every text of `WjGridTexts`, so also those a new version adds, such as `sortBy` and `sortOption`.
- Theme: set the `--wj-grid-*` properties, or import `theme/material.scss` in an app that uses
  Material 3.

### Right to left

The grid follows the `dir` attribute of the page or of an element around it, also when it changes.
The CSS property `direction` alone is not enough.

- Each value reads as it was written: its first Hebrew, Arabic or Latin letter decides the order,
  and "14:00 – 22:00" or "-5", with no letter, read left to right. The column keeps its side.
- To decide the order yourself, start what `format` returns with U+200F (right to left) or U+200E.
- What your own templates show keeps the order of the page: put `dir="auto"` where you need it.
- `align` is a rule of the grid's cascade layer, so a `text-align` of your own on a cell wins over it.
- In a sentence of the grid, a name in the other script takes the order of the sentence.

## Subdirectories & System Boundaries

- [src](./src/README.md): the architecture (owners, ports, event flows, keyboard map,
  glossary). Its three layers have their own READMEs:
  - [core](./src/core/README.md): public types, texts, pure logic and the contracts;
  - [features](./src/features/README.md): one folder per interaction, each with its README;
  - [grid](./src/grid/README.md): the `WjGrid` component and the models it builds.
- `theme/material.scss`: optional Material 3 values for the `--wj-grid-*` properties, in the
  `wj-grid` cascade layer; no code.

## Global Invariants

- The public API is exactly what `src/public-api.ts` exports; internal files can change in any
  release.
- Peers are `@angular/core` and `@angular/common` only; the one dependency is `tslib`.
- The grid never imports from the Rota app.
- Every user-facing string comes from `WjGridIntl` texts (`WJ_GRID_EN`, `WJ_GRID_IT` or the
  consumer's overrides).
- Every shipped style sits in the `wj-grid` cascade layer and reads `--wj-grid-*` properties.

## Global Side Effects

- None at import time. A rendered `WjGrid` writes only its own `sort`, `widths`, `order`,
  `visibility` and `pinning` models, its DOM and live region (a `WjGridPaginator` writes its own
  `pageIndex` and `pageSize`), and its own popovers and dialog (see
  [src](./src/README.md)).

## System Verification

- `grid/accessibility.spec.ts` checks the main parts of the grid with axe-core against WCAG 2.2 A and AA, left to right in light and right to left in dark (#293). A new part of the grid gets a scene there. It is not a test with a screen reader: those are in #638.

From `client/`:

- `ng test wj-grid`
- `ng lint wj-grid`
- `npm run build:grid`

Coding rules, measured and not: [CODING_STANDARDS.md](./CODING_STANDARDS.md).
