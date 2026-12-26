import type { TemplateRef } from '@angular/core';
import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import type { WjGridCellContext, WjGridColumn } from '../model/wj-grid-column';
import { changedColumns } from './changed-cells';
import { resolveColumn } from './resolve-column';

interface Shift {
  readonly name: string;
  readonly start: Date;
  readonly tags: readonly string[];
}

const nine = new Date(2026, 0, 5, 9);
const ten = new Date(2026, 0, 5, 10);
const SHIFT: Shift = { name: 'Ada', start: nine, tags: ['a'] };
const cell = {} as TemplateRef<WjGridCellContext<Shift>>;

function changed(now: Shift, ...columns: WjGridColumn<Shift>[]): readonly string[] {
  const resolved = columns.map((column) => resolveColumn(column, 'en', WJ_GRID_EN.texts));
  return changedColumns(resolved, SHIFT, now).map(({ id }) => id);
}

describe('changedColumns', () => {
  const name: WjGridColumn<Shift> = { id: 'name', header: 'Name', field: 'name' };

  it('finds the columns whose text differs', () => {
    const initial: WjGridColumn<Shift> = {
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
    const start: WjGridColumn<Shift> = {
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
    const tags: WjGridColumn<Shift> = { id: 'tags', header: 'Tags', field: 'tags', cell };
    const copy = { ...SHIFT, tags: ['a'] };
    expect(changed(copy, tags)).toEqual(['tags']);
    const valueKey = (value: unknown): string => (value as string[]).join();
    expect(changed(copy, { ...tags, valueKey })).toEqual([]);
    expect(changed({ ...SHIFT, tags: ['b'] }, { ...tags, valueKey })).toEqual(['tags']);
  });

  it('leaves out the column of checkboxes', () => {
    const selector: WjGridColumn<Shift> = { ...name, rowSelector: true };
    expect(changed({ ...SHIFT, name: 'Alan' }, selector)).toEqual([]);
  });
});
