import { initialsOf, SELLERS, stateOf, targetOf } from './sellers';

describe('sellers', () => {
  it.each([
    [69, 'Behind'],
    [70, 'On track'],
    [99, 'On track'],
    [100, 'Ahead'],
    [112, 'Ahead'],
  ])('at %i%% somebody is %s', (reached, label) => {
    expect(targetOf(reached)).toBe(label);
  });

  it('colours only what is good or bad', () => {
    expect([stateOf('Ahead'), stateOf('On track'), stateOf('Behind')]).toEqual([
      'good',
      null,
      'bad',
    ]);
  });

  it('gives the initials of a name', () => {
    expect(initialsOf('Björn Dahl')).toBe('BD');
  });

  it('has each state, in teams of six', () => {
    const labels = new Set(SELLERS.map(({ target }) => target));
    expect([...labels].sort((one, other) => one.localeCompare(other))).toEqual([
      'Ahead',
      'Behind',
      'On track',
    ]);
    const sizeOf = (name: string) => SELLERS.filter(({ team }) => team === name).length;
    expect(['North', 'South', 'East', 'West'].map(sizeOf)).toEqual([6, 6, 6, 6]);
  });
});
