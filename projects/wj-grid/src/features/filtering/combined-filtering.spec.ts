import { computed, signal } from '@angular/core';
import type { CombinedFilterColumn } from '../../core/contracts/combined-filter-port';
import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { effectiveCombinedFilter } from '../../core/logic/combined-filter';
import { isSameData } from '../../core/logic/same-data';
import { sanitizeCombinedFilter } from '../../core/logic/sanitize-filters';
import { textFold } from '../../core/logic/text-fold';
import type { WjGridCombinedFilter } from '../../core/model/wj-grid-combined-filter';
import { CombinedFiltering } from './combined-filtering';

const NAME: CombinedFilterColumn = { id: 'name', header: 'Name', type: 'text', isFilterable: true };

const ANN: WjGridCombinedFilter = {
  join: 'and',
  items: [{ columnId: 'name', operator: 'contains', value: 'ann' }],
};
/** The same with a condition that does nothing. */
const ANN_AND_GONE: WjGridCombinedFilter = {
  join: 'and',
  items: [...ANN.items, { columnId: 'gone', operator: 'equals', value: 'x' }],
};

function setUp(bound: unknown) {
  const model = signal(bound as WjGridCombinedFilter | null);
  const filter = computed(() => sanitizeCombinedFilter(model()));
  const fold = signal(textFold('en'));
  const calls: string[] = [];
  const filtering = new CombinedFiltering(model, {
    intl: { texts: signal(WJ_GRID_EN.texts), locale: signal('en') },
    columns: signal([NAME]),
    filter,
    fold,
    effective: computed(
      () => effectiveCombinedFilter(filter(), [{ ...NAME, filterable: true }], fold()),
      { equal: isSameData },
    ),
    rowCount: signal(12),
    totalCount: signal(200),
    announcer: { announceLater: (text) => calls.push(typeof text === 'string' ? text : text()) },
    act: (run) => {
      calls.push('act');
      run();
    },
    stateWritten: () => calls.push('state'),
    rowsChanged: () => calls.push('rows'),
  });
  return { model, calls, filtering };
}

describe('CombinedFiltering (#787, D13)', () => {
  it('writes a filter, goes to the first page and says so', () => {
    const { model, calls, filtering } = setUp(null);
    filtering.apply(ANN);
    expect(model()).toEqual(ANN);
    expect(calls).toEqual([
      'act',
      'state',
      'rows',
      'Filter by several columns applied. 12 of 200 rows',
    ]);
  });

  it('says that the filter went', () => {
    const { model, calls, filtering } = setUp(ANN);
    filtering.apply(null);
    expect(model()).toBeNull();
    expect(calls.at(-1)).toBe('Filter by several columns removed. 12 of 200 rows');
  });

  it('writes nothing for the filter there is', () => {
    const { model, calls, filtering } = setUp(ANN);
    filtering.apply(structuredClone(ANN));
    expect(model()).toBe(ANN);
    expect(calls).toEqual(['act']);
  });

  it('only stores a change that has no effect', () => {
    const { model, calls, filtering } = setUp(ANN);
    filtering.apply(ANN_AND_GONE);
    expect(model()).toEqual(ANN_AND_GONE);
    expect(calls).toEqual(['act', 'state']);
  });

  it.each([
    ['what is no filter', 'x'],
    ['a filter that does nothing', { ...ANN_AND_GONE, items: [ANN_AND_GONE.items[1]] }],
  ])('clears %s', (_, bound) => {
    const { model, calls, filtering } = setUp(bound);
    filtering.apply(null);
    expect(model()).toBeNull();
    expect(calls).toEqual(['act', 'state']);
  });

  it('replaces a filter too deep to compare', () => {
    let deep: unknown = ANN;
    for (let level = 0; level < 50_000; level++) {
      deep = { join: 'and', items: [deep] };
    }
    const { model, filtering } = setUp(deep);
    filtering.apply(ANN);
    expect(model()).toEqual(ANN);
  });
});
