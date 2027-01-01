import { Component, TemplateRef, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridColumn,
  WjGridColumnGroup,
  WjGridPin,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  cell,
  dataCells,
  fakeDelays,
  findCell,
  focusHeader,
  gridElement,
  groupCell,
  headerCell,
  item,
  keydown,
  nextFrame,
  pointer,
  press,
  scrollInline,
  settle,
  useGrid,
} from './testing/grid-dom';
import { OVERSCAN_REM } from './column-window';

/*
 * Column virtualisation (#267, PR 3) in a real browser: a data row renders only the columns in
 * and near the band it shows, plus the kept ones, with one gap for each run left out. The
 * decisions (D1 to D8) and journeys (CUJ 2 to 4) are those of
 * docs/designs/wj-grid-267-column-virtualisation.md. The window's own arithmetic is in
 * column-window.spec.ts.
 *
 * The host has 100 columns of 8 rem; at 78 rem wide, less the vertical scrollbar, the band is in
 * (72, 80] rem, so the window at scroll 0 is the first ceil((band + 16) / 8) = 12 columns.
 */

const T = WJ_GRID_EN.texts;
const REM = 16;
const COLUMN_PX = 8 * REM;
const COUNT = 100;

interface Row {
  id: number;
}

/** Text that wraps onto several lines in an 8 rem column. */
const LONG = 'many words that wrap '.repeat(6);

function column(index: number, extra: Partial<WjGridColumn<Row>> = {}): WjGridColumn<Row> {
  return {
    id: `c${index}`,
    header: `C${index}`,
    value: (row) => `${index}:${row.id}`,
    width: 8,
    ...extra,
  };
}

function columns(
  extra: (index: number) => Partial<WjGridColumn<Row>> = () => ({}),
): WjGridColumn<Row>[] {
  return Array.from({ length: COUNT }, (_, index) => column(index, extra(index)));
}

@Component({
  imports: [WjGrid],
  template: `
    <ng-template #editor let-row="row">
      <input class="editor" [attr.aria-label]="'Edit ' + row.id" />
    </ng-template>
    <ng-template #twoLines>
      <div class="two-lines">first line<br />second line</div>
    </ng-template>
    <div [attr.dir]="dir()">
      <wj-grid
        ariaLabel="Wide"
        [style.height.rem]="27.5"
        [style.width]="width()"
        [columns]="columns()"
        [columnGroups]="groups()"
        [rows]="rows()"
        [rowId]="rowId"
        [rowMinHeight]="rowMinHeight()"
        [growWithRows]="growWithRows()"
        [reorderColumns]="true"
        [pinColumns]="true"
        [(order)]="order"
        [(widths)]="widths"
        [(pinning)]="pinning"
      />
    </div>
  `,
})
class WideHost {
  readonly columns = signal<readonly WjGridColumn<Row>[]>(columns());
  readonly groups = signal<readonly WjGridColumnGroup[]>([]);
  readonly rows = signal<readonly Row[]>(rowsOf(40));
  readonly rowId = (row: Row): number => row.id;
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly width = signal('78rem');
  readonly rowMinHeight = signal<((row: Row) => number) | undefined>(undefined);
  readonly growWithRows = signal(false);
  readonly order = signal<readonly string[]>([]);
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly editor = viewChild.required<TemplateRef<never>>('editor');
  readonly twoLines = viewChild.required<TemplateRef<never>>('twoLines');
}

function rowsOf(count: number): Row[] {
  return Array.from({ length: count }, (_, id) => ({ id }));
}

let fixture: ComponentFixture<WideHost>;
let host: WideHost;
let grid: HTMLElement;

async function setUp(configure: (h: WideHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(WideHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settled();
  grid = gridElement();
}

/** Waits for the render, the measure after it, and the render the measure causes. */
async function settled(): Promise<void> {
  await settle();
  await nextFrame();
  await settle();
}

afterEach(() => {
  fixture?.destroy();
  document.documentElement.style.fontSize = '';
});

/** The band in rem: the grid's visible width, without its scrollbar. */
function bandRem(): number {
  return grid.clientWidth / REM;
}

function range(first: number, end: number): number[] {
  return Array.from({ length: end - first }, (_, index) => first + index);
}

/** The data row at `aria-rowindex` `ariaRowIndex`. */
function row(ariaRowIndex: number): HTMLElement {
  return grid.querySelector<HTMLElement>(`.sizer > [aria-rowindex="${ariaRowIndex}"]`)!;
}

function gaps(ariaRowIndex: number): HTMLElement[] {
  return Array.from(row(ariaRowIndex).querySelectorAll<HTMLElement>(':scope > .gap'));
}

/** The rendered cells of a row by column index, to compare element identity. */
function cellsOf(ariaRowIndex: number): Map<number, HTMLElement> {
  return new Map(
    Array.from(
      row(ariaRowIndex).querySelectorAll<HTMLElement>('[data-wj-grid-cell]'),
      (element) => [Number(element.dataset['col']), element],
    ),
  );
}

/** Scrolls sideways to the start, then by `columns` columns of 8 rem towards the end. */
async function scrollToColumn(columns: number): Promise<void> {
  await scrollInline(-grid.scrollWidth);
  await scrollInline(columns * COLUMN_PX);
}

const scrollToEnd = (): Promise<void> => scrollInline(grid.scrollWidth);

async function click(target: HTMLElement): Promise<void> {
  await userEvent.click(target);
  await settle();
}

function editorOf(target: HTMLElement): HTMLInputElement {
  return target.querySelector<HTMLInputElement>('.editor')!;
}

function heightOf(element: Element): number {
  return element.getBoundingClientRect().height;
}

/** Waits for a key's render and the scroll into view after it. */
async function keyed(keys: string): Promise<void> {
  await press(keys);
  await settled();
}

describe('WjGrid column window: the window (D1 to D3)', () => {
  it('D1: renders the header in full and a data row as the window at scroll 0', async () => {
    await setUp();

    expect(bandRem()).toBeGreaterThan(72);
    expect(bandRem()).toBeLessThanOrEqual(80);
    expect(grid.querySelectorAll('[role=columnheader]').length).toBe(COUNT);
    const expected = Math.ceil((bandRem() + OVERSCAN_REM) / 8);
    expect(expected).toBe(12);
    expect(dataCells(2)).toEqual(range(0, 12));
    expect(gaps(2)).toEqual([]);
    expect(grid.querySelector('[role=grid]')!.getAttribute('aria-colcount')).toBe(`${COUNT}`);
  });

  it('D2: renders every column, with no gap, when they all fit', async () => {
    await setUp((h) => h.columns.set(columns().slice(0, 5)));

    expect(dataCells(2)).toEqual(range(0, 5));
    expect(gaps(2)).toEqual([]);
  });

  it('D3: renders every column before the grid is measured', async () => {
    fixture = TestBed.createComponent(WideHost);
    useGrid(fixture);
    host = fixture.componentInstance;
    host.width.set('0');

    await settled();

    expect(dataCells(2)).toEqual(range(0, COUNT));
  });
});

describe('WjGrid column window: kept columns (D4)', () => {
  it('keeps the columns pinned at the start and at the end through a scroll there and back', async () => {
    await setUp((h) =>
      h.pinning.set({ c0: 'start', c99: 'end' } satisfies Record<string, WjGridPin>),
    );
    expect(dataCells(2)).toContain(99);

    await scrollToEnd();
    expect(dataCells(2)).toContain(0);
    expect(dataCells(2)).toContain(99);

    await scrollInline(-grid.scrollWidth);
    expect(dataCells(2)).toContain(0);
    expect(dataCells(2)).toContain(99);
  });

  it('keeps the column of an active leaf header: Down then lands on a rendered data cell', async () => {
    await setUp();
    await focusHeader(1);

    await scrollToEnd();
    expect(dataCells(2)).toContain(1);

    await press('{ArrowDown}');
    expect(active()).toBe(cell(2, 1));
  });

  it('keeps the column of an active data cell, and the same focused element, after a scroll', async () => {
    await setUp();
    const target = cell(2, 1);
    await click(target);

    await scrollToEnd();

    expect(dataCells(2)).toContain(1);
    expect(active()).toBe(target);
    expect(target.isConnected).toBe(true);
  });

  it('keeps no column for an active group cell', async () => {
    await setUp((h) => {
      h.groups.set([{ id: 'g', header: 'Group' }]);
      h.columns.set(columns((index) => (index < 4 ? { columnGroup: 'g' } : {})));
    });
    await click(groupCell('Group'));

    await scrollToEnd();

    // The group row makes the leaf headers row 2, so the first data row is 3.
    expect(dataCells(3).filter((index) => index < 4)).toEqual([]);
  });

  it('keeps the same column by id when a hidden column shifts the positions', async () => {
    await setUp();
    await scrollToColumn(40);
    const target = row(2).querySelector<HTMLElement>('[data-col="40"]')!;
    await click(target);
    await scrollInline(-grid.scrollWidth);

    host.columns.set(columns((index) => (index === 1 ? { hideBelow: 1000 } : {})));
    await settled();

    const kept = findCell(2, 39)!;
    expect(kept.textContent!.trim()).toBe('40:0');
    expect(active()).toBe(kept);
  });

  it('keeps a row-header column rendered with the scroll at the end', async () => {
    await setUp((h) => h.columns.set(columns((index) => (index === 1 ? { rowHeader: true } : {}))));

    await scrollToEnd();

    expect(findCell(2, 1)!.getAttribute('role')).toBe('rowheader');
  });
});

describe('WjGrid column window: gaps and identity (D5)', () => {
  it('stands a gap for the columns before the window, hidden and as wide as them', async () => {
    await setUp();
    await scrollToColumn(50);

    // The default active cell keeps column 0, so the gap stands between it and the window.
    const [gap] = gaps(2);
    const first = dataCells(2)[1];
    expect(first).toBeGreaterThan(1);
    expect(gap.getAttribute('aria-hidden')).toBe('true');
    expect(gap.hasAttribute('data-wj-grid-cell')).toBe(false);
    expect(
      Math.abs(gap.getBoundingClientRect().width - (first - 1) * COLUMN_PX),
    ).toBeLessThanOrEqual(1);
  });

  it('keeps the scroll width of every column, with and without a stuck end column', async () => {
    await setUp();
    const full = (): number => Math.max(grid.clientWidth, COUNT * COLUMN_PX);
    expect(Math.abs(grid.scrollWidth - full())).toBeLessThanOrEqual(1);

    host.pinning.set({ c99: 'end' });
    await settled();
    await scrollToColumn(50);
    expect(Math.abs(grid.scrollWidth - full())).toBeLessThanOrEqual(1);
  });

  it('lays the cells out where their columns are: the children add up to the last cell', async () => {
    await setUp();
    await scrollToColumn(50);

    const children = Array.from(row(2).children) as HTMLElement[];
    const last = Math.max(...dataCells(2));
    const sum = children.reduce((total, child) => total + child.offsetWidth, 0);
    expect(Math.abs(sum - (last + 1) * COLUMN_PX)).toBeLessThanOrEqual(1);
    expect(Math.abs(cell(2, last).getBoundingClientRect().left - headerOf(last))).toBeLessThan(1);
  });

  it('lines a stuck end cell up with its header at mid-scroll', async () => {
    await setUp((h) => h.pinning.set({ c99: 'end' }));
    await scrollToColumn(50);

    const stuckCell = cell(2, 99).getBoundingClientRect().left;
    expect(Math.abs(stuckCell - headerOf(99))).toBeLessThan(1);
  });

  it('keeps every shared cell element, and focus, through a one-column scroll', async () => {
    await setUp();
    await scrollToColumn(30);
    const target = cell(2, dataCells(2)[3]);
    await click(target);
    const before = cellsOf(2);

    await scrollInline(COLUMN_PX);

    const after = cellsOf(2);
    expect(after).not.toEqual(before);
    for (const [index, element] of after) {
      if (before.has(index)) {
        expect(element).toBe(before.get(index));
      }
    }
    expect(active()).toBe(target);
  });

  it('keeps focus and an open widget when the leading gap goes and comes back', async () => {
    await setUp((h) =>
      h.columns.set(columns((index) => (index === 2 ? { cell: h.editor() } : {}))),
    );
    await click(cell(2, 2));
    await press('{Enter}');
    const editor = editorOf(cell(2, 2));
    expect(active()).toBe(editor);
    await userEvent.keyboard('abc');

    await scrollToColumn(40);
    expect(gaps(2).length).toBeGreaterThan(0);
    expect(active()).toBe(editor);

    await scrollInline(-grid.scrollWidth);
    expect(gaps(2)).toEqual([]);
    expect(active()).toBe(editor);
    expect(editor.value).toBe('abc');
  });
});

/** The left edge of the header of column `index`, in viewport px. */
function headerOf(index: number): number {
  return headerCell(`C${index}`).getBoundingClientRect().left;
}

/*
 * Angular moves the last cell of a row in the DOM when cells before it go and others come after it,
 * and a moved element loses the focus.
 */
describe('WjGrid column window: the active cell comes back into the window', () => {
  /** Column 30 has the focus and is the last rendered cell: the window is all before it. */
  async function setUpBeforeActive(
    configure?: (h: WideHost) => void,
    move: () => Promise<void> = () => click(cell(5, 30)),
  ): Promise<void> {
    await setUp(configure);
    await scrollToColumn(28);
    await move();
    await scrollToColumn(5);
    expect(dataCells(5).at(-1)).toBe(30);
    expect(dataCells(5)).not.toContain(29);
  }

  it('keeps the focus after one long scroll, and the arrows move on from it', async () => {
    await setUpBeforeActive();

    await scrollInline(20 * COLUMN_PX);

    expect(grid.scrollLeft).toBe(25 * COLUMN_PX);
    expect(dataCells(5)).toContain(31);
    expect(active()).toBe(cell(5, 30));
    await keyed('{ArrowRight}');
    expect(active()).toBe(cell(5, 31));
  });

  it('keeps the focus through a scroll of one column at a time', async () => {
    await setUpBeforeActive();

    for (let column = 6; column <= 28; column++) {
      await scrollInline(COLUMN_PX);
      expect(active()).toBe(cell(5, 30));
    }
  });

  it('keeps an open widget, its value and its focus', async () => {
    let editor!: HTMLInputElement;
    await setUpBeforeActive(
      (h) => h.columns.set(columns((index) => (index === 30 ? { cell: h.editor() } : {}))),
      async () => {
        await click(cell(5, 30));
        await keyed('{Enter}');
        editor = editorOf(cell(5, 30));
        expect(active()).toBe(editor);
        await userEvent.keyboard('abc');
        // Firefox scrolls to the caret a little after the key: not during the scroll that follows.
        await settled();
      },
    );

    await scrollInline(20 * COLUMN_PX);

    expect(active()).toBe(editor);
    expect(editor.value).toBe('abc');
    expect(editor.tabIndex).toBe(0);
  });

  it('does not take the focus back from an element outside the grid', async () => {
    await setUpBeforeActive();
    active().blur();
    await settled();

    await scrollInline(20 * COLUMN_PX);

    expect(active()).toBe(document.body);
  });
});

describe('WjGrid column window: positions (D6)', () => {
  it('numbers each data cell by its column position, rising in DOM order', async () => {
    await setUp();
    await scrollToColumn(50);

    const cells = Array.from(row(2).querySelectorAll<HTMLElement>('[data-wj-grid-cell]'));
    const indexes = cells.map((element) => Number(element.getAttribute('aria-colindex')));
    expect(indexes).toEqual(dataCells(2).map((index) => index + 1));
    expect(indexes).toEqual([...indexes].sort((a, b) => a - b));
  });

  it('keeps a single Tab stop, the active cell, after the window moves', async () => {
    await setUp();
    const target = cell(2, 3);
    await click(target);

    await scrollToColumn(50);

    const stops = Array.from(grid.querySelectorAll<HTMLElement>('[tabindex="0"]'));
    expect(stops).toEqual([target]);
  });
});

describe('WjGrid column window: scroll (D7)', () => {
  it('renders the right columns in RTL, at the end and in the middle', async () => {
    await setUp((h) => h.dir.set('rtl'));

    await scrollToEnd();
    expect(grid.scrollLeft).toBeLessThan(0);
    expect(dataCells(2)).toContain(COUNT - 1);

    await scrollToColumn(50);
    expect(dataCells(2)).toContain(50);
    expect(dataCells(2)).not.toContain(1);
  });

  it('follows a change of the root font size with no scroll', async () => {
    await setUp((h) => h.width.set('1248px'));
    expect(dataCells(2)).toEqual(range(0, 12));

    document.documentElement.style.fontSize = '32px';
    await settled();

    // The band is now about 38.5 rem: ceil((38.5 + 16) / 8) = 7 columns.
    expect(dataCells(2)).toEqual(range(0, Math.ceil((bandRemAt(32) + OVERSCAN_REM) / 8)));
    expect(dataCells(2).length).toBeLessThan(12);
  });

  it('re-creates no data cell of a row that stays rendered on a vertical scroll', async () => {
    await setUp();
    const before = cell(5, 3);

    grid.scrollTop = 40;
    grid.dispatchEvent(new Event('scroll'));
    await settled();

    expect(cell(5, 3)).toBe(before);
  });
});

function bandRemAt(fontSize: number): number {
  return grid.clientWidth / fontSize;
}

describe('WjGrid column window: containment in content-sized rows (D8)', () => {
  /** Column 0 wraps, with long text in row 1; column 2 is a two-line template that does not. */
  const tallRows = (h: WideHost): void =>
    h.columns.set(
      columns((index) => {
        if (index === 0) {
          return { wrap: true, value: (row) => (row.id === 1 ? LONG : 'short') };
        }
        return index === 2 ? { cell: h.twoLines() } : {};
      }),
    );

  it('does not grow a row for a two-line template without wrap, in or out of the window', async () => {
    await setUp(tallRows);
    expect(grid.classList).toContain('content-rows');
    const height = heightOf(row(2));
    expect(height / REM).toBeCloseTo(2.5, 2);

    await scrollToColumn(50);

    expect(heightOf(row(2))).toBeCloseTo(height, 2);
  });

  it('makes a stuck non-wrapped cell as tall as its row next to a wrapped cell', async () => {
    await setUp((h) => {
      tallRows(h);
      h.pinning.set({ c3: 'start' });
    });

    const stuck = row(3).querySelector<HTMLElement>('[data-wj-grid-cell].stuck')!;
    expect(heightOf(row(3)) / REM).toBeGreaterThan(5);
    expect(Math.abs(heightOf(stuck) - heightOf(row(3)))).toBeLessThanOrEqual(1);
  });

  it('makes a non-wrapped cell as tall as a row raised by rowMinHeight', async () => {
    await setUp((h) => {
      tallRows(h);
      h.rowMinHeight.set(() => 6);
    });

    expect(heightOf(row(2)) / REM).toBeCloseTo(6, 1);
    expect(Math.abs(heightOf(cell(2, 1)) - heightOf(row(2)))).toBeLessThanOrEqual(1);
  });

  it('activates a non-wrapped cell clicked on its lower half in a tall row', async () => {
    await setUp(tallRows);
    const target = cell(3, 1);
    const box = target.getBoundingClientRect();

    const hit = document.elementFromPoint(box.left + box.width / 2, box.bottom - 4)!;
    expect(hit.closest('[data-wj-grid-cell]')).toBe(target);
    await click(hit as HTMLElement);

    expect(active()).toBe(target);
  });

  it('fits a non-wrapped column to the same width as without containment', async () => {
    const longColumn = (wrap: boolean) => (h: WideHost) =>
      h.columns.set(
        columns((index) => {
          if (index === 0) {
            return { wrap, value: () => 'short' };
          }
          return index === 1 ? { resizable: true, value: () => 'a fairly long value' } : {};
        }),
      );
    await setUp(longColumn(false));
    expect(grid.classList).not.toContain('content-rows');
    await fitFromMenu('C1');
    const plain = host.widths()['c1'];
    fixture.destroy();

    await setUp(longColumn(true));
    expect(grid.classList).toContain('content-rows');
    await fitFromMenu('C1');

    expect(plain).toBeGreaterThan(0);
    expect(host.widths()['c1']).toBeCloseTo(plain, 2);
  });
});

/** Opens the header menu of `name` by keyboard and chooses Fit to content. */
async function fitFromMenu(name: string): Promise<void> {
  headerCell(name).focus();
  await settle();
  await press('{Alt>}{ArrowDown}{/Alt}');
  await click(item(T.menuFit));
}

describe('WjGrid column window: keyboard past the window (CUJ 2)', () => {
  const editors = (h: WideHost): void =>
    h.columns.set(
      columns((index) => (index === 0 || index === COUNT - 1 ? { cell: h.editor() } : {})),
    );

  it('Right Arrow from the last column of the window focuses the next one in view', async () => {
    await setUp();
    await click(cell(2, 0));
    const last = Math.max(...dataCells(2));

    for (let i = 0; i <= last; i++) {
      await press('{ArrowRight}');
    }
    await settled();

    const next = cell(2, last + 1);
    expect(active()).toBe(next);
    expect(next.getBoundingClientRect().right).toBeLessThanOrEqual(
      grid.getBoundingClientRect().left + grid.clientLeft + grid.clientWidth + 1,
    );
  });

  it('End, Home and Ctrl+End reach both ends', async () => {
    await setUp();
    await click(cell(2, 0));

    await keyed('{End}');
    expect(active()).toBe(cell(2, COUNT - 1));

    await keyed('{Home}');
    expect(active()).toBe(cell(2, 0));

    await keyed('{Control>}{End}{/Control}');
    expect(active()).toBe(cell(41, COUNT - 1));
  });

  it('End then Enter in one task opens nothing; Enter after the render opens the end cell', async () => {
    await setUp(editors);
    // A click on column 0 would land on its input: reach the cell itself with the keyboard.
    await click(cell(2, 1));
    await keyed('{ArrowLeft}');
    expect(active()).toBe(cell(2, 0));

    keydown({ key: 'End' });
    keydown({ key: 'Enter' });
    await settled();

    expect(active()).toBe(cell(2, COUNT - 1));

    await press('{Enter}');
    expect(active()).toBe(editorOf(cell(2, COUNT - 1)));
  });
});

describe('WjGrid column window: an open cell scrolled away (CUJ 3)', () => {
  it('keeps the widget, its value and focus, then through an order change', async () => {
    await setUp((h) =>
      h.columns.set(columns((index) => (index === 3 ? { cell: h.editor() } : {}))),
    );
    await click(cell(2, 3));
    await press('{Enter}');
    const editor = editorOf(cell(2, 3));
    await userEvent.keyboard('abc');

    await scrollToEnd();
    expect(active()).toBe(editor);
    expect(editor.isConnected).toBe(true);

    const ids = columns().map((c) => c.id);
    host.order.set([...ids.filter((id) => id !== 'c3').slice(0, 50), 'c3', ...ids.slice(51)]);
    await settled();

    expect(active()).toBe(editor);
    expect(editor.value).toBe('abc');
  });
});

describe('WjGrid column window: fit a wide group (CUJ 4)', () => {
  /** A group of the first 20 columns, 160 rem: most of it is out of the window. */
  const wideGroup = (h: WideHost): void => {
    h.groups.set([{ id: 'wide', header: 'Wide' }]);
    h.columns.set(columns((index) => (index < 20 ? { columnGroup: 'wide', resizable: true } : {})));
  };
  const groupIds = range(0, 20).map((index) => `c${index}`);

  function expectFitted(): void {
    expect(Object.keys(host.widths()).sort()).toEqual([...groupIds].sort());
    for (const width of Object.values(host.widths())) {
      expect(width).toBeLessThan(8);
    }
  }

  it('from the group menu', async () => {
    await setUp(wideGroup);
    await click(groupCell('Wide'));

    await press('{Alt>}{ArrowDown}{/Alt}');
    await click(item(T.menuFit));

    expectFitted();
  });

  it("from resize mode's End, with a render between Ctrl+Enter and End", async () => {
    await setUp(wideGroup);
    await click(groupCell('Wide'));

    await press('{Control>}{Enter}{/Control}');
    await press('{End}');
    await press('{Enter}');

    expectFitted();
  });

  it("from a double-click on the group's handle, with a render between the clicks", async () => {
    await setUp(wideGroup);
    const handle = groupCell('Wide').querySelector<HTMLElement>('.resize-handle')!;
    const x = handle.getBoundingClientRect().left + 2;

    fakeDelays();
    for (const detail of [1, 2]) {
      pointer(handle, 'pointerdown', x);
      pointer(handle, 'pointerup', x);
      handle.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
      await settle();
    }
    handle.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    await settle();

    expectFitted();
  });
});

describe('WjGrid column window: other features', () => {
  it('Pinning: windows a paused pin side with the scrolling columns', async () => {
    const pins = Object.fromEntries(range(0, 12).map((index) => [`c${index}`, 'start' as const]));
    await setUp((h) => h.pinning.set(pins));
    expect(grid.querySelectorAll('[role=columnheader].stuck').length).toBe(0);

    await scrollToEnd();

    expect(dataCells(2)).not.toContain(1);
  });

  it('Resizing: a drag that widens a column moves the window on the next render', async () => {
    await setUp((h) => h.columns.set(columns(() => ({ resizable: true }))));
    const handle = headerCell('C0').querySelector<HTMLElement>('.resize-handle')!;
    const from = headerCell('C0').getBoundingClientRect().right;

    pointer(handle, 'pointerdown', from);
    pointer(handle, 'pointermove', from + 32 * REM);
    await settle();

    expect(dataCells(2).length).toBeLessThan(12);
    pointer(handle, 'pointerup', from + 32 * REM);
    await settle();
  });

  it('Moving: shows the dragged column and scrolls at the edge on a windowed grid', async () => {
    await setUp();
    const header = headerCell('C0');
    const start = header.getBoundingClientRect().left + header.offsetWidth / 2;
    const right = grid.getBoundingClientRect().left + grid.clientLeft + grid.clientWidth - 4;

    pointer(header, 'pointerdown', start);
    pointer(header, 'pointermove', start + 2);
    pointer(header, 'pointermove', right);
    await settle();
    expect(headerCell('C0').classList).toContain('wj-grid-lifted');

    // Column 0 is the default active cell and stays; column 1 leaves once the window moves.
    await expect.poll(() => dataCells(2)[1], { timeout: 10_000 }).toBeGreaterThan(1);

    pointer(header, 'pointerup', right);
    header.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: right }));
    await settle();
    expect(host.order().indexOf('c0')).toBeGreaterThan(1);
  });

  it('Tooltip: the focus tooltip follows the active cell while scrolling sideways', async () => {
    await setUp((h) =>
      h.columns.set(columns((index) => (index === 1 ? { value: () => LONG } : {}))),
    );
    fakeDelays();
    await click(cell(2, 0));
    await press('{ArrowRight}');
    const tooltip = grid.querySelector<HTMLElement>('.tooltip')!;
    expect(tooltip.matches(':popover-open')).toBe(true);

    await scrollInline(2 * REM);

    expect(tooltip.matches(':popover-open')).toBe(true);
    const tip = tooltip.getBoundingClientRect();
    const anchor = active().getBoundingClientRect();
    expect(tip.left < anchor.right && tip.right > anchor.left).toBe(true);
  });

  it('Menu: the header menu of a column in the window opens', async () => {
    await setUp((h) => h.columns.set(columns(() => ({ resizable: true }))));
    await scrollToColumn(50);

    headerCell('C52').focus();
    await settle();
    await press('{Alt>}{ArrowDown}{/Alt}');

    expect(item(T.menuFit)).toBeTruthy();
  });

  it('Widgets: a cell scrolled in keeps its tabindex and no mark; an inserted widget is parked', async () => {
    await setUp();
    await scrollToColumn(50);
    const scrolledIn = cell(2, 50);

    expect(scrolledIn.getAttribute('tabindex')).toBe('-1');
    expect(scrolledIn.hasAttribute('data-wj-grid-tabindex')).toBe(false);

    const button = document.createElement('button');
    button.textContent = 'Late';
    scrolledIn.append(button);
    await settle();

    expect(button.getAttribute('tabindex')).toBe('-1');
    expect(button.getAttribute('data-wj-grid-tabindex')).toBe('');
  });

  it('Row height: renders a wrapped column out of the window, with the same row height', async () => {
    const wrapped = (h: WideHost): void =>
      h.columns.set(
        columns((index) =>
          index === 0 ? { wrap: true, value: (row) => (row.id === 1 ? LONG : 'short') } : {},
        ),
      );
    await setUp(wrapped);
    const height = heightOf(row(3));
    expect(height / REM).toBeGreaterThan(5);

    await scrollToEnd();

    expect(findCell(3, 0)).not.toBeNull();
    expect(heightOf(row(3))).toBeCloseTo(height, 2);
  });

  it('growWithRows: windows its data rows', async () => {
    await setUp((h) => {
      h.growWithRows.set(true);
      h.rows.set(rowsOf(5));
    });

    expect(dataCells(2)).toEqual(range(0, 12));
  });
});
