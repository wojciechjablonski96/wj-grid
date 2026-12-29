import { type WritableSignal, signal } from '@angular/core';
import { textFold } from '../../core/logic/text-fold';
import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import type { WjGridEditorOption } from '../../core/model/wj-grid-editor-base';
import { OptionList } from './option-list';

/* The open list of a cell edited by searching (#786, D4 to D6). */

const CITIES: readonly WjGridEditorOption[] = [
  { value: 1, label: 'Ancona' },
  { value: 2, label: 'Milan' },
  { value: 3, label: 'Rome' },
  { value: 4, label: 'Rome North' },
];

let value: WritableSignal<unknown>;
let waiting: (() => string) | null;

interface Opening {
  readonly options?: readonly WjGridEditorOption[];
  readonly value?: unknown;
  readonly shown?: string;
  readonly isTyped?: boolean;
}

function open({ options = CITIES, shown = 'Shown', isTyped = false, ...rest }: Opening = {}) {
  value = signal<unknown>('value' in rest ? rest.value : 3);
  waiting = null;
  return new OptionList({
    options,
    shown,
    isTyped,
    value,
    fold: textFold('en'),
    announcer: { announceLater: (text) => (waiting = text) },
    texts: () => WJ_GRID_EN.texts,
  });
}

function activeLabel(list: OptionList): string | undefined {
  return list.found()[list.active()]?.label;
}

const labels = (list: OptionList): string[] => list.found().map(({ label }) => label);

describe('OptionList: opening', () => {
  it('starts with the label of the option that has the value, and with every option', () => {
    const list = open();
    expect(list.start).toBe('Rome');
    expect(labels(list)).toHaveLength(4);
    expect(activeLabel(list)).toBe('Rome');
    expect(list.checked()).toBe(2);
  });

  it('starts with the text of the cell for a value that no option has, and none is active', () => {
    const list = open({ value: 9 });
    expect(list.start).toBe('Shown');
    expect(list.active()).toBe(-1);
    expect(list.checked()).toBe(-1);
  });

  it('starts empty when typing opens it', () => {
    const list = open({ isTyped: true });
    expect(list.start).toBe('');
    expect(activeLabel(list)).toBe('Rome');
  });

  it('says no number', () => {
    open();
    expect(waiting).toBeNull();
  });
});

describe('OptionList: typing', () => {
  it('shows the options found, and makes the first one active', () => {
    const list = open();
    list.type('  AN ');
    expect(labels(list)).toEqual(['Ancona', 'Milan']);
    expect(activeLabel(list)).toBe('Ancona');
  });

  it('shows every option again for no text and for the text it opened with', () => {
    const list = open();
    for (const text of ['', ' ', 'Rome', 'Rome ']) {
      list.type('mil');
      list.type(text);
      expect(labels(list)).toHaveLength(4);
      expect(activeLabel(list)).toBe('Rome');
    }
  });

  it('has no active option when nothing is found', () => {
    const list = open();
    list.type('zzz');
    expect(list.found()).toEqual([]);
    expect(list.active()).toBe(-1);
  });

  it('takes the option of the cell among equal labels', () => {
    const list = open({
      options: [
        { value: 1, label: 'Rome' },
        { value: 2, label: 'Rome' },
      ],
      value: 2,
    });
    list.type('rome');
    expect(list.active()).toBe(1);
  });

  it('follows the value the cell has now', () => {
    const list = open();
    value.set(1);
    expect(activeLabel(list)).toBe('Ancona');
    expect(list.checked()).toBe(0);
  });

  it('says how many were found once typing rests, and nothing after the end', () => {
    const list = open();
    list.type('an');
    expect(waiting!()).toBe('2 options found');
    list.type('rome n');
    expect(waiting!()).toBe('1 option found');
    list.type('zzz');
    expect(waiting!()).toBe('No options');
    list.end();
    expect(waiting!()).toBe('');
  });

  it('says nothing more after the end: what waits may be "Changed"', () => {
    const list = open();
    list.end();
    list.type('an');
    expect(waiting).toBeNull();
  });
});

describe('OptionList: moving', () => {
  it('goes to the next and the previous one, and not round', () => {
    const list = open({ value: 1 });
    list.move(-1);
    expect(list.active()).toBe(0);
    list.move(1);
    expect(list.active()).toBe(1);
    list.move(10);
    list.move(1);
    expect(list.active()).toBe(3);
  });

  it.each([
    [1, 0],
    [10, 0],
    [-1, 3],
    [-10, 3],
  ])('from none, a step of %i goes to option %i', (step, index) => {
    const list = open({ value: 9 });
    list.move(step);
    expect(list.active()).toBe(index);
  });

  it('is forgotten by typing', () => {
    const list = open();
    list.type('rome');
    list.move(1);
    expect(activeLabel(list)).toBe('Rome North');
    list.type('rom');
    expect(activeLabel(list)).toBe('Rome');
  });

  it('stays when an input method confirms the text there is', () => {
    const list = open();
    expect(list.type('rome')).toBe(true);
    list.move(1);
    expect(list.type('rome')).toBe(false);
    expect(activeLabel(list)).toBe('Rome North');
  });

  it('does nothing in an empty list', () => {
    const list = open();
    list.type('zzz');
    list.move(1);
    expect(list.active()).toBe(-1);
  });
});

describe('OptionList: the choice', () => {
  const ENDS = ['chosen', 'left'] as const;

  it.each(ENDS)('is nothing when the user did nothing (%s)', (end) => {
    expect(open().choice(end)).toBeUndefined();
    expect(open({ value: 9 }).choice(end)).toBeUndefined();
    expect(open({ options: [] }).choice(end)).toBeUndefined();
  });

  it.each(ENDS)('is nothing for no text (%s)', (end) => {
    const list = open({ value: 9 });
    list.type('');
    expect(list.choice(end)).toBeUndefined();
  });

  it.each(ENDS)('is missing when nothing is found (%s)', (end) => {
    const list = open();
    list.type('zzz');
    expect(list.choice(end)).toEqual({ missing: 'none' });
  });

  it.each(ENDS)('is nothing for the option the cell has (%s)', (end) => {
    const list = open();
    list.type('rom');
    expect(list.choice(end)).toBeUndefined();
  });

  it.each(ENDS)('is the option the user moved to (%s)', (end) => {
    const list = open();
    list.move(1);
    expect(list.choice(end)).toEqual({ value: 4 });
  });

  it.each(ENDS)('is the option whose label is the text (%s)', (end) => {
    const list = open();
    list.type(' milan ');
    expect(list.choice(end)).toEqual({ value: 2 });
  });

  it('is the first one found for a key or a click, and missing when focus leaves', () => {
    const list = open();
    list.type('an');
    expect(list.choice('chosen')).toEqual({ value: 1 });
    expect(list.choice('left')).toEqual({ missing: 'none' });
  });

  it('is the option pressed', () => {
    const list = open();
    list.type('an');
    list.moveTo(1);
    expect(list.choice('left')).toEqual({ value: 2 });
  });

  it.each([null, undefined])('may be the value %s', (none) => {
    const list = open({ options: [{ value: none, label: 'None' }, ...CITIES] });
    list.type('none');
    expect(list.choice('chosen')).toEqual({ value: none });
  });
});
