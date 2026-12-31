import { computed, signal } from '@angular/core';
import type { ColumnDragPort } from '../../core/contracts/column-drag-port';
import { DRAG_THRESHOLD, GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import {
  PointerFollower,
  capturePointer,
  followPointer,
  releasePointer,
} from '../../core/logic/capture-pointer';
import { MoveUnit, Placement, nearestPlacement, originOf } from '../../core/logic/column-moves';
import { EDGE_SCROLL_ZONE, edgeScrollStep } from '../../core/logic/column-order';
import { ColumnGlide } from './column-glide';
import { ColumnLift } from './column-lift';
import type { ColumnPress, StartedDrag } from './column-press';
import { DragConditions, hasSameConditions } from './drag-conditions';
import { DragGeometry, NO_PICTURE, isSamePicture } from './drag-geometry';

/** No drag: one set, so that the signal does not change without one. */
const NO_COLUMNS: ReadonlySet<string> = new Set();

/**
 * Moving a column by dragging its header with the mouse: the threshold, the preview of its place,
 * edge scroll and every way a drag is cancelled (#857). With pinned columns a drag stays inside
 * the column's pin side, and the edge scroll starts at the inner edges of the stuck areas.
 */
export class ColumnDrag<T> extends GestureOwnerBase {
  private readonly draggedIds = signal(NO_COLUMNS);
  private readonly shownPicture = signal(NO_PICTURE, { equal: isSamePicture });

  /** The mouse press on a header under way. Mutated in place, so `placements` is not made again. */
  private readonly press = signal<ColumnPress | null>(null);

  /**
   * The places the pressed unit can go now. The preview changes nothing it reads, so it is made
   * again only when the app changes the columns.
   */
  private readonly placements = computed<readonly Placement[]>(() => {
    const press = this.press();
    return press ? this.port.columnModel.legalPlacements(press.unit) : [];
  });

  private readonly follower: PointerFollower = {
    onMove: (event) => this.onColumnMove(event),
    onUp: (event) => this.onColumnUp(event),
    onCancel: (event) => this.onColumnCancel(event),
  };

  private readonly geometry: DragGeometry<T>;
  private readonly lift: ColumnLift<T>;
  private readonly glide: ColumnGlide<T>;

  /** The shown ids that a drag under way moves; empty outside a drag. */
  readonly unitIds = this.draggedIds.asReadonly();

  /** The columns whose cells are seen away from their place, so that the grid draws them (#947). */
  readonly liftedIds = computed(() =>
    this.isDragging() ? this.unitIds() : this.glide.settlingIds(),
  );

  readonly isDragging = computed(() => this.unitIds().size > 0);

  /** Where the unit and the slot of the drag are; it changes at each frame. */
  readonly picture = this.shownPicture.asReadonly();

  constructor(private readonly port: ColumnDragPort<T>) {
    super();
    this.geometry = new DragGeometry(port);
    this.lift = new ColumnLift(port);
    this.glide = new ColumnGlide(port, this.geometry, this.lift);
  }

  /**
   * After a render: the cells it left in the grid are the ones that follow the pointer (#947, D2).
   */
  showLifted(): void {
    const press = this.press();
    if (press?.drag) {
      this.placeLifted(press.drag, press.lastX);
    }
  }

  isActive(): boolean {
    return this.press() !== null;
  }

  columnId(): string | null {
    return this.press()?.columnId ?? null;
  }

  /**
   * A mouse is down on a header: Escape ends the press or cancels its drag, every other key waits.
   * The press given up with Escape does not sort.
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    const press = this.press();
    event.preventDefault();
    if (event.key === 'Escape' && press) {
      if (press.drag) {
        this.glide.settle(press.drag, () => this.cancelDrag());
      } else {
        this.endPress();
      }
      this.port.gate.swallowNext();
    }
    return 'stop';
  }

  /** `commit` drops a drag where the pointer is, as a release would; `cancel` drops nothing. */
  end(how: 'commit' | 'cancel'): void {
    const press = this.press();
    if (!press) {
      return;
    }
    if (how === 'commit') {
      this.drop(press);
    } else {
      this.glide.cancel();
      this.endPress();
    }
  }

  /** A press that is not yet a drag becomes something else, such as a menu (#278). */
  giveUpPress(): void {
    if (!this.press()?.drag) {
      this.endPress();
    }
  }

  /** No tooltip while a column drag is shown. */
  override suppressesTooltip(): boolean {
    return this.isDragging();
  }

  /**
   * Starts a press that can drag a column or a group: a primary mouse press on a header or a
   * group cell, outside its no-sort parts (the collapse toggle), with `reorderColumns` and no
   * other gesture. Touch and pen move columns through move mode and the chooser. Returns whether
   * it started.
   */
  startColumnPress(event: PointerEvent, cell: HTMLElement): boolean {
    if (!this.canStartPress(event, cell)) {
      return false;
    }
    const unit = this.unitPressed(cell);
    if (!unit) {
      return false;
    }
    capturePointer(cell, event.pointerId);
    this.press.set({
      unit,
      columnId: originOf(unit),
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      header: cell,
      detach: followPointer(cell, this.follower),
      drag: null,
    });
    return true;
  }

  /**
   * What a press on `cell` moves: the column of a header, or the group of a group cell from its
   * first shown column (#447, D9); null for any other cell.
   */
  private unitPressed(cell: HTMLElement): MoveUnit | null {
    const resolved = this.port.columnModel.resolved();
    if (cell.dataset['row'] === '0') {
      const column = resolved[Number(cell.dataset['col'])];
      return column ? { kind: 'column', id: column.id } : null;
    }
    const key = cell.dataset['wjGridGroup'];
    const group = this.port.columnModel
      .headerPlan()
      .groupRows.flat()
      .find((item) => item.kind === 'group' && item.key === key);
    const origin = group && resolved[group.firstColumn];
    return group?.kind === 'group' && origin
      ? { kind: 'group', groupId: group.groupId, originId: origin.id }
      : null;
  }

  /**
   * A main-button mouse press on a header or a group cell, outside its controls and resize
   * handle, while the grid reorders columns and no other gesture runs.
   */
  private canStartPress(event: PointerEvent, cell: HTMLElement): boolean {
    return (
      event.pointerType === 'mouse' &&
      event.button === 0 &&
      event.isPrimary &&
      this.port.reorderColumns() &&
      !this.port.gestures.busy() &&
      (cell.dataset['row'] === '0' || cell.dataset['wjGridGroup'] !== undefined) &&
      !(event.target as Element).closest('[data-wj-grid-no-sort], .resize-handle')
    );
  }

  /** Past the threshold on x the press drags. */
  private onColumnMove(event: PointerEvent): void {
    const press = this.pressOf(event);
    if (!press) {
      return;
    }
    press.lastX = event.clientX;
    if (!press.drag && Math.abs(event.clientX - press.startX) >= DRAG_THRESHOLD) {
      this.startDrag(press);
    }
  }

  /** A release: a drag drops where the pointer is; a press without one lets its click sort. */
  private onColumnUp(event: PointerEvent): void {
    const press = this.pressOf(event);
    if (press) {
      press.lastX = event.clientX;
      this.drop(press);
    }
  }

  /** The pointer or the pressed element was taken away: a drag ends without a write. */
  private onColumnCancel(event: PointerEvent): void {
    const press = this.pressOf(event);
    if (press?.drag) {
      this.glide.cancel();
      this.cancelDrag();
    } else if (press) {
      this.endPress();
    }
  }

  /** The press under way, when `event` is of its pointer. */
  private pressOf(event: PointerEvent): ColumnPress | null {
    const press = this.press();
    return press?.pointerId === event.pointerId ? press : null;
  }

  /**
   * The grid takes the pointer over: a render moves or replaces the pressed cell, which would lose
   * it (#857, D6). Then one frame loop scrolls and shows the place.
   */
  private startDrag(press: ColumnPress): void {
    // The headers are measured where they stay.
    this.glide.cancel();
    const drag = this.measure(press);
    if (!drag) {
      this.endPress();
      return;
    }
    const { host, cellTooltip } = this.port;
    press.drag = drag;
    press.detach();
    capturePointer(host, press.pointerId);
    press.detach = followPointer(host, this.follower);
    cellTooltip.hideTooltip();
    this.draggedIds.set(drag.unitIds);
    this.showPlace(press, drag);
    this.requestFrame(press, drag);
  }

  /** What the drag keeps of its start; null when the unit left its place during the press. */
  private measure(press: ColumnPress): StartedDrag | null {
    const { columnModel } = this.port;
    const conditions = this.conditions();
    const placement = conditions.placements.find(({ target }) => target === null);
    const row = press.header.closest<HTMLElement>('.row');
    if (!placement || !row) {
      return null;
    }
    const unitIds = columnModel.shownIdsOf(press.unit);
    const isStuck = columnModel.pinLayout().side.has(press.columnId);
    const bounds = this.geometry.headerBounds(press.columnId, isStuck);
    const headers = bounds.filter(({ id }) => unitIds.has(id));
    const left = Math.min(...headers.map((header) => header.left));
    const right = Math.max(...headers.map((header) => header.right));
    return {
      frame: 0,
      lastTime: performance.now(),
      placement,
      conditions,
      unitIds,
      bounds,
      isStuck,
      row,
      contentWidth: this.port.host.scrollWidth,
      unitWidth: right - left,
      grabX: this.geometry.contentX(press.startX, isStuck) - left,
    };
  }

  private conditions(): DragConditions {
    const { host, rootFontSize, columnModel } = this.port;
    const sides = columnModel.chosenSides();
    const widths = columnModel.solvedWidths();
    const columns = columnModel
      .resolved()
      .map(
        ({ id }, position) =>
          [id, { side: sides.get(id) ?? 'none', width: widths[position] }] as const,
      );
    return {
      innerWidth: host.clientWidth,
      rootFontSize: rootFontSize(),
      placements: this.placements(),
      columns: new Map(columns),
    };
  }

  private requestFrame(press: ColumnPress, drag: StartedDrag): void {
    drag.frame = requestAnimationFrame((time) => this.dragFrame(press, drag, time));
  }

  private dragFrame(press: ColumnPress, drag: StartedDrag, time: number): void {
    if (!hasSameConditions(drag.conditions, this.conditions())) {
      this.glide.cancel();
      this.cancelDrag();
      return;
    }
    this.scrollAtEdge(press.lastX, drag, time);
    this.showPlace(press, drag);
    this.requestFrame(press, drag);
  }

  /**
   * Near an inner edge the grid scrolls, by the time since the last frame. A stuck side never
   * scrolls the grid.
   */
  private scrollAtEdge(clientX: number, drag: StartedDrag, time: number): void {
    const elapsed = Math.max(0, time - drag.lastTime);
    drag.lastTime = time;
    if (drag.isStuck) {
      return;
    }
    const { left, right } = this.geometry.scrollingBox();
    const zone = EDGE_SCROLL_ZONE * this.port.rootFontSize();
    const step = edgeScrollStep(clientX, left, right, zone, elapsed);
    if (step !== 0) {
      this.port.host.scrollLeft += step;
      // The render that follows the scroll comes after the paint: the unit would trail by a step.
      this.placeLifted(drag, clientX);
    }
  }

  private placeLifted(drag: StartedDrag, clientX: number): void {
    this.lift.place(drag, this.geometry.heldAt(drag, clientX));
  }

  /** Shows the unit at the place nearest the pointer; the columns render only when it is new. */
  private showPlace(press: ColumnPress, drag: StartedDrag): void {
    const placement = this.placeAt(press.lastX, drag);
    if (placement !== drag.placement) {
      drag.placement = placement;
      const preview = { by: 'drag', unit: press.unit, target: placement.target } as const;
      this.glide.run(drag, () => this.port.columnModel.previewMove(preview));
    }
    this.shownPicture.set(this.geometry.pictureOf(drag, press.lastX));
  }

  /**
   * The legal place nearest a pointer at viewport x `clientX`, on the measures of the start: on
   * those of now a narrow and a wide column would swap back and forth (#857, D2).
   */
  private placeAt(clientX: number, drag: StartedDrag): Placement {
    const x = this.geometry.contentX(clientX, drag.isStuck);
    const { placements } = drag.conditions;
    return nearestPlacement(placements, drag.bounds, x, this.port.isRtl()) ?? drag.placement;
  }

  /** Ends the press. A drag writes the order once, unless the unit is back at its own place. */
  private drop(press: ColumnPress): void {
    const { drag, unit } = press;
    if (!drag) {
      this.endPress();
      return;
    }
    if (!hasSameConditions(drag.conditions, this.conditions())) {
      this.glide.cancel();
      this.cancelDrag();
      return;
    }
    const { target } = this.placeAt(press.lastX, drag);
    this.glide.settle(drag, () => {
      this.endPress();
      if (target) {
        this.moveTo(unit, target);
      }
    });
  }

  private moveTo(unit: MoveUnit, target: NonNullable<Placement['target']>): void {
    const { columnModel, announcer, moving } = this.port;
    columnModel.move([...columnModel.orderWith(unit, target)]);
    announcer.announce(moving.unitText('moved', unit));
  }

  /** Ends a drag without a write and says where the unit stays, if it is still there. */
  private cancelDrag(): void {
    const press = this.endPress();
    if (press && this.port.columnModel.shownIdsOf(press.unit).has(press.columnId)) {
      this.port.announcer.announce(this.port.moving.unitText('cancelled', press.unit));
    }
  }

  /**
   * Ends a press: its listeners, its pointer capture and, for a drag, its frame and all it shows.
   * After a drag the click that follows does not sort. Returns the press, or null when none was
   * under way.
   */
  private endPress(): ColumnPress | null {
    const press = this.press();
    if (!press) {
      return null;
    }
    this.press.set(null);
    press.detach();
    if (press.drag) {
      cancelAnimationFrame(press.drag.frame);
      this.draggedIds.set(NO_COLUMNS);
      this.port.columnModel.clearPreview();
      releasePointer(this.port.host, press.pointerId);
      this.port.gate.swallowNext();
    } else {
      releasePointer(press.header, press.pointerId);
    }
    return press;
  }
}
