import type { WjGridTable, WjGridTableOptions } from '../core/model/wj-grid-table';
import { wjGridCsv } from '../core/export/csv';
import { wjGridXlsx } from '../core/export/xlsx';
import { filesOf, parsed } from '../core/export/xlsx-files.testing';
import { settle } from './testing/grid-dom';
import { SHIFTS, type Shift } from './testing/pivot-host';
import { type PivotReadersHost, showReaders } from './testing/pivot-readers-host';

/* What `getTable` gives of a pivoted grid (#888, D11, D12 and D15). */

let host: PivotReadersHost;

async function setUp(configure: (h: PivotReadersHost) => void = () => undefined): Promise<void> {
  ({ host } = await showReaders(configure));
}

const table = (options?: WjGridTableOptions<Shift>): WjGridTable => host.api.getTable(options);
const names = (options?: WjGridTableOptions<Shift>): readonly string[] =>
  table(options).columns.map(({ header }) => header);
/** Each row as its kind and level, whether it is closed, and the texts of its cells. */
const lines = (options?: WjGridTableOptions<Shift>): readonly string[] =>
  table(options).rows.map(
    ({ kind, level, isOpen, cells }) =>
      `${kind} ${level}${isOpen ? '' : ' closed'}: ${cells.map(({ text }) => text || '·').join(' | ')}`,
  );
const twoLevels = (h: PivotReadersHost): void => h.groupBy.set(['ward', 'role']);

describe('getTable() of a pivot (#888, D15)', () => {
  it('has the groups and "Total" under the made columns, with their whole names', async () => {
    await setUp();
    expect(names()).toEqual([
      'Ward',
      '2025, Sum of Hours',
      '2026, Sum of Hours',
      'Total, Sum of Hours',
    ]);
    expect(lines()).toEqual([
      'group 0: A (3) | 8 | 4 | 12',
      'group 0: B (3) | 2 | 6 | 8',
      'group 0: C (1) | 7 | · | 7',
      'footer 0: Total | 17 | 10 | 27',
    ]);
    expect(table().rows[0].cells[1]).toEqual({ text: '8', value: 8 });
    expect(table().columns.every(({ width }) => width > 0)).toBe(true);
  });

  it('has what is in a closed group, and says that only that one is closed', async () => {
    await setUp((h) => {
      twoLevels(h);
      h.rows.set(SHIFTS.slice(0, 4));
    });
    host.api.closeAllRowGroups();
    await settle();
    expect(lines()).toEqual([
      'group 0 closed: A (3) | 8 | 4 | 12',
      'group 1: Doctor (1) | · | 4 | 4',
      'group 1: Nurse (2) | 8 | · | 8',
      'group 0 closed: B (1) | 2 | · | 2',
      'group 1: Nurse (1) | 2 | · | 2',
      'footer 0: Total | 10 | 4 | 14',
    ]);
  });

  it('has "Total" alone without row fields, and no row when none passes the filters', async () => {
    await setUp((h) => h.groupBy.set([]));
    expect(lines()).toEqual(['footer 0: Total | 17 | 10 | 27']);
    host.quickFilter.set('nobody');
    await settle();
    expect(lines()).toEqual([]);
  });

  it('gives the made columns asked for, and leaves out those of the app', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
    await setUp();
    const [, first, , total] = table().columns.map(({ id }) => id);
    expect(names({ columnIds: [total, first, 'hours'] })).toEqual([
      'Total, Sum of Hours',
      '2025, Sum of Hours',
    ]);
    expect(warn.mock.calls.flat().join()).toContain('"hours"');
    warn.mockRestore();
  });

  it('is written to a file with its totals when they are made rows', async () => {
    await setUp();
    const view = table();
    const rows = view.rows.map((row) => ({ ...row, kind: 'row' }) as const);
    const text = await wjGridCsv({ ...view, rows }).text();
    expect(text).toContain('Ward');
    expect(text).toContain('A (3)');
    expect(text.trim().split(/\r?\n/)).toHaveLength(5);
  });

  it('is written to an Excel file as it is, with "Total" in no group', async () => {
    await setUp(twoLevels);
    const files = await filesOf(await wjGridXlsx(table()));
    const sheet = parsed(files.get('xl/worksheets/sheet1.xml')!);
    const levels = [...sheet.querySelectorAll('row')].map((row) =>
      row.getAttribute('outlineLevel'),
    );
    // The headers, then each ward with its roles.
    const expected = table().rows.map(({ level }) => (level > 0 ? `${level}` : null));
    expect(levels).toEqual([null, ...expected]);
    expect(levels.at(-1)).toBeNull();
  });
});

describe('getTable({ rows }) while pivoted (#888, D15)', () => {
  it('gives rows of the app under its columns, in its order, without the hidden ones', async () => {
    await setUp((h) => {
      h.order.set(['hours', 'ward']);
      h.visibility.set({ role: false });
    });
    const rows = [SHIFTS[6], SHIFTS[0]];
    expect(names({ rows })).toEqual(['Ward', 'Year', 'Quarter', 'Hours']);
    expect(lines({ rows })).toEqual(['row 0: C | 2025 | Q2 | 7', 'row 0: B | 2025 | Q1 | 2']);
    expect(names({ rows, columnIds: ['role', 'hours'] })).toEqual(['Role', 'Hours']);
  });

  it('gives the selected rows that pass the filters, not their groups', async () => {
    await setUp((h) => {
      h.selected.set([1, 4, 7]);
      h.quickFilter.set('Nurse');
    });
    expect(lines({ rows: 'selected', columnIds: ['ward', 'hours'] })).toEqual([
      'row 0: B | 2',
      'row 0: C | 7',
    ]);
  });

  it('gives the columns of the app as shown once the pivot is off', async () => {
    await setUp((h) => {
      h.order.set(['hours', 'ward']);
      h.pivot.set(null);
      h.groupBy.set([]);
    });
    expect(names()[0]).toBe('Hours');
    expect(lines({ rows: [SHIFTS[0]], columnIds: ['ward'] })).toEqual(['row 0: B']);
  });
});
