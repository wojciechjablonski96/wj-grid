import { WJ_GRID_EN } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { frames, gridElement, settle } from './testing/grid-dom';
import {
  BLOCK,
  type GroupServerHost,
  ORDERS,
  type Order,
  askGroups,
  cellSaying,
  orders,
  rowSaying,
  serve,
  showGroups,
  shownRows,
  statusParts,
} from './testing/group-server';

/* Rows that a server groups (#785): what is asked for and when, and what the groups say. */

const T = WJ_GRID_EN.texts;

/** The groups whose content was asked for, by their keys, in the order of the calls. */
const askedOf = ({ calls }: GroupServerHost): readonly string[] =>
  calls.map(({ kind, of, request }) => `${kind} ${[...of, request.pageIndex].join('/')}`);

async function toggle(label: string): Promise<void> {
  await userEvent.click(cellSaying(label));
  await settle();
}

async function scrollTo(top: number): Promise<void> {
  gridElement().scrollTop = top;
  await frames(2);
  await settle();
}

const attribute = (label: string, name: string): string | null =>
  rowSaying(label).getAttribute(name);
const treegrid = (): HTMLElement => gridElement().querySelector('[role=treegrid]')!;

describe('remote row groups: what is asked', () => {
  it('asks for the outermost groups, with their totals, and not for rows', async () => {
    const { host } = await askGroups((h) => h.sort.set([{ columnId: 'id', direction: 'desc' }]));
    expect(host.calls).toHaveLength(1);
    expect(host.calls[0].kind).toBe('groups');
    expect(host.calls[0].request).toEqual({
      pageIndex: 0,
      pageSize: BLOCK,
      sort: [],
      filters: {},
      combinedFilter: null,
      quickFilter: '',
      params: undefined,
      group: [],
      columnId: 'country',
      aggregates: { amount: 'sum' },
    });
  });

  it('gives "loadGroups" only the sort keys that order groups, and "load" all of them', async () => {
    const byId = { columnId: 'id', direction: 'asc' } as const;
    const byCountry = { columnId: 'country', direction: 'desc' } as const;
    const { host } = await showGroups((h) => h.sort.set([byId, byCountry]));
    await toggle('Italy');
    expect(host.calls.map(({ request }) => request.sort)).toEqual([[byCountry], [byId, byCountry]]);
  });

  it('shows the groups with the counts and totals of the server', async () => {
    await showGroups();
    expect(shownRows()).toEqual(['France (45)', 'Italy (25)', 'Spain (3)']);
    expect(rowSaying('France').textContent).toMatch(/45\D+45/);
  });

  it('asks for the rows of a group that the user opens', async () => {
    const { host } = await showGroups();
    await toggle('Italy');
    expect(host.calls).toHaveLength(2);
    expect(host.calls[1].request).toMatchObject({
      pageIndex: 0,
      pageSize: BLOCK,
      group: [{ columnId: 'country', key: 'Italy' }],
    });
    await host.calls[1].answer();
    expect(shownRows().slice(0, 4)).toEqual(['France (45)', 'Italy (25)', '2000', '2001']);
  });

  it('asks for groups in groups, then for their rows', async () => {
    const { host } = await showGroups((h) => h.groupBy.set(['country', 'status']));
    await toggle('Spain');
    await host.waiting()[0].answer();
    expect(shownRows()).toEqual(['France (45)', 'Italy (25)', 'Spain (3)', 'open (2)', 'paid (1)']);
    await toggle('paid');
    await host.waiting()[0].answer();
    expect(askedOf(host)).toEqual(['groups 0', 'groups Spain/0', 'rows Spain/paid/0']);
    expect(shownRows().at(-1)).toBe('3001');
  });

  it('asks for what a group left out when it is opened again', async () => {
    const { host } = await showGroups();
    await toggle('Spain');
    await toggle('Spain');
    expect(host.calls[1].abortSignal.aborted).toBe(true);
    await toggle('Spain');
    await host.waiting()[0].answer();
    await toggle('Spain');
    await toggle('Spain');
    expect(askedOf(host)).toEqual(['groups 0', 'rows Spain/0', 'rows Spain/0']);
    expect(shownRows().at(-1)).toBe('3002');
  });

  it('keeps the blank values in a group of their own', async () => {
    const { host } = await showGroups((h) => h.server.set(orders(null, 2, 0)));
    expect(shownRows()).toEqual([T.rowGroupLabel(T.rowGroupBlank, 2)]);
    await toggle(T.rowGroupBlank);
    expect(host.calls[1].request.group).toEqual([{ columnId: 'country', key: null }]);
  });
});

describe('remote row groups: the queue', () => {
  const openAll = (h: GroupServerHost): void => h.areOpen.set(true);

  it('asks for the open groups in view, one at a time, the topmost first', async () => {
    const { host } = await showGroups(openAll);
    expect(host.waiting().map(({ of }) => of)).toEqual([['France']]);
    await serve(host);
    // The first rows fill what is in reach.
    expect(askedOf(host)).toEqual(['groups 0', 'rows France/0', 'rows France/1']);
  });

  it('asks for more rows of a long group as the user nears them', async () => {
    const { host } = await showGroups(openAll);
    await serve(host);
    await scrollTo(gridElement().scrollHeight);
    await serve(host);
    expect(askedOf(host)).toContain('rows France/2');
  });

  it('reads all the rows, once each, on the way to the end', async () => {
    const { host } = await showGroups(openAll);
    for (let last = -1; last !== gridElement().scrollTop;) {
      last = gridElement().scrollTop;
      await serve(host);
      await scrollTo(gridElement().scrollHeight);
    }
    expect(host.remote.rows().map(({ id }) => id)).toEqual(ORDERS.map(({ id }) => id));
    expect(new Set(askedOf(host)).size).toBe(host.calls.length);
    expect(shownRows().at(-1)).toBe('3002');
    expect(treegrid().getAttribute('aria-rowcount')).toBe(String(1 + 3 + ORDERS.length));
  });

  it('asks only for what fills the view when 500 groups are open', async () => {
    const many: readonly Order[] = Array.from({ length: 500 }, (_, index) =>
      orders(`C${1000 + index}`, 2, index * 10),
    ).flat();
    const { host } = await showGroups((h) => {
      openAll(h);
      h.server.set(many);
    });
    await serve(host);
    expect(host.calls.length).toBeLessThan(15);
  });

  it('does not make a group that the user opens wait', async () => {
    const { host } = await showGroups((h) =>
      h.openRowGroups.set({ '[["country","France"]]': true }),
    );
    await toggle('Spain');
    await toggle('Italy');
    expect(host.waiting().map(({ of }) => of)).toEqual([['France'], ['Spain'], ['Italy']]);
  });

  it('asks a server that is down once, and goes on after "Try again"', async () => {
    const { host, errors } = await showGroups(openAll);
    await host.waiting()[0].fail();
    expect(host.waiting()).toHaveLength(0);
    expect(errors).toHaveLength(1);
    await userEvent.click(cellSaying(T.moreRowsFailed));
    await settle();
    await serve(host);
    expect(askedOf(host).slice(1, 4)).toEqual(['rows France/0', 'rows France/0', 'rows France/1']);
  });

  it('asks a grid as tall as its rows for the first block of each open group only', async () => {
    const { host } = await showGroups((h) => {
      openAll(h);
      h.growWithRows.set(true);
      h.height.set(null);
    });
    await serve(host);
    expect(askedOf(host)).toEqual(['groups 0', 'rows France/0', 'rows Italy/0', 'rows Spain/0']);
    await userEvent.click(cellSaying(T.showMore(10)));
    await settle();
    expect(host.waiting().map(({ of }) => of)).toEqual([['France']]);
  });

  it('asks for nothing when no group is open', async () => {
    const { host } = await showGroups();
    await scrollTo(gridElement().scrollHeight);
    expect(host.calls).toHaveLength(1);
  });

  it('asks for more groups at the end of the list', async () => {
    const many = Array.from({ length: 35 }, (_, index) => orders(`C${100 + index}`, 1, index));
    const { host } = await showGroups((h) => h.server.set(many.flat()));
    for (let page = 0; page < 5; page++) {
      await scrollTo(gridElement().scrollHeight);
      await serve(host);
    }
    expect(askedOf(host)).toEqual(['groups 0', 'groups 1', 'groups 2', 'groups 3']);
    expect(shownRows().at(-1)).toBe('C134 (1)');
  });
});

describe('remote row groups: a new question', () => {
  async function showOpenFrance(): Promise<GroupServerHost> {
    const { host } = await showGroups();
    await toggle('France');
    await host.waiting()[0].answer();
    return host;
  }

  it('keeps the old groups and their levels until the answer comes', async () => {
    const host = await showOpenFrance();
    const before = shownRows();
    host.groupBy.set(['status']);
    await settle();
    expect(shownRows()).toEqual(before);
    await host.waiting()[0].answer();
    expect(shownRows()).toEqual(['open (38)', 'paid (35)']);
  });

  it('opens and closes the old groups, and asks nothing for them', async () => {
    const host = await showOpenFrance();
    host.groupBy.set(['status']);
    await settle();
    const { length } = host.calls;
    await toggle('France');
    await toggle('Spain');
    expect(host.calls).toHaveLength(length);
    expect(attribute('France', 'aria-expanded') ?? cellSaying('France').ariaExpanded).toBe('false');
    expect(shownRows().at(-1)).toBe(T.moreRowsLoading);
  });

  it('gives up what was asked for groups, whenever it is answered', async () => {
    const { host } = await showGroups();
    await toggle('Italy');
    const [, old] = host.calls;
    host.filters.set({ country: { conditions: [{ operator: 'contains', value: 'x' }] } });
    await settle();
    expect(old.abortSignal.aborted).toBe(true);
    await old.answer();
    expect(shownRows()).not.toContain('2000');
    await host.waiting()[0].answer({ groups: [], total: 0, rowCount: 0 });
    expect(shownRows()).toEqual([]);
  });

  it('shows a flat list after the last group goes, and groups again', async () => {
    const host = await showOpenFrance();
    host.groupBy.set([]);
    await settle();
    expect(shownRows()[0]).toBe('France (45)');
    expect(host.waiting()[0]).toMatchObject({ kind: 'rows', of: [] });
    await host.waiting()[0].answer();
    expect(shownRows().slice(0, 2)).toEqual(['1000', '1001']);
    expect(gridElement().querySelector('[role=treegrid]')).toBeNull();
    host.groupBy.set(['country']);
    await settle();
    expect(shownRows()[0]).toBe('1000');
    await host
      .waiting()
      .find(({ kind }) => kind === 'groups')!
      .answer();
    expect(shownRows()[0]).toBe('France (45)');
  });
});

describe('remote row groups: what the rows are for assistive technology', () => {
  it('says the size of a content by the counts of the server', async () => {
    const { host } = await showGroups();
    await toggle('France');
    await host.waiting()[0].answer();
    expect([attribute('France', 'aria-setsize'), attribute('France', 'aria-level')]).toEqual([
      '3',
      '1',
    ]);
    expect([attribute('1000', 'aria-posinset'), attribute('1000', 'aria-setsize')]).toEqual([
      '1',
      '45',
    ]);
  });

  it('does not know the size of a group that has more rows than the server said', async () => {
    const { host } = await askGroups((h) => h.hasTotals.set(false));
    await host.waiting()[0].answer({ groups: [{ key: 'France', count: BLOCK }] });
    await toggle('France');
    await host.waiting()[0].answer();
    expect(attribute('1000', 'aria-setsize')).toBe('-1');
  });

  it('has an open end while something is missing among the rows shown', async () => {
    const { host } = await showGroups();
    expect(treegrid().getAttribute('aria-rowcount')).toBe('4');
    await toggle('France');
    expect(treegrid().getAttribute('aria-rowcount')).toBe('-1');
    await toggle('France');
    await toggle('Spain');
    await host.waiting()[0].answer();
    expect(treegrid().getAttribute('aria-rowcount')).toBe('7');
  });

  it('gives the footer the last place, and none while the size is not known', async () => {
    const { host } = await askGroups((h) => {
      // Tall enough to draw the footer below 25 rows.
      h.height.set('90rem');
      h.hasFooters.set(true);
      h.hasTotals.set(false);
    });
    await host.waiting()[0].answer({ groups: [{ key: 'Italy', count: BLOCK }] });
    await toggle('Italy');
    const placeOfFooter = (): readonly (string | null)[] =>
      ['aria-posinset', 'aria-setsize'].map((name) => attribute(T.rowGroupFooter('Italy'), name));
    await host.waiting()[0].answer();
    expect(placeOfFooter()).toEqual([null, '-1']);
    await serve(host);
    expect(placeOfFooter()).toEqual(['26', '26']);
  });
});

describe('remote row groups: who reads the rows of the grid', () => {
  it('counts rows, not groups, in the total and the status bar', async () => {
    const { host } = await showGroups();
    expect(host.remote.total()).toBe(ORDERS.length);
    expect(host.remote.rows()).toEqual([]);
    expect(statusParts()).toEqual([T.filteredRows(ORDERS.length, ORDERS.length)]);
  });

  it('counts the rows that came when the server does not say how many there are', async () => {
    const { host } = await showGroups((h) => h.hasTotals.set(false));
    expect(host.remote.total()).toBeUndefined();
    await toggle('Spain');
    await host.waiting()[0].answer();
    expect(statusParts()).toEqual([T.rowsLoaded(3, null)]);
  });

  it('opens the groups that there are with one command, and closes them', async () => {
    const { host } = await showGroups();
    host.api.openAllRowGroups();
    await settle();
    await serve(host);
    expect(shownRows().slice(0, 2)).toEqual(['France (45)', '1000']);
    host.api.closeAllRowGroups();
    await settle();
    expect(shownRows()).toEqual(['France (45)', 'Italy (25)', 'Spain (3)']);
  });
});
