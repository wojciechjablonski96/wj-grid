import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridColumn,
  type WjGridRowSelection,
  type WjGridRowsMove,
  wjGridMoveRows,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  elapse,
  fakeDelays,
  frames,
  gridElement,
  liveRegionText,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { mouseDown, moveTo, release } from './testing/mouse';

/* Rows moved within a group, and to another (#289, D9), on a real grid. */

interface Task {
  readonly id: string;
  readonly team: string | null;
  readonly due: Date;
}

const DAY = new Date(2026, 0, 5);
const LATE = new Date(2026, 0, 6, 15, 30);
const task = (id: string, team: string | null): Task => ({
  id,
  team,
  due: team === 'X' ? DAY : LATE,
});

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Tasks"
      moveRows
      rowGroupFooters
      [columns]="columns()"
      [groupBy]="groupBy()"
      [openRowGroups]="open()"
      [rowId]="rowId"
      [rowSelection]="selection()"
      [rows]="rows()"
      [style.height.rem]="40"
      [style.width.rem]="40"
      [(selectedKeys)]="selected"
      (rowsMove)="onMove($event)"
    />
  `,
})
class TasksHost {
  readonly rows = signal<readonly Task[]>([
    task('a', 'X'),
    task('b', 'X'),
    task('c', 'Y'),
    task('d', 'Y'),
    task('e', 'Z'),
  ]);
  readonly groupBy = signal<readonly string[]>(['team']);
  readonly open = signal<Readonly<Record<string, boolean>>>({});
  readonly selection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selected = signal<readonly unknown[]>([]);
  readonly rowId = (row: Task): string => row.id;
  readonly columns = signal<readonly WjGridColumn<Task>[]>([
    { id: 'handle', header: 'Move', rowHandle: true },
    { id: 'name', header: 'Name', field: 'id', rowHeader: true },
    { id: 'team', header: 'Team', field: 'team', groupable: true, editable: true },
    { id: 'due', header: 'Due', field: 'due', type: 'date', groupable: true, editable: true },
  ]);
  readonly moves: string[] = [];

  setColumn(id: string, change: Partial<WjGridColumn<Task>>): void {
    this.columns.update((columns) =>
      columns.map((column) => (column.id === id ? { ...column, ...change } : column)),
    );
  }

  /** What the app does with a move, when not all of it. */
  answer: ((move: WjGridRowsMove<Task>) => void) | undefined;

  onMove(move: WjGridRowsMove<Task>): void {
    const moved = move.rows.map(({ id }) => id).join('');
    const values = move.changes.map(({ row, columnId, value }) => `${row.id}.${columnId}=${value}`);
    this.moves.push([moved, move.side, move.anchor?.id, ...values].join(' '));
    if (this.answer) {
      this.answer(move);
      return;
    }
    this.rows.update((rows) =>
      wjGridMoveRows(rows, move).map((row) =>
        move.changes
          .filter((change) => change.row === row)
          .reduce((next, { columnId, value }) => ({ ...next, [columnId]: value }), row),
      ),
    );
  }
}

let host: TasksHost;

async function setUp(configure: (h: TasksHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(TasksHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const inTeams = (): string =>
  host
    .rows()
    .map(({ id, team }) => id + team)
    .join(' ');
const line = (): HTMLElement | null => gridElement().querySelector('.row-line');
const rowOf = (id: string): HTMLElement =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > .row')).find(
    (row) => row.querySelector('[data-col="1"]')?.textContent!.trim() === id,
  )!;
const groupRow = (label: string): HTMLElement =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > .row-group')).find((row) =>
    row.textContent!.includes(`${label} (`),
  )!;
const handleOf = (id: string): HTMLElement =>
  rowOf(id).querySelector<HTMLElement>('[data-wj-grid-row-handle]')!;

async function hold(id: string): Promise<void> {
  rowOf(id).querySelector<HTMLElement>('[data-col="0"]')!.focus();
  await settle();
  await press('{Enter}');
}

async function dragTo(id: string, target: HTMLElement, part: number): Promise<void> {
  mouseDown(handleOf(id));
  const box = target.getBoundingClientRect();
  await moveTo({ clientX: box.left + 100, clientY: box.top + box.height * part });
  await release();
}

/** The key of a closed group in `openRowGroups`. */
const closed = (team: string): Record<string, boolean> => ({
  [JSON.stringify([['team', team]])]: false,
});

describe('moveRows in groups (#289, D9)', () => {
  it('moves a row within its group, with no value to change', async () => {
    await setUp();
    await hold('a');
    await press('{ArrowDown}{Enter}');
    expect(host.moves).toEqual(['a after b']);
    expect(inTeams()).toBe('bX aX cY dY eZ');
  });

  it('asks for the value of the group a row goes to', async () => {
    await setUp();
    await hold('b');
    await press('{ArrowDown}{Enter}');
    expect(host.moves).toEqual(['b before c b.team=Y']);
    expect(inTeams()).toBe('aX bY cY dY eZ');
    expect(active()).toBe(rowOf('b').querySelector('[data-col="0"]'));
    await press('{Enter}{End}{Enter}');
    expect(host.moves.at(-1)).toBe('b after e b.team=Z');
  });

  it('says the position in the group', async () => {
    fakeDelays();
    await setUp();
    await hold('b');
    await elapse();
    expect(liveRegionText()).toContain('position 2 of 2 in X');
    await press('{ArrowDown}');
    await elapse();
    expect(liveRegionText()).toContain('position 1 of 3 in Y');
    await press('{Enter}');
    await elapse();
    expect(liveRegionText()).toContain('b moved');
  });

  it('puts a row last in a closed group, drawn around its row', async () => {
    fakeDelays();
    await setUp((h) => h.open.set(closed('Y')));
    await hold('b');
    await press('{ArrowDown}');
    const drawn = line()!.getBoundingClientRect();
    const group = groupRow('Y').getBoundingClientRect();
    expect(line()!.classList).toContain('inside');
    expect(Math.abs(drawn.top - group.top)).toBeLessThan(2);
    expect(Math.abs(drawn.height - group.height)).toBeLessThan(2);
    await press('{Enter}');
    await elapse();
    expect(host.moves).toEqual(['b after d b.team=Y']);
    expect(liveRegionText()).toContain('b moved');
    expect(groupRow('Y').contains(active())).toBe(true);
  });

  it('takes selected rows of several groups, those of closed ones too', async () => {
    await setUp((h) => {
      h.selection.set('multiple');
      h.selected.set(['a', 'c', 'e']);
      h.open.set(closed('Z'));
    });
    await hold('c');
    await press('{Enter}');
    expect(host.moves).toEqual(['ace before d a.team=Y e.team=Y']);
    expect(inTeams()).toBe('bX aY cY eY dY');
  });

  it.each<[string, (h: TasksHost) => void]>([
    ['not editable', (h) => h.setColumn('team', { editable: false })],
    ['refused', (h) => h.setColumn('team', { validate: () => 'No' })],
    ['a shorter key', (h) => h.setColumn('team', { valueKey: (value) => String(value) })],
    ['a day of a date with a time', (h) => h.groupBy.set(['due'])],
  ])('has no place in a group whose value is %s', async (_, configure) => {
    await setUp(configure);
    await hold('b');
    await press('{End}{Enter}');
    expect(host.moves).toEqual([]);
    await dragTo('b', rowOf('d'), 0.8);
    expect(host.moves).toEqual([]);
  });

  it.each([0, 1])('refuses a day of which row %i has an hour', async (late) => {
    await setUp((h) => {
      h.rows.set([
        { id: 'a', team: 'X', due: late === 0 ? new Date(2026, 0, 5, 15, 30) : DAY },
        { id: 'b', team: 'X', due: late === 1 ? new Date(2026, 0, 5, 15, 30) : DAY },
        { id: 'c', team: 'X', due: LATE },
        { id: 'd', team: 'X', due: LATE },
      ]);
      h.groupBy.set(['due']);
    });
    await hold('c');
    await press('{Home}');
    expect(line()!.getBoundingClientRect().top).toBeGreaterThan(
      rowOf('b').getBoundingClientRect().bottom,
    );
    await press('{Enter}');
    expect(host.moves).toEqual([]);
  });

  it('is seen through over a closed group, which has its outline (#947, D6)', async () => {
    await setUp((h) => h.open.set(closed('Y')));
    const box = groupRow('Y').getBoundingClientRect();
    mouseDown(handleOf('b'));
    await moveTo({ clientX: box.left + 100, clientY: box.top + box.height / 2 });
    expect(line()!.classList).toContain('inside');
    expect(rowOf('b').classList).toContain('wj-grid-lifted');
    expect(getComputedStyle(rowOf('b')).opacity).toBe('0.6');
    await release();
    expect(host.moves).toEqual(['b after d b.team=Y']);
  });

  it('keeps the held row under the group row that stays at the top (#947, D6)', async () => {
    await setUp((h) => h.rows.set(Array.from({ length: 40 }, (_, i) => task(`t${i}`, 'X'))));
    gridElement().scrollTop = 200;
    await settle();
    await frames(2);
    await settle();
    const stuck = gridElement().querySelector('.stuck-groups')!;
    mouseDown(handleOf('t12'));
    const { left } = gridElement().getBoundingClientRect();
    const { bottom } = stuck.getBoundingClientRect();
    await moveTo({ clientX: left + 100, clientY: bottom + 1 });
    expect(rowOf('t12').getBoundingClientRect().top).toBeCloseTo(bottom, 0);
    await release();
  });

  it('does not take up a row that has nowhere to go', async () => {
    fakeDelays();
    await setUp((h) => h.setColumn('team', { editable: false }));
    mouseDown(handleOf('e'));
    const box = rowOf('a').getBoundingClientRect();
    await moveTo({ clientX: box.left + 100, clientY: box.top + 5 });
    expect(line()).toBeNull();
    await release();
    await elapse();
    expect(liveRegionText()).not.toContain('not moved');
    await hold('e');
    await elapse();
    expect(line()).toBeNull();
    expect(liveRegionText()).toContain('e not moved');
  });

  it('moves a selected row out of a closed group to the one that is held', async () => {
    await setUp((h) => {
      h.selection.set('multiple');
      h.selected.set(['a', 'e']);
      h.open.set(closed('X'));
      h.rows.update((rows) => [...rows, task('f', 'Z')]);
    });
    await hold('e');
    await press('{Enter}');
    expect(host.moves).toEqual(['ae before f a.team=Z']);
  });

  it.each<[string, string, (move: WjGridRowsMove<Task>) => void]>([
    ['the order', '{Enter}', (move) => host.rows.update((rows) => wjGridMoveRows(rows, move))],
    [
      'the values',
      '{End}{Enter}',
      () =>
        host.rows.update((rows) =>
          rows.map((row) => (row.id === 'b' ? { ...row, team: 'Y' } : row)),
        ),
    ],
  ])('says nothing moved when the app writes only %s', async (_, keys, answer) => {
    fakeDelays();
    await setUp((h) => {
      h.answer = answer;
      h.selection.set('multiple');
      h.selected.set(['b', 'c']);
    });
    await hold('c');
    await press(keys);
    expect(host.moves).toHaveLength(1);
    await elapse();
    expect(liveRegionText()).not.toContain('moved');
  });
});

describe('moveRows in groups: after the move, and the line (#289, D9)', () => {
  it('goes on when the group it left is gone', async () => {
    fakeDelays();
    await setUp();
    await hold('e');
    await press('{Home}{Enter}');
    await elapse();
    expect(groupRow('Z')).toBeUndefined();
    expect(active()).toBe(rowOf('e').querySelector('[data-col="0"]'));
    expect(liveRegionText()).toContain('e moved');
  });

  it('says where the held row is in a group that not all of them may join', async () => {
    fakeDelays();
    await setUp((h) => {
      h.selection.set('multiple');
      h.selected.set(['b', 'c']);
      h.setColumn('team', { editable: (row) => row.id !== 'c' });
      h.rows.update((rows) => [task('g', 'X'), ...rows]);
    });
    await hold('b');
    await elapse();
    expect(liveRegionText()).not.toContain('position 1 ');
  });

  it('keeps the line clear of the group rows that stay in view', async () => {
    await setUp((h) => {
      h.rows.set(Array.from({ length: 100 }, (_, index) => task(`n${index}`, 'X')));
    });
    await hold('n1');
    // One at a time: the grid scrolls once it has drawn the line.
    for (const key of ['{End}', '{PageUp}', '{PageUp}', '{PageUp}']) {
      await press(key);
      await frames(2);
    }
    const stuck = gridElement().querySelector('.stuck-groups');
    expect(stuck).not.toBeNull();
    const margin = parseFloat(getComputedStyle(line()!).scrollMarginTop);
    expect(margin - stuck!.getBoundingClientRect().height).toBe(48);
    expect(line()!.getBoundingClientRect().top).toBeGreaterThan(
      stuck!.getBoundingClientRect().bottom,
    );
  });

  it('gives a day without a time', async () => {
    await setUp((h) => h.groupBy.set(['due']));
    await hold('c');
    await press('{Home}{Enter}');
    expect(host.moves).toEqual([`c before a c.due=${DAY}`]);
  });

  it('asks for the values of each level', async () => {
    await setUp((h) => {
      h.rows.set([
        { id: 'a', team: 'X', due: DAY },
        { id: 'b', team: 'Y', due: new Date(2026, 0, 6) },
      ]);
      h.groupBy.set(['team', 'due']);
    });
    await hold('b');
    await press('{Home}{Enter}');
    expect(host.moves).toEqual([`b before a b.team=X b.due=${DAY}`]);
  });

  it('drops on a group row as the first of it, and on its totals as the last', async () => {
    await setUp((h) => h.setColumn('name', { aggregate: 'count' }));
    await dragTo('e', groupRow('X'), 0.5);
    expect(host.moves).toEqual(['e before a e.team=X']);
    const totals = Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > .row')).find(
      (row) => row.textContent!.includes('Total of Y'),
    );
    expect(totals).toBeDefined();
    await dragTo('b', totals!, 0.5);
    expect(host.moves.at(-1)).toBe('b after d b.team=Y');
  });

  it('gives up when the group of the row closes', async () => {
    await setUp();
    await hold('c');
    host.open.set(closed('Y'));
    await settle();
    expect(line()).toBeNull();
    expect(host.moves).toEqual([]);
  });
});
