import { Component, signal } from '@angular/core';
import { WjGrid, WjGridColumn, WjGridDensity } from '@wojciechjablonski/grid-angular';

import { Task, TASKS } from '../data/tasks';

@Component({
  selector: 'example-row-height',
  imports: [WjGrid],
  templateUrl: './row-height.html',
  styleUrl: './row-height.scss',
})
export class RowHeight {
  protected readonly tasks = TASKS;
  protected readonly columns: readonly WjGridColumn<Task>[] = [
    { id: 'title', header: 'Task', field: 'title', rowHeader: true, minWidth: 10 },
    // As many lines as the text needs.
    { id: 'note', header: 'Note', field: 'note', wrap: true, flex: 2, minWidth: 10 },
  ];
  protected readonly taskId = (task: Task): number => task.id;

  protected readonly densities: readonly WjGridDensity[] = ['compact', 'comfortable', 'spacious'];
  protected readonly density = signal<WjGridDensity>('comfortable');
}
