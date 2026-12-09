import { signal } from '@angular/core';
import type { PagerPort } from '../contracts/pager-port';
import { pagerPortOf, registerPagerPort } from './pager-registry';

function portStub(): PagerPort {
  return {
    rowCount: signal(0),
    intl: { texts: signal({}) as never, locale: signal('en') },
    gridElementId: 'grid',
    bind: () => () => undefined,
    showStart: () => undefined,
    announce: () => undefined,
  };
}

describe('pager registry (#269, D2)', () => {
  it('finds the port registered for a grid', () => {
    const grid = {};
    const port = portStub();
    registerPagerPort(grid, port);

    expect(pagerPortOf(grid)).toBe(port);
  });

  it('finds nothing for an object that is not a registered grid', () => {
    registerPagerPort({}, portStub());

    expect(pagerPortOf({})).toBeUndefined();
  });
});
