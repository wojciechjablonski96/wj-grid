import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { type DistinctValue, distinctValues } from './distinct-values';
import { resolveColumn } from './resolve-column';
import { sortColumn } from './sort-rows';
import { textOrder } from './text-order';
import { valueKeyOf } from './value-key';

function distinct(
  values: readonly unknown[],
  column: Partial<WjGridColumnBase<unknown>> = {},
): readonly DistinctValue[] {
  const rows = values.map((value) => ({ value }));
  const declared = {
    id: 'v',
    header: 'V',
    value: (row: unknown) => (row as { value: unknown }).value,
    ...column,
  } as WjGridColumnBase<unknown>;
  const { value, text } = resolveColumn(declared, 'en', WJ_GRID_EN.texts);
  return distinctValues<unknown>(
    rows,
    valueKeyOf(declared, value, text),
    text,
    sortColumn(declared, value, text, textOrder('en')),
  );
}

describe('distinctValues (#273, D11)', () => {
  it('gives each value once with its rows, in the order of the column, the blank one last', () => {
    expect(distinct([10, null, 9, 10, undefined, 10], { type: 'number' })).toEqual([
      { key: '9', text: '9', count: 1 },
      { key: '10', text: '10', count: 3 },
      { key: null, text: '', count: 2 },
    ]);
  });

  it('puts the times of one day together', () => {
    const times = [new Date(2026, 0, 2, 9), new Date(2026, 0, 1), new Date(2026, 0, 2, 18)];
    expect(distinct(times, { type: 'date' })).toEqual([
      { key: '2026-01-01', text: 'Jan 1, 2026', count: 1 },
      { key: '2026-01-02', text: 'Jan 2, 2026', count: 2 },
    ]);
  });

  it('uses the key of the column, and the text of the first row with it', () => {
    const rows = [
      { id: 'n', name: 'Nurse' },
      { id: 'l', name: 'Lead' },
      { id: 'n', name: 'Infermiere' },
    ];
    const column: Partial<WjGridColumnBase<unknown>> = {
      valueKey: (value) => (value as { id: string }).id,
      format: (value) => (value as { name: string }).name,
    };
    expect(distinct(rows, column)).toEqual([
      { key: 'l', text: 'Lead', count: 1 },
      { key: 'n', text: 'Nurse', count: 2 },
    ]);
  });

  it('shows the key of a value without a text, and follows the own order of a column', () => {
    const levels = ['low', 'mid', 'high'];
    const column: Partial<WjGridColumnBase<unknown>> = {
      format: (value) => (value === 'mid' ? '' : String(value)),
      compare: (a, b) => levels.indexOf(a as string) - levels.indexOf(b as string),
    };
    expect(distinct(['high', 'low', 'mid'], column).map(({ text }) => text)).toEqual(levels);
  });

  it('keeps apart the values the sort takes as empty, before the blank one', () => {
    expect(distinct(['N/A', 3, null, 'TBD'], { type: 'number' }).map(({ key }) => key)).toEqual([
      '3',
      'N/A',
      'TBD',
      null,
    ]);
  });

  it('gives only the blank value when every row is blank', () => {
    expect(distinct([null, ''])).toEqual([{ key: null, text: '', count: 2 }]);
  });

  it('gives nothing without rows', () => {
    expect(distinct([])).toEqual([]);
  });
});
