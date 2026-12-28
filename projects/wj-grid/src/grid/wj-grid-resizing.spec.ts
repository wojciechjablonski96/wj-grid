import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WJ_GRID_EN, WjGrid, WjGridColumn, WjGridSortKey } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  nextFrame,
  frames,
  settle,
  headerCell,
  announcement,
  liveRegionText,
  description,
  inResizeMode,
  press,
  keydown,
  pointer,
  focusHeader,
  headers,
  gridElement,
  fakeDelays,
  elapse,
  useGrid,
} from './testing/grid-dom';
import { watchPointerFollowers } from './testing/document-listeners';

/*
 * Column resizing in a real browser: the pointer drag,
 * the two clicks, resize mode by keyboard, bounds, announcements, and the gesture's lifecycle.
 * The grid is 50 rem wide and 27.5 rem tall: Name is 10 rem, Age 8 rem, Joined and City share
 * the rest.
 */

interface Person {
  id: number;
  name: string;
  age: number;
  joined: Date;
  city: string;
}

const T = WJ_GRID_EN.texts;

const PEOPLE: Person[] = [
  { id: 0, name: 'Carla', age: 30, joined: new Date(2020, 0, 1), city: 'Roma' },
  { id: 1, name: 'anna', age: 25, joined: new Date(2021, 5, 1), city: 'Milano' },
  { id: 2, name: 'Bruno', age: 30, joined: new Date(2019, 2, 1), city: 'Bari' },
];

@Component({
  imports: [WjGrid],
  template: `
    <div [attr.dir]="dir()">
      <wj-grid
        ariaLabel="People"
        [style.height.rem]="27.5"
        [style.width]="width()"
        [columns]="columns()"
        [rows]="rows()"
        [rowId]="rowId"
        [widths]="widths()"
        [(sort)]="sort"
        (widthsChange)="widthsChange($event)"
      />
    </div>
  `,
})
class ResizeHost {
  readonly ageCompare = vi.fn((a: unknown, b: unknown) => Number(a) - Number(b));
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      rowHeader: true,
      sortable: true,
      resizable: true,
      width: 10,
    },
    {
      id: 'age',
      header: 'Age',
      field: 'age',
      type: 'number',
      sortable: true,
      resizable: true,
      width: 8,
      compare: (a, b) => this.ageCompare(a, b),
    },
    { id: 'joined', header: 'Joined', field: 'joined', type: 'date' },
    { id: 'city', header: 'City', field: 'city', resizable: true, hideBelow: 30 },
  ]);
  readonly rows = signal<readonly Person[]>(PEOPLE);
  readonly rowId = (row: Person): number => row.id;
  readonly width = signal('50rem');
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly widths = signal<Readonly<Record<string, number>>>({});
  readonly widthsChange = vi.fn((widths: Readonly<Record<string, number>>) =>
    this.widths.set(widths),
  );
}

let fixture: ComponentFixture<ResizeHost>;
let host: ResizeHost;
let grid: HTMLElement;

async function setUp(configure: (h: ResizeHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(ResizeHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  grid = gridElement();
}

/** Makes only the given column changes, keeping the others. */
function withColumn(h: ResizeHost, id: string, change: Partial<WjGridColumn<Person>>): void {
  h.columns.update((cs) =>
    cs.map((column) => (column.id === id ? { ...column, ...change } : column)),
  );
}

function bodyCell(column: number): HTMLElement {
  return grid.querySelector<HTMLElement>(`[aria-rowindex="2"] [data-col="${column}"]`)!;
}

function handle(name: string): HTMLElement {
  return headerCell(name).querySelector<HTMLElement>('.resize-handle')!;
}

/** A header's width in px, as rendered. */
function widthOf(name: string): number {
  return headerCell(name).getBoundingClientRect().width;
}

/** The share of the grid's visible width a width in rem takes, as announced. */
function share(rem: number): number {
  return (rem * 16) / grid.clientWidth;
}

/** The x of a header's leading edge: left in LTR, right in RTL. */
function leading(name: string): number {
  const rect = headerCell(name).getBoundingClientRect();
  return host.dir() === 'rtl' ? rect.right : rect.left;
}

/** The x that many rem from a header's leading edge, towards its trailing edge. */
function at(name: string, rem: number): number {
  return leading(name) + (host.dir() === 'rtl' ? -rem : rem) * 16;
}

/** Presses a header's handle at its trailing edge and moves it to `toX`; does not release. */
async function startDrag(name: string, toX: number): Promise<HTMLElement> {
  const target = handle(name);
  const rect = headerCell(name).getBoundingClientRect();
  const from = host.dir() === 'rtl' ? rect.left + 2 : rect.right - 2;
  pointer(target, 'pointerdown', from);
  pointer(target, 'pointermove', toX);
  await settle();
  return target;
}

async function drag(name: string, toX: number): Promise<void> {
  const target = await startDrag(name, toX);
  pointer(target, 'pointerup', toX);
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  await settle();
}

/** A click on a header's handle, without moving: enters resize mode. */
async function clickHandle(name: string, init: PointerEventInit = {}): Promise<void> {
  const target = handle(name);
  const x = target.getBoundingClientRect().left + 2;
  pointer(target, 'pointerdown', x, init);
  pointer(target, 'pointerup', x, init);
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  await settle();
}

/** A double-click on a header's handle: two clicks, then `dblclick`. */
async function dblClickHandle(name: string): Promise<void> {
  await clickHandle(name);
  await clickHandle(name);
  handle(name).dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
  await settle();
}

/** Whether an element clips its content. */
function truncated(element: Element): boolean {
  return element.scrollWidth > element.clientWidth;
}

const enterMode = (): Promise<void> => press('{Control>}{Enter}{/Control}');

/** Moves a dragged handle to each x, and gives the width after each. */
async function widthsAlong(target: HTMLElement, name: string, xs: number[]): Promise<number[]> {
  const widths: number[] = [];
  for (const x of xs) {
    pointer(target, 'pointermove', x);
    await settle();
    widths.push(Math.round(widthOf(name)));
  }
  return widths;
}

describe('WjGrid resizing: drag the handle', () => {
  for (const dir of ['ltr', 'rtl'] as const) {
    it(`follows the pointer and writes widths once on release, ${dir}`, async () => {
      await setUp((host) => host.dir.set(dir));

      const target = await startDrag('Name', at('Name', 12.5));
      expect(grid.classList).toContain('wj-grid-dragging');
      expect(widthOf('Name')).toBeCloseTo(200, 0);
      expect(host.widthsChange).not.toHaveBeenCalled();

      pointer(target, 'pointermove', at('Name', 14));
      await settle();
      expect(widthOf('Name')).toBeCloseTo(224, 0);

      pointer(target, 'pointerup', at('Name', 14));
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      await settle();

      expect(host.widthsChange).toHaveBeenCalledTimes(1);
      expect(host.widths()).toEqual({ name: 14 });
      expect(widthOf('Name')).toBeCloseTo(224, 0);
      expect(host.sort()).toEqual([]);
      expect(grid.classList).not.toContain('wj-grid-dragging');
      expect(announcement()).toBe(T.widthSet('Name', share(14)));
    });
  }

  for (const dir of ['ltr', 'rtl'] as const) {
    it(`counts each move once when the trailing edge cannot move, ${dir} (#544)`, async () => {
      await setUp((h) => {
        h.dir.set(dir);
        h.columns.update(([name, age, joined]) => [name, joined, age]);
      });
      const x = (rem: number): number => from + (dir === 'rtl' ? -rem : rem) * 16;
      const from = at('Age', 0);

      // Joined shrinks to its minimum on the way to 40 rem, and the grid overflows from there.
      const target = await startDrag('Age', x(7));
      const widths = await widthsAlong(target, 'Age', [7, 7.5, 7, 40, 41, 40, 8].map(x));
      expect(widths).toEqual([7, 7.5, 7, 40, 41, 40, 8].map((rem) => rem * 16));

      pointer(target, 'pointerup', x(7));
      await settle();
      expect(host.widths()).toEqual({ age: 7 });
    });
  }

  it('counts each move once in a grid scrolled to its end (#544)', async () => {
    await setUp((h) => {
      h.columns.update(([name, age]) => [{ ...name, width: 60 }, age]);
      h.widths.set({ age: 20 });
    });
    grid.scrollLeft = grid.scrollWidth;
    await settle();
    const from = leading('Age');

    const target = await startDrag('Age', from + 15 * 16);
    const widths = await widthsAlong(
      target,
      'Age',
      [15, 15.5, 15, 16].map((rem) => from + rem * 16),
    );

    expect(widths).toEqual([15, 15.5, 15, 16].map((rem) => rem * 16));
    pointer(target, 'pointercancel', from);
    await settle();
  });

  it('rounds to 1/16 rem, and keeps header and body edges together', async () => {
    await setUp();

    const target = await startDrag('Name', at('Name', 12.52));
    const header = headerCell('Name').getBoundingClientRect();
    const body = bodyCell(0).getBoundingClientRect();
    expect(widthOf('Name')).toBeCloseTo(12.5 * 16, 1);
    expect(Math.abs(header.right - body.right)).toBeLessThanOrEqual(0.5);
    const ageHeader = headerCell('Age').getBoundingClientRect();
    expect(Math.abs(ageHeader.right - bodyCell(1).getBoundingClientRect().right)).toBeLessThan(0.5);

    pointer(target, 'pointerup', at('Name', 12.52));
    await settle();
    expect(host.widths()).toEqual({ name: 12.5 });
  });

  it('drops the drag when its handle goes, and the keyboard works again (#750)', async () => {
    await setUp();
    await focusHeader(0);
    await startDrag('Name', at('Name', 14));

    withColumn(host, 'name', { resizable: false });
    await settle();
    expect(handle('Name')).toBeNull();
    pointer(document.body, 'pointerup', at('Name', 14));
    await settle();

    expect(grid.classList).not.toContain('wj-grid-dragging');
    expect(widthOf('Name')).toBe(160);
    expect(host.widthsChange).not.toHaveBeenCalled();
    await press('{ArrowRight}');
    expect(document.activeElement).toBe(headerCell('Age'));
  });

  it('does not drag below 4 px of movement', async () => {
    await setUp();
    const target = handle('Name');
    const x = target.getBoundingClientRect().left + 2;

    pointer(target, 'pointerdown', x);
    pointer(target, 'pointermove', x + 3);
    await settle();

    expect(grid.classList).not.toContain('wj-grid-dragging');
    expect(headerCell('Name').classList).not.toContain('resizing');
    expect(widthOf('Name')).toBe(160);
    pointer(target, 'pointercancel', x + 3);
    await settle();
    expect(host.widthsChange).not.toHaveBeenCalled();
  });

  for (const type of ['pointercancel', 'lostpointercapture']) {
    it(`writes nothing when the gesture ends with ${type}`, async () => {
      await setUp();

      const target = await startDrag('Name', at('Name', 15));
      pointer(target, type, at('Name', 15));
      await settle();
      pointer(target, 'pointerup', at('Name', 15));
      await settle();

      expect(host.widthsChange).not.toHaveBeenCalled();
      expect(widthOf('Name')).toBe(160);
      expect(grid.classList).not.toContain('wj-grid-dragging');
      expect(inResizeMode()).toBe(false);
    });
  }
});

describe('WjGrid resizing: the grid scrolls sideways during a drag (#740)', () => {
  for (const dir of ['ltr', 'rtl'] as const) {
    describe(`${dir}`, () => {
      /** Towards the end of the row, in the window and as `scrollLeft` counts it. */
      const forward = dir === 'rtl' ? -1 : 1;

      async function scrollBy(px: number): Promise<void> {
        grid.scrollLeft += px * forward;
        await frames(3);
      }

      it('keeps the edge under the pointer', async () => {
        await setUp((h) => {
          h.dir.set(dir);
          h.widths.set({ name: 10, city: 80 });
        });
        const x = at('Name', 14);
        const target = await startDrag('Name', x);

        await scrollBy(100);
        expect(Math.round(widthOf('Name'))).toBe(14 * 16 + 100);
        expect(await widthsAlong(target, 'Name', [x + forward])).toEqual([14 * 16 + 101]);
        await scrollBy(-40);
        expect(Math.round(widthOf('Name'))).toBe(14 * 16 + 61);

        pointer(target, 'pointerup', x);
        await settle();
        expect(host.widths()).toMatchObject({ name: 14 + 60 / 16 });
      });

      it('counts only the scroll of the user in a grid scrolled to its end', async () => {
        await setUp((h) => {
          h.dir.set(dir);
          h.columns.update(([name, age]) => [{ ...name, width: 60 }, age]);
          h.widths.set({ age: 20 });
        });
        await scrollBy(grid.scrollWidth);
        const from = at('Age', 0);
        const x = (rem: number): number => from + rem * 16 * forward;
        const target = await startDrag('Age', x(15));

        expect(await widthsAlong(target, 'Age', [x(12)])).toEqual([12 * 16]);
        await scrollBy(-32);
        expect(await widthsAlong(target, 'Age', [x(12), x(13)])).toEqual([10 * 16, 11 * 16]);

        pointer(target, 'pointercancel', from);
        await settle();
      });
    });
  }

  describe('a pinned column', () => {
    async function setUpPinned(pinned: 'start' | 'end', name: number, dir: 'ltr' | 'rtl' = 'ltr') {
      await setUp((h) => {
        h.dir.set(dir);
        h.columns.update(([first, ...others]) => [{ ...first, pinned }, ...others]);
        h.widths.set({ name, city: 80 });
      });
    }

    async function scrollTo(left: number): Promise<void> {
      grid.scrollLeft = left;
      await frames(3);
    }

    it.each([
      ['start', 'ltr'],
      ['start', 'rtl'],
      ['end', 'ltr'],
      ['end', 'rtl'],
    ] as const)('its width stays: %s, %s', async (side, dir) => {
      await setUpPinned(side, 10, dir);
      const { left, right } = handle('Name').getBoundingClientRect();
      const x = (left + right) / 2;
      const outward = (side === 'end') === (dir === 'ltr') ? -1 : 1;
      pointer(handle('Name'), 'pointerdown', x);
      const [before] = await widthsAlong(handle('Name'), 'Name', [x + 40 * outward]);

      await scrollTo(dir === 'rtl' ? -100 : 100);

      expect(await widthsAlong(handle('Name'), 'Name', [x + 41 * outward])).toEqual([before + 1]);
      pointer(handle('Name'), 'pointercancel', x);
      await settle();
    });

    it('its edge comes along once it is too wide to stick', async () => {
      await setUpPinned('start', 10);
      const x = at('Name', 30);
      const target = await startDrag('Name', x);
      await settle();

      await scrollTo(100);

      expect(await widthsAlong(target, 'Name', [x + 1])).toEqual([30 * 16 + 101]);
      pointer(target, 'pointercancel', x);
      await settle();
    });

    it.each([
      ['too wide to stick', 10, 30, 30 * 16 + 100],
      ['narrow enough to stick', 30, 15, 15 * 16],
    ])('one move is enough to make it %s', async (_, from, to, width) => {
      await setUpPinned('start', from);
      const x = at('Name', to);
      const target = await startDrag('Name', at('Name', from + 1));
      await scrollTo(100);

      expect(await widthsAlong(target, 'Name', [x])).toEqual([width]);
      pointer(target, 'pointercancel', x);
      await settle();
    });

    it('its width stays once it is narrow enough to stick', async () => {
      await setUpPinned('start', 30);
      const x = at('Name', 15);
      const target = await startDrag('Name', x);
      await settle();

      await scrollTo(100);

      expect(await widthsAlong(target, 'Name', [x + 1])).toEqual([15 * 16 + 1]);
      pointer(target, 'pointercancel', x);
      await settle();
    });
  });

  it('a release right after a scroll writes the width under the pointer', async () => {
    await setUp((h) => h.widths.set({ name: 10, city: 80 }));
    const x = at('Name', 14);
    const target = await startDrag('Name', x);

    grid.scrollLeft = 32;
    pointer(target, 'pointerup', x);
    await settle();

    expect(host.widths()).toMatchObject({ name: 16 });
  });

  it('listens to the scroll of the grid only while a handle is pressed', async () => {
    await setUp();
    const added = vi.spyOn(grid, 'addEventListener');
    const removed = vi.spyOn(grid, 'removeEventListener');
    const scrollListeners = (spy: typeof added | typeof removed) =>
      spy.mock.calls.filter(([type]) => type === 'scroll').map(([, listener]) => listener);

    const x = at('Name', 14);
    const target = await startDrag('Name', x);
    expect(scrollListeners(added)).toHaveLength(1);
    expect(scrollListeners(removed)).toEqual([]);

    pointer(target, 'pointerup', x);
    await settle();
    expect(scrollListeners(removed)).toEqual(scrollListeners(added));
  });
});

describe('WjGrid resizing: a column pinned to the end', () => {
  /** The middle of a handle, in the window. */
  function handleAt(name: string): number {
    const { left, right } = handle(name).getBoundingClientRect();
    return (left + right) / 2;
  }

  /** Drags the handle by `by` px and expects it under the pointer, with the outer edge in place. */
  async function expectFollows(name: string, by: number): Promise<void> {
    const cell = headerCell(name);
    const outer = (): number =>
      cell.getBoundingClientRect()[host.dir() === 'rtl' ? 'left' : 'right'];
    const [x, edge] = [handleAt(name), outer()];
    pointer(handle(name), 'pointerdown', x);
    pointer(handle(name), 'pointermove', x + by);
    await nextFrame();
    await settle();
    expect(Math.abs(handleAt(name) - (x + by))).toBeLessThan(6);
    expect(Math.abs(outer() - edge)).toBeLessThan(1);
    pointer(handle(name), 'pointerup', x + by);
    await settle();
  }

  /** The columns with City, or City and Age, pinned to the end. */
  function pinned(...ids: string[]): (h: ResizeHost) => void {
    return (h) =>
      ids.forEach((id) => withColumn(h, id, { pinned: 'end', width: 8, hideBelow: undefined }));
  }

  it('its handle follows the pointer, in a grid that scrolls sideways', async () => {
    await setUp((h) => {
      pinned('city')(h);
      ['name', 'joined'].forEach((id) => withColumn(h, id, { width: 30 }));
    });
    const before = widthOf('City');
    await expectFollows('City', -48);
    expect(Math.abs(widthOf('City') - before - 48)).toBeLessThan(6);
  });

  it('its handle follows the pointer, with a flexible column before it', async () => {
    await setUp(pinned('age', 'city'));
    await expectFollows('Age', -48);
    await expectFollows('City', 32);
  });

  it('it stays at the end of a grid its columns do not fill', async () => {
    await setUp((h) => {
      pinned('city')(h);
      withColumn(h, 'joined', { width: 10 });
    });
    const inner = grid.getBoundingClientRect().left + grid.clientLeft + grid.clientWidth;
    expect(Math.abs(headerCell('City').getBoundingClientRect().right - inner)).toBeLessThan(1);
    const cell = bodyCell(3).getBoundingClientRect();
    expect(Math.abs(cell.right - inner)).toBeLessThan(1);
    await expectFollows('City', -48);
  });

  it('mirrors from right to left', async () => {
    await setUp((h) => {
      h.dir.set('rtl');
      pinned('city')(h);
    });
    await expectFollows('City', 48);
  });

  it('an arrow moves the inner edge its way', async () => {
    await setUp(pinned('city'));
    await clickHandle('City');
    const before = headerCell('City').getBoundingClientRect();
    await press('{ArrowLeft}');
    await settle();
    const after = headerCell('City').getBoundingClientRect();
    expect(after.left).toBeLessThan(before.left);
    expect(Math.abs(after.right - before.right)).toBeLessThan(1);
  });

  it('a click places the inner edge', async () => {
    await setUp(pinned('city'));
    await clickHandle('City');
    const { right, top } = headerCell('City').getBoundingClientRect();
    const target = headerCell('Joined');
    const init = { bubbles: true, isPrimary: true, clientX: right - 12 * 16, clientY: top + 4 };
    target.dispatchEvent(new PointerEvent('pointerdown', { ...init, cancelable: true }));
    target.dispatchEvent(new PointerEvent('pointerup', init));
    target.dispatchEvent(new MouseEvent('click', { ...init, detail: 1 }));
    await settle();
    expect(host.widths()).toEqual({ city: 12 });
  });
});

describe('WjGrid resizing: click the handle, then place the edge', () => {
  it('a click on the handle focuses the header and enters resize mode', async () => {
    await setUp();

    fakeDelays();
    await clickHandle('Name');

    expect(inResizeMode()).toBe(true);
    expect(document.activeElement).toBe(headerCell('Name'));
    expect(headerCell('Name').classList).toContain('resizing');
    expect(host.sort()).toEqual([]);
    // Announced after the focus move, which a screen reader reads first.
    expect(announcement()).toBe('');
    await elapse(300);
    expect(announcement()).toBe(`${T.resizeStarted('Name')} ${T.columnWidth('Name', share(10))}`);
  });

  it('a press in the header row places the edge and confirms, without sorting', async () => {
    await setUp();
    await clickHandle('Name');

    const age = headerCell('Age');
    pointer(age, 'pointerdown', at('Name', 13));
    age.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();

    expect(host.widths()).toEqual({ name: 13 });
    expect(host.sort()).toEqual([]);
    expect(inResizeMode()).toBe(false);
    expect(announcement()).toBe(T.widthSet('Name', share(13)));
  });

  it('a press before the leading edge sets the minimum', async () => {
    await setUp();
    await clickHandle('Age');

    const name = headerCell('Name');
    pointer(name, 'pointerdown', leading('Name') + 4);
    name.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();

    expect(host.widths()).toEqual({ age: 5 });
    expect(host.sort()).toEqual([]);
  });

  it('a press on another handle confirms, and starts a new press', async () => {
    await setUp();
    await clickHandle('Name');
    await press('{ArrowRight}');

    await clickHandle('Age');

    expect(host.widths()).toEqual({ name: 10.5 });
    expect(inResizeMode()).toBe(true);
    expect(headerCell('Age').classList).toContain('resizing');
    expect(document.activeElement).toBe(headerCell('Age'));
  });

  it('a touch press on a handle does nothing: a finger resizes through the menu', async () => {
    await setUp();

    await clickHandle('Age', { pointerType: 'touch' });

    expect(inResizeMode()).toBe(false);
    expect(host.widthsChange).not.toHaveBeenCalled();
  });

  it('a press elsewhere in the grid confirms the shown width, without sorting', async () => {
    await setUp();
    await clickHandle('Name');
    await press('{ArrowRight}');

    await userEvent.click(bodyCell(1));
    await settle();

    expect(host.widths()).toEqual({ name: 10.5 });
    expect(host.sort()).toEqual([]);
    expect(inResizeMode()).toBe(false);
  });
});

describe('WjGrid resizing: a finger resizes through the header menu', () => {
  const TOUCH: PointerEventInit = { pointerType: 'touch' };

  function glyph(name: string): HTMLElement {
    return headerCell(name).querySelector<HTMLElement>('.menu-glyph')!;
  }

  /** A finger tap: the pointer events, then the click the browser sends. */
  async function tap(target: Element): Promise<void> {
    const rect = target.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    pointer(target, 'pointerdown', x, TOUCH);
    pointer(target, 'pointerup', x, TOUCH);
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();
  }

  function item(label: string): HTMLElement {
    return Array.from(grid.querySelectorAll<HTMLElement>('[role=menuitem]')).find(
      (element) => element.textContent!.trim() === label,
    )!;
  }

  it('a finger opens the menu, chooses Resize and places the edge by keys', async () => {
    await setUp();

    await tap(glyph('Name'));
    expect(grid.classList).toContain('wj-grid-touch');
    await tap(item(T.menuResize));

    expect(grid.querySelector('[role=menu]')).toBeNull();
    expect(inResizeMode()).toBe(true);
    expect(document.activeElement).toBe(headerCell('Name'));

    await press('{ArrowRight}');
    await press('{Enter}');

    expect(host.widths()).toEqual({ name: 10.5 });
    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(inResizeMode()).toBe(false);
    expect(host.sort()).toEqual([]);
  });

  it('after a finger the handles take no presses and the glyph is a 48 px target', async () => {
    await setUp();
    pointer(bodyCell(1), 'pointerdown', bodyCell(1).getBoundingClientRect().left + 2, TOUCH);
    await settle();

    expect(getComputedStyle(handle('Name')).pointerEvents).toBe('none');
    const before = getComputedStyle(glyph('Name'), '::before');
    expect(before.content).not.toBe('none');
    const rect = glyph('Name').getBoundingClientRect();
    expect(rect.width + 2 * parseFloat(before.left) * -1).toBe(48);
  });

  it('a mouse press gives the handles their presses back', async () => {
    await setUp();
    pointer(bodyCell(1), 'pointerdown', bodyCell(1).getBoundingClientRect().left + 2, TOUCH);
    await settle();

    pointer(bodyCell(1), 'pointerdown', bodyCell(1).getBoundingClientRect().left + 2);
    await settle();

    expect(grid.classList).not.toContain('wj-grid-touch');
    expect(getComputedStyle(handle('Name')).pointerEvents).toBe('auto');
  });

  it('a finger drag on a handle does not resize or enter the mode', async () => {
    await setUp();
    const target = handle('Age');
    const from = headerCell('Age').getBoundingClientRect().right - 2;
    pointer(target, 'pointerdown', from, TOUCH);
    pointer(target, 'pointermove', at('Age', 14), TOUCH);
    pointer(target, 'pointerup', at('Age', 14), TOUCH);
    await settle();

    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(widthOf('Age')).toBeCloseTo(8 * 16, 1);
    expect(inResizeMode()).toBe(false);
  });
});

describe('WjGrid resizing: fit', () => {
  it('a double-click narrows to the rendered rows, writes once and does not sort', async () => {
    await setUp();

    await dblClickHandle('Name');

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    const width = host.widths()['name'];
    expect(width).toBeLessThan(10);
    expect(widthOf('Name')).toBeCloseTo(width * 16, 1);
    expect(truncated(bodyCell(0))).toBe(false);
    expect(truncated(headerCell('Name').querySelector('.header-text')!)).toBe(false);
    expect(host.sort()).toEqual([]);
    expect(inResizeMode()).toBe(false);
    expect(document.activeElement).toBe(headerCell('Name'));
  });

  it('a double-click widens to a long cell', async () => {
    await setUp((host) =>
      host.rows.set([{ ...PEOPLE[0], name: 'A rather long name that overflows the column' }]),
    );
    expect(truncated(bodyCell(0))).toBe(true);

    await dblClickHandle('Name');

    expect(host.widths()['name']).toBeGreaterThan(10);
    expect(truncated(bodyCell(0))).toBe(false);
  });

  it('a wrapped header ends on one line (#268, D10)', async () => {
    await setUp((host) => withColumn(host, 'age', { header: 'Age in completed years' }));
    const height = (label: string): number =>
      headerCell(label).querySelector('.header-text')!.getBoundingClientRect().height;
    expect(height('Age in completed years')).toBeGreaterThan(height('Name'));

    await dblClickHandle('Age in completed years');

    expect(height('Age in completed years')).toBe(height('Name'));
  });

  it('a double-click announces only the fit', async () => {
    await setUp();

    fakeDelays();
    await dblClickHandle('Name');
    await elapse();

    expect(announcement()).toBe(T.widthFitted('Name', share(host.widths()['name'])));
  });

  it('a double-click after a drag does not fit', async () => {
    await setUp();
    await drag('Name', at('Name', 14));

    await clickHandle('Name');
    handle('Name').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    await settle();

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(host.widths()).toEqual({ name: 14 });
  });

  it('End fits in resize mode; Escape restores the width and writes nothing', async () => {
    await setUp((host) => host.widths.set({ name: 12 }));
    await focusHeader(0);
    await enterMode();

    await press('{End}');

    expect(inResizeMode()).toBe(true);
    expect(widthOf('Name')).toBeLessThan(160);
    expect(truncated(bodyCell(0))).toBe(false);
    expect(announcement()).toBe(T.widthFitted('Name', share(widthOf('Name') / 16)));
    expect(host.widthsChange).not.toHaveBeenCalled();

    await press('{Escape}');

    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(widthOf('Name')).toBe(192);
    expect(announcement()).toBe(T.widthCancelled('Name', share(12)));
  });

  it('End then Enter writes the fit once', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();

    await press('{End}');
    await press('{Enter}');

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(widthOf('Name')).toBeCloseTo(host.widths()['name'] * 16, 1);
    expect(inResizeMode()).toBe(false);
  });
});

describe('WjGrid resizing: resize mode by keyboard (WCAG 2.1.1, 4.1.3)', () => {
  it('Ctrl+Enter enters, arrows step, Enter confirms', async () => {
    await setUp();
    await focusHeader(0);

    await enterMode();
    expect(inResizeMode()).toBe(true);
    expect(announcement()).toBe(`${T.resizeStarted('Name')} ${T.columnWidth('Name', share(10))}`);

    await press('{ArrowRight}');
    expect(widthOf('Name')).toBe(168);
    await press('{Shift>}{ArrowRight}{/Shift}');
    expect(widthOf('Name')).toBe(232);
    await press('{ArrowLeft}');
    expect(widthOf('Name')).toBe(224);
    expect(host.widthsChange).not.toHaveBeenCalled();

    await press('{Enter}');

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(host.widths()).toEqual({ name: 14 });
    expect(host.sort()).toEqual([]);
    expect(inResizeMode()).toBe(false);
    expect(document.activeElement).toBe(headerCell('Name'));
    expect(announcement()).toBe(T.widthSet('Name', share(14)));
  });

  it('Cmd+Enter enters too; a header that does not resize ignores both', async () => {
    await setUp();
    await focusHeader(2);
    await enterMode();
    expect(inResizeMode()).toBe(false);

    await press('{ArrowLeft}{ArrowLeft}');
    await press('{Meta>}{Enter}{/Meta}');
    expect(inResizeMode()).toBe(true);
  });

  it('steps in the other direction in RTL', async () => {
    await setUp((host) => host.dir.set('rtl'));
    await focusHeader(0);
    await enterMode();

    await press('{ArrowLeft}');
    await press('{Enter}');

    expect(host.widths()).toEqual({ name: 10.5 });
  });

  it('announces a step once, 300 ms after the last one', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();
    const entered = announcement();
    fakeDelays();

    await press('{ArrowRight}');
    await press('{ArrowRight}');
    await elapse(299);
    expect(announcement()).toBe(entered);

    await elapse(1);
    expect(announcement()).toBe(T.columnWidth('Name', share(11)));
  });

  it('Home goes to the minimum and announces it at once', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();

    await press('{Home}');

    expect(widthOf('Name')).toBe(80);
    expect(announcement()).toBe(T.widthMinimum('Name'));
    const first = liveRegionText();
    await press('{ArrowLeft}');
    expect(widthOf('Name')).toBe(80);
    // Changed, so it is read again; the same words.
    expect(liveRegionText()).not.toBe(first);
    expect(announcement()).toBe(T.widthMinimum('Name'));
  });

  it('announces the maximum at once', async () => {
    await setUp((host) => withColumn(host, 'name', { maxWidth: 12 }));
    await focusHeader(0);
    await enterMode();

    await press('{Shift>}{ArrowRight}{/Shift}');

    expect(widthOf('Name')).toBe(192);
    expect(announcement()).toBe(T.widthMaximum('Name'));
  });

  it('Delete resets the column to its declared width', async () => {
    await setUp((host) => host.widths.set({ name: 15, age: 9 }));
    await focusHeader(0);
    await enterMode();

    await press('{Delete}');

    expect(host.widths()).toEqual({ age: 9 });
    expect(widthOf('Name')).toBe(160);
    expect(inResizeMode()).toBe(false);
    expect(announcement()).toBe(T.widthReset('Name'));
  });

  it('Escape cancels and announces the width it is back to', async () => {
    await setUp((host) => host.widths.set({ name: 12 }));
    await focusHeader(0);
    await enterMode();
    await press('{ArrowRight}');

    await press('{Escape}');

    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(widthOf('Name')).toBe(192);
    expect(inResizeMode()).toBe(false);
    expect(announcement()).toBe(T.widthCancelled('Name', share(12)));
  });

  it('Tab confirms and lets focus leave the grid', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();
    await press('{ArrowRight}');
    const seen: KeyboardEvent[] = [];
    const listen = (event: KeyboardEvent): void => {
      seen.push(event);
    };
    document.addEventListener('keydown', listen);
    try {
      await press('{Tab}');
    } finally {
      document.removeEventListener('keydown', listen);
    }

    expect(seen.find((event) => event.key === 'Tab')?.defaultPrevented).toBe(false);
    expect(host.widths()).toEqual({ name: 10.5 });
    expect(inResizeMode()).toBe(false);
  });

  it('a held Ctrl+Enter does not confirm the mode it entered', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();

    const held = keydown({ key: 'Enter', ctrlKey: true, repeat: true });
    await settle();

    expect(held.defaultPrevented).toBe(true);
    expect(inResizeMode()).toBe(true);
  });

  it('ignores arrows and Home with Ctrl, Meta or Alt, and focus stays', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();

    await press('{Control>}{ArrowRight}{/Control}');
    await press('{Alt>}{ArrowRight}{/Alt}');
    await press('{Meta>}{Home}{/Meta}');

    expect(widthOf('Name')).toBe(160);
    expect(document.activeElement).toBe(headerCell('Name'));
    expect(inResizeMode()).toBe(true);
  });

  it('a confirm with no change writes and announces nothing', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();
    const entered = announcement();
    fakeDelays();

    await press('{Enter}');
    await clickHandle('Name');
    await userEvent.click(bodyCell(1));
    await elapse();

    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(announcement()).toBe(entered);
  });

  it('focus leaving the header confirms', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();
    await press('{ArrowRight}');

    (document.activeElement as HTMLElement).blur();
    await settle();

    expect(host.widths()).toEqual({ name: 10.5 });
    expect(inResizeMode()).toBe(false);
  });
});

describe('WjGrid resizing: keys while a handle is pressed', () => {
  it('Escape while pressed returns to idle; other keys do nothing', async () => {
    await setUp();
    await userEvent.click(bodyCell(0));
    const target = handle('Name');
    const x = target.getBoundingClientRect().left + 2;
    pointer(target, 'pointerdown', x);

    const arrow = keydown({ key: 'ArrowRight' });
    await settle();
    expect(arrow.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(bodyCell(0));

    keydown({ key: 'Escape' });
    pointer(target, 'pointerup', x);
    await settle();

    expect(inResizeMode()).toBe(false);
    expect(host.widthsChange).not.toHaveBeenCalled();
  });

  it('Escape while dragging discards the width and announces it', async () => {
    await setUp();
    await userEvent.click(bodyCell(0));
    const target = await startDrag('Name', at('Name', 15));

    keydown({ key: 'Escape' });
    await settle();
    pointer(target, 'pointerup', at('Name', 15));
    await settle();

    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(widthOf('Name')).toBe(160);
    expect(grid.classList).not.toContain('wj-grid-dragging');
    expect(announcement()).toBe(T.widthCancelled('Name', share(10)));
  });
});

describe('WjGrid resizing: the click after Escape', () => {
  it('does not sort the column the pointer is released on (#544)', async () => {
    await setUp();
    await userEvent.click(bodyCell(0));
    await startDrag('Name', at('Name', 9));

    keydown({ key: 'Escape' });
    // The capture is gone: the pointer is over the header, not its handle.
    headerCell('Name').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await settle();

    expect(host.sort()).toEqual([]);
  });
});

describe('WjGrid resizing: bounds and entries', () => {
  it('clamps a drag to the bounds', async () => {
    await setUp((host) => withColumn(host, 'name', { minWidth: 6, maxWidth: 12 }));

    await drag('Name', at('Name', 30));
    expect(host.widths()).toEqual({ name: 12 });

    await drag('Name', at('Name', 1));
    expect(host.widths()).toEqual({ name: 6 });
  });

  it('renders a saved width out of bounds clamped, and never rewrites it', async () => {
    await setUp((host) => {
      host.width.set('200rem');
      host.widths.set({ name: 10000, age: 2 });
    });

    expect(widthOf('Name')).toBe(1600);
    expect(widthOf('Age')).toBe(80);
    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(host.widths()).toEqual({ name: 10000, age: 2 });
  });

  it('keeps entries for hidden, unknown and non-resizable columns, without effect', async () => {
    const widths = { city: 20, ghost: 7, joined: 30 };
    await setUp((host) => {
      host.width.set('25rem');
      host.widths.set(widths);
    });
    const joined = widthOf('Joined');

    host.width.set('50rem');
    await settle();

    expect(headers()).toContain('City');
    expect(widthOf('City')).toBe(320);
    expect(joined).not.toBe(480);
    expect(widthOf('Joined')).not.toBe(480);
    expect(host.widths()).toBe(widths);
  });

  it('ignores a bad value and warns once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await setUp((host) => host.widths.set({ name: -3 }));
      host.widths.set({ name: -3, age: 9 });
      await settle();

      expect(widthOf('Name')).toBe(160);
      expect(warn.mock.calls.filter(([m]) => String(m).includes('widths["name"]'))).toHaveLength(1);
    } finally {
      warn.mockRestore();
    }
  });
});

describe('WjGrid resizing: a width change does not sort or resolve again', () => {
  it('calls no compare and builds no formatter', async () => {
    await setUp((host) => host.sort.set([{ columnId: 'age', direction: 'asc' }]));
    host.ageCompare.mockClear();
    const numberFormat = vi.spyOn(Intl, 'NumberFormat');
    const dateFormat = vi.spyOn(Intl, 'DateTimeFormat');
    try {
      host.widths.set({ name: 12 });
      await settle();
      await drag('Age', at('Age', 11));

      expect(widthOf('Name')).toBe(192);
      expect(host.widths()).toEqual({ name: 12, age: 11 });
      expect(host.ageCompare).not.toHaveBeenCalled();
      expect(numberFormat).not.toHaveBeenCalled();
      expect(dateFormat).not.toHaveBeenCalled();
    } finally {
      numberFormat.mockRestore();
      dateFormat.mockRestore();
    }
  });
});

describe('WjGrid resizing: accessibility', () => {
  it('makes the header 48 px of cell for a column that only resizes', async () => {
    await setUp((host) =>
      host.columns.update((cs) =>
        cs.map((column) => ({ ...column, sortable: false, resizable: column.id === 'city' })),
      ),
    );
    expect(grid.querySelector<HTMLElement>('.header')!.offsetHeight).toBe(49);

    host.columns.update((cs) => cs.map((column) => ({ ...column, resizable: false })));
    await settle();
    expect(grid.querySelector<HTMLElement>('.header')!.offsetHeight).toBe(40);
  });

  it('describes a header by its hints, the menu keys included', async () => {
    await setUp();

    expect(description(headerCell('Name'))).toBe(`${T.sortHint} | ${T.resizeHint} | ${T.menuHint}`);
    expect(description(headerCell('City'))).toBe(`${T.resizeHint} | ${T.menuHint}`);
    expect(headerCell('Joined').hasAttribute('aria-describedby')).toBe(false);
  });

  it('announces nothing for a write by the app', async () => {
    await setUp();

    host.widths.set({ name: 12 });
    await settle();

    expect(widthOf('Name')).toBe(192);
    expect(announcement()).toBe('');
  });

  it('closes the tooltip during a resize; the first Escape cancels it', async () => {
    await setUp((host) =>
      withColumn(host, 'name', { headerDescription: 'Who the row is about', width: 5 }),
    );
    const tooltip = (): HTMLElement => grid.querySelector<HTMLElement>('.tooltip')!;
    await focusHeader(0);
    expect(tooltip().matches(':popover-open')).toBe(true);

    await enterMode();
    expect(tooltip().matches(':popover-open')).toBe(false);
    await press('{ArrowRight}');
    expect(tooltip().matches(':popover-open')).toBe(false);

    await press('{Escape}');
    expect(inResizeMode()).toBe(false);
    expect(announcement()).toBe(T.widthCancelled('Name', share(5)));

    await press('{Escape}');
    await clickHandle('Name');
    expect(inResizeMode()).toBe(true);
    expect(tooltip().matches(':popover-open')).toBe(false);
  });
});

describe('WjGrid resizing: gesture lifecycle', () => {
  it('ends silently when the column is removed', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();
    await press('{ArrowRight}');
    const entered = announcement();

    host.columns.update((cs) => cs.filter((column) => column.id !== 'name'));
    await settle();

    expect(inResizeMode()).toBe(false);
    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(announcement()).toBe(entered);
  });

  it('keeps running when the columns are replaced with the same ids', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();
    await press('{ArrowRight}');

    host.columns.update((cs) => cs.map((column) => ({ ...column })));
    await settle();
    expect(inResizeMode()).toBe(true);
    await press('{Enter}');

    expect(host.widths()).toEqual({ name: 10.5 });
  });

  it('ends silently when hideBelow hides the column', async () => {
    await setUp();
    await focusHeader(3);
    await enterMode();
    await press('{ArrowRight}');

    host.width.set('25rem');
    await settle();

    expect(headers()).not.toContain('City');
    expect(inResizeMode()).toBe(false);
    expect(host.widthsChange).not.toHaveBeenCalled();
  });

  it('returns to idle when the column is removed while pressed', async () => {
    await setUp();
    const target = handle('Name');
    const x = target.getBoundingClientRect().left + 2;
    pointer(target, 'pointerdown', x);

    host.columns.update((cs) => cs.filter((column) => column.id !== 'name'));
    await settle();
    pointer(target, 'pointerup', x);
    await settle();

    expect(inResizeMode()).toBe(false);
    expect(host.widthsChange).not.toHaveBeenCalled();
  });

  it('merges a write by the app during a drag, and in resize mode', async () => {
    await setUp();

    const target = await startDrag('Name', at('Name', 12));
    host.widths.set({ age: 9 });
    await settle();
    pointer(target, 'pointerup', at('Name', 12));
    await settle();
    expect(host.widths()).toEqual({ age: 9, name: 12 });

    await focusHeader(0);
    await enterMode();
    await press('{ArrowRight}');
    host.widths.set({ age: 9, city: 20 });
    await settle();
    await press('{Enter}');
    expect(host.widths()).toEqual({ age: 9, city: 20, name: 12.5 });
  });

  it('lets a drag continue when the rows change', async () => {
    await setUp();

    const target = await startDrag('Name', at('Name', 12));
    host.rows.set([...PEOPLE].reverse());
    await settle();
    pointer(target, 'pointermove', at('Name', 13));
    await settle();
    pointer(target, 'pointerup', at('Name', 13));
    await settle();

    expect(host.widths()).toEqual({ name: 13 });
  });

  it('still measures the grid during a drag', async () => {
    await setUp();

    const target = await startDrag('Name', at('Name', 12));
    host.width.set('25rem');
    await settle();
    expect(headers()).not.toContain('City');

    pointer(target, 'pointerup', at('Name', 12));
    await settle();
    expect(host.widths()).toEqual({ name: 12 });
  });
});

describe('WjGrid resizing: narrow grids', () => {
  it('keeps the edge in view after a step', async () => {
    await setUp((host) => {
      host.width.set('22.5rem');
      host.widths.set({ name: 20 });
    });
    await focusHeader(1);
    await enterMode();

    for (let i = 0; i < 3; i++) {
      await press('{Shift>}{ArrowRight}{/Shift}');
    }

    const box = grid.getBoundingClientRect();
    const edge = headerCell('Age').getBoundingClientRect().right;
    expect(widthOf('Age')).toBe(320);
    expect(edge).toBeLessThanOrEqual(box.left + grid.clientLeft + grid.clientWidth + 1);
    expect(edge).toBeGreaterThan(box.left);
  });

  it('scrolls sideways with restored wide widths', async () => {
    await setUp((host) => {
      host.width.set('22.5rem');
      host.widths.set({ name: 40 });
    });

    expect(widthOf('Name')).toBe(640);
    expect(grid.scrollWidth).toBeGreaterThanOrEqual(640 + 128 + 80);
    expect(grid.scrollWidth).toBeGreaterThan(grid.clientWidth);
  });
});

/*
 * Characterization of the resizing: what the code does today, each `preventDefault()`
 * included, so a change to the classes behind the grid cannot change it unnoticed.
 */
describe('WjGrid resizing, characterization', () => {
  const LONG = 'A name far too long to fit in ten rem of width';

  function tooltipOpen(): boolean {
    return grid.querySelector('.tooltip')!.matches(':popover-open');
  }

  /** Presses a header's handle without moving; does not release. */
  function pressHandle(name: string): { target: HTMLElement; x: number } {
    const target = handle(name);
    const x = target.getBoundingClientRect().left + 2;
    pointer(target, 'pointerdown', x);
    return { target, x };
  }

  it('shows the tooltip on focusin during a press that has not dragged', async () => {
    await setUp((host) => host.rows.set([{ ...PEOPLE[0], name: LONG }, ...PEOPLE.slice(1)]));
    pressHandle('Age');

    bodyCell(0).focus();
    await settle();

    expect(tooltipOpen()).toBe(true);
    keydown({ key: 'Escape' });
    await settle();
  });

  describe('destroy during a gesture', () => {
    let outside: HTMLButtonElement;

    beforeEach(() => {
      outside = document.createElement('button');
      outside.textContent = 'Outside';
      document.body.append(outside);
    });

    afterEach(() => outside.remove());

    it('during a press that has not dragged: no error, no focus moved', async () => {
      await setUp();
      const stoppedFollowing = watchPointerFollowers();
      outside.focus();
      const { x } = pressHandle('Name');

      fixture.destroy();
      expect(stoppedFollowing()).toBe(true);
      pointer(document.body, 'pointermove', x + 40);
      pointer(document.body, 'pointerup', x + 40);
      await nextFrame();
      await nextFrame();

      expect(document.activeElement).toBe(outside);
      expect(host.widthsChange).not.toHaveBeenCalled();
    });

    it('during a drag: no error, no focus moved', async () => {
      await setUp();
      const stoppedFollowing = watchPointerFollowers();
      outside.focus();
      await startDrag('Name', at('Name', 14));

      fixture.destroy();
      expect(stoppedFollowing()).toBe(true);
      pointer(document.body, 'pointermove', at('Name', 16));
      pointer(document.body, 'pointerup', at('Name', 16));
      await nextFrame();
      await nextFrame();

      expect(document.activeElement).toBe(outside);
      expect(host.widthsChange).not.toHaveBeenCalled();
    });

    it('in resize mode: no error, no focus moved', async () => {
      await setUp();
      await focusHeader(0);
      await enterMode();
      fakeDelays();
      await press('{ArrowRight}');
      const focused = document.activeElement;

      fixture.destroy();
      await nextFrame();
      vi.runOnlyPendingTimers();

      expect(document.activeElement).toBe(focused);
      expect(host.widthsChange).not.toHaveBeenCalled();
    });
  });

  it('ignores another pointer during a drag', async () => {
    await setUp();
    const target = await startDrag('Name', at('Name', 12));

    pointer(target, 'pointermove', at('Name', 20), { pointerId: 2 });
    pointer(target, 'pointerup', at('Name', 20), { pointerId: 2 });
    pointer(target, 'pointercancel', at('Name', 20), { pointerId: 2 });
    await settle();
    expect(widthOf('Name')).toBe(192);

    pointer(target, 'pointerup', at('Name', 12));
    await settle();
    expect(host.widths()).toEqual({ name: 12 });
  });

  it('fits on a double-click that no click came before, and writes nothing when it fits already', async () => {
    await setUp();

    handle('Name').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    await settle();
    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    const fitted = host.widths()['name'];
    expect(fitted).toBeLessThan(10);

    handle('Name').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    await settle();
    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(announcement()).toBe(T.widthFitted('Name', share(fitted)));
  });

  it('resets a column without an entry: no write, and the reset is announced', async () => {
    await setUp();
    await focusHeader(0);
    await enterMode();

    await press('{Delete}');

    expect(inResizeMode()).toBe(false);
    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(announcement()).toBe(T.widthReset('Name'));
  });

  it('scrolls the grid to keep the edge in view in LTR', async () => {
    await setUp((host) => host.width.set('30rem'));
    await focusHeader(1);
    await enterMode();
    expect(grid.scrollLeft).toBe(0);

    await press('{Shift>}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{/Shift}');

    expect(grid.scrollLeft).toBeGreaterThan(0);
    const box = grid.getBoundingClientRect();
    expect(headerCell('Age').getBoundingClientRect().right).toBeLessThanOrEqual(box.right + 1);
  });

  it('warns once when a maxWidth is below the minimum', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((host) => withColumn(host, 'age', { minWidth: 6, maxWidth: 4 }));
    host.rows.set(PEOPLE.slice(0, 2));
    await settle();

    const calls = warn.mock.calls.filter(([m]) => String(m).includes('"age" has a maxWidth below'));
    expect(calls.length).toBe(1);
    warn.mockRestore();
  });

  it('ends a drag without a word when the column is removed', async () => {
    await setUp();
    const target = await startDrag('Name', at('Name', 14));
    const before = announcement();
    const x = at('Name', 16);

    host.columns.update((cs) => cs.filter((column) => column.id !== 'name'));
    await settle();
    pointer(target, 'pointerup', x);
    await settle();

    expect(host.widthsChange).not.toHaveBeenCalled();
    expect(announcement()).toBe(before);
  });

  describe('preventDefault per branch of the keyboard contract table', () => {
    it('prevents every key while a handle is pressed', async () => {
      await setUp();
      await userEvent.click(bodyCell(0));
      const { target, x } = pressHandle('Name');

      expect(keydown({ key: 'a' }).defaultPrevented).toBe(true);
      expect(keydown({ key: 'Tab' }).defaultPrevented).toBe(true);
      expect(keydown({ key: 'Escape' }).defaultPrevented).toBe(true);
      pointer(target, 'pointerup', x);
      await settle();
      expect(inResizeMode()).toBe(false);
    });

    it('prevents Ctrl+Enter on a resizable header, and in resize mode only what the key table says', async () => {
      await setUp();
      await focusHeader(0);

      expect(keydown({ key: 'Enter', ctrlKey: true }).defaultPrevented).toBe(true);
      await settle();
      expect(inResizeMode()).toBe(true);

      expect(keydown({ key: 'ArrowRight' }).defaultPrevented).toBe(true);
      expect(keydown({ key: 'ArrowRight', ctrlKey: true }).defaultPrevented).toBe(true);
      expect(keydown({ key: 'ArrowUp' }).defaultPrevented).toBe(true);
      expect(keydown({ key: 'Home', ctrlKey: true }).defaultPrevented).toBe(true);
      expect(keydown({ key: 'Enter', repeat: true }).defaultPrevented).toBe(true);
      expect(keydown({ key: 'a' }).defaultPrevented).toBe(false);
      expect(keydown({ key: 'Enter', altKey: true }).defaultPrevented).toBe(false);
      await settle();
      expect(inResizeMode()).toBe(true);

      expect(keydown({ key: 'Escape' }).defaultPrevented).toBe(true);
      await settle();
      expect(inResizeMode()).toBe(false);

      await enterMode();
      expect(keydown({ key: 'Enter' }).defaultPrevented).toBe(true);
      await settle();
      expect(inResizeMode()).toBe(false);

      await enterMode();
      expect(keydown({ key: 'Tab' }).defaultPrevented).toBe(false);
      await settle();
      expect(inResizeMode()).toBe(false);
    });
  });
});

/*
 * The steps where a press on a handle and resize mode pass control to each other (#445): their
 * order is not visible in the end state, so these pin it before the classes behind them change.
 */
describe('WjGrid resizing, hand-offs between press and mode', () => {
  afterEach(() => vi.restoreAllMocks());

  it('a double-click after a click then a drag does not fit', async () => {
    await setUp();
    await clickHandle('Name');
    await drag('Name', at('Name', 14));

    handle('Name').dispatchEvent(new MouseEvent('dblclick', { bubbles: true, detail: 2 }));
    await settle();

    expect(host.widthsChange).toHaveBeenCalledTimes(1);
    expect(host.widths()).toEqual({ name: 14 });
  });

  it('a click on the handle of a described header enters resize mode without opening the tooltip', async () => {
    await setUp((host) => withColumn(host, 'name', { headerDescription: 'Who the row is about' }));
    bodyCell(1).focus();
    await settle();
    const showPopover = vi.spyOn(HTMLElement.prototype, 'showPopover');

    await clickHandle('Name');

    expect(document.activeElement).toBe(headerCell('Name'));
    expect(inResizeMode()).toBe(true);
    expect(showPopover).not.toHaveBeenCalled();
  });
});
