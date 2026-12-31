import { Component, TemplateRef, computed, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, WjGridCellContext, WjGridColumn } from '@wojciechjablonski/grid-angular';
import {
  DraggingHost,
  grab,
  grabGroup,
  keepContact,
  lifted,
  middle,
  placeOf,
  quarter,
  release,
} from './testing/column-dragging';
import {
  focusInPlace,
  frames,
  gridElement,
  groupCell,
  headerCell,
  headers,
  pointer,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { Person, people } from './testing/people';

/*
 * The columns that make room for a dragged one glide to their new place (#857, D5), and so does the
 * dragged one when it is put down (#947, D4). The specs hold
 * each glide at its start, so what they read does not depend on how fast the browser is.
 */

interface Glide {
  readonly cell: HTMLElement;
  readonly animation: Animation;
}

let host: DraggingHost;
let glides: Glide[];

beforeEach(() => {
  glides = [];
  const animate = Element.prototype.animate;
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
    this: Element,
    keyframes,
    options,
  ) {
    const animation = animate.call(this, keyframes, options);
    animation.pause();
    glides.push({ cell: this as HTMLElement, animation });
    return animation;
  });
});

afterEach(() => vi.restoreAllMocks());

async function setUp(configure: (h: DraggingHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(DraggingHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  await frames(3);
  await settle();
}

const leftOf = (name: string): number => headerCell(name).getBoundingClientRect().left;

/** The cells that glide now, by their text. */
function gliding(): string[] {
  return glides
    .filter(({ animation }) => animation.playState === 'paused')
    .map(({ cell }) => cell.textContent!.trim());
}

function finishAll(): void {
  glides.forEach(({ animation }) => animation.finish());
}

/** Nothing of the drag is left on the cells: the header `name` is seen at its place. */
function expectPutDown(name: string): void {
  expect(lifted()).toEqual([]);
  expect(headerCell(name).style.translate).toBe('');
  expect(leftOf(name)).toBeCloseTo(placeOf(name).left, 0);
}

describe('WjGrid column drag: the glide (#857, D5)', () => {
  it('starts each column that makes room where it was, and not the dragged one', async () => {
    await setUp();
    const [age, id] = [leftOf('Age'), leftOf('Id')];

    await grab('Name', quarter('Id', 'right'));

    expect(headers()).toEqual(['Age', 'Id', 'Name', 'City']);
    expect(leftOf('Age')).toBeCloseTo(age, 0);
    expect(leftOf('Id')).toBeCloseTo(id, 0);
    const moving = gliding();
    expect(moving).toContain('Age');
    expect(moving).toContain('Id');
    expect(moving.length).toBeGreaterThan(2);
    for (const still of ['Name', 'P1', 'City', 'C1']) {
      expect(moving).not.toContain(still);
    }
    finishAll();
    expect(leftOf('Age')).toBeLessThan(age);
  });

  it('takes the filters along', async () => {
    await setUp((h) => {
      h.filterRow.set(true);
      h.columns.update((columns) => columns.map((column) => ({ ...column, filterable: true })));
    });
    const filterOf = (index: number): DOMRect =>
      gridElement().querySelectorAll('.filter-row .cell')[index].getBoundingClientRect();
    const { left } = filterOf(1);

    await grab('Name', quarter('Age', 'right'));

    expect(glides.filter(({ cell }) => cell.closest('.filter-row'))).toHaveLength(1);
    expect(filterOf(0).left).toBeCloseTo(left, 0);
  });

  it('starts a second change from where the columns are seen', async () => {
    await setUp();
    const own = middle('Name');
    const cell = await grab('Name', quarter('Age', 'right'));
    glides.forEach(({ animation }) => (animation.currentTime = 60));
    const first = [...glides];
    const seen = leftOf('Age');

    pointer(cell, 'pointermove', own);
    await settle();

    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(first.every(({ animation }) => animation.playState === 'idle')).toBe(true);
    expect(leftOf('Age')).toBeCloseTo(seen, 0);
    finishAll();
    expect(leftOf('Age')).toBeGreaterThan(seen);
  });

  it('takes the cell of a group along, and not that of the dragged group', async () => {
    await setUp(keepContact);
    const contact = groupCell('Contact').getBoundingClientRect().left;
    const cell = await grab('City', quarter('Age', 'left'));
    expect(headers().filter((name) => name !== 'Contact')).toEqual(['Name', 'City', 'Age', 'Id']);
    expect(groupCell('Contact').getBoundingClientRect().left).toBeCloseTo(contact, 0);
    await release(cell, middle('City'));
    finishAll();
    glides.length = 0;

    await grabGroup('Contact', quarter('Name', 'left'));
    expect(gliding()).toContain('Name');
    expect(gliding()).toContain('City');
    expect(gliding()).not.toContain('Contact');
    expect(gliding()).not.toContain('Age');
  });

  it('glides back on Escape', async () => {
    await setUp();
    focusInPlace(headerCell('Name'));
    await grab('Name', quarter('Age', 'right'));
    finishAll();
    const seen = leftOf('Age');

    await press('{Escape}');

    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(leftOf('Age')).toBeCloseTo(seen, 0);
  });

  it.each<[string, (cell: HTMLElement, x: number) => void]>([
    ['the drag is taken away', (cell, x) => pointer(cell, 'pointercancel', x)],
    ['the grid gets another width', () => host.width.set(40)],
    [
      'it is dropped in a grid of another width',
      (cell, x) => {
        gridElement().style.width = '40rem';
        pointer(cell, 'pointerup', x);
      },
    ],
  ])('ends at once when %s', async (_, end) => {
    await setUp();
    const x = quarter('Age', 'right');
    const cell = await grab('Name', x);
    expect(lifted()).not.toEqual([]);

    end(cell, x);
    await settle();
    await frames(2);
    await settle();

    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(gliding()).toEqual([]);
    expectPutDown('Name');
  });

  it('ends at once when the dragged column is removed', async () => {
    await setUp();
    await grab('Name', quarter('Age', 'right'));
    const cells = lifted();

    host.columns.update((columns) => columns.filter(({ id }) => id !== 'name'));
    await settle();
    await frames(2);

    expect(headers()).toEqual(['Age', 'Id', 'City']);
    expect(gliding()).toEqual([]);
    expect(lifted()).toEqual([]);
    expect(cells.every((cell) => cell.style.translate === '')).toBe(true);
  });

  it.each(['prefers-reduced-motion', 'forced-colors'])('there is none with %s', async (wanted) => {
    const real = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      query.includes(wanted) ? ({ matches: true } as MediaQueryList) : real(query),
    );
    await setUp();

    const x = quarter('City', 'right');
    const cell = await grab('Name', x);

    expect(headers()).toEqual(['Age', 'Id', 'City', 'Name']);
    expect(lifted()).not.toEqual([]);

    await release(cell, x);
    expect(glides).toEqual([]);
    expectPutDown('Name');
  });
});

describe('WjGrid column drag: the unit is put down (#947, D4)', () => {
  it.each(['release', 'Escape'])('glides from under the pointer on %s', async (end) => {
    await setUp();
    focusInPlace(headerCell('Name'));
    const x = quarter('Age', 'right');
    const cell = await grab('Name', x);
    finishAll();
    const seen = leftOf('Name');

    await (end === 'release' ? release(cell, x) : press('{Escape}'));

    expect(headers()[end === 'release' ? 1 : 0]).toBe('Name');
    expect(gliding()).toEqual(expect.arrayContaining(['Name', 'P1']));
    expect(leftOf('Name')).toBeCloseTo(seen, 0);
    // Still over the others on its way.
    expect(lifted()).toContain(headerCell('Name'));

    finishAll();
    await expect.poll(lifted).toEqual([]);
    expectPutDown('Name');
  });

  it('glides with the others to a place that was not shown yet', async () => {
    await setUp();
    const last = quarter('City', 'right');
    const cell = await grab('Name', quarter('Age', 'right'));
    finishAll();
    const seen = leftOf('Name');

    await release(cell, last);

    expect(host.order()).toEqual(['age', 'id', 'city', 'name']);
    expect(gliding()).toEqual(expect.arrayContaining(['Name', 'Id', 'City']));
    expect(gliding()).not.toContain('Age');
    expect(leftOf('Name')).toBeCloseTo(seen, 0);
  });

  it('keeps its cells on the way to a place that is far out of view', async () => {
    const wide = Array.from({ length: 20 }, (_, index) => ({
      id: `x${index}`,
      header: `X${index}`,
      value: (row: Person) => `x${index}-${row.id}`,
      width: 10,
      columnGroup: index === 2 || index === 3 ? 'pair' : undefined,
    }));
    await setUp((h) => {
      h.columns.set(wide);
      h.columnGroups.set([{ id: 'pair', header: 'Pair', keepTogether: true }]);
    });
    // It can only go to the other side of X3, which the grid leaves behind.
    const cell = await grab('X2', middle('X2') + 40);
    gridElement().scrollLeft = 2000;
    await frames(3);
    await settle();
    const drawn = lifted().length;
    expect(drawn).toBeGreaterThan(5);

    await release(cell, middle('X2'));

    expect(lifted()).toHaveLength(drawn);
    finishAll();
    await expect.poll(lifted).toEqual([]);
    await settle();
    const texts = Array.from(
      gridElement().querySelectorAll('[role=gridcell]'),
      (c) => c.textContent,
    );
    expect(texts.some((text) => text!.includes('x2-'))).toBe(false);
  });

  it('takes the cell of a dragged group along', async () => {
    await setUp((h) => {
      keepContact(h);
      h.width.set(40);
    });
    const x = quarter('City', 'right');
    const cell = await grabGroup('Contact', x);
    const seen = groupCell('Contact').getBoundingClientRect().left;

    await release(cell, x);

    expect(gliding()).toEqual(expect.arrayContaining(['Contact', 'Age', 'Id']));
    expect(groupCell('Contact').getBoundingClientRect().left).toBeCloseTo(seen, 0);
  });

  it('is at its place at once when another drag starts', async () => {
    await setUp();
    const x = quarter('Age', 'right');
    await release(await grab('Name', x), x);
    const first = [...glides];

    const place = placeOf('City');
    await grab('City', middle('City') - 20);

    expect(first.every(({ animation }) => animation.playState === 'idle')).toBe(true);
    expect(lifted()).toContain(headerCell('City'));
    expect(lifted()).not.toContain(headerCell('Name'));
    expect(leftOf('City')).toBeCloseTo(place.left - 20, 0);
  });
});

@Component({
  imports: [WjGrid],
  template: `
    <ng-template #city>
      <span data-col="0">The app's own</span>
      <span data-col="1">The app's own</span>
      <wj-grid ariaLabel="Inner" [columns]="inner" [rows]="rows" [rowId]="rowId" />
    </ng-template>
    <wj-grid
      ariaLabel="People"
      reorderColumns
      [style.height.rem]="20"
      [style.width.rem]="50"
      [columns]="columns()"
      [rows]="rows"
      [rowId]="rowId"
    />
  `,
})
class NestedHost {
  private readonly city = viewChild.required<TemplateRef<WjGridCellContext<Person>>>('city');
  readonly rows = people(1);
  readonly rowId = (row: Person): number => row.id;
  readonly inner: readonly WjGridColumn<Person>[] = [
    { id: 'first', header: 'First', field: 'name' },
    { id: 'second', header: 'Second', field: 'city' },
  ];
  readonly columns = computed<readonly WjGridColumn<Person>[]>(() => [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'city', header: 'City', field: 'city', cell: this.city() },
  ]);
}

describe('WjGrid column drag: what the app shows in a cell', () => {
  beforeEach(async () => {
    const nested = TestBed.createComponent(NestedHost);
    useGrid(nested);
    await settle();
    await frames(3);
  });

  it('goes with its cell, and is not lifted itself', async () => {
    await grab('City', quarter('Name', 'left'));

    // The header and the one cell of the column.
    expect(lifted()).toHaveLength(2);
    expect(lifted().every((cell) => cell.closest('wj-grid') === gridElement())).toBe(true);
  });

  it('goes with its cell, and does not glide itself', async () => {
    await grab('Name', quarter('City', 'right'));

    // The header and the one cell of the column.
    expect(glides).toHaveLength(2);
    expect(glides.every(({ cell }) => cell.closest('wj-grid') === gridElement())).toBe(true);
  });
});
