import type { RowNames } from './expression-notation';

/** The rows of the app, with the keys and the addresses by which formulas name them (#887, D5, D6). */
export class SheetRows<T> implements RowNames {
  private addressesByKey: ReadonlyMap<string, number> | null = null;
  private addressesByRow: ReadonlyMap<T, number> | null = null;

  constructor(
    readonly all: readonly T[],
    /** `null` when the grid has no `rowId`. */
    private readonly keyOf: ((row: T) => string | number) | null,
  ) {}

  get hasKeys(): boolean {
    return this.keyOf !== null;
  }

  keyAt(address: number): string | null {
    const isThere = address >= 1 && address <= this.all.length;
    return this.keyOf && isThere ? String(this.keyOf(this.all[address - 1])) : null;
  }

  addressOf(key: string): number | null {
    this.addressesByKey ??= firstAddresses(this.keys());
    return this.addressesByKey.get(key) ?? null;
  }

  addressOfRow(row: T): number | null {
    this.addressesByRow ??= firstAddresses(this.all);
    return this.addressesByRow.get(row) ?? null;
  }

  /** Also of an object that has taken the place of a row, or the other way round: by its key. */
  addressOfSame(row: T): number | null {
    return this.addressOfRow(row) ?? (this.keyOf && this.addressOf(String(this.keyOf(row))));
  }

  private keys(): readonly string[] {
    const { keyOf } = this;
    return keyOf ? this.all.map((row) => String(keyOf(row))) : [];
  }
}

/** Of two equal ones the first counts. */
function firstAddresses<K>(keys: readonly K[]): ReadonlyMap<K, number> {
  const addresses = new Map<K, number>();
  keys.forEach((key, index) => {
    if (!addresses.has(key)) {
      addresses.set(key, index + 1);
    }
  });
  return addresses;
}
