import { type WritableSignal, signal } from '@angular/core';
import type { PivotQuestion, SentPivot } from '../../core/contracts/remote-port';
import { WJ_GRID_PIVOT_EN } from '../../core/i18n/pivot-texts';
import { GroupRow } from '../../core/logic/group-rows';
import { PivotColumns } from './pivot-columns';
import { type PivotPortStub, pivotPort } from './pivot-port.testing';

const DOCTORS = 'pivot:[[["role","Doctor"]],"hours",null]';
const TOTALS = 'pivot:[[],"hours",null]';

const HOURS_BY_ROLE: PivotQuestion = {
  columns: ['role'],
  values: [{ columnId: 'hours', aggregate: 'sum', chosen: null }],
  sort: null,
  maxPaths: 199,
};

/** All the rows, or those of a value, as a server says them. */
function groupOf(
  columnId: string,
  key: string | null,
  totals: Readonly<Record<string, unknown>>,
): GroupRow<unknown> {
  const path = JSON.stringify([[columnId, key]]);
  const facts = { count: 5, label: null, totals, isComplete: true };
  return new GroupRow<unknown>({ path }, columnId, key, null, [], facts);
}

const SENT: SentPivot = {
  question: HOURS_BY_ROLE,
  groupBy: ['ward'],
  roots: [groupOf('role', 'Doctor', {}), groupOf('role', 'Nurse', {})],
  pathCount: 2,
  total: groupOf('', null, { [DOCTORS]: 6, [TOTALS]: 12 }),
};

describe('PivotColumns of a server (#889)', () => {
  let stub: PivotPortStub;
  let maxColumns: WritableSignal<number>;
  let pivot: PivotColumns;

  beforeEach(() => {
    stub = pivotPort({ columns: ['role'], values: [{ columnId: 'hours' }] });
    stub.isRemote.set(true);
    stub.rowFields.set(['ward']);
    maxColumns = signal(200);
    pivot = new PivotColumns(stub.port, signal(WJ_GRID_PIVOT_EN), maxColumns);
  });

  const headers = (): readonly string[] => pivot.columns().map(({ header }) => header);

  it('has only the totals before the first answer, and no rows', () => {
    expect(headers()).toEqual(['Ward', 'Sum of Hours']);
    expect(pivot.total().group.count).toBe(0);
    expect(pivot.excess()).toBe(0);
  });

  it('has the columns that the server sent, and the totals under their ids', () => {
    stub.sent.set(SENT);

    expect(headers()).toEqual([
      'Ward',
      'Doctor, Sum of Hours',
      'Nurse, Sum of Hours',
      'Total, Sum of Hours',
    ]);
    const { group } = pivot.total();
    expect(pivot.cellGroup(group, DOCTORS)).toBe(group);
    expect(pivot.cellGroup(group, 'pivot:[[["role","Nurse"]],"hours",null]')).toBeNull();
  });

  it('stays as it was sent while the models ask for another', () => {
    stub.sent.set(SENT);
    const before = headers();
    stub.pivot.set({ columns: ['day'], values: [] });
    stub.rowFields.set(['role']);

    expect(headers()).toEqual(before);
    expect(pivot.question()).toMatchObject({ columns: ['day'], values: [{ columnId: null }] });
  });

  it('shows the sort that it has once it is sent, and asks for that of the models', () => {
    stub.sent.set(SENT);
    stub.sort.set([{ columnId: DOCTORS, direction: 'desc' }]);
    expect(pivot.sortKey()?.columnId).toBe(DOCTORS);

    stub.pivot.set({ columns: ['day'], values: [{ columnId: 'hours' }] });
    expect(pivot.sortKey()?.columnId).toBe(DOCTORS);
    expect(pivot.question().sort).toBeNull();
  });

  it('has no sort without row fields', () => {
    stub.rowFields.set([]);
    stub.sort.set([{ columnId: 'pivot:rows', direction: 'desc' }]);
    expect(pivot.question().sort).toBeNull();
    expect(pivot.sortKey()).toBeNull();
  });

  it('leaves out what is of a column that is gone', () => {
    stub.sent.set(SENT);
    stub.columns.update((columns) => columns.filter(({ id }) => id !== 'hours' && id !== 'ward'));

    expect(headers()).toEqual(['Total']);
  });

  it('shows only the totals when the paths are more than those allowed', () => {
    stub.sent.set(SENT);
    maxColumns.set(2);
    expect(headers()).toEqual(['Ward', 'Sum of Hours']);
    expect(pivot.excess()).toBe(3);

    // The server left them out for the limit of its question: a higher one asks again.
    maxColumns.set(200);
    stub.sent.set({ ...SENT, roots: [], pathCount: 900 });
    expect(headers()).toEqual(['Ward', 'Sum of Hours']);
    expect(pivot.excess()).toBe(901);
  });
});
