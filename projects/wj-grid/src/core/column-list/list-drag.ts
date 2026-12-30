import { computed, signal } from '@angular/core';
import type { KeyOutcome } from '../contracts/key-handler';
import type { PointerDragPort } from '../contracts/pointer-drag-port';
import {
  EDGE_SCROLL_ZONE,
  type MoveTarget,
  edgeScrollStep,
  sameTarget,
} from '../logic/column-order';
import type { MoveUnit } from '../logic/column-moves';
import { focusedFrom } from '../logic/shadow-root';
import type { Span } from '../logic/shown-height';
import { swallowNextClick } from '../logic/swallow-click';
import { PointerDrag } from '../services/pointer-drag';
import type { ColumnListDrag, ListPlace } from './column-list-drag';
import { ListDragKeys } from './list-drag-keys';
import { ListGlide } from './list-glide';
import { type MeasuredPlace, columnsOf, leadOf, measurePlaces, nearestPlace } from './list-places';
import type { ListRows } from './list-rows';

/** What a drag in the list needs of its component. */
export interface ListDragPort {
  readonly host: HTMLElement;
  readonly rows: ListRows;
  /** Who says where a unit can go, and moves it. */
  owner(): ColumnListDrag | null;
  afterRender(callback: () => void): void;
  /** The drag starts, or is over. */
  tell(isDragging: boolean): void;
  /** Draws the copy with its top here, in px from the top of the list. */
  placeCopy(top: number): void;
}

/** The copy of the pressed row: its name, and its size and start in rem. */
export interface ListCopy {
  readonly name: string;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

/** What is kept from the press: everything else is read again at each frame. */
interface Held {
  readonly unit: MoveUnit;
  readonly copy: ListCopy;
  /** The height of the pressed row, in px. */
  readonly height: number;
  /** How far the pointer is from the top of the row, in px. */
  readonly grip: number;
  /** Where on the screen the press was. */
  readonly y: number;
}

/** Where the pointer has the unit. */
interface ListTarget {
  readonly place: MeasuredPlace;
  /** In px from the top of the list. */
  readonly copyTop: number;
  /** The height of the list in its tallest place, which it has all along (D6). */
  readonly listHeight: number;
}

const NO_IDS: ReadonlySet<string> = new Set();

/**
 * The drag of a row in the list of the columns (#858): what is under the pointer, the place shown,
 * the scroll, and how it ends. Its owner hears only the end.
 */
export class ListDrag extends PointerDrag<ListTarget, PointerDragPort> {
  protected readonly outcomeWhenLost = 'cancel';

  /** From the last press, also once its drag is over. */
  private readonly held = signal<Held | null>(null);
  private readonly target = signal<MoveTarget | null>(null);

  private readonly places = computed<readonly ListPlace[]>(() => {
    const held = this.held();
    return held ? (this.list.owner()?.placesOf(held.unit) ?? []) : [];
  });
  private readonly ownPlace = computed(() => this.places().find(({ target }) => target === null));
  /** The columns of the unit. */
  readonly unitIds = computed(() => {
    const held = this.held();
    const own = this.ownPlace();
    return held && own ? columnsOf(held.unit, own.tree) : NO_IDS;
  });

  /** The place shown; the own one when the app took away the one that was. Null without a drag. */
  readonly shown = computed<ListPlace | null>(() => {
    if (!this.dragging()) {
      return null;
    }
    const target = this.target();
    return (
      this.places().find((place) => sameTarget(place.target, target)) ?? this.ownPlace() ?? null
    );
  });
  readonly copy = computed(() => (this.dragging() ? (this.held()?.copy ?? null) : null));

  private copyTop = 0;
  private hadFocus = false;
  private readonly glide: ListGlide;
  private readonly keys: ListDragKeys;
  /** The scrollers found, with the `overflow-anchor` they had: they may be the app's. */
  private readonly anchors = new Map<HTMLElement, string>();

  constructor(private readonly list: ListDragPort) {
    const { host } = list;
    super({
      host,
      gestures: { busy: signal(false).asReadonly() },
      gate: { swallowNext: () => swallowNextClick(host.ownerDocument) },
      cellTooltip: { hideTooltip: () => undefined },
    });
    this.glide = new ListGlide(list.rows, (callback) => list.afterRender(callback));
    this.keys = new ListDragKeys(host.ownerDocument, (event) => this.onKey(event));
  }

  /** A press on the handle of `unit`. */
  pressOn(event: PointerEvent, unit: MoveUnit, name: string): void {
    const row = this.list.rows.rowOf(unit);
    // A mouse is a first pointer too, while a finger drags.
    if (!row || this.dragging() || !this.isMainPress(event)) {
      return;
    }
    const { top, left, width, height } = row.getBoundingClientRect();
    const rem = this.list.rows.rootFontSize();
    const list = this.list.rows.list();
    const start = left - list.getBoundingClientRect().left + list.offsetLeft;
    this.held.set({
      unit,
      copy: { name, left: start / rem, width: width / rem, height: height / rem },
      height,
      grip: event.clientY - top,
      y: event.clientY,
    });
    this.target.set(null);
    this.watch(event);
  }

  /** Escape lets the others glide back; every other cancel does not. */
  override onKey(event: KeyboardEvent): KeyOutcome {
    if (event.key !== 'Escape') {
      return super.onKey(event);
    }
    this.glide.run(this.unitIds(), () => super.onKey(event));
    return 'stop';
  }

  override destroy(): void {
    super.destroy();
    this.keys.release();
    this.glide.cancel();
  }

  protected isValid(): boolean {
    return this.places().length > 0;
  }

  protected targetAt(_x: number, y: number): ListTarget | null {
    const { grip, height } = this.held()!;
    const { rows } = this.list;
    const measured = this.measure();
    if (!measured) {
      return null;
    }
    const listTop = rows.list().getBoundingClientRect().top;
    const view = rows.inView(rows.boxOf(rows.scroller()));
    const top = Math.max(view.top, Math.min(y - grip, view.bottom - height));
    const copyTop = top - listTop;
    return {
      place: nearestPlace(measured.places, copyTop - measured.lead),
      copyTop,
      listHeight: Math.max(...measured.places.map((place) => place.listHeight)),
    };
  }

  /** Near an edge of the box, on the side the pointer went to, while a place is out of view. */
  protected scrollAt(_x: number, y: number, elapsedMs: number): void {
    const { rows } = this.list;
    const scroller = rows.scroller();
    if (!scroller) {
      return;
    }
    this.holdAnchor(scroller);
    const box = rows.boxOf(scroller);
    const view = rows.inView(box);
    const zone = Math.min(EDGE_SCROLL_ZONE * rows.rootFontSize(), (view.bottom - view.top) / 3);
    const step = edgeScrollStep(y, box.top, box.bottom, zone, elapsedMs);
    const isAwayFromPress = (y - this.held()!.y) * step > 0;
    const measured = isAwayFromPress ? this.measure() : null;
    if (measured) {
      scroller.scrollTop += this.limited(step, measured, box);
    }
  }

  protected isDragTo(): boolean {
    return true;
  }

  protected begin(): void {
    const { host } = this.list;
    this.hadFocus = host.contains(focusedFrom(host));
    this.keys.hold();
    // Before the list gets its height, which would move a dialog in the middle of the page.
    this.list.tell(true);
    // The copy is there after the render; from then on each frame moves it.
    this.list.afterRender(() => this.list.placeCopy(this.copyTop));
  }

  protected follow({ place, copyTop, listHeight }: ListTarget): void {
    this.list.rows.list().style.minBlockSize = `${listHeight}px`;
    if (!sameTarget(place.target, this.target())) {
      this.glide.run(this.unitIds(), () => this.target.set(place.target));
    }
    this.copyTop = copyTop;
    this.list.placeCopy(copyTop);
  }

  protected finish(how: 'commit' | 'cancel'): void {
    // The app may have removed the unit since the last frame.
    if (!this.isValid()) {
      this.abandon();
      return;
    }
    if (how === 'cancel') {
      this.glide.cancel();
    }
    this.list.tell(false);
    const { unit } = this.held()!;
    const target = how === 'commit' ? this.target() : null;
    if (target !== null || this.hadFocus) {
      // Already now: what is said about the move is said where the focus is.
      this.focusUnit();
      this.list.afterRender(() => this.focusUnit());
    }
    this.list.owner()!.drop(unit, target);
  }

  protected abandon(): void {
    this.glide.cancel();
    this.list.tell(false);
    if (this.hadFocus) {
      this.list.afterRender(() => this.focusUnit());
    }
  }

  /** Every end of a press comes here, the destruction of the list too: all is given back. */
  protected override stop(): void {
    const wasDragging = this.dragging();
    super.stop();
    if (!wasDragging) {
      return;
    }
    this.keys.letGo();
    this.list.rows.list().style.minBlockSize = '';
    this.anchors.forEach((anchor, scroller) => (scroller.style.overflowAnchor = anchor));
    this.anchors.clear();
  }

  /** The places in px, and how far under the unit's start the pressed row is. */
  private measure(): { places: readonly MeasuredPlace[]; lead: number } | null {
    const own = this.ownPlace();
    const heights = this.list.rows.heights();
    const places = measurePlaces(this.places(), this.unitIds(), heights);
    if (!own || !places) {
      return null;
    }
    return { places, lead: leadOf(own, this.unitIds(), this.held()!.unit, heights) };
  }

  /** `step`, or less: not past the first place, nor past the copy held at the last one. */
  private limited(
    step: number,
    { places, lead }: { places: readonly MeasuredPlace[]; lead: number },
    box: Span,
  ): number {
    const listTop = this.list.rows.list().getBoundingClientRect().top;
    if (step < 0) {
      return Math.min(0, Math.max(step, listTop + places[0].start - box.top));
    }
    const { start, end } = places[places.length - 1];
    const bottom = Math.max(end, start + lead + this.held()!.height);
    return Math.max(0, Math.min(step, listTop + bottom - box.bottom));
  }

  /** The browser would correct the scroll as rows cross the edge of the box. */
  private holdAnchor(scroller: HTMLElement): void {
    if (!this.anchors.has(scroller)) {
      this.anchors.set(scroller, scroller.style.overflowAnchor);
      scroller.style.overflowAnchor = 'none';
    }
  }

  private focusUnit(): void {
    this.list.rows.boxNear(this.held()!.unit)?.focus({ preventScroll: true });
  }
}
