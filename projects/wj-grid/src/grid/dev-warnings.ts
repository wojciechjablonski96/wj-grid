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
  let duplicatesWarned = false;
  effect(() => {
    const keys = inputs.keys();
    if (!duplicatesWarned && new Set(keys).size !== keys.length) {
      duplicatesWarned = true;
      console.warn('wj-grid: duplicate row keys; set a unique rowId.');
    }
  });
  // Each problem once per key: a column and value for the widths (#261, § 2).
  const warned = new Set<string>();
  const warnOnce = (key: string, message: string): void => {
    if (!warned.has(key)) {
      warned.add(key);
      console.warn(message);
    }
  };
  effect(() => {
    const widths = inputs.widths();
    for (const column of inputs.resolved()) {
      const { id, source, bounds } = column;
      if (!source.resizable) {
        continue;
      }
      if (source.maxWidth !== undefined && source.maxWidth < bounds.min) {
        warnOnce(
          `${id}:max=${source.maxWidth}`,
          `wj-grid: column "${id}" has a maxWidth below its minimum; the maximum is raised.`,
        );
      }
      if (!Object.hasOwn(widths, id)) {
        continue;
      }
      const value = widths[id];
      if (!usableWidth(value)) {
        warnOnce(
          `${id}=${value}`,
          `wj-grid: widths["${id}"] is not a positive number; it is ignored.`,
        );
      } else if (value < bounds.min || value > bounds.max) {
        warnOnce(
          `${id}=${value}`,
          `wj-grid: column "${id}" has a width outside its bounds; it is clamped.`,
        );
      }
    }
  });
  // Column order and visibility (#262, § 11).
  effect(() => {
    const repeated = duplicateIds(inputs.order());
    if (repeated.length > 0) {
      warnOnce(
        'order-duplicates',
        `wj-grid: order repeats ${repeated.map((id) => `"${id}"`).join(', ')}; the first wins.`,
      );
    }
  });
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
  afterNextRender(() => {
    if (!inputs.ariaLabel() && !inputs.ariaLabelledby()) {
      console.warn('wj-grid: the grid has no accessible name; set ariaLabel or ariaLabelledby.');
    }
    const keep = inputs.columns().find((c) => c.id === inputs.alwaysShown());
    if (keep?.hideBelow !== undefined) {
      console.warn(
        `wj-grid: column "${keep.id}" never hides (it is the row header, or the first declared ` +
          'column); ' +
          'its hideBelow is ignored.',
      );
    }
  });
}
