import type { TreePlace, TreeRow } from '../core/logic/row-tree';
import { TreeGap } from '../core/logic/tree-gap';
import { TreeContents } from './tree-contents';

/* Which contents of a tree are to be read, and where they are shown (#885, D7). */

interface Folder {
  readonly name: string;
}

function node(name: string, parent: TreeRow<Folder> | null = null): TreeRow<Folder> {
  return { key: name, row: { name }, parent, children: [] };
}

const gap = (parent: TreeRow<Folder>) => new TreeGap({ path: `rest of ${parent.key}` }, parent);

const levelOf = (one: TreeRow<Folder>): number => (one.parent === null ? 1 : 2);

/** The nodes shown, of which some are closed, old, read or context rows. */
function contents(
  nodes: readonly (TreeRow<Folder> | TreeGap<Folder>)[],
  {
    closed = [] as readonly string[],
    old = [] as readonly string[],
    read = [] as readonly string[],
    context = [] as readonly string[],
  } = {},
) {
  const places = nodes.map((one) => ({
    level: one instanceof TreeGap ? levelOf(one.parent) + 1 : levelOf(one),
  })) as unknown as readonly TreePlace[];
  const byKey = new Map(
    nodes.flatMap((one) => (one instanceof TreeGap ? [] : [[one.key, one] as const])),
  );
  return new TreeContents<Folder>({
    shown: () => ({ rows: [], nodes, places }),
    nodeWith: (key) => byKey.get(key) ?? null,
    isOpen: (key) => !closed.includes(key as string),
    isContext: (key) => context.includes(key as string),
    server: {
      isOld: ({ key }) => old.includes(key as string),
      isRead: ({ key }) => read.includes(key as string),
      sizeOf: () => null,
    },
  });
}

describe('TreeContents: what is to be read', () => {
  const docs = node('docs');
  const letters = node('letters', docs);
  const music = node('music');

  it('is what the rows for missing ones stand for, where they are', () => {
    const { toRead } = contents([docs, letters, gap(letters), gap(docs), music, gap(music)]);
    expect(toRead().map(({ key, first, last }) => [key, first, last])).toEqual([
      ['letters', 2, 2],
      ['docs', 3, 3],
      ['music', 5, 5],
    ]);
  });

  it('is what is old of an open row, over all the rows under it', () => {
    const { toRead } = contents([docs, letters, gap(letters), gap(docs), music], { old: ['docs'] });
    expect(toRead().map(({ key, first, last }) => [key, first, last])).toEqual([
      ['docs', 1, 3],
      ['letters', 2, 2],
    ]);
  });

  it('is not what is old of a closed row', () => {
    expect(contents([docs, music], { old: ['docs'], closed: ['docs'] }).toRead()).toEqual([]);
  });

  it('waits for the button, but for what the user opened, for context rows and for old rows', () => {
    const video = node('video');
    const nodes = [docs, gap(docs), letters, gap(letters), music, gap(music), video, gap(video)];
    const all = contents(nodes, { context: ['letters'], old: ['music'] });
    all.openedByUser.set(new Set(['docs']));
    const waiting = all.toRead().filter(({ waitsForButton }) => waitsForButton);
    expect(waiting.map(({ key }) => key)).toEqual(['video']);
  });

  it('waits for the button after the first block, whoever opened the row', () => {
    const all = contents([docs, gap(docs)], { read: ['docs'], context: ['docs'] });
    all.openedByUser.set(new Set(['docs']));
    expect(all.toRead()[0].waitsForButton).toBe(true);
  });
});

describe('TreeContents: what is known of one', () => {
  const docs = node('docs');
  const letters = node('letters', docs);

  it('is nothing for a row that is not here', () => {
    expect(contents([docs]).contentAt('letters')).toBeNull();
  });

  it('is open when every row around it is too', () => {
    expect(contents([docs, letters]).contentAt('letters')?.isShownOpen).toBe(true);
    const closed = contents([docs, letters], { closed: ['docs'] });
    expect(closed.contentAt('letters')?.isShownOpen).toBe(false);
  });

  it('has rows, never groups, and no size when nobody knows it', () => {
    expect(contents([docs], { read: ['docs'] }).contentAt('docs')).toEqual({
      hasGroups: false,
      isRead: true,
      isShownOpen: true,
      loaded: 0,
      size: undefined,
    });
  });
});
