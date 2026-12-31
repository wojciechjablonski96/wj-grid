import { type Signal, effect, signal, untracked } from '@angular/core';
import type { ChartPort } from '../../core/contracts/chart-port';
import type { ChartCells } from '../../core/logic/chart-cells';
import { type ChartData, readChart } from '../../core/logic/chart-data';
import { type ChartPlan, planChart, swapChart } from '../../core/logic/chart-plan';

/** How long the mark, or the values, rest before the chart follows. */
const REST_MS = 100;
/** Values that change all the time are read no more often than this. */
const LEAST_BETWEEN_READS_MS = 500;

interface LastRead {
  readonly plan: ChartPlan | null;
  readonly turn: number;
  readonly at: number;
}

/**
 * The cells a chart has taken from its grid, and what they have now (#891, D4). Made in an
 * injection context. Without a grid, or closed, it has nothing and reads nothing.
 */
export class ChartReader {
  /** What the grid has now for the cells that were taken; `null` before any was. */
  readonly data: Signal<ChartData | null>;
  /** What was taken. */
  readonly plan: Signal<ChartPlan | null>;

  private readonly currentPlan = signal<ChartPlan | null>(null);
  private readonly current = signal<ChartData | null>(null);
  private taken: ChartCells | null = null;
  /** The grid of the cells that were taken. */
  private followed: ChartPort | null = null;
  /** Just opened, or beside another grid: a mark that is there is taken without a wait. */
  private isNew = true;

  /** Counts the reads that are due. */
  private readonly turn = signal(0);
  private lastRead: LastRead = { plan: null, turn: 0, at: 0 };

  /** `grid` is `null` while the chart is closed. */
  constructor(private readonly grid: Signal<ChartPort | null>) {
    this.data = this.current.asReadonly();
    this.plan = this.currentPlan.asReadonly();
    effect((onCleanup) => this.followMark(onCleanup));
    effect((onCleanup) => this.followValues(onCleanup));
  }

  /** The other way round, until other cells are taken. */
  swap(): void {
    this.currentPlan.update((plan) => plan && swapChart(plan));
  }

  private followMark(onCleanup: (stop: () => void) => void): void {
    const grid = this.grid();
    if (grid !== this.followed) {
      this.followed = grid;
      this.forget();
    }
    if (!grid) {
      return;
    }
    const marked = grid.marked();
    const isAtOnce = this.isNew;
    this.isNew = false;
    if (!marked || marked === this.taken) {
      return;
    }
    if (isAtOnce) {
      this.take(marked, grid);
      return;
    }
    const timer = setTimeout(() => this.take(marked, grid), REST_MS);
    onCleanup(() => clearTimeout(timer));
  }

  /** Not tracked: rows that change later make no other plan. */
  private take(cells: ChartCells, grid: ChartPort): void {
    this.taken = cells;
    this.currentPlan.set(untracked(() => planChart(cells, grid.source())));
  }

  private forget(): void {
    this.taken = null;
    this.isNew = true;
    this.currentPlan.set(null);
  }

  /**
   * Reads for another plan and for a turn that is due. Any other run is for a value that changed,
   * one of the app's signals too: it only makes a turn due, and follows no value until then.
   */
  private followValues(onCleanup: (stop: () => void) => void): void {
    const grid = this.grid();
    const plan = this.plan();
    const turn = this.turn();
    const { lastRead } = this;
    if (plan && plan === lastRead.plan && turn === lastRead.turn) {
      const next = lastRead.at + LEAST_BETWEEN_READS_MS - performance.now();
      const timer = setTimeout(() => this.turn.set(turn + 1), Math.max(REST_MS, next));
      onCleanup(() => clearTimeout(timer));
      return;
    }
    this.lastRead = { plan, turn, at: performance.now() };
    this.current.set(grid && plan && readChart(plan, grid.source()));
  }
}
