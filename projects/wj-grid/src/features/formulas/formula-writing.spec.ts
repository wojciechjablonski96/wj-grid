import { signal } from '@angular/core';
import { WJ_GRID_FORMULAS_EN } from '../../core/i18n/formula-texts';
import type { FormulaEntry, FormulaReading } from '../../core/logic/formula-writing';
import { FormulaWriting } from './formula-writing';
import { SheetResults } from './sheet-results';
import {
  AMOUNT,
  type GivenSide,
  type Line,
  NAME,
  RATE,
  line,
  sheetSide,
} from './sheet-side.testing';

/* What people copy, fill and write (#887, D7, D9, D13, D15); on a grid: grid/formula-*.spec.ts. */

function writingOf(lines: readonly Line[], given: GivenSide = {}) {
  const rows = signal(lines);
  const writing = new FormulaWriting(
    new SheetResults(sheetSide(rows, given)),
    () => WJ_GRID_FORMULAS_EN,
  );
  const at = (index: number, columnId = 'amount') => ({ row: rows()[index], columnId });
  const lifted = (index: number) => writing.lift(at(index));
  const block = (...entries: readonly FormulaEntry[]): readonly FormulaReading[] =>
    writing.readBlock(entries);
  return { rows, writing, at, lifted, block };
}

const right = (stored: string, result: unknown): FormulaReading => ({
  stored,
  result,
  problem: null,
});

describe('FormulaWriting, for a block', () => {
  const LINES = [line(1, 10), line(2, 20), line(3, '=[amount]"1" * 2'), line(4, 40), line(5, 50)];

  it('lifts nothing from a cell without a formula, or a column without them', () => {
    const { writing, at } = writingOf([line(1, 10, '=1'), line(2, null)]);
    for (const place of [at(0), at(1), at(0, 'name')]) {
      expect(writing.lift(place)).toEqual({ lifted: null });
    }
  });

  it('moves the references by the distance between the rows', () => {
    const { at, lifted, block } = writingOf(LINES);
    const content = lifted(2);
    expect(block({ ...at(3), content }, { ...at(4), content })).toEqual([
      right('=[amount]"2" * 2', 40),
      // The formula of row 3 is not a part of the block, and gives 20.
      right('=[amount]"3" * 2', 40),
    ]);
  });

  it('refuses a reference that would leave the sheet', () => {
    const { at, lifted, block } = writingOf(LINES);
    expect(block({ ...at(1), content: lifted(2) })).toEqual([
      { stored: null, result: null, problem: null },
    ]);
  });

  it('keeps the distances of the moment of the copy', () => {
    const { rows, at, lifted, block } = writingOf(LINES);
    const content = lifted(2);
    rows.update((lines) => [line(9, 1), ...lines]);
    expect(block({ ...at(4), content })).toEqual([right('=[amount]"2" * 2', 40)]);
  });

  it('gives results with the whole block in place, its values too', () => {
    const { at, lifted, block } = writingOf(LINES);
    const [formula, value] = block(
      { ...at(3), content: lifted(2) },
      { ...at(1), content: { value: 7 } },
    );
    expect(formula).toEqual(right('=[amount]"2" * 2', 14));
    expect(value.result).toBe(7);
  });

  it('reads what the cells keep where a formula is refused', () => {
    const { at, block } = writingOf([line(1, 30), line(2, 5), line(3, 1)]);
    const readings = block(
      { ...at(2), content: { text: '=[Amount]2 - 1' } },
      { ...at(1), content: { text: '=[Amount]1 - 100' } },
      { ...at(0), content: { text: '="x"' } },
    );
    expect(readings.map(({ stored, result }) => [stored, result])).toEqual([
      ['=[amount]"2" - 1', -71],
      ['=[amount]"1" - 100', -70],
      [null, null],
    ]);
  });

  it('reads the others also when more than one is refused', () => {
    const { at, block } = writingOf([line(1, 30), line(2, 5), line(3, 1)]);
    const readings = block(
      { ...at(0), content: { text: '="x"' } },
      { ...at(1), content: { text: '=[Amount]1 & "x"' } },
      { ...at(2), content: { text: '=[Amount]2 * 2' } },
    );
    expect(readings.map(({ stored, result }) => [stored, result])).toEqual([
      [null, null],
      [null, null],
      ['=[amount]"2" * 2', 10],
    ]);
  });

  it('copies a key without a row as it is, with its error', () => {
    const { at, lifted, block } = writingOf([line(1, '=[amount]"8"'), line(2, 1)]);
    expect(block({ ...at(1), content: lifted(0) })).toMatchObject([
      {
        stored: '=[amount]"8"',
        result: null,
        problem: { text: 'There is no row “8”; texts are joined with &' },
      },
    ]);
  });

  it('writes a circle, whose cells show it', () => {
    const { at, block } = writingOf([line(1, 1), line(2, 2)]);
    const readings = block(
      { ...at(0), content: { text: '=[Amount]2' } },
      { ...at(1), content: { text: '=[Amount]1' } },
    );
    expect(readings.map(({ stored }) => stored)).toEqual(['=[amount]"2"', '=[amount]"1"']);
    expect(readings[0].problem?.text).toBe('This formula reads itself, also through others');
  });

  it.each(['=[Amount', '=[Cost]', '=[Amount]7', '=[Amount]"7"', '=[Name]', '="a"'])(
    'refuses the text %s',
    (text) => {
      const { at, block } = writingOf([line(1, 1), line(2, 2)]);
      const [reading] = block({ ...at(0), content: { text } });
      expect(reading.stored).toBeNull();
      expect(reading.problem).not.toBeNull();
    },
  );

  it('refuses a formula in a column without them', () => {
    const { at, block } = writingOf([line(1, 1)]);
    expect(block({ ...at(0, 'name'), content: { text: '="a"' } })[0].stored).toBeNull();
  });

  it('copies to a row outside the sheet only what names its own row', () => {
    const { at, lifted, block } = writingOf([
      line(1, '=[rate] * 2'),
      line(2, '=[amount]"1"'),
      line(3, '=[amount]$"1"'),
    ]);
    const outside = { row: line(99, null), columnId: 'amount' };
    expect(block({ ...outside, content: lifted(0) })).toEqual([right('=[rate] * 2', 6)]);
    expect(block({ ...outside, content: lifted(1) })[0].stored).toBeNull();
    expect(block({ ...outside, content: lifted(2) })).toEqual([right('=[amount]$"1"', 6)]);
    expect(at(0).columnId).toBe('amount');
  });
});

describe('FormulaWriting, for a field', () => {
  it('shows the formula of a cell, and nothing for a value', () => {
    const { writing, at } = writingOf([line(1, 5), line(2, '=[amount]"1" * 1.5')]);
    expect(writing.open(at(1)).shown).toBe('=[Amount]1 * 1.5');
    expect(writing.open(at(0)).shown).toBe('');
  });

  it('reads a text with its result', () => {
    const { writing, at } = writingOf([line(1, 5), line(2, 1)]);
    expect(writing.open(at(1)).read('=[Amount]1 * 3')).toEqual(right('=[amount]"1" * 3', 15));
  });

  it('says what is wrong, and where in the text as written', () => {
    const { writing, at } = writingOf([line(1, 5), line(2, 1, 'x')]);
    const draft = writing.open(at(1));
    expect(draft.read('=1 + [Name]1')).toEqual({
      stored: null,
      result: null,
      problem: { text: '“[Name]1” is text, not a number', start: 5, end: 12 },
    });
    expect(draft.read('=[Amount]2').problem?.text).toBe(
      'This formula reads itself, also through others',
    );
    expect(draft.read('=[Amount]2').stored).toBeNull();
  });

  it('accepts a right formula that reads a wrong cell, and says so', () => {
    const { writing, at } = writingOf([line(1, '=1 / "a"'), line(2, 1)]);
    expect(writing.open(at(1)).read('=2 * [Amount]1')).toEqual({
      stored: '=2 * [amount]"1"',
      result: null,
      problem: { text: '[Amount]1 cannot be calculated', start: 5, end: 14 },
    });
  });

  it('accepts a missing key only when it was in the text', () => {
    const { writing, at } = writingOf([line(1, '=[amount]"8"'), line(2, 1)]);
    const draft = writing.open(at(0));
    expect(draft.read('=[Amount]"8" + 1').stored).toBe('=[amount]"8" + 1');
    expect(draft.read('=[Amount]"8" + [Amount]"9"').stored).toBeNull();
  });

  it('refuses the key of a row that went while it was open', () => {
    const { rows, writing, at } = writingOf([line(1, 5), line(2, 1)]);
    const draft = writing.open(at(0));
    rows.update(([first]) => [first]);
    expect(draft.read('=[Amount]2')).toEqual({
      stored: null,
      result: null,
      problem: { text: 'There is no row “2”; texts are joined with &', start: 1, end: 10 },
    });
  });

  it('refuses it also after a missing key that was in the text', () => {
    const { rows, writing, at } = writingOf([line(1, '=[amount]"8"'), line(2, 1)]);
    const draft = writing.open(at(0));
    rows.update(([first]) => [first]);
    const { stored, problem } = draft.read('=[Amount]"8" + [Amount]2');
    expect(stored).toBeNull();
    expect(problem).toEqual({
      text: 'There is no row “2”; texts are joined with &',
      start: 15,
      end: 24,
    });
  });

  it('keeps the addresses of the moment it was opened, until it is closed', () => {
    const { rows, writing, at } = writingOf([line(1, 5), line(2, '=1 / "a"'), line(3, 1)]);
    const draft = writing.open(at(2));
    const added = line(9, 100);
    rows.update(([first, ...others]) => [added, { ...first, amount: 6 }, ...others]);
    expect(rows().map((row) => writing.addressOf(row))).toEqual([null, 1, 2, 3]);
    expect(draft.read('=[Amount]1 * 2')).toEqual(right('=[amount]"1" * 2', 12));
    expect(draft.read('=[Amount]2').problem?.text).toBe('[Amount]2 cannot be calculated');
    draft.close();
    expect(rows().map((row) => writing.addressOf(row))).toEqual([1, 2, 3, 4]);
  });

  it('puts the text in its row also when that is another object by now', () => {
    const { rows, writing, at } = writingOf([line(1, 5), line(2, 1)]);
    const draft = writing.open(at(1));
    rows.update(([first, second]) => [first, { ...second, name: 'new' }]);
    expect(draft.read('=[Amount]2').problem?.text).toBe(
      'This formula reads itself, also through others',
    );
  });

  it('goes on without keys, where a formula names its own row only', () => {
    const { rows, writing, at } = writingOf([line(1, 5)], { hasRowId: false });
    const draft = writing.open(at(0));
    rows.update((lines) => [line(9, 1), ...lines]);
    expect(draft.read('=[Rate] * 2')).toEqual(right('=[rate] * 2', 6));
    expect(rows().map((row) => writing.addressOf(row))).toEqual([1, 2]);
  });

  it('reads a day and a text in columns of those kinds', () => {
    const columns = [{ ...AMOUNT, type: 'date' } as const, { ...NAME, formulas: true }];
    const { writing, at } = writingOf([line(1, null, 'a')], { columns });
    expect(writing.open(at(0)).read('=DATE(2026, 3, 1)').result).toBe('2026-03-01');
    expect(writing.open(at(0, 'name')).read('="a" & "b"').result).toBe('ab');
  });
});

describe('FormulaWriting, for a press on a cell (#887, D20)', () => {
  const LINES = [line(1, 10, 'Lamp'), line(2, 20), line(3, '=[amount]"1" * 2')];
  const AT_SIGN = { start: 1, end: 1 };

  it('names a cell of the same row by its column, and another one by its number too', () => {
    const { writing, at } = writingOf(LINES);
    const draft = writing.open(at(1));
    expect(draft.referenceTo(at(1, 'name'), '=', AT_SIGN)).toBe('[Name]');
    expect(draft.referenceTo(at(0, 'name'), '=', AT_SIGN)).toBe('[Name]1');
    expect(draft.referenceTo(at(2), '=', AT_SIGN)).toBe('[Amount]3');
  });

  it('writes what the formula understands', () => {
    const { writing, at } = writingOf(LINES);
    const draft = writing.open(at(1));
    expect(draft.read(`=${draft.referenceTo(at(0), '=', AT_SIGN)}`)).toEqual(
      right('=[amount]"1"', 10),
    );
  });

  it('names nothing where no value can come', () => {
    const { writing, at } = writingOf(LINES);
    const draft = writing.open(at(1));
    expect(draft.referenceTo(at(0), '=1', { start: 2, end: 2 })).toBeNull();
  });

  it('names no cell of a column without values, or of a row that is not in the sheet', () => {
    const { writing, at } = writingOf(LINES);
    const draft = writing.open(at(1));
    expect(draft.referenceTo(at(0, 'number'), '=', AT_SIGN)).toBeNull();
    const other = { row: line(9, 1), columnId: 'amount' };
    expect(draft.referenceTo(other, '=', AT_SIGN)).toBeNull();
  });

  it('names no other row without `rowId`', () => {
    const { writing, at } = writingOf([line(1, 10), line(2, 20)], { hasRowId: false });
    const draft = writing.open(at(1));
    expect(draft.referenceTo(at(0), '=', AT_SIGN)).toBeNull();
    expect(draft.referenceTo(at(1, 'name'), '=', AT_SIGN)).toBe('[Name]');
  });

  it('has no address for a copy of a row, and no reference to it (#991)', () => {
    const { rows, writing, at } = writingOf([line(1, 5), line(2, 1)]);
    const copy = { ...rows()[0], amount: 7 };
    const draft = writing.open(at(1));
    expect(writing.addressOf(copy)).toBeNull();
    expect(draft.referenceTo({ row: copy, columnId: 'amount' }, '=', AT_SIGN)).toBeNull();
    rows.update(([first, second]) => [{ ...first }, second]);
    expect(writing.addressOf(rows()[0])).toBe(1);
    expect(draft.referenceTo(at(0), '=', AT_SIGN)).toBe('[Amount]1');
  });

  it('takes a copy of a row for another row than the original, when it writes in it (#991)', () => {
    const rate = { ...RATE, value: ({ name }: Line) => Number(name) };
    const { rows, writing, at } = writingOf([line(1, 5, '3')], { columns: [AMOUNT, rate] });
    const copy = { ...rows()[0], name: '100' };
    const draft = writing.open({ row: copy, columnId: 'amount' });
    expect(draft.referenceTo({ row: copy, columnId: 'rate' }, '=', AT_SIGN)).toBe('[Rate]');
    expect(draft.referenceTo(at(0, 'rate'), '=', AT_SIGN)).toBe('[Rate]1');
    expect(draft.read('=[Rate] * 2').result).toBe(200);
    const nextCopy = { ...copy };
    expect(draft.referenceTo({ row: nextCopy, columnId: 'rate' }, '=', AT_SIGN)).toBe('[Rate]');
  });

  it('names the cells of a row outside the sheet only for that row', () => {
    const { writing } = writingOf(LINES);
    const row = line(9, 1);
    const draft = writing.open({ row, columnId: 'amount' });
    expect(draft.referenceTo({ row, columnId: 'name' }, '=', AT_SIGN)).toBe('[Name]');
  });

  it('keeps the numbers of the moment the field opened, and finds the rows by their keys', () => {
    const { rows, writing, at } = writingOf(LINES);
    const draft = writing.open(at(1));
    rows.set([line(9, 1), ...LINES.map((given) => ({ ...given }))]);
    expect(draft.referenceTo(at(3), '=', AT_SIGN)).toBe('[Amount]3');
    expect(draft.referenceTo(at(2, 'name'), '=', AT_SIGN)).toBe('[Name]');
    expect(draft.referenceTo(at(0), '=', AT_SIGN)).toBeNull();
  });
});
