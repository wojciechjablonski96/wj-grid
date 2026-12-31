import { type Signal, computed, signal } from '@angular/core';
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
  readonly place = computed(() => this.whereIs(this.over()) ?? this.whereIs(this.kept()));

  private readonly over = signal<PlaceOfPlan | null>(null);
  private readonly kept = signal<PlaceOfPlan | null>(null);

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

  private ofPlan(place: number): PlaceOfPlan | null {
    const plan = this.plan();
    const data = this.data();
    return plan && data && { plan, index: data.placeIndex(place) };
  }

  /** `null` once other cells are drawn, or it is not drawn any more. */
  private whereIs(pointed: PlaceOfPlan | null): number | null {
    const data = this.data();
    if (!pointed || !data || pointed.plan !== this.plan()) {
      return null;
    }
    const bands = this.drawing()?.bands ?? [];
    const place = bands.findIndex((_, index) => data.placeIndex(index) === pointed.index);
    return place < 0 ? null : place;
  }
}
