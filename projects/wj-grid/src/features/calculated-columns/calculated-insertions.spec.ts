import { WJ_GRID_CALCULATED_EN, WJ_GRID_CALCULATED_IT } from '../../core/i18n/calculated-texts';
import { expressionFunctions } from '../../core/logic/expression-functions';
import { columnInsertions, functionInsertions } from './calculated-insertions';

/* What the dialog can put in an expression (#886, D12). */

describe('columnInsertions', () => {
  const columns = [
    { id: 'price', header: 'Price' },
    { id: 'net', header: 'Net [€]' },
    { id: 'a', header: 'Total' },
    { id: 'b', header: 'total' },
  ];

  it('has each column as it is written, but the one of the dialog', () => {
    expect(columnInsertions({ decimal: '.', columns }, 'net')).toMatchObject([
      { key: 'column:price', label: 'Price', piece: '[Price]', cursorBack: 0, help: '' },
      { label: 'Total (#a)', piece: '[#a]' },
      { label: 'total (#b)', piece: '[#b]' },
    ]);
  });
});

describe('functionInsertions', () => {
  it('has the cursor go into the brackets, if anything goes there', () => {
    const functions = functionInsertions(WJ_GRID_CALCULATED_EN, { decimal: '.', columns: [] });
    expect(functions.find(({ label }) => label === 'ROUND')).toEqual({
      key: 'function:ROUND',
      label: 'ROUND',
      piece: 'ROUND()',
      cursorBack: 1,
      help: 'ROUND(number, decimals): the number rounded, whole without decimals',
    });
    expect(functions.find(({ label }) => label === 'TODAY')?.cursorBack).toBe(0);
  });

  it('separates the values as the language does', () => {
    const [first] = functionInsertions(WJ_GRID_CALCULATED_IT, { decimal: ',', columns: [] });
    expect(first.help).toMatch(/^IF\([^,;]+; [^,;]+; [^,;]+\): /);
  });

  it.each([WJ_GRID_CALCULATED_EN, WJ_GRID_CALCULATED_IT])(
    'has all the functions of the language',
    (texts) => {
      const known = expressionFunctions({ locale: 'en', yes: '', no: '', today: '2026-01-01' });
      const names = functionInsertions(texts, { decimal: '.', columns: [] }).map((f) => f.label);
      const words = [...known.byName.keys()].filter((name) => /^[A-Z]/.test(name));
      expect(new Set(names)).toEqual(new Set(words));
    },
  );
});
