import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridColumn,
  type WjGridRowExchange,
  type WjGridRowSelection,
  type WjGridRowsMove,
  type WjGridRowsReceive,
  type WjGridSortKey,
  wjGridMoveRows,
} from '@wojciechjablonski/grid-angular';
import { elapse, fakeDelays, liveRegionText, press, settle, useGrid } from './testing/grid-dom';
import { iconIn } from './testing/icons';
import { mouseDown, moveTo, release } from './testing/mouse';
import { finishGlides, finishTransitions } from './testing/transitions';

/* Rows the user gives from one grid to another (#289, D11 and D12), on real grids. */

interface Job {
  readonly id: string;
  readonly team: string;
  readonly under?: string;
}

const jobs = (ids: string): readonly Job[] =>
  Array.from(ids, (id) => ({ id, team: id < 'd' ? 'X' : 'Y' }));

/** What one of the grids is given. */
class ListState {
  readonly rows = signal<readonly Job[]>([]);
  readonly exchange = signal<WjGridRowExchange | undefined>(undefined);
  readonly moveRows = signal<boolean | ((row: Job) => boolean)>(false);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly groupBy = signal<readonly string[]>([]);
  readonly parentId = signal<((row: Job) => string | undefined) | undefined>(undefined);
  readonly selection = signal<WjGridRowSelection | undefined>(undefined);
  readonly filter = signal('');
  readonly selected = signal<readonly unknown[]>([]);

  constructor(ids: string, id: string) {
    this.rows.set(jobs(ids));
    this.exchange.set({ group: 'jobs', id, label: id === 'one' ? 'To do' : 'Done' });
  }

  ids(): string {
    return this.rows()
      .map((row) => row.id)
      .join('');
  }
}

@Component({
  imports: [WjGrid],
  template: `
    <div style="display: flex; flex-direction: column; gap: 2rem">
      @for (list of shown(); track list) {
        <wj-grid
          style="flex: none; width: 18rem; height: 12rem"
          [ariaLabel]="list.exchange()?.label"
          [columns]="columns"
          [groupBy]="list.groupBy()"
          [moveRows]="list.moveRows()"
          [parentId]="list.parentId()"
          [rowExchange]="list.exchange()"
          [rowId]="rowId"
          [rowSelection]="list.selection()"
          [quickFilter]="list.filter()"
          [rows]="list.rows()"
          [(selectedKeys)]="list.selected"
          [(sort)]="list.sort"
          (rowsMove)="onMove(list, $event)"
          (rowsReceive)="onReceive(list, $event)"
        />
      }
    </div>
  `,
})
class JobsHost {
  readonly one = new ListState('abc', 'one');
  readonly two = new ListState('de', 'two');
  readonly shown = signal<readonly ListState[]>([this.one, this.two]);
  readonly rowId = (row: Job): string => row.id;
  readonly columns: readonly WjGridColumn<Job>[] = [
    { id: 'handle', header: 'Move', rowHandle: true, width: 3 },
    { id: 'name', header: 'Name', field: 'id', rowHeader: true, sortable: true },
    { id: 'team', header: 'Team', field: 'team', groupable: true, editable: true },
  ];
  readonly events: string[] = [];
  /** Whether the app does what it is asked. */
  writes = true;
  /** The rows it does not let go. */
  keeps = '';

  onMove(list: ListState, move: WjGridRowsMove<Job>): void {
    this.events.push(`moved ${move.rows.map(({ id }) => id).join('')}`);
    list.rows.update((rows) => wjGridMoveRows(rows, move));
  }

  onReceive(list: ListState, move: WjGridRowsReceive<Job>): void {
    const values = move.changes.map(({ row, columnId, value }) => `${row.id}.${columnId}=${value}`);
    const ids = move.rows.map(({ id }) => id).join('');
    const parent = 'parent' in move ? [`in ${move.parent?.id ?? 'top'}`] : [];
    const words = [ids, 'from', move.from, move.side, move.anchor?.id, ...parent, ...values];
    this.events.push(words.join(' '));
    if (!this.writes) {
      return;
    }
    const source = [this.one, this.two].find((other) => other.exchange()?.id === move.from)!;
    list.rows.update((rows) => wjGridMoveRows(rows, move));
    source.rows.update((rows) =>
      rows.filter((row) => !move.rows.includes(row) || this.keeps.includes(row.id)),
    );
  }
}

let host: JobsHost;
let fixture: ComponentFixture<JobsHost>;

async function setUp(configure: (h: JobsHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(JobsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const grids = (): HTMLElement[] =>
  Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('wj-grid'));
const rowOf = (id: string, grid: HTMLElement): HTMLElement =>
  Array.from(grid.querySelectorAll<HTMLElement>('.sizer > .row')).find(
    (row) => row.querySelector('[data-col="1"]')?.textContent!.trim() === id,
  )!;
const handleOf = (id: string, grid = grids()[0]): HTMLElement =>
  rowOf(id, grid).querySelector<HTMLElement>('[data-wj-grid-row-handle]')!;
const lineIn = (grid: HTMLElement): HTMLElement | null => grid.querySelector('.row-line');
const isAimedAt = (grid: HTMLElement): boolean => grid.classList.contains('wj-grid-takes-rows');
const menuLabels = (): string[] =>
  Array.from(document.querySelectorAll('[role=menuitem]'), (item) => item.textContent!.trim());

/** Drags a row of the first grid over a part of an element. */
async function drag(id: string, onto: HTMLElement, part = 0.5): Promise<void> {
  finishGlides();
  mouseDown(handleOf(id));
  const box = onto.getBoundingClientRect();
  await moveTo({ clientX: box.left + box.width / 2, clientY: box.top + box.height * part });
}

async function focusHandle(id: string, grid = grids()[0]): Promise<void> {
  rowOf(id, grid).querySelector<HTMLElement>('[data-col="0"]')!.focus();
  await settle();
}

async function choose(label: string): Promise<void> {
  Array.from(document.querySelectorAll<HTMLElement>('[role=menuitem]'))
    .find((item) => item.textContent!.trim() === label)!
    .click();
  await settle();
}

describe('rowExchange: the held row (#947)', () => {
  it('puts the held row back and names it while it is over another grid (#947, D6)', async () => {
    await setUp((h) => h.one.moveRows.set(true));
    const [one, two] = grids();
    const held = rowOf('a', one);
    const tops = (): number[] =>
      ['a', 'b', 'c'].map((id) => rowOf(id, one).getBoundingClientRect().top);
    const places = tops();
    const lower = rowOf('b', one).getBoundingClientRect();
    await drag('a', rowOf('b', one), 0.8);
    expect(held.classList).toContain('wj-grid-lifted');
    expect(document.querySelector('.drag-label')).toBeNull();

    const other = rowOf('d', two).getBoundingClientRect();
    await moveTo({ clientX: other.left + 100, clientY: other.top + 5 });
    finishGlides();
    finishTransitions();
    await settle();
    expect(held.classList).not.toContain('wj-grid-lifted');
    expect(held.classList).toContain('moving');
    expect(tops()).toEqual(places);
    expect(document.querySelector('.drag-label')!.textContent).toBe('a');

    await moveTo({ clientX: lower.left + 100, clientY: lower.top + lower.height * 0.8 });
    expect(held.classList).toContain('wj-grid-lifted');
    expect(document.querySelector('.drag-label')).toBeNull();
    await release();
    expect(host.events).toEqual(['moved a']);
  });

  it('is at its place outside the grids, and named there', async () => {
    await setUp((h) => h.one.moveRows.set(true));
    const [one] = grids();
    const held = rowOf('a', one);
    const start = held.getBoundingClientRect().top;
    await drag('a', rowOf('b', one), 0.8);
    const { left, bottom } = one.getBoundingClientRect();
    await moveTo({ clientX: left + 100, clientY: bottom + 10 });
    finishGlides();
    finishTransitions();
    await settle();
    expect(held.classList).not.toContain('wj-grid-lifted');
    expect(held.getBoundingClientRect().top).toBeCloseTo(start, 0);
    expect(document.querySelector('.drag-label')!.textContent).toBe('a');
    await press('{Escape}');
    expect(document.querySelector('.drag-label')).toBeNull();
    expect(held.style.translate).toBe('');
    await release();
    expect(host.events).toEqual([]);
  });
});

describe('rowExchange: the line (#947, D10)', () => {
  /** What the line in a grid does on its way to another place. */
  function transitionsOf(line: HTMLElement): string[] {
    const seen: string[] = [];
    line.addEventListener('transitionrun', ({ propertyName }) => seen.push(propertyName));
    return seen;
  }

  const pointAt = (row: HTMLElement): { clientX: number; clientY: number } => {
    const { left, top, height } = row.getBoundingClientRect();
    return { clientX: left + 100, clientY: top + height * 0.8 };
  };

  it('glides from place to place in the grid that gets the rows', async () => {
    await setUp();
    const two = grids()[1];
    await drag('a', rowOf('d', two), 0.8);
    const line = lineIn(two)!;
    const seen = transitionsOf(line);

    await moveTo(pointAt(rowOf('e', two)));

    expect(lineIn(two)).toBe(line);
    expect(seen).toEqual(['translate']);
    finishTransitions();
    const { top, bottom } = line.getBoundingClientRect();
    expect((top + bottom) / 2).toBeCloseTo(rowOf('e', two).getBoundingClientRect().bottom, 0);
    await release();
  });

  it('is at once an outline around a closed group', async () => {
    await setUp((h) => {
      h.two.rows.set(jobs('cde'));
      h.two.groupBy.set(['team']);
    });
    const two = grids()[1];
    const [group] = two.querySelectorAll<HTMLElement>('.sizer > .row');
    group.querySelector<HTMLElement>('.row-group-toggle')!.click();
    await settle();
    await drag('a', rowOf('d', two), 0.8);
    const line = lineIn(two)!;
    const seen = transitionsOf(line);

    const { left, top, height } = group.getBoundingClientRect();
    await moveTo({ clientX: left + 100, clientY: top + height / 2 });

    expect(lineIn(two)).toBe(line);
    expect(line.classList).toContain('inside');
    expect(line.getBoundingClientRect().top).toBeCloseTo(top, 0);
    expect(seen).toEqual([]);
    await release();
  });

  it('is at its place at once in the grid of the rows, where they make room', async () => {
    await setUp((h) => h.one.moveRows.set(true));
    const one = grids()[0];
    await drag('a', rowOf('b', one), 0.8);
    const line = lineIn(one)!;
    const seen = transitionsOf(line);
    const { top } = line.getBoundingClientRect();

    await moveTo({ clientX: pointAt(line).clientX, clientY: pointAt(rowOf('c', one)).clientY });

    expect(lineIn(one)).toBe(line);
    expect(line.getBoundingClientRect().top).toBeGreaterThan(top + 1);
    expect(seen).toEqual([]);
    await release();
  });
});

describe('rowExchange: dragging (#289, D11)', () => {
  it('gives a row to a place of another grid, whose app is asked', async () => {
    fakeDelays();
    await setUp();
    const [one, two] = grids();
    await drag('a', rowOf('e', two), 0.2);
    expect(lineIn(two)).not.toBeNull();
    expect(lineIn(one)).toBeNull();
    await release();
    expect(host.events).toEqual(['a from one after d']);
    expect([host.one.ids(), host.two.ids()]).toEqual(['bc', 'dae']);
    expect(lineIn(two)).toBeNull();
    await elapse();
    expect(liveRegionText()).toContain('a moved to Done');
    expect(rowOf('b', one).contains(document.activeElement)).toBe(true);
  });

  it('gives the selected rows', async () => {
    await setUp((h) => {
      h.one.selection.set('multiple');
      h.one.selected.set(['a', 'c']);
    });
    await drag('c', rowOf('d', grids()[1]), 0.2);
    await release();
    expect(host.events).toEqual(['ac from one before d']);
    expect(rowOf('b', grids()[0]).contains(document.activeElement)).toBe(true);
  });

  it('has no places of its own without moveRows, and has them with it', async () => {
    fakeDelays();
    await setUp();
    const start = rowOf('a', grids()[0]).getBoundingClientRect().top;
    await drag('a', rowOf('c', grids()[0]), 0.8);
    // Only the place it comes from, where a release puts it back (#947, D5).
    expect(lineIn(grids()[0])!.classList).toContain('slot');
    expect(lineIn(grids()[0])!.getBoundingClientRect().top).toBeCloseTo(start, 0);
    await release();
    await elapse();
    expect(liveRegionText()).toContain('a not moved');
    host.one.moveRows.set(true);
    await settle();
    await drag('a', rowOf('c', grids()[0]), 0.8);
    await release();
    expect(host.events).toEqual(['moved a']);
  });

  it('goes back and forth, with one line at a time', async () => {
    await setUp((h) => h.one.moveRows.set(true));
    const [one, two] = grids();
    await drag('a', rowOf('d', two), 0.8);
    const back = rowOf('b', one).getBoundingClientRect();
    await moveTo({ clientX: back.left + 100, clientY: back.top + back.height * 0.8 });
    expect([lineIn(one) !== null, lineIn(two) !== null]).toEqual([true, false]);
    await release();
    expect(host.events).toEqual(['moved a']);
  });

  it('gives up by Escape', async () => {
    fakeDelays();
    await setUp();
    await drag('a', rowOf('d', grids()[1]));
    await press('{Escape}');
    expect(lineIn(grids()[1])).toBeNull();
    await release();
    await elapse();
    expect(host.events).toEqual([]);
    expect(liveRegionText()).toContain('a not moved');
  });

  it.each<[string, (h: JobsHost) => void, string]>([
    ['empty', (h) => h.two.rows.set([]), 'a from one after '],
    [
      'sorted',
      (h) => h.two.sort.set([{ columnId: 'name', direction: 'desc' }]),
      'a from one after ',
    ],
    ['in a tree', (h) => h.two.parentId.set((row) => row.under), 'a from one after  in top'],
  ])('goes last in a grid that is %s, outlined as a whole', async (_, configure, event) => {
    await setUp(configure);
    const two = grids()[1];
    await drag('a', two);
    expect(isAimedAt(two)).toBe(true);
    expect(lineIn(two)).toBeNull();
    await release();
    expect(isAimedAt(two)).toBe(false);
    expect(host.events).toEqual([event]);
  });

  it('asks for the value of a group, and has no place in one that refuses', async () => {
    fakeDelays();
    await setUp((h) => h.two.groupBy.set(['team']));
    await drag('a', rowOf('d', grids()[1]), 0.2);
    await release();
    expect(host.events).toEqual(['a from one before d a.team=Y']);
    host.two.rows.set([{ id: 'f', team: '' }]);
    host.columns.forEach((column) => Object.assign(column, { editable: false }));
    await settle();
    await drag('b', rowOf('f', grids()[1]));
    expect(lineIn(grids()[1])).toBeNull();
    await release();
    await elapse();
    expect(host.events).toHaveLength(1);
    expect(liveRegionText()).toContain('b not moved');
  });

  it('is given out of a sorted grid, whose handles are not dimmed', async () => {
    await setUp((h) => {
      h.one.moveRows.set(true);
      h.one.sort.set([{ columnId: 'name', direction: 'desc' }]);
    });
    expect(handleOf('a').getAttribute('aria-disabled')).toBeNull();
    await drag('a', rowOf('d', grids()[1]), 0.8);
    await release();
    expect(host.events).toEqual(['a from one after d']);
  });

  it('gives all that is under a row of a tree', async () => {
    await setUp((h) => {
      h.one.parentId.set((row) => row.under);
      h.one.rows.set([
        { id: 'a', team: 'X' },
        { id: 'b', team: 'X', under: 'a' },
        { id: 'c', team: 'X', under: 'b' },
        { id: 'g', team: 'X' },
      ]);
    });
    await drag('a', rowOf('e', grids()[1]), 0.8);
    await release();
    expect(host.events).toEqual(['abc from one after e']);
    expect(host.one.ids()).toBe('g');
  });

  it('ends when the other grid goes, and stays off for another group', async () => {
    await setUp();
    await drag('a', rowOf('d', grids()[1]));
    host.shown.set([host.one]);
    await settle();
    await release();
    expect(host.events).toEqual([]);
    expect(handleOf('a').getAttribute('aria-disabled')).toBe('true');
    host.two.exchange.set({ group: 'other', id: 'two', label: 'Done' });
    host.shown.set([host.one, host.two]);
    await settle();
    expect(handleOf('a').getAttribute('aria-disabled')).toBe('true');
  });

  it('clears the other grid when the one that gives goes', async () => {
    await setUp();
    await drag('a', rowOf('d', grids()[1]));
    host.shown.set([host.two]);
    await settle();
    expect(lineIn(grids()[0])).toBeNull();
    await release();
    expect(host.events).toEqual([]);
  });

  it('gives a row of a tree to another tree, with the parents to write', async () => {
    await setUp((h) => {
      h.one.parentId.set((row) => row.under);
      h.two.parentId.set((row) => row.under);
      h.one.rows.set([
        { id: 'a', team: 'X' },
        { id: 'b', team: 'X', under: 'a' },
      ]);
    });
    await drag('a', grids()[1]);
    await release();
    expect(host.events).toEqual(['ab from one after  in top']);
    expect(rowOf('b', grids()[1]) ?? null).toBeNull();
    expect(host.two.ids()).toBe('deab');
  });

  it('moves nothing when it is let go outside the grids', async () => {
    fakeDelays();
    await setUp((h) => h.one.moveRows.set(true));
    const [one, two] = grids();
    await drag('a', rowOf('d', two));
    const { left, bottom } = one.getBoundingClientRect();
    await moveTo({ clientX: left + 100, clientY: bottom + 10 });
    expect([lineIn(one), lineIn(two)]).toEqual([null, null]);
    await release();
    await elapse();
    expect(host.events).toEqual([]);
    expect(liveRegionText()).toContain('a not moved');
  });

  it('scrolls the other grid at its edge, and the line follows', async () => {
    await setUp((h) => h.two.rows.set(jobs('defghijklmnopqrstuvwxyz')));
    const two = grids()[1];
    await drag('a', two, 0.98);
    const before = { line: lineIn(two)!.style.translate, scrollTop: two.scrollTop };
    await vi.waitFor(() => expect(lineIn(two)!.style.translate).not.toBe(before.line));
    expect(two.scrollTop).toBeGreaterThan(before.scrollTop);
    expect(grids()[0].scrollTop).toBe(0);
    await release();
    expect(host.events).toHaveLength(1);
  });

  it('follows rows of the other grid that change under the pointer', async () => {
    await setUp();
    await drag('a', rowOf('d', grids()[1]), 0.8);
    host.two.rows.set(jobs('ed'));
    await settle();
    await release();
    expect(host.events).toEqual(['a from one after e']);
  });

  it('gives only the rows that may move', async () => {
    await setUp((h) => h.one.moveRows.set((row) => row.id !== 'a'));
    expect(handleOf('a')).toBeNull();
    expect(handleOf('b')).not.toBeNull();
  });
});

describe('rowExchange: keys and taps (#289, D12)', () => {
  it('opens the menu from the handle, with the other grids', async () => {
    fakeDelays();
    await setUp();
    await focusHandle('b');
    await press('{Enter}');
    expect(menuLabels()).toEqual(['Move to Done']);
    await press('{Enter}');
    expect(host.events).toEqual(['b from one after ']);
    expect(host.two.ids()).toBe('deb');
    await elapse();
    expect(liveRegionText()).toContain('b moved to Done');
    expect(rowOf('c', grids()[0]).contains(document.activeElement)).toBe(true);
  });

  it('focuses the row before when the last one goes', async () => {
    await setUp();
    await focusHandle('c');
    await press('{Enter}');
    await press('{Enter}');
    expect(rowOf('b', grids()[0]).contains(document.activeElement)).toBe(true);
  });

  it('has it beside "Move row", which the handle starts', async () => {
    await setUp((h) => h.one.moveRows.set(true));
    await focusHandle('b');
    await press('{Shift>}{F10}{/Shift}');
    expect(menuLabels()).toEqual(['Move row', 'Move to Done']);
    const items = Array.from(document.querySelectorAll('[role=menuitem]'));
    expect(items.map(iconIn)).toEqual(['move', 'move-to']);
    await choose('Move to Done');
    expect(host.events).toEqual(['b from one after ']);
    await focusHandle('a');
    await press('{Enter}');
    expect(lineIn(grids()[0])).not.toBeNull();
  });

  it.each<[string, (list: ListState) => void]>([
    ['the only row', (list) => list.rows.set(jobs('a'))],
    [
      'all rows, selected',
      (list) => {
        list.selection.set('multiple');
        list.selected.set(['a', 'b', 'c']);
      },
    ],
  ])('opens the menu for %s, which have no other place here', async (_, configure) => {
    await setUp((h) => {
      h.one.moveRows.set(true);
      configure(h.one);
    });
    handleOf('a').click();
    await settle();
    expect(menuLabels()).toEqual(['Move to Done']);
    await choose('Move to Done');
    expect(host.one.ids()).toBe('');
    expect(grids()[0].contains(document.activeElement)).toBe(true);
  });

  it('says how many went when the app keeps some', async () => {
    fakeDelays();
    await setUp((h) => {
      h.keeps = 'b';
      h.one.selection.set('multiple');
      h.one.selected.set(['a', 'b']);
    });
    await focusHandle('a');
    await press('{Enter}');
    await press('{Enter}');
    await elapse();
    expect(host.one.ids()).toBe('bc');
    expect(liveRegionText()).toContain('1 row moved to Done');
  });

  it('does not take a filter for rows that went', async () => {
    fakeDelays();
    await setUp((h) => (h.writes = false));
    await focusHandle('b');
    await press('{Enter}');
    await press('{Enter}');
    host.one.filter.set('c');
    await settle();
    await elapse();
    expect(liveRegionText()).not.toContain('moved');
  });

  it('says nothing moved while the app keeps the row', async () => {
    fakeDelays();
    await setUp((h) => (h.writes = false));
    await focusHandle('b');
    await press('{Enter}');
    await press('{Enter}');
    await elapse();
    expect(host.events).toHaveLength(1);
    expect(liveRegionText()).not.toContain('moved');
    expect(rowOf('b', grids()[0]).contains(document.activeElement)).toBe(true);
  });
});

describe('rowExchange: warnings (#289, D11)', () => {
  it('warns of two grids with the same id', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.two.exchange.set({ group: 'jobs', id: 'one', label: 'Done' }));
    const said = warn.mock.calls.flat().join(' ');
    expect(said).toContain('two grids of the group "jobs" have the "rowExchange" id "one"');
    expect(said).not.toContain('"rowHandle"');
  });
});
