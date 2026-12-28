import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, WjGridColumn } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { active, cell, gridElement, nextFrame, press, settle, useGrid } from './testing/grid-dom';
import { Person, people } from './testing/people';

/*
 * Rows of given heights in a real browser (#268, PR 1): placement, text alignment, the active row
 * out of view and Page keys. The grid is 27.5 rem tall; comfortable rows are 2.5 rem.
 */

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="27.5"
      [columns]="columns"
      [rows]="rows()"
      [rowId]="rowId"
      [rowMinHeight]="rowMinHeight()"
    />
  `,
})
class Host {
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'age', header: 'Age', field: 'age', type: 'number' },
  ];
  readonly rows = signal<readonly Person[]>(people(4));
  readonly rowId = (row: Person) => row.id;
  readonly rowMinHeight = signal<((row: Person) => number) | undefined>(undefined);
}

async function setUp(
  rowMinHeight: ((row: Person) => number) | undefined,
  count = 4,
): Promise<Host> {
  const fixture = TestBed.createComponent(Host);
  useGrid(fixture);
  fixture.componentInstance.rows.set(people(count));
  fixture.componentInstance.rowMinHeight.set(rowMinHeight);
  await settle();
  return fixture.componentInstance;
}

function sizer(): HTMLElement {
  return gridElement().querySelector<HTMLElement>('.sizer')!;
}

/** The rendered body rows, in DOM order. */
function bodyRows(): HTMLElement[] {
  return Array.from(sizer().querySelectorAll<HTMLElement>(':scope > [role=row]'));
}

/** The top of `element` below the top of the body, in rem. */
function topInBody(element: Element): number {
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return (element.getBoundingClientRect().top - sizer().getBoundingClientRect().top) / rem;
}

/** The top of the first line of text in `element`, below the top of its row, in px. */
function textTop(element: HTMLElement): number {
  const range = document.createRange();
  range.selectNodeContents(element);
  const row = element.closest('[role=row]')!;
  return range.getClientRects()[0].top - row.getBoundingClientRect().top;
}

describe('WjGrid: rows of given heights (#268)', () => {
  it('places each row below the rows above it, by their heights (CUJ 1)', async () => {
    await setUp((row) => (row.id === 1 ? 5 : 0));

    expect(gridElement().classList).toContain('variable-rows');
    expect(sizer().style.height).toBe('12.5rem');
    expect(bodyRows().map((row) => topInBody(row))).toEqual([0, 2.5, 7.5, 10]);
    expect(bodyRows().map((row) => row.style.height)).toEqual([
      '2.5rem',
      '5rem',
      '2.5rem',
      '2.5rem',
    ]);
  });

  it('puts the text of a taller row on its first line, level with the other rows', async () => {
    await setUp((row) => (row.id === 1 ? 5 : 0));

    expect(textTop(cell(3, 0))).toBeCloseTo(textTop(cell(2, 0)), 0);
  });

  it('keeps fixed rows as they were, without the function', async () => {
    await setUp(undefined);

    expect(gridElement().classList).not.toContain('variable-rows');
    expect(sizer().style.paddingTop).toBe('');
    expect(bodyRows()[2].style.transform).toBe('translateY(5rem)');
    expect(bodyRows()[2].style.height).toBe('');
  });

  it('pads the body above the first rendered row when scrolled', async () => {
    // Rows of 5 and 2.5 rem in turn: row 40 starts at 150 rem, the window at row 34 (127.5 rem).
    await setUp((row) => (row.id % 2 === 0 ? 5 : 0), 200);

    gridElement().scrollTop = 150 * 16;
    await nextFrame();
    await settle();
    // The active row (row 1) stays rendered first, out of the flow.
    const inFlow = () => bodyRows().find((row) => !row.classList.contains('detached'))!;

    expect(inFlow().getAttribute('aria-rowindex')).toBe('36');
    expect(sizer().style.paddingTop).toBe('127.5rem');
    expect(topInBody(inFlow())).toBeCloseTo(127.5, 3);
  });

  it('keeps the active row out of view at its offset, outside the flow', async () => {
    await setUp((row) => (row.id === 0 ? 5 : 0), 200);
    await userEvent.click(cell(2, 0));
    await settle();

    gridElement().scrollTop = 200 * 16;
    await nextFrame();
    await settle();

    const kept = bodyRows()[0];
    expect(kept.getAttribute('aria-rowindex')).toBe('2');
    expect(kept.classList).toContain('detached');
    expect(getComputedStyle(kept).position).toBe('absolute');
    expect(topInBody(kept)).toBeCloseTo(0, 3);
    expect(topInBody(bodyRows()[1])).toBeGreaterThan(100);
  });

  it('moves at least one row with PageDown from a row taller than the page', async () => {
    await setUp((row) => (row.id === 0 ? 40 : 0), 50);
    await userEvent.click(cell(2, 0));
    await settle();

    await press('{PageDown}');

    expect(active().closest('[role=row]')?.getAttribute('aria-rowindex')).toBe('3');
  });
});
