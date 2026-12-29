import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridColumn,
  type WjGridColumnGroup,
  type WjGridFilters,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  description,
  elapse,
  fakeDelays,
  gridElement,
  groupCell,
  headerCell,
  item,
  keydown,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* The filter row (#273, D12 to D19): its controls, when they apply, and focus in it. */

@Component({
  imports: [WjGrid],
  template: `
    <form (submit)="submits = submits + 1">
      <button type="button" id="before">Before</button>
      <wj-grid
        ariaLabel="People"
        [showFilterRow]="showFilterRow()"
        [style.height.rem]="30"
        [style.width.rem]="60"
        [cardBelow]="cardBelow()"
        [columns]="columns()"
        [columnGroups]="groups()"
        [rows]="rows()"
        [rowId]="rowId"
        [loading]="loading()"
        [(filters)]="filters"
        (filtersChange)="onFilters?.($event)"
        (stateChange)="changes.push($event)"
      />
      <button type="button" id="after">After</button>
    </form>
  `,
})
class RowHost {
  submits = 0;
  readonly showFilterRow = signal(true);
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly loading = signal(false);
  readonly groups = signal<readonly WjGridColumnGroup[]>([]);
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', filterable: true },
    { id: 'city', header: 'City', field: 'city' },
    { id: 'age', header: 'Age', field: 'age', type: 'number', filterable: true },
    {
      id: 'adult',
      header: 'Adult',
      value: (row) => row.age >= 18,
      type: 'boolean',
      filterable: true,
    },
    {
      id: 'since',
      header: 'Since',
      value: (row) => `${2000 + (row.age % 30)}-06-15`,
      type: 'date',
      filterable: true,
    },
  ]);
  readonly rows = signal(people(50));
  readonly rowId = (row: Person): number => row.id;
  readonly filters = signal<WjGridFilters>({});
  readonly changes: WjGridState[] = [];
  /** What the app does with a filter the user set, after the binding. */
  onFilters?: (filters: WjGridFilters) => void;
}

let fixture: ComponentFixture<RowHost>;
let host: RowHost;

async function setUp(filters: WjGridFilters = {}): Promise<void> {
  fixture = TestBed.createComponent(RowHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  host.filters.set(filters);
  await settle();
}

/** The cell of a column in the filter row. */
function filterCell(columnId: string): HTMLElement {
  const found = gridElement().querySelector<HTMLElement>(`[data-wj-grid-filter="${columnId}"]`);
  if (!found) {
    throw new Error(`No filter cell "${columnId}"`);
  }
  return found;
}

function control<E extends HTMLElement = HTMLInputElement>(columnId: string): E {
  return filterCell(columnId).querySelector<E>('.control')!;
}

function rowCount(): number {
  return Number(gridElement().querySelector('[role=grid]')!.getAttribute('aria-rowcount')) - 2;
}

/** Focuses the control as a click does, with timers under the spec's control from here on. */
async function goInto(columnId: string): Promise<void> {
  await userEvent.click(control(columnId));
  await settle();
  fakeDelays();
}

/** Writes a value as typing does, with one `input` event. */
function write(columnId: string, value: string): void {
  const field = control(columnId);
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

const contains = (value: string): WjGridFilters[string] => ({
  conditions: [{ operator: 'contains', value }],
});

describe('The filter row (#273, D12 and D13)', () => {
  it('has a control per filterable column, named with what it asks', async () => {
    await setUp();
    expect(control('name').getAttribute('aria-label')).toBe('Filter Name, contains');
    expect(control('name').placeholder).toBe('contains');
    expect(control('age').type).toBe('number');
    expect(control('since').type).toBe('date');
    expect(control('since').hasAttribute('placeholder')).toBe(false);
    expect(control('adult').getAttribute('aria-label')).toBe('Filter Adult, is');
    const options = [...control<HTMLSelectElement>('adult').options].map((option) => option.text);
    expect(options).toEqual(['All', 'Yes', 'No', '(blank)']);
    expect(filterCell('city').querySelector('*')).toBeNull();
    expect(filterCell('city').getAttribute('aria-label')).toBe('City, no filter');
  });

  it('filters 300 ms after the last key, once', async () => {
    await setUp();
    await goInto('name');
    write('name', 'P');
    await elapse(200);
    write('name', 'P4');
    await elapse(200);
    expect(host.filters()).toEqual({});
    await elapse(100);
    expect(host.filters()).toEqual({ name: contains('P4') });
    expect(host.changes).toHaveLength(1);
    expect(rowCount()).toBe(11);
    await elapse(300);
    expect(announcement()).toContain('Name: contains “P4”. 11 of 50 rows');
  });

  it('applies at once on Enter, without submitting the form of the app', async () => {
    await setUp();
    await goInto('age');
    write('age', '7');
    keydown({ key: 'Enter' }, control('age'));
    await settle();
    expect(host.filters()).toEqual({ age: { conditions: [{ operator: 'equals', value: 7 }] } });
    expect(host.submits).toBe(0);
    expect(control('age').form).toBeNull();
    await elapse();
    expect(host.changes).toHaveLength(1);
  });

  it('leaves Enter to the keyboard while composing', async () => {
    await setUp();
    await goInto('name');
    write('name', 'P4');
    const enter = keydown({ key: 'Enter', isComposing: true }, control('name'));
    expect(enter.defaultPrevented).toBe(false);
    keydown({ key: 'Enter', keyCode: 229 }, control('name'));
    expect(host.filters()).toEqual({});
  });

  it('removes the filter with an empty field, and with All', async () => {
    await setUp({ name: contains('P4'), adult: { values: ['true'] } });
    expect(control('name').value).toBe('P4');
    expect(control<HTMLSelectElement>('adult').value).toBe('true');
    await goInto('name');
    write('name', '');
    await elapse(300);
    expect(host.filters()).toEqual({ adult: { values: ['true'] } });

    const list = control<HTMLSelectElement>('adult');
    list.value = '';
    list.dispatchEvent(new Event('change', { bubbles: true }));
    await elapse(300);
    expect(host.filters()).toEqual({});
  });

  it('applies nothing at the moment it is left, and what is pending in its time', async () => {
    await setUp();
    await goInto('name');
    write('name', 'P4');
    document.querySelector<HTMLElement>('#after')!.focus();
    await settle();
    expect(host.filters()).toEqual({});
    await elapse(300);
    expect(host.filters()).toEqual({ name: contains('P4') });
  });

  it('waits for the end of a year, or for leaving', async () => {
    await setUp();
    await goInto('since');
    write('since', '0202-06-15');
    await elapse(1000);
    expect(host.filters()).toEqual({});
    write('since', '2020-06-15');
    await elapse(300);
    expect(host.filters()['since'].conditions).toEqual([
      { operator: 'equals', value: '2020-06-15' },
    ]);

    write('since', '0026-06-15');
    await elapse(1000);
    expect(host.changes).toHaveLength(1);
    document.querySelector<HTMLElement>('#after')!.focus();
    await settle();
    await elapse(300);
    expect(host.filters()['since'].conditions).toEqual([
      { operator: 'equals', value: '0026-06-15' },
    ]);
  });

  it('reads a date again when it is left: emptied by keys, it sent no event', async () => {
    await setUp({ since: { conditions: [{ operator: 'equals', value: '2020-06-15' }] } });
    await goInto('since');
    control('since').value = '';
    document.querySelector<HTMLElement>('#after')!.focus();
    await settle();
    await elapse(300);
    expect(host.filters()).toEqual({});
  });

  it('tells a value it cannot read on Enter or on leaving, not while it is typed', async () => {
    await setUp();
    await userEvent.type(control('age'), '4e');
    fakeDelays();
    await elapse(1000);
    expect(host.filters()).toEqual({});
    expect(control('age').getAttribute('aria-invalid')).toBeNull();

    keydown({ key: 'Enter' }, control('age'));
    await settle();
    expect(control('age').getAttribute('aria-invalid')).toBe('true');
    expect(description(control('age'))).toBe('This value is not valid');
    expect(description(filterCell('age'))).toContain('This value is not valid');
    expect(announcement()).toBe('Filter Age. This value is not valid');
    const tooltip = gridElement().querySelector('.tooltip')!;
    expect(tooltip.matches(':popover-open')).toBe(true);
    expect(tooltip.textContent).toBe('This value is not valid');

    write('age', '4');
    await settle();
    expect(control('age').getAttribute('aria-invalid')).toBeNull();
    expect(tooltip.matches(':popover-open')).toBe(false);
  });

  it('keeps what is typed when its own filter comes back, and gives way to another', async () => {
    await setUp();
    await goInto('name');
    write('name', 'P4');
    await elapse(300);
    write('name', 'P41');
    host.filters.set({ name: contains('P4') });
    await settle();
    expect(control('name').value).toBe('P41');
    host.filters.update((filters) => ({ ...filters, age: { values: ['41'] } }));
    await settle();
    expect(control('name').value).toBe('P41');

    host.filters.set({ name: contains('P2') });
    await settle();
    expect(control('name').value).toBe('P2');
    await elapse(1000);
    expect(host.filters()).toEqual({ name: contains('P2') });
  });

  it('empties a field it cannot read when every filter is cleared', async () => {
    await setUp({ name: contains('P4') });
    await userEvent.type(control('age'), '4e');
    await settle();
    headerCell('Age').querySelector<HTMLElement>('.menu-glyph')!.click();
    await settle();
    expect(control('age').getAttribute('aria-invalid')).toBe('true');
    item('Clear all filters').click();
    await settle();
    expect(host.filters()).toEqual({});
    expect(control('age').getAttribute('aria-invalid')).toBeNull();
    expect(control('age').validity.badInput).toBe(false);
  });

  it('drops what is pending with its cell', async () => {
    await setUp();
    await goInto('name');
    write('name', 'P4');
    host.columns.update((columns) => columns.filter((column) => column.id !== 'name'));
    await elapse(1000);
    expect(host.filters()).toEqual({});
  });

  it('shows a filter it cannot hold as a button, which opens the dialog and gets focus back', async () => {
    await setUp({ name: { conditions: [{ operator: 'startsWith', value: 'P4' }] } });
    const button = control<HTMLButtonElement>('name');
    expect(button.textContent!.trim()).toBe('starts with “P4”');
    expect(button.getAttribute('aria-label')).toBe('Filter Name, starts with “P4”');
    await userEvent.click(button);
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('wj-grid-filter-dialog dialog')!;
    expect(dialog.open).toBe(true);
    const closed = new Promise((resolve) => dialog.addEventListener('close', resolve));
    dialog.querySelector<HTMLElement>('.remove-filter')!.click();
    await closed;
    await settle();
    expect(host.filters()).toEqual({});
    expect(active()).toBe(filterCell('name'));
    expect(control('name').value).toBe('');
  });
});

describe('The filter row while the app or the columns change (#273, D13)', () => {
  it.each<[string, WjGridFilters, string]>([
    ['refuses the first filter', {}, ''],
    ['puts the last one back', { name: contains('P4') }, 'P4'],
    ['sets another', { name: contains('P2') }, 'P2'],
  ])('shows the filter that applies when the app %s', async (_, kept, shown) => {
    await setUp(shown === 'P4' ? kept : {});
    // A new object: Angular passes nothing on when a binding gets the same one again.
    host.onFilters = () => host.filters.set({ ...kept });
    await goInto('name');
    write('name', 'P41');
    await elapse(300);
    expect(host.filters()).toEqual(kept);
    expect(control('name').value).toBe(shown);
  });

  it('keeps the field and what is pending when its column moves', async () => {
    await setUp();
    await goInto('name');
    write('name', 'P4');
    host.columns.update(([name, city, ...others]) => [city, name, ...others]);
    await settle();
    expect(active()).toBe(control('name'));
    await elapse(300);
    expect(host.filters()).toEqual({ name: contains('P4') });
  });

  it('drops what is pending when the column no longer filters', async () => {
    await setUp();
    await goInto('name');
    write('name', 'P4');
    host.columns.update(([name, ...others]) => [{ ...name, filterable: false }, ...others]);
    await elapse(1000);
    expect(host.filters()).toEqual({});
    expect(active()).toBe(filterCell('name'));
  });

  it('drops what is pending when the table turns into cards', async () => {
    await setUp();
    await goInto('name');
    write('name', 'P4');
    host.cardBelow.set(1000);
    await elapse(1000);
    expect(host.filters()).toEqual({});
    expect(active().hasAttribute('data-wj-grid-card')).toBe(true);
  });

  it('gives focus to the leaf header when the row went while its dialog was open', async () => {
    await setUp({ name: { values: ['P1'] } });
    await userEvent.click(control('name'));
    await settle();
    const dialog = document.querySelector<HTMLDialogElement>('wj-grid-filter-dialog dialog')!;
    host.showFilterRow.set(false);
    await settle();
    const closed = new Promise((resolve) => dialog.addEventListener('close', resolve));
    await userEvent.keyboard('{Escape}');
    await closed;
    await settle();
    expect(active()).toBe(headerCell('Name'));
  });
});

describe('Focus in the filter row (#273, D14 to D19)', () => {
  /** Focuses the filter cell of the first column by keyboard: the first body cell, then Up. */
  async function goToRow(): Promise<void> {
    await userEvent.click(cell(3, 0));
    await press('{ArrowUp}');
  }

  it('is a row between the header and the body, for the keys and for the indexes', async () => {
    await setUp();
    const row = filterCell('name').closest('[role=row]')!;
    expect(row.getAttribute('aria-rowindex')).toBe('2');
    expect(filterCell('age').getAttribute('aria-colindex')).toBe('3');
    expect(cell(3, 0).textContent!.trim()).toBe('P0');

    await goToRow();
    expect(active()).toBe(filterCell('name'));
    expect(filterCell('name').tabIndex).toBe(0);
    await press('{ArrowRight}');
    expect(active()).toBe(filterCell('city'));
    await press('{Enter}');
    expect(active()).toBe(filterCell('city'));
    await press('{End}');
    expect(active()).toBe(filterCell('since'));
    await press('{Home}{ArrowUp}');
    expect(active()).toBe(headerCell('Name'));
    await press('{ArrowDown}');
    expect(active()).toBe(filterCell('name'));
    await press('{ArrowDown}');
    expect(active()).toBe(cell(3, 0));
  });

  it('does what the leaf header does with the other keys, but none of its features', async () => {
    await setUp();
    await goToRow();
    await press('{Control>}{End}{/Control}');
    expect(active().textContent!.trim()).toBe('Jun 15, 2019');
    await press('{Control>}{Home}{/Control}');
    expect(active()).toBe(headerCell('Name'));
    await press('{ArrowDown}');
    keydown({ key: 'ArrowDown', altKey: true });
    await settle();
    expect(document.querySelector('[role=menu]')).toBeNull();
    keydown({ key: 'PageDown' });
    await settle();
    expect(active().dataset['col']).toBe('0');
    expect(Number(active().dataset['row'])).toBeGreaterThan(1);
  });

  it('goes into the control with Enter, along the controls with Tab, and out with Escape', async () => {
    await setUp();
    await goToRow();
    expect(control('name').tabIndex).toBe(-1);
    await press('{Enter}');
    expect(active()).toBe(control('name'));
    await press('{Tab}');
    expect(active()).toBe(control('age'));
    expect(control('name').tabIndex).toBe(-1);
    expect(control('age').tabIndex).toBe(0);
    await press('{Shift>}{Tab}{Tab}{/Shift}');
    expect(active()).toBe(control('since'));
    await press('{Tab}');
    expect(active()).toBe(control('name'));
    await press('{Escape}');
    expect(active()).toBe(filterCell('name'));
    await press('{Tab}');
    expect(active().id).toBe('after');
    await press('{Shift>}{Tab}{/Shift}');
    expect(active()).toBe(filterCell('name'));
  });

  it('is entered by a click, also on an empty cell', async () => {
    await setUp();
    await userEvent.click(control('age'));
    await settle();
    expect(active()).toBe(control('age'));
    expect(filterCell('age').tabIndex).toBe(0);
    await userEvent.click(filterCell('city'));
    await settle();
    expect(active()).toBe(filterCell('city'));
    await press('{ArrowDown}');
    expect(active()).toBe(cell(3, 1));
  });

  it('keeps focus in the field while its filter applies, down to no row', async () => {
    await setUp();
    await goInto('name');
    write('name', 'zzz');
    await elapse(300);
    expect(rowCount()).toBe(0);
    expect(active()).toBe(control('name'));
    keydown({ key: 'Escape' });
    await settle();
    expect(active()).toBe(filterCell('name'));
    keydown({ key: 'ArrowDown' });
    await settle();
    expect(active()).toBe(filterCell('name'));
  });

  it('gives focus to the cell when the field turns into a button', async () => {
    await setUp();
    await goInto('name');
    host.filters.set({ name: { values: ['P1'] } });
    await settle();
    expect(active()).toBe(filterCell('name'));
    expect(control('name').textContent!.trim()).toBe('1 value');
    expect(control('name').tabIndex).toBe(-1);
  });

  it('goes to the leaf header when the row goes, and follows its column when that moves', async () => {
    await setUp();
    await goToRow();
    host.columns.update(([name, city, ...others]) => [city, name, ...others]);
    await settle();
    expect(active()).toBe(filterCell('name'));
    host.showFilterRow.set(false);
    await settle();
    expect(active()).toBe(headerCell('Name'));
    expect(cell(2, 0).textContent!.trim()).toBe('C0');
  });

  it('is not in cards, nor without a filterable column', async () => {
    await setUp();
    await goToRow();
    host.cardBelow.set(1000);
    await settle();
    expect(gridElement().querySelector('[data-wj-grid-filter]')).toBeNull();
    expect(active().hasAttribute('data-wj-grid-card')).toBe(true);
    host.cardBelow.set(undefined);
    host.columns.set([{ id: 'name', header: 'Name', field: 'name' }]);
    await settle();
    expect(gridElement().querySelector('.filter-row')).toBeNull();
  });

  it('is under the group rows', async () => {
    await setUp();
    host.groups.set([{ id: 'who', header: 'Who' }]);
    host.columns.update((columns) =>
      columns.map((column, index) => (index < 2 ? { ...column, columnGroup: 'who' } : column)),
    );
    await settle();
    expect(filterCell('name').closest('[role=row]')!.getAttribute('aria-rowindex')).toBe('3');
    await userEvent.click(filterCell('city'));
    await press('{ArrowUp}{ArrowUp}');
    expect(active()).toBe(groupCell('Who'));
    await press('{ArrowDown}{ArrowDown}');
    expect(active()).toBe(filterCell('city'));
  });

  it('is no Tab stop while loading, and says how to go in and out', async () => {
    await setUp();
    await goToRow();
    expect(description(filterCell('name'))).toBe('Press Enter to edit, Escape to go back');
    expect(filterCell('name').getAttribute('aria-readonly')).toBe('false');
    host.rows.set([]);
    host.loading.set(true);
    await settle();
    expect(filterCell('name').tabIndex).toBe(-1);
  });
});
