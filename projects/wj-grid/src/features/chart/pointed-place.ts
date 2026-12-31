import { type Signal, type WritableSignal, computed, linkedSignal } from '@angular/core';
import type { ChartData } from '../../core/logic/chart-data';
import type { ChartPlan } from '../../core/logic/chart-plan';
import type { ChartDrawing } from '../../core/logic/chart-shapes';

/** A place of a plan: it is the same one when others are gone from the data. */
interface PlaceOfPlan {
  readonly plan: ChartPlan;
  readonly index: number;
}

/**
 * The place of a drawing whose values are in the legend (#891, D13): the one under the pointer, or
 * else the one that was tapped or clicked last.
 */
export class PointedPlace {
  /** Among the places that are drawn; `null` when none is pointed at. */
  readonly place = computed(() => {
    // Both are read each time: one that is not would miss that its place has gone.
    const over = this.whereIs(this.over());
    const kept = this.whereIs(this.kept());
    return over ?? kept;
  });

  private readonly over = this.untilGone();
  private readonly kept = this.untilGone();

  constructor(
    private readonly plan: Signal<ChartPlan | null>,
    private readonly data: Signal<ChartData | null>,
    private readonly drawing: Signal<ChartDrawing | null>,
  ) {}

  pointAt(place: number): void {
    this.over.set(this.ofPlan(place));
  }

  keep(place: number): void {
    this.kept.set(this.ofPlan(place));
  }

  /** The pointer has left the chart. */
  leave(): void {
    this.over.set(null);
  }

  /** Forgets its place once other cells are drawn, or the data has it no more. */
  private untilGone(): WritableSignal<PlaceOfPlan | null> {
    return linkedSignal<ChartData | null, PlaceOfPlan | null>({
      source: () => this.data(),
      computation: (data, last) => {
        const pointed = last?.value ?? null;
        return pointed?.plan === this.plan() && placeIn(data, pointed) !== null ? pointed : null;
      },
    });
  }

  /** `null` for a band of a drawing that had more places than there are now. */
  private ofPlan(place: number): PlaceOfPlan | null {
    const plan = this.plan();
    const data = this.data();
    return plan && data && place < data.placeCount ? { plan, index: data.placeIndex(place) } : null;
  }

  /** `null` when it is not drawn. */
  private whereIs(pointed: PlaceOfPlan | null): number | null {
    const place = placeIn(this.data(), pointed);
    return place !== null && this.drawing()?.bands[place] ? place : null;
  }
}

function placeIn(data: ChartData | null, pointed: PlaceOfPlan | null): number | null {
  if (!data || !pointed) {
    return null;
  }
  for (let place = 0; place < data.placeCount; place++) {
    if (data.placeIndex(place) === pointed.index) {
      return place;
    }
  }
  return null;
}
