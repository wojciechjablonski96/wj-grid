import type { Signal } from '@angular/core';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import { arrowDirection } from '../../core/logic/arrow-direction';
import { type DataItem, type GapItem, isGap } from '../../core/logic/group-rows';
import { hasAnyModifier } from '../../core/logic/key-modifiers';
import { placeOf } from '../../core/logic/row-sections';
import { type GoToRowPort, goToRow } from '../../core/services/go-to-row';
import type { ContentLoads } from './content-loads';

/** What {@link GapRows} reads of the grid and calls. */
export interface GapRowsPort<T> extends GoToRowPort {
  readonly loads: Pick<ContentLoads, 'more'>;
  /** The rows of the page, in display order. */
  readonly items: Signal<readonly DataItem<T>[]>;
  isRtl(): boolean;
}

/**
 * The keys and the click of the rows that stand for what a server has more of, in a group or under
 * a row of a tree (#785, D5; #885, D11).
 */
export class GapRows<T> implements KeyHandler {
  constructor(private readonly port: GapRowsPort<T>) {}

  /** Enter asks for more; Left goes to the row that it is under, as this one has one cell only. */
  onKey(event: KeyboardEvent): KeyOutcome {
    const gap = this.activeGap();
    if (gap === null || hasAnyModifier(event)) {
      return 'pass';
    }
    const isEnter = event.key === 'Enter';
    if (!isEnter && arrowDirection(event, this.port.isRtl()) !== 'out') {
      return 'pass';
    }
    event.preventDefault();
    if (!isEnter) {
      goToRow(this.port, gap.parentKey);
    } else if (!event.repeat) {
      this.port.loads.more(gap.contentKey);
    }
    return 'stop';
  }

  /** A click anywhere on the row asks for more; `true` when it did, so the row is not selected. */
  onClick(event: MouseEvent, cell: HTMLElement | null, pressed: HTMLElement | null): boolean {
    const isDrag = pressed !== null && pressed !== cell;
    if (!cell || isDrag || event.button !== 0) {
      return false;
    }
    const place = placeOf(Number(cell.dataset['row']), this.port.counts());
    const gap = place.section === 'data' ? this.gapAt(place.index) : null;
    if (gap === null) {
      return false;
    }
    this.port.loads.more(gap.contentKey);
    return true;
  }

  private activeGap(): GapItem<T> | null {
    const active = this.port.focus.active();
    const isOnData = active?.kind === 'cell' && active.place.section === 'data';
    return isOnData ? this.gapAt(active.place.index) : null;
  }

  private gapAt(index: number): GapItem<T> | null {
    const item = this.port.items()[index];
    return isGap(item) ? item : null;
  }
}
