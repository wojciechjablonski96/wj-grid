import type { TemplateRef } from '@angular/core';
import type { FormulaPlace, FormulaReading } from '../../core/logic/formula-writing';
import { FormulaField, type FormulaFieldParts } from './formula-field';

const TEXTS = { result: (text: string) => `Result: ${text}`, resultBlank: 'No result' };
const NOTHING = { text: '', isWrong: false };

/** Reads `=7` as seven, `=0` as a blank, and refuses the others. */
function read(text: string): FormulaReading {
  const problem = { text: `${text} is wrong`, start: 0, end: 1 };
  switch (text) {
    case '=7':
      return { stored: text, result: 7, problem: null };
    case '=0':
      return { stored: text, result: null, problem: null };
    default:
      return { stored: null, result: null, problem };
  }
}

/** Names the column, where the text is not wrong. */
const referenceTo = ({ columnId }: FormulaPlace, text: string): string | null =>
  text.endsWith(')') ? null : `[${columnId}]`;

function field(shown: string, parts: Partial<FormulaFieldParts> = {}): FormulaField {
  return new FormulaField({
    draft: { shown, read, referenceTo },
    error: null,
    isTyped: false,
    template: {} as TemplateRef<unknown>,
    texts: TEXTS,
    textOf: (result) => `€ ${result}`,
    ...parts,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the line under a formula (#887, D15)', () => {
  it('starts with the result, as the cell shows it', () => {
    expect(field('=7').line()).toEqual({ text: 'Result: € 7', isWrong: false });
    expect(field('=0').line()).toEqual({ text: 'No result', isWrong: false });
  });

  it('starts empty where there is no formula yet, or the first character is still to come', () => {
    expect(field('').start).toBe('=');
    expect(field('').line()).toEqual(NOTHING);
    expect(field('=7', { isTyped: true }).line()).toEqual(NOTHING);
  });

  it('says what the app has against the cell, after what is wrong in the formula', () => {
    expect(field('=7', { error: 'Too much' }).line()).toEqual({ text: 'Too much', isWrong: true });
    expect(field('=x', { error: 'Too much' }).line().text).toBe('=x is wrong');
  });

  it('follows the text half a second after the last key', () => {
    const formula = field('=7');
    formula.onInput('=8');
    vi.advanceTimersByTime(400);
    formula.onInput('=0');
    vi.advanceTimersByTime(499);
    expect(formula.line().text).toBe('Result: € 7');
    vi.advanceTimersByTime(1);
    expect(formula.line().text).toBe('No result');
  });

  it('is empty for a text that is no formula', () => {
    const formula = field('=7');
    formula.onInput('12');
    vi.runAllTimers();
    expect(formula.line()).toEqual(NOTHING);
  });

  it('says why the text is refused at once, and whether that is news', () => {
    const formula = field('=7');
    formula.onInput('=0');
    expect(formula.explain('Too much')).toBe(true);
    expect(formula.explain('Too much')).toBe(false);
    vi.runAllTimers();
    expect(formula.line()).toEqual({ text: 'Too much', isWrong: true });
  });

  it('is left alone when the field is gone', () => {
    const formula = field('=7');
    formula.onInput('=0');
    formula.end();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('a text of an input method, in a field that typing opened (#986)', () => {
  it('is there while it is composed, and was never there once cancelled', () => {
    const formula = field('=7', { isTyped: true });
    formula.onInput('n', true);
    expect(formula.text()).toBe('n');
    formula.onInput('', true);
    expect(formula.text()).toBeUndefined();
  });

  it('clears the cell when it is deleted after the composition', () => {
    const formula = field('=7', { isTyped: true });
    formula.onInput('n', true);
    formula.onInput('n');
    formula.onInput('');
    expect(formula.text()).toBe('');
  });
});

describe('a press on a cell, while a formula is written (#887, D20)', () => {
  const at = (columnId: string): FormulaPlace => ({ row: {}, columnId });

  /** A field with its control, whose cursor is at the end. */
  function written(text: string) {
    const formula = field('=7');
    const control = document.createElement('textarea');
    control.value = text;
    formula.attach({
      focus: () => control.focus(),
      select: (start, end) => control.setSelectionRange(start, end),
      selected: () => ({ start: control.selectionStart, end: control.selectionEnd }),
      replace: (piece, { start, end }) => {
        control.setRangeText(piece, start, end, 'end');
        return control.value;
      },
    });
    formula.onInput(text);
    control.setSelectionRange(text.length, text.length);
    return { formula, control };
  }

  it('writes the reference at the cursor, and the line follows', () => {
    const { formula, control } = written('=1+');
    expect(formula.takes(at('price'))).toBe(true);
    formula.point(at('price'));
    expect([formula.text(), control.value]).toEqual(['=1+[price]', '=1+[price]']);
    expect(control.selectionStart).toBe(10);
    vi.advanceTimersByTime(500);
    expect(formula.line().text).toBe('=1+[price] is wrong');
  });

  it('replaces the reference of the press before', () => {
    const { formula } = written('=1+');
    formula.point(at('price'));
    formula.point(at('id'));
    formula.point(at('total'));
    expect(formula.text()).toBe('=1+[total]');
  });

  it('writes another one after a key', () => {
    const { formula, control } = written('=');
    formula.point(at('price'));
    control.setRangeText('+', 8, 8, 'end');
    formula.onInput(control.value);
    formula.point(at('id'));
    expect(formula.text()).toBe('=[price]+[id]');
  });

  it('does not replace it when the cursor went elsewhere', () => {
    const { formula, control } = written('=');
    formula.point(at('price'));
    control.setSelectionRange(1, 1);
    formula.point(at('id'));
    expect(formula.text()).toBe('=[id][price]');
  });

  it('takes nothing where no value can come', () => {
    const { formula } = written('=(1)');
    expect(formula.takes(at('price'))).toBe(false);
    formula.point(at('price'));
    expect(formula.text()).toBe('=(1)');
  });
});
