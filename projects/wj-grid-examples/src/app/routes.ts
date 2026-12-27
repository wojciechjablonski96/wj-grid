import { Routes } from '@angular/router';

/** One route per example, with the name of its folder: `scripts/examples.test.mjs` compares them. */
export const routes: Routes = [
  { path: 'overview', loadComponent: () => import('./overview/overview').then((m) => m.Overview) },
  {
    path: 'first-grid',
    loadComponent: () => import('./first-grid/first-grid').then((m) => m.FirstGrid),
  },
  { path: 'theme', loadComponent: () => import('./theme/theme').then((m) => m.Theme) },
  { path: 'language', loadComponent: () => import('./language/language').then((m) => m.Language) },
  { path: 'columns', loadComponent: () => import('./columns/columns').then((m) => m.Columns) },
  {
    path: 'column-sizes',
    loadComponent: () => import('./column-sizes/column-sizes').then((m) => m.ColumnSizes),
  },
  {
    path: 'pin-columns',
    loadComponent: () => import('./pin-columns/pin-columns').then((m) => m.PinColumns),
  },
  {
    path: 'move-columns',
    loadComponent: () => import('./move-columns/move-columns').then((m) => m.MoveColumns),
  },
  {
    path: 'column-groups',
    loadComponent: () => import('./column-groups/column-groups').then((m) => m.ColumnGroups),
  },
  {
    path: 'choose-columns',
    loadComponent: () => import('./choose-columns/choose-columns').then((m) => m.ChooseColumns),
  },
  { path: 'sort', loadComponent: () => import('./sort/sort').then((m) => m.Sort) },
  { path: 'filter', loadComponent: () => import('./filter/filter').then((m) => m.Filter) },
  { path: 'search', loadComponent: () => import('./search/search').then((m) => m.Search) },
  {
    path: 'select-rows',
    loadComponent: () => import('./select-rows/select-rows').then((m) => m.SelectRows),
  },
  {
    path: 'group-rows',
    loadComponent: () => import('./group-rows/group-rows').then((m) => m.GroupRows),
  },
  {
    path: 'tree-rows',
    loadComponent: () => import('./tree-rows/tree-rows').then((m) => m.TreeRows),
  },
  {
    path: 'row-details',
    loadComponent: () => import('./row-details/row-details').then((m) => m.RowDetails),
  },
  {
    path: 'full-width-row',
    loadComponent: () => import('./full-width-row/full-width-row').then((m) => m.FullWidthRow),
  },
  {
    path: 'pinned-rows',
    loadComponent: () => import('./pinned-rows/pinned-rows').then((m) => m.PinnedRows),
  },
  {
    path: 'move-rows',
    loadComponent: () => import('./move-rows/move-rows').then((m) => m.MoveRows),
  },
  {
    path: 'exchange-rows',
    loadComponent: () => import('./exchange-rows/exchange-rows').then((m) => m.ExchangeRows),
  },
  {
    path: 'row-height',
    loadComponent: () => import('./row-height/row-height').then((m) => m.RowHeight),
  },
  { path: 'cards', loadComponent: () => import('./cards/cards').then((m) => m.Cards) },
];
