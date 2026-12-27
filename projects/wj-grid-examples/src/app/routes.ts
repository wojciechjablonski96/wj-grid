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
  { path: 'sort', loadComponent: () => import('./sort/sort').then((m) => m.Sort) },
  { path: 'filter', loadComponent: () => import('./filter/filter').then((m) => m.Filter) },
];
