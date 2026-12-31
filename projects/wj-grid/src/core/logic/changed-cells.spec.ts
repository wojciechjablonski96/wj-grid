import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { changedColumns } from './changed-cells';
import { formulaColumn } from './formula-column.testing';
import { resolveColumn } from './resolve-column';

interface Shift {
  readonly name: string;
  readonly start: Date;
  readonly tags: readonly string[];
}

const nine = new Date(2026, 0, 5, 9);
const ten = new Date(2026, 0, 5, 10);
const SHIFT: Shift = { name: 'Ada', start: nine, tags: ['a'] };
/** The logic asks only whether there is a template. */
const cell = {};

function changed(now: Shift, ...columns: WjGridColumnBase<Shift>[]): readonly string[] {
  const resolved = columns.map((column) => resolveColumn(column, 'en', WJ_GRID_EN.texts));
  return changedColumns(resolved, SHIFT, now).map(({ id }) => id);
}

describe('changedColumns', () => {
  const name: WjGridColumnBase<Shift> = { id: 'name', header: 'Name', field: 'name' };

  it('finds the columns whose text differs', () => {
    const initial: WjGridColumnBase<Shift> = {
      ...name,
      id: 'initial',
      format: (value) => String(value).charAt(0),
    };
    expect(changed({ ...SHIFT, name: 'Alan' }, name, initial)).toEqual(['name']);
  });

  it('finds nothing in a copy of the row, or in the row itself', () => {
    expect(changed({ ...SHIFT }, name)).toEqual([]);
    expect(changed(SHIFT, name)).toEqual([]);
  });

  it('compares the value too when a template draws it', () => {
    const start: WjGridColumnBase<Shift> = {
      id: 'start',
      header: 'Start',
      field: 'start',
      type: 'date',
    };
    const later = { ...SHIFT, start: ten };
    expect(changed(later, start)).toEqual([]);
    expect(changed(later, { ...start, cell })).toEqual(['start']);
    expect(changed({ ...SHIFT, start: new Date(nine) }, { ...start, cell })).toEqual([]);
  });

  it('compares objects by the key of the column, else as other ones', () => {
    const tags: WjGridColumnBase<Shift> = { id: 'tags', header: 'Tags', field: 'tags', cell };
    const copy = { ...SHIFT, tags: ['a'] };
    expect(changed(copy, tags)).toEqual(['tags']);
    const valueKey = (value: unknown): string => (value as string[]).join();
    expect(changed(copy, { ...tags, valueKey })).toEqual([]);
    expect(changed({ ...SHIFT, tags: ['b'] }, { ...tags, valueKey })).toEqual(['tags']);
  });

  it('leaves out the column of checkboxes', () => {
    const selector: WjGridColumnBase<Shift> = { ...name, rowSelector: true };
    expect(changed({ ...SHIFT, name: 'Alan' }, selector)).toEqual([]);
  });
});

describe('changedColumns, with formulas (#887, D23)', () => {
  const column = formulaColumn({ '=1 + 1': 2 });
  const hasChanged = (before: unknown, now: unknown): boolean =>
    changedColumns([column], { value: before }, { value: now }).length > 0;

  it('compares the formulas, not what they give', () => {
    expect(hasChanged('=1 + 1', '=1 + 1')).toBe(false);
    expect(hasChanged('=1 + 1', '=1 +')).toBe(true);
    expect(hasChanged('=1 + 1', 2)).toBe(true);
    expect(hasChanged(2, '=1 + 1')).toBe(true);
    expect(hasChanged(2, 2)).toBe(false);
  });
});
