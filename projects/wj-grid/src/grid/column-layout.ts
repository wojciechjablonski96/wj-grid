import type { PinSide } from '../core/logic/pin-layout';

/**
 * The size and place of a shown column, as its header and body cells bind it: each value is
 * bound as it is, so the template decides nothing.
 */
export interface ColumnLayout {
  /** The CSS `flex` shorthand. */
  readonly flex: string;
  /** In rem, or null for none. */
  readonly minWidth: number | null;
  readonly maxWidth: number | null;
  /** The side the column sticks to; null when it scrolls. */
  readonly pin: PinSide | null;
  /** The inner edge of its stuck group, where the scrolling columns go under. */
  readonly pinEdge: boolean;
  /** The sticky inset from the start or the end edge, in rem; null on the other side. */
  readonly insetStart: number | null;
  readonly insetEnd: number | null;
}

/** The CSS sizing of a shown column, without where it sticks. */
export type ColumnSize = Pick<ColumnLayout, 'flex' | 'minWidth' | 'maxWidth'>;

function sameColumnLayout(x: ColumnLayout, y: ColumnLayout): boolean {
  return (
    x.flex === y.flex &&
    x.minWidth === y.minWidth &&
    x.maxWidth === y.maxWidth &&
    x.pin === y.pin &&
    x.pinEdge === y.pinEdge &&
    x.insetStart === y.insetStart &&
    x.insetEnd === y.insetEnd
  );
}

/** Two layouts by value, so a write that changes no shown width or place leaves the cells alone. */
export function sameLayout(a: Map<string, ColumnLayout>, b: Map<string, ColumnLayout>): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [id, x] of a) {
    const y = b.get(id);
    if (!y || !sameColumnLayout(x, y)) {
      return false;
    }
  }
  return true;
}
