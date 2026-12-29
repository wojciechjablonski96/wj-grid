import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn, WjGridColumnGroup } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  cell,
  focusInPlace,
  gridElement,
  groupCell,
  headerCell,
  nextFrame,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';

/*
 * Header and group labels that wrap, in a real browser (#268, PR 3, D10 and D11): a long label
 * makes its header row taller, the header block follows, and the body scrolls and pages below it.
 * The grid is 27.5 rem tall, with comfortable rows; the columns are 8 rem wide.
 */

interface Item {
  id: number;
}

/** A label that wraps onto several lines in an 8 rem column. */
const LONG = 'A heading long enough to wrap onto several lines';

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Items"
      [style.height.rem]="27.5"
      [columns]="columns()"
      [columnGroups]="groups()"
      [rows]="rows"
      [rowId]="rowId"
    />
  `,
})
class Host {
  readonly columns = signal<readonly WjGridColumn<Item>[]>([]);
  readonly groups = signal<readonly WjGridColumnGroup[]>([]);
  readonly rows: Item[] = Array.from({ length: 100 }, (_, id) => ({ id }));
  readonly rowId = (row: Item): number => row.id;

  label(notes: string, group?: string): void {
    const value = (row: Item): string => `${row.id}`;
    const columnGroup = group === undefined ? undefined : 'g';
    this.columns.set([
      { id: 'name', header: 'Name', value, width: 8, columnGroup },
      { id: 'notes', header: notes, value, width: 8, columnGroup },
    ]);
    this.groups.set(group === undefined ? [] : [{ id: 'g', header: group }]);
  }
}

let host: Host;

async function setUp(notes: string, group?: string): Promise<void> {
  const fixture = TestBed.createComponent(Host);
  useGrid(fixture);
  host = fixture.componentInstance;
  host.label(notes, group);
  await settled();
}

/** Waits for the render, the measure of the header rows after it, and the render it causes. */
async function settled(): Promise<void> {
  await settle();
  await nextFrame();
  await settle();
}

const REM = 16;

function heightOf(element: Element): number {
  return element.getBoundingClientRect().height / REM;
}

/** The header rows, group rows first. */
function headerRows(): HTMLElement[] {
  return Array.from(gridElement().querySelectorAll<HTMLElement>('.header'));
}

/** The bottom of the header block, in px from the top of the page. */
function headerBottom(): number {
  return headerRows().at(-1)!.getBoundingClientRect().bottom;
}

function blockHeight(): number {
  return headerRows().reduce((sum, row) => sum + heightOf(row), 0);
}

/** The data row of the active cell, from 0. */
function activeRow(): number {
  return Number(active().closest('[role=row]')!.getAttribute('aria-rowindex')) - 2;
}

describe('WjGrid: header labels that wrap (#268, D10)', () => {
  it('keeps the header height while every label fits on one line', async () => {
    await setUp('Notes');

    expect(heightOf(headerRows()[0])).toBeCloseTo(heightOf(cell(2, 0).closest('[role=row]')!), 2);
  });

  it('makes the header row as tall as its longest label, every cell with it', async () => {
    await setUp('Notes');
    const oneLine = heightOf(headerRows()[0]);

    host.label(LONG);
    await settled();

    expect(heightOf(headerRows()[0])).toBeGreaterThan(oneLine + 1);
    expect(heightOf(headerCell('Name'))).toBeCloseTo(heightOf(headerCell(LONG)), 2);
    expect(headerCell(LONG).textContent).not.toContain('…');
  });

  it('scrolls the body below the taller header block (D10)', async () => {
    await setUp(LONG);
    // The padding is that of a data cell: a header needs none (#789, D8).
    focusInPlace(cell(2, 0));
    await settled();

    const padding = Number.parseFloat(getComputedStyle(gridElement()).scrollPaddingTop) / REM;
    expect(padding).toBeCloseTo(blockHeight(), 1);
  });

  it('pages by the rows below the taller header block, and shows the cell whole (D11)', async () => {
    await setUp('Notes');
    await userEvent.click(cell(2, 0));
    await press('{PageDown}');
    const oneLinePage = activeRow();

    host.label(LONG);
    await settled();
    await userEvent.click(cell(2, 0));
    await press('{PageDown}');
    await settled();

    expect(activeRow()).toBeLessThan(oneLinePage);
    expect(active().getBoundingClientRect().top).toBeGreaterThanOrEqual(headerBottom() - 1);
  });

  it('wraps a long group label, and its row grows with it', async () => {
    await setUp('Notes', 'Short');
    const oneLine = heightOf(headerRows()[0]);

    host.label('Notes', LONG);
    await settled();

    expect(heightOf(headerRows()[0])).toBeGreaterThan(oneLine + 1);
    expect(heightOf(groupCell(LONG))).toBeCloseTo(heightOf(headerRows()[0]), 1);
    expect(blockHeight()).toBeGreaterThan(2 * oneLine + 1);
  });
});
