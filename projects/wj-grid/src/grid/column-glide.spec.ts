import { Component, TemplateRef, computed, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WjGrid, WjGridCellContext, WjGridColumn } from '@wojciechjablonski/grid-angular';
import {
  DraggingHost,
  grab,
  grabGroup,
  keepContact,
  middle,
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
 * The columns that make room for a dragged one glide to their new place (#857, D5). The specs hold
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

  it('goes on after a release at the place shown', async () => {
    await setUp();
    const x = quarter('Age', 'right');
    const cell = await grab('Name', x);

    await release(cell, x);

    expect(host.order()).toEqual(['age', 'name', 'id', 'city']);
    expect(gliding()).toContain('Age');
  });

  it('ends at once when the drag is taken away', async () => {
    await setUp();
    const cell = await grab('Name', quarter('Age', 'right'));

    pointer(cell, 'pointercancel', middle('Name'));
    await settle();

    expect(headers()).toEqual(['Name', 'Age', 'Id', 'City']);
    expect(gliding()).toEqual([]);
  });

  it.each(['prefers-reduced-motion', 'forced-colors'])('there is none with %s', async (wanted) => {
    const real = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      query.includes(wanted) ? ({ matches: true } as MediaQueryList) : real(query),
    );
    await setUp();

    await grab('Name', quarter('City', 'right'));

    expect(headers()).toEqual(['Age', 'Id', 'City', 'Name']);
    expect(glides).toEqual([]);
  });
});

@Component({
  imports: [WjGrid],
  template: `
    <ng-template #city>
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

describe('WjGrid column drag: a grid inside a cell', () => {
  it('goes with its cell: its own cells do not glide', async () => {
    const nested = TestBed.createComponent(NestedHost);
    useGrid(nested);
    await settle();
    await frames(3);

    await grab('Name', quarter('City', 'right'));

    // The header and the one cell of the column.
    expect(glides).toHaveLength(2);
    expect(glides.every(({ cell }) => cell.closest('wj-grid') === gridElement())).toBe(true);
  });
});
