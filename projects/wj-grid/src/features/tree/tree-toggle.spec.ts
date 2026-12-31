import { signal } from '@angular/core';
import type { TreeTogglePort } from '../../core/contracts/tree-toggle-port';
import { TreeToggle } from './tree-toggle';

describe('TreeToggle.openAround (#882, D7)', () => {
  it('asks for no node in a grid that is no tree, as that would make one', () => {
    const nodeWith = vi.fn();
    const port = { rows: { isOn: () => false, nodeWith } } as unknown as TreeTogglePort<unknown>;
    const models = {
      openRows: signal({}),
      closedInFilter: signal(new Set()),
      openedByUser: signal(new Set()),
    };
    new TreeToggle(models, port).openAround(1);
    expect(nodeWith).not.toHaveBeenCalled();
  });
});
