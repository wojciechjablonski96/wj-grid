import { userEvent } from 'vitest/browser';
import { active, cell, gridElement, headerCell, keydown, press } from './testing/grid-dom';
import {
  CardsHost,
  TABLE_WIDTH,
  cards,
  measured,
  memberCell,
  members,
  setUpCards,
  stateCell,
} from './testing/cards-host';

/*
 * Focus and keys in the card layout, in a real browser (#328, D8 to D11): one card at a time, its
 * widgets on Enter, and a place for focus while there are no cards.
 */

/** The columns header focus or a table cell is on, by its header. */
function columnOf(element: HTMLElement): string {
  return ['Role', 'Name', 'Notes'][Number(element.dataset['col'])];
}

/** Focuses the card of member `id`, on its own area. */
async function focusCard(id: number): Promise<void> {
  memberCell(id).focus();
  await measured();
}

describe('WjGrid cards: keys (#328, D10)', () => {
  it('has one Tab stop, the first card', async () => {
    await setUpCards((h) => h.withTemplate.set(true));
    expect(cards().map((card) => card.tabIndex)).toEqual([0, -1, -1, -1]);
    expect(gridElement().querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  });

  it('moves one card with Up and Down, and to the ends with Ctrl', async () => {
    await setUpCards((h) => h.rows.set(members(50)));
    await focusCard(0);

    await press('{ArrowDown}');
    expect(active()).toBe(memberCell(1));
    await press('{ArrowUp}{ArrowUp}');
    expect(active()).toBe(memberCell(0));
    await press('{Control>}{End}{/Control}');
    expect(active()).toBe(memberCell(49));
    await press('{Control>}{Home}{/Control}');
    expect(active()).toBe(memberCell(0));
  });

  it('moves a page of cards, keeping the active one in view', async () => {
    await setUpCards((h) => h.rows.set(members(50)));
    await focusCard(0);
    await press('{PageDown}');
    const row = Number(active().dataset['row']);
    expect(row).toBeGreaterThan(1);
    expect(row).toBeLessThan(12);
    const box = gridElement().getBoundingClientRect();
    expect(active().getBoundingClientRect().top).toBeGreaterThanOrEqual(box.top - 1);
    await press('{PageUp}');
    expect(active()).toBe(memberCell(0));
  });

  it.each(['ArrowLeft', 'ArrowRight', 'Home', 'End'])(
    '%s stays, and scrolls nothing',
    async (key) => {
      await setUpCards();
      await focusCard(1);
      const event = keydown({ key });
      await measured();
      expect(event.defaultPrevented).toBe(true);
      expect(active()).toBe(memberCell(1));
    },
  );

  it('enters the widgets with Enter, cycles them with Tab and leaves with Escape', async () => {
    await setUpCards((h) => h.withTemplate.set(true));
    await focusCard(1);
    const card = memberCell(1);

    await press('{Enter}');
    expect(active()).toBe(card.querySelector('.first'));
    await press('{Tab}');
    expect(active()).toBe(card.querySelector('.second'));
    await press('{Tab}');
    expect(active()).toBe(card.querySelector('.first'));
    await press('{Escape}');
    expect(active()).toBe(card);
  });

  it('leaves the grid with Tab from a card', async () => {
    await setUpCards((h) => h.withTemplate.set(true));
    await focusCard(1);
    await press('{Tab}');
    expect(gridElement().contains(active())).toBe(false);
  });

  it('shows no tooltip on a card', async () => {
    await setUpCards();
    memberCell(0).style.cssText = 'max-width: 2rem; overflow: hidden; white-space: nowrap';
    await focusCard(0);
    expect(gridElement().querySelector('.tooltip')!.matches(':popover-open')).toBe(false);
  });
});

describe('WjGrid cards: the table column (#328, D9)', () => {
  it('comes back to the same column after moving through the cards', async () => {
    const host = await setUpCards((h) => {
      h.width.set(TABLE_WIDTH);
      h.rows.set(members(20));
    });
    await userEvent.click(cell(3, 0));
    host.width.set(30);
    await measured();
    expect(active()).toBe(memberCell(1));
    await press('{ArrowDown}{ArrowDown}');

    host.width.set(TABLE_WIDTH);
    await measured();
    expect(active()).toBe(cell(5, 0));
    expect(columnOf(active())).toBe('Role');
  });

  it('goes to the row header when the user started in the cards', async () => {
    const host = await setUpCards();
    await focusCard(1);
    host.width.set(TABLE_WIDTH);
    await measured();
    expect(columnOf(active())).toBe('Name');
  });

  it('starts on the row header when the rows arrive late', async () => {
    const host = await setUpCards((h) => h.rows.set([]));
    host.rows.set(members(3));
    await measured();
    host.width.set(TABLE_WIDTH);
    await measured();
    expect(columnOf(gridElement().querySelector<HTMLElement>('[tabindex="0"]')!)).toBe('Name');
  });
});

describe('WjGrid cards: focus without cards (#328, D8)', () => {
  async function reload(host: CardsHost, rows = members(100)): Promise<void> {
    host.loading.set(true);
    host.rows.set([]);
    await measured();
    expect(active()).toBe(stateCell());
    host.loading.set(false);
    host.rows.set(rows);
    await measured();
  }

  async function onCard50(): Promise<CardsHost> {
    const host = await setUpCards((h) => h.rows.set(members(100)));
    await focusCard(0);
    for (let page = 0; page < 40 && Number(active().dataset['row']) < 50; page++) {
      await press('{ArrowDown}{ArrowDown}{ArrowDown}');
    }
    return host;
  }

  it('comes back to the same card after a reload, in view', async () => {
    const host = await onCard50();
    const row = active().dataset['row'];
    await reload(host);
    expect(active().dataset['row']).toBe(row);
    const box = gridElement().getBoundingClientRect();
    const card = active().getBoundingClientRect();
    expect(card.bottom).toBeGreaterThan(box.top);
    expect(card.top).toBeLessThan(box.bottom);
  });

  it('goes to the first card when the reload brings other rows', async () => {
    const host = await onCard50();
    await reload(host, members(100, 500));
    expect(active()).toBe(memberCell(500));
  });

  it('is on the state cell while a load failed, even with rows', async () => {
    const host = await setUpCards((h) => h.withTemplate.set(true));
    await focusCard(1);
    await press('{Enter}');
    host.error.set(true);
    await measured();
    expect(active()).toBe(stateCell());

    host.error.set(false);
    await measured();
    expect(active()).toBe(memberCell(1));
  });

  it('is reached by Tab when empty, then goes to the first card', async () => {
    const host = await setUpCards((h) => h.rows.set([]));
    await press('{Tab}');
    expect(active()).toBe(stateCell());
    for (const init of [{ key: 'Enter' }, { key: 'ArrowDown', altKey: true }]) {
      expect(keydown(init).defaultPrevented).toBe(false);
    }
    host.rows.set(members(3));
    await measured();
    expect(active()).toBe(memberCell(0));
  });

  it('leaves Retry after the grid, where Tab finds it', async () => {
    const host = await setUpCards();
    await focusCard(1);
    host.error.set(true);
    await measured();
    await press('{Tab}');
    expect(active().className).toBe('retry');
  });

  it('keeps the header column of an empty table through the cards', async () => {
    const host = await setUpCards((h) => {
      h.width.set(TABLE_WIDTH);
      h.rows.set([]);
    });
    headerCell('Notes').focus();
    host.width.set(30);
    await measured();
    expect(active()).toBe(stateCell());
    host.rows.set(members(3));
    await measured();
    expect(active()).toBe(memberCell(0));
    host.width.set(TABLE_WIDTH);
    await measured();
    expect(active()).toBe(cell(2, 2));
  });

  it('is on the state cell when the app focuses the grid', async () => {
    await setUpCards((h) => h.error.set(true));
    gridElement().focus();
    expect(active()).toBe(stateCell());
  });
});
