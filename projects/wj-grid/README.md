# wj-grid

## System Overview

The Angular data grid `@wojciechjablonski/grid` (`0.x`); roadmap in
[`docs/analysis/10-wj-grid.md`](../../../docs/analysis/10-wj-grid.md). Source in `src/`, entry
point `src/public-api.ts` (`WjGrid`, `WjGridPaginator`, `WjGridIntl`, `WJ_GRID_EN`, `WJ_GRID_IT` and the public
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
  `ariaLabel`, `ariaLabelledby`.
- Row heights: rows take the density's height. Give `rowMinHeight` a function of the row that
  returns rem to let some rows be taller (a value below the density's height, or not a finite
  number, keeps the density's height). Taller rows put their text on the first line. Keep the
  function's identity stable: a new function asks every row again.
- Column groups: declare `columnGroups` as a flat list (`{ id, header, parent? }`) and set
  `columnGroup` on each column to its innermost group. The grid draws one header row per level
  above the column headers; a group split by a move or a pin side shows its label over each
  part. Group headers are reached with Up from a column header.
- Collapsible groups: set `showWhen: 'open'` or `'closed'` on columns of a group. The group
  then has a toggle and `aria-expanded`, starts closed, and opens with Enter on its header or a
  click on the toggle. It must show a column in both states, or it does not collapse.
- Two-way models, which the grid writes once per finished user action: `sort`, `widths`,
  `order`, `visibility`, `pinning`, `openColumnGroups`. Bind them to keep the state, for example in storage.
- Output: `apiReady` gives a `WjGridApi`.
- Pagination: put a `wj-grid-paginator` next to the grid and bind it with a template reference:
  `<wj-grid #grid … growWithRows />` then
  `<wj-grid-paginator [for]="grid" [(pageIndex)]="page" [(pageSize)]="size" />`. The grid sorts
  every row and shows the page; a user sort goes back to the first page, a sort the app writes
  keeps it. Set `pageIndex` to 0 yourself when you change the rows for a new search. With
  `mode="load-more"` the grid shows the first `pageSize` rows and one button adds the next batch;
  a sort keeps the rows shown. One paginator per grid.
- Texts: English by default. `inject(WjGridIntl).use(WJ_GRID_IT)` switches them at runtime, and
  `use({ ...WJ_GRID_EN, ...overrides })` replaces some of them.
- Theme: set the `--wj-grid-*` properties, or import `theme/material.scss` in an app that uses
  Material 3.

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

From `client/`:

- `ng test wj-grid`
- `ng lint wj-grid`
- `npm run build:grid`

Coding rules, measured and not: [CODING_STANDARDS.md](./CODING_STANDARDS.md).
