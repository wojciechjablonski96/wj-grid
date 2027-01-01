import { Injector, WritableSignal } from '@angular/core';
import { WjGridColumn, WjGridLayout, WjGridSortKey } from '@wojciechjablonski/grid-angular';

import type { BenchApi, ScrollCost } from './bench-api';
import { ChartTarget, sampleChart } from './chart-sample';
import { forgetSearchedTexts } from './forget-searched-texts';
import { GridMeasure, MeasureRow, MeasureSizing, afterPaint, collectGarbage } from './grid-measure';
import { PivotTarget, samplePivot } from './pivot-sample';
import { ServerTreeTarget, sampleServerTree } from './server-tree-sample';
import { SHUFFLE_SEED, shuffle } from './shuffle';
import { SwitchTarget, sampleSwitch } from './switch-sample';

/** The rows of the scrolled rowgroup: the data rows, without pinned rows (#270). */
const DATA_ROW = '.sizer > [role=row]';

/** What the window API drives on the bench page: its grid inputs and the grid element. */
export interface BenchTarget extends SwitchTarget, PivotTarget, ChartTarget, ServerTreeTarget {
  readonly rows: WritableSignal<readonly MeasureRow[]>;
  readonly quickFilter: WritableSignal<string>;
  readonly columns: WritableSignal<readonly WjGridColumn<MeasureRow>[]>;
  readonly sort: WritableSignal<readonly WjGridSortKey[]>;
  readonly order: WritableSignal<readonly string[]>;
  readonly visibility: WritableSignal<Readonly<Record<string, boolean>>>;
  readonly pinned: WritableSignal<boolean>;
  readonly tallRows: WritableSignal<boolean>;
  /** Whether the grid is as narrow as a phone (#328). */
  readonly phone: WritableSignal<boolean>;
}

interface LoadedData {
  readonly columns: readonly WjGridColumn<MeasureRow>[];
  readonly rows: readonly MeasureRow[];
}

/** What a call needs before it runs. */
interface Needs {
  readonly data?: boolean;
  readonly prepared?: boolean;
}

/** The text of the first data row of `grid`, by `aria-rowindex`; empty without data rows. */
function firstRowText(grid: HTMLElement): string {
  const rows = Array.from(grid.querySelectorAll(DATA_ROW));
  const index = (row: Element): number => Number(row.getAttribute('aria-rowindex'));
  const first = rows.reduce<Element | undefined>(
    (best, row) => (best && index(best) <= index(row) ? best : row),
    undefined,
  );
  return first?.textContent ?? '';
}

/** The rows `grid` has in all, shown or not, its header included. */
function rowCount(grid: HTMLElement): number {
  return Number(grid.querySelector('[aria-rowcount]')?.getAttribute('aria-rowcount'));
}

/**
 * The measurement functions the driver calls on `window.wjGridBench` (§2 of
 * docs/designs/wj-grid-271-performance-benchmark.md). One call at a time; each timed sample
 * starts from a settled, collected page.
 */
export class BenchWindowApi implements BenchApi {
  private data?: LoadedData;
  private busy = false;
  private prepared = false;

  constructor(
    private readonly target: BenchTarget,
    private readonly measure: GridMeasure,
    private readonly injector: Injector,
  ) {}

  load(
    rows: number,
    columns: number,
    sizing: MeasureSizing,
    layout: WjGridLayout = 'table',
  ): Promise<void> {
    return this.call({}, async () => {
      const generated = this.measure.generate(rows, columns, sizing);
      const data = { columns: generated.columns, rows: shuffle(generated.rows, SHUFFLE_SEED) };
      this.data = data;
      await this.settle(() => {
        const target = this.target;
        target.columns.set(data.columns);
        target.rows.set(data.rows);
        target.sort.set([]);
        target.quickFilter.set('');
        target.order.set([]);
        target.visibility.set({});
        target.pinned.set(false);
        target.tallRows.set(false);
        target.phone.set(sizing === 'phone');
        target.cards.set(layout === 'cards');
        this.scrollToStart();
      });
    });
  }

  firstPaint(): Promise<number> {
    return this.call({ data: true }, async () => {
      const rows = this.loaded().rows;
      await this.settle(() => this.target.rows.set([]));
      const time = await this.sample(() => this.target.rows.set(rows));
      if (this.measure.dataCellCount(this.target.grid()) === 0) {
        throw new Error('wjGridBench: no work measured');
      }
      return time;
    });
  }

  sort(key: WjGridSortKey, accented = false): Promise<number> {
    return this.call({ data: true }, async () => {
      const columns = this.loaded().columns;
      if (accented) {
        await this.settle(() => this.target.columns.set(accentedColumns(columns)));
      }
      try {
        await this.settle(() => this.target.sort.set([]));
        const unsorted = firstRowText(this.target.grid());
        const time = await this.sample(() => this.target.sort.set([key]));
        if (firstRowText(this.target.grid()) === unsorted) {
          throw new Error('wjGridBench: no work measured');
        }
        return time;
      } finally {
        // The next measurement of the page starts unsorted, as it does alone in a page (#294).
        await this.settle(() => {
          this.target.sort.set([]);
          this.target.columns.set(columns);
        });
      }
    });
  }

  switchLayout(to: WjGridLayout): Promise<number> {
    return this.call({ data: true }, () =>
      sampleSwitch(this.target, to, this.measure, this.injector),
    );
  }

  quickFilter(word: string): Promise<number> {
    return this.call({ data: true }, async () => {
      await forgetSearchedTexts(
        { rows: this.target.rows, text: this.target.quickFilter },
        word,
        () => this.settle(() => undefined),
      );
      const grid = this.target.grid();
      const all = rowCount(grid);
      try {
        const time = await this.sample(() => this.target.quickFilter.set(word));
        const leavesSomeRowsOut = rowCount(grid) < all && this.measure.dataCellCount(grid) > 0;
        if (!leavesSomeRowsOut) {
          throw new Error('wjGridBench: no work measured');
        }
        return time;
      } finally {
        await this.settle(() => this.target.quickFilter.set(''));
      }
    });
  }

  pivot(): Promise<number> {
    return this.call({ data: true }, () => samplePivot(this.target, this.measure, this.injector));
  }

  chart(): Promise<number> {
    return this.call({ data: true }, () => sampleChart(this.target, this.measure, this.injector));
  }

  serverTree(): Promise<number> {
    return this.call({ data: true }, () =>
      sampleServerTree(this.target, this.measure, this.injector),
    );
  }

  prepareScroll(): Promise<void> {
    return this.call({ data: true }, async () => {
      if (this.target.cards()) {
        // The grid forgets the heights it measured when its layout changes. From the start, or it
        // would measure the cards around the last scroll position, which the timed scroll reaches.
        await this.settle(() => this.scrollToStart());
        await this.settle(() => this.target.cards.set(false));
        await this.settle(() => this.target.cards.set(true));
      }
      await this.settle(() => this.scrollToStart());
      collectGarbage();
      await afterPaint();
      this.prepared = true;
    });
  }

  scroll(axis: 'block' | 'inline', steps: number): Promise<ScrollCost> {
    return this.call({ data: true, prepared: true }, () =>
      this.measure.scrollCost(this.target.grid(), axis, steps),
    );
  }

  /** Runs `work` alone, after checking what it `needs`; any call but `prepareScroll` unprepares. */
  private async call<T>(needs: Needs, work: () => Promise<T>): Promise<T> {
    if (this.busy) {
      throw new Error('wjGridBench: busy');
    }
    const wasPrepared = this.prepared;
    this.prepared = false;
    if (needs.data && !this.data) {
      throw new Error('wjGridBench: no data loaded');
    }
    if (needs.prepared && !wasPrepared) {
      throw new Error('wjGridBench: not prepared');
    }
    this.busy = true;
    try {
      return await work();
    } finally {
      this.busy = false;
    }
  }

  /** One timed sample (D4): collect, wait for a quiet frame, then time `write` to settled. */
  private async sample(write: () => void): Promise<number> {
    collectGarbage();
    await afterPaint();
    return this.measure.timeToRender(write, this.injector);
  }

  /** Applies `write` and waits for the settled end point, untimed. */
  private async settle(write: () => void): Promise<void> {
    await this.measure.timeToRender(write, this.injector);
  }

  private scrollToStart(): void {
    const grid = this.target.grid();
    grid.scrollTop = 0;
    grid.scrollLeft = 0;
  }

  private loaded(): LoadedData {
    if (!this.data) {
      throw new Error('wjGridBench: no data loaded');
    }
    return this.data;
  }
}

/** `columns` with the first one formatted with an accent, the collator's slow path (#260). */
function accentedColumns(columns: readonly WjGridColumn<MeasureRow>[]): WjGridColumn<MeasureRow>[] {
  return columns.map((column, j) =>
    j === 0 ? { ...column, format: (value: unknown) => `Élan ${String(value)}` } : column,
  );
}
