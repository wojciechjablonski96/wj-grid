import { description, gridElement, headers, announcement, settle } from './testing/grid-dom';
import {
  PHONE_WIDTH,
  REM,
  TABLE_WIDTH,
  cards,
  heightOf,
  layoutOf,
  measured,
  memberCell,
  members,
  setUpCards,
  stateCell,
} from './testing/cards-host';

/*
 * The card layout in a real browser (#328): when the grid shows cards, what a card shows, what
 * assistive technology reads and how tall the cards are. Focus and keys are in
 * wj-grid-cards-focus.spec.ts, the switch from a table and back in wj-grid-cards-switch.spec.ts.
 */

function table(): HTMLElement {
  return gridElement().querySelector<HTMLElement>('[role=grid]')!;
}

/** The text of an element with its white space collapsed. */
function textOf(element: Element): string {
  return element.textContent!.replace(/\s+/g, ' ').trim();
}

describe('WjGrid cards: the layout (#328, D1, D2)', () => {
  it('shows cards below cardBelow, and a table from it on', async () => {
    const host = await setUpCards();
    expect(layoutOf(host)()).toBe('cards');
    expect(cards()).toHaveLength(4);
    expect(headers()).toEqual([]);

    host.width.set(40);
    await measured();
    expect(layoutOf(host)()).toBe('table');
    expect(cards()).toEqual([]);
    expect(headers()).toEqual(['Role', 'Name']);
  });

  it('is always a table without cardBelow, or with one that is no width', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const host = await setUpCards((h) => h.cardBelow.set(undefined));
    expect(layoutOf(host)()).toBe('table');

    host.cardBelow.set(Number.NaN);
    await measured();
    expect(layoutOf(host)()).toBe('table');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('cardBelow'));
    warn.mockRestore();
  });

  it('follows a new cardBelow', async () => {
    const host = await setUpCards((h) => h.width.set(TABLE_WIDTH));
    expect(cards()).toEqual([]);
    host.cardBelow.set(1000);
    await measured();
    expect(cards()).toHaveLength(4);
  });

  it('keeps the layout while the grid is hidden', async () => {
    const host = await setUpCards();
    host.hidden.set(true);
    await measured();
    expect(layoutOf(host)()).toBe('cards');
    host.hidden.set(false);
    await measured();
    expect(cards()).toHaveLength(4);
  });

  it('does not flip when its own scroll bar comes or goes', async () => {
    const host = await setUpCards((h) => h.width.set(40.5));
    expect(layoutOf(host)()).toBe('table');
    host.rows.set(members(100));
    await measured();
    expect(layoutOf(host)()).toBe('table');
  });

  it.each(['cards add a scroll bar', 'the table drops one'])(
    'switches once when %s',
    async (way) => {
      const toCards = way.startsWith('cards');
      // The box scrolls with six cards and not with six rows.
      const host = await setUpCards((h) => {
        h.growWithRows.set(true);
        h.rows.set(members(6));
        h.boxHeight.set(22);
        h.width.set(toCards ? 41 : 39);
      });
      const layout = layoutOf(host);
      const seen: string[] = [];
      host.width.set(toCards ? 39.5 : 40.5);
      for (let i = 0; i < 4; i++) {
        await settle();
        seen.push(layout());
      }
      expect(new Set(seen)).toEqual(new Set([toCards ? 'cards' : 'table']));
    },
  );
});

describe('WjGrid cards: what a card shows (#328, D4, D5)', () => {
  it('shows the row header as the title and the other columns as names and values', async () => {
    await setUpCards();
    const card = memberCell(1);
    expect(textOf(card.querySelector('.card-title')!)).toBe('M1');
    expect(Array.from(card.querySelectorAll('.card-fact'), textOf)).toEqual([
      'Role Role 1',
      // Hidden by `hideBelow` in a table this narrow.
      'Notes short',
    ]);
  });

  it('leaves out a column the user hid', async () => {
    await setUpCards((h) => h.visibility.set({ notes: false }));
    expect(memberCell(1).textContent).not.toContain('Notes');
  });

  it("draws the app's template with the context of the row", async () => {
    await setUpCards((h) => {
      h.withTemplate.set(true);
      h.top.set([{ id: -1, name: 'Target', role: 'All', notes: '' }]);
      h.bottom.set([{ id: -2, name: 'Total', role: 'Sum', notes: '' }]);
    });
    const context = (id: number) => textOf(memberCell(id).querySelector('.context')!);
    expect(memberCell(1).querySelector('strong')!.textContent).toBe('M1');
    expect([context(-1), context(1), context(-2)]).toEqual([
      'top:All:3',
      'data:Role 1:3',
      'bottom:Sum:3',
    ]);
  });

  it('adds the next batch of cards with a load-more paginator', async () => {
    const host = await setUpCards((h) => {
      h.rows.set(members(12));
      h.paginated.set(true);
    });
    expect(cards()).toHaveLength(5);
    host.pageSize.set(10);
    await measured();
    expect(table().getAttribute('aria-rowcount')).toBe('10');
    expect(layoutOf(host)()).toBe('cards');
  });

  it('puts the app classes on the row of each card', async () => {
    await setUpCards();
    expect(memberCell(2).parentElement!.classList).toContain('member-2');
  });

  it('never scrolls sideways on a phone, and cuts no text', async () => {
    await setUpCards((h) => h.widths.set({ role: 50 }));
    const grid = gridElement();
    expect(grid.getBoundingClientRect().width).toBe(PHONE_WIDTH * REM);
    expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth);
    for (const card of cards()) {
      expect(card.scrollHeight).toBeLessThanOrEqual(card.clientHeight);
    }
  });

  it('renders one cell per card, whatever the number of columns (D14)', async () => {
    await setUpCards((h) => {
      h.withTemplate.set(true);
      h.columns.set(Array.from({ length: 200 }, (_, id) => ({ id: `c${id}`, header: `C${id}` })));
    });
    expect(gridElement().querySelectorAll('[role=gridcell], [role=rowheader]')).toHaveLength(4);
  });
});

describe('WjGrid cards: roles and names (#328, D3, D7, D8)', () => {
  it('is a grid of one column, each card a row with its number', async () => {
    await setUpCards((h) => h.bottom.set([{ id: -2, name: 'Total', role: '', notes: '' }]));
    expect(table().getAttribute('aria-colcount')).toBe('1');
    expect(table().getAttribute('aria-rowcount')).toBe('5');
    expect(
      cards().map((card) => [
        card.getAttribute('role'),
        card.getAttribute('aria-colindex'),
        card.dataset['col'],
        card.parentElement!.getAttribute('aria-rowindex'),
      ]),
    ).toEqual(['1', '2', '3', '4', '5'].map((row) => ['gridcell', '1', '0', row]));
  });

  it('describes the grid by its sort, and announces no sort the app made', async () => {
    const host = await setUpCards();
    expect(description(table())).toBe('Not sorted');
    host.sort.set([{ columnId: 'role', direction: 'asc' }]);
    await measured();
    expect(description(table())).toBe('Sorted by Role, ascending');
    expect(announcement()).toBe('');

    host.width.set(TABLE_WIDTH);
    await measured();
    expect(table().hasAttribute('aria-describedby')).toBe(false);
  });

  it('describes no sort when no column sorts', async () => {
    await setUpCards((h) =>
      h.columns.update((list) => list.map((c) => ({ ...c, sortable: false }))),
    );
    expect(table().hasAttribute('aria-describedby')).toBe(false);
  });

  it.each([
    ['empty', 'No rows', 0],
    ['loading', 'Loading', -1],
    ['error', 'Could not load the rows', -1],
  ] as const)('shows one named row while %s', async (state, name, tabIndex) => {
    await setUpCards((h) => {
      h.rows.set([]);
      h.loading.set(state === 'loading');
      h.error.set(state === 'error');
    });
    const cell = stateCell()!;
    expect(cell.getAttribute('role')).toBe('gridcell');
    expect(cell.getAttribute('aria-label')).toBe(name);
    expect(cell.tabIndex).toBe(tabIndex);
    expect(cell.parentElement!.getAttribute('role')).toBe('row');
    expect(cell.parentElement!.getAttribute('aria-rowindex')).toBe('1');
    expect(heightOf(cell.parentElement!)).toBeGreaterThanOrEqual(3);
    expect(table().getAttribute('aria-rowcount')).toBe('1');
    expect(cards()).toEqual([]);
  });
});

describe('WjGrid cards: heights (#328, D6)', () => {
  /** The height the grid gives to all the cards, in rem. */
  const total = () => heightOf(gridElement().querySelector('.sizer')!);
  const oneFact = [{ id: 'name', header: 'Name', field: 'name' as const }];

  it.each([
    ['compact', 3],
    ['comfortable', 3],
    ['spacious', 3.5],
  ] as const)('makes a %s card at least %s rem tall', async (density, least) => {
    await setUpCards((h) => {
      h.columns.set(oneFact);
      h.density.set(density);
    });
    expect(heightOf(memberCell(1).parentElement!)).toBeCloseTo(least, 2);
  });

  it('raises the least height by rowMinHeight, and grows with the text', async () => {
    await setUpCards((h) => h.rowMinHeight.set((row) => (row.id === 1 ? 20 : 1)));
    expect(heightOf(memberCell(1).parentElement!)).toBeCloseTo(20, 2);
    expect(heightOf(memberCell(0))).toBeGreaterThan(heightOf(memberCell(2)));
  });

  it('estimates the cards out of view from the measured ones, within 25 %', async () => {
    const host = await setUpCards((h) => h.rows.set(members(60)));
    const estimated = total();
    host.growWithRows.set(true);
    await measured();
    const real = total();
    expect(Math.abs(estimated - real) / real).toBeLessThan(0.25);
  });

  it('measures again in another density', async () => {
    const host = await setUpCards();
    host.density.set('compact');
    await measured();
    const sum = cards().reduce((height, card) => height + heightOf(card.parentElement!), 0);
    expect(total()).toBeCloseTo(sum, 1);
  });

  it('keeps its place when a refresh replaces every key', async () => {
    const host = await setUpCards((h) => h.rows.set(members(1000)));
    const grid = gridElement();
    grid.scrollTop = 500 * 8 * REM;
    await measured();
    const firstIndex = () => {
      const top = grid.getBoundingClientRect().top;
      const first = cards().find((card) => card.getBoundingClientRect().bottom > top + 1)!;
      return Number(first.dataset['row']);
    };
    const before = firstIndex();
    host.rows.set(members(1000, 5000));
    await measured();
    expect(Math.abs(firstIndex() - before)).toBeLessThanOrEqual(1);
  });
});

describe('WjGrid cards: the font size (#328, D13)', () => {
  const root = document.documentElement;
  afterEach(() => root.style.removeProperty('font-size'));

  it('measures the cards again at 200 %, cutting nothing', async () => {
    await setUpCards();
    root.style.fontSize = '200%';
    await measured();
    await measured();

    const rows = cards().map((card) => card.parentElement!);
    for (const card of cards()) {
      expect(card.scrollHeight).toBeLessThanOrEqual(card.clientHeight);
    }
    const px = rows.reduce((height, row) => height + row.getBoundingClientRect().height, 0);
    const sizer = gridElement().querySelector('.sizer')!;
    expect(sizer.getBoundingClientRect().height).toBeCloseTo(px, 0);
  });

  it('lets pinned cards scroll at 200 % when no card would fit beside them (D6)', async () => {
    await setUpCards((h) => {
      h.rows.set(members(20));
      h.bottom.set([{ id: -2, name: 'Total', role: 'Sum', notes: '4' }]);
      h.height.set(10);
      h.rowMinHeight.set((row) => (row.id === -2 ? 6 : 3));
    });
    const unstuck = () => gridElement().classList.contains('bottom-unstuck');
    expect(unstuck()).toBe(false);

    gridElement().style.height = `${10 * REM}px`;
    root.style.fontSize = '200%';
    await measured();
    expect(unstuck()).toBe(true);
  });

  it('turns into cards when larger text makes the grid too narrow', async () => {
    const host = await setUpCards((h) => h.width.set(TABLE_WIDTH));
    gridElement().parentElement!.style.width = `${TABLE_WIDTH * REM}px`;
    root.style.fontSize = '200%';
    await measured();
    expect(layoutOf(host)()).toBe('cards');
  });
});
