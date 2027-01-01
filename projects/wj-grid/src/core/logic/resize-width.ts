import { clamp } from './clamp';
import { hasCtrlMetaOrAlt } from './key-modifiers';
import { ModeKey, isHorizontalArrow, isIgnoredInModalMode } from './mode-keys';
import { WjGridBounds } from './resolve-column';

/** The width steps of the keyboard, in rem. */
const STEP = 0.5;
const SHIFT_STEP = 4;

/** Rounds a width to the nearest 1/16 rem. */
export function roundNearest(rem: number): number {
  return Math.round(rem * 16) / 16;
}

/** Rounds a width up to 1/16 rem. */
export function roundUp(rem: number): number {
  return Math.ceil(rem * 16) / 16;
}

/** A dragged, placed or stepped width: rounded to the nearest 1/16 rem, then clamped. */
export function clampWidth(rem: number, bounds: WjGridBounds): number {
  return clamp(roundNearest(rem), bounds.min, bounds.max);
}

/**
 * The width that puts the edge a column is resized by under the pointer: the signed distance from
 * its other edge (`right` when the column grows to the left), in rem, rounded and clamped, so a
 * pointer past that other edge gives the minimum.
 */
export function pointerWidth(
  pointerX: number,
  cellRect: { left: number; right: number },
  growsLeft: boolean,
  rootPx: number,
  bounds: WjGridBounds,
): number {
  const distance = growsLeft ? cellRect.right - pointerX : pointerX - cellRect.left;
  return clampWidth(distance / rootPx, bounds);
}

/**
 * The width that shows a column's content whole, in rem, rounded up to 1/16 rem and not
 * clamped: the largest of the header's and the body cells' content widths. `cells` are the
 * rendered body cells of the column, and may be empty.
 *
 * A body cell's content is measured with a `Range`, which reports the laid-out text whatever the
 * cell's `overflow` and ellipsis cut, so a fit can narrow and widen; a wrapping cell is measured on
 * one line, as a header is (#544). The header cell wraps its text
 * in `.header-text` (#268, D10), so its width is summed from its parts: the text's width on one
 * line, the other in-flow children (the sort indicator, the filter mark, the room of the menu
 * button) with their margins, the flex gaps between them, and the cell's inline padding, which
 * already reserves the handle (positioned, so left out).
 */
export function measureFit(
  header: HTMLElement,
  cells: readonly HTMLElement[],
  rootPx: number,
): number {
  let width = headerWidth(header);
  for (const cell of cells) {
    width = Math.max(width, cellWidth(cell) + inlinePadding(getComputedStyle(cell)));
  }
  return roundUp(width / rootPx);
}

function headerWidth(header: HTMLElement): number {
  const style = getComputedStyle(header);
  const parts = Array.from(header.children).filter((child) => {
    const position = getComputedStyle(child).position;
    return position !== 'absolute' && position !== 'fixed';
  });
  const content = parts.reduce(
    (sum, part) =>
      sum +
      (part instanceof HTMLElement && part.classList.contains('header-text')
        ? oneLineWidth(part)
        : outerWidth(part)),
    0,
  );
  const gaps = (Number.parseFloat(style.columnGap) || 0) * Math.max(parts.length - 1, 0);
  return content + gaps + inlinePadding(style);
}

/** The width of `part` with its margins. */
function outerWidth(part: Element): number {
  const { marginInlineStart, marginInlineEnd } = getComputedStyle(part);
  const margins = Number.parseFloat(marginInlineStart) + Number.parseFloat(marginInlineEnd);
  return part.getBoundingClientRect().width + margins;
}

/**
 * The width of a body cell's content. A label beside a button is cut by its own box (#293), which
 * takes all its room while it is measured: a cut text may lie under the button.
 */
function cellWidth(cell: HTMLElement): number {
  const label = cell.querySelector<HTMLElement>('.value-text');
  if (!label) {
    return oneLineWidth(cell);
  }
  label.style.maxInlineSize = 'none';
  const width = oneLineWidth(cell);
  label.style.maxInlineSize = '';
  return width;
}

/**
 * The width of a text on one line: a fit shows a header or a cell whole, without wrapping.
 * The style is set only while the text is measured, and restored before the next paint.
 */
function oneLineWidth(text: HTMLElement): number {
  if (getComputedStyle(text).whiteSpace === 'nowrap') {
    return rangeWidth(text);
  }
  const previous = text.style.whiteSpace;
  text.style.whiteSpace = 'nowrap';
  const width = rangeWidth(text);
  text.style.whiteSpace = previous;
  return width;
}

/** The laid-out width of a node's contents, overflow included, without what lies over them. */
function rangeWidth(node: Node): number {
  const range = (node.ownerDocument ?? document).createRange();
  range.selectNodeContents(node);
  const overlay = node instanceof Element && node.querySelector(':scope > [data-wj-grid-overlay]');
  if (overlay) {
    range.setEndBefore(overlay);
  }
  return range.getBoundingClientRect().width;
}

function inlinePadding(style: CSSStyleDeclaration): number {
  return (
    (Number.parseFloat(style.paddingInlineStart) || 0) +
    (Number.parseFloat(style.paddingInlineEnd) || 0)
  );
}

/** Resize mode: the column, its width before the mode (to cancel) and the width shown. */
export interface ResizeModeState {
  readonly columnId: string;
  readonly original: number;
  readonly draft: number;
}

/** What the grid does after a key in resize mode. */
export type ResizeEffect =
  | { kind: 'step' }
  | { kind: 'limit'; bound: 'min' | 'max' }
  | { kind: 'reset' }
  | { kind: 'fit' }
  | { kind: 'confirm' }
  | { kind: 'cancel' }
  | { kind: 'ignore' }
  | { kind: 'pass' };

/**
 * A key's result: the next state (null when the mode ends), the effect, and whether the key's
 * default action is prevented.
 */
export interface ResizeKeyResult {
  readonly state: ResizeModeState | null;
  readonly effect: ResizeEffect;
  readonly preventDefault: boolean;
}

const IGNORE: ResizeEffect = { kind: 'ignore' };
const PASS: ResizeEffect = { kind: 'pass' };

/**
 * The key table of resize mode. An arrow moves the edge its way: to the right it widens, or it
 * narrows what `growsLeft`, as in RTL or pinned to the end (#718). Arrows and Home act only without Ctrl, Meta or Alt (Shift makes an arrow's
 * step 4 rem); a held key other than an arrow is ignored, so the repeats of the key that entered
 * the mode do not end it. End, without Ctrl, Meta or Alt, asks for a fit and stays in the
 * mode: the grid measures and sets the draft, as the reducer cannot read the DOM.
 */
export function applyResizeKey(
  state: ResizeModeState,
  key: ModeKey,
  context: { growsLeft: boolean; bounds: WjGridBounds },
): ResizeKeyResult {
  // The order of the checks is the contract (src/README.md, Keyboard contract): arrows, held
  // keys, the mode's own keys, the rows shared with move mode, then the ignored keys. Only
  // arrows, Home and End are gated by Ctrl, Meta and Alt.
  const gated = hasCtrlMetaOrAlt(key);
  if (isHorizontalArrow(key)) {
    return gated ? keepResizing(state, IGNORE) : steppedWidth(state, key, context);
  }
  if (key.repeat) {
    return keepResizing(state, IGNORE);
  }
  switch (key.key) {
    case 'Home':
      return gated ? keepResizing(state, IGNORE) : minimumWidth(state, context.bounds);
    case 'End':
      return keepResizing(state, gated ? IGNORE : { kind: 'fit' });
    case 'Delete':
    case 'Backspace':
      return endResize({ kind: 'reset' });
    case 'Enter':
      return key.altKey ? keepResizing(state, PASS, false) : endResize({ kind: 'confirm' });
    case 'Escape':
      return endResize({ kind: 'cancel' });
    case 'Tab':
      return endResize({ kind: 'confirm' }, false);
  }
  return isIgnoredInModalMode(key) ? keepResizing(state, IGNORE) : keepResizing(state, PASS, false);
}

/** An arrow's step: 0.5 rem, or 4 rem with Shift, then clamped; a step that hits a bound says so. */
function steppedWidth(
  state: ResizeModeState,
  key: ModeKey,
  context: { growsLeft: boolean; bounds: WjGridBounds },
): ResizeKeyResult {
  const widens = (key.key === 'ArrowRight') !== context.growsLeft;
  const size = key.shiftKey ? SHIFT_STEP : STEP;
  const draft = clampWidth(state.draft + (widens ? size : -size), context.bounds);
  return {
    state: { ...state, draft },
    effect: stepEffect(draft, widens, context.bounds),
    preventDefault: true,
  };
}

/** A limit when the step reached the bound it was going towards, else a plain step. */
function stepEffect(draft: number, widens: boolean, bounds: WjGridBounds): ResizeEffect {
  if (widens && draft === bounds.max) {
    return { kind: 'limit', bound: 'max' };
  }
  if (!widens && draft === bounds.min) {
    return { kind: 'limit', bound: 'min' };
  }
  return { kind: 'step' };
}

function minimumWidth(state: ResizeModeState, bounds: WjGridBounds): ResizeKeyResult {
  return {
    state: { ...state, draft: bounds.min },
    effect: { kind: 'limit', bound: 'min' },
    preventDefault: true,
  };
}

/** The mode goes on with the same state. */
function keepResizing(
  state: ResizeModeState,
  effect: ResizeEffect,
  preventDefault = true,
): ResizeKeyResult {
  return { state, effect, preventDefault };
}

/** The mode ends. */
function endResize(effect: ResizeEffect, preventDefault = true): ResizeKeyResult {
  return { state: null, effect, preventDefault };
}

/** A `widths` entry the grid uses: a finite number above zero. */
export function usableWidth(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}
