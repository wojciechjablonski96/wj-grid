import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import { canBeCleared, clearChanges } from './cell-clear';
import { formulaColumn } from './formula-column.testing';
import { resolveColumn } from './resolve-column';

interface Row {
  readonly value: unknown;
}

type Extra = Partial<WjGridColumnBase<Row>>;

const resolve = (extra: Extra) =>
  resolveColumn<Row>(
    {
      id: 'value',
      header: 'Value',
      field: 'value',
      editable: true,
      ...extra,
    } as WjGridColumnBase<Row>,
    'en',
    WJ_GRID_EN.texts,
  );

/** The new value of a cell; `kept` or `refused` when there is none. */
function cleared(value: unknown, extra: Extra = {}): unknown {
  const { changes, refused } = clearChanges([{ value }], [resolve(extra)]);
  if (changes.length === 0) {
    return refused === 0 ? 'kept' : 'refused';
  }
  expect(changes[0].previous).toBe(value);
  return changes[0].value;
}

describe('clearChanges (#281, D3)', () => {
  it('gives what the empty field of the type gives', () => {
    expect(cleared('note')).toBe('');
    expect(cleared('two\nlines')).toBe('');
    expect(cleared(5, { type: 'number' })).toBeNull();
    expect(cleared(new Date(0), { type: 'date' })).toBeNull();
    expect(cleared('2026-12-24', { type: 'date' })).toBeNull();
  });

  it('leaves alone what is empty, locked or of another type', () => {
    expect([null, undefined, ''].map((value) => cleared(value))).toEqual(['kept', 'kept', 'kept']);
    expect(cleared('note', { editable: () => false })).toBe('kept');
    expect(cleared(5)).toBe('kept');
    expect(cleared('note', { type: 'number' })).toBe('kept');
  });

  it('leaves out checkboxes and options, unless `parse` says what empty is', () => {
    const options = { editor: { options: [] } };
    expect(cleared(true, { type: 'boolean' })).toBe('kept');
    expect(cleared('nurse', options)).toBe('kept');
    expect(canBeCleared(resolve(options), [{ value: 'a' }])).toBe(false);
    expect(cleared('nurse', { ...options, parse: () => null })).toBeNull();
    expect(cleared(5, { parse: (text) => Number(text) })).toBe(0);
    expect(cleared(0, { parse: (text) => Number(text) })).toBe('kept');
  });

  it('counts what `validate` or `parse` refuses', () => {
    expect(cleared('note', { validate: () => 'Required' })).toBe('refused');
    expect(cleared('note', { parse: () => undefined })).toBe('refused');
  });
});

describe('clearChanges, with formulas (#887, D10)', () => {
  const RIGHT = '=1 + 1';
  const WRONG = '=1 +';

  function clearedIn(value: unknown, extra: Extra = {}): unknown {
    const column = formulaColumn({ [RIGHT]: 2 }, extra);
    const { changes, refused } = clearChanges([{ value }], [column]);
    return changes[0] ?? (refused === 0 ? 'kept' : 'refused');
  }

  it('empties a formula, right or wrong, and says what it was', () => {
    expect(clearedIn(RIGHT)).toMatchObject({ value: null, previous: RIGHT });
    expect(clearedIn(WRONG)).toMatchObject({ value: null, previous: WRONG });
    expect(clearedIn(RIGHT, { type: 'text' })).toMatchObject({ value: '', previous: RIGHT });
    expect(clearedIn(RIGHT, { parse: () => 0 })).toMatchObject({ value: 0, previous: RIGHT });
  });

  it('empties it also where the other cells have no empty value', () => {
    for (const extra of [{ type: 'boolean' }, { editor: { options: [] } }] as const) {
      expect(clearedIn(RIGHT, extra)).toMatchObject({ value: null, previous: RIGHT });
      expect(clearedIn(true, extra)).toBe('kept');
    }
  });

  it('has something to do in a column without an empty value only for a formula', () => {
    const column = formulaColumn({ [RIGHT]: true }, { type: 'boolean' });
    expect(canBeCleared(column, [{ value: true }, { value: RIGHT }])).toBe(true);
    expect(canBeCleared(column, [{ value: true }, { value: null }])).toBe(false);
    expect(canBeCleared(formulaColumn({}), [{ value: null }])).toBe(true);
  });

  it('leaves it where the cell is locked, or `validate` wants a value', () => {
    expect(clearedIn(RIGHT, { editable: () => false })).toBe('kept');
    expect(clearedIn(RIGHT, { validate: () => 'A number is needed' })).toBe('refused');
  });
});
