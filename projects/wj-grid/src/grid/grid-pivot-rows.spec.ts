import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  WjGridCard,
  type WjGridColumn,
  WjGridRowGroupLabel,
} from '@wojciechjablonski/grid-angular';
import { WjGridPivotPanel } from '../features/pivot/wj-grid-pivot';
import { rightClick } from './testing/cell-menu';
import {
  active,
  cell,
  elapse,
  fakeDelays,
  gridElement,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';
import {
  BY_YEAR,
  type PivotHost,
  SHIFTS,
  SHIFT_COLUMNS,
  type Shift,
  pivotTable,
  showPivot,
} from './testing/pivot-host';

const PATH_OF_A = '[["ward","A"]]';

const twoLevels = (host: PivotHost) => host.groupBy.set(['ward', 'role']);

/** Focuses a cell as people do. */
async function focusCell(ariaRowIndex: number, column: number): Promise<void> {
  mouseDown(cell(ariaRowIndex, column));
  release();
  await settle();
}

/** A function of the app that a pivot must not call. */
const refuse = (): never => {
  throw new Error('asked about a row of the pivot');
};

@Component({
  imports: [WjGrid, WjGridCard, WjGridPivotPanel, WjGridRowGroupLabel],

  template: `
    <wj-grid
      #grid
      ariaLabel="Shifts"
      rowGroupFooters
      [cardBelow]="cardBelow()"
      [cellMenu]="refuse"
      [columns]="columns"
      [groupBy]="['ward']"
      [isFullWidthRow]="refuse"
      [pinnedBottomRows]="rows"
      [pinnedTopRows]="rows"
      [pivot]="pivot()"
      [rowClass]="refuse"
      [rowId]="rowId"
      [rowMinHeight]="refuse"
      [rows]="rows"
      [style.height.rem]="40"
      [style.width.rem]="60"
    >
      <ng-template wjGridRowGroupLabel let-label>{{ label }}!</ng-template>
      <ng-template wjGridCard>{{ refuse() }}</ng-template>
    </wj-grid>
    <wj-grid-pivot [for]="grid" />
  `,
})
class RefusingHost {
  readonly rows = SHIFTS;
  readonly pivot = signal(BY_YEAR);
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly columns: readonly WjGridColumn<Shift>[] = SHIFT_COLUMNS.map((column) => ({
    ...column,
    cellClass: refuse,
    tooltip: refuse,
  }));
  protected readonly refuse = refuse;
  readonly rowId = (row: Shift): number => row.id;
}

describe('WjGrid: the rows of a pivot (#888)', () => {
  describe('from the keyboard', () => {
    it('passes over the label of a group with nothing inside', async () => {
      const { host } = await showPivot(twoLevels);
      await focusCell(3, 0);
      expect(active().textContent).toContain('Doctor');

      await press('{Enter}');
      expect(host.openRowGroups()).toEqual({});
      await press('{ArrowRight}');
      expect(active()).toBe(cell(3, 1));
      await press('{ArrowLeft}{ArrowLeft}');
      expect(active().textContent).toContain('A');
      expect(active()).toBe(cell(2, 0));
      expect(host.openRowGroups()).toEqual({});
    });

    it('closes and opens a group with groups inside', async () => {
      const { host } = await showPivot(twoLevels);
      await focusCell(2, 0);

      await press('{ArrowLeft}');
      expect(host.openRowGroups()).toEqual({ [PATH_OF_A]: false });
      await press('{Enter}');
      expect(host.openRowGroups()).toEqual({ [PATH_OF_A]: true });
    });

    it('reaches the last row, which has a row header and does nothing', async () => {
      const { host } = await showPivot();
      await focusCell(2, 0);
      await press('{Control>}{End}{/Control}');
      expect(active().textContent.trim()).toBe('27');

      await press('{Home}');
      expect(active().textContent.trim()).toBe('Total');
      expect(active().getAttribute('role')).toBe('rowheader');
      await press('{Enter}');
      expect(host.openRowGroups()).toEqual({});
      expect(active().closest('[role=row]')!.getAttribute('aria-rowindex')).toBe('5');
      expect(active().closest('[aria-rowcount]')!.getAttribute('aria-rowcount')).toBe('5');
    });
  });

  it('marks and opens nothing in the last row', async () => {
    await showPivot();
    const total = cell(5, 3);
    expect(total.hasAttribute('aria-selected')).toBe(false);
    expect(total.closest('[role=row]')!.hasAttribute('aria-selected')).toBe(false);
  });

  it('writes only the groups that can open, when all are closed', async () => {
    const { host } = await showPivot(twoLevels);
    host.api.closeAllRowGroups();
    await settle();

    expect(Object.keys(host.openRowGroups()).sort()).toEqual([
      '[["ward","A"]]',
      '[["ward","B"]]',
      '[["ward","C"]]',
    ]);
  });

  it('asks the app nothing about its rows', async () => {
    fakeDelays();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(RefusingHost);
    useGrid(fixture);
    await settle();
    expect(pivotTable()).toEqual([
      'A! | 8 | 4 | 12',
      'B! | 2 | 6 | 8',
      'C! | 7 | · | 7',
      'Total | 17 | 10 | 27',
    ]);

    const total = Array.from(gridElement().querySelectorAll<HTMLElement>('[role=gridcell]')).at(
      -1,
    )!;
    expect(total.textContent.trim()).toBe('27');
    mouseDown(total);
    release();
    total.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    await elapse();
    await rightClick(total);
    expect(document.querySelector('[role=menu]')).toBeNull();

    fixture.componentInstance.cardBelow.set(100);
    await settle();
    expect(gridElement().textContent).toContain('Total');
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('gives the boxes of the rows a place before the labels', async () => {
    const { host } = await showPivot((host) => {
      host.rowSelection.set('multiple');
      host.columns.set([{ id: 'box', header: 'Choose', rowSelector: true }, ...SHIFT_COLUMNS]);
    });
    const boxes = gridElement().querySelectorAll<HTMLInputElement>('.sizer input[type=checkbox]');
    expect(boxes).toHaveLength(3);
    expect(pivotTable().at(-1)).toBe('· | Total | 17 | 10 | 27');

    boxes[0].click();
    await settle();
    expect(host.api.getState()).toBeDefined();
    expect(boxes[0].checked).toBe(true);
  });

  it('turns pages of groups', async () => {
    await showPivot((host) => host.pageSize.set(2));
    expect(pivotTable()).toEqual([
      'A (3) | 8 | 4 | 12',
      'B (3) | 2 | 6 | 8',
      'Total | 17 | 10 | 27',
    ]);
    document
      .querySelector<HTMLButtonElement>('wj-grid-paginator button[aria-label*=Next]')!
      .click();
    await settle();
    expect(pivotTable()).toEqual(['C (1) | 7 | · | 7', 'Total | 17 | 10 | 27']);
  });

  it('is a card for each group and one of its own, with the whole names', async () => {
    await showPivot((host) => host.cardBelow.set(100));
    const cards = Array.from(gridElement().querySelectorAll('.card'), (card) =>
      card.textContent.trim().replaceAll(/\s+/g, ' '),
    );
    expect(cards).toHaveLength(4);
    expect(cards[0]).toContain('2025, Sum of Hours');
    expect(cards[2]).toContain('C');
    expect(cards[2]).not.toContain('2026');
    expect(cards[3]).toMatch(/^Total.*27$/);
  });

  it('makes no room for a box in the card of the totals', async () => {
    await showPivot((host) => {
      host.cardBelow.set(100);
      host.rowSelection.set('multiple');
      host.columns.set([{ id: 'box', header: 'Choose', rowSelector: true }, ...SHIFT_COLUMNS]);
    });
    const cards = Array.from(gridElement().querySelectorAll('.card'));

    expect(cards.map((card) => card.classList.contains('selectable'))).toEqual([
      ...[true, true, true],
      false,
    ]);
  });

  it('is saved and restored with the state', async () => {
    const { host } = await showPivot((host) => {
      host.pivot.set(null);
      host.groupBy.set([]);
    });
    host.api.setState({ groupBy: ['ward'], pivot: BY_YEAR });
    await settle();
    expect(pivotTable()).toHaveLength(4);
    expect(host.api.getState().pivot).toEqual(BY_YEAR);
  });
});
