import { type ListPart, LoadedList } from './loaded-list';

const SIZE = 3;

/** Entries `from` to `to`, which are their own keys. */
function numbers(from: number, to: number): readonly number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

/** A list that has the entries 1 to 6, in two blocks. */
function listOfSix(): LoadedList<number> {
  const list = new LoadedList<number>((entry) => entry);
  const first = list.add(list.startAgain(SIZE, 2, 0), { entries: [1, 2, 3], total: undefined });
  list.add(first.part, { entries: [4, 5, 6], total: undefined });
  return list;
}

describe('LoadedList: the blocks', () => {
  let list: LoadedList<number>;
  let start: ListPart<number>;

  beforeEach(() => {
    list = new LoadedList<number>((entry) => entry);
    start = list.startAgain(SIZE, 1, 0);
  });

  it('is complete with the blocks asked for, and goes on after them', () => {
    const step = list.add(start, { entries: [1, 2, 3], total: 9 });

    expect(step).toMatchObject({ hasEnded: false, isComplete: true });
    expect(list.pages).toBe(1);
    expect(list.goOn(step.part.entries, SIZE, 2)).toMatchObject({
      entries: [1, 2, 3],
      nextPage: 1,
    });
  });

  it('needs the next block until it has the pages asked for', () => {
    const step = list.add(list.startAgain(SIZE, 2, 0), { entries: [1, 2, 3], total: 9 });

    expect(step.isComplete).toBe(false);
    expect(list.pages).toBe(0);
  });

  it('needs the next block until it has the entries asked for', () => {
    const first = list.add(list.startAgain(SIZE, 1, 4), { entries: [1, 2, 3], total: 9 });
    const second = list.add(first.part, { entries: [4, 5, 6], total: 9 });

    expect(first.isComplete).toBe(false);
    expect(second).toMatchObject({ part: { entries: numbers(1, 6) }, isComplete: true });
  });

  it('ends at a block that is not full, and at the total', () => {
    expect(list.add(start, { entries: [1, 2], total: undefined }).hasEnded).toBe(true);
    expect(list.add(start, { entries: [1, 2, 3], total: 3 }).hasEnded).toBe(true);
  });

  it('leaves out entries that came already, and reads on past a block of them', () => {
    const first = list.add(start, { entries: [1, 2, 3], total: undefined });
    const shifted = list.add(first.part, { entries: [3, 4, 5], total: undefined });
    const again = list.add(shifted.part, { entries: [1, 4, 2], total: undefined });

    expect(shifted.part.entries).toEqual(numbers(1, 5));
    expect(again).toMatchObject({ hasEnded: false, isComplete: false });
  });

  it('ends when the server sends the same block again', () => {
    const first = list.add(start, { entries: [1, 2, 3], total: undefined });
    const again = list.add(first.part, { entries: [1, 2, 3], total: undefined });

    expect(again).toMatchObject({ hasEnded: true, isComplete: true });
  });
});

describe('LoadedList: changes', () => {
  it('goes on where the entries moved to when some were removed', () => {
    const list = listOfSix();

    list.change(numbers(1, 6), numbers(2, 6));

    expect(list.goOn(numbers(2, 6), SIZE, 3).nextPage).toBe(1);
  });

  it('goes on past the end when some were only added', () => {
    const list = listOfSix();

    list.change(numbers(1, 6), numbers(0, 6));

    expect(list.goOn(numbers(0, 6), SIZE, 3).nextPage).toBe(2);
  });

  it('does not count an entry without a key as one that left', () => {
    const list = new LoadedList<object>((entry) => entry);
    const entries = [{}, {}, {}];
    list.add(list.startAgain(SIZE, 1, 0), { entries, total: undefined });

    list.change(entries, [{}, {}, {}]);

    expect(list.goOn(entries, SIZE, 2).nextPage).toBe(1);
  });

  it('has fewer blocks when it is made shorter', () => {
    const list = listOfSix();

    expect(list.shorten(numbers(1, 6), SIZE, 1)).toEqual([1, 2, 3]);
    expect(list.pages).toBe(1);
    expect(list.goOn([1, 2, 3], SIZE, 2).nextPage).toBe(1);
  });
});
