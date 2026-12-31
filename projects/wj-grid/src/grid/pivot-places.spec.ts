import { signal } from '@angular/core';
import type { Pivot, PivotPort } from '../core/contracts/pivot-port';
import type { SentPivot } from '../core/contracts/remote-port';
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
    const sent = signal<SentPivot | null>(null);
    const hasAnswer = signal(false);
    const rest = {} as Omit<PivotPort, 'bind' | 'isWanted' | 'isShown' | keyof typeof inputs>;
    const inputs = { pivot, isRefused, sent };
    const places = new PivotPlaces(destroyRef, { ...rest, ...inputs }, hasAnswer);
    return { places, port: places.port, pivot, isRefused, sent, hasAnswer };
  }

  it('shows the pivot of the component that is bound', () => {
    const { places, port } = setUp();
    expect(places.shown()).toBeNull();

    const free = port.bind(PIVOT, () => undefined);
    expect(places.shown()).toBe(PIVOT);
    expect([port.isWanted(), port.isShown()]).toEqual([true, true]);

    free?.();
    expect(places.shown()).toBeNull();
    expect([port.isWanted(), port.isShown()]).toEqual([false, false]);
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

  describe('with a server (#889, D7)', () => {
    // Only whether there is one is read.
    const SENT = {} as SentPivot;

    it('shows the pivot that is wanted until the first answer', () => {
      const { places, port, hasAnswer } = setUp();
      port.bind(PIVOT, () => undefined);
      expect(places.shown()).toBe(PIVOT);

      hasAnswer.set(true);
      expect(places.shown()).toBeNull();
      expect(places.wanted()).toBe(PIVOT);
    });

    it('shows the pivot that was sent until rows are', () => {
      const { places, port, pivot, sent, hasAnswer } = setUp();
      port.bind(PIVOT, () => undefined);
      sent.set(SENT);
      hasAnswer.set(true);
      pivot.set(null);
      expect(places.wanted()).toBeNull();
      expect(places.shown()).toBe(PIVOT);

      sent.set(null);
      expect(places.shown()).toBeNull();
    });

    it('has lost a pivot when its component is gone', () => {
      const { places, port, sent, hasAnswer } = setUp();
      const free = port.bind(PIVOT, () => undefined);
      sent.set(SENT);
      hasAnswer.set(true);
      expect(places.isLost()).toBe(false);

      free?.();
      expect(places.isLost()).toBe(true);
      expect(places.shown()).toBeNull();
    });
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
