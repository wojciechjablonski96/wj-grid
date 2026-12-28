import { Component, computed, signal, type TemplateRef, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridEditorContext,
  wjGridMoveRows,
  type WjGridRowsMove,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';

import { cell, item, press, settle, useGrid } from './testing/grid-dom';

/* The press that places a row, a column or an edge (#649). It is a real one: a click made by
 * script does not move the focus as the browser does, between two cells. */

interface Task {
  readonly id: string;
  readonly title: string;
  readonly team: string;
}

const HEADER = 1;
const LOWER_HALF = { x: 20, y: 34 };

@Component({
  imports: [WjGrid],
  template: `
    <button type="button" id="outside">Outside</button>
    <wj-grid
      ariaLabel="Tasks"
      growWithRows
      moveRows
      reorderColumns
      [columns]="columns"
      [rowId]="rowId"
      [rows]="rows()"
      [style.width.rem]="40"
      [(order)]="order"
      [(widths)]="widths"
      (rowsMove)="onMove($event)"
    />
  `,
})
class TasksHost {
  readonly rows = signal<readonly Task[]>(
    Array.from('abcd', (id) => ({ id, title: `Task ${id}`, team: 'T' })),
  );
  readonly columns: readonly WjGridColumn<Task>[] = [
    { id: 'handle', header: 'Move', rowHandle: true },
    { id: 'title', header: 'Title', field: 'title', rowHeader: true, resizable: true },
    { id: 'team', header: 'Team', field: 'team', resizable: true },
  ];
  readonly rowId = ({ id }: Task): string => id;
  readonly order = signal<readonly string[]>([]);
  readonly widths = signal<Readonly<Record<string, number>>>({});

  onMove(move: WjGridRowsMove<Task>): void {
    this.rows.update((rows) => wjGridMoveRows(rows, move));
  }
}

let host: TasksHost;

const rowOrder = (): string =>
  host
    .rows()
    .map(({ id }) => id)
    .join('');

async function click(target: Element, position?: { x: number; y: number }): Promise<void> {
  await userEvent.click(target, { position });
  await settle();
}

async function chooseInMenuOf(column: number, label: string): Promise<void> {
  cell(HEADER, column).focus();
  await press('{Alt>}{ArrowDown}{/Alt}');
  await click(item(label));
}

describe('WjGrid move mode: the press that places (#649)', () => {
  beforeEach(async () => {
    const fixture = TestBed.createComponent(TasksHost);
    host = fixture.componentInstance;
    useGrid(fixture);
    await settle();
  });

  it('puts the row where it is pressed', async () => {
    await click(cell(2, 0));
    await click(cell(4, 1), LOWER_HALF);

    expect(rowOrder()).toBe('bcad');
  });

  it('puts the column where it is pressed', async () => {
    await chooseInMenuOf(1, 'Move column');
    const team = cell(HEADER, 2);
    await click(team, { x: team.offsetWidth - 60, y: 20 });

    expect(host.order()).toEqual(['handle', 'team', 'title']);
  });

  it('puts the edge where it is pressed', async () => {
    const before = cell(HEADER, 1).offsetWidth;
    await chooseInMenuOf(1, 'Resize');
    await click(cell(HEADER, 1), { x: before - 100, y: 20 });

    expect(cell(HEADER, 1).offsetWidth).toBeLessThan(before - 50);
  });

  it('leaves the row where it is when the press is outside the grid', async () => {
    await click(cell(2, 0));
    await click(document.querySelector('#outside')!);
    await click(cell(4, 1), LOWER_HALF);

    expect(rowOrder()).toBe('abcd');
  });
});

@Component({
  imports: [WjGrid],
  template: `
    <ng-template #editor let-change="change">
      <input id="first" (input)="change('typed')" />
      <input id="second" />
    </ng-template>
    <wj-grid
      ariaLabel="Tasks"
      growWithRows
      [columns]="columns()"
      [rowId]="rowId"
      [rows]="rows"
      [style.width.rem]="40"
      (cellsChange)="changes.push($event)"
    />
  `,
})
class EditorHost {
  readonly rows: readonly Task[] = [{ id: 'a', title: 'Task a', team: 'T' }];
  readonly editor = viewChild.required<TemplateRef<WjGridEditorContext<Task>>>('editor');
  readonly columns = computed<readonly WjGridColumn<Task>[]>(() => [
    { id: 'title', header: 'Title', field: 'title', rowHeader: true, editable: true },
    { id: 'team', header: 'Team', field: 'team', editable: true, editor: this.editor() },
  ]);
  readonly rowId = ({ id }: Task): string => id;
  readonly changes: WjGridCellsChange<Task>[] = [];
}

describe('WjGrid editing: a press in the edited cell (#649)', () => {
  let editorHost: EditorHost;

  beforeEach(async () => {
    const fixture = TestBed.createComponent(EditorHost);
    editorHost = fixture.componentInstance;
    useGrid(fixture);
    await settle();
  });

  it('keeps the field open when the press is beside it', async () => {
    const title = cell(2, 0);
    title.focus();
    await press('{F2}');

    await click(title, { x: 2, y: 2 });

    expect(title.querySelector('input')).not.toBeNull();
    expect(title.contains(document.activeElement)).toBe(true);
  });

  it('sends nothing yet when the press goes to another control of the editor', async () => {
    cell(2, 1).focus();
    await press('{F2}');
    await userEvent.fill(document.querySelector('#first')!, 'x');

    await click(document.querySelector('#second')!);

    expect(document.activeElement?.id).toBe('second');
    expect(editorHost.changes).toEqual([]);
  });
});
