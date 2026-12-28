import { WJ_GRID_EN } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { active, announcement, elapse, fakeDelays, press, settle } from './testing/grid-dom';
import {
  BLOCK,
  type GroupServerHost,
  askGroups,
  cellSaying,
  rowSaying,
  showGroups,
  shownRows,
} from './testing/group-server';

/* The row that stands for what is not loaded of an open group (#785, D5). */

const T = WJ_GRID_EN.texts;

/** As tall as its rows, so that only the user asks for the second block of a group. */
function growing(host: GroupServerHost): void {
  host.growWithRows.set(true);
  host.height.set(null);
}

/** Italy is open: 10 of its 25 rows are here. */
async function showItaly(configure: (host: GroupServerHost) => void = () => undefined) {
  const server = await showGroups((host) => {
    growing(host);
    configure(host);
  });
  await userEvent.click(rowSaying('Italy').querySelector('[data-wj-grid-row-group-label]')!);
  await settle();
  await server.host.waiting()[0].answer();
  return server;
}

async function focusOn(text: string): Promise<void> {
  cellSaying(text).focus();
  await settle();
}

const activeRow = (): string => active().textContent!.trim();

describe('the gap row: what it shows', () => {
  it('offers a block, then the rest', async () => {
    const { host } = await showItaly();
    expect(shownRows().at(-2)).toBe(T.showMore(10));
    await userEvent.click(cellSaying(T.showMore(10)));
    await settle();
    expect(shownRows().at(-2)).toBe(T.moreRowsLoading);
    await host.waiting()[0].answer();
    expect(shownRows().at(-2)).toBe(T.showMore(5));
    await userEvent.click(cellSaying(T.showMore(5)));
    await settle();
    await host.waiting()[0].answer();
    expect(shownRows().at(-2)).toBe('2024');
  });

  it('gives its place to the rows, and the group stays where it is', async () => {
    const { host } = await showGroups();
    const label = rowSaying('France').querySelector('[data-wj-grid-row-group-label]')!;
    await userEvent.click(label);
    await settle();
    await host.waiting()[0].answer();
    expect(shownRows()).toContain('1000');
    expect(document.querySelector('wj-grid')!.scrollTop).toBe(0);
  });

  it.each([
    ['a table', 0],
    ['cards', 5000],
  ])('is indented under the label of its group in %s', async (_, cardBelow) => {
    await showItaly((h) => h.cardBelow.set(cardBelow));
    const paddingOf = (cell: HTMLElement) => parseFloat(getComputedStyle(cell).paddingInlineStart);
    const gap = paddingOf(cellSaying(T.showMore(10)));
    const row = paddingOf(rowSaying('2008').querySelector<HTMLElement>('[data-wj-grid-cell]')!);
    // Cards of rows start at the edge, and so does what is in an outermost group.
    expect(gap).toBe(row);
    expect(gap > 20).toBe(cardBelow === 0);
  });

  it('does not say how many when nobody knows', async () => {
    const { host } = await askGroups((h) => {
      growing(h);
      h.hasTotals.set(false);
    });
    await host.waiting()[0].answer({ groups: [{ key: 'Italy', count: BLOCK }] });
    await userEvent.click(cellSaying('Italy'));
    await settle();
    await host.waiting()[0].answer();
    expect(shownRows().at(-1)).toBe(T.showMoreOfGroup);
  });

  it('says that groups come where groups come', async () => {
    const { host } = await showGroups((h) => {
      growing(h);
      h.groupBy.set(['country', 'status']);
    });
    await userEvent.click(cellSaying('Spain'));
    await settle();
    expect(shownRows().at(-1)).toBe(T.moreGroupsLoading);
    await host.waiting()[0].fail();
    expect(shownRows().at(-1)).toBe(`${T.moreGroupsFailed} ${T.retry}`);
  });

  it('is one cell over all the columns, after the rows and before the footer', async () => {
    await showItaly((h) => h.hasFooters.set(true));
    const texts = shownRows();
    const index = texts.indexOf(T.showMore(10));
    expect(texts.slice(index - 1, index + 2)).toEqual([
      '2009',
      T.showMore(10),
      T.rowGroupFooter('Italy'),
    ]);
    const row = rowSaying(T.showMore(10));
    expect(row.querySelectorAll('[role=gridcell]')).toHaveLength(1);
    expect(cellSaying(T.showMore(10)).getAttribute('aria-colspan')).toBe('4');
    expect([row.getAttribute('aria-posinset'), row.getAttribute('aria-setsize')]).toEqual([
      '11',
      '26',
    ]);
  });

  it('is a card in cards', async () => {
    const { host } = await showItaly((h) => h.cardBelow.set(200));
    expect(cellSaying(T.showMore(10)).classList).toContain('card');
    await userEvent.click(cellSaying(T.showMore(10)));
    await settle();
    expect(host.waiting()).toHaveLength(1);
  });

  it('is as tall as a row', async () => {
    await showItaly();
    const height = (text: string): number => rowSaying(text).getBoundingClientRect().height;
    expect(height(T.showMore(10))).toBeCloseTo(height('2001'), 1);
    expect(cellSaying(T.showMore(10)).scrollHeight).toBeLessThanOrEqual(height('2001'));
  });
});

describe('the gap row: keys and focus', () => {
  it('asks with Enter, once, and focus goes to the first row that came', async () => {
    const { host } = await showItaly();
    await focusOn(T.showMore(10));
    await press('{Enter}');
    await press('{Enter}');
    expect(host.waiting()).toHaveLength(1);
    expect(activeRow()).toBe(T.moreRowsLoading);
    await host.waiting()[0].answer();
    expect(activeRow()).toBe('2010');
  });

  it('is reached with the arrows, and goes to its group with Left', async () => {
    await showItaly();
    await focusOn('2009');
    await press('{ArrowDown}');
    expect(activeRow()).toBe(T.showMore(10));
    await press('{ArrowDown}');
    expect(activeRow()).toBe('Spain (3)');
    await press('{ArrowUp}{ArrowLeft}');
    expect(activeRow()).toBe('Italy (25)');
  });

  it('gives focus to the group that closes', async () => {
    const { host } = await showItaly();
    await focusOn(T.showMore(10));
    host.openRowGroups.set({});
    await settle();
    expect(activeRow()).toBe('Italy (25)');
  });

  it('keeps focus through a failure, and asks again', async () => {
    const { host, errors } = await showItaly();
    await focusOn(T.showMore(10));
    await press('{Enter}');
    const reason = new Error('offline');
    await host.waiting()[0].fail(reason);
    expect(errors).toEqual([reason]);
    expect(announcement()).toBe(T.moreRowsFailed);
    expect(activeRow()).toContain(T.retry);
    await press('{Enter}');
    await host.waiting()[0].answer();
    expect(activeRow()).toBe('2010');
  });

  it('is not selected, by Space or among the rows around it, and has no checkbox', async () => {
    const { host } = await showItaly((h) => h.rowSelection.set('multiple'));
    const gap = rowSaying(T.showMore(10));
    expect(gap.querySelector('input, [role=checkbox]')).toBeNull();
    expect(gap.getAttribute('aria-selected')).toBeNull();
    await focusOn(T.showMore(10));
    await press(' ');
    expect(host.selectedKeys()).toEqual([]);
    rowSaying('2008').querySelector<HTMLElement>('[data-wj-grid-cell]')!.focus();
    await press(' ');
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    expect(host.selectedKeys().filter((key) => typeof key !== 'number')).toEqual([]);
  });
});

describe('the gap row: what is announced', () => {
  it('says the count of a group at once, and a load only when it is slow', async () => {
    const { host } = await showGroups(growing);
    fakeDelays();
    await userEvent.click(cellSaying('Italy'));
    await settle();
    expect(announcement()).toBe(T.rowGroupOpened('Italy', 25));
    await elapse(499);
    expect(announcement()).toBe(T.rowGroupOpened('Italy', 25));
    await elapse(1);
    expect(announcement()).toBe(T.moreRowsLoading);
    await host.waiting()[0].answer();
    expect(announcement()).toBe(T.rowsLoaded(10, 25));
  });

  it('says the rows that a key asked for', async () => {
    const { host } = await showItaly();
    await focusOn(T.showMore(10));
    await press('{Enter}');
    await host.waiting()[0].answer();
    expect(announcement()).toBe(T.rowsLoaded(20, 25));
  });

  it('says nothing of a load that was given up', async () => {
    await showGroups(growing);
    fakeDelays();
    await userEvent.click(cellSaying('Italy'));
    await settle();
    await userEvent.click(cellSaying('Italy'));
    await settle();
    await elapse(600);
    expect(announcement()).toBe(T.rowGroupClosed('Italy'));
  });
});

describe('the gap row: marked cells', () => {
  it('is passed over, and keeps the column of the focus', async () => {
    const { host } = await showItaly((h) => h.hasCellSelection.set(true));
    rowSaying('2009').querySelector<HTMLElement>('[data-col="2"]')!.focus();
    await settle();
    await press('{Shift>}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}');
    expect(host.range?.columnIds).toEqual(['status']);
    expect(host.range?.rows.map(({ id }) => id)).toEqual([2009]);
    expect(rowSaying(T.showMore(10)).querySelector('[data-wj-grid-range]')).toBeNull();
  });

  it('is copied as an empty line, so that the rows after it keep their places', async () => {
    await showItaly((h) => h.hasCellSelection.set(true));
    rowSaying('2009').querySelector<HTMLElement>('[data-col="0"]')!.focus();
    await settle();
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    const clipboardData = new DataTransfer();
    active().dispatchEvent(
      new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData }),
    );
    const lines = clipboardData.getData('text/plain').split('\r\n');
    expect(lines).toEqual(['2009', '', 'Spain (3)']);
  });
});
