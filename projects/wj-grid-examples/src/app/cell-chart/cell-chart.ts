import { Component } from '@angular/core';
import { WjGrid, WjGridChart, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { CITY_SALES, CitySales, MONTHS } from '../data/city-sales';

@Component({
  selector: 'example-cell-chart',
  imports: [WjGrid, WjGridChart],
  templateUrl: './cell-chart.html',
  styleUrl: './cell-chart.scss',
})
export class CellChart {
  protected readonly sales = CITY_SALES;
  protected readonly columns: readonly WjGridColumn<CitySales>[] = [
    // The names in the chart are those of the row header.
    { id: 'city', header: 'City', field: 'city', rowHeader: true, minWidth: 6 },
    ...MONTHS.map((month, index): WjGridColumn<CitySales> => ({
      id: month,
      header: month,
      type: 'number',
      value: ({ sales }) => sales[index],
      minWidth: 4,
    })),
  ];
  protected readonly cityOf = ({ city }: CitySales): string => city;
}
