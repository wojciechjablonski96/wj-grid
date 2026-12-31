import { type Signal, computed, linkedSignal } from '@angular/core';
import type { PivotPort } from '../../core/contracts/pivot-port';
import type { WjGridPivotTexts } from '../../core/i18n/pivot-texts';
import type { WjGridPivot, WjGridPivotValue } from '../../core/model/wj-grid-pivot';
import {
  type PivotListName,
  type PivotTotalName,
  freeValue,
  pivotLists,
  valueWith,
} from './pivot-fields';
import { valueKey } from './pivot-plan';

/** What the switch gives the first time: the groups there are, and how many rows each has (D17). */
const FIRST: WjGridPivot = { columns: [], values: [] };

/** Changes the order or the length of a list, whose entries `keyOf` tells apart. */
type ListEdit = <E>(entries: readonly E[], keyOf: (entry: E) => string) => readonly E[];

/**
 * What people do to a pivot in its panel (#888, D17): each change is one write. It changes the lists
 * of the models, not those shown, so that what has no effect now stays there (D3).
 */
export class PivotEditor {
  /** Those of the panel; none without a pivot. */
  readonly lists = computed(() =>
    this.port.isWanted() ? pivotLists(this.port, this.texts()) : [],
  );
  /** What the switch turned off, until anything else changes the model. */
  private readonly turnedOff = linkedSignal<WjGridPivot | null, WjGridPivot | null>({
    source: () => this.port.pivot(),
    computation: () => null,
  });

  constructor(
    private readonly port: PivotPort,
    private readonly texts: Signal<WjGridPivotTexts>,
  ) {}

  turnOn(): void {
    this.port.write({ pivot: this.turnedOff() ?? FIRST });
  }

  turnOff(): void {
    const pivot = this.port.pivot();
    this.port.write({ pivot: null });
    this.turnedOff.set(pivot);
  }

  add(name: PivotListName, columnId: string): void {
    const { columns, values } = this.pivot();
    switch (name) {
      case 'rows':
        this.port.write({ groupBy: withLast(this.port.groupBy(), columnId) });
        break;
      case 'columns':
        this.port.write({ pivot: { values, columns: withLast(columns, columnId) } });
        break;
      case 'values': {
        const value = freeValue(this.port, columnId);
        if (value) {
          this.port.write({ pivot: { columns, values: [...values, value] } });
        }
      }
    }
  }

  /** A field that is in the rows and, without effect, in the columns goes from both. */
  remove(name: PivotListName, key: string): void {
    const others: ListEdit = (entries, keyOf) => entries.filter((entry) => keyOf(entry) !== key);
    const { columns, values } = this.pivot();
    if (name === 'rows' && columns.includes(key)) {
      const groupBy = others(this.port.groupBy(), String);
      this.port.write({ groupBy, pivot: { values, columns: others(columns, String) } });
    } else {
      this.edit(name, others);
    }
  }

  /** Swaps a field with one next to it. */
  swap(name: PivotListName, key: string, other: string): void {
    this.edit(name, (entries, keyOf) => {
      const from = entries.findIndex((entry) => keyOf(entry) === key);
      const to = entries.findIndex((entry) => keyOf(entry) === other);
      const swapped = [...entries];
      swapped[from] = entries[to];
      swapped[to] = entries[from];
      return swapped;
    });
  }

  /** Totals a value in another way. The same value again, without effect until now, goes. */
  chooseTotal(key: string, total: PivotTotalName): void {
    const { columns, values } = this.pivot();
    const place = values.findIndex((value) => this.keyOf(value) === key);
    const changed = valueWith(this.port.columns().get(values[place].columnId)!, total);
    this.port.write({
      pivot: {
        columns,
        values: values
          .map((value, index) => (index === place ? changed : value))
          .filter((value, index) => index === place || this.keyOf(value) !== key),
      },
    });
  }

  private edit(name: PivotListName, change: ListEdit): void {
    const { columns, values } = this.pivot();
    switch (name) {
      case 'rows':
        this.port.write({ groupBy: change(this.port.groupBy(), String) });
        break;
      case 'columns':
        this.port.write({ pivot: { values, columns: change(columns, String) } });
        break;
      case 'values':
        this.port.write({
          pivot: { columns, values: change(values, (value) => this.keyOf(value)) },
        });
    }
  }

  private pivot(): WjGridPivot {
    return this.port.pivot() ?? FIRST;
  }

  private keyOf({ columnId, aggregate }: WjGridPivotValue): string {
    const own = this.port.columns().get(columnId)?.source.aggregate;
    return valueKey(columnId, aggregate ?? own);
  }
}

/** With an id at the end, once. */
function withLast(ids: readonly string[], id: string): readonly string[] {
  return [...ids.filter((other) => other !== id), id];
}
