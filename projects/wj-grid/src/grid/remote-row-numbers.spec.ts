import type { WjGridColumn } from '@wojciechjablonski/grid-angular';
import { active, gridElement, scrollInline, settle } from './testing/grid-dom';
import {
  type GroupServerHost,
  ORDERS,
  type Order,
  askGroups,
  orders,
  serve,
  showGroups,
} from './testing/group-server';
import { mouseDown, release } from './testing/mouse';

/* The numbers of the rows that a server sends (#883, D3). */

const NUMBER: WjGridColumn<Order> = { id: 'number', header: 'Row number', rowNumber: true };

function withNumbers(host: GroupServerHost): void {
  host.columns.update((columns) => [NUMBER, ...columns]);
  host.growWithRows.set(true);
  host.height.set(null);
}

/** The number of each row shown; `''` without one. */
function numbers(): readonly string[] {
  return Array.from(gridElement().querySelectorAll('.sizer .wj-grid-row-number'), (one) =>
    one.textContent!.trim(),
  );
}

function widthInRem(): number {
  const [first] = gridElement().querySelectorAll('.sizer .wj-grid-row-number');
  return first.getBoundingClientRect().width / 16;
}

describe('the numbers of the rows of a server', () => {
  async function showPages(): Promise<GroupServerHost> {
    const { host } = await askGroups((h) => {
      withNumbers(h);
      h.groupBy.set([]);
      h.paginator.set('pages');
      h.server.set(ORDERS.slice(0, 5));
    });
    await serve(host);
    return host;
  }

  it('go on from the pages before', async () => {
    const host = await showPages();
    expect(numbers()).toEqual(['1', '2']);
    host.pageIndex.set(2);
    await settle();
    await serve(host);
    expect(numbers()).toEqual(['5']);
  });

  it('stay those of the page shown until the next one comes', async () => {
    const host = await showPages();
    host.pageIndex.set(1);
    await settle();
    expect(numbers()).toEqual(['1', '2']);
    await serve(host);
    expect(numbers()).toEqual(['3', '4']);
  });

  it('start from 1 in a list that grows', async () => {
    const { host } = await askGroups((h) => {
      withNumbers(h);
      h.groupBy.set([]);
      h.paginator.set('loadMore');
      h.server.set(ORDERS.slice(0, 5));
    });
    await serve(host);
    host.pageIndex.set(1);
    await settle();
    await serve(host);
    expect(numbers()).toEqual(['1', '2', '3', '4']);
  });

  it('count the rows of its groups that are not here', async () => {
    const { host } = await showGroups((h) => {
      withNumbers(h);
      h.openRowGroups.set({ '[["country","Spain"]]': true });
    });
    await serve(host);
    // France has 45 rows and Italy 25.
    expect(numbers()).toEqual(['', '', '', '71', '72', '73']);
  });

  it('are blank from the second page of its groups on', async () => {
    const { host } = await showGroups((h) => {
      withNumbers(h);
      h.paginator.set('pages');
      h.openRowGroups.set({ '[["country","Spain"]]': true });
    });
    await serve(host);
    expect(numbers()).toEqual(['', '']);
    host.pageIndex.set(1);
    await settle();
    await serve(host);
    expect(numbers()).toEqual(['', '', '', '']);
  });

  it('go on over the pages, and make room, when nobody says how many rows there are', async () => {
    const { host } = await askGroups((h) => {
      withNumbers(h);
      h.groupBy.set([]);
      h.hasTotals.set(false);
      h.paginator.set('pages');
      h.pageSize.set(10);
      h.server.set(orders('France', 1200, 1));
    });
    await serve(host);
    expect(numbers().slice(0, 2)).toEqual(['1', '2']);
    expect(widthInRem()).toBeCloseTo(3, 2);
    host.pageIndex.set(1);
    await settle();
    await serve(host);
    expect(numbers()[0]).toBe('11');
    host.pageIndex.set(110);
    await settle();
    await serve(host);
    expect(numbers()[0]).toBe('1,101');
    expect(widthInRem()).toBeCloseTo(4.75, 2);
  });

  it('are of the rows that a scroll asks for', async () => {
    const { host } = await askGroups((h) => {
      withNumbers(h);
      h.groupBy.set([]);
      h.growWithRows.set(false);
      h.height.set('20rem');
      h.server.set(ORDERS.slice(0, 25));
    });
    await serve(host);
    for (let page = 0; page < 4; page++) {
      gridElement().scrollTop = gridElement().scrollHeight;
      await scrollInline(0);
      await settle();
      await serve(host);
    }
    expect(numbers().at(-1)).toBe('25');
  });

  it('mark nothing from the row for what is not here', async () => {
    const { host } = await showGroups((h) => {
      withNumbers(h);
      h.hasCellSelection.set(true);
      h.openRowGroups.set({ '[["country","France"]]': true });
    });
    await serve(host);
    const gap = gridElement().querySelector<HTMLElement>('.content-gap')!;
    for (const shiftKey of [false, true]) {
      expect(mouseDown(gap, { shiftKey }).defaultPrevented).toBe(false);
      await release();
      expect(active()).toBe(gap);
      expect(host.range).toBeNull();
    }
  });

  it('have room for the last row of all, whatever page is here', async () => {
    const { host } = await askGroups((h) => {
      withNumbers(h);
      h.groupBy.set([]);
      h.paginator.set('pages');
      h.server.set(ORDERS.concat(ORDERS.map((order) => ({ ...order, id: order.id + 5000 }))));
    });
    await serve(host);
    expect(widthInRem()).toBeCloseTo(3.45, 2);
  });
});
