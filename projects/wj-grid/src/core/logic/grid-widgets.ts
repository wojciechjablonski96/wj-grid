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

/** What a grid gives the focus to: its Tab stop is one of them. */
export const FOCUS_CELLS =
  '[data-wj-grid-cell], [data-wj-grid-group], [data-wj-grid-filter], [data-wj-grid-detail]';
/** Those, and the cell that stands for the rows of cards that are not there. */
const TAB_STOPS = `:is(${FOCUS_CELLS}, [data-wj-grid-state])`;

/** On a grid without a Tab stop, as while its rows load. */
export const WITHOUT_TAB_STOP = 'data-wj-grid-no-stop';

/** Focusable descendants of cells, never the cells themselves, not yet parked. */
const UNPARKED = `:is([data-wj-grid-cell], [data-wj-grid-filter], [data-wj-grid-detail]) :is(${FOCUSABLE}):not([${MARK}])`;

/** Takes every widget of the cells of `grid` at or under `root` that is not parked yet out of the Tab order. */
export function parkWidgets(root: Element, grid: Element): void {
  for (const widget of markWidgets(root, grid)) {
    widget.setAttribute('tabindex', '-1');
  }
}

/**
 * Notes every widget at or under `root` that is not noted yet, and returns them. They stay in the Tab
 * order: they came into a detail the user is in (#287, D7).
 */
export function markWidgets(root: Element, grid: Element): readonly Element[] {
  const widgets = Array.from(root.querySelectorAll(UNPARKED));
  if (root.matches(UNPARKED)) {
    widgets.unshift(root);
  }
  const own = widgets.filter((widget) => isWidgetOf(grid, widget));
  for (const widget of own) {
    widget.setAttribute(MARK, widget.getAttribute('tabindex') ?? '');
  }
  return own;
}

/**
 * Whether an element is for `grid` to park: it is in one of its cells. In a detail, a grid of the app
 * has cells of its own and parks what is in them (#287, D8); what is beside them, as a button to try
 * again, is of the detail.
 */
function isWidgetOf(grid: Element, element: Element): boolean {
  let own: HTMLElement | null = null;
  let cell = cellAround(element);
  while (cell !== null && grid.contains(cell)) {
    own = cell;
    cell = cellAround(cell);
  }
  return own !== null && (!isDetail(own) || isDirectlyIn(element, own));
}

function cellAround(element: Element): HTMLElement | null {
  return element.parentElement?.closest<HTMLElement>(FOCUS_CELLS) ?? null;
}

/** Whether an element of a detail is no cell of a grid in it, nor in one. */
function isDirectlyIn(element: Element, detail: Element): boolean {
  return !element.matches(TAB_STOPS) && cellAround(element) === detail;
}

/** A detail carries `data-wj-grid-detail` and no `data-wj-grid-cell` (#287). */
export function isDetail(element: HTMLElement): boolean {
  return element.dataset['wjGridDetail'] !== undefined;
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
  return parkedIn(cell).filter(
    (widget) =>
      (widget.getAttribute(MARK) !== '-1' || (isDetail(cell) && isGridWithStop(widget))) &&
      !widget.matches(':disabled') &&
      widget.checkVisibility(),
  );
}

/** A grid in a detail is one of its controls: it passes the focus on to its active cell. */
function isGridWithStop(widget: Element): boolean {
  return widget.localName === 'wj-grid' && !widget.hasAttribute(WITHOUT_TAB_STOP);
}

/** What was parked in a cell; of a detail, without what a grid in it parked in its own cells. */
function parkedIn(cell: HTMLElement): HTMLElement[] {
  const parked = Array.from(cell.querySelectorAll<HTMLElement>(`[${MARK}]`));
  return isDetail(cell) ? parked.filter((widget) => isDirectlyIn(widget, cell)) : parked;
}

/** Gives a cell's widgets their original `tabindex` back; they stay marked as parked. */
export function unparkWidgets(cell: HTMLElement): void {
  for (const widget of parkedIn(cell)) {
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
  for (const widget of parkedIn(cell)) {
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

/** Whether an event target is on the handle that moves a row (#289), which is no widget either. */
export function isOnRowHandle(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-wj-grid-row-handle]') !== null;
}

/** Whether an event target is a widget of `cell` or inside one, or a label, which acts for one. */
export function isInWidget(target: Element, cell: HTMLElement): boolean {
  const widget = target.closest(`[${MARK}], label`);
  return widget !== null && cell.contains(widget);
}

/** The cell of a full-width row carries `data-wj-grid-cell`, but no `data-col` (#288). */
export function isInFullWidthRow(cell: HTMLElement): boolean {
  return cell.dataset['wjGridFullRow'] !== undefined;
}
