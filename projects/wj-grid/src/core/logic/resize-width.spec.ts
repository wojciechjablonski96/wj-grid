import { ModeKey } from './mode-keys';
import {
  ResizeModeState,
  applyResizeKey,
  clampWidth,
  measureFit,
  pointerWidth,
  roundNearest,
  roundUp,
} from './resize-width';

const bounds = { min: 5, max: 20 };
const state: ResizeModeState = { columnId: 'name', original: 10, draft: 10 };

function press(
  key: string,
  modifiers: Partial<Omit<ModeKey, 'key'>> = {},
  options: { growsLeft?: boolean; from?: number } = {},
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
    { growsLeft: options.growsLeft ?? false, bounds },
  );
}

describe('rounding and clamping', () => {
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

describe('pointerWidth', () => {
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

describe('measureFit', () => {
  const LONG = 'A rather long piece of text that overflows';
  const SHORT = 'Short';
  let root: HTMLElement;

  beforeEach(() => {
    root = document.createElement('div');
    root.style.font = '16px sans-serif';
    document.body.append(root);
  });

  afterEach(() => root.remove());

  /** The natural width of `text` in the test font, in px. */
  function textWidth(text: string): number {
    const span = document.createElement('span');
    span.style.whiteSpace = 'nowrap';
    span.textContent = text;
    root.append(span);
    const width = span.getBoundingClientRect().width;
    span.remove();
    return width;
  }

  /** A body cell as the grid styles it: clipped, with an ellipsis and 12 px of inline padding. */
  function bodyCell(text: string, widthPx: number): HTMLElement {
    const cell = document.createElement('div');
    cell.style.cssText = `box-sizing: border-box; width: ${widthPx}px; padding: 0 12px;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`;
    cell.textContent = text;
    root.append(cell);
    return cell;
  }

  /** A header cell as the grid styles it: text, optional sort indicator, and the handle. */
  function headerCell(text: string, widthPx: number, sortable: boolean): HTMLElement {
    const cell = document.createElement('div');
    cell.style.cssText = `box-sizing: border-box; width: ${widthPx}px; display: flex; gap: 4px;
      position: relative; padding: 0 12px; overflow: hidden;`;
    const label = document.createElement('span');
    label.className = 'header-text';
    label.style.cssText =
      'flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
    label.textContent = text;
    cell.append(label);
    if (sortable) {
      const indicator = document.createElement('span');
      indicator.style.cssText = 'flex: none; width: 20px;';
      cell.append(indicator);
    }
    const handle = document.createElement('span');
    handle.style.cssText = 'position: absolute; inset-inline-end: 0; width: 8px; height: 100%;';
    cell.append(handle);
    root.append(cell);
    return cell;
  }

  const rem = (px: number): number => roundUp(px / 16);

  it('widens to text wider than the cell, padding included', () => {
    const header = headerCell(SHORT, 400, false);
    const cell = bodyCell(LONG, 60);
    expect(measureFit(header, [cell], 16)).toBe(rem(textWidth(LONG) + 24));
  });

  it('narrows to text narrower than the cell', () => {
    const header = headerCell('', 400, false);
    const cell = bodyCell(SHORT, 400);
    expect(measureFit(header, [cell], 16)).toBe(rem(textWidth(SHORT) + 24));
    expect(measureFit(header, [cell], 16)).toBeLessThan(400 / 16);
  });

  it('widens to the text of a wrapped cell on one line, and leaves it wrapped (#544)', () => {
    const cell = bodyCell(LONG, 100);
    cell.style.whiteSpace = 'normal';

    expect(measureFit(headerCell('', 100, false), [cell], 16)).toBe(rem(textWidth(LONG) + 24));
    expect(cell.style.whiteSpace).toBe('normal');
  });

  it('counts the button beside a label cut by its own box, in either script (#293)', () => {
    for (const direction of ['ltr', 'rtl']) {
      const cell = bodyCell('', 100);
      cell.dir = direction;
      const button = document.createElement('span');
      button.textContent = '+';
      button.style.cssText = 'display: inline-block; inline-size: 20px';
      const label = document.createElement('span');
      label.className = 'value-text';
      label.textContent = LONG;
      label.style.cssText =
        'display: inline-block; max-inline-size: 50px; overflow: hidden; unicode-bidi: plaintext';
      cell.append(button, label);

      const fit = measureFit(headerCell('', 100, false), [cell], 16);
      expect(Math.abs(fit - rem(textWidth(LONG) + 20 + 24))).toBeLessThan(0.1);
      expect(label.style.maxInlineSize).toBe('');
    }
  });

  it('takes the widest cell', () => {
    const header = headerCell('', 100, false);
    const cells = [bodyCell(SHORT, 100), bodyCell(LONG, 100), bodyCell('', 100)];
    expect(measureFit(header, cells, 16)).toBe(rem(textWidth(LONG) + 24));
  });

  it('measures a header without a sort indicator: text and padding', () => {
    expect(measureFit(headerCell(LONG, 400, false), [], 16)).toBe(rem(textWidth(LONG) + 24));
  });

  it('adds the sort indicator and the gap, and leaves out the handle', () => {
    expect(measureFit(headerCell(LONG, 400, true), [], 16)).toBe(
      rem(textWidth(LONG) + 4 + 20 + 24),
    );
  });

  it('measures a truncated header whole', () => {
    expect(measureFit(headerCell(LONG, 60, true), [], 16)).toBe(rem(textWidth(LONG) + 4 + 20 + 24));
  });

  it('measures the header alone when there are no cells, and follows the root font size', () => {
    const header = headerCell(SHORT, 400, false);
    expect(measureFit(header, [], 20)).toBe(roundUp((textWidth(SHORT) + 24) / 20));
  });
});

describe('applyResizeKey', () => {
  const ignored = { state, effect: { kind: 'ignore' }, preventDefault: true };

  it('steps 0.5 rem towards the trailing edge and back, in LTR and RTL', () => {
    expect(press('ArrowRight')).toEqual({
      state: { ...state, draft: 10.5 },
      effect: { kind: 'step' },
      preventDefault: true,
    });
    expect(press('ArrowLeft').state?.draft).toBe(9.5);
    expect(press('ArrowLeft', {}, { growsLeft: true }).state?.draft).toBe(10.5);
    expect(press('ArrowRight', {}, { growsLeft: true }).state?.draft).toBe(9.5);
  });

  it('steps 4 rem with Shift', () => {
    expect(press('ArrowRight', { shiftKey: true }).state?.draft).toBe(14);
    expect(press('ArrowLeft', { shiftKey: true }).state?.draft).toBe(6);
    expect(press('ArrowLeft', { shiftKey: true }, { growsLeft: true }).state?.draft).toBe(14);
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
    expect(press('ArrowRight', {}, { growsLeft: true, from: 5 }).effect).toEqual({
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

  it('asks for a fit on End, staying in the mode', () => {
    expect(press('End')).toEqual({ state, effect: { kind: 'fit' }, preventDefault: true });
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

  it('ignores held Home, End, Delete and Backspace, so a held key acts once', () => {
    expect(press('Home', { repeat: true })).toEqual(ignored);
    expect(press('End', { repeat: true })).toEqual(ignored);
    expect(press('Delete', { repeat: true })).toEqual(ignored);
    expect(press('Backspace', { repeat: true })).toEqual(ignored);
  });

  it('passes any other key through, for screen reader keys', () => {
    const passed = { state, effect: { kind: 'pass' }, preventDefault: false };
    expect(press('Insert')).toEqual(passed);
    expect(press('F10')).toEqual(passed);
    expect(press('Enter', { altKey: true })).toEqual(passed);
    expect(press('Control', { ctrlKey: true })).toEqual(passed);
  });
});
