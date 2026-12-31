import { Injector, effect, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { BodyColumn } from '../core/logic/body-columns';
import type { ActiveCell } from '../core/logic/grid-navigation';
import type { PinLayout, PinSide } from '../core/logic/pin-layout';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import { ColumnWindow, OVERSCAN_REM } from './column-window';

/*
 * The window of a data row (#267, § 3): which columns it renders and when it emits. The grid's
 * behaviour with it is in wj-grid-column-window.spec.ts.
 */

interface Spec {
  readonly wrap?: boolean;
  readonly rowHeader?: boolean;
}

function resolved(
  count: number,
  specs: Record<number, Spec> = {},
): WjGridResolvedColumn<unknown>[] {
  return Array.from(
    { length: count },
    (_, index) =>
      ({
        id: `c${index}`,
        rowHeader: specs[index]?.rowHeader ?? false,
        source: { id: `c${index}`, header: `C${index}`, wrap: specs[index]?.wrap },
      }) as unknown as WjGridResolvedColumn<unknown>,
  );
}

function pins(sides: Record<string, PinSide> = {}, start = 0, end = 0): PinLayout {
  return {
    side: new Map(Object.entries(sides)),
    offset: new Map(),
    edges: new Set(),
    start,
    end,
  };
}

function cellFocus(column: number): ActiveCell {
  return {
    kind: 'cell',
    row: 1,
    column,
    rowKey: 0,
    columnId: `c${column}`,
    place: { section: 'data', index: 0 },
    mode: 'navigation',
  };
}

/** 100 columns of 8 rem, a band of 80 rem, at scroll 0, unless a test changes them. */
function setUp(count = 100) {
  const inputs = {
    resolved: signal(resolved(count)),
    solvedWidths: signal<readonly number[]>(Array.from({ length: count }, () => 8)),
    pinLayout: signal(pins()),
    contentWidthRem: signal(80),
    scroll: signal(0),
    active: signal<ActiveCell | null>(null),
    fitSubject: signal<readonly string[]>([]),
    labelColumn: signal<string | null>(null),
    draggedIds: signal<ReadonlySet<string>>(new Set()),
  };
  return { inputs, window: new ColumnWindow(inputs) };
}

function cells(columns: readonly BodyColumn[]): number[] {
  return columns.flatMap((column) => (column.kind === 'cell' ? [column.position] : []));
}

function range(first: number, end: number): number[] {
  return Array.from({ length: end - first }, (_, index) => first + index);
}

describe('ColumnWindow', () => {
  it('renders the columns that meet the band and the overscan, with no trailing gap (D3)', () => {
    const { window } = setUp();

    const count = Math.ceil((80 + OVERSCAN_REM) / 8);
    expect(cells(window.columns())).toEqual(range(0, count));
    expect(window.columns().some((column) => column.kind === 'gap')).toBe(false);
  });

  it('renders every column until the widths are solved (D3)', () => {
    const { inputs, window } = setUp();
    inputs.contentWidthRem.set(Infinity);

    expect(cells(window.columns())).toEqual(range(0, 100));
  });

  it('starts with a gap of the columns before the window once scrolled (D5)', () => {
    const { inputs, window } = setUp();
    inputs.scroll.set(400);

    const [gap, ...rest] = window.columns();
    const first = Math.floor((400 - OVERSCAN_REM) / 8);
    expect(gap).toEqual({ kind: 'gap', key: `gap:c${first}`, width: first * 8 });
    expect(cells(rest)).toEqual(range(first, Math.ceil((480 + OVERSCAN_REM) / 8)));
  });

  it('keeps the stuck columns and takes their widths off the band (D4)', () => {
    const { inputs, window } = setUp();
    inputs.pinLayout.set(pins({ c0: 'start', c99: 'end' }, 8, 8));
    inputs.scroll.set(400);

    const rendered = cells(window.columns());
    expect(rendered[0]).toBe(0);
    expect(rendered.at(-1)).toBe(99);
    // The band is 64 rem: the window ends where the scroll plus 64 plus the overscan does.
    expect(rendered.at(-2)).toBe(Math.ceil((400 + 64 + OVERSCAN_REM) / 8));
  });

  it('keeps the active cell, wrapped, row-header and fit columns, not a group (D4)', () => {
    const { inputs, window } = setUp();
    inputs.resolved.set(resolved(100, { 50: { wrap: true }, 60: { rowHeader: true } }));
    inputs.active.set(cellFocus(40));
    inputs.fitSubject.set(['c70', 'c71']);

    expect(cells(window.columns()).filter((position) => position > 20)).toEqual([
      40, 50, 60, 70, 71,
    ]);

    inputs.active.set({ kind: 'group', row: 0, column: 40 } as unknown as ActiveCell);
    expect(cells(window.columns())).not.toContain(40);
  });

  it('keeps the dragged columns, whose place can be far from the pointer (#947, D1)', () => {
    const { inputs, window } = setUp();
    inputs.draggedIds.set(new Set(['c70', 'c71']));

    expect(cells(window.columns()).filter((position) => position > 20)).toEqual([70, 71]);

    inputs.draggedIds.set(new Set());
    expect(cells(window.columns())).not.toContain(70);
  });

  it('keeps columns by id, so a move keeps the same columns (D4)', () => {
    const { inputs, window } = setUp();
    inputs.active.set(cellFocus(40));
    inputs.resolved.update((columns) => [columns[40], ...columns.filter((_, at) => at !== 40)]);

    const kept = window.columns().find((column) => column.key === 'col:c40');
    expect(kept).toEqual({ kind: 'cell', key: 'col:c40', position: 0 });
  });

  it('emits nothing new for a scroll that keeps the same columns (D7)', () => {
    const { inputs, window } = setUp();
    inputs.scroll.set(1);
    const emitted: (readonly BodyColumn[])[] = [];
    TestBed.runInInjectionContext(() =>
      effect(() => emitted.push(window.columns()), { injector: TestBed.inject(Injector) }),
    );
    TestBed.tick();

    inputs.scroll.set(2);
    TestBed.tick();
    inputs.scroll.set(3);
    TestBed.tick();
    expect(emitted).toHaveLength(1);

    inputs.scroll.set(9);
    TestBed.tick();
    expect(emitted).toHaveLength(2);
  });
});
