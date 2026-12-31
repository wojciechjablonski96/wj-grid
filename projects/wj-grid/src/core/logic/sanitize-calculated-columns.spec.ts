import { sanitizeCalculatedColumns } from './sanitize-calculated-columns';

/* The list of calculated columns as an app gives it (#886, D1). */

const TOTAL = { id: 'c1', header: 'Total', expression: '[price] * 2' };

function cleaned(raw: unknown): { list: unknown; dropped: readonly string[] } {
  const dropped: string[] = [];
  return { list: sanitizeCalculatedColumns(raw, 'calculatedColumns', dropped), dropped };
}

describe('sanitizeCalculatedColumns (#886, D1)', () => {
  it('keeps what is right, whatever the expression says', () => {
    const list = [
      { ...TOTAL, aggregate: 'sum' },
      { id: 'c2', header: '', expression: '' },
    ];
    expect(cleaned(list)).toEqual({ list, dropped: [] });
  });

  it('is null for what is no list', () => {
    for (const raw of [undefined, null, 'x', 1, {}]) {
      expect(cleaned(raw).list).toBeNull();
    }
  });

  it('leaves out an entry without its three texts, and one with an id that came before', () => {
    const list = [
      null,
      'x',
      { ...TOTAL, id: 1 },
      { ...TOTAL, id: '' },
      { ...TOTAL, header: undefined },
      { ...TOTAL, expression: null },
      TOTAL,
      { ...TOTAL, header: 'Other' },
    ];
    expect(cleaned(list)).toEqual({
      list: [TOTAL],
      dropped: [0, 1, 2, 3, 4, 5, 7].map((index) => `calculatedColumns.${index}`),
    });
  });

  it('keeps 50, however many a shared view has (D16)', () => {
    const list = Array.from({ length: 20_000 }, (_, index) => ({ ...TOTAL, id: `c${index}` }));
    expect(cleaned(list)).toEqual({
      list: list.slice(0, 50),
      dropped: ['calculatedColumns.50 and the next ones'],
    });
  });

  it('drops a wrong total alone, and does not keep what it does not know', () => {
    const list = [
      { ...TOTAL, aggregate: 'median' },
      { ...TOTAL, id: 'c2', aggregate: null, other: 1 },
    ];
    expect(cleaned(list)).toEqual({
      list: [TOTAL, { ...TOTAL, id: 'c2' }],
      dropped: ['calculatedColumns.0.aggregate', 'calculatedColumns.1.aggregate'],
    });
  });
});
