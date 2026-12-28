import { GroupRow } from './group-rows';
import { KeyedItems, keptRow } from './kept-row';

interface Row {
  readonly id: number;
}

function keyed(rows: readonly Row[]): KeyedItems {
  return { items: rows, keys: rows.map((row) => row.id) };
}

function header(key: { path: string }): GroupRow<Row> {
  return new GroupRow(key, 'country', key.path, null, []);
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

  it('is not a row changed and sorted elsewhere together with the next one', () => {
    const next = keyed([rows[0], rows[3], rows[4], { id: 2 }, { id: 3 }]);
    expect(keptRow(keyed(rows), next, { first: 1, end: 5 })).toEqual({ before: 3, now: 1 });
  });

  it('is the same object, not the first row with its id', () => {
    const twice = [...rows, ...rows.map((row) => ({ ...row }))];
    const next = keyed([...twice, { id: 6 }]);
    expect(keptRow(keyed(twice), next, { first: 6, end: 9 })).toEqual({ before: 6, now: 6 });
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
    const old = { items: [rows[0], header(group), rows[4]], keys: [1, group, 5] };
    const next = { items: [rows[0], header(group), rows[1], rows[4]], keys: [1, group, 2, 5] };
    expect(keptRow(old, next, { first: 1, end: 3 })).toEqual({ before: 1, now: 1 });
  });

  it('is a row of the app before a group row, when all its rows are other objects', () => {
    const group = { path: 'two' };
    const old = { items: [...copies(1, 2, 3).items, header(group)], keys: [1, 2, 3, group] };
    const next = { items: [...copies(1, 2, 3, 9).items, header(group)], keys: [1, 2, 3, 9, group] };
    expect(keptRow(old, next, { first: 1, end: 4 })).toEqual({ before: 1, now: 1 });
  });

  it('is that row also when the group row is still followed by the same one', () => {
    const [two, three] = [{ path: 'two' }, { path: 'three' }];
    const headers = [header(two), header(three)];
    const old = { items: [...copies(1, 2, 3).items, ...headers], keys: [1, 2, 3, two, three] };
    const next = {
      items: [...copies(1, 2, 3, 9).items, header(two), header(three)],
      keys: [1, 2, 3, 9, two, three],
    };
    expect(keptRow(old, next, { first: 1, end: 5 })).toEqual({ before: 1, now: 1 });
  });

  it('is a group row that opens before one that is open', () => {
    const [one, two] = [{ path: 'one' }, { path: 'two' }];
    const second = header(two);
    const old = { items: [header(one), second, rows[3], rows[4]], keys: [one, two, 4, 5] };
    const next = {
      items: [header(one), rows[0], second, rows[3], rows[4]],
      keys: [one, 1, two, 4, 5],
    };
    expect(keptRow(old, next, { first: 0, end: 4 })).toEqual({ before: 0, now: 0 });
  });

  it('is no group row that went elsewhere with rows that were changed', () => {
    const [one, two] = [{ path: 'one' }, { path: 'two' }];
    const old = { items: [header(one), rows[0], header(two), rows[1]], keys: [one, 1, two, 2] };
    const next = { items: [header(two), rows[1], header(one), { id: 1 }], keys: [two, 2, one, 1] };
    expect(keptRow(old, next, { first: 0, end: 4 })).toEqual({ before: 2, now: 0 });
  });

  it('is no group row that went elsewhere', () => {
    const groups = ['one', 'two', 'three'].map((path) => ({ path }));
    const [one, two, three] = groups;
    const old = { items: groups.map(header), keys: groups };
    const moved = [three, two, one];
    const next = { items: moved.map(header), keys: moved };
    expect(keptRow(old, next, { first: 0, end: 3 })).toBeNull();
  });

  it('is none when no row in view is left', () => {
    expect(keptRow(keyed(rows), copies(1, 5), { first: 1, end: 4 })).toBeNull();
    expect(keptRow(keyed([]), keyed(rows), { first: 0, end: 0 })).toBeNull();
  });
});
