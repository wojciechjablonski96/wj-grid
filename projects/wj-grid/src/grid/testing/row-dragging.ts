import { Component, signal } from '@angular/core';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  WjGridRowDetail,
  type WjGridRowSelection,
  type WjGridRowsMove,
  type WjGridSortKey,
  wjGridMoveRows,
} from '@wojciechjablonski/grid-angular';
import { frames, gridElement, settle } from './grid-dom';
import { middle, mouseDown, moveTo } from './mouse';

/* A grid whose rows are dragged by their handle, and what a drag shows (#947, D5 to D9). */

export interface Task {
  readonly id: string;
  readonly team: string;
}

/** One for each letter; the first two are of a team, the others of another. */
export const tasks = (ids: string): readonly Task[] =>
  Array.from(ids, (id) => ({ id, team: id < 'c' ? 'A' : 'B' }));

/** `n0`, `n1`… for a grid that scrolls. */
export const manyTasks = (count: number): readonly Task[] =>
  Array.from({ length: count }, (_, index) => ({ id: `n${index}`, team: 'A' }));

@Component({
  imports: [WjGrid, WjGridRowDetail],
  // eslint-disable-next-line @angular-eslint/component-max-inline-declarations -- a test host, as in the specs
  template: `
    <wj-grid
      ariaLabel="Tasks"
      [cardBelow]="cards() ? 100 : undefined"
      [columns]="columns()"
      [moveRows]="moveRows()"
      [pinnedBottomRows]="bottom()"
      [pinnedTopRows]="top()"
      [rowId]="rowId"
      [rowMinHeight]="rowMinHeight()"
      [rowSelection]="selection()"
      [rows]="rows()"
      [sort]="sort()"
      [style.height.rem]="height()"
      [style.width.rem]="40"
      [(selectedKeys)]="selected"
      (apiReady)="api = $event"
      (rowsMove)="onMove($event)"
    >
      @if (hasDetails()) {
        <ng-template [wjGridRowDetail]="rows()"><p style="height: 4rem">Detail</p></ng-template>
      }
    </wj-grid>
  `,
})
export class RowsHost {
  readonly rows = signal(tasks('abcde'));
  readonly top = signal<readonly Task[]>([]);
  readonly bottom = signal<readonly Task[]>([]);
  readonly columns = signal<readonly WjGridColumn<Task>[]>([
    { id: 'handle', header: 'Move', rowHandle: true },
    { id: 'id', header: 'Task', field: 'id', rowHeader: true, sortable: true },
    { id: 'team', header: 'Team', field: 'team' },
  ]);
  readonly moveRows = signal(true);
  readonly height = signal(20);
  readonly cards = signal(false);
  readonly hasDetails = signal(false);
  readonly rowMinHeight = signal<((row: Task) => number) | undefined>(undefined);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly selection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selected = signal<readonly unknown[]>([]);
  readonly rowId = (row: Task): string => row.id;
  api!: WjGridApi<Task>;

  /** What the app does with a move. */
  answer: 'at once' | 'later' | 'never' = 'at once';
  asked: WjGridRowsMove<Task> | null = null;

  onMove(move: WjGridRowsMove<Task>): void {
    this.asked = move;
    if (this.answer === 'at once') {
      this.write();
    }
  }

  write(): void {
    this.rows.update((rows) => wjGridMoveRows(rows, this.asked!));
  }
}

/** The drawn row with an id. */
export function rowOf(id: string): HTMLElement {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > .row')).find(
    (row) => row.querySelector('[role=rowheader]')?.textContent?.trim() === id,
  )!;
}

export const topOf = (element: Element): number => element.getBoundingClientRect().top;

export const handleOf = (id: string): HTMLElement =>
  rowOf(id).querySelector<HTMLElement>('[data-wj-grid-row-handle]')!;

/** What follows the pointer: the held row, and its open detail. */
export const lifted = (): HTMLElement[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('.wj-grid-lifted'));

/** Where a release leaves the rows, or the line or the outline there. */
export const line = (): HTMLElement | null => gridElement().querySelector('.row-line');

export const label = (): HTMLElement | null => document.querySelector('.drag-label');

/** A height on a row: near its top or its bottom. */
export function heightOn(row: Element, half: 'upper' | 'lower'): number {
  const { top, height } = row.getBoundingClientRect();
  return top + height * (half === 'upper' ? 0.2 : 0.8);
}

/** Presses the handle of a row and moves to a height of the viewport, straight up or down. */
export async function grabRow(id: string, y: number): Promise<{ clientX: number }> {
  const { clientX } = middle(handleOf(id));
  mouseDown(handleOf(id));
  await moveTo({ clientX, clientY: y });
  return { clientX };
}

/** Until a scroll, a measure and the frame of the drag after them are drawn. */
export async function settleFrames(): Promise<void> {
  await settle();
  await frames(3);
  await settle();
}
