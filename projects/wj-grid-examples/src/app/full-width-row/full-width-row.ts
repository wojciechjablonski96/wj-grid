import { Component } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridFullWidthRow } from '@wojciechjablonski/grid-angular';

import { Task, TASKS } from '../data/tasks';

const NOTICE: Task = { id: 0, title: 'The shop opens at 9:00', minutes: 0, note: '' };

@Component({
  selector: 'example-full-width-row',
  imports: [WjGrid, WjGridFullWidthRow],
  templateUrl: './full-width-row.html',
})
export class FullWidthRow {
  /** A notice is a row as the others, between two tasks. */
  protected readonly rows: readonly Task[] = [...TASKS.slice(0, 3), NOTICE, ...TASKS.slice(3)];
  protected readonly columns: readonly WjGridColumn<Task>[] = [
    { id: 'title', header: 'Task', field: 'title', rowHeader: true, minWidth: 12 },
    { id: 'minutes', header: 'Minutes', field: 'minutes', type: 'number', minWidth: 6 },
  ];
  protected readonly taskId = (task: Task): number => task.id;
  protected readonly isNotice = (task: Task): boolean => task === NOTICE;
}
