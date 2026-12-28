import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { active, cell, gridElement, nextFrame, press, settle, useGrid } from './testing/grid-dom';

/*
 * A grid that grows with its rows, in a real browser (#268, PR 4, D9): every row is drawn, the
 * grid has no vertical scroll of its own, and the box around it scrolls. The box is 20 rem tall;
 * rows are comfortable (2.5 rem).
 */

interface Item {
  id: number;
}

const REM = 16;

@Component({
  imports: [WjGrid],
  template: `
    <div class="box" style="height: 20rem; overflow: auto">
      <wj-grid
        ariaLabel="Items"
        growWithRows
        [columns]="columns"
        [rows]="rows()"
        [rowId]="rowId"
        [rowMinHeight]="rowMinHeight()"
      />
      <p style="height: 10rem">After the grid</p>
    </div>
  `,
})
class Host {
  readonly columns: readonly WjGridColumn<Item>[] = [
    { id: 'name', header: 'Name', value: (row) => `Item ${row.id}`, width: 8 },
    { id: 'notes', header: 'Notes', value: (row) => `Notes ${row.id}`, width: 8 },
  ];
  readonly rows = signal<readonly Item[]>(Array.from({ length: 60 }, (_, id) => ({ id })));
  readonly rowId = (row: Item): number => row.id;
  readonly rowMinHeight = signal<((row: Item) => number) | undefined>(undefined);
}

let host: Host;

async function setUp(configure: (h: Host) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(Host);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  await nextFrame();
  await settle();
}

function box(): HTMLElement {
  return gridElement().parentElement!;
}

function bodyRows(): HTMLElement[] {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('[role=row]')).filter(
    (row) => row.querySelector('[role=gridcell]') !== null,
  );
}

/** The data row of the active cell, from 0. */
function activeRow(): number {
  return Number(active().closest('[role=row]')!.getAttribute('aria-rowindex')) - 2;
}

describe('WjGrid: a grid that grows with its rows (#268, D9)', () => {
  it('draws every row, and has no vertical scroll of its own', async () => {
    await setUp();

    expect(bodyRows().length).toBe(60);
    const grid = gridElement();
    expect(grid.scrollHeight).toBeLessThanOrEqual(grid.clientHeight + 1);
    expect(grid.getBoundingClientRect().height / REM).toBeGreaterThan(60 * 2.5);
  });

  it('draws every row of variable height too', async () => {
    await setUp((h) => h.rowMinHeight.set((row) => (row.id % 2 === 0 ? 4 : 2.5)));

    expect(bodyRows().length).toBe(60);
    expect(gridElement().getBoundingClientRect().height / REM).toBeGreaterThan(30 * 4 + 30 * 2.5);
  });

  it('lets the header scroll away with the rows', async () => {
    await setUp();
    const header = gridElement().querySelector<HTMLElement>('.header')!;

    box().scrollTop = 20 * REM;
    await settle();

    expect(header.getBoundingClientRect().bottom).toBeLessThan(box().getBoundingClientRect().top);
  });

  it('pages by the part of the grid the box shows, and keeps the active cell in view', async () => {
    await setUp();
    await userEvent.click(cell(2, 0));

    await press('{PageDown}');
    await settle();

    // 20 rem shown, 2.5 rem rows: about 8 rows down, never the whole grid.
    expect(activeRow()).toBeGreaterThanOrEqual(6);
    expect(activeRow()).toBeLessThanOrEqual(9);
    const shown = box().getBoundingClientRect();
    const target = active().getBoundingClientRect();
    expect(target.top).toBeGreaterThanOrEqual(shown.top - 1);
    expect(target.bottom).toBeLessThanOrEqual(shown.bottom + 1);
  });
});
