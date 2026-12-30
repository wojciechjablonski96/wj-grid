import type { MoveUnit } from '../logic/column-moves';
import { type Span, listScroller, scrollerSpan } from '../logic/shown-height';
import type { RowHeights } from './list-places';

/** What a drag in the list of the columns reads from the page (#858): its rows and what scrolls. */
export class ListRows {
  /** `host`: the element of the list's component. */
  constructor(private readonly host: HTMLElement) {}

  /** The outermost list, which every place is measured from. */
  list(): HTMLElement {
    return this.host.querySelector<HTMLElement>('.list')!;
  }

  /** The row of a column, or the heading of the run that holds the group's origin column. */
  rowOf(unit: MoveUnit): HTMLElement | null {
    if (unit.kind === 'column') {
      return this.host.querySelector<HTMLElement>(`[data-row="${CSS.escape(unit.id)}"]`);
    }
    const runs = this.host.querySelectorAll(`[data-group-id="${CSS.escape(unit.groupId)}"]`);
    const origin = `[data-row="${CSS.escape(unit.originId)}"]`;
    const run = Array.from(runs).find((entry) => entry.querySelector(origin));
    return run?.querySelector<HTMLElement>(':scope > .group-row') ?? null;
  }

  /** The checkbox of the unit's row; the first of the list when the unit is gone. */
  boxNear(unit: MoveUnit): HTMLElement | null {
    return (this.rowOf(unit) ?? this.host).querySelector<HTMLElement>('.box');
  }

  heights(): RowHeights {
    const columns = new Map<string, number>();
    const groups = new Map<string, number>();
    for (const row of this.host.querySelectorAll<HTMLElement>('.row')) {
      const { height } = row.getBoundingClientRect();
      const id = row.dataset['row'];
      if (id === undefined) {
        groups.set(row.parentElement!.dataset['groupId']!, height);
      } else {
        columns.set(id, height);
      }
    }
    return { columns, groups };
  }

  /**
   * The rows but those of the unit, each by what it stands for: a column by its id, a heading by
   * its group and the columns under it. A heading over other columns is not taken for the one it was.
   */
  others(unitIds: ReadonlySet<string>): ReadonlyMap<string, HTMLElement> {
    const others = new Map<string, HTMLElement>();
    for (const row of this.host.querySelectorAll<HTMLElement>('.row')) {
      const id = row.dataset['row'];
      const ids = id === undefined ? columnsUnder(row.parentElement!) : [id];
      if (!ids.every((one) => unitIds.has(one))) {
        others.set(JSON.stringify([row.parentElement!.dataset['groupId'], ...ids]), row);
      }
    }
    return others;
  }

  /** What scrolls the list, or null. */
  scroller(): HTMLElement | null {
    return listScroller(this.list());
  }

  /** The part of the list in view, in the box of its scroller. */
  inView(box: Span): Span {
    const { top, bottom } = this.list().getBoundingClientRect();
    const start = Math.min(Math.max(top, box.top), bottom);
    return { top: start, bottom: Math.max(start, Math.min(bottom, box.bottom)) };
  }

  /** The box of what scrolls the list, as far as it is in view. */
  boxOf(scroller: HTMLElement | null): Span {
    return scrollerSpan(scroller, this.host.ownerDocument);
  }

  /** The root font size, in px. */
  rootFontSize(): number {
    const root = this.host.ownerDocument.documentElement;
    return Number.parseFloat(getComputedStyle(root).fontSize) || 16;
  }
}

/** The ids of the columns in a run, in one order for the same columns. */
function columnsUnder(run: HTMLElement): string[] {
  const rows = run.querySelectorAll<HTMLElement>('[data-row]');
  return Array.from(rows, (row) => row.dataset['row']!).sort((a, b) => a.localeCompare(b));
}
