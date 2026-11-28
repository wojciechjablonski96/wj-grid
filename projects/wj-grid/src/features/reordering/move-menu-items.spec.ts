import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { moveMenuItems } from './move-menu-items';

/* The move item of a header's menu (docs/designs/wj-grid-262-column-reorder.md D8, D10). */

const T = WJ_GRID_EN.texts;

describe('moveMenuItems', () => {
  it('#262 D10: offers Move column only with reorderColumns', () => {
    expect(moveMenuItems(true, 3, T)).toEqual([
      { id: 'move', label: T.menuMove, kind: 'command', group: 'column', disabled: false },
    ]);
    expect(moveMenuItems(false, 3, T)).toEqual([]);
  });

  it('#262 D8: disables Move column while one column is shown', () => {
    expect(moveMenuItems(true, 1, T)[0].disabled).toBe(true);
  });
});
