import {
  WJ_GRID_CALCULATED_EN,
  WJ_GRID_CALCULATED_IT,
  type WjGridCalculatedTexts,
} from '../i18n/calculated-texts';
import { type ExpressionNotation, shownExpression } from './expression-notation';
import type { ExpressionFault } from './expression-tokens';
import { problemText } from './problem-text';

/* Why an expression is wrong, in words (#886, D9, D17). */

const NOTATION: ExpressionNotation = {
  decimal: '.',
  columns: [
    { id: 'price', header: 'Price' },
    { id: 'name', header: 'Name' },
  ],
};

function textOf(fault: ExpressionFault, part: string, texts?: WjGridCalculatedTexts): string {
  const problem = { ...fault, start: 4, end: 4 + part.length };
  const read = {
    text: `1 + ${part}`,
    columns: NOTATION.columns,
    shown: (piece: string) => shownExpression(piece, NOTATION),
  };
  return problemText(problem, read, texts ?? WJ_GRID_CALCULATED_EN);
}

describe('problemText (#886, D9)', () => {
  it.each<[ExpressionFault, string, string]>([
    [{ code: 'empty' }, '', 'The expression is empty'],
    [{ code: 'character' }, '€', '“€” cannot be here'],
    [{ code: 'unexpected' }, '[price]', '“[Price]” cannot be here'],
    [
      { code: 'name', name: 'Cost' },
      'Cost',
      '“Cost” is not a function; a column is written as [Cost]',
    ],
    [{ code: 'open-text' }, '"a', 'A text has no closing quotation mark'],
    [{ code: 'open-column' }, '[a', 'The name of a column has no closing “]”'],
    [{ code: 'missing-bracket' }, '', 'A closing “)” is missing'],
    [{ code: 'decimal-sign' }, '1,5', '“1,5” has the wrong decimal sign'],
    [{ code: 'missing-value', after: '*' }, '', 'A value is missing after “*”'],
    [{ code: 'missing-value', after: '[price]' }, '', 'A value is missing after “[Price]”'],
    [{ code: 'missing-value', after: '' }, '', 'A value is missing at the start'],
    [{ code: 'chained' }, '<', 'Two comparisons are written as AND(…, …)'],
    [{ code: 'function', name: 'SUM' }, 'SUM(1)', 'There is no function “SUM”'],
    [{ code: 'column', name: 'cost' }, '[cost]', 'There is no column “cost”'],
    [
      { code: 'ambiguous', name: 'Price', ids: ['a', 'b'] },
      '[Price]',
      'There are several columns “Price”: write [#a] or [#b]',
    ],
    [{ code: 'wrong-column', id: 'price' }, '[price]', '“Price” cannot be calculated'],
    [{ code: 'circle' }, '[price]', 'The column would be calculated from itself'],
    [{ code: 'arguments', name: 'ABS', atLeast: 1, atMost: 1 }, 'ABS()', 'ABS takes 1 value'],
    [{ code: 'arguments', name: 'TODAY', atLeast: 0, atMost: 0 }, '', 'TODAY takes 0 values'],
    [{ code: 'arguments', name: 'IF', atLeast: 2, atMost: 3 }, 'IF()', 'IF takes 2 to 3 values'],
    [
      { code: 'arguments', name: 'MIN', atLeast: 1, atMost: Infinity },
      'MIN()',
      'MIN takes at least 1 value',
    ],
    [
      { code: 'kind', expected: ['number', 'date'], found: 'text' },
      '[name]',
      '“[Name]” is text, not a number or a date',
    ],
    [{ code: 'too-long' }, '', 'The expression is too long'],
    [{ code: 'too-many' }, '', 'There can be 50 calculated columns at most'],
    [{ code: 'other-rows' }, '[price]12', 'Other rows can be used only in a cell'],
    [{ code: 'range' }, '[price]1:', 'A range is between two cells of one column'],
    [
      { code: 'range-use' },
      '[price]1:[price]2',
      'A range can be only in SUM, AVERAGE, COUNT, MIN and MAX',
    ],
  ])('%o', (fault, part, text) => {
    expect(textOf(fault, part)).toBe(text);
  });

  it('says it in Italian', () => {
    const kind: ExpressionFault = { code: 'kind', expected: ['number'], found: 'text' };
    expect(textOf(kind, '[name]', WJ_GRID_CALCULATED_IT)).toBe(
      '“[Name]” è un testo, non un numero',
    );
    const count: ExpressionFault = { code: 'arguments', name: 'ABS', atLeast: 1, atMost: 1 };
    expect(textOf(count, '', WJ_GRID_CALCULATED_IT)).toBe('ABS vuole 1 valore');
  });

  it('becomes a part of a sentence in the description of a header', () => {
    expect(WJ_GRID_CALCULATED_EN.cannotCalculate('There is no column “cost”')).toBe(
      'Cannot be calculated: there is no column “cost”',
    );
    expect(WJ_GRID_CALCULATED_IT.cannotCalculate('Non c’è una colonna “cost”')).toBe(
      'Non si può calcolare: non c’è una colonna “cost”',
    );
  });
});
