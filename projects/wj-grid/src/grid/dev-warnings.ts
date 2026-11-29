import { Signal, afterNextRender, effect } from '@angular/core';
import { duplicateIds } from '../core/logic/column-order';
import { usableWidth } from '../core/logic/resize-width';
import type { WjGridResolvedColumn } from '../core/logic/resolve-column';
import type { WjGridColumn } from '../core/model/wj-grid-column';

/** The inputs and computeds the dev-mode checks read. */
export interface DevWarningInputs<T> {
  readonly columns: Signal<readonly WjGridColumn<T>[]>;
  readonly order: Signal<readonly string[]>;
  readonly widths: Signal<Readonly<Record<string, number>>>;
  readonly ariaLabel: Signal<string | undefined>;
  readonly ariaLabelledby: Signal<string | undefined>;
  /** `RowModel.keys`. */
  readonly keys: Signal<readonly unknown[]>;
  /** `ColumnModel.resolved`. */
  readonly resolved: Signal<readonly WjGridResolvedColumn<T>[]>;
  /** `ColumnModel.alwaysShown`. */
  readonly alwaysShown: Signal<string | undefined>;
}

/**
 * Warns, in dev mode, about inputs the grid corrects or ignores: duplicate row keys, widths it
 * ignores or clamps, a repeated order, a hidden column the user cannot show, no accessible name.
 * Each problem once. Call it in an injection context (the component's constructor).
 */
export function warnInDevMode<T>(inputs: DevWarningInputs<T>): void {
  warnOfDuplicateKeys(inputs);
  // Each problem once per key: a column and value for the widths.
  const warned = new Set<string>();
  const warnOnce: WarnOnce = (key, message) => {
    if (!warned.has(key)) {
      warned.add(key);
      console.warn(message);
    }
  };
  warnOfBadWidths(inputs, warnOnce);
  warnOfRepeatedOrder(inputs, warnOnce);
  warnOfUnhideableHiddenColumn(inputs, warnOnce);
  warnAfterFirstRender(inputs);
}

/** Logs `message` the first time `key` is seen. */
type WarnOnce = (key: string, message: string) => void;

/** A warning and the key that logs it once. */
interface Warning {
  readonly key: string;
  readonly message: string;
}

function warnOfDuplicateKeys<T>(inputs: DevWarningInputs<T>): void {
  let duplicatesWarned = false;
  effect(() => {
    const keys = inputs.keys();
    if (!duplicatesWarned && new Set(keys).size !== keys.length) {
      duplicatesWarned = true;
      console.warn('wj-grid: duplicate row keys; set a unique rowId.');
    }
  });
}

/** A resizable column's `maxWidth` below its minimum, and a `widths` entry ignored or clamped. */
function warnOfBadWidths<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const widths = inputs.widths();
    for (const column of inputs.resolved()) {
      if (!column.source.resizable) {
        continue;
      }
      const problems = [maxWidthProblemOf(column), widthProblemOf(column, widths)];
      for (const problem of problems) {
        if (problem) {
          warnOnce(problem.key, problem.message);
        }
      }
    }
  });
}

function maxWidthProblemOf<T>({ id, source, bounds }: WjGridResolvedColumn<T>): Warning | null {
  if (source.maxWidth === undefined || source.maxWidth >= bounds.min) {
    return null;
  }
  return {
    key: `${id}:max=${source.maxWidth}`,
    message: `wj-grid: column "${id}" has a maxWidth below its minimum; the maximum is raised.`,
  };
}

function widthProblemOf<T>(
  { id, bounds }: WjGridResolvedColumn<T>,
  widths: Readonly<Record<string, number>>,
): Warning | null {
  if (!Object.hasOwn(widths, id)) {
    return null;
  }
  const value = widths[id];
  if (!usableWidth(value)) {
    return {
      key: `${id}=${value}`,
      message: `wj-grid: widths["${id}"] is not a positive number; it is ignored.`,
    };
  }
  if (value < bounds.min || value > bounds.max) {
    return {
      key: `${id}=${value}`,
      message: `wj-grid: column "${id}" has a width outside its bounds; it is clamped.`,
    };
  }
  return null;
}

function warnOfRepeatedOrder<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const repeated = duplicateIds(inputs.order());
    if (repeated.length > 0) {
      warnOnce(
        'order-duplicates',
        `wj-grid: order repeats ${repeated.map((id) => `"${id}"`).join(', ')}; the first wins.`,
      );
    }
  });
}

/** A column declared hidden that the user cannot show again. */
function warnOfUnhideableHiddenColumn<T>(inputs: DevWarningInputs<T>, warnOnce: WarnOnce): void {
  effect(() => {
    const keep = inputs.alwaysShown();
    for (const c of inputs.columns()) {
      if (c.visible === false && (!c.hideable || c.id === keep)) {
        warnOnce(
          'visible-not-hideable',
          `wj-grid: column "${c.id}" has visible: false but the user cannot hide it; it is shown.`,
        );
      }
    }
  });
}

/** No accessible name, and a `hideBelow` on the column that never hides. */
function warnAfterFirstRender<T>(inputs: DevWarningInputs<T>): void {
  afterNextRender(() => {
    if (!inputs.ariaLabel() && !inputs.ariaLabelledby()) {
      console.warn('wj-grid: the grid has no accessible name; set ariaLabel or ariaLabelledby.');
    }
    const keep = inputs.columns().find((column) => column.id === inputs.alwaysShown());
    if (keep?.hideBelow !== undefined) {
      console.warn(
        `wj-grid: column "${keep.id}" never hides (it is the row header, or the first declared ` +
          'column); ' +
          'its hideBelow is ignored.',
      );
    }
  });
}
