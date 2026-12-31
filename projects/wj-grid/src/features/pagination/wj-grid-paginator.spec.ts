import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';

import type { BoundPager, PagerPort } from '../../core/contracts/pager-port';
import { WJ_GRID_EN, WJ_GRID_IT } from '../../core/i18n/wj-grid-texts';
import type { WjGridPaginatorMode } from '../../core/model/wj-grid-paginator-mode';
import { registerGridPorts } from '../../core/services/grid-ports';
import { WjGridPaginator } from './wj-grid-paginator';

/*
 * The paginator against a port stub (#269): its range, its controls, its announcements and its
 * binding. The grid side, with real rows, is in `grid/pagination.spec.ts`.
 */

const T = WJ_GRID_EN.texts;

/** A grid's port with a writable row count, recording what the paginator calls. */
class PortStub implements PagerPort {
  readonly rowCount = signal(0);
  readonly hasGroupPages = signal(false);
  readonly listedRows = signal<number | null>(null);
  readonly isUnanswered = signal(false);
  readonly askAgain = vi.fn();
  readonly texts = signal(T);
  readonly locale = signal('en');
  readonly intl = { texts: this.texts, locale: this.locale };
  readonly gridElementId = 'grid-1';
  bound: BoundPager | null = null;
  starts = 0;
  readonly announced: string[] = [];

  bind(pager: BoundPager): (() => void) | null {
    if (this.bound) return null;
    this.bound = pager;
    return () => (this.bound = null);
  }

  showStart(): void {
    this.starts++;
  }

  announce(text: () => string): void {
    this.announced.push(text());
  }
}

@Component({
  imports: [WjGridPaginator],
  template: `
    @if (shown()) {
      <wj-grid-paginator
        [for]="target()"
        [mode]="mode()"
        [pageSizeOptions]="options()"
        [(pageIndex)]="pageIndex"
        [(pageSize)]="pageSize"
      />
    }
  `,
})
class PaginatorHost {
  readonly target = signal<object>({});
  readonly mode = signal<WjGridPaginatorMode>('pages');
  readonly shown = signal(true);
  readonly pageIndex = signal(0);
  readonly pageSize = signal(25);
  readonly options = signal<readonly number[]>([10, 25, 50, 100]);
}

let fixture: ComponentFixture<PaginatorHost>;
let host: PaginatorHost;
let port: PortStub;

function registerPager(grid: object, pager: PagerPort): void {
  registerGridPorts(grid, {
    pager,
    sort: {} as never,
    quickFilter: {} as never,
    combinedFilter: {} as never,
    find: {} as never,
    notes: {} as never,
    calculatedColumns: {} as never,
    formulas: {} as never,
    status: {} as never,
    panel: {} as never,
    pivot: {} as never,
    chart: {} as never,
  });
}

async function setUp(rowCount: number, configure: (h: PaginatorHost) => void = () => undefined) {
  port = new PortStub();
  port.rowCount.set(rowCount);
  const grid = {};
  registerPager(grid, port);
  fixture = TestBed.createComponent(PaginatorHost);
  host = fixture.componentInstance;
  host.target.set(grid);
  configure(host);
  await fixture.whenStable();
}

function element(): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(name: string): HTMLButtonElement {
  return element().querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
}

function rangeText(): string {
  return element().querySelector('.range')!.textContent!.trim();
}

function select(): HTMLSelectElement | null {
  return element().querySelector('select');
}

/** The `loadMore` button, the only button of that mode. */
function moreButton(): HTMLButtonElement {
  return element().querySelector<HTMLButtonElement>('button.more')!;
}

/** A pointer click; forced, as Playwright waits for an `aria-disabled` button to be enabled. */
async function click(name: string): Promise<void> {
  await userEvent.click(button(name), { force: true });
  await fixture.whenStable();
}

describe('WjGridPaginator (#269)', () => {
  describe('the range', () => {
    it('binds to the grid and gives it the first page', async () => {
      await setUp(312);

      expect(port.bound?.range()).toEqual({ start: 0, end: 25 });
      expect(rangeText()).toBe('1–25 of 312');
    });

    it('reads "26 of 26" for a page of one row and "0 of 0" with no rows', async () => {
      await setUp(26, (h) => h.pageIndex.set(1));
      expect(rangeText()).toBe('26 of 26');

      port.rowCount.set(0);
      await fixture.whenStable();
      expect(rangeText()).toBe('0 of 0');
    });

    it('shows the last page when the rows shrink, keeping the requested index (D5)', async () => {
      await setUp(312, (h) => h.pageIndex.set(5));

      port.rowCount.set(60);
      await fixture.whenStable();
      expect(rangeText()).toBe('51–60 of 60');
      expect(host.pageIndex()).toBe(5);

      port.rowCount.set(312);
      await fixture.whenStable();
      expect(rangeText()).toBe('126–150 of 312');
    });

    it('moves from the shown index after a clamp', async () => {
      await setUp(60, (h) => h.pageIndex.set(5));

      await click(T.previousPage);

      expect(host.pageIndex()).toBe(1);
    });

    it('keeps pageIndex when the app writes pageSize', async () => {
      await setUp(312, (h) => h.pageIndex.set(2));

      host.pageSize.set(50);
      await fixture.whenStable();

      expect(host.pageIndex()).toBe(2);
      expect(rangeText()).toBe('101–150 of 312');
    });

    it('shows 25 rows and warns for a size that is not a whole number of at least 1', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await setUp(312, (h) => h.pageSize.set(0));

      expect(rangeText()).toBe('1–25 of 312');
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('pageSize 0'));
    });

    it('writes pageIndex 0 after a user sort', async () => {
      await setUp(312, (h) => h.pageIndex.set(3));

      port.bound!.viewChangedByUser();
      await fixture.whenStable();

      expect(host.pageIndex()).toBe(0);
    });

    it('turns to the page of a row, silently, and stays where the row is shown (#882)', async () => {
      await setUp(312, (h) => h.pageIndex.set(3));

      port.bound!.showRow(99);
      expect(host.pageIndex()).toBe(3);
      port.bound!.showRow(100);
      expect(host.pageIndex()).toBe(4);
      port.bound!.showRow(24);
      expect(host.pageIndex()).toBe(0);

      expect(port.starts).toBe(0);
      expect(port.announced).toHaveLength(0);
    });
  });

  describe('the buttons', () => {
    it('go to the first, previous, next and last page, from the top, announced', async () => {
      await setUp(312);

      await click(T.nextPage);
      expect(host.pageIndex()).toBe(1);
      expect(port.announced.at(-1)).toBe('Rows 26 to 50 of 312');

      await click(T.lastPage);
      expect(host.pageIndex()).toBe(12);
      expect(port.announced.at(-1)).toBe('Rows 301 to 312 of 312');

      await click(T.previousPage);
      expect(host.pageIndex()).toBe(11);

      await click(T.firstPage);
      expect(host.pageIndex()).toBe(0);
      expect(port.starts).toBe(4);
    });

    it('stay focusable at the ends, aria-disabled, and do nothing (D6)', async () => {
      await setUp(50, (h) => h.pageIndex.set(0));
      expect(button(T.firstPage).getAttribute('aria-disabled')).toBe('true');
      expect(button(T.previousPage).getAttribute('aria-disabled')).toBe('true');

      await click(T.nextPage);
      expect(button(T.nextPage).getAttribute('aria-disabled')).toBe('true');
      expect(button(T.lastPage).getAttribute('aria-disabled')).toBe('true');
      expect(document.activeElement).toBe(button(T.nextPage));
      expect(button(T.nextPage).disabled).toBe(false);

      await userEvent.keyboard('{Enter}');
      await click(T.nextPage);
      expect(host.pageIndex()).toBe(1);
      expect(port.announced).toHaveLength(1);
    });

    it('name the grid they control', async () => {
      await setUp(312);

      for (const name of [T.firstPage, T.previousPage, T.nextPage, T.lastPage]) {
        expect(button(name).getAttribute('aria-controls')).toBe('grid-1');
      }
    });
  });

  describe('the page size', () => {
    it('keeps the first row shown after a size change (D11)', async () => {
      await setUp(312, (h) => h.pageIndex.set(2));

      await userEvent.selectOptions(select()!, '50');
      await fixture.whenStable();

      expect(host.pageSize()).toBe(50);
      expect(host.pageIndex()).toBe(1);
      expect(rangeText()).toBe('51–100 of 312');
      expect(port.announced.at(-1)).toBe('Rows 51 to 100 of 312');
    });

    it('offers the options with the size in use, and hides the select with one size', async () => {
      await setUp(312, (h) => {
        h.options.set([50, 10, 10, 0]);
        h.pageSize.set(25);
      });
      expect(Array.from(select()!.options, (option) => option.value)).toEqual(['10', '25', '50']);
      expect(select()!.value).toBe('25');

      host.options.set([25]);
      await fixture.whenStable();
      expect(select()).toBeNull();
    });
  });

  describe('the binding', () => {
    it('unbinds when destroyed', async () => {
      await setUp(312);

      host.shown.set(false);
      await fixture.whenStable();

      expect(port.bound).toBeNull();
    });

    it('moves to another grid, unbinding the first', async () => {
      await setUp(312);
      const other = new PortStub();
      const grid = {};
      registerPager(grid, other);

      host.target.set(grid);
      await fixture.whenStable();

      expect(port.bound).toBeNull();
      expect(other.bound).not.toBeNull();
    });

    it('shows 0 of 0 and does nothing when refused or bound to something else', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      await setUp(312, (h) => h.target.set({}));

      expect(rangeText()).toBe('0 of 0');
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('not a wj-grid'));

      await click(T.nextPage);
      expect(host.pageIndex()).toBe(0);
    });
  });

  it('speaks the grid language, with numbers in its locale', async () => {
    await setUp(12345, (h) => h.pageIndex.set(1));
    port.texts.set(WJ_GRID_IT.texts);
    port.locale.set('it');
    await fixture.whenStable();

    expect(rangeText()).toBe('26–50 di 12.345');
    expect(element().querySelector('[role=group]')!.getAttribute('aria-label')).toBe('Paginazione');
    await click(WJ_GRID_IT.texts.nextPage);
    expect(port.announced.at(-1)).toBe('Righe da 51 a 75 di 12.345');
  });
});

describe('WjGridPaginator (#269), loadMore mode', () => {
  function loadMore(rowCount: number, configure: (h: PaginatorHost) => void = () => undefined) {
    return setUp(rowCount, (h) => {
      h.mode.set('loadMore');
      configure(h);
    });
  }

  async function clickMore(): Promise<void> {
    await userEvent.click(moreButton(), { force: true });
    await fixture.whenStable();
  }

  it('grows the range from row 0 by a batch, keeping focus, never scrolling (CUJ 4)', async () => {
    await loadMore(60);
    expect(port.bound?.range()).toEqual({ start: 0, end: 25 });
    expect(rangeText()).toBe('25 of 60 rows shown');
    expect(moreButton().textContent!.trim()).toBe('Show 25 more');
    expect(select()).toBeNull();

    await clickMore();
    expect(host.pageIndex()).toBe(1);
    expect(port.bound?.range()).toEqual({ start: 0, end: 50 });
    expect(moreButton().textContent!.trim()).toBe('Show 10 more');
    expect(port.announced.at(-1)).toBe('50 of 60 rows shown');
    expect(document.activeElement).toBe(moreButton());

    await clickMore();
    expect(rangeText()).toBe('60 of 60 rows shown');
    expect(moreButton().textContent!.trim()).toBe('All rows shown');
    expect(moreButton().getAttribute('aria-disabled')).toBe('true');
    expect(moreButton().getAttribute('aria-controls')).toBe('grid-1');
    expect(port.starts).toBe(0);
  });

  it('does nothing once every row is shown', async () => {
    await loadMore(60, (h) => h.pageIndex.set(2));

    await clickMore();

    expect(host.pageIndex()).toBe(2);
    expect(port.announced).toHaveLength(0);
  });

  it('writes nothing after a user sort', async () => {
    await loadMore(312, (h) => h.pageIndex.set(3));

    port.bound!.viewChangedByUser();
    await fixture.whenStable();

    expect(host.pageIndex()).toBe(3);
  });

  it('adds the batches up to a row, never fewer than there are (#882)', async () => {
    await loadMore(312, (h) => h.pageIndex.set(1));

    port.bound!.showRow(3);
    expect(host.pageIndex()).toBe(1);
    port.bound!.showRow(110);
    expect(host.pageIndex()).toBe(4);
    expect(port.bound!.range()).toEqual({ start: 0, end: 125 });
    expect(port.announced).toHaveLength(0);
  });

  it('shows every row when the rows shrink, keeping the requested index (D5)', async () => {
    await loadMore(312, (h) => h.pageIndex.set(5));

    port.rowCount.set(60);
    await fixture.whenStable();
    expect(rangeText()).toBe('60 of 60 rows shown');
    expect(host.pageIndex()).toBe(5);

    port.rowCount.set(312);
    await fixture.whenStable();
    expect(rangeText()).toBe('150 of 312 rows shown');
  });

  it('keeps pageIndex when the mode changes at runtime', async () => {
    await loadMore(312, (h) => h.pageIndex.set(1));

    host.mode.set('pages');
    await fixture.whenStable();

    expect(host.pageIndex()).toBe(1);
    expect(rangeText()).toBe('26–50 of 312');
  });

  it('reads singular forms and the Italian texts', async () => {
    await loadMore(1);
    expect(rangeText()).toBe('1 of 1 row shown');

    port.texts.set(WJ_GRID_IT.texts);
    port.locale.set('it');
    port.rowCount.set(12345);
    await fixture.whenStable();
    expect(rangeText()).toBe('25 di 12.345 righe mostrate');
    expect(moreButton().textContent!.trim()).toBe('Mostra altre 25');

    host.pageSize.set(1);
    await fixture.whenStable();
    expect(moreButton().textContent!.trim()).toBe("Mostra un'altra");
    port.rowCount.set(1);
    await fixture.whenStable();
    expect(rangeText()).toBe('1 di 1 riga mostrata');
    expect(moreButton().textContent!.trim()).toBe('Tutte le righe mostrate');
  });
});
