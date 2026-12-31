import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGridIntl } from '../../core/angular/wj-grid-intl';
import type { ActiveCell } from '../../core/logic/grid-navigation';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { GroupCollapsing } from './group-collapsing';

/** CUJ 5: "Shift" over Start and End (open), Break (always) and Hours (closed). */
const SHOWN_WHEN: Record<string, 'open' | 'closed' | 'always'> = {
  start: 'open',
  end: 'open',
  break: 'always',
  hours: 'closed',
};

/** The groups around each column: Start and End are in a group of their own inside "Shift". */
const CHAINS = new Map([
  ['name', []],
  ['start', ['shift', 'times']],
  ['end', ['shift', 'times']],
  ['break', ['shift']],
  ['hours', ['shift']],
]);

/** "Shift", closed and collapsible; the active cell on it. */
function setUp() {
  const open = signal<Readonly<Record<string, boolean>>>({});
  const collapsible = signal(true);
  const busy = signal(false);
  const active = signal<ActiveCell | null>({
    kind: 'group',
    groupId: 'shift',
    originColumnId: 'break',
    mode: 'navigation',
  });
  const isOpen = computed(() => open()['shift'] ?? false);
  const resolved = computed(() =>
    ['name', ...Object.keys(SHOWN_WHEN)]
      .filter((id) => {
        const when = SHOWN_WHEN[id] ?? 'always';
        return when === 'always' || (when === 'open') === isOpen();
      })
      .map(
        (id) =>
          ({
            id,
            source: { id, columnGroup: id === 'name' ? undefined : 'shift' },
          }) as WjGridResolvedColumn<unknown>,
      ),
  );
  const setGroupOpen = vi.fn((groupId: string, value: boolean) =>
    open.update((groups) => ({ ...groups, [groupId]: value })),
  );
  const announcer = { announce: vi.fn() };
  const collapsing = new GroupCollapsing({
    intl: TestBed.inject(WjGridIntl),
    announcer,
    columnGroups: signal([{ id: 'shift', header: 'Shift' }]),
    columnModel: {
      collapsibleGroups: computed(
        () => new Map(collapsible() ? [['shift', isOpen()] as const] : []),
      ),
      moveGroups: signal({ chains: CHAINS, kept: new Set<string>() }),
      resolved,
      setGroupOpen,
    },
    gestures: { busy },
    focus: { active },
  });
  const enter = (init: KeyboardEventInit = {}) =>
    new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, ...init });
  return { collapsing, open, collapsible, busy, active, setGroupOpen, announcer, enter };
}

describe('GroupCollapsing', () => {
  describe('onKey', () => {
    it('Enter on a collapsible group toggles it and stops, with the default prevented', () => {
      const { collapsing, open, enter } = setUp();
      const event = enter();

      expect(collapsing.onKey(event)).toBe('stop');
      expect(open()).toEqual({ shift: true });
      expect(event.defaultPrevented).toBe(true);
    });

    it('a held Enter toggles once but still takes the key', () => {
      const { collapsing, setGroupOpen, enter } = setUp();

      expect(collapsing.onKey(enter({ repeat: true }))).toBe('stop');
      expect(setGroupOpen).not.toHaveBeenCalled();
    });

    it('passes other keys, modifiers, a header cell and a group that cannot toggle (CUJ 6)', () => {
      const { collapsing, collapsible, active, enter } = setUp();

      expect(collapsing.onKey(enter({ ctrlKey: true }))).toBe('pass');
      expect(collapsing.onKey(enter({ shiftKey: true }))).toBe('pass');
      expect(collapsing.onKey(new KeyboardEvent('keydown', { key: ' ' }))).toBe('pass');
      collapsible.set(false);
      expect(collapsing.onKey(enter())).toBe('pass');
      collapsible.set(true);
      active.set({
        kind: 'cell',
        row: 0,
        column: 0,
        rowKey: null,
        columnId: 'name',
        place: { section: 'header' },
        mode: 'navigation',
      });
      expect(collapsing.onKey(enter())).toBe('pass');
    });
  });

  describe('toggle', () => {
    it('writes once and announces the new state with the shown count (CUJ 5)', () => {
      const { collapsing, setGroupOpen, announcer } = setUp();

      collapsing.toggle('shift');

      expect(setGroupOpen).toHaveBeenCalledExactlyOnceWith('shift', true);
      expect(announcer.announce).toHaveBeenCalledExactlyOnceWith('Shift expanded, 3 columns shown');

      collapsing.toggle('shift');

      expect(announcer.announce).toHaveBeenLastCalledWith('Shift collapsed, 2 columns shown');
    });

    it('does nothing to a group that cannot toggle, or during a gesture', () => {
      const { collapsing, collapsible, busy, setGroupOpen, announcer } = setUp();

      busy.set(true);
      collapsing.toggle('shift');
      busy.set(false);
      collapsible.set(false);
      collapsing.toggle('shift');
      collapsing.toggle('unknown');

      expect(setGroupOpen).not.toHaveBeenCalled();
      expect(announcer.announce).not.toHaveBeenCalled();
    });
  });
});
