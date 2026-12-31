import { SheetRows } from './sheet-rows';

const [first, second, third] = [{ key: 'a' }, { key: 12 }, { key: 'a' }];

describe('SheetRows', () => {
  const rows = new SheetRows([first, second, third], ({ key }) => key);

  it('has the keys of its rows as texts, by their addresses', () => {
    expect([1, 2, 3].map((address) => rows.keyAt(address))).toEqual(['a', '12', 'a']);
  });

  it('has no key outside its rows', () => {
    expect([0, 4].map((address) => rows.keyAt(address))).toEqual([null, null]);
  });

  it('has the address of a key; the first of two equal ones counts', () => {
    expect(['a', '12', 'b'].map((key) => rows.addressOf(key))).toEqual([1, 2, null]);
  });

  it('has the address of a row', () => {
    expect(rows.addressOfRow(third)).toBe(3);
    expect(rows.addressOfRow({ key: 'a' })).toBeNull();
  });

  it('has the address of an object that takes the place of a row, by its key', () => {
    expect(rows.addressOfSame(third)).toBe(3);
    expect(rows.addressOfSame({ key: 12 })).toBe(2);
    expect(rows.addressOfSame({ key: 'b' })).toBeNull();
  });

  it('has no keys without a `rowId`', () => {
    const plain = new SheetRows([first], null);
    expect(plain.hasKeys).toBe(false);
    expect(plain.keyAt(1)).toBeNull();
    expect(plain.addressOf('a')).toBeNull();
    expect(plain.addressOfRow(first)).toBe(1);
    expect(plain.addressOfSame({ key: 'a' })).toBeNull();
  });
});
