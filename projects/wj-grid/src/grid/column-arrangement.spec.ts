import { signal } from '@angular/core';
import type { WjGridPin } from '../core/model/wj-grid-column-base';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import { ColumnArrangement } from './column-arrangement';

interface Declared {
  readonly id: string;
  readonly columnGroup?: string;
}

const COLUMNS: readonly Declared[] = [{ id: 'name' }, { id: 'city' }, { id: 'note' }];

/** name, then phone and email in the kept group Contact, then note. */
const GROUPED: readonly Declared[] = [
  { id: 'name' },
  { id: 'phone', columnGroup: 'contact' },
  { id: 'email', columnGroup: 'contact' },
  { id: 'note' },
];

const CONTACT: WjGridColumnGroup = { id: 'contact', header: 'Contact', keepTogether: true };

function setUp(declared: readonly Declared[] = COLUMNS, declaredGroups: WjGridColumnGroup[] = []) {
  const columns = signal(declared);
  const groups = signal<ReadonlyMap<string, WjGridColumnGroup>>(
    new Map(declaredGroups.map((group) => [group.id, group])),
  );
  const order = signal<readonly string[]>([]);
  const sides = signal<ReadonlyMap<string, WjGridPin>>(new Map());
  const shownIds = signal<ReadonlySet<string>>(new Set(declared.map((column) => column.id)));
  const arrangement = new ColumnArrangement({ columns, groups, order, sides, shownIds });
  return { arrangement, columns, groups, order, sides, shownIds };
}

describe('ColumnArrangement (#447, § 5)', () => {
  it('works with the declared order until order has entries', () => {
    const { arrangement, order } = setUp();
    expect(arrangement.effectiveIds()).toEqual(['name', 'city', 'note']);

    order.set(['note', 'name', 'city']);

    expect(arrangement.effectiveIds()).toEqual(['note', 'name', 'city']);
  });

  it('places a declared column missing from order by its declared neighbours', () => {
    const { arrangement, order } = setUp();

    order.set(['note', 'name']);

    expect(arrangement.effectiveIds()).toEqual(['note', 'name', 'city']);
  });

  it('shows the pending move until the preview is cleared, without writing order', () => {
    const { arrangement, order } = setUp();

    arrangement.previewMove({
      by: 'moveMode',
      unit: { kind: 'column', id: 'note' },
      target: { anchorId: 'name', side: 'before' },
    });

    expect([...arrangement.movingIds()]).toEqual(['note']);
    expect(arrangement.displayOrder()).toEqual(['note', 'name', 'city']);
    expect(arrangement.effectiveIds()).toEqual(['name', 'city', 'note']);
    expect(order()).toEqual([]);

    arrangement.clearPreview();

    expect(arrangement.movingIds().size).toBe(0);
    expect(arrangement.displayOrder()).toEqual(['name', 'city', 'note']);
  });

  it('shows the effective order while the preview has no target', () => {
    const { arrangement } = setUp();

    arrangement.previewMove({
      by: 'moveMode',
      unit: { kind: 'column', id: 'city' },
      target: null,
    });

    expect([...arrangement.movingIds()]).toEqual(['city']);
    expect(arrangement.displayOrder()).toBe(arrangement.effectiveIds());
  });

  it('re-reads the anchor after an app write to order during a preview (CUJ 6)', () => {
    const { arrangement, order } = setUp();
    arrangement.previewMove({
      by: 'moveMode',
      unit: { kind: 'column', id: 'name' },
      target: { anchorId: 'city', side: 'after' },
    });

    order.set(['city', 'note', 'name']);

    expect(arrangement.displayOrder()).toEqual(['city', 'name', 'note']);
  });

  it('a drag has its own marks: its unit is not outlined as in move mode (#857, D4)', () => {
    const { arrangement } = setUp();

    arrangement.previewMove({
      by: 'drag',
      unit: { kind: 'column', id: 'note' },
      target: { anchorId: 'name', side: 'before' },
    });

    expect(arrangement.displayOrder()).toEqual(['note', 'name', 'city']);
    expect(arrangement.movingIds().size).toBe(0);
  });

  it('outlines only the shown ids of the unit', () => {
    const { arrangement, shownIds } = setUp(GROUPED, [CONTACT]);
    shownIds.set(new Set(['name', 'phone', 'note']));

    arrangement.previewMove({
      by: 'moveMode',
      unit: { kind: 'group', groupId: 'contact', originId: 'phone' },
      target: null,
    });

    expect([...arrangement.movingIds()]).toEqual(['phone']);
  });
});

describe('ColumnArrangement: kept groups (#447, D2, D4)', () => {
  it('equals the effective order when no group is kept', () => {
    const { arrangement, order } = setUp(GROUPED, [{ ...CONTACT, keepTogether: false }]);

    order.set(['phone', 'name', 'email', 'note']);

    expect(arrangement.effectiveIds()).toEqual(['phone', 'name', 'email', 'note']);
  });

  it('shows a split kept group in one run, and writes nothing', () => {
    const { arrangement, order } = setUp(GROUPED, [CONTACT]);

    order.set(['phone', 'name', 'email', 'note']);

    expect(arrangement.effectiveIds()).toEqual(['phone', 'email', 'name', 'note']);
    expect(order()).toEqual(['phone', 'name', 'email', 'note']);
  });

  it('gives the legal placements of a unit, crossing a kept group in one step', () => {
    const { arrangement } = setUp(GROUPED, [CONTACT]);

    const targets = arrangement
      .legalPlacements({ kind: 'column', id: 'name' })
      .map((placement) => placement.target);

    expect(targets).toEqual([
      null,
      { anchorId: 'email', side: 'after' },
      { anchorId: 'note', side: 'after' },
    ]);
  });

  it('counts hidden columns as shown among the declared ones (D11)', () => {
    const { arrangement, shownIds } = setUp();
    shownIds.set(new Set(['name', 'note']));
    const unit = { kind: 'column', id: 'note' } as const;

    expect(arrangement.legalPlacements(unit)).toHaveLength(2);
    expect(arrangement.legalPlacements(unit, 'declared')).toHaveLength(3);
  });

  it("names the kept group's header that stops a member", () => {
    const { arrangement } = setUp(GROUPED, [CONTACT]);

    expect(arrangement.limitGroupHeader({ kind: 'column', id: 'email' }, 'end')).toBe('Contact');
    expect(arrangement.limitGroupHeader({ kind: 'column', id: 'phone' }, 'end')).toBeNull();
    expect(arrangement.limitGroupHeader({ kind: 'column', id: 'name' }, 'end')).toBeNull();
  });
});

describe('ColumnArrangement: a run found among the declared columns (#450, D6)', () => {
  it('moves a group whose columns are all hidden only among the declared columns', () => {
    const { arrangement, shownIds } = setUp(GROUPED, [CONTACT]);
    shownIds.set(new Set(['name', 'note']));
    const contact = { kind: 'group', groupId: 'contact', originId: 'phone' } as const;
    const target = { anchorId: 'name', side: 'before' } as const;

    expect(arrangement.orderWith(contact, target)).toBe(arrangement.effectiveIds());
    expect(arrangement.orderWith(contact, target, 'declared')).toEqual([
      'phone',
      'email',
      'name',
      'note',
    ]);
  });
});
