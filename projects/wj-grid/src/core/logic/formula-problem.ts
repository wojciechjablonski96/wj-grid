import type { ExpressionFault, ExpressionPlace } from './expression-tokens';

/** What is wrong in a formula, without words (#887, D13). */
export type FormulaFault =
  | ExpressionFault
  /** No row has this address, or this key. */
  | { readonly code: 'row' | 'key'; readonly name: string }
  | {
      readonly code:
        /** The app gives no `rowId`, so a formula can name only its own row. */
        | 'no-row-ids'
        /** The own row ends a range, and is not one of `rows`. */
        | 'no-address'
        | 'too-many-cells';
    }
  /** It reads a wrong cell; `address` is `null` in a row that is not one of `rows`. */
  | { readonly code: 'wrong-cell'; readonly id: string; readonly address: number | null };

/** With its place in the stored text. */
export type FormulaProblem = FormulaFault & ExpressionPlace;
