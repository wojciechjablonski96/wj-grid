import {
  ChangeDetectionStrategy,
  Component,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  computed,
  effect,
  input,
  isDevMode,
  signal,
} from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { CellFormulas, CellFormulasPort } from '../../core/contracts/cell-formulas-port';
import { WJ_GRID_FORMULAS_EN, type WjGridFormulaTexts } from '../../core/i18n/formula-texts';
import { NO_FORMULAS } from '../../core/logic/formula-writing';
import { resolveColumn } from '../../core/logic/resolve-column';
import { gridPortsOf } from '../../core/services/grid-ports';
import { formulaColumns } from './formula-columns';
import { formulaProblems } from './formula-warnings';
import { FormulaWriting } from './formula-writing';
import { SheetResults } from './sheet-results';

const NO_COLUMNS: readonly WjGridColumn<unknown>[] = [];

/**
 * Calculates the formulas in the cells of a `wj-grid` (#887): in a column with `formulas`, a text
 * that starts with `=`, such as `=[price]"R-4" * 1.5`. A sibling of the grid, bound with a template
 * reference:
 *
 * ```html
 * <wj-grid #grid [rows]="orders()" [columns]="columns" [rowId]="orderId" />
 * <wj-grid-formulas [for]="grid" />
 * ```
 *
 * The row keeps the formula, and what the grid shows, sorts, filters, adds up, copies and exports is
 * its result. One that cannot be calculated has a blank cell, with the sign of an error that says
 * why. With rows of a server (`remote`) nothing is calculated. One for each grid: a second one is
 * refused with a dev warning.
 */
@Component({
  selector: 'wj-grid-formulas',
  templateUrl: './wj-grid-formulas.html',
  styleUrl: './wj-grid-formulas.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridFormulas implements OnChanges, OnDestroy {
  /** The grid whose formulas are calculated: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** The words, in English by default; `WJ_GRID_FORMULAS_IT` has the Italian ones. */
  readonly texts = input<WjGridFormulaTexts>(WJ_GRID_FORMULAS_EN);

  private readonly port = signal<CellFormulasPort | null>(null);
  /** `null` when nothing is calculated. */
  private readonly results = computed(() => {
    const port = this.port();
    return port && !port.isRemote() ? new SheetResults(port) : null;
  });
  /** `null` when nothing is calculated. */
  private readonly writing = computed(() => {
    const results = this.results();
    return results && new FormulaWriting(results, this.texts);
  });
  private readonly columns = computed(() => {
    const appColumns = this.port()?.appColumns() ?? NO_COLUMNS;
    const results = this.results();
    return results ? formulaColumns(appColumns, results, this.texts) : appColumns;
  });
  /** What the app may ask for, by the id of the column. */
  private readonly values = computed(() => {
    const port = this.port();
    return new Map(
      this.columns().map((column) => {
        const { locale, texts } = port!.intl;
        return [column.id, resolveColumn(column, locale(), texts()).value];
      }),
    );
  });
  /** What the grid asks. */
  private readonly formulas: CellFormulas = {
    columns: this.columns,
    addressOf: (row) => this.writing()?.addressOf(row) ?? null,
    lift: (place) => (this.writing() ?? NO_FORMULAS).lift(place),
    readBlock: (entries) => (this.writing() ?? NO_FORMULAS).readBlock(entries),
    open: (place) => this.writing()?.open(place) ?? null,
    texts: this.texts,
  };
  /** Leaves the place of the grid free; `null` while there is none. */
  private unbind: (() => void) | null = null;

  constructor() {
    if (isDevMode()) {
      this.warnOfColumns();
    }
  }

  /** Binds when `for` changes. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.leave();
      this.bindTo(this.for());
    }
  }

  /** The grid shows the formulas again. */
  ngOnDestroy(): void {
    this.leave();
  }

  /**
   * The value of a cell of the app's columns: the result of its formula, or what it has without one.
   * `null` for a formula that cannot be calculated. It reads signals, so a template and a `computed`
   * follow it; the `rows` and the `value` of a column must not read it, as it is made from them.
   */
  resultOf(row: unknown, columnId: string): unknown {
    return this.values().get(columnId)?.(row);
  }

  /** Says each problem of the columns once. */
  private warnOfColumns(): void {
    const said = new Set<string>();
    effect(() => {
      const port = this.port();
      const problems = port ? formulaProblems(port.appColumns(), port.isRemote()) : [];
      for (const problem of problems.filter((text) => !said.has(text))) {
        said.add(problem);
        console.warn(`wj-grid-formulas: ${problem}`);
      }
    });
  }

  private bindTo(grid: object): void {
    const port = gridPortsOf(grid)?.formulas;
    this.unbind = port?.bind(this.formulas, () => this.leave()) ?? null;
    this.port.set(this.unbind && port ? port : null);
    if (!this.unbind && isDevMode()) {
      console.warn(
        port
          ? 'wj-grid-formulas: a second one is bound to this grid and is ignored; bind one per grid.'
          : 'wj-grid-formulas: `for` is not a wj-grid; bind it with a template reference.',
      );
    }
  }

  private leave(): void {
    this.unbind?.();
    this.unbind = null;
    this.port.set(null);
  }
}
