import {
  shownExpression,
  shownTokens,
  storedExpression,
  storedTokens,
} from './expression-notation';
import type { ExpressionNotation } from './expression-notation';

const columns = [
  { id: 'price', header: 'Prezzo' },
  { id: 'qty', header: 'Quantità' },
  { id: 'net', header: 'Totale' },
  { id: 'gross', header: 'totale' },
  { id: 'a', header: 'Sales' },
  { id: 'b', header: 'price' },
  { id: 'empty', header: ' ' },
  { id: 'hash', header: '#1' },
  { id: 'odd]id', header: 'Odd] one' },
  { id: 'cafe', header: 'Caf\u00e9' },
];
const english: ExpressionNotation = { decimal: '.', columns };
const italian: ExpressionNotation = { decimal: ',', columns };

describe('shownExpression', () => {
  it.each([
    ['IF([qty] > 1.5, [price], 0)', 'IF([Quantità] > 1,5; [Prezzo]; 0)'],
    ['[net] + [gross]', '[#net] + [#gross]'],
    ['[empty] + [hash]', '[#empty] + [#hash]'],
    ['[odd]]id]', '[Odd]] one]'],
    ['[gone] + 1', '[#gone] + 1'],
    ['"1.5, [price]"', '"1.5, [price]"'],
    ['MIN(1,5)', 'MIN(1;5)'],
    ['1 + "open', '1 + "open'],
  ])('shows %s', (stored, shown) => {
    expect(shownExpression(stored, italian)).toBe(shown);
  });

  it('has a comma between arguments where the point is for decimals', () => {
    expect(shownExpression('MIN(1.5, [qty])', english)).toBe('MIN(1.5, [Quantità])');
  });
});

describe('storedExpression', () => {
  it.each([
    ['IF([quantità] > 1,5; [PREZZO]; 0)', 'IF([qty] > 1.5, [price], 0)'],
    ['MIN(1, 5)', 'MIN(1, 5)'],
    [' = [Prezzo] ', '[price]'],
    ['==1', '==1'],
    ['= =1', '= =1'],
    ['[ Prezzo ]', '[price]'],
    ['[#gone]', '[gone]'],
    ['[Cafe\u0301]', '[cafe]'],
    ['[#odd]]id]', '[odd]]id]'],
  ])('stores %s', (shown, stored) => {
    expect(storedExpression(shownTokens(shown, italian))).toBe(stored);
  });

  it.each([
    'IF([qty]>1.5,  [price], 0)',
    '[net]&[gross]',
    '[b]*[price]',
    '[hash]',
    '[odd]]id]',
    '[x]',
    '[#x]',
    '[ x ]',
  ])('gives %s back as it was', (stored) => {
    for (const notation of [english, italian]) {
      const shown = shownExpression(stored, notation);
      expect(storedExpression(shownTokens(shown, notation))).toBe(stored);
    }
  });
});

describe('shownTokens', () => {
  it('does not take a name for an id', () => {
    const [token] = shownTokens('[qty]', english);
    expect(token.problem).toEqual({ code: 'column', name: 'qty', start: 0, end: 5 });
  });

  it('does not take empty brackets for a column without a header', () => {
    expect(shownTokens('[]', english)[0].problem).toMatchObject({ code: 'column', name: '' });
  });

  it('does not choose between two columns with one header', () => {
    const [token] = shownTokens('[Totale]', english);
    expect(token.problem).toMatchObject({ code: 'ambiguous', ids: ['net', 'gross'] });
  });
});

/** Rows with the keys `R-1` to `R-9`, and one with a quote. */
const rows: ExpressionNotation['rows'] = {
  keyAt: (address) => {
    if (address === 10) {
      return '3" pipe';
    }
    return address < 10 ? `R-${address}` : null;
  },
  addressOf: (key) => {
    if (key === '3" pipe') {
      return 10;
    }
    return /^R-[1-9]$/.test(key) ? Number(key.slice(2)) : null;
  },
};

describe('the rows (#887, D4, D6)', () => {
  it.each([
    ['[price]"R-2"', '[Prezzo]2'],
    ['[price]$"R-2" * 1.5', '[Prezzo]$2 * 1,5'],
    ['SUM([price]"R-2":[price]"R-5", 1)', 'SUM([Prezzo]2:[Prezzo]5; 1)'],
    ['[price]"3"" pipe"', '[Prezzo]10'],
    ['[price]"gone"', '[Prezzo]"gone"'],
    ['[price]$"a ""b"""', '[Prezzo]$"a ""b"""'],
    ['[gone]"R-1"', '[#gone]1'],
    ['MIN([price]"R-1",5)', 'MIN([Prezzo]1;5)'],
  ])('%s is shown as %s, and read back', (stored, shown) => {
    const notation = { ...italian, rows };
    expect(shownExpression(stored, notation)).toBe(shown);
    expect(storedExpression(shownTokens(shown, notation))).toBe(stored);
  });

  it.each([
    ['[Prezzo]"R-2"', '[price]"R-2"'],
    // An address without a row stays one, and what reads the formula says that there is none.
    ['[Prezzo]120', '[price]120'],
    ['[Prezzo]0', '[price]0'],
    ['[Prezzo]02', '[price]02'],
  ])('%s is stored as %s', (shown, stored) => {
    expect(storedExpression(shownTokens(shown, { ...italian, rows }))).toBe(stored);
  });

  it('leaves the addresses where there are no rows', () => {
    expect(storedExpression(shownTokens('[Prezzo]2', italian))).toBe('[price]2');
  });
});

/** A text that is right, of parts taken at random. */
function randomText(next: (count: number) => number, depth: number): string {
  const ids = [...columns.map(({ id }) => id), 'gone', '#', 'x ', 'Prezzo'];
  const part = (): string => randomText(next, depth - 1);
  switch (next(depth > 0 ? 8 : 3)) {
    case 0:
      return `[${ids[next(ids.length)].replaceAll(']', ']]')}]`;
    case 1:
      return `${next(100)}.${next(100)}`;
    case 2:
      return ['""', '"a ""1,5"" ]"', '"[price]; #"'][next(3)];
    case 3:
      return `(${part()})`;
    case 4:
      return `MIN(${part()},${part()}, ${part()})`;
    case 5:
      return `-${part()}%`;
    case 6:
      return `SUM([price]${['"R-3"', '$"gone"', '$"3"" pipe"'][next(3)]}:[price])`;
    default:
      return `${part()} ${['+', '&', '<=', '/'][next(4)]} ${part()}`;
  }
}

describe('any text that is right', () => {
  it('is the same after it was shown', () => {
    let seed = 11;
    const next = (count: number): number => (seed = (seed * 48271) % 2147483647) % count;
    for (let i = 0; i < 500; i++) {
      const stored = randomText(next, 3);
      for (const notation of [english, italian, { ...italian, rows }]) {
        const shown = shownExpression(stored, notation);
        expect(storedExpression(shownTokens(shown, notation))).toBe(stored);
      }
    }
  });
});

describe('the length', () => {
  it('does not cut a wrong text into a right one', () => {
    const shown = shownExpression(`1${' '.repeat(100_000)}+[x]`, english);
    expect(shown.endsWith('…')).toBe(true);
  });

  it.each(['"' + 'a'.repeat(2e7), '[' + 'a'.repeat(2e7), '1.'.repeat(5e6)])(
    'can be any, without an error of the browser',
    (text) => {
      expect(shownExpression(text, english).length).toBeGreaterThan(1000);
      expect(shownTokens(text, english)[0].problem?.code).toBe('too-long');
      expect(storedTokens(text)[0].problem?.code).toBe('too-long');
    },
  );

  it('is that of the stored text', () => {
    const long = `${'1+'.repeat(499)}[Quantità]`;
    expect(shownTokens(long, english)[0].problem?.code).toBe('too-long');
    expect(shownTokens(`${'1+'.repeat(497)}[Quantità]`, english)[0].problem).toBeUndefined();
    expect(storedTokens('1'.repeat(1001))[0].problem?.code).toBe('too-long');
  });
});
