import { testReader } from './formula-sheet.testing';

describe('FormulaReader', () => {
  it('lists what a formula names in the order of its text', () => {
    const { references, problem } = testReader().read('=[n]"1" + SUM([m]"2":[m], [x])', 'number');
    expect(problem).toBeNull();
    expect(references.map(({ kind, id, start }) => [kind, id, start])).toEqual([
      ['column', 'n', 1],
      ['range', 'm', 14],
      ['column', 'x', 26],
    ]);
  });

  it.each([
    ['=', 'empty', 0],
    ['=1+', 'missing-value', 0],
    ['=[z]', 'column', 1],
    ['=[t]', 'kind', 1],
    ['=SUM([t]"1":[t]"2")', 'kind', 5],
    ['=[n]"1":[n]"2"', 'range-use', 1],
    ['=[n]"1":[m]"2"', 'range', 1],
    ['=SUM([n])', 'arguments', 1],
    ['=SUM([n]"1":[n])', undefined, undefined],
    ['=""', undefined, undefined],
  ])('%s: %s', (text, code, start) => {
    const { problem } = testReader().read(text, 'number');
    expect(problem?.code).toBe(code);
    if (start) {
      expect(problem?.start).toBe(start);
    }
  });

  it('keeps the references of a formula whose kinds are wrong', () => {
    const { references, valueOf } = testReader().read('=[n]"1" + [t]', 'number');
    expect(references).toHaveLength(2);
    expect(valueOf).toBeNull();
  });

  it('reads a text once for each kind', () => {
    const reader = testReader();
    const formula = reader.read('=""', 'number');
    expect(reader.read('=""', 'number')).toBe(formula);
    expect(reader.read('=""', 'text')).not.toBe(formula);
  });

  it('keeps a text as long as a cell has it', () => {
    const reader = testReader();
    const formula = reader.read('=1', 'number');
    reader.startRevision();
    expect(reader.read('=1', 'number')).toBe(formula);
    reader.startRevision();
    reader.startRevision();
    expect(reader.read('=1', 'number')).not.toBe(formula);
  });
});
