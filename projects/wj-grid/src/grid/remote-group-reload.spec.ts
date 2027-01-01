import { WJ_GRID_EN } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { active, announcement, elapse, fakeDelays, settle } from './testing/grid-dom';
import {
  type GroupServerHost,
  ORDERS,
  type Order,
  cellSaying,
  orders,
  rowSaying,
  serve,
  showGroups,
  shownRows,
} from './testing/group-server';

/* Groups of a server after a reload, after a change of the app, and by pages (#785, D6, D8). */

const T = WJ_GRID_EN.texts;

/** As tall as its rows, so that only the user asks for the second block of a group. */
function growing(host: GroupServerHost): void {
  host.growWithRows.set(true);
  host.height.set(null);
}

async function toggle(label: string): Promise<void> {
  await userEvent.click(rowSaying(label).querySelector('[data-wj-grid-row-group-label]')!);
  await settle();
}

async function pressButton(name: string): Promise<void> {
  await userEvent.click(document.querySelector(`wj-grid-paginator button[aria-label="${name}"]`)!);
  await settle();
}

const paginatorText = (): string =>
  document.querySelector('wj-grid-paginator')!.textContent!.trim().replace(/\s+/g, ' ');

/** What a row says of its place: which one it is, and of how many. */
const placeOf = (text: string): readonly (string | null)[] =>
  ['aria-posinset', 'aria-setsize'].map((name) => rowSaying(text).getAttribute(name));

/** The groups whose rows were asked for since `from`. */
const askedSince = ({ calls }: GroupServerHost, from: number): readonly string[] =>
  calls.slice(from).map(({ kind, of, request }) => `${kind} ${[...of, request.pageIndex].join()}`);

const without = (country: string): readonly Order[] =>
  ORDERS.filter((row) => row.country !== country);

describe('remote row groups: reload', () => {
  /** Spain is open, with its three rows, and Italy was, with ten. */
  async function showSpain() {
    const server = await showGroups(growing);
    await toggle('Italy');
    await toggle('Spain');
    await serve(server.host);
    await toggle('Italy');
    return { ...server, from: server.host.calls.length };
  }

  it('shows the old rows under the new counts, then reads what is open again', async () => {
    const { host, from } = await showSpain();
    host.server.set([...without('Spain'), ...orders('Spain', 4, 4000)]);
    host.remote.reload();
    await settle();
    expect(shownRows()).toContain('3000');
    await host.waiting()[0].answer();
    expect(rowSaying('Spain').textContent).toContain('4');
    expect(shownRows()).toContain('3000');
    await serve(host);
    expect(askedSince(host, from)).toEqual(['groups 0', 'rows Spain,0']);
    expect(shownRows().slice(-4)).toEqual(['4000', '4001', '4002', '4003']);
  });

  it('reads a closed group again when it is opened', async () => {
    const { host } = await showSpain();
    host.server.set([...without('Italy'), ...orders('Italy', 5, 5000)]);
    host.remote.reload();
    await settle();
    await serve(host);
    const from = host.calls.length;
    await toggle('Italy');
    expect(askedSince(host, from)).toEqual(['rows Italy,0']);
    await serve(host);
    expect(shownRows()).toContain('5004');
    expect(shownRows()).not.toContain('2000');
  });

  it('keeps the old rows when the group cannot be read, and offers to try again', async () => {
    const { host } = await showSpain();
    host.remote.reload();
    await settle();
    await host.waiting()[0].answer();
    await host.waiting()[0].fail();
    expect(shownRows().slice(-4)).toEqual(['3000', '3001', '3002', cellTextOf(T.moreRowsFailed)]);
    await userEvent.click(cellSaying(T.moreRowsFailed));
    await settle();
    await serve(host);
    expect(shownRows().slice(-3)).toEqual(['3000', '3001', '3002']);
  });

  it('drops a group that is gone', async () => {
    const { host } = await showSpain();
    host.server.set(without('Spain'));
    host.remote.reload();
    await settle();
    await serve(host);
    expect(shownRows().some((text) => text.startsWith('Spain'))).toBe(false);
    expect(host.remote.rows().some(({ country }) => country === 'Spain')).toBe(false);
  });

  const cellTextOf = (start: string): string => shownRows().find((one) => one.startsWith(start))!;
});

describe('remote row groups: rows that the app changes', () => {
  async function showTwo() {
    const server = await showGroups(growing);
    await toggle('Italy');
    await toggle('Spain');
    await serve(server.host);
    return server;
  }

  const countOf = (country: string): string =>
    rowSaying(country)
      .querySelector('[data-wj-grid-row-group-label]')!
      .textContent!.replace(/\D/g, '');

  it('counts a row in its new group, loaded or not', async () => {
    const { host } = await showTwo();
    const move = (id: number, country: string): void =>
      host.remote.update((rows) => rows.map((row) => (row.id === id ? { ...row, country } : row)));
    move(2000, 'Spain');
    await settle();
    expect([countOf('Italy'), countOf('Spain')]).toEqual(['24', '4']);
    expect(shownRows().slice(-4)).toEqual(['3000', '3001', '3002', '2000']);
    move(2001, 'France');
    await settle();
    expect([countOf('France'), countOf('Italy')]).toEqual(['46', '23']);
  });

  it('asks for the next block where the rows that left moved it', async () => {
    const { host } = await showTwo();
    host.remote.update((rows) => rows.filter(({ id }) => id !== 2003));
    host.server.update((all) => all.filter(({ id }) => id !== 2003));
    await settle();
    await userEvent.click(cellSaying(T.showMore(10)));
    await settle();
    await serve(host);
    const italy = shownRows().filter((text) => /^20\d\d$/.test(text));
    expect(new Set(italy).size).toBe(italy.length);
    expect(italy).toContain('2010');
  });

  it('drops a group when nothing is left in it', async () => {
    const { host } = await showTwo();
    host.remote.update((rows) => rows.filter(({ country }) => country !== 'Spain'));
    await settle();
    expect(shownRows().some((text) => text.startsWith('Spain'))).toBe(false);
  });

  it('does not reload while there are groups, though no row is loaded', async () => {
    const { host } = await showGroups(growing);
    host.remote.update((rows) => [...rows]);
    await settle();
    expect(host.calls).toHaveLength(1);
  });
});

describe('remote row groups: pages', () => {
  const paged = (host: GroupServerHost): void => {
    growing(host);
    host.paginator.set('pages');
  };

  it('has pages of groups, and says so', async () => {
    const { host } = await showGroups(paged);
    expect(host.calls[0].request.pageSize).toBe(2);
    expect(shownRows().map((text) => text.split(' ')[0])).toEqual(['France', 'Italy']);
    expect(paginatorText()).toContain(T.groupsPerPage);
    expect(paginatorText()).toContain(T.pageRange(1, 2, 3));
    expect(host.remote.total()).toBe(73);
  });

  it('counts the places of the groups over all the pages (#988)', async () => {
    const { host } = await showGroups(paged);
    expect([placeOf('France'), placeOf('Italy')]).toEqual([
      ['1', '3'],
      ['2', '3'],
    ]);
    await pressButton(T.nextPage);
    await serve(host);
    expect(placeOf('Spain')).toEqual(['3', '3']);
  });

  it('counts the rows of a group by themselves on every page (#988)', async () => {
    const { host } = await showGroups((one) => {
      paged(one);
      one.pageSize.set(1);
      one.pageIndex.set(1);
    });
    await serve(host);
    await toggle('Italy');
    await serve(host);
    expect(placeOf('Italy')).toEqual(['2', '3']);
    expect(placeOf(shownRows()[1])).toEqual(['1', '25']);
  });

  it('does not say how many groups there are when the server did not (#988)', async () => {
    const { host } = await showGroups((one) => {
      paged(one);
      one.hasTotals.set(false);
    });
    await serve(host);
    expect([placeOf('France'), placeOf('Italy')]).toEqual([
      ['1', '-1'],
      ['2', '-1'],
    ]);
  });

  it('says a new page in groups', async () => {
    fakeDelays();
    const { host } = await showGroups(paged);
    await pressButton(T.nextPage);
    await host.waiting()[0].answer();
    await elapse();
    expect(announcement()).toContain(T.groupPageRangeSpoken(3, 3, 3));
  });

  it('keeps an open group on its page in full, also when the user comes back', async () => {
    const { host } = await showGroups(paged);
    await toggle('Italy');
    await serve(host);
    expect(shownRows()).toHaveLength(2 + 10 + 1);
    await pressButton(T.nextPage);
    await serve(host);
    expect(shownRows().map((text) => text.split(' ')[0])).toEqual(['Spain']);
    const from = host.calls.length;
    await pressButton(T.previousPage);
    expect(shownRows()).toHaveLength(2 + 10 + 1);
    expect(askedSince(host, from).filter((call) => call.startsWith('rows'))).toEqual([]);
  });

  it('does not make the open groups of a page wait for the page before (#989)', async () => {
    const { host } = await showGroups((one) => {
      paged(one);
      one.areOpen.set(true);
    });
    expect(host.waiting().map(({ of }) => of)).toEqual([['France']]);
    await pressButton(T.nextPage);
    const page = host.waiting().find(({ kind }) => kind === 'groups')!;
    await page.answer();
    expect(host.waiting().map(({ of }) => of)).toEqual([['France'], ['Spain']]);
  });

  it('reads one open group of a page at a time, also when the user comes back (#989)', async () => {
    const { host } = await showGroups((one) => {
      paged(one);
      one.areOpen.set(true);
    });
    await pressButton(T.nextPage);
    await host
      .waiting()
      .find(({ kind }) => kind === 'groups')!
      .answer();
    await pressButton(T.previousPage);
    expect(host.waiting().map(({ of }) => of)).toEqual([['France'], ['Spain']]);
  });

  it('reads what is open again when the page changes while a reload is under way', async () => {
    const { host } = await showGroups(paged);
    await pressButton(T.nextPage);
    await serve(host);
    await toggle('Spain');
    await serve(host);
    await pressButton(T.previousPage);
    host.server.set([...without('Spain'), ...orders('Spain', 4, 4000)]);
    host.remote.reload();
    await settle();
    await pressButton(T.nextPage);
    await serve(host);
    expect(shownRows().slice(-4)).toEqual(['4000', '4001', '4002', '4003']);
  });

  it('reads what is open again when the page changes after a reload that failed', async () => {
    const { host } = await showGroups(paged);
    await toggle('France');
    await serve(host);
    host.server.set([...orders('France', 5, 5000), ...without('France')]);
    host.remote.reload();
    await settle();
    await host.waiting()[0].fail();
    await pressButton(T.nextPage);
    await serve(host);
    await pressButton(T.previousPage);
    await serve(host);
    expect(shownRows().slice(1, 6)).toEqual(['5000', '5001', '5002', '5003', '5004']);
  });

  it('shows more groups with the button, then says that all are there', async () => {
    const { host } = await showGroups((h) => {
      growing(h);
      h.paginator.set('loadMore');
    });
    expect(paginatorText()).toContain(T.groupsShown(2, 3));
    const more = document.querySelector<HTMLElement>('wj-grid-paginator button')!;
    await userEvent.click(more);
    await settle();
    await serve(host);
    expect(shownRows()).toHaveLength(3);
    expect(paginatorText()).toContain(T.allGroupsShown);
    expect(active()).not.toBe(document.body);
  });
});
