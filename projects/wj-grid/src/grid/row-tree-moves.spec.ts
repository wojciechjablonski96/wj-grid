import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridColumn,
  type WjGridLazyChildren,
  WjGridPaginator,
  type WjGridRowSelection,
  type WjGridRowsMove,
  wjGridMoveRows,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  elapse,
  fakeDelays,
  frames,
  gridElement,
  liveRegionText,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { middle, mouseDown, moveTo, release } from './testing/mouse';
import { finishGlides } from './testing/transitions';

/* Rows moved in a tree, with all that is under them (#289, D10), on a real grid. */

interface Unit {
  readonly id: string;
  readonly under: string | null;
}

/** "a a1 a2 b": each under the one its name starts with. */
const units = (ids: string): readonly Unit[] =>
  ids.split(' ').map((id) => ({ id, under: id.slice(0, -1) || null }));

const REM = 16;

@Component({
  imports: [WjGrid, WjGridPaginator],
  template: `
    <div [dir]="dir()">
      <wj-grid
        #grid
        ariaLabel="Units"
        [moveRows]="movable()"
        [cardBelow]="cardBelow()"
        [columns]="columns()"
        [lazyChildren]="lazy()"
        [parentId]="parentId"
        [rowId]="rowId"
        [rowSelection]="selection()"
        [rows]="rows()"
        [style.height.rem]="40"
        [style.width.rem]="40"
        [(openRows)]="open"
        [(quickFilter)]="search"
        [(selectedKeys)]="selected"
        (rowsMove)="onMove($event)"
      />
      @if (pageSize(); as size) {
        <wj-grid-paginator [for]="grid" [pageSize]="size" [(pageIndex)]="page" />
      }
    </div>
  `,
})
class UnitsHost {
  readonly rows = signal<readonly Unit[]>(units('a a1 a2 b b1 c'));
  readonly open = signal<Readonly<Record<string, boolean>>>({ a: true, b: true });
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly selection = signal<WjGridRowSelection | undefined>(undefined);
  readonly selected = signal<readonly unknown[]>([]);
  readonly search = signal('');
  readonly movable = signal<boolean | ((row: Unit) => boolean)>(true);
  readonly labelPinned = signal(false);
  readonly wide = signal(false);
  readonly page = signal(0);
  readonly pageSize = signal<number | undefined>(undefined);
  readonly lazy = signal<WjGridLazyChildren<Unit> | undefined>(undefined);
  readonly rowId = (row: Unit): string => row.id;
  readonly parentId = (row: Unit): string | null => row.under;
  readonly columns = computed<readonly WjGridColumn<Unit>[]>(() => {
    const pinned = this.labelPinned() ? 'start' : undefined;
    return [
      { id: 'handle', header: 'Move', rowHandle: true, width: 3, pinned },
      {
        id: 'name',
        header: 'Name',
        field: 'id',
        rowHeader: true,
        sortable: true,
        pinned,
        width: 12,
      },
      ...(this.wide() ? [{ id: 'more', header: 'More', field: 'id' as const, width: 60 }] : []),
    ];
  });
  readonly moves: string[] = [];

  onMove(move: WjGridRowsMove<Unit>): void {
    const moved = move.rows.map(({ id }) => id).join(' ');
    this.moves.push(`${moved} ${move.side} ${move.anchor?.id} in ${move.parent?.id ?? 'top'}`);
    this.rows.update((rows) =>
      wjGridMoveRows(rows, move).map((row) =>
        move.rows.includes(row) ? { ...row, under: move.parent?.id ?? null } : row,
      ),
    );
  }
}

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Units"
      moveRows
      [columns]="columns"
      [parentId]="parentId"
      [remote]="remote"
      [rowId]="rowId"
      [rows]="remote.rows"
    />
  `,
})
class ServerHost {
  readonly remote = wjGridRemoteRows<Unit>({
    load: () => Promise.resolve({ rows: units('a a1'), total: 2 }),
  });
  readonly rowId = (row: Unit): string => row.id;
  readonly parentId = (row: Unit): string | null => row.under;
  readonly columns: readonly WjGridColumn<Unit>[] = [
    { id: 'handle', header: 'Move', rowHandle: true },
    { id: 'name', header: 'Name', field: 'id' },
  ];
}

let host: UnitsHost;

async function setUp(configure: (h: UnitsHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(UnitsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const rowElements = (): HTMLElement[] =>
  Array.from(gridElement().querySelectorAll<HTMLElement>('.sizer > .row'));
const nameOf = (row: HTMLElement): string =>
  /\b[abc]\d?\b/.exec(row.querySelector('[data-col="1"]')!.textContent!)![0];
const shown = (): string => rowElements().map(nameOf).join(' ');
const rowOf = (id: string): HTMLElement => rowElements().find((row) => nameOf(row) === id)!;
const line = (): HTMLElement | null => gridElement().querySelector('.row-line');
const levelOf = (id: string): string | null => rowOf(id).getAttribute('aria-level');

async function hold(id: string): Promise<void> {
  rowOf(id).querySelector<HTMLElement>('[data-col="0"]')!.focus();
  await settle();
  await press('{Enter}');
}

/** Drags a row onto a part of another, and so many levels to the end of the line. */
async function drag(id: string, onto: string, part: number, levels = 0): Promise<void> {
  finishGlides();
  const handle = rowOf(id).querySelector<HTMLElement>('[data-wj-grid-row-handle]')!;
  const from = handle.getBoundingClientRect();
  const to = rowOf(onto).getBoundingClientRect();
  mouseDown(handle);
  await moveTo({
    clientX: from.left + from.width / 2 + levels * 1.5 * REM,
    clientY: to.top + to.height * part,
  });
}

describe('moveRows in a tree (#289, D10): keys', () => {
  it('goes before, inside and after rows, with the parent it goes under', async () => {
    await setUp();
    await hold('c');
    await press('{ArrowUp}{Enter}');
    expect(host.moves).toEqual(['c after b1 in b']);
    expect(shown()).toBe('a a1 a2 b b1 c');
    expect(levelOf('c')).toBe('2');
    expect(active()).toBe(rowOf('c').querySelector('[data-col="0"]'));
    await press('{Enter}{ArrowUp}{Enter}');
    expect(host.moves.at(-1)).toBe('c after undefined in b1');
    await press('{Enter}{Home}{Enter}');
    // c went into a closed row, which has the focus now.
    expect(host.moves.at(-1)).toBe('b1 before a in top');
  });

  it('takes along what is under it', async () => {
    await setUp();
    await hold('b');
    expect(rowOf('b1').classList).toContain('moving');
    await press('{Home}{Enter}');
    expect(host.moves).toEqual(['b before a in top']);
    expect(shown()).toBe('b b1 a a1 a2 c');
  });

  it('says the position under the parent, or at the top', async () => {
    fakeDelays();
    await setUp();
    await hold('a1');
    await elapse();
    expect(liveRegionText()).toContain('position 1 of 2 in a');
    await press('{ArrowUp}');
    await elapse();
    expect(liveRegionText()).toContain('position 1 of 4');
    expect(liveRegionText()).not.toContain(' in ');
    await press('{Enter}');
    await elapse();
    expect(liveRegionText()).toContain('a1 moved');
  });

  it('goes last in a closed row, whose row takes the focus', async () => {
    fakeDelays();
    await setUp((h) => h.open.set({ b: true }));
    await hold('c');
    await press('{Home}{ArrowDown}');
    expect(line()!.classList).toContain('inside');
    await elapse();
    expect(liveRegionText()).toContain('position 3 of 3 in a');
    await press('{Enter}');
    await elapse();
    expect(host.moves).toEqual(['c after a2 in a']);
    expect(shown()).toBe('a b b1');
    expect(liveRegionText()).toContain('c moved');
    expect(rowOf('a').contains(active())).toBe(true);
  });

  it('says no total under a row that has more to load', async () => {
    fakeDelays();
    await setUp((h) => {
      h.lazy.set({ hasMore: ({ id }) => id === 'c', load: () => new Promise(() => undefined) });
    });
    await hold('a1');
    await press('{End}{ArrowUp}');
    await elapse();
    expect(liveRegionText()).toContain('position 1 in c');
    await press('{Enter}');
    expect(host.moves).toEqual(['a1 after undefined in c']);
  });

  it('moves selected rows once: one under another goes along', async () => {
    fakeDelays();
    await setUp((h) => {
      h.selection.set('multiple');
      h.selected.set(['a', 'a1', 'a2', 'c']);
    });
    await hold('a1');
    await elapse();
    expect(liveRegionText()).toContain('2 rows');
    await press('{End}{Enter}');
    expect(host.moves).toEqual(['a c after b in top']);
    expect(shown()).toBe('b b1 a a1 a2 c');
  });

  it('tells the app nothing where the row is, and stays off in a sort', async () => {
    fakeDelays();
    await setUp();
    await hold('b1');
    await press('{Enter}');
    await elapse();
    expect(liveRegionText()).toContain('b1 not moved');
    gridElement().querySelector<HTMLElement>('[role=columnheader][data-col="1"]')!.click();
    await settle();
    await hold('b1');
    expect(line()).toBeNull();
    expect(host.moves).toEqual([]);
  });

  it('goes to the places of its page, and out of a parent the page cuts', async () => {
    await setUp((h) => {
      h.pageSize.set(3);
      h.page.set(1);
    });
    expect(shown()).toBe('b b1 c');
    await hold('c');
    await press('{Home}{Enter}');
    expect(host.moves).toEqual(['c before b in top']);
  });

  it('goes before the first row of a parent whose rows are on the next page', async () => {
    await setUp((h) => {
      h.rows.set(units('b a a1 a2'));
      h.pageSize.set(2);
    });
    await drag('b', 'a', 0.9);
    await release();
    expect(host.moves).toEqual(['b before a1 in a']);
  });

  it('says it moved into a row whose own rows a filter hides', async () => {
    fakeDelays();
    // The filter leaves b, and not a1 under it.
    await setUp((h) => {
      h.rows.set([
        { id: 'b', under: null },
        { id: 'a1', under: 'b' },
        { id: 'b2', under: null },
      ]);
      h.search.set('b');
    });
    expect(shown()).toBe('b b2');
    await hold('b2');
    await press('{Home}{ArrowDown}{Enter}');
    await elapse();
    expect(host.moves).toEqual(['b2 after a1 in b']);
    expect(liveRegionText()).toContain('b2 moved');
  });

  it('goes on when the tree changes: rows open, and one that moves goes', async () => {
    await setUp((h) => h.open.set({}));
    await hold('c');
    await press('{Home}{ArrowDown}');
    expect(line()!.classList).toContain('inside');
    host.open.set({ a: true });
    await settle();
    expect(line()).not.toBeNull();
    host.rows.set(units('a a1 a2 b'));
    await settle();
    expect(line()).toBeNull();
    expect(host.moves).toEqual([]);
  });

  it('leaves out rows under closed ones that may not move', async () => {
    await setUp((h) => {
      h.open.set({});
      h.selection.set('multiple');
      h.selected.set(['a1', 'a2', 'c']);
      h.movable.set((row) => row.id !== 'a2');
    });
    await hold('c');
    await press('{Home}{Enter}');
    expect(host.moves).toEqual(['a1 c before a in top']);
  });

  it('moves among the rows a filter leaves', async () => {
    await setUp((h) => h.search.set('2'));
    expect(shown()).toBe('a a2');
    await hold('a2');
    await press('{ArrowUp}{Enter}');
    expect(host.moves).toEqual(['a2 before a in top']);
  });
});

describe('moveRows in a tree (#289, D10): the pointer', () => {
  it('goes before, inside or after by the part of the row', async () => {
    await setUp();
    await drag('c', 'a1', 0.1);
    await release();
    await drag('c', 'b1', 0.5);
    expect(line()!.classList).toContain('inside');
    await release();
    expect(host.moves).toEqual(['c before a1 in a', 'c after undefined in b1']);
  });

  it('makes room once for each row it passes, those it could go into too (#947, D5)', async () => {
    await setUp((h) => h.rows.set(units('a b c')));
    const places = ['a', 'b', 'c'].map((id) => rowOf(id).getBoundingClientRect());
    const shiftOf = (id: string): string => rowOf(id).style.translate;
    const at = async (part: number): Promise<string[]> => {
      const { top, height } = places[1];
      await moveTo({ clientX: middle(rowOf('a')).clientX, clientY: top + height * part });
      return [shiftOf('b'), shiftOf('c')];
    };
    mouseDown(rowOf('a').querySelector<HTMLElement>('[data-wj-grid-row-handle]')!);
    expect(await at(0.1)).toEqual(['', '']);
    expect(await at(0.5)).toEqual(['', '']);
    expect(line()!.classList).toContain('inside');
    expect(getComputedStyle(rowOf('a')).opacity).toBe('0.6');
    const [passed, next] = await at(0.95);
    expect([Number.parseFloat(passed.split(' ')[1]) < 0, next]).toEqual([true, '']);
    expect(getComputedStyle(rowOf('a')).opacity).toBe('1');
    await release();
  });

  it('moves nothing when the row has no place, and another is in move mode', async () => {
    await setUp((h) => {
      h.rows.set(units('a a1 a2 a3'));
      h.open.set({ a: true });
    });
    await hold('a1');
    await drag('a', 'a3', 0.9);
    await release();
    expect(host.moves).toEqual([]);
  });

  it('takes the level by how far it goes to the side', async () => {
    await setUp((h) => h.rows.set(units('a a1 a2 b')));
    await drag('a1', 'a2', 0.9);
    const inner = line()!.getBoundingClientRect().left;
    await release();
    await drag('a2', 'a1', 0.9, -1);
    expect(line()!.getBoundingClientRect().left).toBeLessThan(inner);
    await release();
    expect(host.moves).toEqual(['a1 after a2 in a', 'a2 before b in top']);
  });

  it('takes a last row out of its parent where it is', async () => {
    await setUp();
    await drag('b1', 'b1', 0.5, -1);
    await release();
    expect(host.moves).toEqual(['b1 before c in top']);
  });

  it('goes the other way from right to left', async () => {
    await setUp((h) => h.dir.set('rtl'));
    await drag('b1', 'b1', 0.5, 1);
    await release();
    expect(host.moves).toEqual(['b1 before c in top']);
  });

  it('takes a row under the one above by going to the side', async () => {
    await setUp((h) => h.rows.set(units('a a1 b c')));
    await drag('c', 'c', 0.5, 1);
    await release();
    expect(host.moves).toEqual(['c after undefined in b']);
  });

  it.each(['ltr', 'rtl'] as const)('keeps the start of the line in view: %s', async (dir) => {
    await setUp((h) => {
      h.dir.set(dir);
      h.labelPinned.set(true);
      h.wide.set(true);
    });
    const sign = dir === 'rtl' ? -1 : 1;
    gridElement().scrollLeft = sign * 400;
    await frames(2);
    await settle();
    await drag('c', 'a', 0.1);
    const label = rowOf('a').querySelector<HTMLElement>('[data-col="1"]')!.getBoundingClientRect();
    const drawn = line()!.getBoundingClientRect();
    const start = dir === 'rtl' ? 'right' : 'left';
    expect(gridElement().scrollLeft).toBe(sign * 400);
    expect(drawn[start]).toBeCloseTo(label[start], 0);
    await release();
  });

  it('starts the line of a card as far in as the card', async () => {
    await setUp((h) => {
      h.cardBelow.set(100);
      h.rows.set(units('a a1 a11 c'));
      h.open.set({ a: true, a1: true });
    });
    const at = (id: string): Promise<void> =>
      moveTo({ clientX: 0, clientY: rowElement(id).getBoundingClientRect().top + 2 });
    const rowElement = (id: string): HTMLElement =>
      rowElements().find((row) => row.textContent!.includes(id))!;
    const toggleLeft = (id: string): number =>
      rowElement(id).querySelector<HTMLElement>('.tree-toggle')!.getBoundingClientRect().left;
    const handle = rowElement('c').querySelector<HTMLElement>('[data-wj-grid-row-handle]')!;
    const { top } = rowElement('a1').getBoundingClientRect(); // before it makes room
    mouseDown(handle);
    await at('a');
    const outer = line()!.getBoundingClientRect().left;
    await moveTo({
      clientX: middle(handle).clientX + 1.5 * REM,
      clientY: top + 2,
    });
    const inner = line()!.getBoundingClientRect().left;
    expect(inner - outer).toBeCloseTo(toggleLeft('a1') - toggleLeft('a'), 0);
    await release();
  });

  it('starts the line where the label of its level does', async () => {
    await setUp();
    const startOf = (id: string): number => {
      const cell = rowOf(id).querySelector<HTMLElement>('[data-col="1"]')!;
      return cell.getBoundingClientRect().left;
    };
    const { top } = rowOf('a1').getBoundingClientRect(); // before it makes room
    await drag('c', 'a', 0.1);
    expect(line()!.getBoundingClientRect().left).toBeCloseTo(startOf('a'), 0);
    await moveTo({ clientX: 60, clientY: top + 2 });
    expect(line()!.getBoundingClientRect().left).toBeCloseTo(startOf('a1') + 1.25 * REM, 0);
    await release();
  });
});

it('moves no rows of a server that have parents: they are in no tree (#289, D10)', async () => {
  useGrid(TestBed.createComponent(ServerHost));
  await settle();
  expect(gridElement().textContent).toContain('a1');
  expect(gridElement().querySelector('[data-wj-grid-row-handle]')).toBeNull();
});
