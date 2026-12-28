import { Component, ViewEncapsulation } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { DAYS, Plan, PLANS } from '../data/leaves';

@Component({
  selector: 'example-span-columns',
  imports: [WjGrid],
  templateUrl: './span-columns.html',
  styleUrl: './span-columns.scss',
  encapsulation: ViewEncapsulation.None,
})
export class SpanColumns {
  protected readonly plans = PLANS;
  protected readonly columns: readonly WjGridColumn<Plan>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, minWidth: 4.25 },
    ...DAYS.map((day): WjGridColumn<Plan> => ({
      id: day,
      header: day,
      shortHeader: day.slice(0, 2),
      value: ({ days }) => days[day],
      spanColumns: ({ days, restOfLeave }) => (days[day] === 'Leave' ? restOfLeave : []),
      minWidth: 3.25,
    })),
  ];
  protected readonly planId = (plan: Plan): number => plan.id;
  protected readonly leaveClass = (value: unknown): string => (value === 'Leave' ? 'leave' : '');
}
