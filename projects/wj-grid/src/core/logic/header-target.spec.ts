import { HeaderTarget, identityOf, sameTarget } from './header-target';

describe('sameTarget (#449)', () => {
  const column: HeaderTarget = { kind: 'column', columnId: 'details#0' };
  const group: HeaderTarget = {
    kind: 'group',
    key: 'details#0',
    groupId: 'details',
    originColumnId: 'amount',
  };

  it('matches a column by id and a fragment by key', () => {
    expect(sameTarget(column, { kind: 'column', columnId: 'details#0' })).toBe(true);
    expect(sameTarget(group, { ...group, originColumnId: 'date' })).toBe(true);
    expect(sameTarget(group, { ...group, key: 'details#1' })).toBe(false);
  });

  it('never matches a column with a fragment, even with the same string', () => {
    expect(sameTarget(column, group)).toBe(false);
    expect(identityOf(column)).not.toBe(identityOf(group));
  });
});
