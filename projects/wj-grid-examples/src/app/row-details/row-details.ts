import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridRowDetail } from '@wojciechjablonski/grid-angular';

import { Task, TASKS } from '../data/tasks';

@Component({
  selector: 'example-row-details',
  imports: [WjGrid, WjGridRowDetail],
  templateUrl: './row-details.html',
  styleUrl: './row-details.scss',
})
export class RowDetails {
  protected readonly tasks = TASKS;
  protected readonly columns: readonly WjGridColumn<Task>[] = [
    { id: 'title', header: 'Task', field: 'title', rowHeader: true, minWidth: 13 },
    { id: 'minutes', header: 'Minutes', field: 'minutes', type: 'number', minWidth: 6 },
  ];
  protected readonly taskId = (task: Task): number => task.id;
  protected readonly hasNote = (task: Task): boolean => task.note !== '';

  /** By id. The grid writes here what the user opens and closes. */
  protected readonly open = signal<Readonly<Record<string, boolean>>>({ 3: true });
}
