import { signal } from '@angular/core';
import type { ChildLoadsPort } from '../../core/contracts/child-loads-port';
import { ChildLoads } from './child-loads';

describe('ChildLoads (#286, D6)', () => {
  it('leaves the tree alone while nothing loads, so a grid without one never makes it', () => {
    const tree = vi.fn();
    const port = { rows: { tree } } as unknown as ChildLoadsPort<unknown>;
    new ChildLoads(signal(new Map()), port).follow();
    expect(tree).not.toHaveBeenCalled();
  });
});
