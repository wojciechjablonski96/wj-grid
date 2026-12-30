import type { DistinctValue } from '../../core/logic/distinct-values';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import type { WjGridColumnFilter } from '../../core/model/wj-grid-filter';
import {
  type FilterAnswer,
  type FilterKind,
  answerOf as answerTo,
  kindOf,
  kindsOf,
} from './filter-answer';
import { type FilterDraft, draftOf } from './filter-draft';
import { type CheckedKeys, choicesOf, initialKeys } from './value-draft';

/* What the filter dialog offers (#884, D5), and what its Apply writes (D7). */

const NAMES = ['Ada', 'Anna', 'Bob'];
const STARTS_WITH_A = { operator: 'startsWith', value: 'A' } as const;
const CONDITIONS: WjGridColumnFilter = { conditions: [STARTS_WITH_A] };
const VALUES: WjGridColumnFilter = { values: ['Ada', 'Bob'] };
const BOTH: WjGridColumnFilter = { conditions: [STARTS_WITH_A], andValues: ['Ada', 'Bob'] };

function valuesOf(keys: readonly string[]): readonly DistinctValue[] {
  return keys.map((key) => ({ key, text: key, count: 1 }));
}

/** What a dialog holds, whether it shows it or not. */
interface Dialog {
  readonly inForce: WjGridColumnFilter | null;
  readonly kind: FilterKind;
  readonly type: WjGridColumnType;
  readonly draft: FilterDraft;
  readonly firstDraft: FilterDraft;
  readonly choices: readonly DistinctValue[];
  readonly checked: CheckedKeys;
  readonly firstChecked: CheckedKeys;
}

function answerOf({
  kind,
  draft,
  firstDraft,
  checked,
  firstChecked,
  ...dialog
}: Dialog): FilterAnswer | null {
  return answerTo({
    inForce: dialog.inForce,
    type: dialog.type,
    fold: (text) => text.toLowerCase(),
    conditions: kind === 'value' ? null : { draft, first: firstDraft },
    list: kind === 'condition' ? null : { choices: dialog.choices, checked, first: firstChecked },
  });
}

/** The dialog as it opens on a filter, before the user changes anything. */
function opened(
  inForce: WjGridColumnFilter | null,
  kind: FilterKind,
  names: readonly string[] = NAMES,
): Dialog {
  const draft = draftOf(inForce, 'text');
  const choices = choicesOf(valuesOf(names), inForce, (key) => key, 0);
  const checked = initialKeys(choices, inForce);
  return {
    inForce,
    kind,
    type: 'text',
    draft,
    firstDraft: draft,
    choices,
    checked,
    firstChecked: checked,
  };
}

/** One row that starts with this text; empty asks nothing. */
function startsWith(text: string): FilterDraft {
  const filter: WjGridColumnFilter = { conditions: [{ operator: 'startsWith', value: text }] };
  return draftOf(filter, 'text');
}

function keys(...checked: readonly string[]): CheckedKeys {
  return new Set(checked);
}

describe('answerOf (#884, D7)', () => {
  it.each<[string, WjGridColumnFilter | null, FilterKind]>([
    ['nothing, conditions', null, 'condition'],
    ['nothing, values', null, 'value'],
    ['nothing, both', null, 'both'],
    ['conditions', CONDITIONS, 'condition'],
    ['values', VALUES, 'value'],
    ['both', BOTH, 'both'],
    ['conditions shown with every value checked', CONDITIONS, 'both'],
    ['a set shown with no condition', VALUES, 'both'],
    ['conditions, then values with everything checked', CONDITIONS, 'value'],
    ['a set, then no condition', VALUES, 'condition'],
    ['an empty set', { values: [] }, 'value'],
    ['conditions with an empty set', { conditions: [STARTS_WITH_A], andValues: [] }, 'both'],
    ['a set of every value', { values: NAMES }, 'value'],
    ['conditions with every value', { conditions: [STARTS_WITH_A], andValues: NAMES }, 'both'],
  ])('writes nothing when the user changed nothing: %s', (_, inForce, kind) => {
    expect(answerOf(opened(inForce, kind))).toBeNull();
  });

  it('joins what the two halves ask', () => {
    const both = opened(null, 'both');
    const draft = startsWith('A');
    expect(answerOf({ ...both, draft, checked: keys('Ada') })).toEqual({
      filter: { conditions: [STARTS_WITH_A], andValues: ['Ada'] },
    });
    expect(answerOf({ ...both, draft })).toEqual({ filter: CONDITIONS });
    expect(answerOf({ ...both, checked: keys('Ada') })).toEqual({ filter: { values: ['Ada'] } });
  });

  it('keeps the half that the user did not change as it was', () => {
    const conditions = [STARTS_WITH_A, { operator: 'blank' }] as const;
    const either: WjGridColumnFilter = { conditions, join: 'or', andValues: [] };
    expect(answerOf({ ...opened(either, 'both'), checked: keys('Bob') })).toEqual({
      filter: { conditions, join: 'or', andValues: ['Bob'] },
    });
    for (const andValues of [[], NAMES]) {
      const inForce: WjGridColumnFilter = { conditions: [STARTS_WITH_A], andValues };
      expect(answerOf({ ...opened(inForce, 'both'), draft: startsWith('B') })).toEqual({
        filter: { conditions: [{ operator: 'startsWith', value: 'B' }], andValues },
      });
    }
  });

  it('keeps the set of a column without a list when a condition changes', () => {
    expect(answerOf({ ...opened(BOTH, 'both', []), draft: startsWith('B') })).toEqual({
      filter: { conditions: [{ operator: 'startsWith', value: 'B' }], andValues: ['Ada', 'Bob'] },
    });
  });

  it('applies a condition while the list is on its way', () => {
    expect(answerOf({ ...opened(null, 'both', []), draft: startsWith('A') })).toEqual({
      filter: CONDITIONS,
    });
  });

  it('keeps only the half that is shown, changed or not', () => {
    expect(answerOf(opened(BOTH, 'condition'))).toEqual({ filter: CONDITIONS });
    expect(answerOf(opened(BOTH, 'value'))).toEqual({ filter: VALUES });
    expect(answerOf({ ...opened(BOTH, 'condition'), draft: startsWith('B') })).toEqual({
      filter: { conditions: [{ operator: 'startsWith', value: 'B' }] },
    });
  });

  it('removes a filter whose shown half is emptied', () => {
    const removed = { filter: null };
    expect(answerOf({ ...opened(BOTH, 'condition'), draft: startsWith('') })).toEqual(removed);
    expect(answerOf({ ...opened(BOTH, 'value'), checked: keys(...NAMES) })).toEqual(removed);
    const emptied = { draft: startsWith(''), checked: keys(...NAMES) };
    expect(answerOf({ ...opened(BOTH, 'both'), ...emptied })).toEqual(removed);
    expect(answerOf({ ...opened(CONDITIONS, 'both'), draft: startsWith('') })).toEqual(removed);
  });

  it('stops at the first problem, the conditions before the list', () => {
    const between: FilterDraft = {
      join: 'and',
      rows: [
        {
          key: 0,
          operator: 'between',
          value: { text: '1', isBad: false },
          to: { text: '', isBad: false },
        },
      ],
    };
    const wrong: Dialog = { ...opened(null, 'both'), type: 'number', draft: between };
    expect(answerOf({ ...wrong, checked: keys() })).toEqual({
      conditionProblem: { key: 0, end: 'to', kind: 'missing' },
    });
    expect(answerOf({ ...opened(null, 'both'), checked: keys() })).toEqual({ needsValue: true });
    // What is not shown stops nothing.
    expect(answerOf({ ...wrong, kind: 'value' })).toBeNull();
  });

  it('counts only the values that are listed', () => {
    const gone = { ...opened(null, 'value', ['Ada']), firstChecked: keys(...NAMES) };
    expect(answerOf({ ...gone, checked: keys('Bob') })).toEqual({ needsValue: true });
    expect(answerOf({ ...gone, checked: keys(...NAMES) })).toBeNull();
  });
});

describe('the kinds of the dialog (#884, D5)', () => {
  const column = {
    filter: null as WjGridColumnFilter | null,
    type: 'text' as WjGridColumnType,
    valuesFrom: 'rows' as const,
    canAskBoth: true,
  };

  it('offers both for a column with a list, when they can be asked', () => {
    expect(kindsOf(column)).toEqual(['condition', 'value', 'both']);
    expect(kindsOf({ ...column, canAskBoth: false })).toEqual(['condition', 'value']);
    expect(kindsOf({ ...column, type: 'boolean' })).toEqual(['condition', 'value']);
    expect(kindsOf({ ...column, valuesFrom: 'nowhere' })).toEqual(['condition']);
  });

  it('offers both for a filter that has them', () => {
    const boolean = { ...column, type: 'boolean' as const, filter: BOTH };
    expect(kindsOf(boolean)).toEqual(['condition', 'value', 'both']);
    expect(kindsOf({ ...column, valuesFrom: 'nowhere', filter: BOTH })).toEqual([
      'condition',
      'both',
    ]);
  });

  it('opens on the kind of the filter, else on the one that suits the type', () => {
    expect(kindOf({ ...column, filter: BOTH })).toBe('both');
    expect(kindOf({ ...column, filter: BOTH, valuesFrom: 'nowhere' })).toBe('both');
    expect(kindOf({ ...column, filter: VALUES })).toBe('value');
    expect(kindOf({ ...column, filter: VALUES, valuesFrom: 'nowhere' })).toBe('condition');
    expect(kindOf({ ...column, filter: CONDITIONS, type: 'boolean' })).toBe('condition');
    expect(kindOf({ ...column, type: 'boolean' })).toBe('value');
    expect(kindOf(column)).toBe('condition');
  });
});
