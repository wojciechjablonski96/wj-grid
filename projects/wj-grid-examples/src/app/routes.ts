import { Routes } from '@angular/router';

/** One route per example, with the name of its folder: `scripts/examples.test.mjs` compares them. */
export const routes: Routes = [
  { path: 'overview', loadComponent: () => import('./overview/overview').then((m) => m.Overview) },
  {
    path: 'full-grid',
    loadComponent: () => import('./full-grid/full-grid').then((m) => m.FullGrid),
  },
  {
    path: 'first-grid',
    loadComponent: () => import('./first-grid/first-grid').then((m) => m.FirstGrid),
  },
  { path: 'theme', loadComponent: () => import('./theme/theme').then((m) => m.Theme) },
  { path: 'language', loadComponent: () => import('./language/language').then((m) => m.Language) },
  {
    path: 'right-to-left',
    loadComponent: () => import('./right-to-left/right-to-left').then((m) => m.RightToLeft),
  },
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
  {
    path: 'combined-filter',
    loadComponent: () => import('./combined-filter/combined-filter').then((m) => m.CombinedFilter),
  },
  { path: 'find', loadComponent: () => import('./find/find').then((m) => m.Find) },
  { path: 'search', loadComponent: () => import('./search/search').then((m) => m.Search) },
  {
    path: 'select-rows',
    loadComponent: () => import('./select-rows/select-rows').then((m) => m.SelectRows),
  },
  {
    path: 'row-numbers',
    loadComponent: () => import('./row-numbers/row-numbers').then((m) => m.RowNumbers),
  },
  {
    path: 'group-rows',
    loadComponent: () => import('./group-rows/group-rows').then((m) => m.GroupRows),
  },
  {
    path: 'pivot',
    loadComponent: () => import('./pivot/pivot').then((m) => m.Pivot),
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
  {
    path: 'cell-templates',
    loadComponent: () => import('./cell-templates/cell-templates').then((m) => m.CellTemplates),
  },
  {
    path: 'wrap-text',
    loadComponent: () => import('./wrap-text/wrap-text').then((m) => m.WrapText),
  },
  {
    path: 'span-rows',
    loadComponent: () => import('./span-rows/span-rows').then((m) => m.SpanRows),
  },
  {
    path: 'span-columns',
    loadComponent: () => import('./span-columns/span-columns').then((m) => m.SpanColumns),
  },
  {
    path: 'select-cells',
    loadComponent: () => import('./select-cells/select-cells').then((m) => m.SelectCells),
  },
  {
    path: 'copy-cells',
    loadComponent: () => import('./copy-cells/copy-cells').then((m) => m.CopyCells),
  },
  {
    path: 'cell-colors',
    loadComponent: () => import('./cell-colors/cell-colors').then((m) => m.CellColors),
  },
  {
    path: 'cell-formulas',
    loadComponent: () => import('./cell-formulas/cell-formulas').then((m) => m.CellFormulas),
  },
  {
    path: 'cell-menu',
    loadComponent: () => import('./cell-menu/cell-menu').then((m) => m.CellMenu),
  },
  {
    path: 'calculated-columns',
    loadComponent: () =>
      import('./calculated-columns/calculated-columns').then((m) => m.CalculatedColumns),
  },
  {
    path: 'cell-notes',
    loadComponent: () => import('./cell-notes/cell-notes').then((m) => m.CellNotes),
  },
  {
    path: 'cell-charts',
    loadComponent: () => import('./cell-charts/cell-charts').then((m) => m.CellCharts),
  },
  {
    path: 'cell-chart',
    loadComponent: () => import('./cell-chart/cell-chart').then((m) => m.CellChart),
  },
  { path: 'tooltips', loadComponent: () => import('./tooltips/tooltips').then((m) => m.Tooltips) },
  {
    path: 'edit-cells',
    loadComponent: () => import('./edit-cells/edit-cells').then((m) => m.EditCells),
  },
  {
    path: 'search-options',
    loadComponent: () => import('./search-options/search-options').then((m) => m.SearchOptions),
  },
  {
    path: 'cell-editor',
    loadComponent: () => import('./cell-editor/cell-editor').then((m) => m.CellEditor),
  },
  {
    path: 'check-cells',
    loadComponent: () => import('./check-cells/check-cells').then((m) => m.CheckCells),
  },
  {
    path: 'undo-changes',
    loadComponent: () => import('./undo-changes/undo-changes').then((m) => m.UndoChanges),
  },
  {
    path: 'save-changes',
    loadComponent: () => import('./save-changes/save-changes').then((m) => m.SaveChanges),
  },
  {
    path: 'grid-states',
    loadComponent: () => import('./grid-states/grid-states').then((m) => m.GridStates),
  },
  { path: 'pages', loadComponent: () => import('./pages/pages').then((m) => m.Pages) },
  {
    path: 'live-rows',
    loadComponent: () => import('./live-rows/live-rows').then((m) => m.LiveRows),
  },
  {
    path: 'server-rows',
    loadComponent: () => import('./server-rows/server-rows').then((m) => m.ServerRows),
  },
  {
    path: 'server-groups',
    loadComponent: () => import('./server-groups/server-groups').then((m) => m.ServerGroups),
  },
  {
    path: 'server-pivot',
    loadComponent: () => import('./server-pivot/server-pivot').then((m) => m.ServerPivot),
  },
  {
    path: 'server-tree',
    loadComponent: () => import('./server-tree/server-tree').then((m) => m.ServerTree),
  },
  {
    path: 'many-rows',
    loadComponent: () => import('./many-rows/many-rows').then((m) => m.ManyRows),
  },
  { path: 'grid-api', loadComponent: () => import('./grid-api/grid-api').then((m) => m.GridApi) },
  {
    path: 'sort-control',
    loadComponent: () => import('./sort-control/sort-control').then((m) => m.SortControl),
  },
  {
    path: 'status-bar',
    loadComponent: () => import('./status-bar/status-bar').then((m) => m.StatusBar),
  },
  {
    path: 'side-panel',
    loadComponent: () => import('./side-panel/side-panel').then((m) => m.SidePanel),
  },
  {
    path: 'export-files',
    loadComponent: () => import('./export-files/export-files').then((m) => m.ExportFiles),
  },
  {
    path: 'export-pdf',
    loadComponent: () => import('./export-pdf/export-pdf').then((m) => m.ExportPdf),
  },
  {
    path: 'model-state',
    loadComponent: () => import('./model-state/model-state').then((m) => m.ModelState),
  },
  {
    path: 'print-rows',
    loadComponent: () => import('./print-rows/print-rows').then((m) => m.PrintRows),
  },
  {
    path: 'keep-state',
    loadComponent: () => import('./keep-state/keep-state').then((m) => m.KeepState),
  },
];
