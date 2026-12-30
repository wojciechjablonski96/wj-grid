import { userEvent } from 'vitest/browser';
import {
  active,
  chooserButton,
  focusInPlace,
  gridElement,
  groupCell,
  headerCell,
  inResizeMode,
  item,
  press,
} from './testing/grid-dom';
import {
  CardsHost,
  REM,
  TABLE_WIDTH,
  cards,
  findMemberCell,
  layoutOf,
  measured,
  memberCell,
  members,
  setUpCards,
  stateCell,
} from './testing/cards-host';

/*
 * The switch from a table to cards and back, in a real browser (#328, D12): the row the user looks
 * at stays where it was, focus stays on its row, and what belongs to the header ends.
 */

const NARROW = 30;

async function toCards(host: CardsHost): Promise<void> {
  host.width.set(NARROW);
  await measured();
  expect(layoutOf(host)()).toBe('cards');
}

async function toTable(host: CardsHost): Promise<void> {
  host.width.set(TABLE_WIDTH);
  await measured();
  expect(layoutOf(host)()).toBe('table');
}

async function setUpTable(configure: (host: CardsHost) => void = () => undefined) {
  return setUpCards((h) => {
    h.width.set(TABLE_WIDTH);
    h.rows.set(members(200));
    configure(h);
  });
}

/** Where the data starts in a grid that scrolls itself, in px: below what sticks, or in the frame. */
function line(): number {
  const grid = gridElement();
  const block = grid.querySelector('.stuck-top')!;
  return isUnstuck()
    ? grid.getBoundingClientRect().top + grid.clientTop
    : block.getBoundingClientRect().bottom;
}

/** The top block scrolls with the data (#605). */
function isUnstuck(): boolean {
  return gridElement().classList.contains('top-unstuck');
}

function topOf(id: number): number {
  return memberCell(id).parentElement!.getBoundingClientRect().top;
}

/** The first member whose row is not all scrolled past the line; the browser scrolls whole pixels. */
function firstInView(): number {
  const rows = gridElement().querySelectorAll<HTMLElement>('.sizer > .row:not(.detached)');
  const first = Array.from(rows).find((row) => row.getBoundingClientRect().bottom > line() + 1)!;
  return Number(/member-(\d+)/.exec(first.className)![1]);
}

/** Row `id` is `distance` px below the line, but for the fraction WebKit drops (#789, D14). */
function expectBelowLine(id: number, distance: number): void {
  expect(Math.abs(topOf(id) - line() - distance)).toBeLessThan(1);
}

async function scrollTo(px: number): Promise<void> {
  gridElement().scrollTop = px;
  await measured();
}

describe('WjGrid cards: the scroll on a switch (#328, D12)', () => {
  it('keeps the first row in view at the top, to the cards and back', async () => {
    const host = await setUpTable();
    await scrollTo(80 * 2.5 * REM);
    const first = firstInView();

    await toCards(host);
    expect(firstInView()).toBe(first);
    expectBelowLine(first, 0);

    await toTable(host);
    expect(firstInView()).toBe(first);
    expectBelowLine(first, 0);
  });

  it('keeps the active row in view where it was, below the top', async () => {
    const host = await setUpTable();
    await scrollTo(80 * 2.5 * REM);
    memberCell(84).focus();
    await measured();
    const distance = topOf(84) - line();
    expect(distance).toBeGreaterThan(REM);

    await toCards(host);
    expect(active()).toBe(memberCell(84));
    expectBelowLine(84, distance);

    await toTable(host);
    expectBelowLine(84, distance);
  });

  it('keeps the row in view when the active one is far above', async () => {
    const host = await setUpTable();
    focusInPlace(memberCell(2));
    await scrollTo(100 * 2.5 * REM);
    const first = firstInView();
    await toCards(host);
    expect(firstInView()).toBe(first);
    expect(active()).toBe(memberCell(2));
  });

  it('keeps the row in view when larger text causes the switch', async () => {
    const host = await setUpTable();
    gridElement().parentElement!.style.width = `${TABLE_WIDTH * REM}px`;
    await scrollTo(80 * 2.5 * REM);
    const first = firstInView();

    document.documentElement.style.fontSize = '200%';
    await measured();
    await measured();
    const layout = layoutOf(host)();
    const shown = firstInView();
    document.documentElement.style.removeProperty('font-size');
    expect(layout).toBe('cards');
    expect(shown).toBe(first);
  });

  it('keeps the active row in view when the grid gets lower too, as on a rotation', async () => {
    const host = await setUpTable();
    await scrollTo(80 * 2.5 * REM);
    memberCell(89).focus();
    await measured();
    host.height.set(12);
    await toCards(host);

    const box = gridElement().getBoundingClientRect();
    expect(active()).toBe(memberCell(89));
    expect(topOf(89)).toBeGreaterThanOrEqual(line() - 1);
    expect(topOf(89)).toBeLessThan(box.bottom - 2 * REM);
  });

  it('keeps the active card in view as a row of a lower table', async () => {
    const host = await setUpCards((h) => {
      h.width.set(NARROW);
      h.rows.set(members(200));
    });
    memberCell(4).focus();
    await measured();
    expect(topOf(4) - line()).toBeGreaterThan(12 * REM);
    host.height.set(12);
    await toTable(host);

    const row = memberCell(4).getBoundingClientRect();
    expect(active().parentElement).toBe(memberCell(4).parentElement);
    expect(row.top).toBeGreaterThanOrEqual(line() - 1);
    expect(row.bottom).toBeLessThanOrEqual(gridElement().getBoundingClientRect().bottom + 1);
  });

  it('keeps the active row above the pinned card, taller than its row', async () => {
    const host = await setUpTable((h) => {
      h.bottom.set([{ id: 1000, name: 'Total', role: 'Sum', notes: 'pinned words '.repeat(20) }]);
    });
    await scrollTo(80 * 2.5 * REM);
    memberCell(88).focus();
    await measured();

    await toCards(host);
    const pinned = gridElement().querySelector('.pinned-rows.bottom')!.getBoundingClientRect();
    expect(pinned.height).toBeGreaterThan(5 * REM);
    expect(active()).toBe(memberCell(88));
    expect(topOf(88)).toBeLessThanOrEqual(pinned.top - 3 * REM + 1);
  });

  it('shows the active cell of a table wider than the grid', async () => {
    const host = await setUpTable((h) => h.widths.set({ role: 80 }));
    memberCell(1).parentElement!.querySelector<HTMLElement>('[data-col="1"]')!.focus();
    await toCards(host);
    await toTable(host);

    const cell = active().getBoundingClientRect();
    expect(active().dataset['col']).toBe('1');
    expect(cell.left).toBeLessThan(gridElement().getBoundingClientRect().right - REM);
    expect(gridElement().scrollLeft).toBeGreaterThan(0);
  });

  it('shows a card scrolled past the top as a row under the header, not hidden by it', async () => {
    const host = await setUpCards((h) => {
      h.width.set(NARROW);
      h.rows.set(members(200));
    });
    await scrollTo(400 * REM);
    await scrollTo(gridElement().scrollTop + topOf(firstInView()) - line() + 20);
    const first = firstInView();
    expect(topOf(first)).toBeLessThan(line());

    await toTable(host);
    expectBelowLine(first, 0);
  });

  it('keeps the last row in view from the end of the table', async () => {
    const host = await setUpTable();
    memberCell(0).focus();
    await press('{Control>}{End}{/Control}');
    await measured();

    await toCards(host);
    expect(active()).toBe(memberCell(199));
    const box = gridElement().getBoundingClientRect();
    expect(topOf(199)).toBeLessThan(box.bottom);
    expect(memberCell(199).getBoundingClientRect().bottom).toBeGreaterThan(box.top);
  });

  it('corrects the scroll of the page once in a grid that grows with its rows', async () => {
    const host = await setUpTable((h) => {
      h.growWithRows.set(true);
      h.boxHeight.set(30);
      h.rows.set(members(60));
      h.top.set([{ id: 1000, name: 'Target', role: '', notes: '' }]);
    });
    const box = gridElement().parentElement!;
    box.scrollTop = 20 * 2.5 * REM + 7;
    memberCell(24).focus({ preventScroll: true });
    await measured();
    const before = topOf(24);

    await toCards(host);
    expect(topOf(24)).toBeCloseTo(before, 0);
    await toTable(host);
    expect(topOf(24)).toBeCloseTo(before, 0);
  });

  it('keeps the row in view of a page scrolled away from the active row', async () => {
    const host = await setUpTable((h) => {
      h.growWithRows.set(true);
      h.boxHeight.set(30);
      h.rows.set(members(60));
    });
    memberCell(50).focus({ preventScroll: true });
    const box = gridElement().parentElement!;
    // Row 10 starts a little above the top of the box.
    box.scrollTop = topOf(10) - box.getBoundingClientRect().top + 6;
    await measured();

    await toCards(host);
    expect(topOf(10)).toBeCloseTo(box.getBoundingClientRect().top, 0);
    expect(active()).toBe(memberCell(50));
  });

  it('keeps the active row of a page whose rows arrived late', async () => {
    const host = await setUpTable((h) => {
      h.growWithRows.set(true);
      h.boxHeight.set(30);
      h.rows.set([]);
    });
    host.rows.set(members(60));
    await measured();
    gridElement().parentElement!.scrollTop = 20 * 2.5 * REM;
    memberCell(26).focus({ preventScroll: true });
    await measured();
    const before = topOf(26);

    await toCards(host);
    expect(topOf(26)).toBeCloseTo(before, 0);
  });

  it('finds a box that only the cards make scroll', async () => {
    const host = await setUpTable((h) => {
      h.growWithRows.set(true);
      h.boxHeight.set(30);
      h.rows.set(members(8));
    });
    memberCell(6).focus();
    await measured();
    const before = topOf(6);
    await toCards(host);
    expect(gridElement().parentElement!.scrollTop).toBeGreaterThan(0);
    expect(topOf(6)).toBeCloseTo(before, 0);
  });
});

describe('WjGrid cards: focus and the header on a switch (#328, D12)', () => {
  it('leaves focus outside the grid where it is', async () => {
    const host = await setUpTable();
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    await toCards(host);
    await toTable(host);
    expect(active()).toBe(outside);
    outside.remove();
  });

  it('moves focus from a header to the card in view', async () => {
    const host = await setUpTable();
    headerCell('Name').focus();
    await scrollTo(80 * 2.5 * REM);
    const first = firstInView();
    await toCards(host);
    expect(active()).toBe(memberCell(first));
  });

  it('moves focus from a group header to the card in view', async () => {
    const host = await setUpTable((h) => {
      h.groups.set([{ id: 'who', header: 'Who' }]);
      h.columns.update((list) =>
        list.map((column) => (column.id === 'notes' ? column : { ...column, columnGroup: 'who' })),
      );
    });
    groupCell('Who').focus();
    await toCards(host);
    expect(active()).toBe(memberCell(0));
  });

  it('closes the header menu, and focus goes to the card in view', async () => {
    const host = await setUpTable();
    await userEvent.click(headerCell('Role').querySelector('.menu-glyph')!);
    await measured();
    expect(gridElement().querySelector('wj-grid-menu')).not.toBeNull();
    await toCards(host);
    expect(gridElement().querySelector('wj-grid-menu')).toBeNull();
    expect(active()).toBe(memberCell(0));
  });

  it('closes the menu of a group, and keeps its column for the table', async () => {
    const host = await setUpTable((h) => {
      h.groups.set([{ id: 'who', header: 'Who' }]);
      h.columns.update((list) =>
        list.map((column) => (column.id === 'notes' ? column : { ...column, columnGroup: 'who' })),
      );
    });
    groupCell('Who').focus();
    await press('{Shift>}{F10}{/Shift}');
    await measured();
    expect(gridElement().querySelector('wj-grid-menu')).not.toBeNull();

    await toCards(host);
    expect(gridElement().querySelector('wj-grid-menu')).toBeNull();
    expect(active()).toBe(memberCell(0));
    await toTable(host);
    expect(active().dataset['col']).toBe('0');
  });

  it('cancels a resize in progress', async () => {
    const host = await setUpTable();
    headerCell('Role').focus();
    await press('{Control>}{Enter}{/Control}{ArrowRight}');
    expect(inResizeMode()).toBe(true);
    await toCards(host);
    expect(host.widths()).toEqual({});
    await toTable(host);
    expect(inResizeMode()).toBe(false);
  });

  it('leaves interaction mode, on the same row', async () => {
    const host = await setUpCards((h) => h.withTemplate.set(true));
    memberCell(1).querySelector<HTMLElement>('.first')!.focus();
    await measured();
    await toTable(host);
    expect(active().parentElement!.classList).toContain('member-1');
    await press('{ArrowDown}');
    expect(active().parentElement!.classList).toContain('member-2');
  });

  it('keeps a value the template saved as it was typed', async () => {
    const host = await setUpCards((h) => h.withTemplate.set(true));
    await userEvent.fill(memberCell(1).querySelector('.second')!, 'half');
    await toTable(host);
    await toCards(host);
    expect(memberCell(1).querySelector<HTMLInputElement>('.second')!.value).toBe('half');
  });

  it('changes no column model', async () => {
    const host = await setUpTable((h) => {
      h.widths.set({ role: 12 });
      h.order.set(['notes', 'role', 'name']);
      h.visibility.set({ notes: true });
      h.pinning.set({ role: 'start' });
      h.openGroups.set({ who: true });
    });
    const models = () => [
      host.widths(),
      host.order(),
      host.visibility(),
      host.pinning(),
      host.openGroups(),
    ];
    const before = models();
    await toCards(host);
    await toTable(host);
    expect(models()).toEqual(before);
  });
});

describe('WjGrid cards: the column chooser (#328, D5, D12)', () => {
  /** Opens the chooser from the Role header's menu. */
  async function openChooser(): Promise<void> {
    await userEvent.click(headerCell('Role').querySelector('.menu-glyph')!);
    await measured();
    await userEvent.click(item('Columns…'));
    await measured();
  }

  const dialog = () => gridElement().querySelector<HTMLDialogElement>('dialog');

  it('stays open through a switch, then gives focus to the card in view', async () => {
    const host = await setUpTable();
    await openChooser();
    await toCards(host);
    expect(dialog()?.open).toBe(true);
    await userEvent.click(chooserButton('Done'));
    await measured();
    expect(active()).toBe(memberCell(0));
  });

  it('gives focus to the state cell when the cards are gone', async () => {
    const host = await setUpTable();
    await openChooser();
    host.rows.set([]);
    await toCards(host);
    await userEvent.click(chooserButton('Done'));
    await measured();
    expect(active()).toBe(stateCell());
  });

  it('says a column has no space only in the table', async () => {
    const host = await setUpTable((h) => h.width.set(45));
    await openChooser();
    expect(dialog()!.textContent).toContain('not enough space');
    await toCards(host);
    expect(dialog()!.textContent).not.toContain('not enough space');
    expect(findMemberCell(0)!.textContent).toContain('Notes');
    expect(cards().length).toBeGreaterThan(0);
  });
});

/* A pinned card as tall as a low grid, over rows of the base height (#605, D8). */
describe('WjGrid cards: a switch where the top block no longer sticks (#605)', () => {
  const PINNED = { id: 1000, name: 'Target', role: 'Goal', notes: 'pinned words '.repeat(30) };

  function lowTable(configure: (host: CardsHost) => void = () => undefined) {
    return setUpTable((h) => {
      h.height.set(14);
      h.top.set([PINNED]);
      configure(h);
    });
  }

  it('keeps the first row in view, to the cards and back', async () => {
    const host = await lowTable();
    expect(isUnstuck()).toBe(false);
    await scrollTo(80 * 2.5 * REM);
    const first = firstInView();

    // More than once: a pixel lost on each switch would add up.
    for (let i = 0; i < 3; i++) {
      await toCards(host);
      expect(isUnstuck()).toBe(true);
      expect(firstInView()).toBe(first);
      expect(Math.abs(topOf(first) - line())).toBeLessThan(1);

      await toTable(host);
      expect(isUnstuck()).toBe(false);
      expect(firstInView()).toBe(first);
      expect(Math.abs(topOf(first) - line())).toBeLessThan(1);
    }
  });

  it('keeps the active card in view', async () => {
    const host = await lowTable();
    await scrollTo(80 * 2.5 * REM);
    memberCell(81).focus();
    await measured();

    await toCards(host);
    expect(active()).toBe(memberCell(81));
    expect(topOf(81)).toBeGreaterThanOrEqual(line() - 1);
    expect(topOf(81)).toBeLessThan(gridElement().getBoundingClientRect().bottom);
  });

  it('moves focus from a header to the first pinned card when no row is in view', async () => {
    const host = await lowTable((h) => {
      h.height.set(10);
      h.top.set([
        PINNED,
        { ...PINNED, id: 1001 },
        { ...PINNED, id: 1002 },
        { ...PINNED, id: 1003 },
      ]);
    });
    expect(isUnstuck()).toBe(true);
    expect(topOf(0)).toBeGreaterThan(gridElement().getBoundingClientRect().bottom);
    headerCell('Name').focus();

    await toCards(host);
    expect(active()).toBe(memberCell(PINNED.id));
    expect(gridElement().scrollTop).toBe(0);
  });

  it('stays at the start, with the pinned card in view', async () => {
    const host = await lowTable();
    await toCards(host);
    expect(isUnstuck()).toBe(true);
    expect(gridElement().scrollTop).toBe(0);

    await toTable(host);
    expect(gridElement().scrollTop).toBe(0);
  });

  it('shows the focused pinned card, not the row in view', async () => {
    const host = await lowTable();
    memberCell(PINNED.id).focus();
    await scrollTo(80 * 2.5 * REM);

    await toCards(host);
    const card = memberCell(PINNED.id).getBoundingClientRect();
    const box = gridElement().getBoundingClientRect();
    expect(active()).toBe(memberCell(PINNED.id));
    expect(card.bottom).toBeGreaterThan(box.top + REM);
    expect(card.top).toBeLessThan(box.bottom - REM);
  });

  it.each([
    ['their measured heights', undefined],
    ['their least heights', () => 14],
  ])('opens as cards at its start when %s fill the grid', async (_, minHeight) => {
    await setUpCards((h) => {
      h.rows.set(members(50));
      h.top.set([PINNED]);
      h.height.set(10);
      h.rowMinHeight.set(minHeight && ((row) => (row.id === PINNED.id ? minHeight() : 3)));
    });
    expect(isUnstuck()).toBe(true);
    expect(gridElement().scrollTop).toBe(0);
  });

  it('is where it was when a hidden grid is shown again', async () => {
    const host = await setUpCards((h) => {
      h.rows.set(members(50));
      h.top.set([PINNED]);
      h.height.set(10);
    });
    await scrollTo(1500);
    const first = firstInView();
    const top = gridElement().scrollTop;

    host.hidden.set(true);
    await measured();
    host.hidden.set(false);
    await measured();
    // Chromium may restore the position or start again; the grid must not add the block to it.
    expect([0, top]).toContain(Math.round(gridElement().scrollTop));
    if (gridElement().scrollTop > 0) {
      expect(firstInView()).toBe(first);
    }
  });
});
