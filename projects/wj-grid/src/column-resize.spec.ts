import {
  ResizeKey,
  ResizeModeState,
  applyResizeKey,
  clampWidth,
  pointerWidth,
  roundNearest,
  roundUp,
} from './column-resize';

const bounds = { min: 5, max: 20 };
const state: ResizeModeState = { columnId: 'name', original: 10, draft: 10 };

function press(
  key: string,
  modifiers: Partial<Omit<ResizeKey, 'key'>> = {},
  options: { rtl?: boolean; from?: number } = {},
) {
  return applyResizeKey(
    { ...state, draft: options.from ?? state.draft },
    {
      key,
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      repeat: false,
      ...modifiers,
    },
    { rtl: options.rtl ?? false, bounds },
  );
}

describe('rounding and clamping (§ 2)', () => {
  it('rounds to the nearest 1/16 rem, or up for a fitted width', () => {
    expect(roundNearest(10.04)).toBe(10.0625);
    expect(roundNearest(10.02)).toBe(10);
    expect(roundUp(10.001)).toBe(10.0625);
    expect(roundUp(10)).toBe(10);
  });

  it('rounds, then clamps to the bounds', () => {
    expect(clampWidth(12.49, bounds)).toBe(12.5);
    expect(clampWidth(2, bounds)).toBe(5);
    expect(clampWidth(30, bounds)).toBe(20);
  });
});

describe('pointerWidth (§ 4.2, Goal 4)', () => {
  const cell = { left: 100, right: 260 };

  it('measures from the left edge in LTR', () => {
    expect(pointerWidth(260, cell, false, 16, bounds)).toBe(10);
    expect(pointerWidth(301, cell, false, 16, bounds)).toBe(12.5625);
  });

  it('measures from the right edge in RTL', () => {
    expect(pointerWidth(100, cell, true, 16, bounds)).toBe(10);
    expect(pointerWidth(60, cell, true, 16, bounds)).toBe(12.5);
  });

  it('clamps a pointer before the leading edge to the minimum', () => {
    expect(pointerWidth(40, cell, false, 16, bounds)).toBe(5);
    expect(pointerWidth(320, cell, true, 16, bounds)).toBe(5);
  });

  it('follows the root font size', () => {
    expect(pointerWidth(300, cell, false, 20, bounds)).toBe(10);
    expect(pointerWidth(303, cell, false, 20, bounds)).toBe(10.125);
  });
});

describe('applyResizeKey (§ 4.3)', () => {
  const ignored = { state, effect: { kind: 'ignore' }, preventDefault: true };

  it('steps 0.5 rem towards the trailing edge and back, in LTR and RTL', () => {
    expect(press('ArrowRight')).toEqual({
      state: { ...state, draft: 10.5 },
      effect: { kind: 'step' },
      preventDefault: true,
    });
    expect(press('ArrowLeft').state?.draft).toBe(9.5);
    expect(press('ArrowLeft', {}, { rtl: true }).state?.draft).toBe(10.5);
    expect(press('ArrowRight', {}, { rtl: true }).state?.draft).toBe(9.5);
  });

  it('steps 4 rem with Shift', () => {
    expect(press('ArrowRight', { shiftKey: true }).state?.draft).toBe(14);
    expect(press('ArrowLeft', { shiftKey: true }).state?.draft).toBe(6);
    expect(press('ArrowLeft', { shiftKey: true }, { rtl: true }).state?.draft).toBe(14);
  });

  it('steps once per repeat of a held arrow', () => {
    const result = press('ArrowRight', { repeat: true });
    expect(result.effect).toEqual({ kind: 'step' });
    expect(result.state?.draft).toBe(10.5);
  });

  it('reports the limit when a step reaches a bound, from either side', () => {
    expect(press('ArrowRight', { shiftKey: true }, { from: 18 })).toEqual({
      state: { ...state, draft: 20 },
      effect: { kind: 'limit', bound: 'max' },
      preventDefault: true,
    });
    expect(press('ArrowRight', {}, { from: 20 }).effect).toEqual({ kind: 'limit', bound: 'max' });
    expect(press('ArrowLeft', { shiftKey: true }, { from: 7 })).toEqual({
      state: { ...state, draft: 5 },
      effect: { kind: 'limit', bound: 'min' },
      preventDefault: true,
    });
    expect(press('ArrowLeft', {}, { from: 5 }).effect).toEqual({ kind: 'limit', bound: 'min' });
    expect(press('ArrowRight', {}, { rtl: true, from: 5 }).effect).toEqual({
      kind: 'limit',
      bound: 'min',
    });
  });

  it('goes to the minimum on Home', () => {
    expect(press('Home')).toEqual({
      state: { ...state, draft: 5 },
      effect: { kind: 'limit', bound: 'min' },
      preventDefault: true,
    });
  });

  it('ignores End until fit lands (PR 2)', () => {
    expect(press('End')).toEqual(ignored);
  });

  it('ignores arrows, Home and End with Ctrl, Meta or Alt', () => {
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
      for (const modifier of ['ctrlKey', 'metaKey', 'altKey'] as const) {
        expect(press(key, { [modifier]: true })).toEqual(ignored);
      }
    }
  });

  it('resets on Delete and Backspace, ending the mode', () => {
    for (const key of ['Delete', 'Backspace']) {
      expect(press(key)).toEqual({ state: null, effect: { kind: 'reset' }, preventDefault: true });
    }
  });

  it('confirms on Enter, Shift+Enter and Ctrl/Cmd+Enter, never passing it on to sort', () => {
    const confirm = { state: null, effect: { kind: 'confirm' }, preventDefault: true };
    expect(press('Enter')).toEqual(confirm);
    expect(press('Enter', { shiftKey: true })).toEqual(confirm);
    expect(press('Enter', { ctrlKey: true })).toEqual(confirm);
    expect(press('Enter', { metaKey: true })).toEqual(confirm);
  });

  it('cancels on Escape', () => {
    expect(press('Escape')).toEqual({
      state: null,
      effect: { kind: 'cancel' },
      preventDefault: true,
    });
  });

  it('confirms on Tab and Shift+Tab, letting focus move', () => {
    const confirm = { state: null, effect: { kind: 'confirm' }, preventDefault: false };
    expect(press('Tab')).toEqual(confirm);
    expect(press('Tab', { shiftKey: true })).toEqual(confirm);
  });

  it('ignores the keys that would scroll or open something', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'F2']) {
      expect(press(key)).toEqual(ignored);
    }
    expect(press('ArrowDown', { altKey: true })).toEqual(ignored);
    expect(press('F10', { shiftKey: true })).toEqual(ignored);
  });

  it('ignores any other held key, so the repeats of the entry key do not confirm', () => {
    expect(press('Enter', { ctrlKey: true, repeat: true })).toEqual(ignored);
    expect(press('Escape', { repeat: true })).toEqual(ignored);
    expect(press('a', { repeat: true })).toEqual(ignored);
  });

  it('passes any other key through, for screen reader keys', () => {
    const passed = { state, effect: { kind: 'pass' }, preventDefault: false };
    expect(press('Insert')).toEqual(passed);
    expect(press('F10')).toEqual(passed);
    expect(press('Enter', { altKey: true })).toEqual(passed);
    expect(press('Control', { ctrlKey: true })).toEqual(passed);
  });
});
