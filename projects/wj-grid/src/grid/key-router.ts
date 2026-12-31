import type { KeyHandler } from '../core/contracts/key-handler';
import type { ActiveCell } from '../core/logic/grid-navigation';
import { isComposingKey } from '../core/logic/key-modifiers';

/** What {@link KeyRouter} reads and calls. */
export interface KeyRouterDeps {
  /** The cell or group cell an event target belongs to, if it is one of this grid's. */
  readonly ownFocusTarget: (target: EventTarget | null) => HTMLElement | null;
  /** The running gesture, which takes every key. */
  readonly gestures: { current(): KeyHandler | null };
  /** The active cell and interaction mode; also the last navigation handler. */
  readonly focus: KeyHandler & {
    active(): ActiveCell | null;
    onInteractionKey(event: KeyboardEvent, cell: HTMLElement): void;
  };
  /** The cell that is edited takes every key; else Enter, F2 and what writes start it (#279). */
  readonly editing: KeyHandler & {
    edited(): object | null;
    onFieldKey(event: KeyboardEvent): void;
  };
  /** Shift+F2 (#892); before editing, whose keys are for the same cell. */
  readonly notes: KeyHandler;
  readonly headerMenu: KeyHandler;
  /** Enter on the handle of a row (#289); before what takes Enter on a cell. */
  readonly rowMoving: KeyHandler;
  /** Enter, Left and Right on the label of a row of a tree (#286); before editing, which takes Enter. */
  readonly treeToggle: KeyHandler;
  /** Enter on the label of a row with a detail (#287); before editing too. */
  readonly rowDetailToggle: KeyHandler;
  /** Shift+F10 and ContextMenu on a data cell (#278). */
  readonly cellMenu: KeyHandler;
  readonly resizing: KeyHandler;
  /** Enter, Left and Right on a group row (#285); after editing, which passes on them. */
  readonly rowGrouping: KeyHandler;
  /** Enter and Left on the row for what is not loaded (#785, #885), which is no row of a group. */
  readonly gapRows: KeyHandler;
  /** Enter on a group cell (#264); before sorting, which takes Enter on a leaf header. */
  readonly collapsing: KeyHandler;
  readonly sorting: KeyHandler;
  /** Ctrl+D with a range (#276). */
  readonly cellFill: KeyHandler;
  /** Ctrl+Z and Ctrl+Y (#281). */
  readonly history: KeyHandler;
  /** Delete and Backspace (#281). */
  readonly cellClear: KeyHandler;
  /** A held Ctrl+V (#277). */
  readonly clipboard: KeyHandler;
  /** Enter on the number of a row (#883); after `rowGrouping`, which opens a group with it. */
  readonly rowMarks: KeyHandler;
  /** Shift with the keys that move, Ctrl+A and Escape (#276); it leaves the rows' keys to them. */
  readonly cellSelection: KeyHandler;
  /** Escape on a changed row (#281); after the marked cells, whose range Escape ends first. */
  readonly rowEditing: KeyHandler;
  /** Space, Shift+arrows and Ctrl+A (#275); before focus, which reserves them. */
  readonly selection: KeyHandler;
}

/**
 * Where a key pressed on the grid goes (ADR-0007, the keyboard contract): guards, then two
 * exclusive levels (the running gesture, interaction mode), then the navigation handlers in a
 * fixed order until one returns `'stop'`. The router never calls `preventDefault()`; each
 * handler does.
 */
export class KeyRouter {
  /** The navigation handlers, in the order they are asked. */
  private readonly handlers: readonly KeyHandler[];

  constructor(private readonly deps: KeyRouterDeps) {
    this.handlers = [
      deps.headerMenu,
      deps.cellMenu,
      deps.rowMoving,
      deps.treeToggle,
      deps.rowDetailToggle,
      deps.notes,
      deps.editing,
      deps.resizing,
      deps.gapRows,
      deps.rowGrouping,
      deps.collapsing,
      deps.sorting,
      deps.history,
      deps.cellFill,
      deps.cellClear,
      deps.clipboard,
      deps.rowMarks,
      deps.cellSelection,
      deps.rowEditing,
      deps.selection,
      deps.focus,
    ];
  }

  route(event: KeyboardEvent): void {
    const active = this.deps.focus.active();
    const cell = this.deps.ownFocusTarget(event.target);
    // A key the content handled with preventDefault() is never taken, in either mode.
    if (!active || !cell || event.defaultPrevented || isComposingKey(event)) {
      return;
    }
    // A running gesture takes every key, including keys it ignores.
    const gesture = this.deps.gestures.current();
    if (gesture) {
      gesture.onKey(event, cell);
      return;
    }
    if (this.deps.editing.edited() !== null) {
      this.deps.editing.onFieldKey(event);
      return;
    }
    if (active.mode === 'interaction') {
      this.deps.focus.onInteractionKey(event, cell);
      return;
    }
    // In navigation mode a key typed into a widget inside the cell stays with the widget.
    if (event.target !== cell) {
      return;
    }
    for (const handler of this.handlers) {
      if (handler.onKey(event, cell) === 'stop') {
        return;
      }
    }
  }
}
