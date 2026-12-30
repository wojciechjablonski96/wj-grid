import { Component, computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import { WJ_GRID_EN } from '../i18n/wj-grid-texts';
import { type ChooserNode, chooserTree } from '../logic/chooser-tree';
import type { MoveUnit } from '../logic/column-moves';
import type { MoveTarget } from '../logic/column-order';
import type { ChooserItem, ChooserRow, ChooserStep } from './chooser-item';
import type { ColumnListDrag, ListPlace } from './column-list-drag';
import { columnsOf } from './list-places';
import { WjGridColumnList } from './wj-grid-column-list';

/*
 * The drag in the list of the columns (#858), on its own: a column is a letter, and may go to every
 * gap between the others. Every row is 48 px high, a heading too.
 */

const ROW = 48;
const FREE: ChooserStep = { possible: true, keptIn: null };
const BLOCKED: ChooserStep = { possible: false, keptIn: null };

@Component({
  imports: [WjGridColumnList],
  template: `
    <button type="button" id="outside">Outside</button>
    <div
      class="scroller"
      style="width: 20rem"
      [style.height.px]="height()"
      [style.overflow]="height() ? 'auto' : null"
    >
      <div [style.height.px]="above()"></div>
      @if (isShown()) {
        <wj-grid-column-list
          idPrefix="l"
          [drag]="hasDrag() ? this : null"
          [items]="items()"
          [moves]="canMove()"
          [texts]="texts"
          (dragging)="told.push($event)"
          (toggleColumn)="toggled.push($event.id)"
        />
      }
      <div [style.height.px]="below()"></div>
    </div>
  `,
})
class ListHost implements ColumnListDrag {
  readonly order = signal('ABCDE');
  /** The columns of each group, outermost group first. */
  readonly groups = signal<Readonly<Record<string, string>>>({});
  readonly stuck = signal('');
  readonly canMove = signal(true);
  readonly hasDrag = signal(true);
  readonly isShown = signal(true);
  readonly height = signal<number | null>(null);
  readonly above = signal(0);
  readonly below = signal(0);

  /** How often a button of a row was drawn. */
  checks = 0;
  clicks = 0;
  presses = 0;
  readonly told: boolean[] = [];
  readonly toggled: string[] = [];
  readonly drops: (string | null)[] = [];

  readonly texts = {
    ...WJ_GRID_EN.texts,
    chooserMoveUp: (header: string): string => {
      this.checks++;
      return `Move ${header} up`;
    },
  };

  private readonly tree = computed(() => this.treeOf([...this.order()]));
  readonly items = computed(() => this.tree().map((node) => this.itemOf(node)));

  placesOf(unit: MoveUnit): readonly ListPlace[] {
    const order = this.order();
    const moving = [...columnsOf(unit, this.tree())].filter((id) => order.includes(id));
    if (!this.canMove() || moving.length === 0) {
      return [];
    }
    const others = [...order].filter((id) => !moving.includes(id));
    return [...others, null].map((_, gap) => {
      const ids = [...others.slice(0, gap), ...moving, ...others.slice(gap)];
      const target: MoveTarget =
        gap === 0
          ? { anchorId: others[0], side: 'before' }
          : { anchorId: others[gap - 1], side: 'after' };
      return { target: ids.join('') === order ? null : target, tree: this.treeOf(ids) };
    });
  }

  drop(unit: MoveUnit, target: MoveTarget | null): void {
    this.drops.push(target && `${target.side} ${target.anchorId}`);
    if (target) {
      const moving = [...columnsOf(unit, this.tree())];
      const ids = [...this.order()].filter((id) => !moving.includes(id));
      ids.splice(ids.indexOf(target.anchorId) + (target.side === 'after' ? 1 : 0), 0, ...moving);
      this.order.set(ids.join(''));
    }
  }

  private treeOf(ids: readonly string[]): readonly ChooserNode[] {
    const groups = Object.entries(this.groups());
    const chains = ids.map(
      (id) =>
        [id, groups.filter(([, members]) => members.includes(id)).map(([name]) => name)] as const,
    );
    return chooserTree(ids, new Map(chains), new Map());
  }

  private itemOf(node: ChooserNode): ChooserItem {
    const step = this.stuck().includes(node.kind === 'column' ? node.id : node.groupId)
      ? BLOCKED
      : FREE;
    if (node.kind === 'column') {
      return { kind: 'column', row: rowOfColumn(node.id, step) };
    }
    const { groupId, originId, depth } = node;
    return {
      kind: 'group',
      row: {
        key: `${groupId}:${originId}`,
        groupId,
        originId,
        header: groupId,
        depth,
        state: 'checked',
        canToggle: true,
        up: step,
        down: step,
      },
      children: node.children.map((child) => this.itemOf(child)),
    };
  }
}

function rowOfColumn(id: string, step: ChooserStep): ChooserRow {
  return {
    id,
    header: id,
    checked: true,
    boxAction: 'toggle',
    reason: null,
    pinned: null,
    filter: null,
    position: 1,
    count: 1,
    up: step,
    down: step,
  };
}

let fixture: ComponentFixture<ListHost>;
let host: ListHost;
let root: HTMLElement;

async function settle(): Promise<void> {
  for (let i = 0; i < 2; i++) {
    await fixture.whenStable();
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  await fixture.whenStable();
}

async function setUp(configure: (h: ListHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ListHost);
  host = fixture.componentInstance;
  root = fixture.nativeElement;
  configure(host);
  await settle();
  scroller().addEventListener('click', () => host.clicks++);
  scroller().addEventListener('pointerdown', () => host.presses++);
}

const list = (): HTMLElement => root.querySelector('wj-grid-column-list')!;
const scroller = (): HTMLElement => root.querySelector('.scroller')!;
const copy = (): HTMLElement | null => root.querySelector('.copy');

/** The row of a column by its letter, or the first heading of a group. */
function rowOf(name: string): HTMLElement {
  return root.querySelector<HTMLElement>(
    `li.row[data-row="${name}"], [data-group-id="${name}"] > .group-row`,
  )!;
}

const handleOf = (name: string): HTMLElement => rowOf(name).querySelector('.handle')!;
const boxOf = (name: string): HTMLInputElement => rowOf(name).querySelector('input')!;

/** What the rows say, from top to bottom: headings and columns. */
function rows(): string {
  return Array.from(root.querySelectorAll('.header'), ({ textContent }) => textContent).join(' ');
}

/** What the items with the slot hold. */
function slots(): string[] {
  return Array.from(root.querySelectorAll('.slot'), (item) =>
    Array.from(item.querySelectorAll('.header'), ({ textContent }) => textContent).join(' '),
  );
}

const MOUSE: PointerEventInit = {
  bubbles: true,
  cancelable: true,
  composed: true,
  isPrimary: true,
  button: 0,
  buttons: 1,
  pointerId: 99,
  pointerType: 'mouse',
};

const FINGER: PointerEventInit = { ...MOUSE, pointerType: 'touch' };

let pointer = { clientX: 0, clientY: 0 };

function send(target: EventTarget, type: string, init: PointerEventInit = {}): PointerEvent {
  const event = new PointerEvent(type, { ...MOUSE, ...pointer, ...init });
  target.dispatchEvent(event);
  return event;
}

/** Presses the middle of `target`, as a browser does: the pointer, the mouse, the focus. */
function pressOn(target: HTMLElement, init: PointerEventInit = {}): void {
  const box = target.getBoundingClientRect();
  pointer = { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
  send(target, 'pointerdown', init);
  const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true, ...pointer });
  target.dispatchEvent(down);
  if (!down.defaultPrevented) {
    (document.activeElement as HTMLElement | null)?.blur();
  }
}

/** Moves the pointer `y` px down, or up when negative, without a frame. */
function moveOnly(y: number, init: PointerEventInit = {}): void {
  pointer = { ...pointer, clientY: pointer.clientY + y };
  send(document, 'pointermove', init);
}

async function moveBy(y: number, init: PointerEventInit = {}): Promise<void> {
  moveOnly(y, init);
  await settle();
}

/** Takes `name` by its handle and moves it `y` px. */
async function drag(name: string, y: number, init: PointerEventInit = {}): Promise<void> {
  pressOn(handleOf(name), init);
  await moveBy(y, init);
}

async function letGo(init: PointerEventInit = {}): Promise<void> {
  send(document, 'pointerup', { buttons: 0, ...init });
  await settle();
}

function key(name: string, type = 'keydown'): KeyboardEvent {
  const event = new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true });
  (document.activeElement ?? document.body).dispatchEvent(event);
  return event;
}

const topOf = (element: Element): number => element.getBoundingClientRect().top;

/** The drag is over, and has left nothing behind. */
function expectNoDrag(): void {
  expect(copy()).toBeNull();
  expect(slots()).toEqual([]);
  expect(list().querySelector<HTMLElement>('.list')!.style.minBlockSize).toBe('');
}

afterEach(() => {
  // A drag that a failed test left open.
  send(document, 'pointercancel');
  vi.restoreAllMocks();
});

describe('WjGridColumnList: the drag (#858)', () => {
  it('shows the list as it would be, and moves the column once, at the release', async () => {
    await setUp();

    await drag('A', 2 * ROW + 2);
    expect(rows()).toBe('B C A D E');
    expect(host.drops).toEqual([]);

    await letGo();
    expect(host.drops).toEqual(['after C']);
    expect(rows()).toBe('B C A D E');
    expectNoDrag();
  });

  it('changes place when the copy is nearer to the next one', async () => {
    await setUp();

    await drag('B', ROW / 2 - 4);
    expect(rows()).toBe('A B C D E');
    await moveBy(8);
    expect(rows()).toBe('A C B D E');
    await moveBy(-ROW);
    expect(rows()).toBe('A B C D E');
    await moveBy(-ROW);
    expect(rows()).toBe('B A C D E');
  });

  it('moves a group down by one row after half of that row', async () => {
    await setUp((h) => h.groups.set({ G: 'ABC' }));

    await drag('G', ROW / 2 - 4);
    expect(rows()).toBe('G A B C D E');
    await moveBy(8);
    expect(rows()).toBe('D G A B C E');
    await letGo();
    expect(host.drops).toEqual(['after D']);
  });

  it('does not jump as the drag of a column alone in its group starts', async () => {
    await setUp((h) => {
      h.order.set('ABC');
      h.groups.set({ G: 'B' });
    });

    await drag('B', 5);
    expect(rows()).toBe('A G B C');
    await moveBy(-10);
    expect(rows()).toBe('A G B C');
  });

  it('does not jump as the drag of a group alone in its group starts', async () => {
    await setUp((h) => {
      h.order.set('ABCD');
      h.groups.set({ G: 'BC', H: 'BC' });
    });

    await drag('H', 5);
    expect(rows()).toBe('A G H B C D');
    await moveBy(-10);
    expect(rows()).toBe('A G H B C D');
  });

  it('splits a group in one change of the preview, in a list that keeps one height', async () => {
    await setUp((h) => {
      h.order.set('ABCD');
      h.groups.set({ G: 'BC' });
    });
    await drag('A', 5);
    const { height } = list().getBoundingClientRect();
    expect(height).toBe(6 * ROW);

    const seen = new Set<string>();
    for (let y = 0; y < 2 * ROW; y += 6) {
      await moveBy(6);
      seen.add(rows());
      expect(list().getBoundingClientRect().height).toBe(height);
    }

    expect([...seen].slice(0, 2)).toEqual(['A G B C D', 'G B A G C D']);
    await letGo({ button: 0 });
    expect(list().getBoundingClientRect().height).toBeLessThanOrEqual(height);
  });

  describe('the slot', () => {
    it('is on the row of a column', async () => {
      await setUp();
      await drag('A', ROW);
      expect(slots()).toEqual(['A']);
    });

    it('is on a group with its rows', async () => {
      await setUp((h) => h.groups.set({ G: 'AB' }));
      await drag('G', ROW);
      expect(slots()).toEqual(['G A B']);
    });

    it('is on each row of a group that joined another run', async () => {
      await setUp((h) => h.groups.set({ G: 'ABDE' }));
      await drag('G', 6 * ROW);
      expect(rows()).toBe('C G D E A B');
      expect(slots()).toEqual(['A', 'B']);
    });

    it('keeps the size of the row', async () => {
      await setUp();
      const { height, width } = rowOf('A').getBoundingClientRect();
      await drag('A', 5);
      const row = rowOf('A').getBoundingClientRect();
      expect([row.height, row.width]).toEqual([height, width]);
    });
  });

  describe('the copy', () => {
    it('has the name and the size of the row, and follows the pointer up and down', async () => {
      await setUp((h) => h.groups.set({ G: 'BC' }));
      const row = rowOf('B').getBoundingClientRect();

      pressOn(handleOf('B'));
      pointer = { ...pointer, clientX: pointer.clientX + 60 };
      await moveBy(30);

      const box = copy()!.getBoundingClientRect();
      expect(copy()!.textContent!.trim()).toBe('B');
      expect(copy()!.getAttribute('aria-hidden')).toBe('true');
      expect(box.top).toBeCloseTo(row.top + 30, 0);
      expect(box.left).toBeCloseTo(row.left, 0);
      expect(box.width).toBeCloseTo(row.width, 0);
      expect(box.height).toBeCloseTo(row.height, 0);
    });

    it('stays inside the list at both ends, and adds nothing to what scrolls', async () => {
      await setUp((h) => h.height.set(8 * ROW));
      const { scrollHeight } = scroller();

      await drag('B', 20 * ROW);
      expect(copy()!.getBoundingClientRect().bottom).toBeCloseTo(
        list().getBoundingClientRect().bottom,
        0,
      );
      expect(scroller().scrollHeight).toBe(scrollHeight);
      await moveBy(-40 * ROW);
      expect(topOf(copy()!)).toBeCloseTo(topOf(list()), 0);
    });

    it('has the start edge of the row from right to left too', async () => {
      await setUp((h) => h.groups.set({ G: 'BC' }));
      root.dir = 'rtl';
      const row = rowOf('B').getBoundingClientRect();
      await drag('B', 10);
      expect(copy()!.getBoundingClientRect().right).toBeCloseTo(row.right, 0);
    });
  });

  it('checks no row while the place stays the same', async () => {
    await setUp();
    await drag('A', 5);
    const { checks } = host;

    await moveBy(3);
    await moveBy(3);

    expect(host.checks).toBe(checks);
    await moveBy(ROW);
    expect(host.checks).toBeGreaterThan(checks);
  });
});

describe('WjGridColumnList: who can start a drag (#858)', () => {
  it.each([
    ['mouse', 3, 4],
    ['touch', 9, 10],
    ['pen', 9, 10],
  ])('a %s drags from its own threshold', async (pointerType, short, far) => {
    await setUp();
    const init = { ...FINGER, pointerType };

    await drag('A', short, init);
    expect(copy()).toBeNull();
    await moveBy(far - short, init);
    expect(copy()).not.toBeNull();
  });

  it.each([
    ['another button', { button: 2, buttons: 2 }],
    ['a second finger', { ...FINGER, isPrimary: false }],
  ])('not %s', async (_, init) => {
    await setUp();
    await drag('A', ROW, init);
    expect(copy()).toBeNull();
  });

  it('not the name', async () => {
    await setUp();
    pressOn(rowOf('A').querySelector<HTMLElement>('.header')!);
    await moveBy(ROW);
    expect(copy()).toBeNull();
  });

  it('not a dimmed handle, which lets a finger scroll', async () => {
    await setUp((h) => h.stuck.set('A'));

    expect(getComputedStyle(handleOf('A')).touchAction).toBe('auto');
    expect(getComputedStyle(handleOf('B')).touchAction).toBe('none');
    await drag('A', ROW);
    expect(copy()).toBeNull();
  });

  it('not a press on another handle during a drag', async () => {
    await setUp();
    await drag('A', ROW);
    const { clientY } = pointer;

    send(handleOf('D'), 'pointerdown', { pointerId: 98 });
    pointer = { ...pointer, clientY };
    await moveBy(ROW);

    expect(rows()).toBe('B C A D E');
    await letGo();
    expect(host.drops).toEqual(['after C']);
  });

  it('keeps the press from what is around the list', async () => {
    await setUp();
    pressOn(handleOf('A'));
    expect(host.presses).toBe(0);
  });
});

describe('WjGridColumnList: the handles (#858)', () => {
  it('are there with both moves and an owner of the drag', async () => {
    await setUp((h) => h.canMove.set(false));
    expect(root.querySelector('.handle')).toBeNull();

    host.canMove.set(true);
    await settle();
    expect(root.querySelectorAll('.handle')).toHaveLength(5);

    host.hasDrag.set(false);
    await settle();
    expect(root.querySelector('.handle')).toBeNull();
  });

  it('are hidden from assistive technology, and take no focus', async () => {
    await setUp();
    const handle = handleOf('A');
    expect(handle.getAttribute('aria-hidden')).toBe('true');
    expect(handle.tabIndex).toBe(-1);
    expect(handle.closest('label')).toBeNull();
  });

  it('take the width of their dots, without the empty sides of the icon (#856, D2)', async () => {
    await setUp();
    const { width, marginLeft, marginRight } = getComputedStyle(
      handleOf('A').querySelector('wj-grid-icon')!,
    );
    const sizes = [width, marginLeft, marginRight].map((size) => Number.parseFloat(size));
    expect(sizes).toEqual([16, -3, -3]);
  });

  it('are larger on touch, and the row stays as high', async () => {
    await setUp();
    const sizeOf = (): number[] => {
      const { width, height } = handleOf('A').getBoundingClientRect();
      return [width, height];
    };
    expect(sizeOf()).toEqual([24, 40]);
    root.classList.add('wj-grid-touch');
    expect(sizeOf()).toEqual([48, 48]);
  });
});

describe('WjGridColumnList: the ends of a drag (#858)', () => {
  it('leaves the column where it is on Escape, and keeps the key', async () => {
    await setUp();
    await drag('A', 2 * ROW);

    expect(key('Escape').defaultPrevented).toBe(true);
    await settle();

    expect(host.drops).toEqual([null]);
    expect(rows()).toBe('A B C D E');
    expectNoDrag();
  });

  it('keeps Escape until it is let go', async () => {
    await setUp();
    await drag('A', ROW);

    key('Escape');
    expect(key('Escape').defaultPrevented).toBe(true);
    key('Escape', 'keyup');
    expect(key('Escape').defaultPrevented).toBe(false);
  });

  it('gives Escape back when the window loses the focus', async () => {
    await setUp();
    await drag('A', ROW);
    key('Escape');
    window.dispatchEvent(new Event('blur'));
    expect(key('Escape').defaultPrevented).toBe(false);
  });

  it('keeps every key during a drag, and none before it', async () => {
    await setUp();
    const heard = vi.fn();
    root.addEventListener('keydown', heard);
    boxOf('B').focus();

    pressOn(handleOf('A'));
    expect(key('Tab').defaultPrevented).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);

    await moveBy(5);
    expect(key('Tab').defaultPrevented).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(copy()).not.toBeNull();
  });

  it('leaves the column where it is when the pointer is taken away', async () => {
    await setUp();
    await drag('A', ROW);
    send(document, 'pointercancel');
    await settle();
    expect(host.drops).toEqual([null]);
    expectNoDrag();
  });

  it('leaves the column where it is when the capture is lost', async () => {
    await setUp();
    await drag('A', ROW);
    send(list(), 'lostpointercapture');
    await settle();
    expect(host.drops).toEqual([null]);
  });

  it('says a release at the own place, and no press that never dragged', async () => {
    await setUp();
    await drag('A', 5);
    await letGo();
    expect(host.drops).toEqual([null]);

    pressOn(handleOf('A'));
    await letGo();
    expect(host.drops).toEqual([null]);
    expect(host.told).toEqual([true, false]);
  });

  it('ends without a word when the list goes, and gives back what it changed', async () => {
    await setUp((h) => {
      h.height.set(3 * ROW);
    });
    scroller().style.overflowAnchor = 'auto';
    await drag('A', ROW);
    expect(scroller().style.overflowAnchor).toBe('none');

    host.isShown.set(false);
    await settle();
    expect(host.drops).toEqual([]);
    expect(scroller().style.overflowAnchor).toBe('auto');
  });

  it('goes on when the app removes another column', async () => {
    await setUp();
    await drag('A', 2 * ROW);
    expect(rows()).toBe('B C A D E');

    host.order.set('ABDE');
    fixture.detectChanges();
    expect(rows()).toBe('A B D E');
    await settle();

    expect(rows()).toBe('B D A E');
    await letGo();
    expect(host.drops).toEqual(['after D']);
  });

  it('goes on when the app adds a column', async () => {
    await setUp();
    await drag('A', ROW);
    host.order.set('ABXCDE');
    await settle();
    expect(rows()).toBe('B A X C D E');
  });

  it('ends without a word when the column goes', async () => {
    await setUp();
    await drag('A', ROW);
    host.order.set('BCDE');
    await settle();
    expect(rows()).toBe('B C D E');
    expect(host.drops).toEqual([]);
    expect(host.told).toEqual([true, false]);
    expectNoDrag();
  });

  it('ends without a word when columns can no longer be moved', async () => {
    await setUp();
    await drag('A', ROW);
    host.canMove.set(false);
    await settle();
    expect(host.drops).toEqual([]);
    expectNoDrag();
  });

  it.each([
    ['the release', () => send(document, 'pointerup', { buttons: 0 })],
    ['Escape', () => key('Escape')],
  ])('drops nothing when %s comes before the frame that misses the column', async (_, end) => {
    await setUp();
    await drag('A', ROW);
    host.order.set('BCDE');
    end();
    await settle();
    expect(host.drops).toEqual([]);
    expectNoDrag();
  });
});

describe('WjGridColumnList: the click after a drag (#858)', () => {
  const click = (target: HTMLElement, detail = 1): MouseEvent => {
    const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail });
    target.dispatchEvent(event);
    return event;
  };

  it('does nothing, and the one after it does', async () => {
    await setUp();
    await drag('A', ROW);
    await letGo();

    click(scroller());
    expect(host.clicks).toBe(0);
    click(scroller());
    expect(host.clicks).toBe(1);
  });

  it('is not waited for: the next tap after a finger works', async () => {
    await setUp();
    await drag('A', ROW, FINGER);
    await letGo(FINGER);

    pressOn(boxOf('C'), FINGER);
    click(boxOf('C'));
    expect(host.toggled).toEqual(['C']);
  });

  it('is not the one of a key', async () => {
    await setUp();
    await drag('A', ROW);
    await letGo();
    expect(document.activeElement).toBe(boxOf('A'));

    await userEvent.keyboard(' ');
    expect(host.toggled).toEqual(['A']);
  });
});

describe('WjGridColumnList: the scroll of a drag (#858)', () => {
  const LONG = 'ABCDEFGHIJKL';

  /** Scrolls until nothing moves any more. */
  async function wait(): Promise<void> {
    let before = -1;
    while (scroller().scrollTop !== before) {
      before = scroller().scrollTop;
      await settle();
      await settle();
    }
  }

  it('goes on near the bottom edge until the last place is in view, and not further', async () => {
    await setUp((h) => {
      h.order.set(LONG);
      h.height.set(4 * ROW);
      h.below.set(10 * ROW);
    });

    await drag('A', 3 * ROW + 10);
    await wait();

    expect(rows()).toBe('B C D E F G H I J K L A');
    expect(scroller().scrollTop).toBeGreaterThan(7 * ROW);
    expect(scroller().scrollTop).toBeLessThan(8 * ROW + 12);
    await letGo();
    expect(host.drops).toEqual(['after L']);
  });

  it('scrolls up as well, also from far outside the box', async () => {
    await setUp((h) => {
      h.order.set(LONG);
      h.height.set(4 * ROW);
      h.above.set(5 * ROW);
    });
    scroller().scrollTop = 10 * ROW;

    await drag('G', -30 * ROW);
    await wait();

    expect(rows()).toBe('G A B C D E F H I J K L');
    expect(scroller().scrollTop).toBeLessThanOrEqual(5 * ROW);
    expect(scroller().scrollTop).toBeGreaterThan(4 * ROW - 12);
  });

  it('does not scroll down while the last row in view goes up', async () => {
    await setUp((h) => {
      h.order.set(LONG);
      h.height.set(4 * ROW);
    });
    await drag('D', -6);
    await settle();
    expect(scroller().scrollTop).toBe(0);
  });

  it('scrolls only at the edge when the column crosses the top of the box', async () => {
    await setUp((h) => {
      h.order.set(LONG);
      h.height.set(6 * ROW);
    });
    scroller().scrollTop = 2 * ROW + 20;
    await settle();

    await drag('F', 5);
    await moveBy(-ROW);
    await moveBy(ROW);
    expect(scroller().scrollTop).toBe(2 * ROW + 20);
  });

  it('reaches the last place of a column that leaves a group of its own', async () => {
    await setUp((h) => {
      h.order.set('XZA');
      h.groups.set({ G: 'XA' });
      h.height.set(3 * ROW);
    });
    expect(rows()).toBe('G X Z G A');

    await drag('X', 3 * ROW);
    await wait();

    expect(rows()).toBe('Z G A X');
    await letGo();
    expect(host.drops).toEqual(['after A']);
  });

  it('gives the box its own scroll anchoring back', async () => {
    await setUp((h) => h.height.set(3 * ROW));
    await drag('A', 5);
    expect(scroller().style.overflowAnchor).toBe('none');
    await letGo();
    expect(scroller().style.overflowAnchor).toBe('');
  });
});

describe('WjGridColumnList: the glide (#858)', () => {
  let glides: { readonly element: HTMLElement; readonly animation: Animation }[];

  beforeEach(() => {
    glides = [];
    const { animate } = Element.prototype;
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
      this: Element,
      keyframes,
      options,
    ) {
      const animation = animate.call(this, keyframes, options);
      animation.pause();
      glides.push({ element: this as HTMLElement, animation });
      return animation;
    });
  });

  /** The rows that glide now. */
  const gliding = (): string[] =>
    glides
      .filter(({ animation }) => animation.playState === 'paused')
      .map(({ element }) => element.querySelector('.header')!.textContent!);

  it('starts the rows that make room where they were, and not the unit', async () => {
    await setUp();
    const top = topOf(rowOf('B'));

    await drag('A', ROW);
    expect(gliding()).toEqual(['B']);
    expect(topOf(rowOf('B'))).toBeCloseTo(top, 0);

    glides.forEach(({ animation }) => animation.finish());
    expect(topOf(rowOf('B'))).toBeCloseTo(top - ROW, 0);
  });

  it('moves a heading and its rows once each', async () => {
    await setUp((h) => h.groups.set({ G: 'BC' }));
    const tops = ['G', 'B', 'C'].map((name) => topOf(rowOf(name)));
    await drag('D', -3 * ROW);
    expect(rows()).toBe('A D G B C E');
    expect(gliding().sort((a, b) => a.localeCompare(b))).toEqual(['B', 'C', 'G']);
    expect(['G', 'B', 'C'].map((name) => topOf(rowOf(name)))).toEqual(tops);
  });

  it('goes back on Escape, and does not when the pointer is lost', async () => {
    await setUp();
    await drag('A', ROW);
    glides.forEach(({ animation }) => animation.finish());
    glides = [];
    key('Escape');
    await settle();
    expect(gliding()).toEqual(['B']);
    key('Escape', 'keyup');
    glides.forEach(({ animation }) => animation.finish());

    await drag('A', ROW);
    expect(gliding()).toEqual(['B']);
    send(document, 'pointercancel');
    await settle();
    expect(gliding()).toEqual([]);
  });

  it('lets the rows end their way after a release', async () => {
    await setUp();
    pressOn(handleOf('A'));
    moveOnly(ROW);
    await letGo();
    expect(rows()).toBe('B A C D E');
    expect(gliding()).toEqual(['B']);
  });

  it('is not there with reduced motion', async () => {
    const real = window.matchMedia;
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      query.includes('reduced-motion')
        ? ({ matches: true } as MediaQueryList)
        : real.call(window, query),
    );
    await setUp();
    await drag('A', ROW);
    expect(rows()).toBe('B A C D E');
    expect(glides).toEqual([]);
  });
});

describe('WjGridColumnList: the focus after a drag (#858)', () => {
  const outside = (): HTMLElement => root.querySelector('#outside')!;

  it('goes to the box of the column that moved', async () => {
    await setUp();
    outside().focus();
    await drag('A', ROW);
    expect(document.activeElement).toBe(outside());
    await letGo();
    expect(document.activeElement).toBe(boxOf('A'));
  });

  it('goes to the heading that holds the group, also of a run it joined', async () => {
    await setUp((h) => h.groups.set({ G: 'ABDE' }));
    await drag('G', 6 * ROW);
    await letGo();
    expect(rows()).toBe('C G D E A B');
    expect(document.activeElement).toBe(boxOf('G'));
  });

  it('is there before the owner says anything', async () => {
    await setUp();
    outside().focus();
    const drop = vi.spyOn(host, 'drop').mockImplementation(() => {
      expect(list().contains(document.activeElement)).toBe(true);
    });
    await drag('A', ROW);
    await letGo();
    expect(drop).toHaveBeenCalledOnce();
  });

  it('stays where it is after a cancelled drag, outside the list', async () => {
    await setUp();
    outside().focus();
    await drag('A', ROW);
    key('Escape');
    await settle();
    expect(document.activeElement).toBe(outside());
  });

  it('comes back to the column after a cancelled drag, from the list', async () => {
    await setUp();
    rowOf('B').querySelector('button')!.focus();
    await drag('A', ROW);
    key('Escape');
    await settle();
    expect(document.activeElement).toBe(boxOf('A'));
  });

  it('goes to the first box when the column is gone, from the list alone', async () => {
    await setUp();
    boxOf('A').focus();
    await drag('A', ROW);
    host.order.set('BCDE');
    await settle();
    expect(document.activeElement).toBe(boxOf('B'));

    outside().focus();
    await drag('B', ROW);
    host.order.set('CDE');
    await settle();
    expect(document.activeElement).toBe(outside());
  });

  it('stays where it is after a press that never dragged', async () => {
    await setUp();
    boxOf('C').focus();
    pressOn(handleOf('A'));
    await letGo();
    expect(document.activeElement).toBe(boxOf('C'));
  });
});
