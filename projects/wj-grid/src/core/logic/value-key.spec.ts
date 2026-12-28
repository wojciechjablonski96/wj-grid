import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { dayOf, valueKeyOf } from './value-key';

/* The keys of a set of values, the same in every language (#272, D6). */

function keyOf(value: unknown, column: Partial<WjGridColumnBase<unknown>> = {}): string | null {
  const full = { id: 'v', header: 'V', ...column };
  return valueKeyOf(
    full,
    (row) => row,
    () => 'text shown',
  )(value);
}

describe('valueKeyOf', () => {
  it('is a plain value as a string, not the text shown', () => {
    expect(keyOf('Nurse')).toBe('Nurse');
    expect(keyOf(1.5, { type: 'number' })).toBe('1.5');
    expect(keyOf(5n, { type: 'number' })).toBe('5');
    expect(keyOf(false, { type: 'boolean' })).toBe('false');
  });

  it('is the local day of a date, however it is written', () => {
    const date: Partial<WjGridColumnBase<unknown>> = { type: 'date' };
    const evening = new Date(2026, 2, 5, 23, 30);
    expect(keyOf(evening, date)).toBe('2026-03-05');
    expect(keyOf(evening.getTime(), date)).toBe('2026-03-05');
    expect(keyOf('2026-03-05', date)).toBe('2026-03-05');
    expect(keyOf('soon', date)).toBe('soon');
  });

  it('is null for a blank value, which never reaches valueKey', () => {
    const valueKey = vi.fn(() => 'key');
    expect([null, undefined, ''].map((value) => keyOf(value, { valueKey }))).toEqual([
      null,
      null,
      null,
    ]);
    expect(valueKey).not.toHaveBeenCalled();
  });

  it('is the valueKey of the column, else the text shown of an object', () => {
    const role = { code: 'NURSE' };
    const valueKey = (value: unknown): string => (value as typeof role).code;
    expect(keyOf(role, { valueKey })).toBe('NURSE');
    expect(keyOf(role)).toBe('text shown');
  });
});

describe('dayOf', () => {
  it('writes days that order as their dates, also in early years', () => {
    const early = new Date(2000, 0, 1);
    early.setFullYear(90);
    expect(dayOf(early)).toBe('0090-01-01');
    expect(dayOf(early) < dayOf(new Date(2026, 0, 1))).toBe(true);
  });
});
