import { Component, signal } from '@angular/core';
import {
  WjGrid,
  WjGridColumn,
  wjGridMoveRows,
  WjGridRowsReceive,
} from '@wojciechjablonski/grid-angular';

import { Task, TASKS } from '../data/tasks';

@Component({
  selector: 'example-exchange-rows',
  imports: [WjGrid],
  templateUrl: './exchange-rows.html',
  styleUrl: './exchange-rows.scss',
})
export class ExchangeRows {
  protected readonly today = signal<readonly Task[]>(TASKS.slice(0, 3));
  protected readonly later = signal<readonly Task[]>(TASKS.slice(3));
  protected readonly columns: readonly WjGridColumn<Task>[] = [
    { id: 'move', header: 'Move', rowHandle: true },
    { id: 'title', header: 'Task', field: 'title', rowHeader: true, minWidth: 10 },
  ];
  protected readonly taskId = (task: Task): number => task.id;

  protected receive(move: WjGridRowsReceive<Task>): void {
    const [to, from] = move.from === 'later' ? [this.today, this.later] : [this.later, this.today];
    const moved = new Set(move.rows);
    // Both lists at once, so a task is never in two of them or in none.
    to.update((tasks) => wjGridMoveRows(tasks, move));
    from.update((tasks) => tasks.filter((task) => !moved.has(task)));
  }
}
