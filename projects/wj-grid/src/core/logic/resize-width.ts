import { clamp } from './grid-navigation';
import { WjGridBounds } from './resolve-column';

/** The width steps of the keyboard, in rem (docs/designs/wj-grid-261-resizing.md, § 4.3). */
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
 * The width that puts a column's trailing edge under the pointer (§ 4.2): the signed distance
 * from the cell's leading edge (`left` in LTR, `right` in RTL), in rem, rounded and clamped, so a
 * pointer before the leading edge gives the minimum.
 */
export function pointerWidth(
  pointerX: number,
  cellRect: { left: number; right: number },
  rtl: boolean,
  rootPx: number,
  bounds: WjGridBounds,
): number {
  const distance = rtl ? cellRect.right - pointerX : pointerX - cellRect.left;
  return clampWidth(distance / rootPx, bounds);
}

/**
 * The width that shows a column's content whole (§ 5, D5), in rem, rounded up to 1/16 rem and not
 * clamped: the largest of the header's and the body cells' content widths. `cells` are the
 * rendered body cells of the column, and may be empty.
 *
 * A body cell's content is measured with a `Range`, which reports the laid-out text whatever the
 * cell's `overflow` and ellipsis cut, so a fit can narrow and widen. The header cell clips its text
 * in `.header-text`, so its width is summed from its parts: the text's natural width, the other
 * in-flow children (the sort indicator), the flex gaps between them, and the cell's inline padding,
 * which already reserves the handle (positioned, so left out).
 */
export function measureFit(
  header: HTMLElement,
  cells: readonly HTMLElement[],
  rootPx: number,
): number {
  let width = headerWidth(header);
  for (const cell of cells) {
    width = Math.max(width, rangeWidth(cell) + inlinePadding(getComputedStyle(cell)));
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
      (part.classList.contains('header-text')
        ? rangeWidth(part)
        : part.getBoundingClientRect().width),
    0,
  );
  const gaps = (Number.parseFloat(style.columnGap) || 0) * Math.max(parts.length - 1, 0);
  return content + gaps + inlinePadding(style);
}

/** The laid-out width of a node's contents, overflow included. */
function rangeWidth(node: Node): number {
  const range = (node.ownerDocument ?? document).createRange();
  range.selectNodeContents(node);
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

/** The parts of a `keydown` the reducer reads. */
export interface ResizeKey {
  readonly key: string;
  readonly shiftKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly repeat: boolean;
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

/** Keys that do nothing in resize and move mode but must not scroll or navigate (with Shift+F10). */
export const IGNORED = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'F2']);

/**
 * The key table of resize mode (§ 4.3). "Towards the trailing edge" is ArrowRight in LTR and
 * ArrowLeft in RTL. Arrows and Home act only without Ctrl, Meta or Alt (Shift makes an arrow's
 * step 4 rem); a held key other than an arrow is ignored, so the repeats of the key that entered
 * the mode do not end it. End, without Ctrl, Meta or Alt, asks for a fit (§ 5) and stays in the
 * mode: the grid measures and sets the draft, as the reducer cannot read the DOM.
 */
export function applyResizeKey(
  state: ResizeModeState,
  key: ResizeKey,
  context: { rtl: boolean; bounds: WjGridBounds },
): ResizeKeyResult {
  const modified = key.ctrlKey || key.metaKey || key.altKey;
  const stay = (effect: ResizeEffect, preventDefault = true): ResizeKeyResult => ({
    state,
    effect,
    preventDefault,
  });
  const end = (effect: ResizeEffect, preventDefault = true): ResizeKeyResult => ({
    state: null,
    effect,
    preventDefault,
  });
  const { bounds } = context;

  if (key.key === 'ArrowLeft' || key.key === 'ArrowRight') {
    if (modified) {
      return stay({ kind: 'ignore' });
    }
    const towardsTrailing = (key.key === 'ArrowRight') !== context.rtl;
    const step = (key.shiftKey ? SHIFT_STEP : STEP) * (towardsTrailing ? 1 : -1);
    const draft = clampWidth(state.draft + step, bounds);
    const next = { ...state, draft };
    if (draft === bounds.max && towardsTrailing) {
      return { state: next, effect: { kind: 'limit', bound: 'max' }, preventDefault: true };
    }
    if (draft === bounds.min && !towardsTrailing) {
      return { state: next, effect: { kind: 'limit', bound: 'min' }, preventDefault: true };
    }
    return { state: next, effect: { kind: 'step' }, preventDefault: true };
  }
  if (key.repeat) {
    return stay({ kind: 'ignore' });
  }
  switch (key.key) {
    case 'Home':
      return modified
        ? stay({ kind: 'ignore' })
        : {
            state: { ...state, draft: bounds.min },
            effect: { kind: 'limit', bound: 'min' },
            preventDefault: true,
          };
    case 'End':
      return stay({ kind: modified ? 'ignore' : 'fit' });
    case 'Delete':
    case 'Backspace':
      return end({ kind: 'reset' });
    case 'Enter':
      return key.altKey ? stay({ kind: 'pass' }, false) : end({ kind: 'confirm' });
    case 'Escape':
      return end({ kind: 'cancel' });
    case 'Tab':
      return end({ kind: 'confirm' }, false);
  }
  if (IGNORED.has(key.key) || (key.key === 'F10' && key.shiftKey)) {
    return stay({ kind: 'ignore' });
  }
  return stay({ kind: 'pass' }, false);
}

/** A `widths` entry the grid uses: a finite number above zero. */
export function usableWidth(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}
