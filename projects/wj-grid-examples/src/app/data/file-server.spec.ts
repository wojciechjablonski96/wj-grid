import type { WjGridTreeRequest } from '@wojciechjablonski/grid-angular';

import { FileServer } from './file-server';

describe('FileServer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function read(changes: Partial<WjGridTreeRequest>) {
    const answer = new FileServer().readFolder(
      {
        parentId: null,
        pageIndex: 0,
        pageSize: 10,
        sort: [],
        filters: {},
        combinedFilter: null,
        quickFilter: '',
        params: undefined,
        ...changes,
      },
      new AbortController().signal,
    );
    vi.runAllTimers();
    return answer;
  }

  it('gives what is at the top, the folders first', async () => {
    const { rows, total } = await read({});
    expect(rows.map(({ name }) => name)).toEqual([
      'Contracts',
      'Drafts',
      'Invoices',
      'Photos',
      'Budget.xlsx',
      'Read me.txt',
    ]);
    expect(total).toBe(6);
  });

  it('gives a page of a folder, in the order asked for', async () => {
    const { rows, total } = await read({
      parentId: 'Photos/2025',
      pageIndex: 1,
      sort: [{ columnId: 'size', direction: 'desc' }],
    });
    expect(total).toBe(130);
    const sizes = rows.map(({ size }) => size!);
    expect(sizes).toHaveLength(10);
    expect(sizes).toEqual([...sizes].sort((one, other) => other - one));
  });

  it('gives the folders with a match below, and says that they do not match', async () => {
    const filters = { name: { conditions: [{ operator: 'contains', value: 'harbour' }] } } as const;
    const { rows, rowCount } = await read({ filters });
    expect(rows).toMatchObject([
      { name: 'Contracts', isMatch: false, entryCount: 1 },
      { name: 'Photos', isMatch: false, entryCount: 2 },
    ]);
    expect(rowCount).toBe(49);
  });
});
