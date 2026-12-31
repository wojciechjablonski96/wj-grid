import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridColumn } from '@wojciechjablonski/grid-angular';
import { bodyCell, grab, lifted, middle, moveTo, quarter } from './testing/column-dragging';
import { frames, gridElement, headerCell, settle, useGrid } from './testing/grid-dom';

/*
 * Which cells follow the pointer with a dragged column (#947, D1 and D2): cells over several columns,
 * group rows that stay in view, rows and columns drawn during the drag.
 */

interface Task {
  readonly id: number;
  readonly team: string;
  readonly mon: string;
  readonly tue: string;
}

const LEAVE = 'leave';
const TASKS: readonly Task[] = Array.from({ length: 200 }, (_, id) => ({
  id,
  team: id < 100 ? 'A' : 'B',
  mon: id === 1 ? LEAVE : `mon${id}`,
  tue: `tue${id}`,
}));

/** Many columns after the others, for a grid wider than what it draws; the first two stay together. */
const more = (count: number): readonly WjGridColumn<Task>[] =>
  Array.from({ length: count }, (_, index) => ({
    columnGroup: index < 2 ? 'pair' : undefined,
    id: `x${index}`,
    header: `X${index}`,
    value: (row: Task) => `x${index}-${row.id}`,
    width: 10,
  }));

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Tasks"
      reorderColumns
      [columnGroups]="columnGroups"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [rowId]="rowId"
      [rows]="rows"
      [style.height.rem]="20"
      [style.width.rem]="40"
    />
  `,
})
class LiftHost {
  readonly rows = TASKS;
  readonly columnGroups = [{ id: 'pair', header: 'Pair', keepTogether: true }];
  readonly rowId = (row: Task): number => row.id;
  readonly groupBy = signal<readonly string[]>([]);
  readonly columns = signal<readonly WjGridColumn<Task>[]>([
    { id: 'id', header: 'Id', field: 'id', type: 'number' },
    { id: 'team', header: 'Team', field: 'team', groupable: true },
    {
      id: 'mon',
      header: 'Mon',
      field: 'mon',
      spanColumns: (row) => (row.mon === LEAVE ? ['tue'] : []),
    },
    { id: 'tue', header: 'Tue', field: 'tue' },
  ]);
}

let host: LiftHost;

async function setUp(configure: (h: LiftHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(LiftHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  await frames(3);
  await settle();
}

const texts = (): string[] => lifted().map((cell) => cell.textContent!.trim());

/** Scrolls the rows as a wheel does during a drag. */
async function scrollRows(top: number): Promise<void> {
  gridElement().scrollTop = top;
  await frames(3);
  await settle();
}

describe('WjGrid column drag: the cells of the unit', () => {
  it('takes no cell that covers a column of the others too', async () => {
    await setUp();
    await grab('Mon', middle('Mon') - 10);

    expect(texts()).toContain('mon0');
    expect(texts()).not.toContain(LEAVE);
  });

  it('gives a cell back when another order makes it one of several columns', async () => {
    await setUp();
    // Before Id, Monday is not next to Tuesday, so its cell is of one column.
    const own = middle('Mon');
    const cell = await grab('Mon', quarter('Id', 'left'));
    expect(texts()).toContain(LEAVE);

    const covering = lifted().find((element) => element.textContent!.trim() === LEAVE)!;
    await moveTo(cell, own);
    expect(texts()).toContain('mon0');
    expect(lifted()).not.toContain(covering);
    expect(covering.style.translate).toBe('');
  });

  it('takes the cells of the group rows that stay in view', async () => {
    await setUp((h) => h.groupBy.set(['team']));
    await scrollRows(400);
    const copies = gridElement().querySelectorAll('.stuck-groups [data-col]');
    expect(copies.length).toBeGreaterThan(3);

    await grab('Id', quarter('Mon', 'right'));

    const held = lifted().filter((cell) => cell.closest('.stuck-groups'));
    expect(held).toHaveLength(1);
    const { left } = held[0].getBoundingClientRect();
    expect(left).toBeCloseTo(headerCell('Id').getBoundingClientRect().left, 0);
  });

  it('takes the rows that are drawn during the drag', async () => {
    await setUp();
    await grab('Id', middle('Id') + 30);
    await scrollRows(3000);

    const column = Array.from(gridElement().querySelectorAll('[role=gridcell][data-col="0"]'));
    expect(column.length).toBeGreaterThan(5);
    expect(new Set(lifted())).toEqual(new Set([headerCell('Id'), ...column]));
  });

  it('has its cells under the pointer while its place is far from it', async () => {
    await setUp((h) => h.columns.update((columns) => [...columns, ...more(20)]));
    gridElement().scrollLeft = 640;
    await frames(3);
    await settle();
    // It can only go to the other side of X1, which the grid leaves behind.
    await grab('X0', middle('X0') + 40);
    gridElement().scrollLeft = 2000;
    await frames(3);
    await settle();

    expect(texts()).toContain('x0-0');
    const left = headerCell('X0').getBoundingClientRect().left;
    expect(bodyCell(0).parentElement!.querySelector('.wj-grid-lifted')!.textContent).toContain(
      'x0',
    );
    lifted().forEach((cell) =>
      expect(Math.abs(cell.getBoundingClientRect().left - left)).toBeLessThan(1),
    );
  });
});
