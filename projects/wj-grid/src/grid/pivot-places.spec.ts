import { signal } from '@angular/core';
import type { Pivot, PivotPort } from '../core/contracts/pivot-port';
import type { WjGridPivot } from '@wojciechjablonski/grid-angular';
import { PivotPlaces } from './pivot-places';

describe('PivotPlaces', () => {
  const MODEL: WjGridPivot = { columns: [], values: [] };
  // It hands these on and never reads them.
  const PIVOT = {} as Pivot;

  const gone = new Set<() => void>();
  const destroyRef = {
    onDestroy: (run: () => void) => {
      gone.add(run);
      return () => gone.delete(run);
    },
  };

  function setUp() {
    gone.clear();
    const pivot = signal<WjGridPivot | null>(MODEL);
    const isRefused = signal(false);
    const rest = {} as Omit<PivotPort, 'bind' | 'isOn' | 'pivot' | 'isRefused'>;
    const places = new PivotPlaces(destroyRef, { ...rest, pivot, isRefused });
    return { places, port: places.port, pivot, isRefused };
  }

  it('shows the pivot of the component that is bound', () => {
    const { places, port } = setUp();
    expect(places.shown()).toBeNull();

    const free = port.bind(PIVOT, () => undefined);
    expect(places.shown()).toBe(PIVOT);
    expect(port.isOn()).toBe(true);

    free?.();
    expect(places.shown()).toBeNull();
    expect(port.isOn()).toBe(false);
  });

  it('has one place', () => {
    const { places, port } = setUp();
    port.bind(PIVOT, () => undefined);

    expect(port.bind({} as Pivot, () => undefined)).toBeNull();
    expect(places.shown()).toBe(PIVOT);
  });

  it('is not pivoted without a model, nor when a server or a tree has the rows', () => {
    const { places, port, pivot, isRefused } = setUp();
    port.bind(PIVOT, () => undefined);

    isRefused.set(true);
    expect(places.shown()).toBeNull();

    isRefused.set(false);
    pivot.set(null);
    expect(places.shown()).toBeNull();
  });

  it('tells the component that the grid is gone, and not one that left', () => {
    const { port } = setUp();
    const onGone = vi.fn();
    const free = port.bind(PIVOT, onGone);

    gone.forEach((run) => run());
    expect(onGone).toHaveBeenCalledOnce();

    free?.();
    expect(gone.size).toBe(0);
  });
});
