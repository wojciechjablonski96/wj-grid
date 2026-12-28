import type { WjGridColumnType } from '../model/wj-grid-column-base';
import { tableCell } from './table-cell';

describe('tableCell (#290, D5)', () => {
  const valueOf = (value: unknown, type?: WjGridColumnType, isFormatted = false): unknown =>
    tableCell('shown', { value, type, isFormatted }).value;

  it('has a number with a format or not', () => {
    expect(valueOf(12.5, 'number')).toBe(12.5);
    expect(valueOf(12.5, 'number', true)).toBe(12.5);
    expect(valueOf(5n, 'number')).toBe(5n);
  });

  it('has a day only without a format, which may write a time', () => {
    expect(valueOf('2026-12-26', 'date')).toEqual(new Date(2026, 11, 26));
    expect(valueOf('2026-12-26', 'date', true)).toBeUndefined();
  });

  it.each<[unknown, WjGridColumnType | undefined]>([
    [NaN, 'number'],
    [Infinity, 'number'],
    ['5', 'number'],
    [null, 'number'],
    ['no day', 'date'],
    [null, 'date'],
    [5, 'text'],
    [5, undefined],
    [true, 'boolean'],
  ])('has only the text for %s in a column of type %s', (value, type) => {
    expect(tableCell('shown', { value, type, isFormatted: false })).toEqual({ text: 'shown' });
  });
});
