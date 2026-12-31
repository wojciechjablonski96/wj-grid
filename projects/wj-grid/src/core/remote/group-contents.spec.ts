import type { RemoteOwner, RemoteView } from '../contracts/remote-port';
import { SentGroup } from '../logic/place-in-groups';
import { GroupContents } from './group-contents';
import type { TopEntries } from './remote-contents';
import type { BlockHandler, BlockRequest, RemoteBlock } from './remote-reader';

/* What was read of the groups of a server (#785, D4). */

interface Order {
  readonly id: number;
  readonly country: string;
  readonly status?: string;
}

const SIZE = 2;

const pathOf = (...steps: readonly (readonly [string, string])[]): string => JSON.stringify(steps);
const countryPath = (country: string): string => pathOf(['country', country]);

const sentCountry = (country: string, count: number): SentGroup =>
  new SentGroup([{ columnId: 'country', key: country }], count, null, {});
const sentStatus = (country: string, status: string, count: number): SentGroup =>
  new SentGroup(
    [
      { columnId: 'country', key: country },
      { columnId: 'status', key: status },
    ],
    count,
    null,
    {},
  );

const order = (id: number, country: string, status?: string): Order => ({ id, country, status });

/** One page of groups, or all of them; `kept` are those of the other pages. */
const contentOf = (
  groups: readonly SentGroup[],
  kept: readonly SentGroup[] = [],
): TopEntries<Order> => ({
  shown: { entries: groups, blocks: 1, total: groups.length, hasEnded: true },
  kept: [...groups, ...kept],
});

function viewBy(...groupBy: readonly string[]): RemoteView {
  return { groupBy, pivot: null, page: 0, size: SIZE } as Partial<RemoteView> as RemoteView;
}

interface Call extends BlockRequest {
  readonly handler: BlockHandler<Order>;
  isGivenUp: boolean;
}

interface Setup {
  readonly contents: GroupContents<Order>;
  readonly calls: Call[];
  readonly read: string[];
  readonly failed: unknown[];
}

function setUp(answerAtOnce?: (request: BlockRequest) => Partial<RemoteBlock<Order>>): Setup {
  const calls: Call[] = [];
  const read: string[] = [];
  const failed: unknown[] = [];
  const reader = {
    read: (request: BlockRequest, handler: BlockHandler<Order>) => {
      const call = { ...request, handler, isGivenUp: false };
      calls.push(call);
      if (answerAtOnce) {
        handler.next(blockOf(answerAtOnce(request)));
      }
      return () => {
        call.isGivenUp = true;
      };
    },
  };
  const owner = {
    rowKey: (row: Order) => row.id,
    pathOf: (row: Order, columnIds: readonly string[]) =>
      JSON.stringify(columnIds.map((id) => [id, row[id as 'country' | 'status']])),
    contentRead: (path: string) => read.push(path),
    contentFailed: (_: string, reason: unknown) => failed.push(reason),
  } as Partial<RemoteOwner> as RemoteOwner;
  return { contents: new GroupContents<Order>(reader, SIZE, () => owner), calls, read, failed };
}

const blockOf = (block: Partial<RemoteBlock<Order>>): RemoteBlock<Order> => ({
  entries: [],
  total: undefined,
  rowCount: undefined,
  ...block,
});

const answer = ({ handler }: Call, entries: readonly (Order | SentGroup)[], total?: number): void =>
  handler.next(blockOf({ entries, total }));

const idsOf = ({ contents }: Setup): readonly number[] => contents.rows()!.map(({ id }) => id);

function showCountries(setup: Setup): void {
  const groups = [sentCountry('France', 4), sentCountry('Italy', 3)];
  setup.contents.start(viewBy('country'), contentOf(groups));
}

describe('GroupContents: blocks', () => {
  it('asks for a block of a group, once', () => {
    const setup = setUp();
    showCountries(setup);
    setup.contents.ask(countryPath('Italy'));
    setup.contents.ask(countryPath('Italy'));
    expect(setup.calls).toHaveLength(1);
    expect(setup.calls[0]).toMatchObject({
      content: countryPath('Italy'),
      page: 0,
      size: SIZE,
    });
    expect(setup.contents.pending().get(countryPath('Italy'))).toBe('loading');
  });

  it('goes on until a block that is not full, and asks no more', () => {
    const setup = setUp();
    showCountries(setup);
    const italy = countryPath('Italy');
    setup.contents.ask(italy);
    answer(setup.calls[0], [order(1, 'Italy'), order(2, 'Italy')]);
    expect(setup.contents.sent()!.contents.get(italy)).toMatchObject({
      blocks: 1,
      hasEnded: false,
      isOld: false,
    });
    setup.contents.ask(italy);
    expect(setup.calls[1].page).toBe(1);
    answer(setup.calls[1], [order(3, 'Italy')]);
    setup.contents.ask(italy);
    expect(setup.calls).toHaveLength(2);
    expect(idsOf(setup)).toEqual([1, 2, 3]);
    expect(setup.read).toEqual([italy, italy]);
    expect(setup.contents.pending().size).toBe(0);
  });

  it('has the rows in the order of the groups, not of the answers', () => {
    const setup = setUp();
    showCountries(setup);
    setup.contents.ask(countryPath('Italy'));
    setup.contents.ask(countryPath('France'));
    answer(setup.calls[0], [order(3, 'Italy')]);
    answer(setup.calls[1], [order(1, 'France')]);
    expect(idsOf(setup)).toEqual([1, 3]);
  });

  it('takes answers that come at once, block after block', () => {
    const setup = setUp(({ page }) => ({ entries: page < 2 ? [order(page, 'Italy')] : [] }));
    showCountries(setup);
    setup.contents.ask(countryPath('Italy'));
    expect(idsOf(setup)).toEqual([0]);
    expect(setup.contents.pending().size).toBe(0);
  });

  it('reads on past a block that repeats what is there, and gives up only the last request', () => {
    const setup = setUp();
    showCountries(setup);
    const italy = countryPath('Italy');
    const italians = [1, 2, 3, 4].map((id) => order(id, 'Italy'));
    setup.contents.ask(italy);
    answer(setup.calls[0], italians.slice(0, 2), 9);
    setup.contents.ask(italy);
    answer(setup.calls[1], italians.slice(2), 9);
    setup.contents.change((rows) => rows.slice(1));
    // The rows moved up by one on a server that has the change: this one does not have it yet.
    setup.contents.ask(italy);
    answer(setup.calls[2], italians.slice(2), 9);
    expect(setup.calls.map(({ page }) => page)).toEqual([0, 1, 1, 2]);
    expect(setup.read).toEqual([italy, italy]);
    setup.contents.giveUp(italy);
    expect(setup.calls.map(({ isGivenUp }) => isGivenUp)).toEqual([false, false, false, true]);
    expect(setup.contents.pending().size).toBe(0);
  });

  it('keeps what is there after a failure, says it, and asks the same block again', () => {
    const setup = setUp();
    showCountries(setup);
    const italy = countryPath('Italy');
    setup.contents.ask(italy);
    answer(setup.calls[0], [order(1, 'Italy'), order(2, 'Italy')]);
    setup.contents.ask(italy);
    setup.calls[1].handler.error('offline');
    expect(setup.failed).toEqual(['offline']);
    expect(setup.contents.pending().get(italy)).toBe('failed');
    expect(idsOf(setup)).toEqual([1, 2]);
    setup.contents.ask(italy);
    expect(setup.calls[2].page).toBe(1);
  });
});

describe('GroupContents: groups in groups', () => {
  function showStatuses(setup: Setup): void {
    setup.contents.start(viewBy('country', 'status'), contentOf([sentCountry('Italy', 3)]));
    setup.contents.ask(countryPath('Italy'));
    answer(setup.calls[0], [sentStatus('Italy', 'open', 2), sentStatus('Italy', 'paid', 1)], 2);
  }

  it('has the inner groups, and no rows until one of them is asked for', () => {
    const setup = setUp();
    showStatuses(setup);
    const { groups } = setup.contents.sent()!.contents.get(countryPath('Italy'))!;
    expect(groups.map(({ steps }) => steps[1].key)).toEqual(['open', 'paid']);
    expect(idsOf(setup)).toEqual([]);
    setup.contents.ask(groups[1].path);
    answer(setup.calls[1], [order(9, 'Italy', 'paid')], 1);
    expect(idsOf(setup)).toEqual([9]);
  });

  it('gives up what is asked in a group with the group', () => {
    const setup = setUp();
    showStatuses(setup);
    setup.contents.ask(pathOf(['country', 'Italy'], ['status', 'open']));
    setup.contents.giveUp(countryPath('Italy'));
    expect(setup.calls[1].isGivenUp).toBe(true);
    expect(setup.contents.pending().size).toBe(0);
  });
});

describe('GroupContents: changes', () => {
  function showLoaded(): Setup {
    const setup = setUp();
    showCountries(setup);
    setup.contents.ask(countryPath('France'));
    setup.contents.ask(countryPath('Italy'));
    answer(setup.calls[0], [order(1, 'France'), order(2, 'France')]);
    answer(setup.calls[1], [order(5, 'Italy'), order(6, 'Italy')]);
    return setup;
  }

  const countsOf = ({ contents }: Setup): readonly (number | undefined)[] =>
    ['France', 'Italy'].map((country) => contents.sent()!.counts.get(countryPath(country)));

  it('takes a row whose value changed to its new group, after the rows there', () => {
    const setup = showLoaded();
    const left = setup.contents.change((rows) =>
      rows.map((row) => (row.id === 1 ? order(1, 'Italy') : row)),
    );
    expect(left?.map(({ path }) => path)).toEqual([countryPath('France'), countryPath('Italy')]);
    expect(idsOf(setup)).toEqual([2, 5, 6, 1]);
    expect(countsOf(setup)).toEqual([3, 4]);
  });

  it('counts a row that is added, and one that is removed', () => {
    const setup = showLoaded();
    setup.contents.change((rows) => [...rows.filter(({ id }) => id !== 1), order(7, 'Italy')]);
    expect(idsOf(setup)).toEqual([2, 5, 6, 7]);
    expect(countsOf(setup)).toEqual([3, 4]);
  });

  it('does nothing when the app gives the same list', () => {
    const setup = showLoaded();
    const sent = setup.contents.sent();
    expect(setup.contents.change((rows) => rows)).toBeNull();
    expect(setup.contents.sent()).toBe(sent);
  });

  it('asks again for what is under way, as its answer would undo the change', () => {
    const setup = showLoaded();
    setup.contents.ask(countryPath('France'));
    setup.contents.change((rows) => rows.slice(1));
    expect(setup.calls[2].isGivenUp).toBe(true);
    expect(setup.calls[3].content).toBe(countryPath('France'));
  });

  it('takes a row that comes for a group out of the one that had it', () => {
    const setup = showLoaded();
    setup.contents.ask(countryPath('Italy'));
    answer(setup.calls[2], [order(1, 'Italy')]);
    expect(idsOf(setup)).toEqual([2, 5, 6, 1]);
  });

  it('leaves a row where its values say when a server sends it for another group', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const setup = setUp();
    const { contents, calls } = setup;
    showCountries(setup);
    const first = [order(1, 'Italy'), order(2, 'Italy')];
    contents.ask(countryPath('Italy'));
    answer(calls[0], first);
    contents.ask(countryPath('France'));
    answer(calls[1], first);
    contents.ask(countryPath('France'));
    answer(calls[2], first);
    expect(contents.sent()!.places.get(1)?.group).toBe(countryPath('Italy'));
    expect(idsOf(setup)).toEqual([1, 2]);
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
    contents.ask(countryPath('France'));
    expect(calls).toHaveLength(3);
  });

  it('drops the content with the groups, and what is under way', () => {
    const setup = showLoaded();
    setup.contents.ask(countryPath('France'));
    showCountries(setup);
    expect(setup.calls[2].isGivenUp).toBe(true);
    expect(idsOf(setup)).toEqual([]);
    setup.contents.clear();
    expect(setup.contents.sent()).toBeNull();
    setup.contents.ask(countryPath('France'));
    expect(setup.calls).toHaveLength(3);
  });

  it('keeps the content when more groups come', () => {
    const setup = showLoaded();
    const groups = ['France', 'Italy', 'Spain'].map((country) => sentCountry(country, 4));
    setup.contents.show(viewBy('country'), contentOf(groups));
    expect(idsOf(setup)).toEqual([1, 2, 5, 6]);
  });
});

describe('GroupContents: a reload', () => {
  const FRANCE = countryPath('France');
  const reload = ({ contents }: Setup, ...groups: readonly SentGroup[]): void =>
    contents.startAgain(viewBy('country'), contentOf(groups));
  const isOld = ({ contents }: Setup, path: string): boolean | undefined =>
    contents.sent()!.contents.get(path)?.isOld;

  /** Three rows of France are here, of its four, and those of Italy. */
  function showThree(): Setup {
    const setup = setUp();
    showCountries(setup);
    setup.contents.ask(FRANCE);
    answer(setup.calls[0], [order(1, 'France'), order(2, 'France')]);
    setup.contents.ask(FRANCE);
    answer(setup.calls[1], [order(3, 'France')]);
    setup.contents.ask(countryPath('Italy'));
    answer(setup.calls[2], [order(5, 'Italy')]);
    setup.calls.length = 0;
    return setup;
  }

  it('keeps the rows, old, under the new counts', () => {
    const setup = showThree();
    reload(setup, sentCountry('France', 9), sentCountry('Italy', 1));
    expect(idsOf(setup)).toEqual([1, 2, 3, 5]);
    expect(setup.contents.sent()!.counts.get(FRANCE)).toBe(9);
    expect([isOld(setup, FRANCE), isOld(setup, countryPath('Italy'))]).toEqual([true, true]);
  });

  it('drops the rows of a group that is gone, and what failed for it', () => {
    const setup = showThree();
    reload(setup, sentCountry('Italy', 1));
    expect(idsOf(setup)).toEqual([5]);
    expect(setup.contents.pending().size).toBe(0);
  });

  it('puts as many rows as there were in their place, in one step', () => {
    const setup = showThree();
    reload(setup, sentCountry('France', 9), sentCountry('Italy', 1));
    setup.contents.ask(FRANCE);
    answer(setup.calls[0], [order(11, 'France'), order(12, 'France')]);
    expect(idsOf(setup)).toEqual([1, 2, 3, 5]);
    answer(setup.calls[1], [order(13, 'France'), order(14, 'France')]);
    expect(setup.calls.map(({ page }) => page)).toEqual([0, 1]);
    expect(idsOf(setup)).toEqual([11, 12, 13, 14, 5]);
    expect(isOld(setup, FRANCE)).toBe(false);
  });

  it('keeps the old rows when it fails, says it, and asks for all of them again', () => {
    const setup = showThree();
    reload(setup, sentCountry('France', 9), sentCountry('Italy', 1));
    setup.contents.ask(FRANCE);
    setup.calls[0].handler.error('offline');
    expect(idsOf(setup)).toEqual([1, 2, 3, 5]);
    expect(setup.contents.pending().get(FRANCE)).toBe('failed');
    expect(setup.contents.sent()!.contents.get(FRANCE)?.hasEnded).toBe(false);
    setup.contents.ask(FRANCE);
    expect(setup.calls[1].page).toBe(0);
  });

  it('says nothing of what is pending when there was nothing', () => {
    const { contents } = setUp();
    const before = contents.pending();
    contents.clear();
    expect(contents.pending()).toBe(before);
  });

  it('forgets a failure of before', () => {
    const setup = setUp();
    showCountries(setup);
    setup.contents.ask(FRANCE);
    setup.calls[0].handler.error('offline');
    expect(setup.contents.pending().size).toBe(1);
    reload(setup, sentCountry('France', 4), sentCountry('Italy', 1));
    expect(setup.contents.pending().size).toBe(0);
  });
});

describe('GroupContents: pages of groups', () => {
  const [france, italy, spain] = ['France', 'Italy', 'Spain'].map((name) => sentCountry(name, 4));
  const asked = ({ calls }: Setup): readonly unknown[] => calls.map(({ content }) => content);

  function showFrance(): Setup {
    const setup = setUp();
    setup.contents.start(viewBy('country'), contentOf([france]));
    setup.contents.ask(france.path);
    answer(setup.calls[0], [order(1, 'France'), order(2, 'France')]);
    return setup;
  }

  it('has the rows of the groups on the page, and keeps those of the kept pages', () => {
    const setup = showFrance();
    setup.contents.show(viewBy('country'), contentOf([italy], [france]));
    expect(idsOf(setup)).toEqual([]);
    setup.contents.show(viewBy('country'), contentOf([france], [italy]));
    expect(idsOf(setup)).toEqual([1, 2]);
    expect(asked(setup)).toEqual([france.path]);
  });

  it('drops the rows with the page that goes', () => {
    const setup = showFrance();
    setup.contents.show(viewBy('country'), contentOf([italy], [spain]));
    setup.contents.show(viewBy('country'), contentOf([france], [italy]));
    expect(idsOf(setup)).toEqual([]);
  });

  it('drops the rows of the other pages when they are forgotten', () => {
    const setup = showFrance();
    setup.contents.show(viewBy('country'), contentOf([italy], [france]));
    setup.contents.forgetElsewhere();
    setup.contents.show(viewBy('country'), contentOf([france]));
    expect(idsOf(setup)).toEqual([]);
  });

  it('gives up what is asked for the other pages when they are forgotten', () => {
    const setup = showFrance();
    setup.contents.ask(france.path);
    setup.contents.show(viewBy('country'), contentOf([italy], [france]));
    setup.contents.ask(france.path);
    const isUnderWay = setup.contents.pending().size > 0;
    setup.contents.forgetElsewhere();
    expect([isUnderWay, setup.contents.pending().size]).toEqual([true, 0]);
  });
});

describe('GroupContents: a pivot', () => {
  it('says that it is one, and asks for groups but for nothing in the innermost', () => {
    const setup = setUp();
    const view = { ...viewBy('country', 'status'), pivot: {} } as RemoteView;
    const [italy, open] = [countryPath('Italy'), pathOf(['country', 'Italy'], ['status', 'open'])];
    setup.contents.start(view, contentOf([sentCountry('Italy', 3)]));
    setup.contents.ask(italy);
    answer(setup.calls[0], [sentStatus('Italy', 'open', 3)]);
    setup.contents.ask(open);
    expect(setup.calls).toHaveLength(1);
    expect(setup.contents.pending().size).toBe(0);
    expect(setup.contents.sent()).toMatchObject({ isPivot: true });
    expect(setup.contents.sent()!.contents.has(open)).toBe(false);
  });

  it('is none without the question of a pivot', () => {
    const setup = setUp();
    showCountries(setup);
    expect(setup.contents.sent()!.isPivot).toBe(false);
  });
});
