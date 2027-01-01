import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WJ_GRID_IT,
  WjGrid,
  WjGridCard,
  type WjGridColumn,
  type WjGridFilters,
  WjGridFullWidthRow,
  WjGridIntl,
  WjGridPaginator,
  type WjGridPaginatorMode,
  WjGridRowDetail,
  type WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import { cell, gridElement, press, scrollInline, settle, useGrid } from './testing/grid-dom';

/* What the column of the numbers of the rows shows, with the rows of the app (#883, D1 to D5). */

interface Shift {
  readonly id: number;
  readonly ward: string;
  readonly nurse: string;
  readonly head?: number;
}

/** `count` shifts, two for each ward in turn. */
function shifts(count: number): readonly Shift[] {
  return Array.from({ length: count }, (_, id) => ({
    id,
    ward: `W${Math.floor(id / 2)}`,
    nurse: `N${String(id).padStart(3, '0')}`,
  }));
}

const NUMBER: WjGridColumn<Shift> = {
  id: 'number',
  header: 'Row number',
  rowNumber: true,
  pinned: 'start',
};

@Component({
  imports: [WjGrid, WjGridCard, WjGridFullWidthRow, WjGridPaginator, WjGridRowDetail],
  template: `
    <wj-grid
      #grid
      ariaLabel="Shifts"
      [style.width.rem]="width()"
      [cardBelow]="cardBelow()"
      [columns]="columns()"
      [growWithRows]="growWithRows()"
      [style.height.rem]="growWithRows() ? null : 20"
      [isFullWidthRow]="isFullWidthRow()"
      [parentId]="parentId()"
      [pinnedTopRows]="pinned()"
      [pinnedBottomRows]="pinned()"
      [rowGroupFooters]="hasFooters()"
      [rowId]="rowId"
      [rowsOpenByDefault]="true"
      [rows]="rows()"
      [(filters)]="filters"
      [(groupBy)]="groupBy"
      [(openRowDetails)]="openRowDetails"
      [(openRowGroups)]="openRowGroups"
      [(openRows)]="openRows"
      [(sort)]="sort"
      [(visibility)]="visibility"
    >
      <ng-template let-row [wjGridFullWidthRow]="rows()">Notice {{ row.nurse }}</ng-template>
      @if (hasDetails()) {
        <ng-template [wjGridRowDetail]="rows()">Detail</ng-template>
      }
      @if (hasCardTemplate()) {
        <ng-template let-row [wjGridCard]="rows()">Card of {{ row.nurse }}</ng-template>
      }
    </wj-grid>
    @if (paginator(); as mode) {
      <wj-grid-paginator [for]="grid" [mode]="mode" [pageSize]="3" [(pageIndex)]="pageIndex" />
    }
  `,
})
class NumbersHost {
  readonly columns = signal<readonly WjGridColumn<Shift>[]>([
    NUMBER,
    {
      id: 'nurse',
      header: 'Nurse',
      field: 'nurse',
      rowHeader: true,
      sortable: true,
      filterable: true,
    },
    { id: 'ward', header: 'Ward', field: 'ward', groupable: true, aggregate: 'count' },
  ]);
  readonly rows = signal(shifts(6));
  readonly width = signal(40);
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly growWithRows = signal(true);
  readonly isFullWidthRow = signal<((row: Shift) => boolean) | undefined>(undefined);
  readonly parentId = signal<((row: Shift) => number | undefined) | undefined>(undefined);
  readonly pinned = signal<readonly Shift[]>([]);
  readonly hasFooters = signal(false);
  readonly paginator = signal<WjGridPaginatorMode | null>(null);
  readonly pageIndex = signal(0);
  readonly filters = signal<WjGridFilters>({});
  readonly groupBy = signal<readonly string[]>([]);
  readonly hasDetails = signal(false);
  readonly hasCardTemplate = signal(false);
  readonly openRowDetails = signal<Readonly<Record<string, boolean>>>({});
  readonly openRowGroups = signal<Readonly<Record<string, boolean>>>({});
  readonly openRows = signal<Readonly<Record<string, boolean>>>({});
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly rowId = (row: Shift): number => row.id;
}

async function show(
  configure: (host: NumbersHost) => void = () => undefined,
): Promise<NumbersHost> {
  const fixture = TestBed.createComponent(NumbersHost);
  useGrid(fixture);
  configure(fixture.componentInstance);
  await settle();
  return fixture.componentInstance;
}

/** The number of each row shown, pinned and group rows included; `''` without one. */
function numbers(): readonly string[] {
  return numberCells().map((one) => one.textContent!.trim());
}

function numberCells(): readonly HTMLElement[] {
  return Array.from(
    gridElement().querySelectorAll<HTMLElement>(
      '[role=row] > .wj-grid-row-number:not([role=columnheader])',
    ),
  );
}

describe('the numbers of the rows', () => {
  it('count the rows as they are shown', async () => {
    const host = await show();
    expect(numbers()).toEqual(['1', '2', '3', '4', '5', '6']);

    host.sort.set([{ columnId: 'nurse', direction: 'desc' }]);
    await settle();
    expect(numbers()).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(cell(2, 1).textContent).toContain('N005');

    host.filters.set({ nurse: { values: ['N001', 'N004'] } });
    await settle();
    expect(numbers()).toEqual(['1', '2']);
  });

  it('go on over the pages, and show the whole list so far', async () => {
    const host = await show((h) => {
      h.rows.set(shifts(8));
      h.paginator.set('pages');
    });
    expect(numbers()).toEqual(['1', '2', '3']);
    host.pageIndex.set(2);
    await settle();
    expect(numbers()).toEqual(['7', '8']);
  });

  it('are none on pinned rows', async () => {
    await show((host) => {
      host.rows.set(shifts(2));
      host.pinned.set([{ id: 99, nurse: 'Total', ward: '' }]);
    });
    expect(numbers()).toEqual(['', '1', '2', '']);
  });

  it('count the rows of closed groups, on the next pages too', async () => {
    const host = await show((h) => {
      h.groupBy.set(['ward']);
      h.openRowGroups.set({ '[["ward","W1"]]': false });
    });
    expect(numbers()).toEqual(['', '1', '2', '', '', '5', '6']);

    host.paginator.set('pages');
    host.pageIndex.set(1);
    await settle();
    expect(numbers()).toEqual(['', '', '5']);
  });

  it('are none on the footers of groups', async () => {
    await show((host) => {
      host.rows.set(shifts(4));
      host.groupBy.set(['ward']);
      host.hasFooters.set(true);
    });
    expect(numbers()).toEqual(['', '1', '2', '', '', '3', '4', '']);
  });

  it('count the rows under a closed one, and not one that the filters leave out', async () => {
    const heads: Readonly<Record<number, number>> = { 1: 0, 2: 1, 4: 3 };
    const host = await show((h) => h.parentId.set((row) => heads[row.id]));
    expect(numbers()).toEqual(['1', '2', '3', '4', '5', '6']);

    host.openRows.set({ '0': false });
    await settle();
    expect(numbers()).toEqual(['1', '4', '5', '6']);

    // 0 and 1 are there only for 2, and 3 for 4.
    host.openRows.set({});
    host.filters.set({ nurse: { values: ['N002', 'N004', 'N005'] } });
    await settle();
    expect(numbers()).toEqual(['', '', '1', '', '2', '3']);

    cell(2, 1).focus();
    await press('{ArrowLeft}');
    await settle();
    expect(numbers()).toEqual(['', '', '2', '3']);
  });

  it('count a row as wide as the grid, which has no cell for its own', async () => {
    await show((host) => host.isFullWidthRow.set((row) => row.id === 1));
    expect(gridElement().textContent).toContain('Notice N001');
    expect(numbers()).toEqual(['1', '3', '4', '5', '6']);
  });

  it('do not count the details of a row', async () => {
    const host = await show((h) => h.hasDetails.set(true));
    host.openRowDetails.set({ '1': true });
    await settle();
    expect(gridElement().querySelector('[data-wj-grid-detail]')).not.toBeNull();
    expect(numbers()).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('are of the places, when the rows are in another order', async () => {
    const host = await show();
    host.rows.update(([first, second, ...others]) => [second, first, ...others]);
    await settle();
    expect(cell(2, 1).textContent).toContain('N001');
    expect(numbers()).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('are of the rows that a scroll shows', async () => {
    await show((host) => {
      host.rows.set(shifts(1000));
      host.growWithRows.set(false);
    });
    gridElement().scrollTop = gridElement().scrollHeight;
    await scrollInline(0);
    await settle();
    expect(numbers().at(-1)).toBe('1,000');
  });
});

describe('the column of the numbers', () => {
  const numberHeader = (): HTMLElement =>
    gridElement().querySelector<HTMLElement>('.wj-grid-row-number[role=columnheader]')!;
  const widthOf = (element: Element): number => element.getBoundingClientRect().width / 16;

  it('is as wide as the largest number, on every page', async () => {
    const host = await show((h) => {
      h.rows.set(shifts(1000));
      h.paginator.set('pages');
    });
    expect(widthOf(numberCells()[0])).toBeCloseTo(4.75, 2);
    expect(widthOf(numberHeader())).toBeCloseTo(4.75, 2);

    host.rows.set(shifts(5));
    await settle();
    expect(widthOf(numberCells()[0])).toBeCloseTo(3, 2);
  });

  it('shows the largest number whole', async () => {
    await show((host) => {
      host.rows.set(shifts(1000));
      host.growWithRows.set(false);
    });
    gridElement().scrollTop = gridElement().scrollHeight;
    await scrollInline(0);
    await settle();
    const last = numberCells().at(-1)!;
    expect(last.scrollWidth).toBeLessThanOrEqual(last.clientWidth);
  });

  it('is as wide as the app says', async () => {
    await show((host) => {
      host.columns.update(([number, ...others]) => [{ ...number, width: 6 }, ...others]);
    });
    expect(widthOf(numberCells()[0])).toBeCloseTo(6, 2);
  });

  it('keeps its width when it is not pinned', async () => {
    await show((host) => {
      host.columns.update(([number, ...others]) => [{ ...number, pinned: undefined }, ...others]);
    });
    expect(widthOf(numberCells()[0])).toBeCloseTo(3, 2);
  });

  it('has its numbers at the end, and a name that is not drawn', async () => {
    await show();
    expect(numberCells()[0].dataset['align']).toBe('end');
    expect(getComputedStyle(numberCells()[0]).textAlign).toBe('end');
    const header = numberHeader();
    expect(header.getAttribute('aria-label')).toBe('Row number');
    expect(header.textContent!.trim()).toBe('');
  });

  it('ignores what makes one cell of several, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await show((host) => {
      const spanning = { ...NUMBER, spanRows: true, spanColumns: () => ['nurse'] };
      host.columns.update(([, ...others]) => [spanning, ...others]);
    });
    expect(numbers()).toEqual(['1', '2', '3', '4', '5', '6']);
    for (const flag of ['spanRows', 'spanColumns']) {
      expect(warn).toHaveBeenCalledWith(
        `wj-grid: column "number" has "rowNumber": "${flag}" is ignored.`,
      );
    }
    warn.mockRestore();
  });

  it("writes them in the grid's language", async () => {
    TestBed.inject(WjGridIntl).use(WJ_GRID_IT);
    await show((host) => {
      host.rows.set(shifts(12_000));
      host.growWithRows.set(false);
    });
    gridElement().scrollTop = gridElement().scrollHeight;
    await scrollInline(0);
    await settle();
    expect(numbers().at(-1)).toBe('12.000');
  });
});

describe('the number on a card', () => {
  const lines = (): readonly string[] =>
    Array.from(gridElement().querySelectorAll('.card-number'), (one) =>
      one.textContent!.trim().replace(/\s+/g, ' '),
    );

  const asCards = (host: NumbersHost): void => {
    host.rows.set(shifts(2));
    host.cardBelow.set(60);
  };

  it('is a line with the name of the column, for who does not see it', async () => {
    await show((host) => {
      asCards(host);
      host.pinned.set([{ id: 99, nurse: 'Total', ward: '' }]);
    });
    expect(lines()).toEqual(['Row number 1', 'Row number 2']);
    const name = gridElement().querySelector('.card-number > .visually-hidden')!;
    expect(name.textContent).toContain('Row number');
  });

  it('is above the content that the app gives', async () => {
    await show((host) => {
      asCards(host);
      host.hasCardTemplate.set(true);
    });
    expect(lines()).toEqual(['Row number 1', 'Row number 2']);
    const [line] = gridElement().querySelectorAll('.card-number');
    expect(line.parentElement!.textContent).toMatch(/Row number\s+1\s+Card of N000/);
  });

  it('is not there on a card that has no number', async () => {
    await show((host) => {
      asCards(host);
      host.rows.set(shifts(3));
      host.parentId.set((row) => (row.id === 1 ? 0 : undefined));
      host.filters.set({ nurse: { values: ['N001', 'N002'] } });
    });
    expect(gridElement().textContent).toContain('N000');
    expect(lines()).toEqual(['Row number 1', 'Row number 2']);
  });

  it('is not there when the user hid the column', async () => {
    const host = await show((h) => {
      asCards(h);
      h.columns.update(([number, ...others]) => [{ ...number, hideable: true }, ...others]);
    });
    expect(lines()).toHaveLength(2);
    host.visibility.set({ number: false });
    await settle();
    expect(lines()).toEqual([]);
  });
});
