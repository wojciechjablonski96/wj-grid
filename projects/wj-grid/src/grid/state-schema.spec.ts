import { Component, inject } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  WjGridApi,
  WjGridColumn,
  WjGridIntl,
  WjGridState,
  WjGridStateSchema,
  wjGridStateSchema,
} from '@wojciechjablonski/grid-angular';
import { active, gridElement, headers, press, settle, useGrid } from './testing/grid-dom';
import { Person, people } from './testing/people';

/* An answer of a language model in a real grid (#894): it is applied, and taken back. */

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      [style.height.rem]="27.5"
      [style.width.rem]="50"
      [columns]="columns"
      [rows]="rows"
      [rowId]="rowId"
      (apiReady)="api = $event"
    />
  `,
})
class SchemaHost {
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', sortable: true, filterable: true },
    { id: 'age', header: 'Age', field: 'age', type: 'number', sortable: true, filterable: true },
    { id: 'id', header: 'Id', field: 'id', type: 'number', hideable: true },
  ];
  readonly rows = people(20);
  readonly rowId = (row: Person): number => row.id;
  readonly schema: WjGridStateSchema = wjGridStateSchema(this.columns, inject(WjGridIntl));
  api!: WjGridApi<Person>;
}

/** The oldest first, without the ids. */
const ANSWER = JSON.stringify({
  sort: [{ columnId: 'age', direction: 'descending' }],
  shownColumns: [],
  cannot: null,
});

let fixture: ComponentFixture<SchemaHost>;
let host: SchemaHost;

function shownNames(): readonly (string | undefined)[] {
  const rows = [...gridElement().querySelectorAll('[role=row]:has([role=gridcell])')];
  return rows.map((row) => row.querySelector('[role=gridcell]')?.textContent?.trim());
}

function answered(answer: string, before: WjGridState): WjGridState {
  const read = host.schema.read(answer, before);
  expect(read.problems).toBeUndefined();
  return read.state!;
}

beforeEach(async () => {
  fixture = TestBed.createComponent(SchemaHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  await settle();
});

describe('an answer of a model in a grid (#894)', () => {
  it('shows what it asks for, and the state before brings all back', async () => {
    const before = host.api.getState();
    const names = shownNames();
    host.api.setState(answered(ANSWER, before));
    await settle();
    const byAge = [...host.rows].sort((a, b) => b.age - a.age).map(({ name }) => name);
    expect(shownNames()[0]).toBe(byAge[0]);
    expect(headers()).toEqual(['Name', 'Age']);
    host.api.setState(before);
    await settle();
    expect(shownNames()).toEqual(names);
    expect(headers()).toEqual(['Name', 'Age', 'Id']);
  });

  it('shows only the rows that pass its filters, and the state before all of them', async () => {
    const [first] = host.rows;
    const before = host.api.getState();
    const names = shownNames();
    const filters = [{ columnId: 'name', operator: 'equals', values: [first.name] }];
    host.api.setState(answered(JSON.stringify({ filters }), before));
    await settle();
    expect(shownNames()).toEqual([first.name]);
    host.api.setState(before);
    await settle();
    expect(shownNames()).toEqual(names);
  });

  it('leaves the focus in the grid', async () => {
    const before = host.api.getState();
    gridElement().querySelector<HTMLElement>('[tabindex="0"]')!.focus();
    await press('{ArrowDown}');
    const cell = active();
    expect(gridElement().contains(cell)).toBe(true);
    for (const state of [
      answered('{"sort":[{"columnId":"age","direction":"descending"}]}', before),
      before,
    ]) {
      host.api.setState(state);
      await settle();
      expect(gridElement().contains(document.activeElement)).toBe(true);
    }
  });
});
