import { signal } from '@angular/core';
import { ColumnArrangement } from './column-arrangement';

function setUp(declared: readonly string[] = ['name', 'city', 'note']) {
  const declaredIds = signal(declared);
  const order = signal<readonly string[]>([]);
  const arrangement = new ColumnArrangement({ declaredIds, order });
  return { arrangement, declaredIds, order };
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

    arrangement.previewMove({ columnId: 'note', target: { anchorId: 'name', side: 'before' } });

    expect(arrangement.movingId()).toBe('note');
    expect(arrangement.displayOrder()).toEqual(['note', 'name', 'city']);
    expect(arrangement.effectiveIds()).toEqual(['name', 'city', 'note']);
    expect(order()).toEqual([]);

    arrangement.clearPreview();

    expect(arrangement.movingId()).toBeNull();
    expect(arrangement.displayOrder()).toEqual(['name', 'city', 'note']);
  });

  it('shows the effective order while the preview has no target', () => {
    const { arrangement } = setUp();

    arrangement.previewMove({ columnId: 'city', target: null });

    expect(arrangement.movingId()).toBe('city');
    expect(arrangement.displayOrder()).toBe(arrangement.effectiveIds());
  });
});
