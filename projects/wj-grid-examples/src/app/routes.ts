import { Routes } from '@angular/router';

/** One route per example, with the name of its folder: `scripts/examples.test.mjs` compares them. */
export const routes: Routes = [
  { path: 'filter', loadComponent: () => import('./filter/filter').then((m) => m.Filter) },
  {
    path: 'first-grid',
    loadComponent: () => import('./first-grid/first-grid').then((m) => m.FirstGrid),
  },
  { path: 'sort', loadComponent: () => import('./sort/sort').then((m) => m.Sort) },
];
