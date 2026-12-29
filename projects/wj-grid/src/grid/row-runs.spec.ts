import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridSortKey,
  WjGridRowDetail,
} from '@wojciechjablonski/grid-angular';
import { clipboardEvent } from './testing/clipboard';
import { cell, gridElement, press, settle, useGrid } from './testing/grid-dom';

/* A value shown once for the rows that repeat it (#288, D1 to D3), on a real grid. */

interface Shift {
  readonly id: number;
  readonly unit: string;
  readonly role: string;
}

const UNITS = ['A', 'A', 'A', 'B', 'B', 'C'];
const shifts = (units: readonly string[] = UNITS): readonly Shift[] =>
  units.map((unit, id) => ({ id, unit, role: id % 2 === 0 ? 'Nurse' : 'Cook' }));

@Component({
  imports: [WjGrid, WjGridRowDetail],
  template: `
    <wj-grid
      ariaLabel="Shifts"
      cellSelection
      striped
      [cardBelow]="cards() ? 100 : undefined"
      [columns]="columns()"
      [groupBy]="groupBy()"
      [growWithRows]="grow()"
      [rowGroupsOpenByDefault]="true"
      [pinnedTopRows]="pinnedRows()"
      [rowId]="rowId"
      [rows]="rows()"
      [style.height.rem]="grow() ? null : 12.5"
      [style.width.rem]="40"
      [(openRowDetails)]="open"
      [(sort)]="sort"
      (cellsChange)="onCells($event)"
    >
      @if (hasDetails()) {
        <ng-template [wjGridRowDetail]="rows()">Detail</ng-template>
      }
    </wj-grid>
  `,
})
class RunsHost {
  readonly rows = signal(shifts());
  readonly pinnedRows = signal<readonly Shift[]>([]);
  readonly rowId = (row: Shift): number => row.id;
  readonly cards = signal(false);
  readonly grow = signal(true);
  readonly hasDetails = signal(false);
  readonly groupBy = signal<readonly string[]>([]);
  readonly open = signal<Readonly<Record<string, boolean>>>({});
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly columns = signal<readonly WjGridColumn<Shift>[]>([
    { id: 'id', header: 'Id', field: 'id', type: 'number', sortable: true },
    { id: 'unit', header: 'Unit', field: 'unit', spanRows: true, editable: true, groupable: true },
    { id: 'role', header: 'Role', field: 'role', sortable: true },
  ]);

  onCells({ changes }: WjGridCellsChange<Shift>): void {
    this.rows.update((rows) =>
      rows.map((row) => {
        const change = changes.find((one) => one.row.id === row.id);
        return change ? { ...row, [change.columnId]: change.value } : row;
      }),
    );
  }
}

let host: RunsHost;

async function setUp(configure: (h: RunsHost) => void = () => undefined): Promise<void> {
  const fixture: ComponentFixture<RunsHost> = TestBed.createComponent(RunsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const UNIT = 1;
const drawnUnits = (): HTMLElement[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>(`.sizer [data-col="${UNIT}"]`));
/** What a user sees in the column, `''` for a hidden value. */
const seen = (): string[] =>
  drawnUnits().map((one) => {
    const value = one.querySelector('.run-value') ?? one;
    return getComputedStyle(value).opacity === '0' ? '' : value.textContent!.trim();
  });
const read = (): string[] => drawnUnits().map((one) => one.textContent!.trim());
/** The rows whose cell covers the line under it. */
const withoutLine = (): number[] =>
  drawnUnits()
    .filter((one) => {
      const row = one.parentElement!.getBoundingClientRect();
      return one.getBoundingClientRect().bottom > row.bottom - 0.5;
    })
    .map((one) => Number(one.dataset['row']));

describe('spanRows (#288)', () => {
  it('shows a value once, and a screen reader reads it in each row', async () => {
    await setUp();
    expect(seen()).toEqual(['A', '', '', 'B', '', 'C']);
    expect(read()).toEqual(UNITS);
    expect(withoutLine()).toEqual([1, 2, 4]);
  });

  it('has no stripes in a run, and keeps the tint of its row', async () => {
    await setUp();
    const imagesOf = (cells: readonly HTMLElement[]): Set<string> =>
      new Set(cells.map((one) => getComputedStyle(one).backgroundImage));
    // The mouse tints a row too: not left on one by another spec.
    await userEvent.hover(cell(1, UNIT));
    const inRuns = gridElement().querySelectorAll<HTMLElement>('.in-run');
    expect(imagesOf(Array.from(inRuns)).size).toBe(1);
    cell(3, 0).focus();
    await press('{ArrowRight}{ArrowRight}');
    expect(imagesOf([cell(3, UNIT)])).not.toEqual(imagesOf([cell(6, UNIT)]));
  });

  it('shows the value of the cell with the focus', async () => {
    await setUp();
    cell(3, UNIT).focus();
    await settle();
    expect(seen()).toEqual(['A', 'A', '', 'B', '', 'C']);
    await press('{ArrowDown}');
    expect(seen()).toEqual(['A', '', 'A', 'B', '', 'C']);
  });

  it('follows a sort', async () => {
    await setUp();
    host.sort.set([{ columnId: 'role', direction: 'asc' }]);
    await settle();
    expect(read()).toEqual(['A', 'B', 'C', 'A', 'A', 'B']);
    expect(seen()).toEqual(['A', 'B', 'C', 'A', '', 'B']);
  });

  it('is split by an edit of one of its rows', async () => {
    await setUp();
    cell(3, UNIT).focus();
    await press('X{Enter}');
    cell(2, 0).focus();
    await settle();
    expect(seen()).toEqual(['A', 'X', 'A', 'B', '', 'C']);
  });

  it('ends at an open detail', async () => {
    await setUp((h) => {
      h.hasDetails.set(true);
      h.open.set({ 0: true });
    });
    expect(seen()).toEqual(['A', 'A', '', 'B', '', 'C']);
    expect(withoutLine()).toEqual([2, 4]);
  });

  it('ends at a group row', async () => {
    await setUp((h) => {
      h.columns.update((columns) => columns.map((one) => ({ ...one, groupable: true })));
      h.groupBy.set(['role']);
      h.rows.set(shifts(['A', 'B', 'B', 'C', 'C', 'A']));
    });
    const units = drawnUnits().filter((one) => one.dataset['wjGridRowGroup'] === undefined);
    // The cooks end with the unit the nurses begin with.
    expect(units.map((one) => one.textContent!.trim())).toEqual(['B', 'C', 'A', 'A', 'B', 'C']);
    expect(units.filter((one) => one.matches('.in-run'))).toEqual([]);
  });

  it('leaves a function to decide', async () => {
    await setUp((h) =>
      h.columns.set([
        { id: 'id', header: 'Id', field: 'id' },
        {
          id: 'unit',
          header: 'Unit',
          field: 'unit',
          spanRows: (row, above) => row.unit === above.unit && row.id !== 2,
        },
      ]),
    );
    expect(seen()).toEqual(['A', '', 'A', 'B', '', 'C']);
  });

  it('does nothing in the column with the names of the groups', async () => {
    await setUp((h) => {
      h.groupBy.set(['unit']);
      h.columns.update(([id, ...rest]) => [{ ...id, value: () => 1, spanRows: true }, ...rest]);
    });
    expect(gridElement().querySelectorAll('.sizer [data-col="0"]').length).toBeGreaterThan(6);
    expect(gridElement().querySelector('[data-col="0"].in-run')).toBeNull();
  });

  it('does nothing in pinned rows', async () => {
    await setUp((h) => h.pinnedRows.set(shifts(['A', 'A'])));
    expect(gridElement().querySelectorAll('.pinned-row [data-col="1"]')).toHaveLength(2);
    expect(gridElement().querySelector('.pinned-row .in-run')).toBeNull();
    expect(seen()).toEqual(['A', '', '', 'B', '', 'C']);
  });

  it('looks the same in a pinned column', async () => {
    await setUp((h) =>
      h.columns.update(([id, unit, role]) => [{ ...unit, pinned: 'start' }, id, role]),
    );
    const cells = Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer .in-run'));
    expect(cells).toHaveLength(5);
    expect(cells.every((one) => one.matches('.stuck'))).toBe(true);
    expect(gridElement().querySelectorAll('.sizer .repeated')).toHaveLength(3);
  });

  it('does nothing in cards, nor in the column with the toggles', async () => {
    await setUp((h) => h.cards.set(true));
    expect(gridElement().querySelector('.repeated')).toBeNull();
    host.cards.set(false);
    host.hasDetails.set(true);
    host.columns.set([
      { id: 'id', header: 'Id', value: () => 'same', spanRows: true },
      { id: 'unit', header: 'Unit', field: 'unit' },
    ]);
    await settle();
    expect(gridElement().querySelector('.repeated, .in-run')).toBeNull();
  });

  describe('that began above the view', () => {
    const long = shifts([...Array<string>(30).fill('A'), ...Array<string>(30).fill('B')]);

    async function scrollTo(top: number): Promise<void> {
      gridElement().scrollTop = top;
      await settle();
      await settle();
    }

    /** The rows, by index, that show the value of a run. */
    const showing = (): number[] =>
      drawnUnits().flatMap((one) =>
        // The active row is drawn out of view too.
        !one.closest('.detached') && one.querySelector('.run-value:not(.repeated)')
          ? [Number(one.dataset['row']) - 1]
          : [],
      );

    it('shows its value in the first row wholly in view', async () => {
      await setUp((h) => {
        h.grow.set(false);
        h.rows.set(long);
      });
      expect(showing()).toEqual([0]);
      await scrollTo(10 * 40);
      expect(showing()).toEqual([10]);
      await scrollTo(10 * 40 + 5);
      expect(showing()).toEqual([11]);
    });

    it('shows its value once when its first row is cut', async () => {
      await setUp((h) => {
        h.grow.set(false);
        h.rows.set(long);
      });
      await scrollTo(5);
      expect(showing()).toEqual([1]);
    });

    it('shows it in its last row when that is cut', async () => {
      await setUp((h) => {
        h.grow.set(false);
        h.rows.set(long);
      });
      await scrollTo(29 * 40 + 5);
      expect(showing()).toEqual([29, 30]);
    });
  });

  it('keeps its values when a range is copied', async () => {
    await setUp();
    cell(2, UNIT).focus();
    await press('{Shift>}{ArrowDown}{ArrowDown}{/Shift}');
    const clipboardData = new DataTransfer();
    document.activeElement!.dispatchEvent(clipboardEvent('copy', clipboardData));
    expect(clipboardData.getData('text/plain').split(/\r?\n/)).toEqual(['A', 'A', 'A']);
  });

  it('is ignored on the checkboxes, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) =>
      h.columns.update(([first, ...rest]) => [
        { id: 'pick', header: 'Pick', rowSelector: true, spanRows: true },
        first,
        ...rest,
      ]),
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"spanRows" is ignored'));
    warn.mockRestore();
  });
});
