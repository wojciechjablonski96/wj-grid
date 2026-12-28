import { WJ_GRID_EN } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  announcement,
  elapse,
  fakeDelays,
  frames,
  liveRegionText,
  press,
  settle,
} from './testing/grid-dom';
import {
  type GroupServerHost,
  cellSaying,
  orders,
  rowSaying,
  serve,
  showGroups,
} from './testing/group-server';

/* What the user does with rows of groups that are not all here (#785, D8 to D10). */

const T = WJ_GRID_EN.texts;

/** Ten of the 25 rows of Italy. */
const TEN = orders('Italy', 10, 2000).map(({ id }) => id);

/** Italy is open with 10 of its 25 rows, Spain with all three. France is closed, without rows. */
async function showOrders(configure: (host: GroupServerHost) => void = () => undefined) {
  const server = await showGroups((host) => {
    host.growWithRows.set(true);
    host.height.set(null);
    host.rowSelection.set('multiple');
    host.openRowGroups.set({ '[["country","Italy"]]': true, '[["country","Spain"]]': true });
    configure(host);
  });
  await serve(server.host);
  return server;
}

const close = async (host: GroupServerHost): Promise<void> => {
  host.openRowGroups.set({});
  await settle();
};

const checkbox = (label: string): HTMLInputElement =>
  rowSaying(label).querySelector<HTMLInputElement>('.select input')!;

/** Whether the checkbox of a group is empty, ticked or in between, and can be pressed. */
const stateOf = (label: string): string => {
  const { checked, indeterminate, ariaDisabled } = checkbox(label);
  const state = indeterminate ? 'some' : checked ? 'all' : 'none';
  return ariaDisabled === 'true' ? `${state}, disabled` : state;
};

async function click(element: HTMLElement): Promise<void> {
  await userEvent.click(element, { force: true });
  await settle();
}

async function focusOn(text: string): Promise<void> {
  cellSaying(text).focus();
  await settle();
}

/** A column of checkboxes; in cards, a checkbox on each. */
const withCheckboxes = (host: GroupServerHost): void =>
  host.columns.update((columns) => [{ id: 'pick', header: 'Pick', rowSelector: true }, ...columns]);

describe('remote row groups: selection', () => {
  it('takes all the rows of a group only when they are all here', async () => {
    const { host } = await showOrders(withCheckboxes);
    expect(['France', 'Italy', 'Spain'].map(stateOf)).toEqual([
      'none, disabled',
      'none, disabled',
      'none',
    ]);
    await click(checkbox('Spain'));
    expect(host.selectedKeys()).toEqual([3000, 3001, 3002]);
    expect(stateOf('Spain')).toBe('all');
    expect(rowSaying('Spain').getAttribute('aria-selected')).toBe('true');
  });

  it.each(['France', 'Italy'])('says why %s cannot be selected', async (country) => {
    fakeDelays();
    const { host } = await showOrders(withCheckboxes);
    await click(checkbox(country));
    await elapse();
    expect(host.selectedKeys()).toEqual([]);
    expect(checkbox(country).checked).toBe(false);
    expect(announcement()).toContain(T.rowGroupNotLoaded);
    const problem = rowSaying(country).querySelector('[data-wj-grid-problem]');
    expect(problem?.getAttribute('data-wj-grid-problem')).toBe(T.rowGroupNotLoaded);
  });

  it('unselects the loaded rows of a group that is not all here, closed too', async () => {
    const { host } = await showOrders((h) => {
      withCheckboxes(h);
      h.selectedKeys.set([...TEN, 3000]);
    });
    await close(host);
    expect(stateOf('Italy')).toBe('some');
    expect(rowSaying('Italy').getAttribute('aria-selected')).not.toBe('true');
    await click(checkbox('Italy'));
    expect(host.selectedKeys()).toEqual([3000]);
    expect(stateOf('Italy')).toBe('none, disabled');
  });

  it('selects the group once its last block is here', async () => {
    const { host } = await showOrders(withCheckboxes);
    for (const more of [T.showMore(10), T.showMore(5)]) {
      await click(cellSaying(more));
      await serve(host);
    }
    expect(stateOf('Italy')).toBe('none');
    await click(checkbox('Italy'));
    expect(host.selectedKeys()).toHaveLength(25);
  });

  it('is in between after a reload, until the rows are read again', async () => {
    const { host } = await showOrders((h) => {
      withCheckboxes(h);
      h.selectedKeys.set([3000, 3001, 3002]);
    });
    expect(stateOf('Spain')).toBe('all');
    host.remote.reload();
    await settle();
    await host.waiting()[0].answer();
    expect(stateOf('Spain')).toBe('some');
    await serve(host);
    expect(stateOf('Spain')).toBe('all');
  });

  it('does the same with Space, and with a click where it selects', async () => {
    const { host } = await showOrders((h) => h.selectsOnClick.set(true));
    await focusOn('Italy');
    await press(' ');
    expect(host.selectedKeys()).toEqual([]);
    host.selectedKeys.set([2000, 3000]);
    await settle();
    await press(' ');
    expect(host.selectedKeys()).toEqual([3000]);
    await click(cellSaying('France'));
    expect(host.selectedKeys()).toEqual([3000]);
  });

  it('leaves the rows of a closed group that is not all here out of a range', async () => {
    const { host } = await showOrders((h) => h.openRowGroups.set({}));
    host.openRowGroups.set({ '[["country","Italy"]]': true, '[["country","Spain"]]': true });
    await settle();
    await serve(host);
    host.openRowGroups.set({ '[["country","Spain"]]': true });
    await settle();
    await focusOn('3000');
    await press(' ');
    await press('{Shift>}{ArrowUp}{ArrowUp}{ArrowUp}{/Shift}');
    expect(host.selectedKeys()).not.toContain(2000);
    expect(host.selectedKeys()).toContain(3000);
  });

  it('says why a range that ends on such a group takes nothing', async () => {
    fakeDelays();
    const { host } = await showOrders();
    await focusOn('France');
    await press('{Shift>} {/Shift}');
    await elapse();
    expect(host.selectedKeys()).toEqual([]);
    expect(announcement()).toContain(T.rowGroupNotLoaded);
  });

  it('takes the loaded rows with Ctrl+A, open or closed, and says how many', async () => {
    fakeDelays();
    const { host } = await showOrders();
    await close(host);
    await focusOn('Italy');
    await press('{Control>}a{/Control}');
    await elapse();
    expect(host.selectedKeys()).toEqual([...TEN, 3000, 3001, 3002]);
    expect(announcement()).toContain('13');
  });
});

describe('remote row groups: cards that cannot be selected', () => {
  it('has the reason on the card', async () => {
    await showOrders((host) => {
      withCheckboxes(host);
      host.cardBelow.set(5000);
    });
    await frames(2);
    expect(cellSaying('France').dataset['wjGridProblem']).toBe(T.rowGroupNotLoaded);
    expect(cellSaying('Spain').dataset['wjGridProblem']).toBeUndefined();
  });
});

describe('remote row groups: rows that move', () => {
  const movable = (host: GroupServerHost): void => {
    host.movesRows.set(true);
    host.columns.update((columns) => [
      { id: 'handle', header: 'Move', rowHandle: true },
      ...columns.map((column) =>
        column.id === 'country' ? { ...column, editable: true } : column,
      ),
    ]);
  };

  async function hold(text: string): Promise<void> {
    rowSaying(text).querySelector<HTMLElement>('[data-wj-grid-cell]')!.focus();
    await settle();
    await press('{Enter}');
  }

  it('says the place among the loaded rows, of all that the group has', async () => {
    fakeDelays();
    await showOrders(movable);
    await hold('2001');
    await elapse();
    expect(liveRegionText()).toContain('position 2 of 25 in Italy');
  });

  it('puts a row in another group, and the counts follow', async () => {
    const { host } = await showOrders(movable);
    await hold('3000');
    await press('{ArrowUp}{Enter}');
    expect(host.moves).toEqual(['3000 after 2009']);
    expect(rowSaying('Italy').textContent).toContain('26');
    expect(rowSaying('Spain').textContent).toContain('2');
  });

  it('leaves selected rows of a closed group that is not all here where they are', async () => {
    const { host } = await showOrders((h) => {
      movable(h);
      h.selectedKeys.set([2000, 3000, 3001]);
    });
    host.openRowGroups.set({ '[["country","Spain"]]': true });
    await settle();
    await hold('3000');
    await press('{ArrowDown}{Enter}');
    expect(host.moves).toHaveLength(1);
    expect(host.moves[0]).toMatch(/^3000 3001 /);
  });
});

describe('remote row groups: undo', () => {
  const statusOf = (host: GroupServerHost, id: number): string | undefined =>
    host.remote.rows().find((row) => row.id === id)?.status;

  /** The status of an order of Spain is emptied. */
  async function emptyStatus() {
    const { host } = await showOrders((h) => {
      h.hasUndo.set(true);
      h.hasCellSelection.set(true);
      h.columns.update((columns) =>
        columns.map((column) => (column.id === 'status' ? { ...column, editable: true } : column)),
      );
    });
    rowSaying('3000').querySelector<HTMLElement>('[data-col="2"]')!.focus();
    await settle();
    await press('{Delete}');
    expect(statusOf(host, 3000)).toBe('');
    return host;
  }

  it('gives a loaded row its value back', async () => {
    const host = await emptyStatus();
    host.api.undo();
    await settle();
    expect(statusOf(host, 3000)).toBe('open');
  });

  it('drops a step whose rows went with their group', async () => {
    const host = await emptyStatus();
    host.server.set(orders('Italy', 25, 2000));
    host.remote.reload();
    await settle();
    await serve(host);
    const before = host.remote.rows();
    host.api.undo();
    await settle();
    expect(host.remote.rows()).toBe(before);
    expect([host.api.canUndo(), host.api.canRedo()]).toEqual([false, false]);
  });
});

/** The table, and whether the console said that rows are missing. */
function readTable({ api }: GroupServerHost) {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  warn.mockClear();
  const { rows } = api.getTable();
  const isPartial = warn.mock.calls.some(([text]) => String(text).includes('getTable()'));
  warn.mockRestore();
  return { rows, isPartial };
}

describe('remote row groups: getTable()', () => {
  it('has the loaded rows in their groups, with the numbers of the server', async () => {
    const { host } = await showOrders();
    await close(host);
    const { rows, isPartial } = readTable(host);
    const groups = rows.filter(({ kind }) => kind === 'group');
    expect(groups.map(({ cells }) => cells.map(({ text }) => text).join(' '))).toEqual([
      expect.stringMatching(/France.*45/),
      expect.stringMatching(/Italy.*25/),
      expect.stringMatching(/Spain.*3/),
    ]);
    expect(rows).toHaveLength(3 + 10 + 3);
    expect(isPartial).toBe(true);
  });

  it('has pinned rows also when no row of a group is loaded', async () => {
    const { host } = await showGroups((h) => h.pinnedRows.set(orders('All', 1, 1)));
    expect(host.api.getTable().rows).toHaveLength(1 + 3);
  });

  it('is not said to be partial when every group is all here', async () => {
    const { host } = await showOrders((h) => h.server.set(orders('Spain', 3, 3000)));
    const { rows, isPartial } = readTable(host);
    expect(rows).toHaveLength(1 + 3);
    expect(isPartial).toBe(false);
  });

  it('is said to be partial while a group has old rows', async () => {
    const { host } = await showOrders((h) => h.server.set(orders('Spain', 3, 3000)));
    await close(host);
    host.remote.reload();
    await settle();
    await serve(host);
    expect(readTable(host).isPartial).toBe(true);
  });

  it('is said to be partial when a server only says that there are more groups', async () => {
    const { host } = await showGroups((h) => {
      h.server.set([...orders('France', 1, 1), ...orders('Italy', 1, 2), ...orders('Spain', 1, 3)]);
      h.hasRowCount.set(false);
      h.paginator.set('pages');
      h.areOpen.set(true);
    });
    await serve(host);
    expect(readTable(host).isPartial).toBe(true);
  });
});
