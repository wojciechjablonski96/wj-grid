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
];
