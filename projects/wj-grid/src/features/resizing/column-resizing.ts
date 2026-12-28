import { DestroyRef, afterNextRender, computed, effect, isDevMode } from '@angular/core';
import { GestureOwnerBase } from '../../core/contracts/gesture-owner';
import type { KeyOutcome } from '../../core/contracts/key-handler';
import type {
  MenuContributor,
  MenuFragment,
  MenuItem,
} from '../../core/contracts/menu-contributor';
import { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import { focusedFrom } from '../../core/logic/shadow-root';
import type { WjGridColumn } from '../../core/angular/wj-grid-column';
import type { ResizingPort } from '../../core/contracts/resizing-port';
import { HandleDrag } from './handle-drag';
import { ResizeSubject, changedWidths, subjectWidth } from './resize-subject';
import { ModeOutcome, ResizeMode } from './resize-mode';
import { AnnounceTiming, ResizeWidths } from './resize-widths';
import { WidthItemId, groupWidthMenuItems, widthMenuItems } from './width-menu-items';

/**
 * Column resizing: dragging a header edge, the double-click fit, keyboard resize mode
 * (Ctrl+Enter), and the resets the header menu offers. The grid's one resizing owner: the press
 * lives in `HandleDrag`, resize mode in `ResizeMode`; this class holds the hand-offs between
 * them, the write and the finish. Every member asks the press first, then the mode.
 */
export class ColumnResizing<T> extends GestureOwnerBase implements MenuContributor<T> {
  private readonly widths: ResizeWidths<T>;

  private readonly mode: ResizeMode<T>;

  private readonly drag: HandleDrag<T>;

  /**
   * The ids of the columns the resize under way changes, which a fit measures: the press's, else
   * resize mode's, which still holds them when a double-click fits (#267, D4).
   */
  readonly fitSubjectIds = computed<readonly string[]>(
    () => (this.drag.subject() ?? this.mode.subject())?.children.map((child) => child.id) ?? [],
  );

  constructor(private readonly port: ResizingPort<T>) {
    super();
    this.widths = new ResizeWidths(port);
    this.mode = new ResizeMode(port, this.widths);
    this.drag = new HandleDrag(port, this.widths, {
      commit: (subject, widths) => this.commit(subject, widths),
      finish: () => this.finishResize(),
      clicked: (subject) => this.handOverToMode(subject),
    });
    if (isDevMode()) {
      effect(
        () => {
          if (this.drag.isPressing() && this.mode.isOn()) {
            console.warn('wj-grid: a resize press and resize mode are on at once');
          }
        },
        { injector: port.injector },
      );
    }
  }

  isActive(): boolean {
    return this.drag.isPressing() || this.mode.isOn();
  }

  /** The resized column, or the first column of the resized group fragment. */
  columnId(): string | null {
    const target = (this.drag.subject() ?? this.mode.subject())?.target;
    if (!target) {
      return null;
    }
    return target.kind === 'column' ? target.columnId : target.originColumnId;
  }

  /**
   * Without a gesture, Ctrl+Enter (Cmd+Enter) on a resizable header or group cell enters resize
   * mode. A
   * press and resize mode take every key: during a press Escape cancels a drag and
   * every other key waits; resize mode goes through the key table.
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    if (this.drag.isPressing()) {
      return this.drag.onKey(event);
    }
    if (this.mode.isOn()) {
      this.runModeOutcome(this.mode.onKey(event));
      return 'stop';
    }
    return this.mode.onShortcut(event);
  }

  /**
   * `commit` keeps what the gesture shows, as a release or a confirm would; `cancel` drops it
   * silently. Neither enters resize mode.
   */
  end(how: 'commit' | 'cancel'): void {
    if (this.drag.isPressing()) {
      this.drag.end(how);
    } else if (how === 'commit') {
      this.confirmResize();
    } else {
      this.finishResize();
    }
  }

  /**
   * A press in resize mode, off the handles: a primary press in the header row places
   * the edge there and confirms; any other press confirms. A press on a handle is the handle's
   * own (`onHandlePointerDown`). Returns whether the edge was placed.
   */
  override onPointerDownElsewhere(event: PointerEvent): boolean {
    if (!this.mode.isOn() || (event.target as Element).closest('.resize-handle')) {
      return false;
    }
    const placed = this.mode.placeEdge(event);
    this.confirmResize();
    return placed;
  }

  /** A drag resizes the header row on every frame: nothing needs a new measure then. */
  override onHostResize(): boolean {
    return !this.drag.isDragging();
  }

  /** Focus left the header in resize mode: the width shown is kept. */
  override onFocusLeft(focused: Element | null): void {
    if (this.mode.isFocusOutside(focused)) {
      this.confirmResize();
    }
  }

  /** No tooltip while a width draft is shown: it would cover the edge. */
  override suppressesTooltip(): boolean {
    return this.port.columnModel.draft() !== null;
  }

  /** A press on a resize handle: Pressed, then Dragging past the threshold, until it ends. */
  onHandlePointerDown(event: PointerEvent, columnId: string): void {
    if (!this.drag.accepts(event)) {
      return;
    }
    const column = this.widths.columnOf(columnId);
    if (!column) {
      return;
    }
    const endedOtherGesture = this.settleBeforePress();
    if (endedOtherGesture) {
      return;
    }
    this.drag.start(event, this.widths.currentSubject(column));
  }

  /** A press on a group cell's handle: the fragment's resizable columns share the width (#448). */
  onGroupHandlePointerDown(event: PointerEvent, key: string): void {
    if (!this.drag.accepts(event) || this.settleBeforePress()) {
      return;
    }
    const subject = this.widths.groupSubject(key);
    if (subject) {
      this.drag.start(event, subject);
    }
  }

  /**
   * A double-click on a handle fits the column and confirms. Its clicks entered
   * resize mode, and the second confirmed the first: the entry announcement is dropped, so only
   * the fit is announced. Ignored when either press dragged.
   */
  onHandleDblClick(columnId: string): void {
    const column = this.widths.columnOf(columnId);
    if (!column || this.drag.isPressing() || !this.drag.canFitOnDoubleClick()) {
      return;
    }
    const subject = this.mode.subject();
    const inMode = subject?.target.kind === 'column' && subject.target.columnId === columnId;
    this.fit(inMode ? subject : this.widths.currentSubject(column), 'now');
  }

  /** A double-click on a group cell's handle fits each resizable column of the fragment (D7). */
  onGroupHandleDblClick(key: string): void {
    if (this.drag.isPressing() || !this.drag.canFitOnDoubleClick()) {
      return;
    }
    const subject = this.widths.groupSubject(key);
    if (subject) {
      this.fit(subject, 'now');
    }
  }

  /** Enters resize mode on a column or a group fragment, from the subject's widths. */
  enterResizeMode(subject: ResizeSubject, announce: AnnounceTiming): void {
    this.mode.enter(subject, announce);
  }

  /** Ends resize mode, writing the shown width if it changed. */
  confirmResize(): void {
    this.runModeOutcome(this.mode.confirm());
  }

  /**
   * Fits a column, or each resizable column of a group fragment, and writes the widths that
   * differ from the subject's (the same widths as End in resize mode). Ends any gesture.
   */
  fit(subject: ResizeSubject, announce: AnnounceTiming): void {
    const widths = this.widths.fitWidths(subject);
    if (widths === null) {
      return;
    }
    this.write(subject, widths);
    this.finishResize();
    const width = subjectWidth(subject, widths);
    this.widths.say(
      () => this.port.intl.texts().widthFitted(subject.header, this.widths.share(width)),
      announce,
    );
  }

  /** Removes a column's entry, so it goes back to its declared sizing. */
  resetWidth(column: WjGridResolvedColumn<T>, announce: AnnounceTiming = 'now'): void {
    this.reset(this.widths.currentSubject(column), announce);
  }

  /**
   * Removes the entries of the subject's columns in one write (D8), so they go back to their
   * declared sizing, and announces the column or the group.
   */
  reset(subject: ResizeSubject, announce: AnnounceTiming = 'now'): void {
    this.port.columnModel.resetWidths(subject.children.map((child) => child.id));
    this.finishResize();
    this.widths.say(() => this.port.intl.texts().widthReset(subject.header), announce);
  }

  /**
   * Removes the entries of every declared resizable column, hidden ones included, in one write;
   * entries of other ids stay, as the app may keep them for later.
   */
  resetAllWidths(): void {
    this.port.columnModel.resetAllWidths();
    this.finishResize();
    this.widths.say(() => this.port.intl.texts().widthsReset, 'after-focus-move');
  }

  offersItems(column: WjGridColumn<T>): boolean {
    return !!column.resizable;
  }

  /** Resize, Fit, Reset width and Reset all widths. */
  menuItems(column: WjGridResolvedColumn<T>): readonly MenuItem[] {
    return widthMenuItems(
      column.source,
      this.port.columns(),
      this.port.columnModel.widths(),
      this.port.intl.texts(),
    );
  }

  /** The width items, announced after focus is back on the header. */
  runMenuItem(columnId: string, id: string): void {
    const column = this.widths.columnOf(columnId);
    if (!column) {
      return;
    }
    switch (id as WidthItemId) {
      case 'resize':
        this.enterResizeMode(this.widths.currentSubject(column), 'now');
        break;
      case 'fit':
        this.fit(this.widths.currentSubject(column), 'after-focus-move');
        break;
      case 'reset-width':
        this.resetWidth(column, 'after-focus-move');
        break;
      case 'reset-all-widths':
        this.resetAllWidths();
        break;
    }
  }

  /** A group cell has width items when its fragment spans a resizable column (#449, D3). */
  offersGroupItems(fragment: MenuFragment<T>): boolean {
    return fragment.columns.some((column) => column.source.resizable);
  }

  /** Resize, Fit, Reset widths and Reset all widths, on the fragment. */
  groupMenuItems(fragment: MenuFragment<T>): readonly MenuItem[] {
    return groupWidthMenuItems(
      fragment.columns.map((column) => column.source),
      this.port.columns(),
      this.port.columnModel.widths(),
      this.port.intl.texts(),
    );
  }

  /**
   * The width items on the fragment's resizable columns, read now (#448, D4); focus is back on
   * the group cell.
   */
  runGroupMenuItem(fragment: MenuFragment<T>, id: string): void {
    if ((id as WidthItemId) === 'reset-all-widths') {
      this.resetAllWidths();
      return;
    }
    const subject = this.widths.groupSubject(fragment.target.key);
    if (!subject) {
      return;
    }
    switch (id as WidthItemId) {
      case 'resize':
        this.enterResizeMode(subject, 'now');
        break;
      case 'fit':
        this.fit(subject, 'after-focus-move');
        break;
      case 'reset-widths':
        this.reset(subject, 'after-focus-move');
        break;
    }
  }

  /**
   * Leaves resize mode and shows `widths` again. A press is left alone: every press path clears
   * its own press.
   */
  finishResize(): void {
    this.port.announcer.cancel();
    this.mode.leave();
    this.port.gate.clear();
    this.port.columnModel.clearDraft();
    if (this.port.injector.get(DestroyRef).destroyed) {
      // The grid is being destroyed (a gesture cancelled on destroy): nothing renders again.
      return;
    }
    // The tooltip was held back during the gesture: offer it again on the focused header.
    afterNextRender(
      () => {
        const focused = focusedFrom(this.port.host);
        const cell = this.port.focus.holds() ? this.port.ownCell(focused) : null;
        const target = cell === focused ? this.port.cellTooltip.tooltipTarget(cell) : null;
        if (target && !this.port.columnModel.draft()) {
          this.port.cellTooltip.showTooltip(target, 'focus');
        }
      },
      { injector: this.port.injector },
    );
  }

  /**
   * A click on a handle: resize mode, on the header or group cell that now holds focus. The mode
   * first, so the focus move does not open the tooltip. The press is still set and is cleared
   * after this returns, so no reader sees the grid idle in between.
   */
  private handOverToMode(subject: ResizeSubject): void {
    const { target } = subject;
    if (target.kind === 'column') {
      const index = this.port.columnModel
        .resolved()
        .findIndex((column) => column.id === target.columnId);
      if (index < 0) {
        return;
      }
      this.enterResizeMode(subject, 'after-focus-move');
      this.port.focus.activate({ row: 0, column: index });
    } else {
      this.enterResizeMode(subject, 'after-focus-move');
      this.port.focus.activateGroup(target.groupId, target.originColumnId);
    }
    this.widths.cellOf(target)?.focus({ preventScroll: true });
  }

  /**
   * Whether a press on a handle ended another gesture (move mode), which is all it does. A press in
   * resize mode confirms the mode first, and goes on; the host's own pointerdown, which runs after
   * this one, leaves handles alone.
   */
  private settleBeforePress(): boolean {
    if (this.port.gestures.busy() && !this.isActive()) {
      this.port.gestures.endGesture('commit');
      return true;
    }
    if (this.mode.isOn()) {
      this.confirmResize();
    }
    return false;
  }

  /**
   * Writes a finished resize to `widths`, once, and announces it; when no width changed it
   * writes and announces nothing.
   */
  private commit(subject: ResizeSubject, widths: Readonly<Record<string, number>>): void {
    if (this.write(subject, widths)) {
      const width = subjectWidth(subject, widths);
      this.port.announcer.announce(
        this.port.intl.texts().widthSet(subject.header, this.widths.share(width)),
      );
    }
    this.finishResize();
  }

  /** Writes the widths that changed, in one write (D5). Returns whether there were any. */
  private write(subject: ResizeSubject, widths: Readonly<Record<string, number>>): boolean {
    const changed = changedWidths(subject, widths);
    if (Object.keys(changed).length === 0) {
      return false;
    }
    this.port.columnModel.resizeMany(changed);
    return true;
  }

  /** What resize mode asked for after a key, a confirm or a press. */
  private runModeOutcome(outcome: ModeOutcome): void {
    switch (outcome.kind) {
      case 'none':
        break;
      case 'finish':
        this.finishResize();
        break;
      case 'commit':
        this.commit(outcome.subject, outcome.widths);
        break;
      case 'reset':
        this.reset(outcome.subject);
        break;
    }
  }
}
