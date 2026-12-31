import type { TemplateRef } from '@angular/core';
import type { FormulaReading } from '../../core/logic/formula-writing';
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

function field(shown: string, parts: Partial<FormulaFieldParts> = {}): FormulaField {
  return new FormulaField({
    draft: { shown, read },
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
