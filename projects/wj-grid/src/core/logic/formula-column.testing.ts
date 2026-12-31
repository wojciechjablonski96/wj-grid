import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import type { WjGridColumnBase } from '../model/wj-grid-column-base';
import { withFacts } from './cell-facts';
import { isFormula } from './formula-text';
import { type ResolvedColumn, resolveColumn } from './resolve-column';

/** A row whose `value` may be a formula. */
export interface HeldRow {
  readonly value: unknown;
}

/**
 * A column of formulas, with the results in `results`, by formula; one that has none there is wrong.
 */
export function formulaColumn(
  results: Readonly<Record<string, unknown>>,
  extra: Partial<WjGridColumnBase<HeldRow>> = {},
): ResolvedColumn<HeldRow> {
  const stored = ({ value }: HeldRow): unknown => value;
  const value = (row: HeldRow): unknown =>
    isFormula(row.value) ? (results[row.value] ?? null) : row.value;
  const column: WjGridColumnBase<HeldRow> = {
    id: 'value',
    header: 'Value',
    type: 'number',
    editable: true,
    formulas: true,
    ...extra,
    value,
  };
  const isWrong = (row: HeldRow): boolean => isFormula(row.value) && !(row.value in results);
  return resolveColumn<HeldRow>(
    withFacts(column, { stored, isWrong }),
    WJ_GRID_EN.locale,
    WJ_GRID_EN.texts,
  );
}
