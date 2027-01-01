import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridColumn } from '@wojciechjablonski/grid-angular';
import { cell, gridElement, settle, useGrid } from './testing/grid-dom';

/* Which texts of a real grid are taken as cut, in every engine (#789, D4). */

interface Shift {
  readonly id: number;
  readonly person: string;
  readonly change: number;
}

const LATIN = 'Responsible for the whole of the night shift';
const HEBREW = 'מנהל משמרת בכיר מאוד מאוד מאוד';

const SHIFTS: readonly Shift[] = [
  { id: 1, person: LATIN, change: -5 },
  { id: 2, person: HEBREW, change: 3 },
];

const WRAPPED: WjGridColumn<Shift> = {
  id: 'person',
  header: 'Person of the whole night shift',
  field: 'person',
  width: 9,
  wrap: true,
};

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Shifts"
      growWithRows
      [columns]="columns()"
      [dir]="dir()"
      [isCellChanged]="isChanged"
      [parentId]="isTree() ? noParent : undefined"
      [rowId]="rowId"
      [rows]="rows"
      [style.width.rem]="40"
    />
  `,
})
class CutTextsHost {
  readonly rows = SHIFTS;
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly isTree = signal(false);
  readonly columns = signal<readonly WjGridColumn<Shift>[]>([
    WRAPPED,
    { id: 'change', header: 'Change', field: 'change', type: 'number' },
  ]);
  readonly noParent = (): null => null;
  readonly rowId = (row: Shift): number => row.id;
  readonly isChanged = (row: Shift, columnId: string): boolean =>
    row.id === 1 && columnId === 'change';
}

describe.each(['ltr', 'rtl'] as const)('WjGrid, the texts that are cut, %s (#789, D4)', (dir) => {
  let fixture: ComponentFixture<CutTextsHost>;

  async function setUp(change?: (host: CutTextsHost) => void): Promise<void> {
    fixture = TestBed.createComponent(CutTextsHost);
    fixture.componentInstance.dir.set(dir);
    change?.(fixture.componentInstance);
    useGrid(fixture);
    await settle();
  }

  afterEach(() => fixture.destroy());

  /** The tooltip that `target` shows when it gets the focus. */
  async function tooltipOf(target: HTMLElement): Promise<string | null> {
    target.focus();
    await settle();
    return gridElement().querySelector('.tooltip:popover-open')?.textContent ?? null;
  }

  it('shows no tooltip for a header and cells on more lines', async () => {
    await setUp();
    for (const row of [1, 2, 3]) {
      const lines =
        cell(row, 0).clientHeight / Number.parseFloat(getComputedStyle(cell(row, 0)).lineHeight);
      expect(lines).toBeGreaterThan(1.9);
      expect(await tooltipOf(cell(row, 0))).toBeNull();
    }
  });

  it('shows no tooltip for the names of a tree on more lines', async () => {
    await setUp((host) => host.isTree.set(true));
    expect(await tooltipOf(cell(2, 0))).toBeNull();
    expect(await tooltipOf(cell(3, 0))).toBeNull();
  });

  it('shows no tooltip for a changed value as wide as its cell', async () => {
    // Without a column that wraps, whose rows give the other cells no size of their own.
    await setUp((host) => host.columns.update(([, change]) => [change]));
    const changed = cell(2, 0);
    expect(changed.querySelector('.cell-changed')).not.toBeNull();
    changed.style.cssText += '; flex: none; min-width: 0; width: max-content';
    expect(changed.clientWidth).toBeGreaterThan(0);
    expect(await tooltipOf(changed)).toBeNull();
  });

  it.each([LATIN, HEBREW])('shows the header "%s" that has no room at all', async (header) => {
    await setUp((host) =>
      host.columns.set([
        { ...WRAPPED, header, width: 1.25, wrap: false, sortable: true, resizable: true },
        { id: 'change', header: 'Change', field: 'change' },
      ]),
    );
    const name = cell(1, 0).querySelector<HTMLElement>('.header-text')!;
    expect(name.clientWidth).toBe(0);
    expect(await tooltipOf(cell(1, 0))).toBe(header);
  });
});
