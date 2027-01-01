import type { RemoteView } from '../contracts/remote-port';
import type { SentGroup } from '../logic/place-in-groups';
import type {
  WjGridGroupsPage,
  WjGridGroupsRequest,
  WjGridRowsPage,
  WjGridRowsRequest,
} from '../model/wj-grid-remote';
import { type RemoteBlock, RemoteReader } from './remote-reader';

/* What the app's functions are asked for, and what is taken of their answers (#785, D1 and D2). */

const VIEW = {
  sort: [
    { columnId: 'id', direction: 'asc' },
    { columnId: 'amount', direction: 'desc' },
    { columnId: 'country', direction: 'asc' },
  ],
  filters: {},
  quickFilter: 'a',
  params: { year: 2026 },
  groupBy: ['country', 'status'],
  aggregates: { amount: 'sum' },
} as Partial<RemoteView> as RemoteView;

const ITALY = [{ columnId: 'country', key: 'Italy' }];
const OPEN = [...ITALY, { columnId: 'status', key: 'open' }];

interface Answer {
  readonly requests: (WjGridRowsRequest<unknown> | WjGridGroupsRequest<unknown>)[];
  readonly blocks: RemoteBlock<unknown>[];
  readonly errors: unknown[];
}

const pathOf = (group: WjGridRowsRequest['group']): string | null =>
  group.length > 0 ? JSON.stringify(group.map(({ columnId, key }) => [columnId, key])) : null;

async function read(group: WjGridRowsRequest['group'], page: unknown): Promise<Answer> {
  const answer: Answer = { requests: [], blocks: [], errors: [] };
  const reader = new RemoteReader<unknown, unknown>({
    load: (request) => {
      answer.requests.push(request);
      return Promise.resolve(page as WjGridRowsPage<unknown>);
    },
    loadGroups: (request) => {
      answer.requests.push(request);
      return Promise.resolve(page as WjGridGroupsPage);
    },
  });
  reader.read(
    { view: VIEW, content: pathOf(group), page: 2, size: 10 },
    { next: (block) => answer.blocks.push(block), error: (reason) => answer.errors.push(reason) },
  );
  await Promise.resolve();
  await Promise.resolve();
  return answer;
}

describe('RemoteReader', () => {
  afterEach(() => vi.restoreAllMocks());

  it('asks for groups down to the last column, with the sort keys that order them', async () => {
    const { requests } = await read(ITALY, { groups: [] });
    expect(requests).toEqual([
      {
        pageIndex: 2,
        pageSize: 10,
        sort: [{ columnId: 'amount', direction: 'desc' }],
        filters: {},
        quickFilter: 'a',
        params: { year: 2026 },
        group: ITALY,
        columnId: 'status',
        aggregates: { amount: 'sum' },
      },
    ]);
  });

  it('asks for the rows of an innermost group, with the whole sort', async () => {
    const { requests, blocks } = await read(OPEN, { rows: [1, 2], total: 7 });
    expect(requests[0]).toMatchObject({ group: OPEN, sort: VIEW.sort });
    expect(blocks).toEqual([{ entries: [1, 2], total: 7, rowCount: 7 }]);
  });

  it('takes the groups with their place, count, label and totals', async () => {
    const groups = [{ key: 'open', count: 2, label: 'Open', totals: { amount: 5 } }, { count: 1 }];
    const { blocks } = await read(ITALY, { groups, total: null, rowCount: 3 });
    expect(blocks[0]).toMatchObject({ total: undefined, rowCount: 3 });
    expect(blocks[0].entries).toEqual([
      expect.objectContaining({ steps: OPEN, count: 2, label: 'Open', totals: { amount: 5 } }),
      expect.objectContaining({
        steps: [...ITALY, { columnId: 'status', key: null }],
        count: 1,
        label: null,
        totals: {},
      }),
    ]);
  });

  it('takes a key that is not a text as the text of it (#989)', async () => {
    const { blocks } = await read(ITALY, { groups: [{ key: 2025, count: 1 }, { key: false }] });
    const keys = blocks[0].entries.map((entry) => (entry as SentGroup).steps[1].key);
    expect(keys).toEqual(['2025', 'false']);
  });

  it('warns of a count that is none, and takes it as not known', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { blocks } = await read(ITALY, { groups: [{ key: 'open', count: '2' }], total: -1 });
    expect(blocks[0].total).toBeUndefined();
    expect(blocks[0].entries).toEqual([expect.objectContaining({ count: 0 })]);
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      expect.stringContaining('`loadGroups` answered with the `count` "2"'),
      expect.stringContaining('`loadGroups` answered with the `total` "-1"'),
    ]);
  });

  it.each([
    ['loadGroups', ITALY, 'groups'],
    ['load', OPEN, 'rows'],
  ])('fails on an answer of `%s` without its list', async (name, group, list) => {
    const { errors, blocks } = await read(group, { data: [] });
    expect(blocks).toEqual([]);
    expect(String(errors[0])).toContain(`\`${name}\` did not answer with \`${list}\``);
  });
});
