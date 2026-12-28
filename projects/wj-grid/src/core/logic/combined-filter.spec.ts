import type { WjGridColumnBase, WjGridColumnType } from '../model/wj-grid-column-base';
import type {
  WjGridCombinedCondition,
  WjGridCombinedFilter,
  WjGridCombinedFilterItem,
} from '../model/wj-grid-combined-filter';
import type { WjGridFilterCondition } from '../model/wj-grid-filter';
import { combinedTest, effectiveCombinedFilter } from './combined-filter';
import {
  type FilterColumn,
  ORDER_OPERATORS,
  TEXT_OPERATORS,
  effectiveFilter,
  filterTest,
} from './filter-rows';
import { textFold } from './text-fold';

/* What a filter across columns lets pass, and what of it takes effect (#787, D3 to D5). */

interface Row {
  readonly age?: unknown;
  readonly name?: unknown;
  readonly born?: unknown;
  readonly lead?: unknown;
}

const fold = textFold('en');

const COLUMNS: readonly WjGridColumnBase<Row>[] = [
  { id: 'age', header: 'Age', type: 'number', filterable: true },
  { id: 'name', header: 'Name', filterable: true },
  { id: 'born', header: 'Born', type: 'date', filterable: true },
  { id: 'lead', header: 'Lead', type: 'boolean', filterable: true },
  { id: 'city', header: 'City' },
];

function target(columnId: string): FilterColumn<Row> {
  const value = (row: Row): unknown => row[columnId as keyof Row];
  return {
    column: COLUMNS.find(({ id }) => id === columnId)!,
    value,
    text: (row) => String(value(row) ?? ''),
    fold,
  };
}

function matching(filter: WjGridCombinedFilter, rows: readonly Row[]): readonly Row[] {
  const effective = effectiveCombinedFilter(filter, COLUMNS, fold);
  return effective ? rows.filter(combinedTest(effective, target)) : rows;
}

function all(...items: readonly WjGridCombinedFilterItem[]): WjGridCombinedFilter {
  return { join: 'and', items };
}

function any(...items: readonly WjGridCombinedFilterItem[]): WjGridCombinedFilter {
  return { join: 'or', items };
}

const ADULT: WjGridCombinedCondition = { columnId: 'age', operator: 'atLeast', value: 18 };
const ANN: WjGridCombinedCondition = { columnId: 'name', operator: 'equals', value: 'Ann' };
const LEAD: WjGridCombinedCondition = { columnId: 'lead', values: ['true'] };

/** Items that have no effect, by why (D4). */
const WITHOUT_EFFECT: readonly (readonly [string, WjGridCombinedFilterItem])[] = [
  ['an unfinished condition', { columnId: 'name', operator: 'contains', value: '' }],
  ['a condition for another type', { columnId: 'age', operator: 'contains', value: 'a' }],
  ['a column that is not there', { columnId: 'gone', operator: 'blank' }],
  ['a set on a column that is not there', { columnId: 'gone', values: [] }],
  ['a column that is not filterable', { columnId: 'city', operator: 'blank' }],
  ['a group without items', all()],
  ['a group of groups without items', any(all(), any())],
];

describe('combinedTest (#787, D3)', () => {
  const rows: readonly Row[] = [
    { name: 'Ann', age: 40, lead: true },
    { name: 'Ann', age: 10, lead: false },
    { name: 'Bob', age: 40, lead: false },
    { name: 'Bob', age: 10, lead: true },
  ];

  it('lets a row pass that passes all of the items, or any', () => {
    expect(matching(all(ADULT, ANN), rows)).toEqual([rows[0]]);
    expect(matching(any(ADULT, ANN), rows)).toEqual([rows[0], rows[1], rows[2]]);
  });

  it('follows the join of each group', () => {
    expect(matching(all(LEAD, any(ADULT, ANN)), rows)).toEqual([rows[0]]);
    expect(matching(any(LEAD, all(ADULT, ANN)), rows)).toEqual([rows[0], rows[3]]);
  });

  it('lets no row pass an empty set, in "all", and leaves "any" to the others', () => {
    const none: WjGridCombinedCondition = { columnId: 'name', values: [] };
    expect(matching(all(none), rows)).toEqual([]);
    expect(matching(any(none, ANN), rows)).toEqual([rows[0], rows[1]]);
  });

  it('gives what a plain evaluation of a random tree gives', () => {
    const random = randomNumbers(787);
    const people = Array.from({ length: 60 }, () => randomRow(random));
    for (let round = 0; round < 200; round++) {
      const filter = randomGroup(random, 1);
      expect(matching(filter, people), JSON.stringify(filter)).toEqual(
        people.filter((row) => passes(row, filter)),
      );
    }
  });
});

describe('combinedTest: one condition is the same filter on its column (#787, D1)', () => {
  const values: Readonly<Record<string, readonly unknown[]>> = {
    age: [1, 2, 3, 10, null, undefined, Number.NaN, '2'],
    name: ['Ann', 'anna', 'Bob', 'b', '', null, undefined],
    born: ['2026-01-01', '2026-01-02', new Date(2026, 0, 3), null, 'soon'],
    lead: [true, false, null, undefined],
  };
  const operands: Readonly<Record<string, readonly [unknown, unknown]>> = {
    age: [2, 3],
    name: ['an', 'b'],
    born: ['2026-01-02', '2026-01-03'],
    lead: [true, false],
  };
  const operators = [...new Set([...TEXT_OPERATORS, ...ORDER_OPERATORS, 'blank', 'notBlank'])];
  const cases = Object.keys(values).flatMap((id) => operators.map((operator) => [id, operator]));

  it.each(cases)('%s %s', (columnId, operator) => {
    const [value, to] = operands[columnId];
    const condition = { operator, value, to } as WjGridFilterCondition;
    const rows = values[columnId].map((each) => ({ [columnId]: each }));
    const type = target(columnId).column.type as WjGridColumnType;
    const alone = effectiveFilter({ conditions: [condition] }, type ?? 'text', fold);
    const expected = alone ? rows.filter(filterTest(alone, target(columnId))) : rows;

    expect(matching(all({ columnId, ...condition }), rows)).toEqual(expected);
  });

  it('a set of values, with the blank ones', () => {
    const rows = values['name'].map((name) => ({ name }));
    const expected = rows.filter(filterTest({ values: ['Ann', null] }, target('name')));

    expect(matching(all({ columnId: 'name', values: ['Ann', null] }), rows)).toEqual(expected);
  });
});

describe('effectiveCombinedFilter (#787, D4 and D5)', () => {
  const effectOf = (filter: WjGridCombinedFilter | null): WjGridCombinedFilter | null =>
    effectiveCombinedFilter(filter, COLUMNS, fold);

  it.each(WITHOUT_EFFECT)('leaves %s out before the join, at each level', (_, item) => {
    for (const group of [all, any]) {
      expect(effectOf(group(item))).toBeNull();
      expect(effectOf(group(item, ADULT, ANN))).toEqual(group(ADULT, ANN));
      expect(effectOf(all(LEAD, group(ADULT, item, ANN)))).toEqual(all(LEAD, group(ADULT, ANN)));
    }
  });

  it('is no filter when nothing takes effect', () => {
    const items = WITHOUT_EFFECT.map(([, item]) => item);
    expect(effectOf(null)).toBeNull();
    expect(effectOf(any(...items, all(...items)))).toBeNull();
  });

  it('keeps an empty set, which lets no row pass', () => {
    const none: WjGridCombinedCondition = { columnId: 'age', values: [] };
    expect(effectOf(any(none))).toEqual(all(none));
  });

  it('takes a condition back when its column comes back', () => {
    const filter = any(ANN, { columnId: 'city', operator: 'notBlank' });
    const withCity = COLUMNS.map((column) => ({ ...column, filterable: true }));

    expect(effectOf(filter)).toEqual(all(ANN));
    expect(effectiveCombinedFilter(filter, withCity, fold)).toEqual(filter);
  });

  it('puts a lone item in the place of its group', () => {
    expect(effectOf(all(LEAD, any(all(ADULT))))).toEqual(all(LEAD, ADULT));
    expect(effectOf(all(LEAD, any(all(ADULT, ANN))))).toEqual(all(LEAD, all(ADULT, ANN)));
  });

  it('puts a lone group in the place of the outermost one', () => {
    expect(effectOf(all(any(ADULT, ANN)))).toEqual(any(ADULT, ANN));
    expect(effectOf(all(all(any(ADULT, ANN))))).toEqual(any(ADULT, ANN));
  });

  it('joins one condition alone by "and", whatever the model says', () => {
    expect(effectOf(any(ADULT))).toEqual(all(ADULT));
    expect(effectOf(any(any(ADULT)))).toEqual(all(ADULT));
  });
});

type Random = () => number;

/** The same numbers from 0 to 1 at each run. */
function randomNumbers(seed: number): Random {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

function pick<V>(random: Random, values: readonly V[]): V {
  return values[Math.floor(random() * values.length)];
}

function randomRow(random: Random): Row {
  return {
    age: pick(random, [null, 1, 2, 3, 4, 5]),
    name: pick(random, [null, 'a', 'b', 'c']),
  };
}

function randomGroup(random: Random, level: number): WjGridCombinedFilter {
  const items = Array.from({ length: 1 + Math.floor(random() * 3) }, () =>
    level < 4 && random() < 0.4 ? randomGroup(random, level + 1) : randomCondition(random),
  );
  return { join: pick(random, ['and', 'or'] as const), items };
}

function randomCondition(random: Random): WjGridCombinedCondition {
  const age = pick(random, [1, 2, 3, 4, 5]);
  const name = pick(random, ['a', 'b', 'c']);
  return pick<WjGridCombinedCondition>(random, [
    { columnId: 'age', operator: 'greaterThan', value: age },
    { columnId: 'age', operator: 'blank' },
    { columnId: 'name', operator: 'equals', value: name },
    { columnId: 'name', values: [name, null] },
  ]);
}

/** The filter as its definition reads, for the conditions of {@link randomCondition}. */
function passes(row: Row, item: WjGridCombinedFilterItem): boolean {
  if ('items' in item) {
    return item.join === 'and'
      ? item.items.every((each) => passes(row, each))
      : item.items.some((each) => passes(row, each));
  }
  const value = row[item.columnId as keyof Row] as string | number | null;
  if ('values' in item) {
    return item.values.some((key) => key === value);
  }
  switch (item.operator) {
    case 'blank':
      return value === null;
    case 'greaterThan':
      return value !== null && Number(value) > Number(item.value);
    default:
      return value === (item as { value: unknown }).value;
  }
}
