import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn, WjGridDensity } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { active, cell, gridElement, nextFrame, press, settle, useGrid } from './testing/grid-dom';

/*
 * Rows sized by their content in a real browser (#268, PR 2): a wrapping column makes each row as
 * tall as its text, measured as it renders, and what is in view stays put while rows grow. The
 * grid is 27.5 rem tall; comfortable rows are 2.5 rem, the header row too.
 */

interface Note {
  id: number;
  name: string;
  text: string;
}

/** Text that wraps onto several lines in the 8 rem column. */
const LONG = 'many words that wrap '.repeat(6);

function notes(count: number, long: ReadonlySet<number> = new Set()): Note[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    name: `N${id}`,
    text: long.has(id) ? LONG : 'short',
  }));
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Notes"
      [style.height.rem]="27.5"
      [style.display]="hidden() ? 'none' : null"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [density]="density()"
    />
  `,
})
class Host {
  readonly columns = signal<readonly WjGridColumn<Note>[]>([]);
  readonly rows = signal<readonly Note[]>(notes(4));
  readonly rowId = (row: Note) => row.id;
  readonly density = signal<WjGridDensity>('comfortable');
  readonly hidden = signal(false);

  setWrap(wrap: boolean): void {
    this.columns.set([
      { id: 'name', header: 'Name', field: 'name', width: 6 },
      { id: 'text', header: 'Notes', field: 'text', width: 8, wrap },
    ]);
  }
}

async function setUp(rows: readonly Note[], wrap = true): Promise<Host> {
  const fixture = TestBed.createComponent(Host);
  useGrid(fixture);
  fixture.componentInstance.setWrap(wrap);
  fixture.componentInstance.rows.set(rows);
  await settled();
  return fixture.componentInstance;
}

/** Waits for the render, the measure after it, and the render and scroll the measure causes. */
async function settled(): Promise<void> {
  await settle();
  await nextFrame();
  await settle();
}

const REM = 16;

function sizer(): HTMLElement {
  return gridElement().querySelector<HTMLElement>('.sizer')!;
}

/** The rendered body row of the given aria-rowindex. */
function row(ariaRowIndex: number): HTMLElement {
  return sizer().querySelector<HTMLElement>(`:scope > [aria-rowindex="${ariaRowIndex}"]`)!;
}

function heightOf(element: Element): number {
  return element.getBoundingClientRect().height / REM;
}

/** The top of `element` below the top of the grid's box, in rem: where it shows. */
function shownTop(element: Element): number {
  return (element.getBoundingClientRect().top - gridElement().getBoundingClientRect().top) / REM;
}

describe('WjGrid: rows sized by their content (#268)', () => {
  it('makes a row as tall as its wrapped text, and the rows below follow (CUJ 2)', async () => {
    await setUp(notes(4, new Set([1])));

    expect(gridElement().classList).toContain('content-rows');
    expect(heightOf(row(2))).toBeCloseTo(2.5, 2);
    expect(heightOf(row(3))).toBeGreaterThan(5);
    expect(heightOf(row(4))).toBeCloseTo(2.5, 2);
    expect(shownTop(row(4))).toBeCloseTo(shownTop(row(3)) + heightOf(row(3)), 2);
    const total = [2, 3, 4, 5].reduce((sum, index) => sum + heightOf(row(index)), 0);
    expect(heightOf(sizer())).toBeCloseTo(total, 2);
  });

  it('keeps rows of one height without a wrapping column', async () => {
    await setUp(notes(4, new Set([1])), false);

    expect(gridElement().classList).not.toContain('content-rows');
    expect(heightOf(row(3))).toBeCloseTo(2.5, 2);
    expect(row(3).style.minHeight).toBe('');
  });

  it('follows the text when it changes (CUJ 3)', async () => {
    const host = await setUp(notes(4));
    expect(heightOf(row(3))).toBeCloseTo(2.5, 2);

    host.rows.set(notes(4, new Set([1])));
    await settled();
    expect(heightOf(row(3))).toBeGreaterThan(5);

    host.rows.set(notes(4));
    await settled();
    expect(heightOf(row(3))).toBeCloseTo(2.5, 2);
    expect(heightOf(sizer())).toBeCloseTo(10, 2);
  });

  it('keeps the row at the top in place while a row above it grows (D8)', async () => {
    const host = await setUp(notes(200));
    gridElement().scrollTop = 100 * 2.5 * REM;
    await settled();
    const before = shownTop(row(102));

    host.rows.set(notes(200, new Set([97])));
    await settled();

    expect(heightOf(row(99))).toBeGreaterThan(5);
    expect(shownTop(row(102))).toBeCloseTo(before, 1);
  });

  it('measures the rows again in another density', async () => {
    const host = await setUp(notes(4, new Set([1])));
    const comfortable = heightOf(row(3));

    host.density.set('compact');
    await settled();

    expect(heightOf(row(2))).toBeCloseTo(2, 2);
    expect(heightOf(row(3))).toBeLessThan(comfortable);
    expect(heightOf(row(3))).toBeGreaterThan(4);
  });

  it('keeps the heights while the grid is hidden', async () => {
    const host = await setUp(notes(4, new Set([1])));
    const tall = heightOf(row(3));

    host.hidden.set(true);
    await settled();
    host.hidden.set(false);
    await settled();

    expect(heightOf(row(3))).toBeCloseTo(tall, 2);
    expect(heightOf(sizer())).toBeCloseTo(7.5 + tall, 2);
  });

  it('shows all of a tall last row reached with Ctrl+End (D13)', async () => {
    await setUp(notes(50, new Set([49])));
    await userEvent.click(cell(2, 0));
    await settle();

    await press('{Control>}{End}{/Control}');
    await settled();

    const last = active().closest('[role=row]')!;
    expect(last.getAttribute('aria-rowindex')).toBe('51');
    expect(heightOf(last)).toBeGreaterThan(5);
    const bottom = gridElement().getBoundingClientRect().bottom;
    expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(bottom + 1);
  });
});
