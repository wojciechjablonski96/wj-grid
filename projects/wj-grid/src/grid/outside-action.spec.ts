import { outsideAction } from './outside-action';

function setUp(isDestroyed: boolean) {
  const calls: string[] = [];
  const act = outsideAction({
    gestures: { endGesture: (how) => calls.push(`gesture ${how}`) },
    menuStatus: { close: () => calls.push('menu') },
    cellTooltip: { hideTooltip: () => calls.push('tooltip') },
    isDestroyed: () => isDestroyed,
  });
  act(() => calls.push('run'));
  return calls;
}

describe('outsideAction (#292, D8; #787, D13)', () => {
  it('keeps a gesture as it is and closes what is open, then runs', () => {
    expect(setUp(false)).toEqual(['gesture commit', 'menu', 'tooltip', 'run']);
  });

  it('does nothing once the grid is destroyed', () => {
    expect(setUp(true)).toEqual([]);
  });
});
