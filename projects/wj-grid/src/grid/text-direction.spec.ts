import { Component, signal, type TemplateRef, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridCellContext,
  type WjGridColumn,
  WjGridPaginator,
  WjGridSidePanel,
} from '@wojciechjablonski/grid-angular';
import { cell, gridElement, press, settle, useGrid } from './testing/grid-dom';

/* The order and the side of texts in both directions of the page (#293, D1 and D1b). */

interface Shift {
  readonly id: number;
  readonly person: string;
  readonly hours: string;
  readonly change: number;
  readonly note: string;
}

const LATIN = 'Responsible for the whole of the night shift';
const HEBREW = 'מנהל משמרת בכיר מאוד מאוד מאוד';

const SHIFTS: readonly Shift[] = [
  { id: 1, person: 'Ada Rossi', hours: '14:00 – 22:00', change: -5, note: LATIN },
  { id: 2, person: 'מנהל', hours: '06:00 – 14:00', change: 3, note: HEBREW },
];

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridSidePanel],
  template: `
    <div [dir]="dir()">
      <wj-grid
        #grid
        ariaLabel="Shifts"
        growWithRows
        [cardBelow]="cards() ? 100 : undefined"
        [isCellChanged]="changed"
        [columns]="columns()"
        [groupBy]="groupBy()"
        [parentId]="isTree() ? noParent : undefined"
        [rowGroupsOpenByDefault]="true"
        [rowId]="rowId"
        [rows]="rows()"
        [showFilterRow]="filterRow()"
        [style.width.rem]="40"
      />
      <wj-grid-paginator [for]="grid" />
      <wj-grid-side-panel [for]="grid" />
    </div>
    <ng-template #own let-row="row">{{ row.hours }}</ng-template>
  `,
})
class DirectionHost {
  readonly dir = signal<'ltr' | 'rtl'>('rtl');
  readonly cards = signal(false);
  readonly filterRow = signal(false);
  readonly groupBy = signal<readonly string[]>([]);
  readonly isTree = signal(false);
  readonly noParent = (): null => null;
  readonly rows = signal(SHIFTS);
  readonly own = viewChild.required<TemplateRef<WjGridCellContext<Shift>>>('own');
  readonly rowId = (row: Shift): number => row.id;
  readonly changed = (row: Shift, columnId: string): boolean =>
    row.id === 1 && columnId === 'change';
  readonly columns = signal<readonly WjGridColumn<Shift>[]>([
    { id: 'person', header: 'Person', field: 'person', sortable: true, groupable: true },
    { id: 'hours', header: 'Hours', field: 'hours', align: 'center', editable: true },
    { id: 'change', header: 'Change', field: 'change', type: 'number', filterable: true },
    { id: 'note', header: 'Note (all)', field: 'note', width: 8 },
  ]);
}

/** People with names longer than their column. */
const LONG_NAMES = SHIFTS.map((shift) => ({ ...shift, person: shift.note }));

/** The person's column as an app may set it. */
type PersonColumn = Partial<WjGridColumn<Shift>>;

describe('WjGrid, the direction of texts', () => {
  let fixture: ComponentFixture<DirectionHost>;
  let host: DirectionHost;

  async function setUp(change?: (host: DirectionHost) => void): Promise<void> {
    fixture = TestBed.createComponent(DirectionHost);
    host = fixture.componentInstance;
    change?.(host);
    useGrid(fixture);
    await settle();
  }

  afterEach(() => fixture.destroy());

  async function goTo(row: number, column: number): Promise<void> {
    cell(row, column).focus();
    await settle();
  }

  /** The box of the text `part` where it is drawn. */
  function boxOf(element: Element, part: string): DOMRect {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const start = walker.currentNode.textContent!.indexOf(part);
      if (start >= 0) {
        const range = document.createRange();
        range.setStart(walker.currentNode, start);
        range.setEnd(walker.currentNode, start + part.length);
        return range.getBoundingClientRect();
      }
    }
    throw new Error(`No "${part}" in "${element.textContent}"`);
  }

  /** `first` is drawn at the left of `second`. */
  function isLeftOf(element: Element, first: string, second: string): boolean {
    return boxOf(element, first).left < boxOf(element, second).left;
  }

  /** The first letters of a text are drawn inside `element`, but for a rounding. */
  function showsStartOf(element: Element, text: string): boolean {
    const box = element.getBoundingClientRect();
    const letters = boxOf(element, text.slice(0, 3));
    return letters.left >= box.left - 0.5 && letters.right <= box.right + 0.5;
  }

  function changePerson(change: PersonColumn): void {
    host.columns.update(([person, ...others]) => [{ ...person, ...change }, ...others]);
  }

  /** On which side of its box a text lies. */
  function sideOf(element: Element, part: string): string {
    const box = element.getBoundingClientRect();
    const text = boxOf(element, part);
    const gap = text.left - box.left - (box.right - text.right);
    return Math.abs(gap) < 3 ? 'center' : gap < 0 ? 'left' : 'right';
  }

  for (const dir of ['ltr', 'rtl'] as const) {
    const start = dir === 'ltr' ? 'left' : 'right';
    const end = dir === 'ltr' ? 'right' : 'left';

    it(`reads values as they were written, ${dir}`, async () => {
      await setUp((h) => h.dir.set(dir));
      expect(isLeftOf(cell(2, 1), '14:00', '22:00')).toBe(true);
      expect(isLeftOf(cell(2, 2), '-', '5')).toBe(true);
      expect(isLeftOf(cell(1, 3), 'Note', ')')).toBe(true);
    });

    it(`keeps the side of each column, ${dir}`, async () => {
      await setUp((h) => h.dir.set(dir));
      expect(sideOf(cell(2, 0), 'Ada Rossi')).toBe(start);
      expect(sideOf(cell(3, 0), 'מנהל')).toBe(start);
      expect(sideOf(cell(2, 1), '14:00 – 22:00')).toBe('center');
      expect(sideOf(cell(2, 2), '-5')).toBe(end);
    });

    it(`shows the whole of a cut text, ${dir}`, async () => {
      await setUp((h) => h.dir.set(dir));
      for (const [row, text] of [LATIN, HEBREW].entries()) {
        expect(showsStartOf(cell(row + 2, 3), text)).toBe(true);
        await goTo(row + 2, 3);
        const tooltip = gridElement().querySelector('.tooltip')!;
        expect(tooltip.textContent).toContain(text);
      }
    });

    const labels: readonly [string, () => void][] = [
      ['a tree', () => host.isTree.set(true)],
      ['a run', () => changePerson({ spanRows: true })],
      ['a group', () => host.groupBy.set(['person'])],
    ];
    it.each(labels)(`cuts a long label of %s at its end, ${dir}`, async (_, change) => {
      await setUp((h) => {
        h.dir.set(dir);
        h.rows.set(LONG_NAMES);
      });
      changePerson({ width: 9 });
      change();
      await settle();
      const names = [...gridElement().querySelectorAll<HTMLElement>('.cell .value-text')];
      expect(names).toHaveLength(2);
      for (const [index, text] of [LATIN, HEBREW].entries()) {
        const label = names[index].closest<HTMLElement>('.cell')!;
        expect(showsStartOf(label, text)).toBe(true);
        expect(showsStartOf(names[index], text)).toBe(true);
        label.focus();
        await settle();
        expect(gridElement().querySelector('.tooltip')!.textContent).toContain(text);
      }
    });

    it(`wraps a header and a cell on the side of their column, ${dir}`, async () => {
      await setUp((h) => {
        h.dir.set(dir);
        h.rows.set(LONG_NAMES);
      });
      changePerson({ width: 9, wrap: true, header: 'Person of the whole night shift' });
      await settle();
      const header = cell(1, 0).querySelector('.header-text')!;
      expect(getComputedStyle(header).textAlign).toBe(start);
      expect(getComputedStyle(cell(2, 0)).textAlign).toBe(start);
    });
  }

  it('shows the name of a group whole once its column fits', async () => {
    await setUp((h) => {
      h.rows.set(LONG_NAMES);
      h.groupBy.set(['person']);
    });
    changePerson({ width: 9, maxWidth: 60, resizable: true });
    await settle();
    cell(1, 0).focus();
    await press('{Control>}{Enter}{/Control}');
    await press('{End}');
    await press('{Enter}');
    await settle();
    for (const name of gridElement().querySelectorAll('.cell .group-name')) {
      expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
    }
  });

  it('leaves a template of the app as it is', async () => {
    await setUp();
    changePerson({ cell: host.own() });
    await settle();
    const style = getComputedStyle(cell(2, 0));
    expect(style.unicodeBidi).not.toBe('plaintext');
    expect(style.textAlign).toBe('start');
  });

  it('keeps a space between the name of a group and its total', async () => {
    await setUp((h) => h.groupBy.set(['person']));
    changePerson({ aggregate: () => 'all' });
    await settle();
    const label = gridElement().querySelector('.row-group .cell.in-group')!;
    expect(label.textContent!.replace(/\s+/g, ' ').trim()).toMatch(/\(1\) all$/);
  });

  it('orders the totals of a group among cards', async () => {
    await setUp((h) => {
      h.cards.set(true);
      h.groupBy.set(['person']);
    });
    host.columns.update((columns) =>
      columns.map((column) => (column.id === 'change' ? { ...column, aggregate: 'sum' } : column)),
    );
    await settle();
    const total = gridElement().querySelector('.row-group-card dd')!;
    expect(isLeftOf(total, '-', '5')).toBe(true);
  });

  it('turns with the page', async () => {
    await setUp((h) => h.dir.set('ltr'));
    expect(sideOf(cell(2, 0), 'Ada Rossi')).toBe('left');
    host.dir.set('rtl');
    await settle();
    expect(sideOf(cell(2, 0), 'Ada Rossi')).toBe('right');
    expect(isLeftOf(cell(2, 1), '14:00', '22:00')).toBe(true);
  });

  it('keeps the toggles of groups in line, whatever the script of their names', async () => {
    await setUp((h) => h.groupBy.set(['person']));
    const toggles = [...gridElement().querySelectorAll('.row-group .row-group-toggle')];
    const [latin, hebrew] = toggles.map((toggle) => toggle.getBoundingClientRect().right);
    expect(toggles).toHaveLength(2);
    expect(latin).toBeCloseTo(hebrew, 0);
  });

  it('orders a value of a card apart from what follows it', async () => {
    await setUp((h) => h.cards.set(true));
    const value = gridElement().querySelector('[data-wj-grid-value="change"]')!;
    expect(value.querySelector('.card-changed')).not.toBeNull();
    expect(isLeftOf(value, '-', '5')).toBe(true);
  });

  it('edits a value on the side of its column', async () => {
    await setUp();
    await goTo(2, 1);
    await press('{F2}');
    const style = getComputedStyle(gridElement().querySelector('wj-grid-cell-editor input')!);
    expect(style.unicodeBidi).toBe('plaintext');
    expect(style.textAlign).toBe('center');
  });

  /* In a page that reads right to left, Firefox draws no placeholder in a field with an order of
     its own (#873). */
  it('leaves a placeholder to the order of the page, not what is written', async () => {
    await setUp((h) => h.filterRow.set(true));
    const field = gridElement().querySelector<HTMLInputElement>('input[placeholder]')!;
    expect(getComputedStyle(field).unicodeBidi).not.toBe('plaintext');
    field.value = '-5';
    expect(getComputedStyle(field).unicodeBidi).toBe('plaintext');
  });

  it('mirrors no sign that has no direction along the line', async () => {
    await setUp();
    const sign = gridElement().querySelector('.sort-indicator svg')!;
    expect(getComputedStyle(sign).scale).toBe('none');
  });

  it('turns the arrows of the paginator', async () => {
    await setUp();
    const icon = document.querySelector('wj-grid-paginator svg')!;
    expect(getComputedStyle(icon).scale).toBe('-1 1');
    host.dir.set('ltr');
    await settle();
    expect(getComputedStyle(icon).scale).toBe('none');
  });
});
