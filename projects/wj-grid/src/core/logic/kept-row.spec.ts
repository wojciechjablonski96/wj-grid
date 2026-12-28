import { GroupRow } from './group-rows';
import { KeyedItems, keptRow } from './kept-row';

interface Row {
  readonly id: number;
}

function keyed(rows: readonly Row[]): KeyedItems {
  return { items: rows, keys: rows.map((row) => row.id) };
}

describe('keptRow', () => {
  const rows = [1, 2, 3, 4, 5].map((id) => ({ id }));
  const copies = (...ids: number[]): KeyedItems => keyed(ids.map((id) => ({ id })));

  it('is the first row in view, where it is now', () => {
    const next = keyed([{ id: 9 }, ...rows]);
    expect(keptRow(keyed(rows), next, { first: 1, end: 4 })).toEqual({ before: 1, now: 2 });
  });

  it('is the next row in view when the first is gone or another object', () => {
    const next = keyed([rows[0], { id: 2 }, rows[3]]);
    expect(keptRow(keyed(rows), next, { first: 1, end: 4 })).toEqual({ before: 3, now: 2 });
  });

  it('is not the same object where it was sorted elsewhere', () => {
    const next = keyed([rows[0], rows[2], rows[3], rows[4], rows[1]]);
    expect(keptRow(keyed(rows), next, { first: 1, end: 4 })).toEqual({ before: 2, now: 1 });
  });

  it('is the same object with other rows around it when there is no better one', () => {
    const next = keyed([{ id: 7 }, rows[2], { id: 8 }]);
    expect(keptRow(keyed(rows), next, { first: 1, end: 4 })).toEqual({ before: 2, now: 1 });
  });

  it('is found by key when every row is another object', () => {
    expect(keptRow(keyed(rows), copies(9, 1, 2, 3, 4, 5), { first: 1, end: 4 })).toEqual({
      before: 1,
      now: 2,
    });
  });

  it('is not a row that went elsewhere, by key', () => {
    expect(keptRow(keyed(rows), copies(1, 3, 4, 5, 2), { first: 1, end: 4 })).toEqual({
      before: 2,
      now: 1,
    });
  });

  it('is the only row in view, by key', () => {
    expect(keptRow(keyed(rows), copies(1, 3, 4, 5, 2), { first: 1, end: 2 })).toEqual({
      before: 1,
      now: 4,
    });
  });

  it('is the first row of all when it is still the first', () => {
    const next = keyed([rows[0], { id: 9 }, ...rows.slice(1)]);
    expect(keptRow(keyed(rows), next, { first: 0, end: 4 })).toEqual({ before: 0, now: 0 });
  });

  it('is a group row, which is another object when its rows come', () => {
    const group = { path: 'one' };
    const open = (): GroupRow<Row> => new GroupRow(group, 'country', 'one', null, []);
    const old = { items: [rows[0], open(), rows[4]], keys: [1, group, 5] };
    const next = { items: [rows[0], open(), rows[1], rows[4]], keys: [1, group, 2, 5] };
    expect(keptRow(old, next, { first: 1, end: 3 })).toEqual({ before: 1, now: 1 });
  });

  it('is none when no row in view is left', () => {
    expect(keptRow(keyed(rows), copies(1, 5), { first: 1, end: 4 })).toBeNull();
    expect(keptRow(keyed([]), keyed(rows), { first: 0, end: 0 })).toBeNull();
  });
});
