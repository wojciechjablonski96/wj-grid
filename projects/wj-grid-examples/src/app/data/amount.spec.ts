import { amount } from './amount';

describe('amount', () => {
  it('writes euro, with cents only where there are some', () => {
    expect(amount(1250)).toBe('€1,250');
    expect(amount(12.5)).toBe('€12.50');
  });

  it('writes nothing for what is no number', () => {
    expect(amount(null)).toBe('');
    expect(amount('12')).toBe('');
  });
});
