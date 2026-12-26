import { computed } from '@angular/core';
import type { StuckGroupsPort } from '../../core/contracts/stuck-groups-port';
import { type StuckGroup, groupSpansOf, stuckGroupsAt } from '../../core/logic/stuck-groups';

/** The most levels of groups that stay in view. */
const MOST = 3;

/**
 * The group rows that stay under the header while their rows scroll (#285, D14). They are copies:
 * the real row keeps its place, its focus and its keys.
 */
export class StuckGroups<T> {
  /** How many may stay: they leave at least one row in view. */
  readonly most = computed(() => this.countRoom());

  private readonly spans = computed(() => groupSpansOf(this.port.items()));

  /** The copies drawn now, the outermost first. */
  readonly shown = computed(() => this.stuckNow(), { equal: areSameStuck });

  /** What the copies cover of the data rows, in rem. */
  readonly height = computed(() => {
    const last = this.shown().at(-1);
    return last ? last.top + this.port.rowBase() : 0;
  });

  /** The click on a copy that showed its row, until a click that is not part of the same double one. */
  private revealing: MouseEvent | null = null;

  constructor(private readonly port: StuckGroupsPort<T>) {}

  /** What may cover a row with so many groups around it, in rem: its scroll margin. */
  coverOf(groupsAround: number): number {
    return Math.min(groupsAround, this.most()) * this.port.rowBase();
  }

  /** A click on a copy shows the real row, under the copies of the groups around it. */
  reveal({ group, index }: StuckGroup<T>, event: MouseEvent): void {
    this.revealing = event;
    this.port.scrollTo(Math.max(0, this.port.offsetOf(index) - this.coverOf(group.level - 1)));
  }

  /** The second click of a double one on a copy lands on the row the first one showed: not for it. */
  continuesReveal(event: MouseEvent): boolean {
    if (event.detail <= 1 && event !== this.revealing) {
      this.revealing = null;
    }
    return this.revealing !== null;
  }

  private countRoom(): number {
    if (!this.port.isGrouped() || !this.port.canStick()) {
      return 0;
    }
    const room = Math.floor(this.port.bodyInView() / this.port.rowBase()) - 1;
    return Math.min(MOST, Math.max(0, room));
  }

  private stuckNow(): readonly StuckGroup<T>[] {
    const most = this.most();
    if (most === 0) {
      return [];
    }
    const { offsetOf, indexAt } = this.port;
    const rows = { groupSpans: this.spans(), offsetOf, indexAt };
    return stuckGroupsAt(rows, this.port.scrollTop(), { height: this.port.rowBase(), most });
  }
}

function isSameStuck<T>(a: StuckGroup<T>, b: StuckGroup<T>): boolean {
  return a.group === b.group && a.index === b.index && a.top === b.top;
}

function areSameStuck<T>(a: readonly StuckGroup<T>[], b: readonly StuckGroup<T>[]): boolean {
  return a.length === b.length && a.every((one, place) => isSameStuck(one, b[place]));
}
