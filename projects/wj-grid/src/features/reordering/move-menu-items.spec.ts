import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { MenuGroupMove, groupMoveMenuItem, moveMenuItems, movedGroupOf } from './move-menu-items';

/* The move items of a header's menu. */

const T = WJ_GRID_EN.texts;

const CHAIN: MenuGroupMove[] = [
  { groupId: 'contact', header: 'Contact', movable: true },
  { groupId: 'people', header: 'People', movable: false },
];

describe('moveMenuItems', () => {
  it('offers Move column only with reorderColumns', () => {
    expect(moveMenuItems(true, 3, [], T)).toEqual([
      {
        id: 'move',
        label: T.menuMove,
        kind: 'command',
        group: 'column',
        icon: 'move',
        disabled: false,
      },
    ]);
    expect(moveMenuItems(false, 3, [], T)).toEqual([]);
  });

  it('disables Move column while one column is shown', () => {
    expect(moveMenuItems(true, 1, [], T)[0].disabled).toBe(true);
  });

  it('adds Move group per group of the chain, innermost first (#447, D7)', () => {
    expect(moveMenuItems(true, 3, CHAIN, T).slice(1)).toEqual([
      {
        id: 'move-group:contact',
        label: 'Move group Contact',
        kind: 'command',
        group: 'column',
        icon: 'move',
        disabled: false,
      },
      {
        id: 'move-group:people',
        label: 'Move group People',
        kind: 'command',
        group: 'column',
        icon: 'move',
        disabled: true,
      },
    ]);
  });

  it('offers no Move group without reorderColumns (#447)', () => {
    expect(moveMenuItems(false, 3, CHAIN, T)).toEqual([]);
  });
});

describe('groupMoveMenuItem', () => {
  it("is a group cell's Move group, disabled while the group cannot move (#449, D3)", () => {
    expect(groupMoveMenuItem(CHAIN[0], T)).toEqual({
      id: 'move-group:contact',
      label: T.menuMoveGroup('Contact'),
      kind: 'command',
      group: 'column',
      icon: 'move',
      disabled: false,
    });
    expect(groupMoveMenuItem(CHAIN[1], T).disabled).toBe(true);
    expect(movedGroupOf(groupMoveMenuItem(CHAIN[1], T).id)).toBe('people');
  });
});

describe('movedGroupOf', () => {
  it('reads the group of a Move group item, and nothing of other items (#447)', () => {
    expect(movedGroupOf('move-group:contact')).toBe('contact');
    expect(movedGroupOf('move')).toBeNull();
    expect(movedGroupOf('pin-start')).toBeNull();
  });
});
