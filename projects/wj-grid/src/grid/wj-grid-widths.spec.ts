import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn, WjGridPin } from '@wojciechjablonski/grid-angular';
import { settle, gridElement, useGrid } from './testing/grid-dom';

/*
 * The geometry of the columns (#264, D1): each cell's offset and width, read from the layout, so
 * the specs hold whatever sets the widths, the browser's flex or the solver. The host is short
 * enough in rows to never scroll vertically, and has no frame: its content box is its width.
 */

interface Item {
  id: number;
}

/**
 * One column of each kind: two flexible ones, a capped one, a floored one and a fixed one. The
 * flexible ones share one `flex` and one padding, where the browser's flex and the solver agree.
 */
function declaredColumns(): readonly WjGridColumn<Item>[] {
  return [
    { id: 'name', header: 'Name', value: (row) => row.id },
    { id: 'other', header: 'Other', value: (row) => row.id },
    { id: 'capped', header: 'Capped', value: (row) => row.id, maxWidth: 10 },
    { id: 'floor', header: 'Floor', value: (row) => row.id, minWidth: 12 },
    { id: 'fixed', header: 'Fixed', value: (row) => row.id, width: 8 },
  ];
}

@Component({
  imports: [WjGrid],
  template: `
    <div [attr.dir]="dir()">
      <wj-grid
        ariaLabel="Items"
        style="--wj-grid-frame: 0"
        [style.height.rem]="20"
        [style.width.rem]="width()"
        [columns]="columns()"
        [rows]="rows"
        [rowId]="rowId"
        [pinColumns]="true"
        [widths]="widths()"
        [pinning]="pinning()"
      />
    </div>
  `,
})
class WidthsHost {
  readonly columns = signal(declaredColumns());
  readonly rows: readonly Item[] = [{ id: 1 }, { id: 2 }, { id: 3 }];
  readonly rowId = (row: Item): number => row.id;
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly width = signal(80);
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
}

/** A cell's place in its row, in rem: from the row's start edge, and its width. */
type Geometry = readonly [offset: number, width: number];

/** Layout units are 1/64 px; the solver rounds to 1/64 rem: half a pixel holds both. */
const TOLERANCE_PX = 0.5;

/** The columns of `declaredColumns` in a grid 80 rem wide. */
const AT_80_REM = [
  [0, 62 / 3],
  [62 / 3, 62 / 3],
  [124 / 3, 10],
  [154 / 3, 62 / 3],
  [72, 8],
] as const;

let fixture: ComponentFixture<WidthsHost>;

async function setUp(configure: (host: WidthsHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(WidthsHost);
  useGrid(fixture);
  configure(fixture.componentInstance);
  await settle();
}

function rootFontSize(): number {
  return Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
}

/** The geometry of each cell of a row, in DOM order, in rem. */
function geometryOf(row: Element): Geometry[] {
  const isRtl = getComputedStyle(row).direction === 'rtl';
  const box = row.getBoundingClientRect();
  const rem = rootFontSize();
  return Array.from(row.querySelectorAll('[data-wj-grid-cell]'), (cell) => {
    const rect = cell.getBoundingClientRect();
    const offset = isRtl ? box.right - rect.right : rect.left - box.left;
    return [offset / rem, rect.width / rem] as const;
  });
}

function headerRow(): Element {
  return gridElement().querySelector('.row.header')!;
}

function firstBodyRow(): Element {
  return gridElement().querySelector('[aria-rowindex="2"]')!;
}

/** The header row and the first body row both have `expected`, within half a pixel. */
function expectColumns(expected: readonly Geometry[]): void {
  for (const row of [headerRow(), firstBodyRow()]) {
    const actual = geometryOf(row);
    expect(actual.length).toBe(expected.length);
    actual.forEach(([offset, width], index) => {
      const [expectedOffset, expectedWidth] = expected[index];
      expect(Math.abs(offset - expectedOffset) * rootFontSize()).toBeLessThanOrEqual(TOLERANCE_PX);
      expect(Math.abs(width - expectedWidth) * rootFontSize()).toBeLessThanOrEqual(TOLERANCE_PX);
    });
  }
}

describe('WjGrid widths: flexible, capped, floored and fixed columns', () => {
  it('shares the free space, a capped column frozen at its maxWidth', async () => {
    await setUp((host) => host.width.set(80));

    expectColumns(AT_80_REM);
  });

  it('freezes a floored column at its minWidth and shares the rest', async () => {
    await setUp((host) => host.width.set(50));

    expectColumns([
      [0, 10],
      [10, 10],
      [20, 10],
      [30, 12],
      [42, 8],
    ]);
  });

  it('keeps every column at its minimum below the table minimum width', async () => {
    await setUp((host) => host.width.set(30));

    expectColumns([
      [0, 5],
      [5, 5],
      [10, 5],
      [15, 12],
      [27, 8],
    ]);
  });

  it('lays out from the start edge in a right-to-left page', async () => {
    await setUp((host) => {
      host.dir.set('rtl');
      host.width.set(80);
    });

    expectColumns(AT_80_REM);
  });
});

describe('WjGrid widths: resized, pinned and hidden columns', () => {
  it('fixes a resized column at its width and shares the rest', async () => {
    await setUp((host) => {
      host.width.set(80);
      host.columns.set(
        declaredColumns().map((column) =>
          column.id === 'other' ? { ...column, resizable: true } : column,
        ),
      );
      host.widths.set({ other: 20 });
    });

    expectColumns([
      [0, 21],
      [21, 20],
      [41, 10],
      [51, 21],
      [72, 8],
    ]);
  });

  it('fixes a stuck column at its pinned width', async () => {
    await setUp((host) => {
      host.width.set(80);
      host.pinning.set({ name: 'start' });
    });

    expectColumns([
      [0, 5],
      [5, 28.5],
      [33.5, 10],
      [43.5, 28.5],
      [72, 8],
    ]);
  });

  it('shares the space of a hidden column', async () => {
    await setUp((host) => {
      host.width.set(50);
      host.columns.set(
        declaredColumns().map((column) =>
          column.id === 'floor' ? { ...column, hideBelow: 60 } : column,
        ),
      );
    });

    expectColumns([
      [0, 16],
      [16, 16],
      [32, 10],
      [42, 8],
    ]);
  });
});

describe('WjGrid widths: exact flex ratios', () => {
  it('shares by flex alone, whatever the cell padding', async () => {
    // The browser's flex adds each cell's padding to its share: a resizable column's handle
    // padding and a flex of 2 used to break the ratio by a few pixels.
    await setUp((host) => {
      host.width.set(60);
      host.columns.set([
        { id: 'name', header: 'Name', value: (row) => row.id },
        { id: 'other', header: 'Other', value: (row) => row.id, flex: 2, resizable: true },
      ]);
    });

    expectColumns([
      [0, 20],
      [20, 40],
    ]);
  });
});
