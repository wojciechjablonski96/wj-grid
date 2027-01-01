import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridColumn, type WjGridPin } from '@wojciechjablonski/grid-angular';
import { gridElement, headerCell, settle, useGrid } from './testing/grid-dom';

/* How far in the labels of a tree and of groups start, in a column of any width (#957). */

const REM = 16;
/** One under the other. */
const DEPTH = 6;

interface Part {
  readonly id: number;
  readonly name: string;
  readonly parentId: number | null;
  readonly count: number;
}

const PARTS: readonly Part[] = Array.from({ length: DEPTH }, (_, id) => ({
  id,
  name: `Part ${id}`,
  parentId: id === 0 ? null : id - 1,
  count: id,
}));

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Parts"
      [columns]="columns()"
      [dir]="dir()"
      [groupBy]="groupBy()"
      [parentId]="groupBy().length ? undefined : parentOf"
      [pinning]="pinning()"
      [rowGroupsOpenByDefault]="true"
      [rowId]="rowId"
      [rowSelection]="'multiple'"
      [rowsOpenByDefault]="true"
      [rows]="rows"
      [style.height.rem]="30"
      [style.width.rem]="50"
    />
  `,
})
class IndentHost {
  readonly rows = PARTS;
  readonly rowId = (part: Part): number => part.id;
  readonly parentOf = (part: Part): number | null => part.parentId;
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly width = signal(5);
  readonly isValid = signal(true);
  readonly groupBy = signal<readonly string[]>([]);
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  readonly columns = computed<readonly WjGridColumn<Part>[]>(() => [
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      width: this.width(),
      minWidth: this.width(),
      cellError: this.isValid() ? undefined : () => 'Not a part',
    },
    { id: 'count', header: 'Count', field: 'count', type: 'number', width: 8, groupable: true },
    { id: 'parent', header: 'Parent', field: 'parentId', width: 8, groupable: true },
  ]);
}

async function setUp(configure: (h: IndentHost) => void): Promise<void> {
  const fixture = TestBed.createComponent(IndentHost);
  useGrid(fixture);
  configure(fixture.componentInstance);
  await settle();
}

const rowsShown = (): HTMLElement[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > .row'));

const labels = (): HTMLElement[] =>
  rowsShown().map((row) => row.querySelector<HTMLElement>('.in-group')!);

function edgesOf(element: Element): number[] {
  const { left, right } = element.getBoundingClientRect();
  return [left, right].map((edge) => Math.round(edge));
}

const startOf = (label: HTMLElement): number =>
  Number.parseFloat(getComputedStyle(label).paddingInlineStart) / REM;

/** Every cell of every row is exactly under the header of its column. */
function expectCellsUnderHeaders(): void {
  const headers = ['Name', 'Count', 'Parent'].map((name) => edgesOf(headerCell(name)));
  for (const row of rowsShown()) {
    const cells = Array.from(row.querySelectorAll('[data-col]'));
    expect(cells.map(edgesOf)).toEqual(headers.slice(0, cells.length));
  }
}

describe('the indent of the label column (#957)', () => {
  for (const width of [3, 5, 6, 8, 16]) {
    it(`keeps the cells of a tree under their headers, ${width}rem wide`, async () => {
      await setUp((h) => h.width.set(width));
      expect(rowsShown()).toHaveLength(DEPTH);
      expectCellsUnderHeaders();
    });
  }

  it('does so from right to left, and in a pinned column', async () => {
    await setUp((h) => {
      h.dir.set('rtl');
      h.pinning.set({ name: 'start' });
    });
    expectCellsUnderHeaders();
  });

  it('does so with the sign of a cell that is not valid', async () => {
    await setUp((h) => h.isValid.set(false));
    expect(gridElement().querySelectorAll('.in-group.invalid')).toHaveLength(DEPTH);
    expectCellsUnderHeaders();
  });

  it('leaves room for the start of the text in a narrow column', async () => {
    await setUp((h) => h.width.set(5));
    const starts = labels().map(startOf);
    expect(Math.max(...starts)).toBeLessThanOrEqual(5 - 0.75 - 1);
    expect(starts[1]).toBeGreaterThan(starts[0]);
  });

  it('takes half of a wide column at most, as before', async () => {
    await setUp((h) => h.width.set(10));
    const starts = labels().map((label) => startOf(label) - startOf(labels()[0]));
    expect(starts.at(-1)).toBe(5);
    expect(starts[1]).toBeGreaterThan(0);
  });

  it('shows the whole chevron of a group in a narrow column', async () => {
    await setUp((h) => h.groupBy.set(['parent', 'count']));
    const inner = labels()[1];
    const [left, right] = edgesOf(inner.querySelector('.row-group-toggle')!);
    const [start, end] = edgesOf(inner);
    expect(left).toBeGreaterThanOrEqual(start);
    expect(right).toBeLessThanOrEqual(end - 0.75 * REM);
  });
});
