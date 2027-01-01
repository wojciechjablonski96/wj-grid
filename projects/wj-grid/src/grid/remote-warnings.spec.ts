import { settle } from './testing/grid-dom';
import { askGroups, serve } from './testing/group-server';
import { type PivotServer, askPivot } from './testing/pivot-server';

/* The console names the function that the app gave, and the one whose answer lacks something (#969). */

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => warn.mockRestore());

const warnings = (): readonly string[] =>
  warn.mock.calls.map((call: readonly unknown[]) => String(call[0]));

/** Without what the grid says of the other inputs of the host. */
const ofPaginator = (): readonly string[] =>
  warnings().filter((text) => text.includes('paginator'));

const noTotalOf = (load: string): string =>
  `wj-grid: the paginator needs the "total" of the answers of "${load}"; it counts what is loaded.`;

describe('remote rows: a paginator without a total', () => {
  it.each([
    ['load', []],
    ['loadGroups', ['country']],
  ])('names "%s" of a server that groups by %j', async (load, groupBy) => {
    const { host } = await askGroups((one) => {
      one.hasTotals.set(false);
      one.paginator.set('pages');
      one.groupBy.set(groupBy);
    });
    await serve(host);
    expect(ofPaginator()).toEqual([noTotalOf(load)]);
  });

  it('names "loadPivot" while the pivot is on, then what the grid reads without it', async () => {
    const { host, server } = await askPivot((one) => one.pageSize.set(2), { pageSize: 2 });
    await answerWithoutTotals(server);
    expect(ofPaginator()).toEqual([noTotalOf('loadPivot')]);

    host.pivot.set(null);
    await settle();
    await answerWithoutTotals(server);
    expect(ofPaginator()).toEqual([noTotalOf('loadPivot'), noTotalOf('loadGroups')]);

    host.groupBy.set([]);
    await settle();
    await answerWithoutTotals(server);
    expect(ofPaginator().slice(2)).toEqual([noTotalOf('load')]);
  });
});

it('names wjGridRemotePivot when "parentId" is used with it', async () => {
  const { server } = await askPivot((one) => one.parentId.set(() => undefined));
  await server.serve();
  const text = warnings().join('\n');
  expect(text).toContain(
    '"parentId" does nothing with wjGridRemotePivot; read the rows of a tree with wjGridRemoteTree.',
  );
  expect(text).not.toContain('wjGridRemoteRows');
});

/** Answers every call, and never says how many there are. */
async function answerWithoutTotals(server: PivotServer): Promise<void> {
  for (let next = server.waiting()[0]; next; next = server.waiting()[0]) {
    await next.answer({ total: null });
  }
}
