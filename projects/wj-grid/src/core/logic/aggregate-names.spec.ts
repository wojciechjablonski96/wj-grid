import { isAggregateName, totalsOf } from './aggregate-names';

describe('isAggregateName', () => {
  it('knows the totals of the grid', () => {
    expect(isAggregateName('average')).toBe(true);
    expect(isAggregateName('median')).toBe(false);
    expect(isAggregateName(null)).toBe(false);
  });
});

describe('totalsOf (#886, D12)', () => {
  it('has those that suit the kind', () => {
    expect(totalsOf('number')).toEqual(['sum', 'average', 'min', 'max', 'count']);
    expect(totalsOf('date')).toEqual(['min', 'max', 'count']);
    expect(totalsOf('text')).toEqual(['count']);
    expect(totalsOf('boolean')).toEqual(['count']);
    expect(totalsOf(null)).toEqual(totalsOf('number'));
  });
});
