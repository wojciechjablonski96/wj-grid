import { LateBound } from './late-bound';

describe('LateBound', () => {
  it('returns the bound value', () => {
    const holder = new LateBound<{ n: number }>('Holder');
    const value = { n: 1 };

    holder.bind(value);

    expect(holder.get()).toBe(value);
  });

  it('throws an error naming the holder when read before bind', () => {
    const holder = new LateBound<object>('Holder');

    expect(() => holder.get()).toThrowError('wj-grid: Holder read before bind');
  });

  it('throws when bound a second time, and keeps the first value', () => {
    const holder = new LateBound<{ n: number }>('Holder');
    const first = { n: 1 };
    holder.bind(first);

    expect(() => holder.bind({ n: 2 })).toThrowError('wj-grid: Holder bound twice');
    expect(holder.get()).toBe(first);
  });
});
