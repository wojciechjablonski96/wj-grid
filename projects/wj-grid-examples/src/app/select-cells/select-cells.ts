import { Component, computed, signal } from '@angular/core';
import { WjGrid, WjGridCellRange, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { Week, WEEKS } from '../data/weeks';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'] as const;

const DAY = { type: 'number', minWidth: 3.5 } as const;

@Component({
  selector: 'example-select-cells',
  imports: [WjGrid],
  templateUrl: './select-cells.html',
})
export class SelectCells {
  protected readonly weeks = WEEKS;
  protected readonly columns: readonly WjGridColumn<Week>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 7.5 },
    { ...DAY, id: 'monday', header: 'Mon', field: 'monday' },
    { ...DAY, id: 'tuesday', header: 'Tue', field: 'tuesday' },
    { ...DAY, id: 'wednesday', header: 'Wed', field: 'wednesday' },
    { ...DAY, id: 'thursday', header: 'Thu', field: 'thursday' },
    { ...DAY, id: 'friday', header: 'Fri', field: 'friday' },
  ];
  protected readonly weekId = (week: Week): number => week.id;

  protected readonly range = signal<WjGridCellRange<Week> | null>(null);

  /** The hours in the marked cells. The names count nothing. */
  protected readonly hours = computed(() => {
    const { rows, columnIds } = this.range() ?? { rows: [], columnIds: [] };
    const days = DAYS.filter((day) => columnIds.includes(day));
    return rows.flatMap((week) => days.map((day) => week[day])).reduce((sum, h) => sum + h, 0);
  });
}
