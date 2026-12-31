import { WritableSignal, isDevMode } from '@angular/core';
import { sanitizeState } from '../core/logic/grid-state';
import type { WjGridCombinedFilter } from '../core/model/wj-grid-combined-filter';
import type { WjGridPivot } from '../core/model/wj-grid-pivot';
import type { WjGridState } from '../core/model/wj-grid-state';
import type { ColumnModels } from './column-model';

/** The two-way models a {@link WjGridState} composes. */
export interface StateModels extends Omit<ColumnModels, 'written'> {
  readonly sort: WritableSignal<NonNullable<WjGridState['sort']>>;
  readonly filters: WritableSignal<NonNullable<WjGridState['filters']>>;
  readonly combinedFilter: WritableSignal<WjGridCombinedFilter | null>;
  readonly quickFilter: WritableSignal<string>;
  readonly groupBy: WritableSignal<NonNullable<WjGridState['groupBy']>>;
  readonly openRowGroups: WritableSignal<NonNullable<WjGridState['openRowGroups']>>;
  readonly calculatedColumns: WritableSignal<NonNullable<WjGridState['calculatedColumns']>>;
  readonly pivot: WritableSignal<WjGridPivot | null>;
}

type Field = keyof StateModels;

const FIELDS: readonly Field[] = [
  'sort',
  'filters',
  'combinedFilter',
  'quickFilter',
  'widths',
  'order',
  'visibility',
  'pinning',
  'openColumnGroups',
  'groupBy',
  'openRowGroups',
  'calculatedColumns',
  'pivot',
];

/**
 * The grid's state as one object (#266): reads the models, restores them, and emits once per
 * user action. `ColumnModel`, `GridSorting`, `GridFiltering` and `QuickFiltering` call {@link written} after each
 * write; a restore writes the models itself, so it never emits.
 */
export class GridState {
  private emitPending = false;

  constructor(
    private readonly models: StateModels,
    private readonly emit: (state: WjGridState) => void,
    private readonly destroyed: () => boolean,
  ) {}

  /** Every field, each the model's current value (D2). */
  read(): WjGridState {
    return {
      sort: this.models.sort(),
      filters: this.models.filters(),
      combinedFilter: this.models.combinedFilter() ?? null,
      quickFilter: textOf(this.models.quickFilter()),
      widths: this.models.widths(),
      order: this.models.order(),
      visibility: this.models.visibility(),
      pinning: this.models.pinning(),
      openColumnGroups: this.models.openColumnGroups(),
      groupBy: this.models.groupBy(),
      openRowGroups: this.models.openRowGroups(),
      calculatedColumns: this.models.calculatedColumns(),
      pivot: this.models.pivot() ?? null,
    };
  }

  /**
   * `setState`: the whole view from `value`, absent fields empty (D3, D6). Only the calculated
   * columns stay when they are absent: they are made by the user, not a view of columns (#886, D1).
   */
  restore(value: unknown): void {
    const state = this.sanitized(value, 'setState');
    for (const field of FIELDS) {
      if (field !== 'calculatedColumns' || state[field]) {
        this.write(field, state[field] ?? emptyOf(field));
      }
    }
  }

  /**
   * `initialState`: the fields it holds, before the first render (D4); a field wins over a bound
   * model that is not empty, with a warning in development.
   */
  restoreInitial(value: unknown): void {
    const state = this.sanitized(value, 'initialState');
    const overwritten: string[] = [];
    for (const field of FIELDS) {
      const restored = state[field];
      if (restored !== undefined) {
        if (!isEmpty(this.models[field]()) && !sameValue(this.models[field](), restored)) {
          overwritten.push(field);
        }
        this.write(field, restored);
      }
    }
    if (overwritten.length > 0 && isDevMode()) {
      console.warn(
        `wj-grid: initialState replaced the bound ${overwritten.join(', ')}; bind either the ` +
          'model or the initialState field.',
      );
    }
  }

  /** After a user action wrote a model: one `stateChange` for all the writes of this task (D5). */
  written(): void {
    if (this.emitPending) {
      return;
    }
    this.emitPending = true;
    queueMicrotask(() => {
      this.emitPending = false;
      if (!this.destroyed()) {
        this.emit(this.read());
      }
    });
  }

  private sanitized(value: unknown, from: string): WjGridState {
    const { state, dropped } = sanitizeState(value);
    if (dropped.length > 0 && isDevMode()) {
      console.warn(`wj-grid: ${from} dropped what it could not read: ${dropped.join(', ')}.`);
    }
    return state;
  }

  /** Writes a model only when its value changes, so an unchanged one emits no change event. */
  private write(field: Field, value: unknown): void {
    const model = this.models[field] as WritableSignal<unknown>;
    if (!sameValue(model(), value)) {
      model.set(value);
    }
  }
}

function emptyOf(field: Field): unknown {
  if (field === 'quickFilter') {
    return '';
  }
  if (field === 'combinedFilter' || field === 'pivot') {
    return null;
  }
  const isList = field === 'sort' || field === 'order' || field === 'groupBy';
  return isList ? [] : {};
}

/** The app may bind what it read from storage: something else than a text is none (#274, D1). */
function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Whether a model holds nothing; the quick filter's is a text, bound to `null` at times. */
function isEmpty(value: object | string | null | undefined): boolean {
  return typeof value === 'object' && value !== null
    ? Object.keys(value).length === 0
    : textOf(value) === '';
}

/** Plain JSON data only: the same entries in the same order. */
function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
