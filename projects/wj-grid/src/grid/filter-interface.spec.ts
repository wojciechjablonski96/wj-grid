import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridApi,
  WjGridCard,
  type WjGridColumn,
  type WjGridFilters,
  WjGridPaginator,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import {
  elapse,
  fakeDelays,
  gridElement,
  headerCell,
  nextFrame,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';
import { iconIn } from './testing/icons';

/* Filtering by the user (#273): the header menu, the dialog, the mark, what is announced. */

@Component({
  imports: [WjGrid, WjGridPaginator],
  template: `
    <form (submit)="submits = submits + 1">
      <button type="button" id="outside">Filter</button>
      <wj-grid
        #grid
        ariaLabel="People"
        [style.height.rem]="30"
        [style.width.rem]="60"
        [cardBelow]="cardBelow()"
        [columns]="columns()"
        [rows]="rows"
        [rowId]="rowId"
        [(filters)]="filters"
        (stateChange)="changes.push($event)"
        (apiReady)="api = $event"
      />
    </form>
    <wj-grid-paginator [for]="grid" [pageSize]="50" [(pageIndex)]="pageIndex" />
  `,
})
class InterfaceHost {
  submits = 0;
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      filterable: true,
      headerDescription: 'As in the contract',
    },
    { id: 'age', header: 'Age', field: 'age', type: 'number', filterable: true, hideable: true },
    { id: 'city', header: 'City', field: 'city', sortable: true },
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
  readonly rows = signal(people(200));
  readonly rowId = (row: Person): number => row.id;
  readonly filters = signal<WjGridFilters>({});
  readonly cardBelow = signal<number | undefined>(undefined);
  readonly pageIndex = signal(0);
  readonly changes: WjGridState[] = [];
  api!: WjGridApi<Person>;
}

const OVER_16: WjGridFilters = { age: { conditions: [{ operator: 'greaterThan', value: 16 }] } };

let fixture: ComponentFixture<InterfaceHost>;
let host: InterfaceHost;

async function setUp(filters: WjGridFilters = {}): Promise<void> {
  fixture = TestBed.createComponent(InterfaceHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  host.filters.set(filters);
  await settle();
}

async function openMenu(header: string): Promise<void> {
  headerCell(header).querySelector<HTMLElement>('.menu-glyph')!.click();
  await settle();
}

function menuItems(): string[] {
  return [...document.querySelectorAll<HTMLElement>('[role=menuitem]')].map((item) =>
    item.innerText.replaceAll(/\s+/g, ' ').trim(),
  );
}

async function choose(label: string): Promise<void> {
  [...document.querySelectorAll<HTMLElement>('[role=menuitem]')]
    .find((item) => item.textContent!.trim().startsWith(label))!
    .click();
  await settle();
}

function dialog(): HTMLDialogElement | null {
  return document.querySelector('wj-grid-filter-dialog dialog');
}

/** Opens the dialog from the app: focus goes back to the button outside. */
async function openDialog(columnId: string): Promise<void> {
  document.querySelector<HTMLElement>('#outside')!.focus();
  host.api.openColumnFilter(columnId);
  await settle();
}

function field<E extends HTMLElement = HTMLInputElement>(name: string): E {
  const found = dialog()!.querySelector<E>(`[aria-label="${name}"]`);
  if (!found) {
    throw new Error(`No field "${name}"`);
  }
  return found;
}

function button(name: string): HTMLButtonElement | undefined {
  return [...dialog()!.querySelectorAll('button')].find(
    (candidate) => (candidate.ariaLabel ?? candidate.textContent)!.trim() === name,
  );
}

async function press(name: string): Promise<void> {
  button(name)!.click();
  await closing();
}

/** The `close` event of a dialog comes in a task of its own. */
async function closing(): Promise<void> {
  await nextFrame();
  await settle();
}

async function type(name: string, value: string): Promise<void> {
  await userEvent.fill(field(name), value);
  await settle();
}

async function select(name: string, value: string): Promise<void> {
  await userEvent.selectOptions(field<HTMLSelectElement>(name), value);
  await settle();
}

async function pickKind(label: string): Promise<void> {
  const kind = [...dialog()!.querySelectorAll('.kind')].find(
    (candidate) => candidate.textContent!.trim() === label,
  )!;
  await userEvent.click(kind);
  await settle();
}

function announced(): string {
  return [...gridElement().querySelectorAll('.visually-hidden[aria-live]')]
    .map((region) => region.textContent!.trim())
    .join('');
}

function describedText(element: Element): string[] {
  const ids = element.getAttribute('aria-describedby')?.split(' ') ?? [];
  return ids.map((id) => document.getElementById(id)!.textContent!.trim());
}

describe('Filtering from the header menu (#273)', () => {
  it('offers Filter… on a filterable column only', async () => {
    await setUp();
    await openMenu('Name');
    expect(menuItems()).toEqual(['Filter…', 'Columns…']);
    await openMenu('City');
    expect(menuItems()).not.toContain('Filter…');
  });

  it('shows the filter in words, removes it, and announces the rows left', async () => {
    await setUp({ ...OVER_16, name: { conditions: [{ operator: 'contains', value: 'P1' }] } });
    host.pageIndex.set(1);
    await openMenu('Age');
    expect(menuItems()).toEqual([
      'Filter… Filtered: more than 16',
      'Remove filter',
      'Clear all filters',
      'Hide column',
      'Columns…',
    ]);

    fakeDelays();
    await choose('Remove filter');
    await elapse();
    expect(Object.keys(host.filters())).toEqual(['name']);
    expect(host.changes).toHaveLength(1);
    expect(host.pageIndex()).toBe(0);
    expect(announced()).toBe('Age: filter removed. 111 of 200 rows');
  });

  it('clears the filter of a hidden column from any header with a menu', async () => {
    await setUp({});
    host.columns.update((columns) =>
      columns.map((column) => (column.id === 'age' ? { ...column, visible: false } : column)),
    );
    host.filters.set(OVER_16);
    await settle();
    await openMenu('City');
    expect(menuItems()).toContain('Clear all filters');

    fakeDelays();
    await choose('Clear all filters');
    await elapse();
    expect(host.filters()).toEqual({});
    expect(announced()).toBe('All filters removed. 200 rows');
  });
});

describe('The mark of a filtered column (#273, D4)', () => {
  it('draws a funnel, and says the filter in the description and the tooltip', async () => {
    await setUp({ name: { conditions: [{ operator: 'startsWith', value: 'P1' }] } });
    const header = headerCell('Name');
    expect(header.querySelector('.filter-mark')).not.toBeNull();
    expect(headerCell('Age').querySelector('.filter-mark')).toBeNull();
    expect(describedText(header).slice(0, 2)).toEqual([
      'As in the contract',
      'Filtered: starts with “P1”',
    ]);

    header.focus();
    await settle();
    const lines = gridElement().querySelectorAll('.tooltip .tooltip-line');
    expect([...lines].map((line) => line.textContent)).toEqual([
      'As in the contract',
      'Filtered: starts with “P1”',
    ]);
  });

  it('is a note in the column chooser', async () => {
    await setUp(OVER_16);
    host.api.openColumnChooser();
    await settle();
    const row = document.querySelector('wj-grid-column-chooser [data-row=age]')!;
    expect(row.textContent).toContain('Filtered: more than 16');
  });

  it('describes the cards, which have no header', async () => {
    await setUp(OVER_16);
    host.cardBelow.set(100);
    await settle();
    const grid = gridElement().querySelector('[role=grid]')!;
    expect(describedText(grid)).toContain('Filtered by Age: more than 16');
  });
});

describe('The filter dialog (#273)', () => {
  it('opens from the menu on the value, applies with Enter, and gives focus back', async () => {
    await setUp();
    await openMenu('Name');
    await choose('Filter…');
    expect(dialog()!.open).toBe(true);
    const title = document.getElementById(dialog()!.getAttribute('aria-labelledby')!)!;
    expect(title.textContent).toBe('Filter Name');
    expect(document.activeElement).toBe(field('Condition 1, value'));

    await userEvent.keyboard('p19{Enter}');
    await closing();
    expect(dialog()).toBeNull();
    expect(host.filters()).toEqual({
      name: { conditions: [{ operator: 'contains', value: 'p19' }] },
    });
    expect(host.changes).toHaveLength(1);
    expect(document.activeElement).toBe(headerCell('Name'));
  });

  it('announces the filter and the rows left', async () => {
    await setUp();
    await openDialog('age');
    await select('Condition 1, operator', 'atLeast');
    await type('Condition 1, value', '190');
    // The announcement waits 300 ms after the write.
    await press('Apply');
    await expect.poll(announced).toMatch(/^Age: at least 190\. \d+ of 200 rows$/);
  });

  it('writes nothing on Cancel, on Escape, or on Apply with nothing changed', async () => {
    const filters: WjGridFilters = { age: { conditions: [{ operator: 'atLeast', value: 5 }] } };
    await setUp(filters);
    await openDialog('age');
    await type('Condition 1, value', '9');
    await press('Cancel');
    expect(document.activeElement?.id).toBe('outside');

    await openDialog('age');
    expect(field('Condition 1, value').value).toBe('5');
    await type('Condition 1, value', '9');
    await userEvent.keyboard('{Escape}');
    await closing();
    expect(dialog()).toBeNull();

    await openDialog('age');
    await press('Apply');
    expect(dialog()).toBeNull();
    expect(host.filters()).toBe(filters);
    expect(host.changes).toEqual([]);
  });

  it('combines two conditions, and removes one', async () => {
    await setUp();
    await openDialog('name');
    await type('Condition 1, value', 'P11');
    expect(button('Remove condition 1')).toBeUndefined();
    await press('Add a condition');
    expect(document.activeElement).toBe(field('Condition 2, operator'));
    expect(button('Add a condition')).toBeUndefined();
    await type('Condition 2, value', 'P12');
    const join = dialog()!.querySelector<HTMLSelectElement>('.join select')!;
    await userEvent.selectOptions(join, 'or');
    await press('Apply');
    expect(host.filters()['name']).toEqual({
      conditions: [
        { operator: 'contains', value: 'P11' },
        { operator: 'contains', value: 'P12' },
      ],
      join: 'or',
    });

    await openDialog('name');
    expect(iconIn(button('Remove condition 1')!)).toBe('close');
    await press('Remove condition 1');
    expect(field('Condition 1, value').value).toBe('P12');
    expect(document.activeElement).toBe(field('Condition 1, operator'));
    await press('Apply');
    expect(host.filters()['name']).toEqual({
      conditions: [{ operator: 'contains', value: 'P12' }],
    });
  });
});

describe('What stops Apply in the filter dialog (#273, D8)', () => {
  it('stops on half a range, and says which field needs a value', async () => {
    await setUp();
    await openDialog('age');
    await select('Condition 1, operator', 'between');
    await type('Condition 1, from', '5');
    await press('Apply');
    const to = field('Condition 1, to');
    expect(document.activeElement).toBe(to);
    expect(to.getAttribute('aria-invalid')).toBe('true');
    expect(describedText(to)).toEqual(['Enter a value']);
    expect(host.filters()).toEqual({});

    await type('Condition 1, to', '7');
    expect(to.getAttribute('aria-invalid')).toBeNull();
    await press('Apply');
    expect(host.filters()['age']).toEqual({
      conditions: [{ operator: 'between', value: 5, to: 7 }],
    });
  });

  it('stops on a number the browser cannot read, and leaves it in the field', async () => {
    await setUp();
    await openDialog('age');
    await userEvent.type(field('Condition 1, value'), '4e');
    await settle();
    expect(field('Condition 1, value').validity.badInput).toBe(true);
    await press('Apply');
    expect(describedText(field('Condition 1, value'))).toEqual(['This value is not valid']);
    expect(field('Condition 1, value').validity.badInput).toBe(true);
  });

  it('stops on a date typed by half, which sends no event', async () => {
    await setUp();
    await openDialog('since');
    await userEvent.keyboard('0102');
    await settle();
    await press('Apply');
    expect(describedText(field('Condition 1, value'))).toEqual(['This value is not valid']);
    expect(host.filters()).toEqual({});
  });

  it('reads the message out when focus is already in the field', async () => {
    await setUp();
    await openDialog('age');
    await select('Condition 1, operator', 'between');
    await type('Condition 1, from', '5');
    field('Condition 1, to').focus();
    await userEvent.keyboard('{Enter}');
    await settle();
    expect(dialog()!.querySelector('[role=alert]')!.textContent!.trim()).toBe('Enter a value');
  });

  it('forgets an unreadable number once its field goes', async () => {
    await setUp();
    await openDialog('age');
    await userEvent.type(field('Condition 1, value'), '4e');
    await select('Condition 1, operator', 'blank');
    await select('Condition 1, operator', 'atLeast');
    expect(field('Condition 1, value').value).toBe('4');
    await press('Apply');
    expect(host.filters()['age']).toEqual({ conditions: [{ operator: 'atLeast', value: 4 }] });
  });
});

describe('What the filter dialog writes, and when it closes (#273)', () => {
  it('does not submit the form the app has around the grid, and shows the first page', async () => {
    await setUp();
    host.pageIndex.set(1);
    await openDialog('age');
    await type('Condition 1, value', '5');
    await press('Apply');
    expect(host.submits).toBe(0);
    expect(host.pageIndex()).toBe(0);
  });

  it('writes nothing for a filter that asks the same, however the app wrote it', async () => {
    const filters: WjGridFilters = {
      age: { join: 'and', conditions: [{ value: 5, operator: 'atLeast' }] },
    };
    await setUp(filters);
    await openDialog('age');
    await type('Condition 1, value', '5.0');
    await press('Apply');
    expect(host.filters()).toBe(filters);
    expect(host.changes).toEqual([]);
  });

  it('closes when its column goes as it opens', async () => {
    await setUp();
    host.api.openColumnFilter('name');
    host.columns.update((columns) => columns.filter((column) => column.id !== 'name'));
    await closing();
    expect(dialog()).toBeNull();
    host.api.openColumnFilter('age');
    await settle();
    expect(dialog()!.open).toBe(true);
  });

  it('removes the filter with its button, or by emptying the condition', async () => {
    await setUp(OVER_16);
    await openDialog('age');
    await press('Remove filter');
    expect(host.filters()).toEqual({});

    host.filters.set(OVER_16);
    await settle();
    await openDialog('age');
    await userEvent.clear(field('Condition 1, value'));
    await press('Apply');
    expect(host.filters()).toEqual({});
  });

  it('asks nothing of a boolean column until an operator is chosen', async () => {
    await setUp();
    await openDialog('adult');
    await pickKind('Condition');
    const operator = field<HTMLSelectElement>('Condition 1, operator');
    expect([...operator.options].map((option) => option.text.trim())).toEqual([
      'any value',
      'is blank',
      'is not blank',
    ]);
    await select('Condition 1, operator', 'notBlank');
    await press('Apply');
    expect(host.filters()).toEqual({ adult: { conditions: [{ operator: 'notBlank' }] } });
  });

  it('closes without writing when its column can no longer be filtered', async () => {
    await setUp();
    await openDialog('name');
    await type('Condition 1, value', 'P1');
    host.columns.update((columns) => columns.filter((column) => column.id !== 'name'));
    await closing();
    expect(dialog()).toBeNull();
    expect(host.filters()).toEqual({});
    expect(document.activeElement?.id).toBe('outside');
  });

  it('opens for a hidden column, not for one that does not filter, and one dialog at a time', async () => {
    await setUp();
    host.columns.update((columns) =>
      columns.map((column) => (column.id === 'age' ? { ...column, visible: false } : column)),
    );
    await settle();
    await openDialog('age');
    expect(dialog()).not.toBeNull();
    host.api.openColumnChooser();
    await settle();
    expect(document.querySelector('wj-grid-column-chooser')).toBeNull();
    await press('Cancel');

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await openDialog('city');
    expect(dialog()).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();

    host.api.openColumnChooser();
    host.api.openColumnFilter('name');
    await settle();
    expect(dialog()).toBeNull();
  });

  it('keeps the entries of other columns, even those without effect', async () => {
    const other = { values: ['x'] };
    await setUp({ gone: other });
    await openDialog('name');
    await type('Condition 1, value', 'P1');
    await press('Apply');
    expect(host.filters()['gone']).toBe(other);
  });
});

/** The box of a value, or of Select all. */
function box(text: string): HTMLInputElement {
  const label = [...dialog()!.querySelectorAll('.choice')].find(
    (choice) => choice.querySelector('.text')!.textContent!.trim() === text,
  );
  if (!label) {
    throw new Error(`No value "${text}"`);
  }
  return label.querySelector('input')!;
}

async function toggle(text: string): Promise<void> {
  box(text).click();
  await settle();
}

function listed(): string[] {
  return [...dialog()!.querySelectorAll('.choices .text')].map((text) => text.textContent!.trim());
}

async function search(text: string): Promise<void> {
  await userEvent.fill(field('Search the values'), text);
  await settle();
}

describe('The choice by value (#273, D10 and D11)', () => {
  it('opens a boolean column on its values, and keeps the ones left checked', async () => {
    await setUp();
    await openDialog('adult');
    expect(listed()).toEqual(['No', 'Yes']);
    expect(document.activeElement).toBe(box('Select all'));
    await toggle('No');
    expect(box('Select all').indeterminate).toBe(true);
    await press('Apply');
    expect(host.filters()).toEqual({ adult: { values: ['true'] } });
    expect(host.changes).toHaveLength(1);
    expect(describedText(headerCell('Adult'))).toContain('Filtered: Yes');
  });

  it('lists the values of all the rows, with their rows, whatever the other filters', async () => {
    await setUp({ age: { conditions: [{ operator: 'atLeast', value: 18 }] } });
    await openDialog('adult');
    const rows = [...dialog()!.querySelectorAll('.choices .choice')].map((choice) =>
      choice.textContent!.replaceAll(/\s+/g, ' ').trim(),
    );
    const adults = host.rows().filter((row) => row.age >= 18).length;
    expect(rows).toEqual([
      `No ${200 - adults} ${200 - adults} rows`,
      `Yes ${adults} ${adults} rows`,
    ]);
  });

  it('searches without accents or case, and takes only what it finds', async () => {
    await setUp();
    await openDialog('name');
    await pickKind('Values');
    await search('p19');
    const found = host
      .rows()
      .filter((row) => row.name.includes('P19'))
      .map((row) => row.name);
    expect(listed()).toHaveLength(found.length);
    expect(dialog()!.querySelector('[aria-live]')!.textContent).toBe(
      `${found.length} values found`,
    );
    await userEvent.keyboard('{Enter}');
    await closing();
    expect(dialog()).not.toBeNull();

    await press('Only these');
    await press('Apply');
    expect([...host.filters()['name'].values!].sort()).toEqual([...found].sort());
  });

  it('acts with Select all on what the search finds, and says when it finds nothing', async () => {
    await setUp();
    await openDialog('name');
    await pickKind('Values');
    await search('p19');
    await toggle('Select all');
    await search('');
    expect(box('P19').checked).toBe(false);
    expect(box('P2').checked).toBe(true);
    await search('zzz');
    expect(dialog()!.querySelector('.more')!.textContent).toBe('No value found');
  });
});

describe('What the choice by value starts from and writes (#273, D10 and D11)', () => {
  it('opens on the current set, with the values no row has any more', async () => {
    const filters: WjGridFilters = { name: { values: ['Gone', 'P2'] } };
    await setUp(filters);
    await openDialog('name');
    expect(box('P2').checked).toBe(true);
    expect(box('P3').checked).toBe(false);
    expect(box('Gone').checked).toBe(true);
    await press('Apply');
    expect(host.filters()).toBe(filters);

    await openDialog('name');
    await toggle('Gone');
    await press('Apply');
    expect(host.filters()).toEqual({ name: { values: ['P2'] } });
  });

  it('removes the filter when everything is checked, and stops when nothing is', async () => {
    await setUp({ adult: { values: ['true'] } });
    await openDialog('adult');
    await toggle('Yes');
    await press('Apply');
    expect(describedText(box('Select all'))).toEqual(['Choose at least one value']);
    expect(document.activeElement).toBe(box('Select all'));

    await toggle('Select all');
    expect(dialog()!.querySelector('[role=alert]')).toBeNull();
    await press('Apply');
    expect(host.filters()).toEqual({});
  });

  it('changes nothing when only the kind changes, and keeps what the other kind holds', async () => {
    const filters: WjGridFilters = { age: { conditions: [{ operator: 'atLeast', value: 5 }] } };
    await setUp(filters);
    await openDialog('age');
    await type('Condition 1, value', '6');
    await pickKind('Values');
    await pickKind('Condition');
    expect(field('Condition 1, value').value).toBe('6');
    await pickKind('Values');
    await press('Apply');
    expect(host.filters()).toBe(filters);
  });

  it('leaves a set as it is without a condition, and replaces it with one', async () => {
    const filters: WjGridFilters = { age: { values: ['5', '6'] } };
    await setUp(filters);
    await openDialog('age');
    await pickKind('Condition');
    await press('Add a condition');
    await press('Apply');
    expect(host.filters()).toBe(filters);

    await openDialog('age');
    await pickKind('Condition');
    await type('Condition 1, value', '9');
    await press('Apply');
    expect(host.filters()['age'].values).toBeUndefined();
    expect(host.filters()['age'].conditions).toHaveLength(1);
  });

  it('reads the values once, when first shown, and keeps them as they were', async () => {
    await setUp();
    let reads = 0;
    host.columns.update((columns) =>
      columns.map((column) =>
        column.id === 'adult'
          ? { ...column, valueKey: (value: unknown) => (reads++, String(value)) }
          : column,
      ),
    );
    await settle();
    await openDialog('adult');
    await pickKind('Condition');
    const first = reads;
    expect(first).toBeGreaterThan(0);
    host.rows.set([]);
    await settle();
    await pickKind('Values');
    expect(listed()).toEqual(['No', 'Yes']);
    expect(reads).toBe(first);
    await press('Cancel');

    await openDialog('name');
    expect(dialog()!.querySelector('.choices')).toBeNull();
  });

  it('offers the blank value, and names a saved one that no row has', async () => {
    await setUp({ since: { values: ['1999-06-15', null] } });
    host.columns.update((columns) =>
      columns.map((column) =>
        column.id === 'since'
          ? { ...column, value: (row: Person) => (row.age < 3 ? null : '2020-06-15') }
          : column,
      ),
    );
    await settle();
    await openDialog('since');
    expect(listed()).toEqual(['Jun 15, 1999', 'Jun 15, 2020', '(blank)']);
    expect(box('(blank)').checked).toBe(true);
    await toggle('Jun 15, 1999');
    await press('Apply');
    expect(host.filters()).toEqual({ since: { values: [null] } });
  });

  it('has a search from 10 values, and starts there', async () => {
    await setUp({ name: { values: ['P1'] } });
    await openDialog('name');
    expect(document.activeElement).toBe(field('Search the values'));
    await press('Cancel');
    host.rows.set(people(9));
    host.filters.set({ age: { values: ['1'] } });
    await settle();
    await openDialog('age');
    expect(dialog()!.querySelector('[type=search]')).toBeNull();
  });

  it('has somewhere to put focus when there is no value', async () => {
    await setUp();
    host.rows.set([]);
    await settle();
    await openDialog('adult');
    expect((document.activeElement as HTMLInputElement).type).toBe('radio');
  });

  it('stops with nothing checked while the search finds nothing', async () => {
    await setUp({ name: { values: ['P1'] } });
    await openDialog('name');
    await toggle('P1');
    await search('zzz');
    await press('Apply');
    expect(dialog()!.querySelector('[role=alert]')!.textContent).toBe('Choose at least one value');
    expect(document.activeElement).toBe(field('Search the values'));
  });

  it('draws the first 200 values, and Select all reaches the others', async () => {
    await setUp();
    host.rows.set(people(250));
    await settle();
    await openDialog('name');
    await pickKind('Values');
    expect(listed()).toHaveLength(200);
    expect(dialog()!.querySelector('.more')!.textContent).toBe(
      '200 of 250 values: search to see the others',
    );
    await toggle('Select all');
    await search('p249');
    expect(box('P249').checked).toBe(false);
    await toggle('P249');
    await press('Apply');
    expect(host.filters()).toEqual({ name: { values: ['P249'] } });
  });
});

@Component({
  imports: [WjGrid, WjGridCard],
  template: `
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="30"
      [cardBelow]="1000"
      [columns]="columns"
      [rows]="rows"
      [rowId]="rowId"
      [(filters)]="filters"
      (apiReady)="api = $event"
    >
      <ng-template let-person [wjGridCard]="rows">
        <button type="button" (click)="api.openColumnFilter('name')">{{ person.name }}</button>
      </ng-template>
    </wj-grid>
  `,
})
class CardHost {
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', filterable: true },
  ];
  readonly rows = people(20);
  readonly rowId = (row: Person): number => row.id;
  readonly filters = signal<WjGridFilters>({});
  api!: WjGridApi<Person>;
}

describe('The filter dialog opened from a card (#273, D5)', () => {
  it('keeps focus in the grid when the filter removes that card', async () => {
    const cards = TestBed.createComponent(CardHost);
    useGrid(cards);
    await settle();
    const first = gridElement().querySelector<HTMLElement>('[data-wj-grid-card] button')!;
    first.focus();
    first.click();
    await settle();
    await userEvent.keyboard('P7{Enter}');
    await closing();
    expect(cards.componentInstance.filters()).toEqual({
      name: { conditions: [{ operator: 'contains', value: 'P7' }] },
    });
    expect(gridElement().querySelectorAll('[data-wj-grid-card]')).toHaveLength(1);
    expect(gridElement().contains(document.activeElement)).toBe(true);
  });
});
