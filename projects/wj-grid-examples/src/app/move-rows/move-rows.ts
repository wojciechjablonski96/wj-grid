import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  wjGridMoveRows,
  WjGridRowsMove,
} from '@wojciechjablonski/grid-angular';

import { Task, TASKS } from '../data/tasks';

@Component({
  selector: 'example-move-rows',
  imports: [WjGrid],
  templateUrl: './move-rows.html',
})
export class MoveRows {
  protected readonly tasks = signal(TASKS);
  protected readonly columns: readonly WjGridColumn<Task>[] = [
    { id: 'move', header: 'Move', rowHandle: true },
    { id: 'title', header: 'Task', field: 'title', rowHeader: true, minWidth: 11 },
    { id: 'minutes', header: 'Minutes', field: 'minutes', type: 'number', minWidth: 6 },
  ];
  protected readonly taskId = (task: Task): number => task.id;

  /** The grid says where the rows go. You put them there. */
  protected onRowsMove(move: WjGridRowsMove<Task>): void {
    this.tasks.update((tasks) => wjGridMoveRows(tasks, move));
  }
}
