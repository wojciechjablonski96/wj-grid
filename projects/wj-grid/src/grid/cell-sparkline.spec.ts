import axe from 'axe-core';
import { server, userEvent } from 'vitest/browser';
import { clipboardEvent } from './testing/clipboard';
import { behind, contrast } from './testing/contrast';
import { forceColors } from './testing/forced-colors';
import { cell, gridElement, settle } from './testing/grid-dom';
import {
  COFFEE,
  NAME,
  PRODUCTS,
  SALES,
  type SparklineHost,
  TEA,
  showSparklines,
} from './testing/sparkline-host';

/* Small charts in the cells of a grid (#890). By themselves: `features/sparkline`. */

const texts = (): string[] =>
  [...gridElement().querySelectorAll<HTMLElement>('.tooltip:popover-open > *')].map(
    (line) => line.innerText,
  );

const drawingIn = (row: number) => cell(row, SALES).querySelector('wj-grid-sparkline')!;

async function goTo(row: number, column = SALES): Promise<void> {
  cell(row, column).focus();
  await settle();
}

describe('the words of a small chart in the tooltip (#890, D6)', () => {
  it('show with the focus, and not without a number', async () => {
    await showSparklines();
    await goTo(2);
    expect(texts()).toEqual([TEA]);
    await goTo(3);
    expect(texts()).toEqual([COFFEE]);
    await goTo(4);
    expect(texts()).toEqual([]);
  });

  it('show under the pointer', async () => {
    await showSparklines();
    await userEvent.hover(document.getElementById('outside')!);
    await userEvent.hover(cell(2, SALES));
    // It shows after half a second, and later on a busy machine.
    await vi.waitFor(() => expect(texts()).toEqual([TEA]), { timeout: 5000 });
  });

  it('come before the problem and the note', async () => {
    await showSparklines((h) => {
      h.sales.set({ cellError: () => 'Too few' });
      h.notes.set([{ rowKey: 1, columnId: 'sales', text: 'Check' }]);
    });
    await goTo(2);
    expect(texts()).toEqual([TEA, 'Too few', 'Check']);
    await goTo(4);
    expect(texts()).toEqual(['Too few']);
  });

  it('show on a pinned row', async () => {
    await showSparklines((h) => h.pinned.set([{ id: 9, name: 'All', sales: [1, 2] }]));
    await goTo(2);
    expect(texts()).toEqual(['2 values: first 1, last 2, lowest 1, highest 2']);
  });
});

describe('small charts in a grid (#890)', () => {
  it('are words in a copy, in the table and in the search', async () => {
    const { host } = await showSparklines();
    const copied = clipboardEvent('copy');
    await goTo(2);
    cell(2, SALES).dispatchEvent(copied);
    expect(copied.clipboardData!.getData('text/plain')).toBe(TEA);
    const table = host.api.getTable();
    expect(table.rows.map((row) => row.cells[SALES].text)).toEqual([TEA, COFFEE, '']);

    host.search.set('highest 7');
    await settle();
    expect(cell(2, NAME).textContent).toContain('Coffee');
    expect(gridElement().querySelectorAll('wj-grid-sparkline')).toHaveLength(1);
  });

  it.each(['compact', 'comfortable', 'spacious'] as const)(
    'are in the middle of a %s row, which keeps its height',
    async (density) => {
      const { host } = await showSparklines((h) => h.density.set(density));
      const inTheMiddle = (row: number) => {
        const box = cell(row, SALES).getBoundingClientRect();
        const own = drawingIn(row).getBoundingClientRect();
        expect(own.height).toBe(20);
        expect(Math.abs(own.top - box.top - (box.bottom - own.bottom))).toBeLessThan(1.5);
        expect(box.height).toBeCloseTo(cell(row, NAME).getBoundingClientRect().height);
      };
      inTheMiddle(2);
      host.pinned.set([{ ...PRODUCTS[0], id: 9 }]);
      await settle();
      inTheMiddle(2);
    },
  );

  it.each([
    { width: 12, header: 'Sales', grows: false },
    { width: 5, header: 'Sales of each month', grows: true },
  ])('widen a fitted column for its header only: $header', async ({ width, header, grows }) => {
    await showSparklines((h) => h.sales.set({ resizable: true, width, header }));
    const now = () => cell(2, SALES).getBoundingClientRect().width;
    const before = now();
    cell(1, SALES)
      .querySelector('.resize-handle')!
      .dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settle();
    expect(now() > before).toBe(grows);
    expect(now()).toBeGreaterThanOrEqual(before);
  });

  it.each(['light', 'dark'])('stand out on every background of a row, %s', async (scheme) => {
    await showSparklines((h) => {
      h.type.set('columns');
      h.pinned.set([{ ...PRODUCTS[0], id: 9 }]);
    });
    gridElement().style.colorScheme = scheme;
    // The first row is pinned, the third is selected.
    for (const row of [2, 3, 4]) {
      const path = drawingIn(row).querySelector('path')!;
      const against = () => contrast(getComputedStyle(path).fill, behind(cell(row, SALES)));
      expect(against()).toBeGreaterThanOrEqual(3);
      await userEvent.hover(cell(row, SALES));
      expect(against()).toBeGreaterThanOrEqual(3);
    }
  });

  it.runIf(server.browser === 'chromium')(
    'take the colour of texts in forced colours',
    async () => {
      const { host } = await showSparklines();
      await forceColors();
      const path = () => getComputedStyle(drawingIn(2).querySelector('path')!);
      const text = getComputedStyle(cell(2, NAME)).color;
      expect(path().stroke).toBe(text);
      host.type.set('columns');
      await settle();
      expect(path().fill).toBe(text);
    },
  );

  it('have no accessibility violations', async () => {
    await showSparklines((h: SparklineHost) => h.type.set('area'));
    const { violations } = await axe.run(gridElement());
    expect(violations.map(({ id }) => id)).toEqual([]);
  });
});
