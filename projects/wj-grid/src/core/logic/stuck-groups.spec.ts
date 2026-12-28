import { GroupFooter } from './group-footer';
import { GroupGap } from './group-gap';
import { type DataItem, GroupRow } from './group-rows';
import { groupSpansOf, stuckGroupsAt } from './stuck-groups';

interface Row {
  readonly id: number;
}

const group = (name: string, parent: GroupRow<Row> | null = null): GroupRow<Row> =>
  new GroupRow<Row>({ path: name }, 'ward', name, parent, []);

const A = group('A');
const A1 = group('A1', A);
const A2 = group('A2', A);
const B = group('B');
const row = (id: number): Row => ({ id });

/** Each row 2 rem tall: A at 0, A1 at 2, its rows at 4 and 6, A2 (closed) at 8, footer at 10, B at 12. */
const ITEMS: readonly DataItem<Row>[] = [
  A,
  A1,
  row(1),
  row(2),
  A2,
  new GroupFooter({ path: 'A/footer' }, A),
  B,
  row(3),
  row(4),
];

function stuckAt(scrollTop: number, most = 3, items = ITEMS): (string | number)[][] {
  const rows = {
    groupSpans: groupSpansOf(items),
    offsetOf: (index: number) => index * 2,
    indexAt: (top: number) => Math.min(items.length - 1, Math.floor(top / 2)),
  };
  return stuckGroupsAt(rows, scrollTop, { height: 2, most }).map(({ group: stuck, index, top }) => [
    stuck.key.path,
    index,
    top,
  ]);
}

describe('groupSpansOf', () => {
  it('says where each group starts and ends, its footer in it', () => {
    const { groups, spans } = groupSpansOf(ITEMS);
    expect(groups).toEqual([A, A1, A2, B]);
    expect(groups.map((one) => spans.get(one))).toEqual([
      { start: 0, end: 6 },
      { start: 1, end: 4 },
      { start: 4, end: 5 },
      { start: 6, end: 9 },
    ]);
  });

  it('has the gap and the footer of a group in it, and ends the inner groups there (#785)', () => {
    const gap = new GroupGap({ path: 'A/gap' }, A);
    const { spans } = groupSpansOf([A, A1, row(1), gap, new GroupFooter({ path: 'A/end' }, A), B]);
    expect([A, A1, B].map((one) => spans.get(one))).toEqual([
      { start: 0, end: 5 },
      { start: 1, end: 3 },
      { start: 5, end: 6 },
    ]);
  });
});

describe('stuckGroupsAt', () => {
  it('has none while each group row is in view', () => {
    expect(stuckAt(0)).toEqual([]);
  });

  it('has the groups whose row is above the view or under another one', () => {
    expect(stuckAt(0.5)).toEqual([
      ['A', 0, 0],
      ['A1', 1, 2],
    ]);
    expect(stuckAt(4)).toEqual([
      ['A', 0, 0],
      ['A1', 1, 2],
    ]);
  });

  it('has none for a row that rounding puts a part of a pixel above', () => {
    expect(stuckAt(0.05)).toEqual([]);
    expect(stuckAt(12.05)).toEqual([]);
  });

  it('pushes a group up when the next one comes', () => {
    expect(stuckAt(5)).toEqual([
      ['A', 0, 0],
      ['A1', 1, 1],
    ]);
    expect(stuckAt(11)).toEqual([['A', 0, -1]]);
  });

  it('has no closed group, and the next one once its row is gone', () => {
    expect(stuckAt(7)).toEqual([['A', 0, 0]]);
    expect(stuckAt(12)).toEqual([]);
    expect(stuckAt(13)).toEqual([['B', 6, 0]]);
  });

  it('has no more than there is room for', () => {
    expect(stuckAt(4, 1)).toEqual([['A', 0, 0]]);
    expect(stuckAt(4, 0)).toEqual([]);
  });

  it('leaves out a group whose row is on the page before', () => {
    expect(stuckAt(3, 3, ITEMS.slice(1))).toEqual([['A1', 0, 0]]);
    expect(stuckAt(1, 3, ITEMS.slice(2))).toEqual([]);
  });
});
