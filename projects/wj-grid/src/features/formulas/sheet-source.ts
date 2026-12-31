import { type Signal, computed } from '@angular/core';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { CellFormulasPort } from '../../core/contracts/cell-formulas-port';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import { hasData } from '../../core/logic/control-columns';
import { expressionFunctions } from '../../core/logic/expression-functions';
import type { NamedColumn } from '../../core/logic/expression-notation';
import { type ExpressionKind, cellReader } from '../../core/logic/expression-values';
import { FormulaReader } from '../../core/logic/formula-reader';
import type { SheetCell } from '../../core/logic/formula-sheet';
import { hasFormulas, isFormula } from '../../core/logic/formula-text';
import { resolveColumn } from '../../core/logic/resolve-column';
import { dayOf } from '../../core/logic/value-key';

/** What the results are made from. */
export type SheetSide = Pick<
  CellFormulasPort,
  'appColumns' | 'calculated' | 'rows' | 'rowId' | 'intl'
>;

/** A column of the app, as formulas read it. */
export interface SourceColumn extends NamedColumn {
  readonly kind: ExpressionKind;
  readonly hasFormulas: boolean;
  /** What the row holds: a formula too. */
  readonly stored: (row: unknown) => unknown;
  readonly cell: (row: unknown) => SheetCell;
  /** What the cell would be with this in place of what the row holds. */
  readonly cellOf: (held: unknown, row: unknown) => SheetCell;
  /** Those of all the rows of the sheet. */
  readonly cells: Signal<readonly SheetCell[]>;
}

/** What stays the same while only the rows change. */
export interface SheetSource {
  /** By id: those that a formula can name. */
  readonly columns: ReadonlyMap<string, SourceColumn>;
  /** The reader for a revision of today. */
  readonly reader: () => FormulaReader;
}

export function sheetSource({ appColumns, rows, intl }: SheetSide): SheetSource {
  const locale = intl.locale();
  const texts = intl.texts();
  const columns = new Map(
    appColumns()
      .filter((column) => hasData(column))
      .map((column) => [column.id, sourceColumn(column, rows, locale, texts)]),
  );
  return { columns, reader: dailyReader(columns, locale, texts) };
}

function sourceColumn(
  column: WjGridColumn<unknown>,
  rows: Signal<readonly unknown[]>,
  locale: string,
  texts: WjGridTexts,
): SourceColumn {
  const kind = column.type ?? 'text';
  const { stored, text, textOf } = resolveColumn(column, locale, texts);
  const valueCell = cellReader(kind, stored, text);
  const isFormulaColumn = hasFormulas(column);
  const cell = (row: unknown): SheetCell => {
    const held = isFormulaColumn ? stored(row) : null;
    return isFormula(held) ? { formula: held } : valueCell(row);
  };
  const cellOf = (held: unknown, row: unknown): SheetCell =>
    isFormulaColumn && isFormula(held)
      ? { formula: held }
      : cellReader(
          kind,
          () => held,
          () => textOf(held, row),
        )(row);
  return {
    id: column.id,
    header: column.header,
    kind,
    hasFormulas: isFormulaColumn,
    stored,
    cell,
    cellOf,
    cells: computed(() => rows().map((row) => cell(row))),
  };
}

/** A reader keeps the texts it understood, but for `TODAY()` its day is one. */
function dailyReader(
  columns: ReadonlyMap<string, SourceColumn>,
  locale: string,
  { yes, no }: WjGridTexts,
): () => FormulaReader {
  const kinds = new Map([...columns.values()].map(({ id, kind }) => [id, kind]));
  let last: { readonly day: string; readonly reader: FormulaReader } | null = null;
  return () => {
    const day = dayOf(new Date());
    if (last?.day !== day) {
      const functions = expressionFunctions({ locale, yes, no, today: day });
      last = { day, reader: new FormulaReader(kinds, functions) };
    }
    return last.reader;
  };
}
