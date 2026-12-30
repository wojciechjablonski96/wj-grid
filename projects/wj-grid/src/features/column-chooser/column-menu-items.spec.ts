import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { columnMenuItems, groupColumnMenuItems } from './column-menu-items';

/* The chooser's items of a header's menu. */

const T = WJ_GRID_EN.texts;

describe('columnMenuItems', () => {
  it('offers Hide column only when the column can be hidden', () => {
    expect(columnMenuItems(true, false, T)).toEqual([
      { id: 'hide', label: T.menuHide, kind: 'command', group: 'column', icon: 'hide' },
    ]);
    expect(columnMenuItems(false, false, T)).toEqual([]);
  });

  it('offers Columns… only when the chooser is available, after Hide column', () => {
    expect(columnMenuItems(false, true, T)).toEqual([
      { id: 'columns', label: T.menuColumns, kind: 'command', group: 'column', icon: 'columns' },
    ]);
    expect(columnMenuItems(true, true, T).map((item) => item.id)).toEqual(['hide', 'columns']);
  });
});

describe('groupColumnMenuItems (#450, D7)', () => {
  it('offers Hide group before Columns…, named after the group', () => {
    expect(groupColumnMenuItems('Shift', true, T)).toEqual([
      {
        id: 'hide-group',
        label: T.menuHideGroup('Shift'),
        kind: 'command',
        group: 'column',
        icon: 'hide',
      },
      { id: 'columns', label: T.menuColumns, kind: 'command', group: 'column', icon: 'columns' },
    ]);
  });

  it('offers no Hide group without a header, and nothing without the chooser', () => {
    expect(groupColumnMenuItems(null, true, T).map((item) => item.id)).toEqual(['columns']);
    expect(groupColumnMenuItems(null, false, T)).toEqual([]);
  });
});
