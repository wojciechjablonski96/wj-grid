import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridAlign,
  type WjGridColumn,
  type WjGridColumnGroup,
  type WjGridFilters,
} from '@wojciechjablonski/grid-angular';

import { gridElement, groupCell, headerCell, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

/*
 * The label of a header and the buttons beside it, in a narrow column (#964). The text is small, as
 * the sans-serif of some systems is so wide that "Average" would not fit the smallest column.
 */

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      style="width: 40rem; height: 20rem; font: 12px sans-serif"
      [style.direction]="direction()"
      [columns]="columns()"
      [columnGroups]="groups()"
      [filters]="filters()"
      [rows]="rows"
    />
  `,
})
class Host {
  readonly rows = people(3);
  readonly direction = signal('ltr');
  readonly columns = signal<readonly WjGridColumn<Person>[]>([]);
  readonly groups = signal<readonly WjGridColumnGroup[]>([]);
  readonly filters = signal<WjGridFilters>({});
}

/** The smallest width of a column that is given none, in rem. */
const SMALLEST = 5;

interface Shown {
  readonly width?: number;
  readonly align?: WjGridAlign;
  readonly sortable?: boolean;
  readonly grouped?: boolean;
  readonly filtered?: boolean;
}

/** The grid with a column named `header`; grouped, it is the only one that its closed group shows. */
async function show(header: string, shown: Shown = {}): Promise<Host> {
  const { width = SMALLEST, align, sortable = true, grouped, filtered } = shown;
  const fixture = TestBed.createComponent(Host);
  useGrid(fixture);
  const host = fixture.componentInstance;
  const columnGroup = grouped ? 'group' : undefined;
  const common = { width, sortable, resizable: true, filterable: true, columnGroup };
  host.columns.set([
    { id: 'name', header, field: 'name', align, ...common },
    { id: 'more', header: 'More', field: 'age', showWhen: grouped ? 'open' : undefined, ...common },
  ]);
  if (grouped) {
    host.groups.set([{ id: 'group', header: 'Europe' }]);
  }
  if (filtered) {
    host.filters.set({ name: { conditions: [{ operator: 'contains', value: 'e' }] } });
  }
  await settle();
  return host;
}

const part = (cell: HTMLElement, selector: string): HTMLElement =>
  cell.querySelector<HTMLElement>(selector)!;

const boxOf = (cell: HTMLElement, selector: string): DOMRect =>
  part(cell, selector).getBoundingClientRect();

/** The words of the label in `cell` that are broken onto more than one line. */
function brokenWords(cell: HTMLElement): string[] {
  const text = part(cell, '.header-text').firstChild as Text;
  return [...text.data.matchAll(/\S+/g)]
    .filter(({ 0: word, index }) => {
      const range = document.createRange();
      range.setStart(text, index);
      range.setEnd(text, index + word.length);
      return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1;
    })
    .map(([word]) => word);
}

/** Whether what is drawn in the header lies inside it. */
function isInside(cell: HTMLElement, selector: string): boolean {
  const outer = cell.getBoundingClientRect();
  const inner = boxOf(cell, selector);
  return (
    inner.left >= outer.left - 0.5 &&
    inner.right <= outer.right + 0.5 &&
    inner.top >= outer.top - 0.5 &&
    inner.bottom <= outer.bottom + 0.5
  );
}

describe('the label of a narrow header (#964)', () => {
  it.each(['Price', 'Name', 'Product', 'Sum of Price', 'Average of Price'])(
    'keeps the words of "%s" whole at the smallest width',
    async (header) => {
      await show(header);
      const cell = headerCell(header);

      expect(brokenWords(cell)).toEqual([]);
      for (const selector of ['.header-text', '.sort-indicator', '.menu-glyph']) {
        expect(isInside(cell, selector), selector).toBe(true);
      }
    },
  );

  it('keeps them whole with the mark of a filter too', async () => {
    await show('Product', { filtered: true });
    const cell = headerCell('Product');

    expect(brokenWords(cell)).toEqual([]);
    expect(isInside(cell, '.filter-mark')).toBe(true);
  });

  it('puts under the label what has no room beside it', async () => {
    await show('Product');
    const cell = headerCell('Product');
    const label = boxOf(cell, '.header-text');

    expect(boxOf(cell, '.sort-indicator').top).toBeGreaterThanOrEqual(label.bottom - 0.5);
    expect(boxOf(cell, '.menu-glyph').top).toBeGreaterThanOrEqual(label.bottom - 2.5);
  });

  it.each(['ltr', 'rtl'])(
    'keeps the button of the menu at the end of the cell, %s',
    async (dir) => {
      const host = await show('Product');
      host.direction.set(dir);
      await settle();
      const cell = headerCell('Product').getBoundingClientRect();
      const button = boxOf(headerCell('Product'), '.menu-glyph');

      // Before the handle, which takes half a rem.
      const toTheEnd = dir === 'ltr' ? cell.right - button.right : button.left - cell.left;
      expect(toTheEnd).toBeCloseTo(8, 0);
    },
  );

  it('breaks a word longer than the column, and cuts none of it', async () => {
    const header = 'Donaudampfschifffahrt';
    await show(header);
    const cell = headerCell(header);

    expect(brokenWords(cell)).toEqual([header]);
    expect(isInside(cell, '.header-text')).toBe(true);
    expect(cell.scrollWidth).toBeLessThanOrEqual(cell.clientWidth);
  });

  it('keeps more words on one line where there is room', async () => {
    await show('Average of Price', { width: 15 });

    expect(boxOf(headerCell('Average of Price'), '.header-text').height).toBeLessThanOrEqual(20.5);
  });

  it.each<WjGridAlign>(['start', 'center', 'end'])(
    'keeps a label with room on one line with its buttons, aligned to the %s',
    async (align) => {
      await show('Price', { width: 15, align });
      const cell = headerCell('Price');
      const outer = cell.getBoundingClientRect();
      const label = boxOf(cell, '.header-text');
      const sign = boxOf(cell, '.sort-indicator');

      // 0.75rem of padding at the start; the button and the handle take 2rem at the end.
      const before = label.left - (outer.left + 12);
      const after = outer.right - 32 - sign.right;
      expect(sign.left - label.right).toBeCloseTo(8, 0);
      expect(sign.top).toBeCloseTo(label.top, 0);
      const spare = { start: before, center: before - after, end: after }[align];
      expect(Math.abs(spare)).toBeLessThanOrEqual(1);
    },
  );

  it.each<Shown>([{ sortable: true }, { sortable: false }, { filtered: true }])(
    'has one line in the width that the column fits to, %o',
    async (shown) => {
      await show('Product', shown);
      const cell = headerCell('Product');
      part(cell, '.resize-handle').dispatchEvent(
        new MouseEvent('dblclick', { bubbles: true, detail: 2 }),
      );
      await settle();

      expect(boxOf(cell, '.header-text').height).toBeLessThanOrEqual(20.5);
      expect(boxOf(cell, '.menu-glyph').top).toBeLessThan(boxOf(cell, '.header-text').top);
    },
  );
});

describe('the label of a narrow column group (#964)', () => {
  it('keeps its words whole, and its buttons inside', async () => {
    await show('Price', { grouped: true });
    const cell = groupCell('Europe');

    expect(brokenWords(cell)).toEqual([]);
    for (const selector of ['.header-text', '.group-toggle', '.menu-glyph']) {
      expect(isInside(cell, selector), selector).toBe(true);
    }
  });

  it('keeps one line where there is room', async () => {
    await show('Price', { grouped: true, width: 15 });
    const cell = groupCell('Europe');
    const label = boxOf(cell, '.header-text');
    const button = boxOf(cell, '.menu-glyph');

    expect(button.top + button.height / 2).toBeCloseTo(label.top + label.height / 2, 0);
    // The handle, and the line between two groups.
    expect(cell.getBoundingClientRect().right - button.right).toBeCloseTo(9, 0);
  });

  it('keeps more words on one line where there is room', async () => {
    const host = await show('Price', { grouped: true, width: 15 });
    host.groups.set([{ id: 'group', header: 'Sales in Europe' }]);
    await settle();
    const cell = groupCell('Sales in Europe');

    const label = boxOf(cell, '.header-text');
    expect(label.height).toBeLessThanOrEqual(20.5);
    expect(boxOf(cell, '.group-toggle').left).toBeCloseTo(label.right, 0);
  });

  it('keeps a long word whole that has room without its buttons only', async () => {
    const host = await show('Price', { grouped: true, width: 30 });
    host.groups.set([{ id: 'group', header: 'Electroencephalogram' }]);
    await settle();
    const word = boxOf(groupCell('Electroencephalogram'), '.header-text').width;
    // 1.3125rem are the padding, the handle and the line; the button needs 1.5rem more.
    const width = word / 16 + 1.3125 + 0.5;
    host.columns.update(([first, ...others]) => [{ ...first, width }, ...others]);
    await settle();

    const cell = groupCell('Electroencephalogram');
    expect(brokenWords(cell)).toEqual([]);
    expect(isInside(cell, '.menu-glyph')).toBe(true);
  });

  it.each([
    { width: 30, scrolls: [300, 380, 400, 420, 440] },
    { width: 10, scrolls: [40, 60, 80, 100, 120] },
    { width: 8, scrolls: [20, 40, 60, 80, 100] },
  ])('never lies under the button of a group scrolled away, $width rem', async (shown) => {
    const host = await show('Price', { grouped: true, width: shown.width });
    const last = { id: 'last', header: 'Last', field: 'age', width: 60 } as const;
    host.columns.update((columns) => [...columns, last]);
    await settle();
    const cell = groupCell('Europe');

    for (const left of shown.scrolls) {
      gridElement().scrollLeft = left;
      await settle();
      const label = boxOf(cell, '.group-label');
      expect(label.right, `${left}`).toBeLessThanOrEqual(boxOf(cell, '.menu-glyph').left + 0.5);
    }
    expect(gridElement().scrollLeft).toBeCloseTo(shown.scrolls.at(-1)!, 0);
  });
});
