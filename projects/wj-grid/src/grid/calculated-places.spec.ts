import { signal } from '@angular/core';
import type { CalculatedColumns } from '../core/contracts/calculated-columns-port';
import { WJ_GRID_EN } from '../core/i18n/wj-grid-texts';
import { CalculatedPlaces } from './calculated-places';

/* The one place for the calculated columns of a grid (#886, D18). */

function setUp() {
  const callbacks = new Set<() => void>();
  const destroyRef = {
    onDestroy: (callback: () => void) => {
      callbacks.add(callback);
      return () => callbacks.delete(callback);
    },
  };
  const places = new CalculatedPlaces(destroyRef, {
    appColumns: signal([]),
    list: signal([]),
    isRemote: signal(false),
    isPinnedRow: () => false,
    intl: { locale: signal('en'), texts: signal(WJ_GRID_EN.texts) },
  });
  return { places, port: places.port, callbacks };
}

const CALCULATED: CalculatedColumns = { columns: signal([{ id: 'total', header: 'Total' }]) };

describe('CalculatedPlaces (#886, D18)', () => {
  it('has the columns of the one that is bound, and none without it', () => {
    const { places, port } = setUp();
    expect(places.columns()).toEqual([]);
    const leave = port.bind(CALCULATED, vi.fn());
    expect(places.columns()).toBe(CALCULATED.columns());
    leave!();
    expect(places.columns()).toEqual([]);
  });

  it('refuses a second one, until the first leaves', () => {
    const { port, callbacks } = setUp();
    const leave = port.bind(CALCULATED, vi.fn());
    expect(port.bind(CALCULATED, vi.fn())).toBeNull();
    leave!();
    expect(callbacks.size).toBe(0);
    expect(port.bind(CALCULATED, vi.fn())).not.toBeNull();
  });

  it('tells who has the place when the grid is destroyed', () => {
    const { port, callbacks } = setUp();
    const onGone = vi.fn();
    port.bind(CALCULATED, onGone);
    callbacks.forEach((callback) => callback());
    expect(onGone).toHaveBeenCalledTimes(1);
  });
});
