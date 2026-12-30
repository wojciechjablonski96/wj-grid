import { type ChooserNode, chooserTree } from '../logic/chooser-tree';
import type { ChooserGroupRow, ChooserItem, ChooserRow } from './chooser-item';
import { itemKey, previewItems, unitItemKeys } from './preview-items';

const CHAINS = new Map([
  ['a', ['g']],
  ['b', ['g']],
  ['c', ['g']],
]);

function treeOf(order: string): readonly ChooserNode[] {
  return chooserTree([...order], CHAINS, new Map());
}

/** The list as an owner gives it: a run that starts at `a` can go up, the others cannot. */
function itemsOf(nodes: readonly ChooserNode[]): ChooserItem[] {
  return nodes.map((node) => {
    if (node.kind === 'column') {
      return { kind: 'column', row: { id: node.id, header: `Column ${node.id}` } as ChooserRow };
    }
    const { groupId, originId, depth } = node;
    const row = {
      key: `${groupId}:${originId}`,
      groupId,
      originId,
      depth,
      header: 'Group',
      up: { possible: originId === 'a', keptIn: null },
    } as ChooserGroupRow;
    return { kind: 'group', row, children: itemsOf(node.children) };
  });
}

/** `x g:a(a b)`: the keys, as they nest. */
function show(items: readonly ChooserItem[]): string {
  return items
    .map((item) =>
      item.kind === 'column' ? item.row.id : `${item.row.key}(${show(item.children)})`,
    )
    .join(' ');
}

function headings(items: readonly ChooserItem[]): ChooserGroupRow[] {
  return items.flatMap((item) => (item.kind === 'group' ? [item.row] : []));
}

describe('previewItems (#858, D2)', () => {
  it('puts the rows it has in the order of the tree', () => {
    const items = itemsOf(treeOf('xy'));
    const preview = previewItems(items, treeOf('yx'));

    expect(preview.map(({ row }) => row)).toEqual([items[1].row, items[0].row]);
    expect(preview[0].row).toBe(items[1].row);
  });

  it('gives the two halves of a run that is split keys that differ', () => {
    const preview = previewItems(itemsOf(treeOf('abcx')), treeOf('axbc'));

    expect(show(preview)).toBe('g:a(a) x g:b(b c)');
    expect(headings(preview).map(({ originId }) => originId)).toEqual(['a', 'b']);
    expect(headings(preview).every(({ header }) => header === 'Group')).toBe(true);
  });

  it('gives a run with a new first column the heading that this column has now', () => {
    const preview = previewItems(itemsOf(treeOf('axb')), treeOf('xba'));

    expect(show(preview)).toBe('x g:b(b a)');
    expect(headings(preview)[0].up.possible).toBe(false);
  });

  it('keeps what the buttons of each run of a group say', () => {
    const preview = previewItems(itemsOf(treeOf('axbcy')), treeOf('xabcy'));

    expect(headings(preview)[0].up.possible).toBe(true);
    const split = previewItems(itemsOf(treeOf('axbcy')), treeOf('axyb' + 'c'));
    expect(headings(split).map(({ up }) => up.possible)).toEqual([true, false]);
  });
});

describe('unitItemKeys (#858, D4)', () => {
  const keysIn = (order: string, unit: string): string[] => [
    ...unitItemKeys(treeOf(order), new Set(unit)),
  ];

  it('are the outermost items that hold only columns of the unit', () => {
    expect(keysIn('abcx', 'b')).toEqual(['column:b']);
    expect(keysIn('abcx', 'abc')).toEqual(['group:g:a']);
    expect(keysIn('acxb', 'b')).toEqual(['group:g:b']);
  });

  it('are the rows of a group that joined another run', () => {
    expect(keysIn('abcx', 'bc')).toEqual(['column:b', 'column:c']);
  });

  it('are keys of the items', () => {
    const [group] = itemsOf(treeOf('abc'));

    expect(itemKey(group)).toBe('group:g:a');
  });
});
