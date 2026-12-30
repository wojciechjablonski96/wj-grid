import type { DistinctValue } from '../../core/logic/distinct-values';
import { allowedKeys } from '../../core/logic/filter-rows';
import type { WjGridColumnFilter, WjGridValueFilter } from '../../core/model/wj-grid-filter';

/** The keys of the values checked in the filter dialog (#273, D11). */
export type CheckedKeys = ReadonlySet<string | null>;

/**
 * What the dialog lists: the values of the current set that no row has any more, then the ones of
 * the rows. The first come first, as a long list is cut and Apply must not keep or drop them unseen.
 * No row gives their text: `textOfKey` does; nor how many rows have them, which is `countOfGone`.
 */
export function choicesOf(
  values: readonly DistinctValue[],
  filter: WjGridColumnFilter | null,
  textOfKey: (key: string) => string,
  countOfGone: DistinctValue['count'],
): readonly DistinctValue[] {
  const keys = new Set(values.map((value) => value.key));
  const gone = [...new Set(allowedKeys(filter))].filter((key) => !keys.has(key));
  return [
    ...gone.map((key) => ({ key, text: key === null ? '' : textOfKey(key), count: countOfGone })),
    ...values,
  ];
}

/** What is checked at first: the current set, else everything. */
export function initialKeys(
  choices: readonly DistinctValue[],
  filter: WjGridColumnFilter | null,
): CheckedKeys {
  return new Set(allowedKeys(filter) ?? choices.map((choice) => choice.key));
}

/** What is checked once more values came: the ones never seen before are too (#747). */
export function withNewKeys(
  checked: CheckedKeys,
  seen: CheckedKeys,
  seenBefore: CheckedKeys,
): CheckedKeys {
  return new Set([...checked, ...[...seen].filter((key) => !seenBefore.has(key))]);
}

export function areSameKeys(a: CheckedKeys, b: CheckedKeys): boolean {
  return a.size === b.size && [...a].every((key) => b.has(key));
}

/** The checked values as a filter; `null`, no filter, when all of them are. */
export function valueFilterOf(
  choices: readonly DistinctValue[],
  checked: CheckedKeys,
): WjGridValueFilter | null {
  const values = choices.map((choice) => choice.key).filter((key) => checked.has(key));
  return values.length === choices.length ? null : { values };
}

/** Checks or unchecks some values, leaving the others as they are. */
export function withKeys(
  checked: CheckedKeys,
  choices: readonly DistinctValue[],
  isChecked: boolean,
): CheckedKeys {
  const next = new Set(checked);
  for (const { key } of choices) {
    if (isChecked) {
      next.add(key);
    } else {
      next.delete(key);
    }
  }
  return next;
}
