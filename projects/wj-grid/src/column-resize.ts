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

/** Resize mode: the column, its width before the mode (to cancel) and the width shown. */
export interface ResizeModeState {
  columnId: string;
  original: number;
  draft: number;
}

/** The parts of a `keydown` the reducer reads. */
export interface ResizeKey {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat: boolean;
}

/** What the grid does after a key in resize mode. */
export type ResizeEffect =
  | { kind: 'step' }
  | { kind: 'limit'; bound: 'min' | 'max' }
  | { kind: 'reset' }
  | { kind: 'confirm' }
  | { kind: 'cancel' }
  | { kind: 'ignore' }
  | { kind: 'pass' };

/**
 * A key's result: the next state (null when the mode ends), the effect, and whether the key's
 * default action is prevented.
 */
export interface ResizeKeyResult {
  state: ResizeModeState | null;
  effect: ResizeEffect;
  preventDefault: boolean;
}

/** Keys that do nothing in resize mode but must not scroll or navigate (Shift+F10 apart). */
const IGNORED = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'F2', 'End']);

/**
 * The key table of resize mode (§ 4.3). "Towards the trailing edge" is ArrowRight in LTR and
 * ArrowLeft in RTL. Arrows and Home act only without Ctrl, Meta or Alt (Shift makes an arrow's
 * step 4 rem); a held key other than an arrow is ignored, so the repeats of the key that entered
 * the mode do not end it. End is ignored until fit lands (PR 2).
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
