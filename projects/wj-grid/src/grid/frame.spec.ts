import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, type WjGridColumn, type WjGridPin } from '@wojciechjablonski/grid-angular';
import { server, userEvent } from 'vitest/browser';
import { forceColors } from './testing/forced-colors';
import {
  active,
  cell,
  gridElement,
  headerCell,
  pointer,
  scrollInline,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* The frame of the default look (#854, D4): a border of the grid, inside its size. */

@Component({
  imports: [WjGrid],
  template: `
    <div class="parent" style="height: 20rem; width: 30rem" [attr.dir]="dir()">
      <wj-grid
        ariaLabel="People"
        pinColumns
        reorderColumns
        style="height: 100%"
        [columns]="columns"
        [pinnedBottomRows]="bottom"
        [pinning]="pinning()"
        [rowId]="rowId"
        [rows]="rows"
      />
    </div>
  `,
})
class FrameHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly pinning = signal<Readonly<Record<string, WjGridPin>>>({});
  protected readonly rows = people(50);
  protected readonly bottom = [{ id: 99, name: 'Total', age: 1225, city: '' }];
  protected readonly rowId = (row: Person): number => row.id;
  protected readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', width: 6 },
    { id: 'age', header: 'Age', field: 'age', type: 'number', width: 14 },
    { id: 'id', header: 'Id', field: 'id', type: 'number', width: 14 },
    { id: 'city', header: 'City', field: 'city', width: 6 },
  ];
}

interface Edges {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

async function setUp(
  configure: (h: FrameHost) => void = () => undefined,
  theme: Readonly<Record<string, string>> = {},
): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(FrameHost);
  const page = fixture.nativeElement as HTMLElement;
  for (const [name, value] of Object.entries(theme)) {
    page.style.setProperty(`--wj-grid-${name}`, value);
  }
  useGrid(fixture);
  configure(fixture.componentInstance);
  await settle();
  return page.querySelector<HTMLElement>('.parent')!;
}

/** What is inside the frame, and beside the scroll bars. */
function inside(): Edges {
  const grid = gridElement();
  const box = grid.getBoundingClientRect();
  const left = box.left + grid.clientLeft;
  const top = box.top + grid.clientTop;
  return { left, right: left + grid.clientWidth, top, bottom: top + grid.clientHeight };
}

function expectNear(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThan(1);
}

describe('WjGrid, the frame (#854, D4)', () => {
  it('is a line with round corners, in the colour of the line under the header', async () => {
    await setUp();
    const style = getComputedStyle(gridElement());

    expect(style.borderTopWidth).toBe('1px');
    expect(style.borderTopColor).toBe(
      getComputedStyle(gridElement().querySelector('.header')!).borderBottomColor,
    );
    expect(style.borderTopLeftRadius).toBe('8px');
  });

  it('leaves the size of the grid as it is: at 100 % it fits its parent', async () => {
    const parent = await setUp();

    expect(gridElement().offsetHeight).toBe(parent.clientHeight);
    expect(parent.scrollHeight).toBe(parent.clientHeight);
    expect(parent.scrollWidth).toBe(parent.clientWidth);
  });

  it('is gone, with its corners, when the app sets both properties to 0', async () => {
    const parent = await setUp(undefined, { frame: '0', 'frame-radius': '0' });

    expect(getComputedStyle(gridElement()).borderTopLeftRadius).toBe('0px');
    const box = parent.getBoundingClientRect();
    expect(inside().left).toBe(box.left);
    expect(inside().top).toBe(box.top);
    expect(headerCell('Name').getBoundingClientRect().left).toBe(box.left);
  });

  it('takes any border the app gives', async () => {
    await setUp(undefined, { frame: '3px dashed rgb(120, 0, 60)', 'frame-radius': '1rem' });
    const style = getComputedStyle(gridElement());

    expect(style.borderTopWidth).toBe('3px');
    expect(style.borderTopStyle).toBe('dashed');
    expect(style.borderTopColor).toBe('rgb(120, 0, 60)');
    expect(style.borderTopLeftRadius).toBe('16px');
  });

  it.skipIf(server.browser !== 'chromium')('is a system colour in forced colours', async () => {
    await setUp();
    await forceColors();
    const { borderTopColor, borderTopStyle, borderTopWidth, color } =
      getComputedStyle(gridElement());

    expect({ borderTopStyle, borderTopWidth }).toEqual({
      borderTopStyle: 'solid',
      borderTopWidth: '1px',
    });
    expect(borderTopColor).toBe(color);
  });
});

describe.each(['ltr', 'rtl'] as const)('WjGrid, inside the frame, %s (#854, D4)', (dir) => {
  it('the header and the pinned rows and columns stick to it', async () => {
    await setUp((h) => {
      h.dir.set(dir);
      h.pinning.set({ name: 'start', city: 'end' });
    });
    gridElement().scrollTop = 300;
    await scrollInline(60);
    const { left, right, top, bottom } = inside();
    const first = headerCell('Name').getBoundingClientRect();
    const last = headerCell('City').getBoundingClientRect();
    const pinned = gridElement().querySelector('.pinned-rows.bottom')!.getBoundingClientRect();

    expectNear(first.top, top);
    expectNear(pinned.bottom, bottom);
    expectNear(dir === 'ltr' ? first.left : first.right, dir === 'ltr' ? left : right);
    expectNear(dir === 'ltr' ? last.right : last.left, dir === 'ltr' ? right : left);
  });

  it('a cell reached by keyboard is shown whole', async () => {
    await setUp((h) => h.dir.set(dir));
    await userEvent.click(cell(2, 0));
    await userEvent.keyboard('{End}{PageDown}{PageDown}');
    await settle();
    const { left, right, top, bottom } = inside();
    const shown = active().getBoundingClientRect();
    const header = headerCell('City').getBoundingClientRect();
    const pinned = gridElement().querySelector('.pinned-rows.bottom')!.getBoundingClientRect();

    expect(shown.left).toBeGreaterThan(left - 1);
    expect(shown.right).toBeLessThan(right + 1);
    expect(header.top).toBeGreaterThan(top - 1);
    expect(shown.top).toBeGreaterThan(header.bottom - 1);
    expect(shown.bottom).toBeLessThan(pinned.top + 1);
    expect(shown.bottom).toBeLessThan(bottom);
  });

  it('the line of a dragged column is on the edge it marks', async () => {
    await setUp((h) => h.dir.set(dir));
    const from = headerCell('Name');
    const start = from.getBoundingClientRect();
    const target = headerCell('Id');
    const to = target.getBoundingClientRect();
    // The half of the target nearest to the dragged column: the drop goes before it.
    const x = dir === 'ltr' ? to.left + to.width / 4 : to.right - to.width / 4;
    const middle = start.left + start.width / 2;

    pointer(from, 'pointerdown', middle);
    pointer(from, 'pointermove', middle + Math.sign(x - middle) * 5);
    pointer(from, 'pointermove', x);
    await settle();

    const line = gridElement().querySelector('.drop-line')!.getBoundingClientRect();
    // Again: the grid scrolls as the pointer nears its edge.
    const edges = target.getBoundingClientRect();
    expectNear((line.left + line.right) / 2, dir === 'ltr' ? edges.left : edges.right);
    pointer(from, 'pointercancel', x);
    await settle();
  });
});
