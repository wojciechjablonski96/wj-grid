import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridApi,
  WjGridCard,
  type WjGridColumn,
  type WjGridRowSelection,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  elapse,
  fakeDelays,
  gridElement,
  keydown,
  pointer,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* The checkboxes that select rows, in the table and on cards (#275, D6 and D7). */

@Component({
  imports: [WjGrid, WjGridCard],
  template: `
    <wj-grid
      ariaLabel="People"
      reorderColumns
      [style.height.rem]="30"
      [style.width.rem]="cards() ? 20 : 50"
      [cardBelow]="cards() ? 40 : undefined"
      [columns]="columns()"
      [rows]="rows()"
      [rowId]="rowId"
      [pinnedBottomRows]="totals"
      [rowSelection]="mode()"
      [quickFilter]="search()"
      [rowMinHeight]="minHeight()"
      [(visibility)]="visibility"
      [(selectedKeys)]="selected"
      [(order)]="order"
      (apiReady)="api = $event"
    >
      @if (ownCard()) {
        <ng-template let-person let-columns="columns" wjGridCard>
          <button type="button">{{ person.name }}: {{ columns.length }}</button>
        </ng-template>
      }
    </wj-grid>
  `,
})
class SelectorHost {
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    // The flags stand for defaults the app gives every column.
    { id: 'pick', header: 'Select', rowSelector: true, sortable: true, resizable: true },
    { id: 'name', header: 'Name', field: 'name', rowHeader: true },
    { id: 'city', header: 'City', field: 'city' },
  ]);
  readonly rows = signal(people(8));
  readonly totals = [{ id: 99, name: 'Total', age: 0, city: '' }];
  readonly rowId = (row: Person): number => row.id;
  readonly mode = signal<WjGridRowSelection | undefined>('multiple');
  readonly cards = signal(false);
  readonly ownCard = signal(false);
  readonly search = signal('');
  readonly selected = signal<readonly unknown[]>([]);
  readonly order = signal<readonly string[]>([]);
  readonly minHeight = signal<((row: Person) => number) | undefined>(undefined);
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  api!: WjGridApi<Person>;
}

let fixture: ComponentFixture<SelectorHost>;
let host: SelectorHost;

async function setUp(configure: (h: SelectorHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(SelectorHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

/** The checkbox of row `index`. */
function box(index: number): HTMLInputElement {
  return cell(index + 2, 0).querySelector<HTMLInputElement>('input')!;
}

function headerBox(): HTMLInputElement {
  return cell(1, 0).querySelector<HTMLInputElement>('input')!;
}

async function press(init: KeyboardEventInit): Promise<void> {
  keydown(init);
  await settle();
}

describe('the selector column (#275, D6)', () => {
  it('has a named checkbox in each data row, none in a pinned one, and no Tab stop', async () => {
    await setUp();
    expect(box(2).getAttribute('aria-label')).toBe('Select P2');
    expect(headerBox().getAttribute('aria-label')).toBe('Select all rows');
    expect(cell(10, 0).querySelector('input')).toBeNull();
    expect(cell(10, 0).textContent!.trim()).toBe('');
    const boxes = [...gridElement().querySelectorAll<HTMLElement>('input')];
    expect(boxes.every((input) => input.tabIndex === -1)).toBe(true);
    expect(cell(1, 0).getBoundingClientRect().width).toBe(48);
    expect(cell(1, 0).hasAttribute('aria-sort')).toBe(false);
  });

  it('selects by click, and the arrows work right after', async () => {
    await setUp();
    await userEvent.click(box(1));
    expect(host.selected()).toEqual([1]);
    expect(box(1).checked).toBe(true);
    expect(active()).toBe(cell(3, 0));
    await press({ key: 'ArrowDown' });
    await press({ key: ' ' });
    expect(host.selected()).toEqual([1, 2]);
    await userEvent.click(box(1));
    expect(host.selected()).toEqual([2]);
    expect(box(1).checked).toBe(false);
  });

  it('stays checked when Shift+click ends a range on a selected row', async () => {
    await setUp((h) => h.selected.set([4]));
    await userEvent.click(box(1));
    await userEvent.click(box(4), { modifiers: ['Shift'] });
    await settle();
    expect(host.selected()).toEqual([4, 1, 2, 3]);
    expect(box(4).checked).toBe(true);
  });

  it('a click beside the checkbox, in its cell, counts too', async () => {
    await setUp();
    await userEvent.click(cell(3, 0), { position: { x: 4, y: 4 } });
    expect(host.selected()).toEqual([1]);
  });

  it('gives the focus a screen reader puts on a checkbox to its cell', async () => {
    await setUp();
    box(3).focus();
    await settle();
    expect(active()).toBe(cell(5, 0));
    await press({ key: 'Enter' });
    expect(active()).toBe(cell(5, 0));
    await press({ key: 'ArrowUp' });
    expect(active()).toBe(cell(4, 0));
  });

  it('the header checks every row that passes the filters, and shows some or all', async () => {
    await setUp((h) => h.selected.set([5]));
    expect([headerBox().checked, headerBox().indeterminate]).toEqual([false, true]);
    await userEvent.click(headerBox());
    await settle();
    expect(host.selected()).toHaveLength(8);
    expect([headerBox().checked, headerBox().indeterminate]).toEqual([true, false]);
    expect(host.order()).toEqual([]);
    cell(1, 0).focus();
    await press({ key: ' ' });
    expect(host.selected()).toEqual([]);
    expect([headerBox().checked, headerBox().indeterminate]).toEqual([false, false]);
    host.search.set('nobody');
    await settle();
    expect(headerBox().disabled).toBe(true);
  });

  it('fills a tall cell, with the checkbox on the first line, and leaves the row its height', async () => {
    await setUp((h) => h.minHeight.set((row) => (row.id === 1 ? 6 : 0)));
    const row = cell(3, 0).closest('[role=row]')!.getBoundingClientRect();
    const input = box(1).getBoundingClientRect();
    expect(row.height).toBe(96);
    expect(cell(2, 0).closest('[role=row]')!.getBoundingClientRect().height).toBe(40);
    expect(input.top + input.height / 2 - row.top).toBeCloseTo(19.5, 0);
    await userEvent.click(cell(3, 0), { position: { x: 24, y: 85 } });
    expect(host.selected()).toEqual([1]);
  });

  it('stays free in a header with a menu, which has no glyph there', async () => {
    await setUp((h) =>
      h.columns.update(([pick, ...rest]) => [{ ...pick, hideable: true }, ...rest]),
    );
    await userEvent.click(headerBox());
    await settle();
    expect(host.selected()).toHaveLength(8);
    expect(gridElement().querySelector('[role=menu]')).toBeNull();
    expect(cell(1, 0).getAttribute('aria-haspopup')).toBe('menu');
    expect(cell(1, 0).getAttribute('aria-label')).toBe('Select');
  });

  it('does not start a drag of its column from the checkbox', async () => {
    await setUp();
    const from = headerBox().getBoundingClientRect().left + 9;
    pointer(headerBox(), 'pointerdown', from);
    pointer(headerBox(), 'pointermove', from + 200);
    pointer(headerBox(), 'pointerup', from + 200);
    await settle();
    expect(host.order()).toEqual([]);
  });

  it('comes and goes with rowSelection, and the focus stays in the grid', async () => {
    await setUp();
    box(1).focus();
    host.mode.set(undefined);
    await settle();
    expect(gridElement().contains(active())).toBe(true);
    expect(cell(3, 0).textContent!.trim()).toBe('P1');
    host.mode.set('multiple');
    await settle();
    expect(box(1)).not.toBeNull();
  });

  it('has no checkbox in the header in single mode', async () => {
    await setUp((h) => h.mode.set('single'));
    expect(headerBox()).toBeNull();
    await userEvent.click(box(1));
    await userEvent.click(box(2));
    expect(host.selected()).toEqual([2]);
    expect(box(1).checked).toBe(false);
  });

  it('is not drawn without rowSelection, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.mode.set(undefined));
    expect(gridElement().querySelector('input')).toBeNull();
    expect(cell(2, 0).textContent!.trim()).toBe('P0');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"pick" has "rowSelector"'));
    warn.mockRestore();
  });
});

describe('the checkbox on cards (#275, D7)', () => {
  const card = (row: number): HTMLElement =>
    gridElement().querySelector<HTMLElement>(`[data-row="${row}"]`)!;

  it('comes first in each card and is not among its facts', async () => {
    await setUp((h) => h.cards.set(true));
    expect(card(1).textContent).not.toContain('Select');
    const input = card(2).querySelector<HTMLInputElement>('input')!;
    expect(input.getAttribute('aria-label')).toBe('Select P1');
    await userEvent.click(input);
    expect(host.selected()).toEqual([1]);
    expect(active()).toBe(card(2));
  });

  it('selects a range with Shift, and goes when the user hides the column', async () => {
    await setUp((h) => {
      h.cards.set(true);
      h.columns.update(([pick, ...rest]) => [{ ...pick, hideable: true }, ...rest]);
    });
    await userEvent.click(card(1).querySelector('input')!);
    await userEvent.click(card(3).querySelector('input')!, { modifiers: ['Shift'] });
    expect(host.selected()).toEqual([0, 1, 2]);
    host.visibility.set({ pick: false });
    await settle();
    expect(card(1).querySelector('input')).toBeNull();
  });

  it('is beside a card of the app, where Enter still goes to the first widget', async () => {
    await setUp((h) => {
      h.cards.set(true);
      h.ownCard.set(true);
    });
    expect(card(1).textContent).toContain('P0: 2');
    card(1).focus();
    await press({ key: 'Enter' });
    expect(active().tagName).toBe('BUTTON');
  });

  it('selectAll of the API selects every row and announces it', async () => {
    await setUp((h) => h.cards.set(true));
    fakeDelays();
    host.api.selectAll();
    host.api.selectAll();
    await elapse();
    expect(host.selected()).toHaveLength(8);
    expect(announcement()).toBe('8 rows selected');
  });

  it('selectAll does nothing in single mode', async () => {
    await setUp((h) => h.mode.set('single'));
    host.api.selectAll();
    expect(host.selected()).toEqual([]);
  });
});
