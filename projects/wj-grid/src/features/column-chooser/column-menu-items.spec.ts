import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { columnMenuItems } from './column-menu-items';

/* The chooser's items of a header's menu (docs/designs/wj-grid-262-column-reorder.md D10). */

const T = WJ_GRID_EN.texts;

describe('columnMenuItems', () => {
  it('#262 D10: offers Hide column only when the column can be hidden', () => {
    expect(columnMenuItems(true, false, T)).toEqual([
      { id: 'hide', label: T.menuHide, kind: 'command', group: 'column' },
    ]);
    expect(columnMenuItems(false, false, T)).toEqual([]);
  });

  it('#262 D10: offers Columns… only when the chooser is available, after Hide column', () => {
    expect(columnMenuItems(false, true, T)).toEqual([
      { id: 'columns', label: T.menuColumns, kind: 'command', group: 'column' },
    ]);
    expect(columnMenuItems(true, true, T).map((i) => i.id)).toEqual(['hide', 'columns']);
  });
});
