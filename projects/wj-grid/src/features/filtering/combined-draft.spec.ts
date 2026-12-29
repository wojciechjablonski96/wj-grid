import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type {
  WjGridCombinedCondition,
  WjGridCombinedFilter,
  WjGridCombinedFilterItem,
} from '../../core/model/wj-grid-combined-filter';
import {
  type CombinedDraft,
  type CombinedDraftItem,
  type ConditionItem,
  type GroupItem,
  addCondition,
  addGroup,
  chooseColumn,
  hasNoEffect,
  isSameCombinedDraft,
  neighbourOf,
  openCombinedDraft,
  readCombinedDraft,
  removeItem,
  setChoice,
  setJoin,
  setRow,
} from './combined-draft';
import type { ConditionDraft } from './filter-draft';

const fold = (text: string): string => text.trim().toLowerCase();

const TYPES = new Map<string, WjGridColumnType>([
  ['name', 'text'],
  ['city', 'text'],
  ['age', 'number'],
  ['born', 'date'],
  ['active', 'boolean'],
]);

const ANN: WjGridCombinedCondition = { columnId: 'name', operator: 'contains', value: 'ann' };
const ADULT: WjGridCombinedCondition = { columnId: 'age', operator: 'atLeast', value: 18 };
const UNFINISHED: WjGridCombinedCondition = { columnId: 'city', operator: 'contains', value: '' };
const GONE: WjGridCombinedCondition = { columnId: 'gone', operator: 'contains', value: 'x' };
const CITIES: WjGridCombinedCondition = { columnId: 'city', values: ['Rome', null] };

function group(join: 'and' | 'or', ...items: WjGridCombinedFilterItem[]): WjGridCombinedFilter {
  return { join, items };
}

function open(filter: WjGridCombinedFilter | null): CombinedDraft {
  return openCombinedDraft(filter, TYPES, fold);
}

function read(draft: CombinedDraft) {
  return readCombinedDraft(draft, fold);
}

/** The item at a place, such as `at(draft, 1, 0)` for 2.1. */
function at(draft: GroupItem, ...path: number[]): CombinedDraftItem {
  return path.reduce<CombinedDraftItem>((item, index) => (item as GroupItem).items[index], draft);
}

function conditionAt(draft: GroupItem, ...path: number[]): ConditionItem {
  const item = at(draft, ...path);
  expect(item.kind).toBe('condition');
  return item as ConditionItem;
}

function text(value: string, isBad = false): ConditionDraft['value'] {
  return { text: value, isBad };
}

/** Writes in the row of the condition at a place. */
function write(
  draft: CombinedDraft,
  change: Partial<ConditionDraft>,
  ...path: number[]
): CombinedDraft {
  return setRow(draft, { ...conditionAt(draft, ...path).row!, ...change });
}

describe('combined draft: what it opens on (#787, D9)', () => {
  it.each([null, group('or'), group('or', group('and'))])(
    'opens with one empty condition for %j',
    (filter) => {
      const draft = open(filter);
      expect(draft.items).toHaveLength(1);
      expect(conditionAt(draft, 0).columnId).toBe('');
      expect(conditionAt(draft, 0).row).toBeNull();
      expect(read(draft)).toEqual({ filter: null });
    },
  );

  it('gives back every kind of item as it was', () => {
    const items = [ANN, ADULT, UNFINISHED, GONE, CITIES, group('or', ADULT, group('and', ANN))];
    const filter = group('and', ...items);
    expect(read(open(filter))).toEqual({ filter });
  });

  it.each<[string, WjGridCombinedCondition]>([
    ['a set of values', CITIES],
    ['a column that is not there', GONE],
    ['a condition of another type', { columnId: 'age', operator: 'contains', value: 'x' }],
    ['a set with yes and blank', { columnId: 'active', values: ['true', null] }],
    ['an empty set', { columnId: 'active', values: [] }],
    ['a day that is none', { columnId: 'born', operator: 'equals', value: '2026-02-30' }],
    ['a year no field takes', { columnId: 'born', operator: 'atLeast', value: '0000-01-01' }],
    ['a line break', { columnId: 'name', operator: 'contains', value: 'ann\nlee' }],
  ])('keeps %s in words', (_, condition) => {
    expect(at(open(group('and', condition)), 0).kind).toBe('kept');
  });

  it.each<[string, WjGridCombinedCondition]>([
    ['true', { columnId: 'active', values: ['true'] }],
    ['false', { columnId: 'active', values: ['false'] }],
    ['blank', { columnId: 'active', values: [null] }],
    ['blank', { columnId: 'active', operator: 'blank' }],
    ['notBlank', { columnId: 'active', operator: 'notBlank' }],
  ])('shows the choice %s of a boolean column, and writes it as it was', (choice, condition) => {
    const draft = open(group('and', condition));
    expect(conditionAt(draft, 0).choice).toBe(choice);
    expect(read(draft)).toEqual({ filter: group('and', condition) });
  });

  it('shows an unfinished number as an empty field', () => {
    const draft = open(group('and', { columnId: 'age', operator: 'equals', value: '' }));
    expect(conditionAt(draft, 0).row?.value).toEqual(text(''));
  });
});

describe('combined draft: what has no effect (#787, D9)', () => {
  it('is an unfinished condition, and a kept one that cannot be applied', () => {
    const draft = open(group('and', ANN, UNFINISHED, GONE, CITIES));
    expect(draft.items.map(hasNoEffect)).toEqual([false, true, true, false]);
  });

  it('is no longer said of a condition that the user changes, nor of a new one', () => {
    const draft = write(open(group('and', UNFINISHED)), { value: text('rome') }, 0);
    expect(hasNoEffect(at(draft, 0))).toBe(false);
    expect(hasNoEffect(at(open(null), 0))).toBe(false);
  });
});

describe('combined draft: changes (#787, D9)', () => {
  it('adds a condition and a group, each with a key of its own', () => {
    let draft = open(group('and', ANN, group('or', ADULT, ANN)));
    draft = addCondition(draft, at(draft, 1).key);
    draft = addGroup(draft, at(draft, 1).key);
    expect(conditionAt(draft, 1, 2).columnId).toBe('');
    expect(conditionAt(draft, 1, 3, 0).columnId).toBe('');
    const keys = [
      draft.key,
      ...[[0], [1], [1, 0], [1, 1], [1, 2], [1, 3], [1, 3, 0]].map(
        (path) => at(draft, ...path).key,
      ),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('leaves out what has nothing entered, and a group left without items', () => {
    let draft = open(group('and', ANN));
    draft = addGroup(draft, draft.key);
    draft = addCondition(draft, draft.key);
    draft = chooseColumn(draft, at(draft, 2).key, 'age', 'number');
    expect(read(draft)).toEqual({ filter: group('and', ANN) });
  });

  it('is no filter when every item is removed', () => {
    let draft = open(group('or', ANN, group('and', ADULT)));
    draft = removeItem(draft, at(draft, 0).key);
    draft = removeItem(draft, at(draft, 0, 0).key);
    expect(read(draft)).toEqual({ filter: null });
  });

  it('sets the join of one group', () => {
    let draft = open(group('and', ANN, group('and', ADULT, ANN)));
    draft = setJoin(draft, at(draft, 1).key, 'or');
    expect(read(draft)).toEqual({ filter: group('and', ANN, group('or', ADULT, ANN)) });
  });

  it('writes a condition that was changed, and the others as they were', () => {
    const draft = write(
      open(group('and', UNFINISHED, GONE, group('or', ADULT, CITIES))),
      { operator: 'between', to: text('30') },
      2,
      0,
    );
    expect(read(draft)).toEqual({
      filter: group(
        'and',
        UNFINISHED,
        GONE,
        group('or', { columnId: 'age', operator: 'between', value: 18, to: 30 }, CITIES),
      ),
    });
  });

  it('writes the choice of a boolean column', () => {
    const opened = open(group('and', { columnId: 'active', values: ['true'] }));
    const { key } = at(opened, 0);
    expect(read(setChoice(opened, key, 'false'))).toEqual({
      filter: group('and', { columnId: 'active', values: ['false'] }),
    });
    expect(read(setChoice(opened, key, 'notBlank'))).toEqual({
      filter: group('and', { columnId: 'active', operator: 'notBlank' }),
    });
    expect(read(setChoice(opened, key, ''))).toEqual({ filter: null });
  });

  it('knows a draft that was not changed', () => {
    const draft = open(group('and', ANN));
    expect(isSameCombinedDraft(draft, open(group('and', ANN)))).toBe(true);
    expect(isSameCombinedDraft(write(draft, { value: text('bob') }, 0), draft)).toBe(false);
  });

  it('knows a draft that is again as it opened, at any level', () => {
    const opened = open(group('and', ANN, group('or', ADULT)));
    const { key } = at(opened, 1, 0);
    const other = chooseColumn(opened, key, 'name', 'text');
    expect(isSameCombinedDraft(other, opened)).toBe(false);
    expect(isSameCombinedDraft(chooseColumn(other, key, 'age', 'number'), opened)).toBe(true);
  });
});

describe('combined draft: another column for a condition (#787, D9)', () => {
  it('keeps the operator and the value for a column of the same type', () => {
    const opened = open(group('and', ANN));
    const draft = chooseColumn(opened, at(opened, 0).key, 'city', 'text');
    expect(read(draft)).toEqual({ filter: group('and', { ...ANN, columnId: 'city' }) });
  });

  it('finds what was entered again after a column of another type', () => {
    const opened = open(group('and', ANN));
    const { key } = at(opened, 0);
    let draft = chooseColumn(opened, key, 'age', 'number');
    expect(conditionAt(draft, 0).row?.value).toEqual(text(''));
    draft = write(draft, { value: text('5') }, 0);
    draft = chooseColumn(draft, key, 'active', 'boolean');
    expect(conditionAt(draft, 0).row).toBeNull();
    draft = chooseColumn(draft, key, 'name', 'text');
    expect(read(draft)).toEqual({ filter: group('and', ANN) });
    draft = chooseColumn(draft, key, 'age', 'number');
    expect(conditionAt(draft, 0).row?.value).toEqual(text('5'));
  });
});

describe('combined draft: what stops Apply (#787, D9)', () => {
  it.each<[string, Partial<ConditionDraft>, object]>([
    ['a value that cannot be read', { value: text('4', true) }, { end: 'value', kind: 'invalid' }],
    ['a range without an end', { operator: 'between' }, { end: 'to', kind: 'missing' }],
  ])('is %s, at any level', (_, change, problem) => {
    const draft = write(open(group('and', ANN, group('or', ANN, ADULT))), change, 1, 1);
    expect(read(draft)).toEqual({ problem: { key: at(draft, 1, 1).key, ...problem } });
  });

  it('is the first problem in the order of the dialog', () => {
    const between = { operator: 'between' } as const;
    let draft = open(group('and', group('or', ADULT), ADULT));
    draft = write(draft, between, 1);
    draft = write(draft, between, 0, 0);
    expect(read(draft).problem?.key).toBe(at(draft, 0, 0).key);
  });
});

describe('combined draft: where focus goes after a removal (#787, D10)', () => {
  it('is the item before, else the one after, else none', () => {
    const draft = open(group('and', ANN, group('or', ADULT), GONE));
    const [first, second, third] = draft.items.map(({ key }) => key);
    expect(neighbourOf(draft, third)).toBe(second);
    expect(neighbourOf(draft, first)).toBe(second);
    expect(neighbourOf(draft, at(draft, 1, 0).key)).toBeNull();
  });
});
