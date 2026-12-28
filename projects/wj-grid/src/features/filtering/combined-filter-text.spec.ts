import type { CombinedFilterColumn } from '../../core/contracts/combined-filter-port';
import { WJ_GRID_EN, WJ_GRID_IT, type WjGridTextSet } from '../../core/i18n/wj-grid-texts';
import type {
  WjGridCombinedFilter,
  WjGridCombinedFilterItem,
} from '../../core/model/wj-grid-combined-filter';
import { combinedFilterText } from './combined-filter-text';

const COLUMNS: readonly CombinedFilterColumn[] = [
  { id: 'name', header: 'Name', type: 'text', isFilterable: true },
  { id: 'age', header: 'Age', type: 'number', isFilterable: true },
  { id: 'active', header: 'Active', type: 'boolean', isFilterable: true },
];

const ANN: WjGridCombinedFilterItem = { columnId: 'name', operator: 'contains', value: 'ann' };
const ADULT: WjGridCombinedFilterItem = { columnId: 'age', operator: 'atLeast', value: 18 };
const ACTIVE: WjGridCombinedFilterItem = { columnId: 'active', values: ['true'] };

function group(join: 'and' | 'or', ...items: WjGridCombinedFilterItem[]): WjGridCombinedFilter {
  return { join, items };
}

function words(filter: WjGridCombinedFilter, set: WjGridTextSet = WJ_GRID_EN): string {
  return combinedFilterText(filter, COLUMNS, set.locale, set.texts);
}

describe('combinedFilterText (#787, D8)', () => {
  it('says one condition with its column', () => {
    expect(words(group('or', ANN))).toBe('Name: contains “ann”');
    expect(words(group('and', ACTIVE))).toBe('Active: Yes');
  });

  it('joins the items of the outermost group', () => {
    expect(words(group('and', ANN, ADULT))).toBe('Name: contains “ann” and Age: at least 18');
    expect(words(group('or', ANN, ADULT), WJ_GRID_IT)).toBe(
      'Name: contiene «ann» o Age: almeno 18',
    );
  });

  it('says the join of a group in it before its parts, at every level', () => {
    const filter = group('or', ACTIVE, group('and', ANN, group('or', ADULT, ACTIVE)));
    expect(words(filter)).toBe(
      'Active: Yes or all of (Name: contains “ann”; any of (Age: at least 18; Active: Yes))',
    );
    expect(words(filter, WJ_GRID_IT)).toBe(
      'Active: Sì o tutte (Name: contiene «ann»; almeno una (Age: almeno 18; Active: Sì))',
    );
  });

  it('calls a column that is not there by its id, with its condition as one on text', () => {
    expect(words(group('and', { columnId: 'gone', operator: 'equals', value: 'x' }))).toBe(
      'gone: is “x”',
    );
  });
});

describe('the texts of the filter across columns (#787, D16)', () => {
  it('says how many conditions have no effect', () => {
    expect(WJ_GRID_EN.texts.combinedFilterWithoutEffect(1)).toBe('1 condition has no effect');
    expect(WJ_GRID_EN.texts.combinedFilterWithoutEffect(2)).toBe('2 conditions have no effect');
    expect(WJ_GRID_IT.texts.combinedFilterWithoutEffect(1)).toBe('1 condizione non ha effetto');
    expect(WJ_GRID_IT.texts.combinedFilterWithoutEffect(2)).toBe('2 condizioni non hanno effetto');
  });

  it('names a control by its place', () => {
    const { texts } = WJ_GRID_EN;
    expect(texts.combinedFilterField('2.1', 'column')).toBe('Condition 2.1, column');
    expect(texts.combinedFilterGroupJoin('2')).toBe('Group 2, rows match');
    expect(texts.combinedFilterAddTo('condition', '2')).toBe('Add a condition to group 2');
    expect(texts.combinedFilterAddTo('group', '2')).toBe('Add a group to group 2');
    const italian = WJ_GRID_IT.texts;
    expect(italian.combinedFilterField('2.1', 'column')).toBe('Condizione 2.1, colonna');
    expect(italian.combinedFilterAddTo('condition', '2')).toBe(
      'Aggiungi una condizione al gruppo 2',
    );
    expect(italian.combinedFilterAddTo('group', '2')).toBe('Aggiungi un gruppo al gruppo 2');
  });
});
