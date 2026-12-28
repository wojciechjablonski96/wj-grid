import { Component } from '@angular/core';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';

import { Task, TASKS } from '../data/tasks';

@Component({
  selector: 'example-wrap-text',
  imports: [WjGrid],
  templateUrl: './wrap-text.html',
})
export class WrapText {
  protected readonly tasks = TASKS;
  protected readonly columns: readonly WjGridColumn<Task>[] = [
    { id: 'title', header: 'Task', field: 'title', rowHeader: true, minWidth: 9 },
    { id: 'note', header: 'Note', field: 'note', wrap: true, flex: 2, minWidth: 10 },
  ];
  protected readonly taskId = (task: Task): number => task.id;
}
