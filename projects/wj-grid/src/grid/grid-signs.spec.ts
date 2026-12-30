import { server } from 'vitest/browser';
import type { IconName } from '../core/logic/icon-paths';
import { forceColors } from './testing/forced-colors';
import { frames, gridElement, groupCell, headerCell, settle } from './testing/grid-dom';
import { iconIn } from './testing/icons';
import { type SignsHost, showSigns } from './testing/signs-host';
import { finishTransitions } from './testing/transitions';

/* The signs of the grid's own controls come from its icons (#856, D2 to D5). */

/** The first group of rows. */
const LONG = '[["kind","Long"]]';

const find = (selector: string): HTMLElement => gridElement().querySelector<HTMLElement>(selector)!;

function sortSign(header: string): HTMLElement {
  return headerCell(header).querySelector<HTMLElement>('.sort-indicator')!;
}

/** Where the chevron of `toggle` points, by its mirror and its turn. */
function pointsTo(toggle: Element): string {
  finishTransitions();
  const icon = toggle.querySelector('wj-grid-icon')!;
  expect(iconIn(toggle)).toBe('chevron-right');
  const isMirrored = getComputedStyle(icon.querySelector('svg')!).scale === '-1 1';
  const turn = Number.parseFloat(getComputedStyle(icon).rotate) || 0;
  const degrees = ((isMirrored ? 180 : 0) + turn + 360) % 360;
  return { 0: 'right', 90: 'down', 180: 'left', 270: 'up' }[degrees] ?? `${degrees}`;
}

describe('the signs of the headers (#856, D2, D3)', () => {
  it('has a shape of its own for each state of the sort', async () => {
    const host = await showSigns((h) => h.sort.set([{ columnId: 'name', direction: 'asc' }]));
    expect(iconIn(sortSign('Name'))).toBe('arrow-up');
    expect(iconIn(sortSign('Kind'))).toBe('unsorted');

    host.sort.set([{ columnId: 'name', direction: 'desc' }]);
    await settle();
    expect(iconIn(sortSign('Name'))).toBe('arrow-down');
  });

  it('shows the filter and the menu, in the colour of the element around them', async () => {
    await showSigns((h) =>
      h.filters.set({ name: { conditions: [{ operator: 'contains', value: 'e' }] } }),
    );
    expect(iconIn(headerCell('Name').querySelector('.filter-mark')!)).toBe('filter');
    expect(headerCell('Kind').querySelector('.filter-mark')).toBeNull();
    expect(iconIn(headerCell('Name').querySelector('.menu-glyph')!)).toBe('more');
    expect(iconIn(groupCell('Size').querySelector('.menu-glyph')!)).toBe('more');
    expect(getComputedStyle(find('.filter-mark')).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });

  it.each(['.sort-indicator', '.filter-mark', '.menu-glyph'])(
    'has %s level with the text of its header',
    async (selector) => {
      await showSigns((h) =>
        h.filters.set({ name: { conditions: [{ operator: 'contains', value: 'e' }] } }),
      );
      const middleOf = (part: string): number => {
        const { top, height } = headerCell('Name').querySelector(part)!.getBoundingClientRect();
        return top + height / 2;
      };
      expect(Math.abs(middleOf(selector) - middleOf('.header-text'))).toBeLessThanOrEqual(1);
    },
  );

  it('keeps the room that a column fits to', async () => {
    const host = await showSigns((h) => {
      h.sort.set([{ columnId: 'name', direction: 'asc' }]);
      h.filters.set({ name: { conditions: [{ operator: 'contains', value: 'e' }] } });
    });
    expect(sortSign('Name').getBoundingClientRect().width).toBe(20);
    const mark = find('.filter-mark').getBoundingClientRect();
    expect([mark.width, mark.height]).toEqual([12, 12]);

    const fitted = async (): Promise<number> => {
      headerCell('Name')
        .querySelector('.resize-handle')!
        .dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
      await settle();
      return host.widths()['name'];
    };
    const width = await fitted();
    host.widths.set({});
    await settle();
    headerCell('Name')
      .querySelectorAll<HTMLElement>('wj-grid-icon')
      .forEach((icon) => (icon.style.display = 'none'));
    expect(await fitted()).toBe(width);
  });

  it('keeps the sign and the number of a second key apart, in their room', async () => {
    await showSigns((h) =>
      h.sort.set([
        { columnId: 'kind', direction: 'asc' },
        { columnId: 'name', direction: 'desc' },
      ]),
    );
    const room = sortSign('Name');
    // The widest digits of the usual fonts, on Windows and on Linux.
    room.style.fontFamily = "Verdana, 'DejaVu Sans', sans-serif";
    expect(room.dataset['sortPosition']).toBe('2');
    expect(room.scrollWidth).toBeLessThanOrEqual(room.clientWidth);
    const sign = room.querySelector('path')!.getBoundingClientRect();
    // The number starts after 8px of icon and 2px of gap. Some engines measure the stroke too,
    // which is half a pixel wider than the icon on each side.
    const start = room.getBoundingClientRect().left;
    expect(sign.right).toBeLessThan(start + 10);
    expect(sign.left).toBeGreaterThan(start - 1);
  });
});

describe('the chevrons (#856, D4)', () => {
  const KINDS: readonly {
    name: string;
    toggle: string;
    show: ReturnType<SignsHost['show']>;
    row: string;
  }[] = [
    { name: 'a group of rows', toggle: '.row-group-toggle', show: 'groups', row: LONG },
    { name: 'a row of a tree', toggle: '[data-wj-grid-tree-toggle]', show: 'tree', row: '1' },
    { name: 'a detail', toggle: '[data-wj-grid-detail-toggle]', show: 'details', row: '1' },
  ];

  describe.each(KINDS)('of $name', ({ toggle, show, row }) => {
    it.each([
      ['ltr', 'right'],
      ['rtl', 'left'],
    ] as const)('points to the end of the line, and down when open: %s', async (dir, end) => {
      const host = await showSigns((h) => {
        h.dir.set(dir);
        h.show.set(show);
        h.openRows.set({ [row]: false });
      });
      expect(pointsTo(find(toggle))).toBe(end);
      host.openRows.set({ [row]: true });
      await settle();
      expect(pointsTo(find(toggle))).toBe('down');
    });

    it('keeps the size of what is pressed', async () => {
      await showSigns((h) => h.show.set(show));
      const { width, height } = find(toggle).getBoundingClientRect();
      const side = show === 'groups' ? 20 : 24;
      expect([width, height]).toEqual([side, side]);
    });
  });

  it.each([
    ['ltr', 'right', 'left'],
    ['rtl', 'left', 'right'],
  ] as const)('of a column group points where it goes: %s', async (dir, closed, open) => {
    const host = await showSigns((h) => h.dir.set(dir));
    const toggle = groupCell('Size').querySelector('.group-toggle')!;
    expect(pointsTo(toggle)).toBe(closed);
    const { width, height } = toggle.getBoundingClientRect();
    expect([width, height]).toEqual([24, 20]);

    host.openColumnGroups.set({ size: true });
    await settle();
    expect(pointsTo(toggle)).toBe(open);
  });

  it('is in the middle of its button', async () => {
    const host = await showSigns();
    const middles = (selector: string): void => {
      const toggle = find(selector).getBoundingClientRect();
      const icon = find(`${selector} wj-grid-icon`).getBoundingClientRect();
      expect(icon.left + icon.width / 2).toBeCloseTo(toggle.left + toggle.width / 2, 0);
      expect(icon.top + icon.height / 2).toBeCloseTo(toggle.top + toggle.height / 2, 0);
    };
    middles('.group-toggle');
    middles('.row-group-toggle');
    middles('.menu-glyph');
    host.show.set('tree');
    await settle();
    middles('.tree-toggle');
  });

  it('leaves the name of a group level with that of the copy that stays in view', async () => {
    await showSigns((h) => {
      h.height.set(13);
      h.openRows.set({ [LONG]: true });
    });
    const place = (row: HTMLElement): number[] => {
      const name = row.querySelector('.group-name')!.getBoundingClientRect();
      const { left, top } = row.getBoundingClientRect();
      return [Math.round(name.left - left), Math.round(name.top - top)];
    };
    const inRow = place(find('.sizer .row-group'));
    gridElement().scrollTop = 30;
    await frames(2);
    await settle();
    expect(place(find('.stuck-groups > .row'))).toEqual(inRow);
  });

  it('turns softly', async () => {
    await showSigns();
    const { transitionProperty, transitionDuration } = getComputedStyle(
      find('.row-group-toggle wj-grid-icon'),
    );
    expect([transitionProperty, transitionDuration]).toEqual(['rotate', '0.12s']);
  });
});

describe('the handle of a row (#856, D2)', () => {
  it('has the dots of the set, in its middle', async () => {
    await showSigns((h) => h.show.set('tree'));
    const handle = find('.row-handle');
    expect(iconIn(handle)).toBe('grip');
    const icon = handle.querySelector('wj-grid-icon')!.getBoundingClientRect();
    const { left, width } = handle.getBoundingClientRect();
    expect(icon.left + icon.width / 2).toBeCloseTo(left + width / 2, 0);
  });

  it('is pale when it cannot move', async () => {
    await showSigns((h) => {
      h.show.set('tree');
      h.sort.set([{ columnId: 'name', direction: 'asc' }]);
    });
    const handle = find('.row-handle');
    expect(handle.getAttribute('aria-disabled')).toBe('true');
    expect(getComputedStyle(handle.querySelector('wj-grid-icon')!).opacity).toBe('0.38');
  });
});

// Only Chromium lets a test ask for forced colours.
describe.skipIf(server.browser !== 'chromium')('the signs in forced colours (#856)', () => {
  function systemColor(name: string): string {
    const probe = document.createElement('span');
    probe.style.color = name;
    document.body.append(probe);
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }

  it.each<[string, IconName, string]>([
    ['.sort-indicator', 'unsorted', 'CanvasText'],
    ['.filter-mark', 'filter', 'CanvasText'],
    ['.menu-glyph', 'more', 'ButtonText'],
    ['.row-group-toggle', 'chevron-right', 'CanvasText'],
    ['.group-toggle', 'chevron-right', 'CanvasText'],
  ])('draws %s in a colour of the system', async (selector, icon, color) => {
    await forceColors();
    await showSigns((h) =>
      h.filters.set({ name: { conditions: [{ operator: 'contains', value: 'e' }] } }),
    );
    const element = selector === '.menu-glyph' ? headerCell('Kind') : gridElement();
    const sign = element.querySelector(selector)!;
    expect(iconIn(sign)).toBe(icon);
    expect(getComputedStyle(sign.querySelector('path')!).stroke).toBe(systemColor(color));
  });

  it('does not turn the chevrons softly', async () => {
    await forceColors();
    await showSigns();
    const { transitionDuration } = getComputedStyle(find('.row-group-toggle wj-grid-icon'));
    expect(transitionDuration).toBe('0s');
  });
});
