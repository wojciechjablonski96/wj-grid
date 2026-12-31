import { signal } from '@angular/core';
import { WJ_GRID_PIVOT_EN } from '../../core/i18n/pivot-texts';
import type { WjGridPivot } from '../../core/model/wj-grid-pivot';
import { PivotEditor } from './pivot-editor';
import type { PivotListName } from './pivot-fields';
import { pivotPort } from './pivot-port.testing';

function setUp(pivot: Partial<WjGridPivot> = {}, rowFields: readonly string[] = []) {
  const stub = pivotPort({ columns: [], values: [], ...pivot });
  stub.rowFields.set(rowFields);
  const editor = new PivotEditor(stub.port, signal(WJ_GRID_PIVOT_EN));
  /** The key of a field, by its place. */
  const key = (name: PivotListName, index: number): string =>
    editor.lists().find((list) => list.name === name)!.fields[index].key;
  return { ...stub, editor, key };
}

const HOURS = { columnId: 'hours' };
const LONGEST = { columnId: 'hours', aggregate: 'max' } as const;

describe('PivotEditor (#888, D17)', () => {
  describe('the switch', () => {
    it('starts with the groups there are', () => {
      const { editor, pivot, rowFields } = setUp({}, ['ward']);
      pivot.set(null);
      expect(editor.lists()).toEqual([]);

      editor.turnOn();
      expect(pivot()).toEqual({ columns: [], values: [] });
      expect(rowFields()).toEqual(['ward']);
    });

    it('brings back what it turned off', () => {
      const { editor, pivot } = setUp({ columns: ['day'], values: [LONGEST] });

      editor.turnOff();
      expect(pivot()).toBeNull();
      editor.turnOn();
      expect(pivot()).toEqual({ columns: ['day'], values: [LONGEST] });
    });

    it('forgets it when anything else writes the model', () => {
      const { editor, pivot } = setUp({ columns: ['day'] });
      editor.turnOff();
      pivot.set({ columns: ['role'], values: [] });
      pivot.set(null);

      editor.turnOn();
      expect(pivot()).toEqual({ columns: [], values: [] });
    });
  });

  it('adds a field at the end of its list, with one write', () => {
    const { editor, pivot, rowFields, writes } = setUp({ columns: ['day'] }, ['ward']);

    editor.add('columns', 'role');
    expect(pivot()).toEqual({ columns: ['day', 'role'], values: [] });
    editor.add('values', 'hours');
    editor.add('values', 'hours');
    expect(pivot()?.values).toEqual([HOURS, { columnId: 'hours', aggregate: 'average' }]);
    expect(writes()).toBe(3);

    editor.add('rows', 'other');
    expect(rowFields()).toEqual(['ward', 'other']);
  });

  it('takes a field out of its list', () => {
    const { editor, key, pivot, rowFields } = setUp(
      { columns: ['day', 'role'], values: [HOURS, LONGEST] },
      ['ward'],
    );

    editor.remove('columns', 'day');
    expect(pivot()?.columns).toEqual(['role']);
    editor.remove('values', key('values', 0));
    expect(pivot()?.values).toEqual([LONGEST]);
    editor.remove('rows', 'ward');
    expect(rowFields()).toEqual([]);
  });

  it('takes a field of the rows out of the columns too, where it would show up', () => {
    const { editor, pivot, rowFields, writes } = setUp({ columns: ['ward', 'day'] }, ['ward']);

    editor.remove('rows', 'ward');
    expect(rowFields()).toEqual([]);
    expect(pivot()?.columns).toEqual(['day']);
    expect(writes()).toBe(1);
  });

  it('takes out every value that says the same', () => {
    const { editor, key, pivot } = setUp({
      values: [HOURS, LONGEST, { columnId: 'hours', aggregate: 'sum' }],
    });

    editor.remove('values', key('values', 0));
    expect(pivot()?.values).toEqual([LONGEST]);
  });

  it('swaps two fields, and leaves those without effect where they are', () => {
    const { editor, key, pivot, rowFields } = setUp(
      { columns: ['day', 'gone', 'role'], values: [HOURS, { columnId: 'ward' }, LONGEST] },
      ['ward', 'role'],
    );

    editor.swap('rows', 'role', 'ward');
    expect(rowFields()).toEqual(['role', 'ward']);
    rowFields.set([]);
    editor.swap('columns', 'day', 'role');
    expect(pivot()?.columns).toEqual(['role', 'gone', 'day']);
    editor.swap('values', key('values', 0), key('values', 1));
    expect(pivot()?.values).toEqual([LONGEST, { columnId: 'ward' }, HOURS]);
  });

  it('totals a value in another way', () => {
    const { editor, key, pivot } = setUp({ values: [HOURS, LONGEST] });

    editor.chooseTotal(key('values', 0), 'min');
    expect(pivot()?.values).toEqual([{ columnId: 'hours', aggregate: 'min' }, LONGEST]);
  });

  it('leaves once a value that is there twice, when its total changes', () => {
    const again = { columnId: 'hours', aggregate: 'sum' } as const;
    const { editor, key, pivot } = setUp({ values: [HOURS, LONGEST, again] });

    editor.chooseTotal(key('values', 0), 'min');
    expect(pivot()?.values).toEqual([{ columnId: 'hours', aggregate: 'min' }, LONGEST]);
  });

  it('leaves to the column a total that is its own', () => {
    const { editor, key, pivot } = setUp({ values: [LONGEST] });

    editor.chooseTotal(key('values', 0), 'sum');
    expect(pivot()?.values).toEqual([HOURS]);
  });
});
