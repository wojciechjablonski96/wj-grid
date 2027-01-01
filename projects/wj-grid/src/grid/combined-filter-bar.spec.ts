import { Component, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  WjGridCombinedFilterBar,
  type WjGridCombinedFilter,
  WjGridPaginator,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import { active, announcement, elapse, fakeDelays, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* The bar and the dialog of the filter across columns, next to a real grid (#787, D8 to D10). */

@Component({
  imports: [WjGrid, WjGridCombinedFilterBar, WjGridPaginator],
  template: `
    <output>{{ grid.filteredRowCount() }}</output>
    <form (submit)="submits = submits + 1">
      <wj-grid-combined-filter [for]="target() ?? grid" [label]="label()" />
    </form>
    <wj-grid
      #grid
      ariaLabel="People"
      [style.height.rem]="30"
      [style.width.rem]="50"
      [columns]="columns()"
      [rows]="rows"
      [rowId]="rowId"
      [(combinedFilter)]="filter"
      (stateChange)="changes.push($event)"
      (apiReady)="api = $event"
    />
    <wj-grid-paginator [for]="grid" [pageSize]="5" [(pageIndex)]="pageIndex" />
  `,
})
class BarHost {
  submits = 0;
  api!: WjGridApi<Person>;
  readonly grid = viewChild.required<WjGrid<Person>>(WjGrid);
  readonly target = signal<object | undefined>(undefined);
  readonly label = signal<string | undefined>(undefined);
  readonly columns = signal<readonly WjGridColumn<Person>[]>([
    { id: 'name', header: 'Name', field: 'name', filterable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', filterable: true },
    {
      id: 'city',
      header: 'City',
      field: 'city',
      filterable: true,
      hideable: true,
      visible: false,
    },
    {
      id: 'even',
      header: 'Even',
      type: 'boolean',
      value: ({ age }) => age % 2 === 0,
      filterable: true,
    },
    {
      id: 'born',
      header: 'Born',
      type: 'date',
      value: ({ id }) => new Date(2026, 0, id + 1),
      filterable: true,
    },
    { id: 'code', header: 'Code', field: 'id' },
  ]);
  readonly rows = people(20);
  readonly rowId = (row: Person): number => row.id;
  readonly filter = signal<WjGridCombinedFilter | null>(null);
  readonly pageIndex = signal(0);
  readonly changes: WjGridState[] = [];
}

type Control = HTMLButtonElement | HTMLInputElement | HTMLSelectElement;

const TITLE = 'Filter by several columns';
const P1_OR_OLD: WjGridCombinedFilter = {
  join: 'or',
  items: [
    { columnId: 'name', operator: 'equals', value: 'P1' },
    { columnId: 'age', operator: 'atLeast', value: 18 },
  ],
};
/** "P1", or both conditions of a group. */
const NESTED: WjGridCombinedFilter = {
  join: 'or',
  items: [
    { columnId: 'name', operator: 'equals', value: 'P1' },
    {
      join: 'and',
      items: [
        { columnId: 'name', operator: 'contains', value: '1' },
        { columnId: 'age', operator: 'atLeast', value: 18 },
      ],
    },
  ],
};
const UNFINISHED = { columnId: 'age', operator: 'atLeast', value: '' } as const;

let fixture: ComponentFixture<BarHost>;
let host: BarHost;

async function setUp(filter: WjGridCombinedFilter | null = null): Promise<void> {
  fixture = TestBed.createComponent(BarHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  host.filter.set(filter);
  await settle();
}

/** The same, with the dialog open. */
async function openOn(filter: WjGridCombinedFilter | null = null): Promise<void> {
  await setUp(filter);
  await press(TITLE);
}

const bar = (): HTMLElement =>
  (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('wj-grid-combined-filter')!;
const group = (): HTMLElement | null => bar().querySelector('[role="group"]');
const dialog = (): HTMLDialogElement | null => bar().querySelector('dialog');
const shownCount = (): number => Number(fixture.nativeElement.querySelector('output').textContent);

/** The controls in sight: those of the dialog, which is modal, else those of the bar. */
function controls(): readonly Control[] {
  return [...(dialog() ?? bar()).querySelectorAll<Control>('button, input, select')];
}

/** What assistive technology calls a control. */
function nameOf(control: Element): string {
  const label = (control as Control).labels?.[0]?.querySelector('span');
  return control.getAttribute('aria-label') ?? (label ?? control).textContent!.trim();
}

const names = (): readonly string[] => controls().map(nameOf);

function control<C extends Control>(name: string): C {
  const found = controls().find((each) => nameOf(each) === name);
  if (!found) {
    throw new Error(`No control "${name}" in: ${names().join(' | ')}`);
  }
  return found as C;
}

async function press(name: string): Promise<void> {
  control(name).click();
  await settle();
}

async function choose(name: string, value: string): Promise<void> {
  const list = control<HTMLSelectElement>(name);
  list.value = value;
  list.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
}

async function write(name: string, value: string): Promise<void> {
  const field = control<HTMLInputElement>(name);
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}

function options(name: string): readonly string[] {
  return [...control<HTMLSelectElement>(name).options].map((option) => option.text.trim());
}

/** The texts that describe an element, joined by ` | `. */
function describedBy(element: HTMLElement): string {
  const ids = (element.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
  return ids.map((id) => bar().querySelector(`[id="${id}"]`)!.textContent!.trim()).join(' | ');
}

function spyOnWarnings(): ReturnType<typeof vi.spyOn> {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  onTestFinished(() => warn.mockRestore());
  return warn;
}

describe('wj-grid-combined-filter: one dialog at a time (#991)', () => {
  const openDialogs = (): number => document.querySelectorAll('dialog[open]').length;

  it('keeps the dialogs of the grid closed while its own is open', async () => {
    await openOn();
    host.api.openColumnChooser();
    host.api.openColumnFilter('name');
    await settle();
    expect(openDialogs()).toBe(1);

    await press('Cancel');
    expect(openDialogs()).toBe(0);
    host.api.openColumnChooser();
    await settle();
    expect(openDialogs()).toBe(1);
  });

  it('lets them open again when it goes with its grid', async () => {
    await openOn();
    host.target.set({});
    await settle();
    expect(openDialogs()).toBe(0);
    host.api.openColumnChooser();
    await settle();
    expect(openDialogs()).toBe(1);
  });
});

describe('wj-grid-combined-filter: the bar (#787, D8)', () => {
  it('is a named group with the button that opens the dialog', async () => {
    await setUp();
    expect(group()!.getAttribute('aria-label')).toBe(TITLE);
    expect(names()).toEqual([TITLE]);
    expect(control(TITLE).getAttribute('aria-haspopup')).toBe('dialog');
    expect(control(TITLE).hasAttribute('aria-describedby')).toBe(false);
    host.label.set('Filter the people');
    await settle();
    expect(group()!.getAttribute('aria-label')).toBe('Filter the people');
  });

  it('says what takes effect, and how many conditions do not, on the button too', async () => {
    await setUp({ join: 'or', items: [...NESTED.items, UNFINISHED] });
    const words = 'Name: is “P1” or all of (Name: contains “1”; Age: at least 18)';
    expect(describedBy(control(TITLE))).toBe(`${words} | 1 condition has no effect`);
    expect(group()!.textContent).toContain(words);
  });

  it('says only the number when nothing takes effect', async () => {
    await setUp({ join: 'and', items: [UNFINISHED, { columnId: 'gone', values: ['x'] }] });
    expect(describedBy(control(TITLE))).toBe('2 conditions have no effect');
    expect(names()).toEqual([TITLE, 'Remove']);
  });

  it('removes the filter, and gives focus to the button that stays', async () => {
    await setUp(P1_OR_OLD);
    expect(shownCount()).toBe(3);
    fakeDelays();
    control('Remove').focus();
    control('Remove').click();
    await elapse();
    expect(host.filter()).toBeNull();
    expect(shownCount()).toBe(20);
    expect(host.changes).toHaveLength(1);
    expect(names()).toEqual([TITLE]);
    expect(active()).toBe(control(TITLE));
    expect(announcement()).toBe(`${TITLE} removed. 20 rows`);
  });

  it('has nothing to remove in a filter without conditions', async () => {
    await setUp({ join: 'and', items: [{ join: 'or', items: [] }] });
    expect(names()).toEqual([TITLE]);
  });

  it('draws nothing without a column to filter and without a condition', async () => {
    await setUp();
    host.columns.set([{ id: 'name', header: 'Name', field: 'name' }]);
    await settle();
    expect(group()).toBeNull();
    host.filter.set({ join: 'and', items: [{ columnId: 'name', values: ['P1'] }] });
    await settle();
    expect(names()).toEqual([TITLE, 'Remove']);
  });

  it('draws nothing for what is not a grid, and says so to the developer', async () => {
    const warn = spyOnWarnings();
    await setUp(P1_OR_OLD);
    host.target.set({});
    await settle();
    expect(group()).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('wj-grid-combined-filter: the dialog (#787, D9)', () => {
  it('opens with an empty condition, and the columns that filter, hidden ones too', async () => {
    await openOn();
    expect(dialog()!.matches(':modal')).toBe(true);
    expect(nameOf(dialog()!.querySelector('h2')!)).toBe(TITLE);
    expect(names()).toEqual([
      'Condition 1, column',
      'Remove condition 1',
      'Add a condition',
      'Add a group',
      'Cancel',
      'Apply',
    ]);
    expect(options('Condition 1, column')).toEqual([
      'Choose a column',
      'Name',
      'Age',
      'City',
      'Even',
      'Born',
    ]);
  });

  it('applies a condition: one state, the first page, the rows read out', async () => {
    await openOn();
    host.pageIndex.set(2);
    await choose('Condition 1, column', 'name');
    await choose('Condition 1, operator', 'startsWith');
    await write('Condition 1, value', 'P1');
    fakeDelays();
    await press('Apply');
    await elapse();
    const filter = {
      join: 'and',
      items: [{ columnId: 'name', operator: 'startsWith', value: 'P1' }],
    };
    expect(host.filter()).toEqual(filter);
    expect(host.changes.map((state) => state.combinedFilter)).toEqual([filter]);
    expect(host.pageIndex()).toBe(0);
    expect(announcement()).toBe(`${TITLE} applied. 11 of 20 rows`);
    expect(dialog()).toBeNull();
    expect(host.submits).toBe(0);
  });

  it('writes groups, each with its own join', async () => {
    await openOn();
    await choose('Condition 1, column', 'name');
    await choose('Condition 1, operator', 'equals');
    await write('Condition 1, value', 'P1');
    await press('Add a group');
    await choose('Rows match', 'or');
    await choose('Condition 2.1, column', 'name');
    await write('Condition 2.1, value', '1');
    await press('Add a condition to group 2');
    await choose('Condition 2.2, column', 'age');
    await choose('Condition 2.2, operator', 'atLeast');
    await write('Condition 2.2, value', '18');
    expect(options('Group 2, rows match')).toEqual(['all conditions', 'any condition']);
    await press('Apply');
    expect(host.filter()).toEqual(NESTED);
    expect(shownCount()).toBe(3);
  });

  it('names every control once, and with the words in sight', async () => {
    const two = { join: 'or', items: NESTED.items } as const;
    await openOn({ join: 'and', items: [two, two, { columnId: 'code', values: ['1'] }] });
    expect(new Set(names()).size).toBe(names().length);
    const unlike = controls()
      .filter((each) => each instanceof HTMLButtonElement)
      .filter((each) => !nameOf(each).startsWith(each.textContent!.trim()));
    expect(unlike).toEqual([]);
    const groups = [...dialog()!.querySelectorAll('fieldset')].map((each) =>
      (each.querySelector(':scope > legend') ?? dialog()!.querySelector('h2')!).textContent!.trim(),
    );
    expect(groups).toEqual([TITLE, 'Group 1', 'Group 1.2', 'Group 2', 'Group 2.2']);
  });

  it('has no button for a group deeper than a filter may be', async () => {
    let filter: WjGridCombinedFilter = P1_OR_OLD;
    for (let level = 1; level < 10; level++) {
      filter = { join: 'and', items: [filter] };
    }
    await openOn(filter);
    const inGroup = (depth: number): string => Array(depth).fill('1').join('.');
    expect(names()).toContain(`Add a group to group ${inGroup(8)}`);
    expect(names()).toContain(`Add a condition to group ${inGroup(9)}`);
    expect(names()).not.toContain(`Add a group to group ${inGroup(9)}`);
  });

  it('keeps what was entered for a column of the same type, and apart for another', async () => {
    await openOn();
    await choose('Condition 1, column', 'name');
    await write('Condition 1, value', '7');
    await choose('Condition 1, column', 'city');
    expect(control<HTMLInputElement>('Condition 1, value').value).toBe('7');
    await choose('Condition 1, column', 'age');
    expect(control<HTMLInputElement>('Condition 1, value').type).toBe('number');
    expect(control<HTMLInputElement>('Condition 1, value').value).toBe('');
    await choose('Condition 1, column', 'born');
    expect(control<HTMLInputElement>('Condition 1, value').type).toBe('date');
    await choose('Condition 1, column', 'name');
    expect(control<HTMLInputElement>('Condition 1, value').value).toBe('7');
    await choose('Condition 1, column', '');
    expect(names()).not.toContain('Condition 1, value');
  });

  it('asks a yes or no column with one list', async () => {
    await openOn();
    await choose('Condition 1, column', 'even');
    expect(options('Condition 1, value')).toEqual([
      'any value',
      'Yes',
      'No',
      'is blank',
      'is not blank',
    ]);
    expect(names()).not.toContain('Condition 1, operator');
    await choose('Condition 1, value', 'true');
    await press('Apply');
    expect(host.filter()).toEqual({ join: 'and', items: [{ columnId: 'even', values: ['true'] }] });
    expect(shownCount()).toBe(10);
    await press(TITLE);
    expect(control<HTMLSelectElement>('Condition 1, value').value).toBe('true');
  });

  it('keeps in words what the controls cannot show, and says what has no effect', async () => {
    const kept = [
      { columnId: 'name', values: ['P1', 'P2'] },
      { columnId: 'code', operator: 'contains', value: 'a' },
      UNFINISHED,
    ] as const;
    await openOn({ join: 'and', items: kept });
    const items = [...dialog()!.querySelectorAll('.item')].map((item) => item.textContent!);
    expect(items[0]).toContain('Name: 2 values');
    expect(items[0]).not.toContain('has no effect');
    expect(items[1]).toContain('Code: contains “a”');
    expect(items[1]).toContain('has no effect');
    expect(describedBy(control('Condition 3, column'))).toBe('has no effect');
    expect(names()).not.toContain('Condition 1, column');

    await press('Add a condition');
    await choose('Condition 4, column', 'city');
    await write('Condition 4, value', 'C1');
    await press('Apply');
    const added = { columnId: 'city', operator: 'contains', value: 'C1' };
    expect(host.filter()).toEqual({ join: 'and', items: [...kept, added] });
  });
});

describe('wj-grid-combined-filter: what the dialog writes (#787, D9)', () => {
  it('stops at a half-filled condition, until it is corrected', async () => {
    await openOn(P1_OR_OLD);
    await choose('Condition 2, operator', 'between');
    await write('Condition 2, from', '3');
    await press('Apply');
    const field = control<HTMLInputElement>('Condition 2, to');
    expect(describedBy(field)).toBe('Enter a value');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(active()).toBe(field);
    expect(host.filter()).toEqual(P1_OR_OLD);
    await write('Condition 2, to', '5');
    expect(dialog()!.querySelector('[role="alert"]')).toBeNull();
    await press('Apply');
    expect(shownCount()).toBe(4);
  });

  it('stops at a date typed by half in a group, which sends no event', async () => {
    await openOn(NESTED);
    await press('Add a condition to group 2');
    await choose('Condition 2.3, column', 'born');
    const field = control<HTMLInputElement>('Condition 2.3, value');
    field.focus();
    await userEvent.keyboard('0102');
    await settle();
    await press('Apply');
    expect(describedBy(field)).toBe('This value is not valid');
    expect(active()).toBe(field);
    expect(host.filter()).toEqual(NESTED);
  });

  it('forgets a problem when its condition gets another column', async () => {
    await openOn(P1_OR_OLD);
    await choose('Condition 2, operator', 'between');
    await press('Apply');
    expect(dialog()!.querySelector('[role="alert"]')).not.toBeNull();
    await choose('Condition 2, column', 'name');
    await choose('Condition 2, column', 'age');
    expect(dialog()!.querySelector('[role="alert"]')).toBeNull();
  });

  it('removes the filter when nothing is left in it', async () => {
    await openOn(P1_OR_OLD);
    await press('Remove condition 2');
    await press('Remove condition 1');
    await press('Apply');
    expect(host.filter()).toBeNull();
    expect(host.changes).toHaveLength(1);
  });

  it('writes nothing when nothing changed, or when it is left', async () => {
    await openOn(NESTED);
    await press('Apply');
    expect(dialog()).toBeNull();
    await press(TITLE);
    await press('Remove group 2');
    await press('Cancel');
    expect(dialog()).toBeNull();
    await press(TITLE);
    expect(names()).toContain('Remove group 2');
    await write('Condition 1, value', 'zz');
    await userEvent.keyboard('{Escape}');
    await settle();
    expect(dialog()).toBeNull();
    expect(host.filter()).toEqual(NESTED);
    expect(host.changes).toEqual([]);
  });

  it('wins over a filter the app writes meanwhile, once it is changed', async () => {
    await openOn(P1_OR_OLD);
    host.filter.set(NESTED);
    await settle();
    await press('Apply');
    expect(host.filter()).toEqual(NESTED);

    await press(TITLE);
    await choose('Condition 1, column', 'age');
    await choose('Condition 1, column', 'name');
    host.filter.set(P1_OR_OLD);
    await settle();
    await press('Apply');
    expect(host.filter()).toEqual(P1_OR_OLD);

    host.filter.set(NESTED);
    await settle();
    await press(TITLE);
    await press('Remove group 2');
    host.filter.set(P1_OR_OLD);
    await settle();
    await press('Apply');
    expect(host.filter()).toEqual({ join: 'or', items: [P1_OR_OLD.items[0]] });
  });

  it('keeps its columns until it closes, also when the last one goes', async () => {
    await openOn();
    host.columns.set([{ id: 'name', header: 'Name', field: 'name' }]);
    await settle();
    expect(options('Condition 1, column')).toContain('Age');
    await press('Cancel');
    expect(group()).toBeNull();
  });

  it('closes without writing when it turns to another grid', async () => {
    // First: a new fixture takes the ones before it out of the page.
    const other = TestBed.createComponent(BarHost);
    await openOn(P1_OR_OLD);
    await other.whenStable();
    await press('Remove condition 2');
    host.target.set(other.componentInstance.grid());
    await settle();
    expect(dialog()).toBeNull();
    expect(names()).toEqual([TITLE]);
    expect(active()).toBe(control(TITLE));
    expect(host.filter()).toEqual(P1_OR_OLD);

    await press(TITLE);
    await choose('Condition 1, column', 'name');
    await write('Condition 1, value', 'P2');
    await press('Apply');
    expect(host.filter()).toEqual(P1_OR_OLD);
    expect(other.componentInstance.filter()?.items).toHaveLength(1);
  });

  it('has ids of its own next to another bar', async () => {
    await openOn(P1_OR_OLD);
    const other = TestBed.createComponent(BarHost);
    other.componentInstance.filter.set(P1_OR_OLD);
    await other.whenStable();
    const ids = [fixture, other].flatMap(({ nativeElement }) =>
      [...(nativeElement as HTMLElement).querySelectorAll('wj-grid-combined-filter [id]')].map(
        ({ id }) => id,
      ),
    );
    expect(ids.length).toBeGreaterThan(2);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('wj-grid-combined-filter: focus (#787, D10)', () => {
  it('starts on the first control that does not remove', async () => {
    await openOn();
    expect(nameOf(active())).toBe('Condition 1, column');
    await press('Cancel');
    expect(active()).toBe(control(TITLE));
    host.filter.set(P1_OR_OLD);
    await settle();
    await press(TITLE);
    expect(nameOf(active())).toBe('Rows match');
    await press('Cancel');
    host.filter.set({ join: 'and', items: [{ columnId: 'code', values: ['1'] }] });
    await settle();
    await press(TITLE);
    expect(nameOf(active())).toBe('Add a condition');
  });

  it('goes to the column of what is added', async () => {
    await openOn();
    await press('Add a condition');
    expect(nameOf(active())).toBe('Condition 2, column');
    await press('Add a group');
    expect(nameOf(active())).toBe('Condition 3.1, column');
    await press('Add a group to group 3');
    expect(nameOf(active())).toBe('Condition 3.2.1, column');
  });

  it('goes to the item before the one removed, else to the one after', async () => {
    const kept = { columnId: 'code', values: ['1'] };
    await openOn({ join: 'and', items: [kept, ...NESTED.items, P1_OR_OLD.items[1]] });
    await press('Remove condition 4');
    expect(nameOf(active())).toBe('Group 3, rows match');
    await press('Remove condition 3.1');
    expect(nameOf(active())).toBe('Condition 3.1, column');
    await press('Remove condition 3.1');
    expect(nameOf(active())).toBe('Add a condition to group 3');
    await press('Remove group 3');
    expect(nameOf(active())).toBe('Condition 2, column');
    await press('Remove condition 2');
    expect(active().textContent).toContain('Code: 1 value');
    await press('Remove condition 1');
    expect(nameOf(active())).toBe('Add a condition');
  });

  it('goes back to the button when the dialog closes, whatever the way', async () => {
    await openOn(P1_OR_OLD);
    await userEvent.keyboard('{Escape}');
    await settle();
    expect(active()).toBe(control(TITLE));
    await press(TITLE);
    await press('Remove condition 2');
    await press('Apply');
    expect(active()).toBe(control(TITLE));
  });
});
