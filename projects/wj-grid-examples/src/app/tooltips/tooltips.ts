import { Component } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { Task, TASKS } from '../data/tasks';

@Component({
  selector: 'example-tooltips',
  imports: [WjGrid],
  templateUrl: './tooltips.html',
})
export class Tooltips {
  protected readonly tasks = TASKS;
  protected readonly columns: readonly WjGridColumn<Task>[] = [
    { id: 'title', header: 'Task', field: 'title', rowHeader: true, minWidth: 7 },
    { id: 'note', header: 'Note', field: 'note', minWidth: 7 },
    {
      id: 'minutes',
      header: 'Minutes',
      shortHeader: 'Min',
      headerDescription: 'How long it takes one person.',
      field: 'minutes',
      type: 'number',
      width: 4,
    },
  ];
  protected readonly taskId = (task: Task): number => task.id;
}
