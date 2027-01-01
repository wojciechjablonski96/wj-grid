import {
  ChangeDetectionStrategy,
  Component,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  type TemplateRef,
  computed,
  effect,
  input,
  isDevMode,
  signal,
  viewChild,
} from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { CellFormulas, CellFormulasPort } from '../../core/contracts/cell-formulas-port';
import type { FormulaCell } from '../../core/contracts/formula-editor';
import { WJ_GRID_FORMULAS_EN, type WjGridFormulaTexts } from '../../core/i18n/formula-texts';
import { hasFormulas } from '../../core/logic/formula-text';
import { type FormulaPlace, NO_FORMULAS } from '../../core/logic/formula-writing';
import { resolveColumn } from '../../core/logic/resolve-column';
import { gridPortsOf } from '../../core/services/grid-ports';
import { formulaColumns } from './formula-columns';
import { formulaProblems, sameTextProblem } from './formula-warnings';
import { FormulaWriting } from './formula-writing';
import { SheetResults } from './sheet-results';
import { WjGridFormulaField } from './wj-grid-formula-field';
import { WrittenCell } from './written-cell';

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
  imports: [WjGridFormulaField],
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
  /** The columns as the grid has them, by their id. */
  private readonly resolved = computed(() => {
    const port = this.port();
    return new Map(
      this.columns().map((column) => {
        const { locale, texts } = port!.intl;
        return [column.id, resolveColumn(column, locale(), texts())];
      }),
    );
  });
  /** What the grid asks. */
  private readonly formulas: CellFormulas = {
    columns: this.columns,
    addressOf: (row) => this.writing()?.addressOf(row) ?? null,
    lift: (place) => (this.writing() ?? NO_FORMULAS).lift(place),
    readBlock: (entries) => (this.writing() ?? NO_FORMULAS).readBlock(entries),
    open: (place) => this.open(place),
    texts: this.texts,
  };
  private readonly field = viewChild.required<TemplateRef<unknown>>('field');
  /** Leaves the place of the grid free; `null` while there is none. */
  private unbind: (() => void) | null = null;

  constructor() {
    if (isDevMode()) {
      this.warnOfColumns();
      this.warnOfKeys();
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
    return this.resolved().get(columnId)?.value(row);
  }

  private open(place: FormulaPlace): FormulaCell | null {
    const port = this.port();
    const draft = this.writing()?.open(place);
    if (!port || !draft) {
      return null;
    }
    return new WrittenCell({
      draft,
      column: this.resolved().get(place.columnId)!,
      row: place.row,
      intl: port.intl,
      texts: this.texts,
      template: this.field(),
    });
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

  /** Says once that two rows have keys with the same text, where a formula can name them. */
  private warnOfKeys(): void {
    const warning = effect(() => {
      const problem = sameTextProblem(this.keysOfSheet());
      if (problem) {
        console.warn(`wj-grid-formulas: ${problem}`);
        warning.destroy();
      }
    });
  }

  /** The keys of the rows; none where nothing is calculated. */
  private keysOfSheet(): readonly (string | number)[] {
    const port = this.port();
    const rowId = port?.rowId();
    const isCalculated = port && !port.isRemote() && port.appColumns().some(hasFormulas);
    return isCalculated && rowId ? port.rows().map((row) => rowId(row)) : [];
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
