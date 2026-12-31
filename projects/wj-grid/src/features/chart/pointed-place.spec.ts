import { signal } from '@angular/core';
import type { ChartData } from '../../core/logic/chart-data';
import type { ChartPlan } from '../../core/logic/chart-plan';
import type { ChartDrawing } from '../../core/logic/chart-shapes';
import { chartData } from '../../core/logic/chart-shapes.testing';
import { PointedPlace } from './pointed-place';

/** The places of these numbers among those that were taken. */
function dataWith(...taken: readonly number[]): ChartData {
  return { ...chartData(taken), placeIndex: (place) => taken[place] };
}

const drawingOf = ({ placeCount }: ChartData): ChartDrawing => {
  const band = { x: 0, y: 0, width: 1, height: 1 };
  return { bands: Array.from({ length: placeCount }, () => band) } as unknown as ChartDrawing;
};

function setUp(first: ChartData) {
  const plan = signal({} as ChartPlan);
  const data = signal(first);
  const drawing = signal(drawingOf(first));
  const pointed = new PointedPlace(plan, data, drawing);
  const show = (next: ChartData): number | null => {
    data.set(next);
    drawing.set(drawingOf(next));
    return pointed.place();
  };
  return { plan, data, pointed, show };
}

describe('PointedPlace (#891, D13)', () => {
  it('keeps a place where it goes, until it is gone from the data', () => {
    const { pointed, show } = setUp(dataWith(0, 1, 2));
    pointed.keep(2);
    expect(pointed.place()).toBe(2);
    expect(show(dataWith(1, 2))).toBe(1);
    expect(show(dataWith(1))).toBeNull();
    expect(show(dataWith(0, 1, 2))).toBeNull();
  });

  it('forgets a kept place that goes while another is pointed at', () => {
    const { pointed, show } = setUp(dataWith(0, 1, 2));
    pointed.keep(2);
    pointed.pointAt(0);
    expect(show(dataWith(0, 1))).toBe(0);
    expect(show(dataWith(0, 1, 2))).toBe(0);
    pointed.leave();
    expect(pointed.place()).toBeNull();
  });

  it('forgets a place once other cells are drawn', () => {
    const { plan, pointed } = setUp(dataWith(0, 1));
    pointed.keep(1);
    plan.set({} as ChartPlan);
    expect(pointed.place()).toBeNull();
  });

  it('has none for a band that is still on the page after its place is gone', () => {
    const { data, pointed } = setUp(chartData([1, 2, 3]));
    const two = chartData([1, 2]);
    data.set({
      ...two,
      placeIndex: (place) => {
        if (place >= two.placeCount) {
          throw new Error('there is no such place');
        }
        return place;
      },
    });
    pointed.pointAt(2);
    expect(pointed.place()).toBeNull();
  });
});
