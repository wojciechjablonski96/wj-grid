/** Where moved rows would go: next to a row that stays (#289, D5). */
export interface RowPlace {
  readonly anchorKey: unknown;
  readonly side: 'before' | 'after';
}

/** The rows of the page, and those that move. */
export interface RowsToPlace {
  /** In display order. */
  readonly keys: readonly unknown[];
  readonly moved: ReadonlySet<unknown>;
  /** The key of the row whose handle started the move. */
  readonly held: unknown;
}

/** The places of a page, top to bottom, and the one the held row is at. */
export interface RowPlaces {
  readonly places: readonly RowPlace[];
  readonly start: number;
}

/**
 * Every place of the page as if the moved rows were not there; `null` when no row stays, or the held
 * one is not there. With rows that a filter hides in between, the moved ones go next to the row they
 * were seen to reach: going down that above the place, going up that below.
 */
export function rowPlaces({ keys, moved, held }: RowsToPlace): RowPlaces | null {
  const staying = keys.filter((key) => !moved.has(key));
  const heldAt = keys.indexOf(held);
  if (heldAt < 0 || staying.length === 0) {
    return null;
  }
  const start = keys.slice(0, heldAt).filter((key) => !moved.has(key)).length;
  const upwards = staying.slice(0, start).map((key) => placeAt(key, 'before'));
  const own = start === 0 ? placeAt(staying[0], 'before') : placeAt(staying[start - 1], 'after');
  const downwards = staying.slice(start).map((key) => placeAt(key, 'after'));
  return { places: [...upwards, own, ...downwards], start };
}

/**
 * The index of the place on the upper or the lower side of a displayed row; a moved row gives the
 * place of the gap it is in.
 */
export function placeBeside(
  { keys, moved }: RowsToPlace,
  row: number,
  half: 'upper' | 'lower',
): number {
  const above = keys.slice(0, row).filter((key) => !moved.has(key)).length;
  const isPast = half === 'lower' && !moved.has(keys[row]);
  return isPast ? above + 1 : above;
}

/** Whether the moved rows are together already, with the place at `index` where they are. */
export function isAtHome({ keys, moved }: RowsToPlace, index: number): boolean {
  const first = keys.findIndex((key) => moved.has(key));
  return first === index && keys.slice(first, first + moved.size).every((key) => moved.has(key));
}

function placeAt(anchorKey: unknown, side: RowPlace['side']): RowPlace {
  return { anchorKey, side };
}
