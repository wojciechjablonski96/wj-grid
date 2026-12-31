import type { PivotQuestion, RemoteView } from '../contracts/remote-port';
import { GroupRow } from '../logic/group-rows';
import { PivotAnswers } from './pivot-answers';
import type { PivotColumns } from './pivot-columns';

/* Which columns a server gave a pivot, and what for (#889, D10). */

const PIVOT: PivotQuestion = {
  columns: ['year'],
  values: [{ columnId: 'hours', chosen: null, aggregate: 'sum' }],
  sort: null,
  maxPaths: 10,
};

const VIEW: RemoteView = {
  page: 0,
  size: 10,
  isList: true,
  sort: [],
  filters: {},
  combinedFilter: null,
  quickFilter: '',
  params: undefined,
  groupBy: ['ward'],
  aggregates: {},
  pivot: PIVOT,
};

const ALL_ROWS = { count: 7, label: null, totals: {}, isComplete: true };
const columns = (): PivotColumns => ({
  roots: [],
  pathCount: 0,
  total: new GroupRow({ path: '[]' }, '', null, null, [], ALL_ROWS),
  idsByPath: new Map(),
});

const withPivot = (part: Partial<PivotQuestion>): RemoteView => ({
  ...VIEW,
  pivot: { ...PIVOT, ...part },
});

describe('PivotAnswers', () => {
  let answers: PivotAnswers;
  beforeEach(() => {
    answers = new PivotAnswers();
  });

  it('needs the columns first, and not again for a sort, a row field or a page', () => {
    expect(answers.needs(VIEW)).toBe(true);
    answers.place(VIEW, columns());
    expect(answers.needs(VIEW)).toBe(false);
    expect(answers.needs({ ...VIEW, page: 3, size: 5, isList: false })).toBe(false);
    expect(answers.needs({ ...VIEW, groupBy: [] })).toBe(false);
    expect(answers.needs(withPivot({ sort: { direction: 'desc', by: null } }))).toBe(false);
  });

  it.each([
    ['a filter', { ...VIEW, filters: { ward: { kind: 'text' } } } as unknown as RemoteView],
    ['a quick filter', { ...VIEW, quickFilter: 'a' }],
    ['other params', { ...VIEW, params: { unit: 1 } }],
    ['a column field', withPivot({ columns: [] })],
    ['another limit', withPivot({ maxPaths: 3 })],
    [
      'the same total chosen in another way, as its id is another one',
      withPivot({ values: [{ columnId: 'hours', chosen: 'sum', aggregate: 'sum' }] }),
    ],
  ])('needs them again for %s', (_, view) => {
    answers.place(VIEW, columns());
    expect(answers.needs(view)).toBe(true);
  });

  it('needs none without a pivot', () => {
    expect(answers.needs({ ...VIEW, pivot: null })).toBe(false);
  });

  it('shows what it holds with the pivot and the row fields of the view', () => {
    const { idsByPath, ...held } = columns();
    answers.place(VIEW, { ...held, idsByPath });
    expect(answers.sent()).toEqual({ ...held, question: PIVOT, groupBy: ['ward'] });
    const sorted = withPivot({ sort: { direction: 'desc', by: null } });
    answers.place({ ...sorted, groupBy: [] });
    expect(answers.sent()).toEqual({ ...held, question: sorted.pivot, groupBy: [] });
  });

  it('is the same object for another page, and another one for new columns', () => {
    answers.place(VIEW, columns());
    const sent = answers.sent();
    answers.place({ ...VIEW, page: 1 });
    expect(answers.sent()).toBe(sent);
    answers.place(VIEW, columns());
    expect(answers.sent()).not.toBe(sent);
  });

  it('hides what it shows, and has it still', () => {
    answers.place(VIEW, columns());
    answers.hide();
    expect([answers.sent(), answers.needs(VIEW)]).toEqual([null, false]);
    answers.place(VIEW);
    expect(answers.sent()).not.toBeNull();
  });

  it('forgets all, also when an answer without a pivot is there', () => {
    answers.place(VIEW, columns());
    answers.forget();
    expect([answers.sent(), answers.needs(VIEW)]).toEqual([null, true]);
    answers.place(VIEW, columns());
    answers.place({ ...VIEW, pivot: null });
    expect([answers.sent(), answers.needs(VIEW)]).toEqual([null, true]);
  });
});
