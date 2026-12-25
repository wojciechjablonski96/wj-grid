import { signal } from '@angular/core';
import type { WjGridCellsChange } from '../model/wj-grid-cells-change';
import { wjGridDraft } from './wj-grid-draft';

interface Shift {
  readonly id: number;
  readonly hours: number;
  readonly note?: string;
}

const SHIFTS: readonly Shift[] = [
  { id: 1, hours: 8 },
  { id: 2, hours: 8 },
];

function setUp() {
  const app = signal(SHIFTS);
  const draft = wjGridDraft({ rows: app, rowId: (shift) => shift.id });
  const write = (id: number, value: unknown, columnId = 'hours'): void => {
    const row = draft.rows().find((shift) => shift.id === id)!;
    draft.write({ source: 'edit', changes: [{ row, columnId, value, previous: null }] });
  };
  const save = (id: number, hours: number): void =>
    app.update((rows) => rows.map((row) => (row.id === id ? { ...row, hours } : row)));
  const hours = (): readonly number[] => draft.rows().map((shift) => shift.hours);
  return { app, draft, write, save, hours };
}

describe('wjGridDraft (#281, D4)', () => {
  it('has the changes in its rows, and the app is as it was', () => {
    const { app, draft, write, hours } = setUp();
    expect(draft.rows()).toBe(SHIFTS);
    write(1, 9);
    write(1, 10);
    write(1, 'late', 'note');
    expect(draft.rows()).toEqual([{ id: 1, hours: 10, note: 'late' }, SHIFTS[1]]);
    expect(draft.rows()[1]).toBe(SHIFTS[1]);
    expect(app()).toBe(SHIFTS);
    expect(draft.changes()).toEqual([
      { row: SHIFTS[0], columnId: 'hours', value: 10, previous: 8 },
      { row: SHIFTS[0], columnId: 'note', value: 'late', previous: undefined },
    ]);
    expect(draft.count()).toBe(2);
    expect(draft.isChanged(draft.rows()[0], 'hours')).toBe(true);
    expect(draft.isChanged(draft.rows()[1], 'hours')).toBe(false);
    expect(hours()).toEqual([10, 8]);
  });

  it('keeps the object of a changed row while others change', () => {
    const { draft, write } = setUp();
    write(1, 9);
    const [first] = draft.rows();
    write(2, 9);
    expect(draft.rows()[0]).toBe(first);
  });

  it('has no change where the value is the one of the app again', () => {
    const { draft, write } = setUp();
    write(1, 9);
    write(1, 8);
    expect(draft.count()).toBe(0);
    expect(draft.rows()).toBe(SHIFTS);
  });

  it('forgets a change for good once the app has it', () => {
    const { draft, write, save, hours } = setUp();
    write(1, 9);
    write(2, 7);
    save(1, 9);
    expect(draft.changes().map(({ row }) => row.id)).toEqual([2]);
    // A colleague's.
    save(1, 5);
    expect(hours()).toEqual([5, 7]);
  });

  it('keeps the change of the user when the app gets a third value', () => {
    const { draft, write, save, hours } = setUp();
    write(1, 9);
    save(1, 5);
    expect(hours()).toEqual([9, 8]);
    expect(draft.changes()[0].previous).toBe(5);
  });

  it('keeps the changes of a row that left aside, until it is back', () => {
    const { app, draft, write, hours } = setUp();
    write(1, 9);
    app.set([]);
    expect([draft.count(), draft.asideCount()]).toEqual([0, 1]);
    app.set(SHIFTS);
    expect([draft.count(), draft.asideCount()]).toEqual([1, 0]);
    expect(hours()).toEqual([9, 8]);
  });

  it('discards one row, or all, those aside too', () => {
    const { app, draft, write, hours } = setUp();
    write(1, 9);
    write(2, 9);
    draft.discard(1);
    expect(hours()).toEqual([8, 9]);
    app.set([]);
    draft.discard();
    expect(draft.asideCount()).toBe(0);
  });

  it('reads and writes as the app says', () => {
    interface Plan {
      readonly id: number;
      readonly plan: { readonly hours: number };
    }
    const app = signal<readonly Plan[]>([{ id: 1, plan: { hours: 8 } }]);
    const draft = wjGridDraft({
      rows: app,
      rowId: (row) => row.id,
      read: (row) => row.plan.hours,
      write: (row, _columnId, value) => ({ ...row, plan: { hours: Number(value) } }),
    });
    const change = { row: app()[0], columnId: 'h', value: 9, previous: 8 };
    draft.write({ source: 'edit', changes: [change] } satisfies WjGridCellsChange<Plan>);
    expect(draft.rows()[0].plan.hours).toBe(9);
    app.set([{ id: 1, plan: { hours: 9 } }]);
    expect(draft.count()).toBe(0);
  });
});
