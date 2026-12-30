import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_EN,
  WjGrid,
  WjGridApi,
  WjGridColumn,
  WjGridPaginator,
  WjGridPaginatorMode,
  WjGridSortKey,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  announcement,
  cell,
  focusHeader,
  gridElement,
  headerCell,
  item,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { iconIn } from './testing/icons';
import { Person, people } from './testing/people';

/*
 * Pagination (#269) in a real browser: a `wj-grid` and a `wj-grid-paginator` bound with a
 * template reference. The grid grows with its rows by default, so it draws every row of the page;
 * the scrolling specs give it a height of 27.5 rem = 440 px instead.
 */

const T = WJ_GRID_EN.texts;

@Component({
  imports: [WjGrid, WjGridPaginator],
  template: `
    @if (before() && paged()) {
      <wj-grid-paginator
        [for]="grid"
        [mode]="mode()"
        [(pageIndex)]="pageIndex"
        [(pageSize)]="pageSize"
      />
    }
    <wj-grid
      #grid
      ariaLabel="People"
      [style.height.rem]="grow() ? null : 27.5"
      [columns]="columns()"
      [rows]="rows()"
      [pinnedTopRows]="top()"
      [pinnedBottomRows]="bottom()"
      [rowId]="rowId()"
      [growWithRows]="grow()"
      [reorderColumns]="true"
      [(sort)]="sort"
      (apiReady)="api = $event"
    />
    @if (!before() && paged()) {
      <wj-grid-paginator
        [for]="grid"
        [mode]="mode()"
        [(pageIndex)]="pageIndex"
        [(pageSize)]="pageSize"
      />
    }
    @if (second()) {
      <wj-grid-paginator class="second" [for]="grid" />
    }
  `,
})
class PagedHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', sortable: true, resizable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true },
    { id: 'city', header: 'City', field: 'city' },
  ]);
  readonly rows = signal<readonly Person[]>(people(60));
  readonly top = signal<readonly Person[]>([]);
  readonly bottom = signal<readonly Person[]>([]);
  readonly rowId = signal((row: Person): number => row.id);
  readonly grow = signal(true);
  readonly before = signal(false);
  readonly paged = signal(true);
  readonly second = signal(false);
  readonly mode = signal<WjGridPaginatorMode>('pages');
  readonly pageIndex = signal(0);
  readonly pageSize = signal(25);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  api: WjGridApi<Person> | null = null;
}

let fixture: ComponentFixture<PagedHost>;
let host: PagedHost;
let grid: HTMLElement;

async function setUp(configure: (h: PagedHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(PagedHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

/** The `id`s of the data rows the grid draws, in order. */
function shownIds(): number[] {
  return Array.from(grid.querySelectorAll('.sizer [role=row]'), (row) =>
    Number(row.querySelector('[data-col="0"]')!.textContent!.trim().slice(1)),
  );
}

function paginator(): HTMLElement {
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
    'wj-grid-paginator:not(.second)',
  )!;
}

function button(name: string): HTMLButtonElement {
  return paginator().querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
}

/** A pointer click; forced, as Playwright waits for an `aria-disabled` button to be enabled. */
async function click(name: string): Promise<void> {
  await userEvent.click(button(name), { force: true });
  await settle();
}

function roleGrid(): HTMLElement {
  return grid.querySelector<HTMLElement>('[role=grid]')!;
}

function rowCount(): number {
  return Number(roleGrid().getAttribute('aria-rowcount'));
}

/** The `aria-rowindex` of the row of the focused cell. */
function focusedRow(): number {
  return Number(active().closest('[role=row]')?.getAttribute('aria-rowindex'));
}

/** `count` people from id `from` on. */
function peopleFrom(from: number, count: number): Person[] {
  return people(from + count).slice(from);
}

describe('pagination (#269), the page and sorting', () => {
  it('has the icons of the grid on its buttons (#856)', async () => {
    await setUp();
    const buttons = [...document.querySelectorAll('wj-grid-paginator button')];
    expect(buttons.map(iconIn)).toEqual(['first', 'chevron-left', 'chevron-right', 'last']);
  });

  describe('the range', () => {
    it('draws only the rows of the page', async () => {
      await setUp();
      expect(shownIds()).toEqual(Array.from({ length: 25 }, (_, i) => i));

      await click(T.nextPage);
      expect(shownIds()).toEqual(Array.from({ length: 25 }, (_, i) => 25 + i));
      expect(host.pageIndex()).toBe(1);

      await click(T.lastPage);
      expect(shownIds()).toEqual(Array.from({ length: 10 }, (_, i) => 50 + i));
    });

    it('draws every row without a paginator, and again once it is destroyed', async () => {
      await setUp((h) => h.paged.set(false));
      expect(shownIds()).toHaveLength(60);

      host.paged.set(true);
      await settle();
      expect(shownIds()).toHaveLength(25);

      host.paged.set(false);
      await settle();
      expect(shownIds()).toHaveLength(60);
    });

    for (const before of [false, true]) {
      it(`never draws more than a page of 5000 rows under growWithRows, the paginator ${
        before ? 'before' : 'after'
      } the grid`, async () => {
        const warn = vi.spyOn(console, 'warn');
        const drawn: number[] = [];
        const observer = new MutationObserver(() =>
          drawn.push(document.querySelectorAll('wj-grid .sizer [role=row]').length),
        );
        observer.observe(document.body, { childList: true, subtree: true });

        await setUp((h) => {
          h.rows.set(people(5000));
          h.before.set(before);
        });
        observer.disconnect();

        expect(shownIds()).toHaveLength(25);
        expect(Math.max(0, ...drawn)).toBeLessThanOrEqual(25);
        expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('growWithRows'));
      });
    }

    it('shows the last page when the rows shrink, and the requested one when they grow back', async () => {
      await setUp((h) => h.pageIndex.set(2));
      expect(shownIds()[0]).toBe(50);

      host.rows.set(people(30));
      await settle();
      expect(shownIds()).toEqual([25, 26, 27, 28, 29]);
      expect(host.pageIndex()).toBe(2);

      host.rows.set(people(60));
      await settle();
      expect(shownIds()[0]).toBe(50);
    });

    it('keeps the first row shown when the size changes', async () => {
      await setUp((h) => h.pageIndex.set(1));

      const select = paginator().querySelector('select')!;
      await userEvent.selectOptions(select, '10');
      await settle();

      expect(host.pageSize()).toBe(10);
      expect(host.pageIndex()).toBe(2);
      expect(shownIds()[0]).toBe(20);
    });

    it('shows the pinned rows on every page', async () => {
      await setUp((h) => {
        h.top.set([{ id: -1, name: 'P-1', age: 0, city: '' }]);
        h.bottom.set([{ id: -2, name: 'P-2', age: 0, city: '' }]);
      });
      const pinned = (): string[] =>
        Array.from(grid.querySelectorAll('.pinned-row [data-col="0"]'), (c) =>
          c.textContent!.trim(),
        );
      expect(pinned()).toEqual(['P-1', 'P-2']);

      await click(T.lastPage);
      expect(pinned()).toEqual(['P-1', 'P-2']);
      expect(shownIds()[0]).toBe(50);
    });
  });

  describe('sorting', () => {
    it('a header sort sorts every row and shows the first page', async () => {
      await setUp((h) => h.pageIndex.set(2));

      await userEvent.click(headerCell('Age'));
      await userEvent.click(headerCell('Age'));
      await settle();

      expect(host.sort()).toEqual([{ columnId: 'age', direction: 'desc' }]);
      expect(host.pageIndex()).toBe(0);
      expect(shownIds()[0]).toBe(59);
    });

    it('a menu sort shows the first page', async () => {
      await setUp((h) => h.pageIndex.set(1));
      await focusHeader(1);

      await press('{Alt>}{ArrowDown}{/Alt}');
      await userEvent.click(item(T.menuSortDescending));
      await settle();

      expect(host.pageIndex()).toBe(0);
      expect(shownIds()[0]).toBe(59);
    });

    it('a sort the app writes keeps the page', async () => {
      await setUp((h) => h.pageIndex.set(1));

      host.sort.set([{ columnId: 'age', direction: 'desc' }]);
      await settle();

      expect(host.pageIndex()).toBe(1);
      expect(shownIds()[0]).toBe(34);
    });

    it('setState keeps the page', async () => {
      await setUp((h) => h.pageIndex.set(1));

      host.api!.setState({ sort: [{ columnId: 'age', direction: 'desc' }] });
      await settle();

      expect(host.pageIndex()).toBe(1);
      expect(shownIds()[0]).toBe(34);
    });

    it('a column resize and a move keep the page', async () => {
      await setUp((h) => h.pageIndex.set(1));
      await focusHeader(0);

      await press('{Control>}{Enter}{/Control}');
      await press('{ArrowRight}{Enter}');
      expect(host.pageIndex()).toBe(1);

      await press('{Alt>}{ArrowDown}{/Alt}');
      await userEvent.click(item(T.menuMove));
      await settle();
      await press('{ArrowRight}{Enter}');
      expect(host.pageIndex()).toBe(1);
      // Age moved first: the first row is still the page's, id 25.
      expect(headerCell('Age').getAttribute('aria-colindex')).toBe('1');
      expect(cell(2, 0).textContent!.trim()).toBe('25');
    });
  });
});

describe('pagination (#269), accessibility and edges', () => {
  describe('accessibility', () => {
    it('counts the range in aria-rowcount, and Ctrl+End reaches its last row', async () => {
      await setUp();
      expect(rowCount()).toBe(26);

      await click(T.lastPage);
      expect(rowCount()).toBe(11);

      await userEvent.click(cell(2, 0));
      await press('{Control>}{End}{/Control}');
      expect(focusedRow()).toBe(11);
      expect(active().textContent!.trim()).toBe('C59');
    });

    it('Ctrl+End reaches the last bottom pinned row', async () => {
      await setUp((h) => h.bottom.set([{ id: -2, name: 'P-2', age: 0, city: 'Total' }]));

      await userEvent.click(cell(2, 0));
      await press('{Control>}{End}{/Control}');

      expect(focusedRow()).toBe(27);
      expect(active().textContent!.trim()).toBe('Total');
    });

    it('keeps the active cell in the range after a page change', async () => {
      await setUp();
      await userEvent.click(cell(20, 0));
      await settle();

      await click(T.lastPage);
      const focusable = roleGrid().querySelector('[role=gridcell][tabindex="0"]');
      const row = Number(focusable?.closest('[role=row]')?.getAttribute('aria-rowindex'));
      expect(row).toBeLessThanOrEqual(11);
    });

    it('names the grid in aria-controls', async () => {
      await setUp();
      const id = roleGrid().id;

      expect(id).not.toBe('');
      for (const name of [T.firstPage, T.previousPage, T.nextPage, T.lastPage]) {
        expect(button(name).getAttribute('aria-controls')).toBe(id);
      }
    });

    it('announces a page change in the grid live region, and nothing after an app change', async () => {
      await setUp();

      await click(T.nextPage);
      expect(announcement()).toBe(T.pageRangeSpoken(26, 50, 60));

      await click(T.nextPage);
      host.rows.set(people(55));
      await settle();
      expect(announcement()).toBe(T.pageRangeSpoken(51, 60, 60));
    });
  });

  describe('scrolling', () => {
    it('shows a page of a scrolling grid from the top', async () => {
      await setUp((h) => {
        h.grow.set(false);
        h.pageSize.set(50);
      });
      grid.scrollTop = 400;
      grid.dispatchEvent(new Event('scroll'));
      await settle();
      expect(grid.scrollTop).toBeGreaterThan(0);

      await click(T.nextPage);
      expect(grid.scrollTop).toBe(0);
    });

    it('leaves the page scroll alone under growWithRows', async () => {
      await setUp();
      const scrolled = vi.spyOn(grid, 'scrollTop', 'set');

      await click(T.nextPage);

      expect(scrolled).not.toHaveBeenCalled();
      expect(shownIds()[0]).toBe(25);
    });
  });

  describe('dev warnings', () => {
    it('warns of a key repeated on two pages', async () => {
      const warn = vi.spyOn(console, 'warn');
      await setUp((h) => h.rows.set([...people(30), ...peopleFrom(0, 1)]));

      expect(shownIds()).toHaveLength(25);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('duplicate row keys in rows'));
    });

    it('warns of a second paginator and ignores it', async () => {
      const warn = vi.spyOn(console, 'warn');
      await setUp((h) => h.second.set(true));

      expect(warn).toHaveBeenCalledWith(expect.stringContaining('a second paginator'));
      expect(shownIds()).toHaveLength(25);

      host.second.set(false);
      await settle();
      expect(shownIds()).toHaveLength(25);
    });
  });
});

describe('pagination (#269), loadMore mode', () => {
  function moreButton(): HTMLButtonElement {
    return paginator().querySelector<HTMLButtonElement>('button.more')!;
  }

  async function clickMore(): Promise<void> {
    await userEvent.click(moreButton(), { force: true });
    await settle();
  }

  it('shows the first batch, then the next one below it, with focus on the button', async () => {
    await setUp((h) => h.mode.set('loadMore'));
    expect(shownIds()).toEqual(peopleFrom(0, 25).map((person) => person.id));

    await clickMore();

    expect(shownIds()).toEqual(peopleFrom(0, 50).map((person) => person.id));
    expect(rowCount()).toBe(51);
    expect(document.activeElement).toBe(moreButton());
    expect(announcement()).toBe('50 of 60 rows shown');
  });

  it('a header sort sorts every row and keeps the rows shown, writing nothing', async () => {
    await setUp((h) => {
      h.mode.set('loadMore');
      h.pageIndex.set(1);
    });

    await userEvent.click(headerCell('Age'));
    await userEvent.click(headerCell('Age'));
    await settle();

    expect(host.pageIndex()).toBe(1);
    expect(shownIds()).toHaveLength(50);
    expect(shownIds()[0]).toBe(59);
  });

  it('never scrolls a scrolling grid', async () => {
    await setUp((h) => {
      h.mode.set('loadMore');
      h.grow.set(false);
    });
    grid.scrollTop = 200;
    grid.dispatchEvent(new Event('scroll'));
    await settle();
    const scrollTop = grid.scrollTop;
    expect(scrollTop).toBeGreaterThan(0);

    await clickMore();

    expect(grid.scrollTop).toBe(scrollTop);
  });
});
