/**
 * Widgets inside cells (buttons, links, inputs of a cell template) are kept out of the Tab order
 * while the grid is in navigation mode, so the grid stays a single Tab stop; entering a cell
 * gives its widgets their own `tabindex` back. `inert` is not used: it would hide the content from assistive technology.
 */

/** Holds a parked widget's original `tabindex`: `""` when it had none. */
const MARK = 'data-wj-grid-tabindex';

const FOCUSABLE =
  'a[href], button, input, select, textarea, audio[controls], video[controls], summary, iframe, ' +
  '[tabindex], [contenteditable]:not([contenteditable="false"])';

/** Focusable descendants of cells, never the cells themselves, not yet parked. */
const UNPARKED = `:is([data-wj-grid-cell], [data-wj-grid-filter], [data-wj-grid-detail]) :is(${FOCUSABLE}):not([${MARK}])`;

/** Takes every widget at or under `root` that is not parked yet out of the Tab order. */
export function parkWidgets(root: Element): void {
  for (const widget of markWidgets(root)) {
    widget.setAttribute('tabindex', '-1');
  }
}

/**
 * Notes every widget at or under `root` that is not noted yet, and returns them. They stay in the Tab
 * order: they came into a detail the user is in (#287, D7).
 */
export function markWidgets(root: Element): readonly Element[] {
  const widgets = Array.from(root.querySelectorAll(UNPARKED));
  if (root.matches(UNPARKED)) {
    widgets.unshift(root);
  }
  for (const widget of widgets) {
    widget.setAttribute(MARK, widget.getAttribute('tabindex') ?? '');
  }
  return widgets;
}

/** Whether a cell has anything that takes focus, parked or not. */
export function hasControls(cell: Element): boolean {
  return cell.querySelector(FOCUSABLE) !== null;
}

/**
 * The widgets of a cell that Tab moves between: parked ones, except those the app made
 * unfocusable by Tab (`tabindex="-1"`), disabled ones and hidden ones. In document order.
 */
export function widgetsOf(cell: HTMLElement): HTMLElement[] {
  return Array.from(cell.querySelectorAll<HTMLElement>(`[${MARK}]`)).filter(
    (widget) =>
      widget.getAttribute(MARK) !== '-1' &&
      !widget.matches(':disabled') &&
      widget.checkVisibility(),
  );
}

/** Gives a cell's widgets their original `tabindex` back; they stay marked as parked. */
export function unparkWidgets(cell: HTMLElement): void {
  for (const widget of Array.from(cell.querySelectorAll<HTMLElement>(`[${MARK}]`))) {
    const original = widget.getAttribute(MARK);
    if (original) {
      widget.setAttribute('tabindex', original);
    } else {
      widget.removeAttribute('tabindex');
    }
  }
}

/** Takes a cell's widgets out of the Tab order again. */
export function reparkWidgets(cell: HTMLElement): void {
  for (const widget of Array.from(cell.querySelectorAll<HTMLElement>(`[${MARK}]`))) {
    widget.setAttribute('tabindex', '-1');
  }
}

/** The first control of the app's own editor in a cell of `grid` (#279), parked or not. */
export function firstEditorControl(grid: HTMLElement): HTMLElement | undefined {
  const controls = grid.querySelectorAll<HTMLElement>(`[data-wj-grid-editor] :is(${FOCUSABLE})`);
  return Array.from(controls).find(
    (control) =>
      control.closest('wj-grid') === grid &&
      !control.matches(':disabled') &&
      control.checkVisibility(),
  );
}

/** The part of a cell or a card that selects rows, with its checkbox (#275, D6). */
const SELECTOR = '[data-wj-grid-select]';

/**
 * Whether an event target is the handle that fills the cells of `grid` (#276, D10), not of a grid
 * inside one of its cells. The handle is no widget either.
 */
export function isOnFillHandle(target: EventTarget | null, grid: HTMLElement): boolean {
  const handle = target instanceof Element ? target.closest('[data-wj-grid-fill]') : null;
  return handle !== null && handle.closest('wj-grid') === grid;
}

/** Whether an event target is on a checkbox that selects rows, which is no widget of its cell. */
export function isOnSelector(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(SELECTOR) !== null;
}

/** Whether an event target is a widget of `cell` or inside one, or a label, which acts for one. */
export function isInWidget(target: Element, cell: HTMLElement): boolean {
  const widget = target.closest(`[${MARK}], label`);
  return widget !== null && cell.contains(widget);
}
