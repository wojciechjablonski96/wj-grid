import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { columnMenuItems } from './column-menu-items';

/* The chooser's items of a header's menu. */

const T = WJ_GRID_EN.texts;

describe('columnMenuItems', () => {
  it('offers Hide column only when the column can be hidden', () => {
    expect(columnMenuItems(true, false, T)).toEqual([
      { id: 'hide', label: T.menuHide, kind: 'command', group: 'column' },
    ]);
    expect(columnMenuItems(false, false, T)).toEqual([]);
  });

  it('offers Columns… only when the chooser is available, after Hide column', () => {
    expect(columnMenuItems(false, true, T)).toEqual([
      { id: 'columns', label: T.menuColumns, kind: 'command', group: 'column' },
    ]);
    expect(columnMenuItems(true, true, T).map((item) => item.id)).toEqual(['hide', 'columns']);
  });
});
