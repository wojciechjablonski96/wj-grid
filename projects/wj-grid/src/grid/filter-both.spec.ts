import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridFilters,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { gridElement, nextFrame, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* Conditions and a list of values in one filter (#884): the dialog, by keyboard, and the grid. */

@Component({
  imports: [WjGrid],
  template: `
    <button type="button" id="outside">Filter</button>
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="30"
      [style.width.rem]="60"
      [columns]="columns"
      [rows]="rows"
      [rowId]="rowId"
      [showFilterRow]="true"
      [initialState]="initialState"
      [(filters)]="filters"
      (stateChange)="states.push($event)"
      (apiReady)="api = $event"
    />
  `,
})
class BothHost {
  static state: WjGridState | undefined;
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', filterable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', filterable: true },
    {
      id: 'adult',
      header: 'Adult',
      value: (row) => row.age >= 18,
      type: 'boolean',
      filterable: true,
    },
  ];
  readonly initialState = BothHost.state;
  readonly rows = people(30);
  readonly rowId = (row: Person): number => row.id;
  readonly filters = signal<WjGridFilters>({});
  readonly states: WjGridState[] = [];
  api!: WjGridApi<Person>;
}

const STARTS_WITH_P1 = [{ operator: 'startsWith', value: 'P1' }] as const;
const P1_OR_P2: WjGridFilters = {
  name: { conditions: STARTS_WITH_P1, andValues: ['P1', 'P12', 'P2'] },
};

let host: BothHost;

async function setUp(filters: WjGridFilters = {}): Promise<void> {
  const fixture = TestBed.createComponent(BothHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  if (!host.initialState) {
    host.filters.set(filters);
  }
  await settle();
}

function dialog(): HTMLDialogElement | null {
  return document.querySelector('wj-grid-filter-dialog dialog');
}

async function openDialog(columnId: string): Promise<void> {
  document.querySelector<HTMLElement>('#outside')!.focus();
  host.api.openColumnFilter(columnId);
  await settle();
}

async function keys(text: string): Promise<void> {
  await userEvent.keyboard(text);
  await nextFrame();
  await settle();
}

const field = (name: string): HTMLInputElement =>
  dialog()!.querySelector<HTMLInputElement>(`[aria-label="${name}"]`)!;

/** The checkbox of a value, or "Select all". */
function box(label: string): HTMLInputElement {
  return [...dialog()!.querySelectorAll('.choice')]
    .find((choice) => choice.querySelector('.text')!.textContent!.trim() === label)!
    .querySelector('input')!;
}

/** Focuses a checkbox and presses Space on it. */
async function toggle(label: string): Promise<void> {
  box(label).focus();
  await keys(' ');
}

const kindLabels = (): string[] =>
  [...dialog()!.querySelectorAll('.kind')].map((kind) => kind.textContent!.trim());
const checkedKind = (): number =>
  [...dialog()!.querySelectorAll<HTMLInputElement>('.radio')].findIndex(({ checked }) => checked);

/** Goes to another kind with the arrows, from the one that is checked. */
async function moveKind(arrows: string): Promise<void> {
  dialog()!.querySelector<HTMLElement>('.radio:checked')!.focus();
  await keys(arrows);
}

const groupNames = (): (string | null)[] =>
  [...dialog()!.querySelectorAll('.panel [role=group]')].map((group) => group.ariaLabel);
const alerts = (): string[] =>
  [...dialog()!.querySelectorAll('[role=alert]')].map((alert) => alert.textContent!.trim());
const shownNames = (): string[] =>
  [...gridElement().querySelectorAll('.sizer > [role=row]')].map((row) =>
    row.querySelector('[role=gridcell]')!.textContent!.trim(),
  );

describe('The choice "Condition and values" (#884, D5)', () => {
  it('applies both halves by keyboard, and opens on them again', async () => {
    await setUp();
    await openDialog('name');
    expect(kindLabels()).toEqual(['Condition', 'Values', 'Condition and values']);
    await moveKind('{ArrowDown}{ArrowDown}');
    expect(groupNames()).toEqual(['Condition', 'Values']);

    field('Condition 1, value').focus();
    await keys('P1');
    await toggle('P10');
    await toggle('P11');
    await keys('{Enter}');
    expect(dialog()).toBeNull();
    const { conditions, andValues, values } = host.filters()['name'];
    expect(conditions).toEqual([{ operator: 'contains', value: 'P1' }]);
    expect(andValues).toHaveLength(28);
    expect(values).toBeUndefined();
    expect(shownNames()).toEqual(['P1', 'P12', 'P13', 'P14', 'P15', 'P16', 'P17', 'P18', 'P19']);

    await openDialog('name');
    expect(checkedKind()).toBe(2);
    expect(document.activeElement).toBe(field('Condition 1, value'));
    expect(box('P10').checked).toBe(false);
    expect(box('P12').checked).toBe(true);
  });

  it('changes one half and keeps the other', async () => {
    await setUp(P1_OR_P2);
    expect(shownNames()).toEqual(['P1', 'P12']);
    await openDialog('name');
    await toggle('P1');
    await keys('{Enter}');
    expect(host.filters()).toEqual({
      name: { conditions: STARTS_WITH_P1, andValues: ['P2', 'P12'] },
    });
    expect(shownNames()).toEqual(['P12']);
  });

  it('keeps one half when only its kind is applied', async () => {
    await setUp(P1_OR_P2);
    await openDialog('name');
    await moveKind('{ArrowUp}');
    expect(groupNames()).toEqual(['Values']);
    await keys('{Enter}');
    expect(host.filters()).toEqual({ name: { values: ['P1', 'P12', 'P2'] } });
  });

  it('starts on the operator when no condition has a field', async () => {
    await setUp({ name: { conditions: [{ operator: 'notBlank' }], andValues: ['P1'] } });
    await openDialog('name');
    expect(document.activeElement).toBe(field('Condition 1, operator'));
  });

  it('keeps what the user wrote while moving among the kinds', async () => {
    await setUp();
    await openDialog('name');
    await keys('P2');
    await moveKind('{ArrowDown}');
    await toggle('P2');
    await moveKind('{ArrowDown}');
    expect(field('Condition 1, value').value).toBe('P2');
    expect(box('P2').checked).toBe(false);
  });

  it('is not offered for a boolean column, but shows a filter that has both', async () => {
    await setUp();
    await openDialog('adult');
    expect(kindLabels()).toEqual(['Condition', 'Values']);
    await keys('{Escape}');

    host.filters.set({ adult: { conditions: [{ operator: 'notBlank' }], andValues: ['true'] } });
    await settle();
    await openDialog('adult');
    expect(checkedKind()).toBe(2);
  });

  it('says both in the filter row and in the header (D8, D9)', async () => {
    await setUp(P1_OR_P2);
    const words = 'starts with “P1”, and 3 values';
    expect(gridElement().querySelector('.filter-row')!.textContent).toContain(words);
    const ids = gridElement()
      .querySelector('[role=columnheader]')!
      .getAttribute('aria-describedby');
    expect(document.getElementById(ids!.split(' ')[0])!.textContent).toContain(words);
  });
});

describe('The problems of both halves (#884, D7)', () => {
  it('stops at the conditions first, with one message at a time', async () => {
    await setUp({
      age: { conditions: [{ operator: 'between', value: 5, to: 9 }], andValues: ['7'] },
    });
    await openDialog('age');
    await userEvent.clear(field('Condition 1, to'));
    await toggle('7');
    await keys('{Enter}');
    expect(alerts()).toHaveLength(1);
    expect(document.activeElement).toBe(field('Condition 1, to'));

    await userEvent.fill(field('Condition 1, to'), '8');
    await keys('{Enter}');
    expect(alerts()).toEqual(['Choose at least one value']);
    expect(document.activeElement).toBe(box('Select all'));
    expect(field('Condition 1, to').ariaInvalid).not.toBe('true');

    await userEvent.clear(field('Condition 1, to'));
    await keys('{Enter}');
    expect(alerts()).toHaveLength(1);
    expect(alerts()).not.toEqual(['Choose at least one value']);
  });

  it('goes to the search of the list when it finds nothing, not to a condition', async () => {
    await setUp({ name: { conditions: STARTS_WITH_P1, andValues: ['P1'] } });
    await openDialog('name');
    await toggle('P1');
    await userEvent.fill(field('Search the values'), 'zzz');
    field('Condition 1, value').focus();
    await keys('{Enter}');
    expect(alerts()).toEqual(['Choose at least one value']);
    expect(document.activeElement).toBe(field('Search the values'));
  });
});

describe('The state of a filter with both (#884, D3)', () => {
  afterEach(() => (BothHost.state = undefined));

  it('is saved, and restored', async () => {
    await setUp();
    host.filters.set(P1_OR_P2);
    await settle();
    const saved = JSON.parse(JSON.stringify(host.api.getState())) as WjGridState;
    TestBed.resetTestingModule();

    BothHost.state = saved;
    await setUp();
    expect(host.filters()).toEqual(P1_OR_P2);
    expect(shownNames()).toEqual(['P1', 'P12']);
  });
});
