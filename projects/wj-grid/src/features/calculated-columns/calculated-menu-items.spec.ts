import { WJ_GRID_CALCULATED_EN } from '../../core/i18n/calculated-texts';
import { calculatedMenuItems } from './calculated-menu-items';

/* The items for the menus of the headers (#886, D11); on a grid: grid/calculated-writing.spec.ts. */

const AMOUNT = { id: 'amount', header: 'Amount', expression: '[price] * 2' };

const itemsOf = (columnId: string, list = [AMOUNT], count = list.length) =>
  calculatedMenuItems(columnId, list, count, WJ_GRID_CALCULATED_EN);

describe('calculatedMenuItems (#886, D11)', () => {
  it('has one for a column of the app, and three for a calculated one', () => {
    expect(itemsOf('price').map(({ label }) => label)).toEqual(['Add calculated column…']);
    expect(itemsOf('amount').map(({ label, icon }) => [label, icon])).toEqual([
      ['Add calculated column…', 'calculate'],
      ['Edit calculation…', 'edit'],
      ['Remove column', 'close'],
    ]);
    expect(itemsOf('amount').some(({ disabled }) => disabled)).toBe(false);
  });

  it('does not remove a column that others name, also in an expression that is wrong', () => {
    const list = [
      { ...AMOUNT, expression: '[amount]' },
      { id: 'tax', header: 'Tax', expression: '[amount] *' },
      { id: 'net', header: 'Net', expression: '"[amount]" & [price] & [amount]' },
      { id: 'text', header: 'Text', expression: '"[amount]"' },
    ];
    expect(itemsOf('amount', list)[2]).toMatchObject({
      disabled: true,
      hint: 'Used by Tax and Net',
    });
  });

  it('adds none to 50, also when not all are shown, and says why', () => {
    expect(itemsOf('price', [AMOUNT], 49)[0].disabled).toBeUndefined();
    expect(itemsOf('price', [AMOUNT], 50)).toMatchObject([
      { disabled: true, hint: 'There can be 50 calculated columns at most' },
    ]);
  });
});
