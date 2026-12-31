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

/** A text that is right, of parts taken at random. */
function randomText(next: (count: number) => number, depth: number): string {
  const ids = [...columns.map(({ id }) => id), 'gone', '#', 'x ', 'Prezzo'];
  const part = (): string => randomText(next, depth - 1);
  switch (next(depth > 0 ? 7 : 3)) {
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
      for (const notation of [english, italian]) {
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
