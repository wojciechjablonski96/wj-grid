import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridCellContext,
  WjGridColumn,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  DraggingHost,
  bodyCell,
  box,
  drag,
  dragging,
  expectSlotOver,
  grab,
  grabGroup,
  held,
  keepContact,
  lifted,
  middle,
  moveTo,
  quarter,
  release,
  slot,
  wide,
} from './testing/column-dragging';
import {
  active,
  announcement,
  focusInPlace,
  frames,
  gridElement,
  groupCell,
  headerCell,
  headers,
  inMoveMode,
  item,
  pointer,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { Person, people } from './testing/people';

/*
 * What a column drag shows (#857), in a real browser: the columns in the order of the drop, the
 * slot of the column, its cells under the pointer (#947), and the cursors. When a drag starts and
 * how it ends is in wj-grid-dragging.spec.ts, how the columns glide in column-glide.spec.ts.
 */

let fixture: ComponentFixture<DraggingHost>;
let host: DraggingHost;
let grid: HTMLElement;

async function setUp(configure: (h: DraggingHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(DraggingHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  // The first measures of the grid.
  await frames(3);
  await settle();
  grid = gridElement();
}

/** The leaf headers, without the cells of the groups. */
function columnNames(): string[] {
  return headers().filter((name) => name !== 'Contact');
}

function setWidths(widths: Readonly<Record<string, number | undefined>>): void {
  host.columns.update((columns) =>
    columns.map((column) => ({ ...column, width: widths[column.id] })),
  );
}

function showFilters(h: DraggingHost): void {
  h.filterRow.set(true);
  h.columns.update((columns) => columns.map((column) => ({ ...column, filterable: true })));
}

/** Move column, from the menu of the header `name`. */
async function startMove(name: string): Promise<void> {
  focusInPlace(headerCell(name));
  await press('{Alt>}{ArrowDown}{/Alt}');
  await userEvent.click(item(WJ_GRID_EN.texts.menuMove));
  await settle();
}

describe('WjGrid column drag: the columns make room (#857, D1)', () => {
  it('headers, filters and cells have the order of the drop before the release', async () => {
    await setUp((h) => {
      showFilters(h);
    });
    const x = quarter('City', 'right');

    const cell = await grab('Name', x);

    expect(headers()).toEqual(['Age', 'Id', 'City', 'Name']);
    const filters = Array.from(grid.querySelectorAll<HTMLElement>('.filter-row input'));
    expect(filters.at(-1)!.getAttribute('aria-label')).toContain('Name');
    const row = Array.from(bodyCell(0).parentElement!.querySelectorAll('[data-wj-grid-cell]'));
    expect(row.at(-1)!.textContent!.trim()).toBe('P0');
    expect(host.writes).toEqual([]);

    await release(cell, x);
    expect(host.writes).toEqual(['order']);
  });

  it('gives the first order back when the pointer comes back', async () => {
    await setUp();
    const own = middle('Name');
    const cell = await grab('Name', quarter('City', 'right'));

    await moveTo(cell, own);

    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    await release(cell, own);
    expect(host.writes).toEqual([]);
  });

  it('has nothing of the look of move mode', async () => {
    await setUp();
    await grab('Name', quarter('City', 'right'));

    expect(inMoveMode()).toBe(false);
    expect(grid.querySelector('.moving')).toBeNull();
  });

  it('keeps the order still under a still pointer, with a narrow column by a wide one', async () => {
    await setUp();
    setWidths({ name: 5, age: 20, id: 5, city: 10 });
    await settle();
    const from = headerCell('Name').getBoundingClientRect().left;
    const cell = await grab('Name', from + 60);

    for (let x = from + 60; x < from + 600; x += 40) {
      await moveTo(cell, x);
      const order = headers();
      for (let frame = 0; frame < 3; frame++) {
        await frames(1);
        expect(headers()).toEqual(order);
      }
    }
    expect(dragging()).toBe(true);
  });

  it('goes on over flexible columns whose widths are rounded', async () => {
    await setUp((h) => {
      h.width.set(50.125);
      // Few enough for no scrollbar, whose width is not the same in every browser.
      h.rows.set(people(2));
    });
    setWidths({ id: 7.32 });
    await settle();
    // In the quarters of a pixel that the grid rounds to.
    const width = (): number => Math.round(headerCell('Name').getBoundingClientRect().width * 4);
    const seen = new Set<number>();
    const places = ['Age', 'Id', 'City', 'Id', 'Age'].map((name) => quarter(name, 'right'));
    const cell = await grab('Name', places[0]);

    for (const x of places) {
      await moveTo(cell, x);
      await frames(2);
      expect(dragging()).toBe(true);
      seen.add(width());
    }
    // The part that is left over goes to other columns with the order: that is what is tried here.
    expect(seen.size).toBeGreaterThan(1);
  });

  it('goes on when a group that is split makes the header taller', async () => {
    // One line over two columns, two lines over one.
    const header = 'Contact and details';
    await setUp((h) => {
      keepContact(h);
      h.columnGroups.set([{ id: 'contact', header }]);
    });
    const { top } = bodyCell(0).getBoundingClientRect();

    await grab('Name', quarter('Age', 'right'));
    await frames(3);
    await settle();

    expect(bodyCell(0).getBoundingClientRect().top).toBeGreaterThan(top + 1);
    expect(dragging()).toBe(true);
    expect(announcement()).toBe('');
  });

  describe('with the mouse of the browser, whose pointer is captured', () => {
    /** A mouse moved by hand is slower than the frames: here each move lasts longer than one. */
    function waitForFrame(): void {
      const end = performance.now() + 20;
      while (performance.now() < end) {
        // The next move waits for this one.
      }
    }

    /** Drags `source` to `x`; gives what the grid showed when the button went up. */
    async function dragForReal(
      source: HTMLElement,
      x: number,
    ): Promise<{ order: string[]; isSourceGone: boolean }> {
      let shown = { order: [] as string[], isSourceGone: false };
      const look = (): void => {
        shown = { order: columnNames(), isSourceGone: !source.isConnected };
      };
      window.addEventListener('pointermove', waitForFrame);
      window.addEventListener('pointerup', look, { capture: true, once: true });
      const area = grid.getBoundingClientRect();
      await userEvent.dragAndDrop(source, grid, {
        force: true,
        steps: 24,
        targetPosition: { x: x - area.left - grid.clientLeft, y: 24 },
      });
      window.removeEventListener('pointermove', waitForFrame);
      window.removeEventListener('pointerup', look, { capture: true });
      await settle();
      return shown;
    }

    it('drops a header where the preview showed it', async () => {
      await setUp(keepContact);
      const shown = await dragForReal(headerCell('Name'), quarter('City', 'right'));

      // The last frame before the release may be one place behind.
      expect(shown.order).not.toEqual(['Name', 'Age', 'Id', 'City']);
      expect(host.order()).toEqual(['age', 'id', 'city', 'name']);
      expect(host.writes).toEqual(['order']);
    });

    it('drops a part of a group whose cell went when the preview joined it to the rest', async () => {
      await setUp((h) => {
        keepContact(h);
        h.columnGroups.set([{ id: 'contact', header: 'Contact' }]);
        h.order.set(['age', 'name', 'id', 'city']);
      });
      const second = grid.querySelectorAll<HTMLElement>('[data-wj-grid-group]')[1];
      const shown = await dragForReal(second, quarter('Name', 'left'));

      expect(shown).toEqual({ order: ['Age', 'Id', 'Name', 'City'], isSourceGone: true });
      expect(host.order()).toEqual(['age', 'id', 'name', 'city']);
      expect(host.writes).toEqual(['order']);
    });
  });
});

describe('WjGrid column drag: the slot (#857, D4; #947, D3)', () => {
  it('is what the unit leaves of its place, on either side', async () => {
    await setUp();
    const own = middle('Age');
    const { width } = headerCell('Age').getBoundingClientRect();
    const cell = await grab('Age', own + 6);
    expect(slot()!.getBoundingClientRect().width).toBeCloseTo(6, 0);
    expectSlotOver('Age');

    await moveTo(cell, own - 10);
    expect(slot()!.getBoundingClientRect().width).toBeCloseTo(10, 0);
    expectSlotOver('Age');

    await moveTo(cell, own);
    expect(slot()).toBeNull();
    expect(held()!.getBoundingClientRect().width).toBeCloseTo(width, 0);
  });

  it('is not there when the unit leaves less of it than its border', async () => {
    await setUp();
    const own = middle('Name');
    const cell = await grab('Name', own + 40);
    expect(slot()).not.toBeNull();

    await moveTo(cell, own + 2);
    await frames(2);

    expect(slot()).toBeNull();
  });

  it('goes from the header of the column to the bottom of the grid', async () => {
    await setUp();
    await grab('Name', quarter('Id', 'right'));

    const area = slot()!.getBoundingClientRect();
    const inside = grid.getBoundingClientRect().top + grid.clientTop;
    expect(area.top).toBeCloseTo(headerCell('Name').getBoundingClientRect().top, 0);
    expect(area.bottom).toBeCloseTo(inside + grid.clientHeight, 0);
  });

  it('is never taller than the box the columns scroll in, whose height is not whole (#459)', async () => {
    // 27.4875 rem is 439.8 px, which clientHeight rounds up to 440: a slot sized from it would
    // overflow the grid, and the scrollbar it brings would end the drag.
    await setUp((h) => {
      h.rows.set(people(2));
      h.height.set(27.4875);
    });
    await grab('Name', quarter('Id', 'right'));

    const inside =
      grid.getBoundingClientRect().bottom -
      Number.parseFloat(getComputedStyle(grid).borderBottomWidth);
    for (const element of [slot()!, held()!]) {
      expect(Math.abs(element.getBoundingClientRect().bottom - inside)).toBeLessThan(0.05);
    }
  });

  it.each(['ltr', 'rtl'] as const)('lies over the column at its new place, in %s', async (dir) => {
    await setUp((h) => h.dir.set(dir));
    const cell = await grab('Name', middle('Id'));
    await moveTo(cell, quarter('City', dir === 'ltr' ? 'right' : 'left'));
    expect(headers()).toEqual(['Age', 'Id', 'City', 'Name']);
    expectSlotOver('Name');
    await release(cell, middle('Name'));
    await Promise.all(grid.getAnimations({ subtree: true }).map(({ finished }) => finished));

    await grab('City', quarter('Age', dir === 'ltr' ? 'left' : 'right'));
    expect(headers()[0]).toBe('City');
    expectSlotOver('City');
  });

  it('jumps over a kept group', async () => {
    await setUp(keepContact);
    await grab('Name', quarter('Id', 'right'));

    expect(columnNames()).toEqual(['Age', 'Id', 'Name', 'City']);
    expectSlotOver('Name');
  });

  it('is as wide as a whole group, from the row of its cell', async () => {
    await setUp((h) => {
      keepContact(h);
      h.width.set(40);
    });
    await grabGroup('Contact', quarter('City', 'right'));

    expectSlotOver('Age', 'Id');
    const { top } = groupCell('Contact').getBoundingClientRect();
    expect(held()!.getBoundingClientRect().top).toBeCloseTo(top, 0);
    expect(slot()!.getBoundingClientRect().top).toBeCloseTo(top, 0);
  });

  it('follows the grid that scrolls at its edge', async () => {
    await setUp(wide);
    // Firefox scrolls by parts of a pixel, and both widths are whole.
    const end = grid.scrollWidth - grid.clientWidth;
    await grab('Name', box().right - 4);
    await expect.poll(() => grid.scrollLeft).toBeCloseTo(end, 0);
    await settle();

    expect(headers()).toEqual(['Age', 'Id', 'City', 'Name']);
    expectSlotOver('Name');
  });

  it.each(['ltr', 'rtl'] as const)(
    'lets the grid come back to its end when the content stuck out for a moment, in %s (#960)',
    async (dir) => {
      await setUp((h) => {
        wide(h);
        h.dir.set(dir);
      });
      const [end, side] = [grid.scrollWidth - grid.clientWidth, dir === 'ltr' ? 1 : -1];
      await grab('Name', side === 1 ? box().right - 4 : box().left + 4);
      const wider = document.createElement('div');
      wider.style.cssText = `position: absolute; inset-block-start: 0; block-size: 1px;
        inset-inline-start: ${grid.scrollWidth}px; inline-size: 40px`;
      grid.append(wider);
      await expect.poll(() => side * grid.scrollLeft).toBeGreaterThan(end + 20);

      wider.remove();

      await frames(3);
      expect(side * grid.scrollLeft).toBeCloseTo(end, 0);
    },
  );
});

describe('WjGrid column drag: the unit under the pointer (#947, D1)', () => {
  const leftOf = (element: Element): number => element.getBoundingClientRect().left;

  /** The cells of the column at `position`, its header and its filter among them. */
  function columnCells(position: number): HTMLElement[] {
    const filters = grid.querySelectorAll<HTMLElement>('.filter-row [data-wj-grid-filter]');
    return [
      ...grid.querySelectorAll<HTMLElement>(`[data-col="${position}"]`),
      ...Array.from(filters).slice(position, position + 1),
    ];
  }

  it('is the header, the filter and every cell of the column, and no other cell', async () => {
    await setUp(showFilters);
    await grab('Name', quarter('City', 'right'));

    const cells = columnCells(3);
    expect(cells.length).toBeGreaterThan(5);
    expect(new Set(lifted())).toEqual(new Set(cells));
    const [left] = cells.map(leftOf);
    cells.forEach((cell) => expect(leftOf(cell)).toBeCloseTo(left, 0));
  });

  it('stays under the point it was grabbed by, sideways only', async () => {
    await setUp();
    const { left, top } = headerCell('Name').getBoundingClientRect();
    const start = middle('Name');
    const cell = await grab('Name', start + 60);
    expect(leftOf(headerCell('Name'))).toBeCloseTo(left + 60, 0);

    pointer(cell, 'pointermove', start + 90, { clientY: top + 200 });
    await settle();
    expect(leftOf(headerCell('Name'))).toBeCloseTo(left + 90, 0);
    expect(headerCell('Name').getBoundingClientRect().top).toBeCloseTo(top, 0);
  });

  it('has a frame of its width, from its header to the bottom of the grid', async () => {
    await setUp();
    await grab('Name', middle('Age'));

    const header = headerCell('Name').getBoundingClientRect();
    const frame = held()!.getBoundingClientRect();
    expect(frame.left).toBeCloseTo(header.left, 0);
    expect(frame.right).toBeCloseTo(header.right, 0);
    expect(frame.top).toBeCloseTo(header.top, 0);
    const inside = grid.getBoundingClientRect().top + grid.clientTop;
    expect(frame.bottom).toBeCloseTo(inside + grid.clientHeight, 0);
    expect(held()!.getAttribute('aria-hidden')).toBe('true');
    expect(slot()!.getAttribute('aria-hidden')).toBe('true');
  });

  it('stays inside the grid at both edges, and does not make it scroll further', async () => {
    await setUp();
    const size = [grid.scrollWidth, grid.scrollHeight];
    const cell = await grab('Age', box().left - 300);
    expect(leftOf(headerCell('Age'))).toBeCloseTo(box().left, 0);

    await moveTo(cell, box().right + 300);
    expect(headerCell('Age').getBoundingClientRect().right).toBeCloseTo(box().right, 0);
    expect([grid.scrollWidth, grid.scrollHeight]).toEqual(size);
  });

  it.each(['ltr', 'rtl'] as const)(
    'stays inside the content when it is wider than the grid, in %s',
    async (dir) => {
      await setUp((h) => {
        h.dir.set(dir);
        h.width.set(20);
      });
      setWidths({ name: 30, age: 10, id: 10, city: 10 });
      await settle();
      const size = grid.scrollWidth;
      const cell = await grab('Name', box().left + 160);

      for (const x of [box().left - 900, box().right + 900]) {
        await moveTo(cell, x);
        await frames(3);
        await settle();
        expect(grid.scrollWidth).toBe(size);
        expect(held()!.getBoundingClientRect().width).toBeCloseTo(480, 0);
        expect(leftOf(held()!)).toBeCloseTo(leftOf(headerCell('Name')), 0);
      }
    },
  );

  it.each(['ltr', 'rtl'] as const)('is a whole group with its cell, in %s', async (dir) => {
    await setUp((h) => {
      keepContact(h);
      h.dir.set(dir);
    });
    const start = groupCell('Contact').getBoundingClientRect();
    const by = dir === 'ltr' ? 20 : -20;
    await grabGroup('Contact', start.left + start.width / 2 + by);

    expect(leftOf(groupCell('Contact'))).toBeCloseTo(start.left + by, 0);
    expect(new Set(lifted())).toEqual(
      new Set([groupCell('Contact'), ...columnCells(1), ...columnCells(2)]),
    );
    const frame = held()!.getBoundingClientRect();
    expect(frame.left).toBeCloseTo(start.left + by, 0);
    expect(frame.width).toBeCloseTo(start.width, 0);
  });

  it('is a column without the cell of its group above it', async () => {
    await setUp((h) => {
      keepContact(h);
      h.columns.update((columns) =>
        columns.map((column) =>
          column.id === 'id' ? { ...column, columnGroup: undefined } : column,
        ),
      );
    });
    await grab('Age', middle('Age') + 20);

    expect(new Set(lifted())).toEqual(new Set(columnCells(1)));
  });

  it('is opaque and above the stuck columns', async () => {
    await setUp((h) => {
      h.pinning.set({ id: 'start' });
    });
    await grab('Name', middle('Name') - 40);

    for (const cell of lifted()) {
      const { backgroundColor, backgroundImage, zIndex } = getComputedStyle(cell);
      expect(backgroundColor).not.toMatch(/, 0\)$|transparent/);
      expect(Number(zIndex), backgroundImage).toBeGreaterThan(1);
    }
    const { left, top, height } = bodyCell(0)
      .parentElement!.querySelector('.wj-grid-lifted')!
      .getBoundingClientRect();
    const under = document
      .elementsFromPoint(left + 4, top + height / 2)
      .find((element) => element.closest('[data-wj-grid-cell]'));
    expect(under!.closest('.wj-grid-lifted')).not.toBeNull();
  });

  it('goes with the drag', async () => {
    await setUp();
    await drag('Name', quarter('City', 'right'));

    expect(held()).toBeNull();
    expect(slot()).toBeNull();
  });
});

describe('WjGrid column drag: focus', () => {
  it.each(['drop', 'Escape'])('stays on the pressed header after %s', async (end) => {
    await setUp();
    const x = quarter('City', 'right');
    focusInPlace(headerCell('Name'));
    const cell = await grab('Name', x);
    expect(active()).toBe(headerCell('Name'));

    await (end === 'drop' ? release(cell, x) : press('{Escape}'));

    expect(dragging()).toBe(false);
    expect(active()).toBe(headerCell('Name'));
  });
});

describe('WjGrid column drag: the cursors (#857, D7)', () => {
  const cursorOf = (element: Element): string => getComputedStyle(element).cursor;

  it('headers and group cells can be grabbed, their controls and the filters cannot', async () => {
    await setUp((h) => {
      keepContact(h);
      showFilters(h);
    });

    expect(cursorOf(headerCell('Name'))).toBe('grab');
    expect(cursorOf(headerCell('City'))).toBe('grab');
    expect(cursorOf(groupCell('Contact'))).toBe('grab');
    expect(cursorOf(headerCell('Name').querySelector('.menu-glyph')!)).toBe('pointer');
    expect(cursorOf(headerCell('Name').querySelector('.resize-handle')!)).toBe('col-resize');
    expect(cursorOf(grid.querySelector('.filter-row .cell')!)).not.toBe('grab');
  });

  it('is not that of a drag without `reorderColumns`', async () => {
    await setUp((h) => h.reorder.set(false));

    expect(cursorOf(headerCell('Name'))).not.toBe('grab');
    expect(cursorOf(headerCell('City'))).not.toBe('grab');
  });

  it('is not that of a drag in move mode, where a click places the column', async () => {
    await setUp(keepContact);
    await startMove('Name');

    expect(inMoveMode()).toBe(true);
    expect(cursorOf(headerCell('City'))).toBe('pointer');
    expect(cursorOf(groupCell('Contact'))).not.toBe('grab');
  });

  it('is closed during a drag, over any header', async () => {
    await setUp();
    await grab('Name', quarter('City', 'right'));

    expect(cursorOf(headerCell('Age'))).toBe('grabbing');
    expect(cursorOf(headerCell('Name'))).toBe('grabbing');
  });
});

@Component({
  // By default Angular 21 would check it, and its templates, at each render of the page.
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WjGrid],
  template: `
    <ng-template #city let-row="row">{{ checked() }}{{ row.city }}</ng-template>
    <wj-grid
      ariaLabel="People"
      reorderColumns
      [style.height.rem]="20"
      [style.width.rem]="50"
      [columns]="columns()"
      [rows]="rows"
      [rowId]="rowId"
    />
  `,
})
class TemplateHost {
  private readonly city = viewChild.required<TemplateRef<WjGridCellContext<Person>>>('city');
  readonly rows = people(5);
  readonly rowId = (row: Person): number => row.id;
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Age', field: 'age' },
    { id: 'city', header: 'City', field: 'city', cell: this.city() },
  ]);
  checks = 0;

  checked(): string {
    this.checks++;
    return '';
  }
}

describe('WjGrid column drag: what a frame costs (#857, D1)', () => {
  it('a move inside the same place does not check the cells', async () => {
    const templates = TestBed.createComponent(TemplateHost);
    useGrid(templates);
    await settle();
    await frames(3);
    grid = gridElement();
    const x = quarter('Age', 'right');
    const cell = await grab('Name', x);
    const before = templates.componentInstance.checks;
    const { left } = headerCell('Name').getBoundingClientRect();

    pointer(cell, 'pointermove', x + 10);
    await settle();

    expect(headerCell('Name').getBoundingClientRect().left).toBeCloseTo(left + 10, 0);
    expect(templates.componentInstance.checks).toBe(before);
  });
});
