import { Component, type TemplateRef, computed, inject, viewChild } from '@angular/core';
import {
  WjGrid,
  WjGridCellContext,
  WjGridColumn,
  WjGridIntl,
  WjGridSparkline,
  wjGridSparklineText,
} from '@wojciechjablonski/grid-angular';

import { HIGHEST_SALES, SHOP_SALES, ShopSales } from '../data/shop-sales';

type Series = ShopSales['sales'];

@Component({
  selector: 'example-cell-charts',
  imports: [WjGrid, WjGridSparkline],
  templateUrl: './cell-charts.html',
})
export class CellCharts {
  protected readonly shops = SHOP_SALES;
  protected readonly highest = HIGHEST_SALES;
  protected readonly shopId = (shop: ShopSales): number => shop.id;

  private readonly trend = viewChild<TemplateRef<WjGridCellContext<ShopSales>>>('trend');
  private readonly months = viewChild<TemplateRef<WjGridCellContext<ShopSales>>>('months');
  private readonly seriesText = wjGridSparklineText(inject(WjGridIntl));

  protected readonly columns = computed<readonly WjGridColumn<ShopSales>[]>(() => [
    { id: 'shop', header: 'Shop', field: 'shop', rowHeader: true, sortable: true, minWidth: 7 },
    { ...this.sales, id: 'trend', header: 'Trend', cell: this.trend() },
    { ...this.sales, id: 'months', header: 'Sales by month', cell: this.months() },
  ]);

  /** What the two columns have in common: they are sorted by the last month. */
  private readonly sales = {
    value: ({ sales }: ShopSales) => (sales.some((month) => month !== null) ? sales : null),
    format: this.seriesText,
    compare: (a: unknown, b: unknown) => lastOf(a as Series) - lastOf(b as Series),
    sortable: true,
    minWidth: 8,
  };
}

const lastOf = (series: Series): number => series.filter((month) => month !== null).at(-1)!;
