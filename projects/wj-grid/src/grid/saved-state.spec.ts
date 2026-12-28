import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import { gridElement, headerCell, headers, settle, useGrid } from './testing/grid-dom';

/*
 * A state as version 0.0.3 saved it, all ten fields (#788, D7). Apps keep such texts for years:
 * when this spec fails, the grid has to read the old format too. Do not change the text to fit.
 */

const SAVED = `{
  "sort": [{ "columnId": "name", "direction": "desc" }],
  "filters": {
    "name": {
      "conditions": [
        { "operator": "contains", "value": "sa" },
        { "operator": "startsWith", "value": "Ca" }
      ],
      "join": "or"
    },
    "hours": { "conditions": [{ "operator": "between", "value": 4, "to": 12 }] },
    "ward": { "values": ["A", null] },
    "day": { "conditions": [{ "operator": "atLeast", "value": "2026-12-01" }] }
  },
  "quickFilter": "ros",
  "widths": { "name": 12.5 },
  "order": ["name", "day", "hours", "start", "end", "ward", "role", "note"],
  "visibility": { "note": false },
  "pinning": { "name": "start" },
  "openColumnGroups": { "time": true },
  "groupBy": ["ward", "role"],
  "openRowGroups": {
    "[[\\"ward\\",null]]": false,
    "[[\\"ward\\",\\"A\\"],[\\"role\\",\\"Doctor\\"]]": false
  }
}`;

interface Shift {
  readonly id: number;
  readonly name: string;
  readonly ward: string | null;
  readonly role: string;
  readonly hours: number;
  readonly day: Date;
}

function shift(id: number, name: string, rest: Partial<Shift> = {}): Shift {
  return { id, name, ward: 'A', role: 'Nurse', hours: 8, day: new Date(2026, 11, 2), ...rest };
}

const SHIFTS: readonly Shift[] = [
  shift(1, 'Rosa Gallo', { hours: 4 }),
  shift(2, 'Rosa Verdi', { day: new Date(2026, 11, 1) }),
  shift(3, 'Carla Rossi', { role: 'Doctor' }),
  shift(4, 'Carla Rosi', { ward: null }),
  shift(5, 'Luca Rossi'),
  shift(6, 'Rosa Bianchi', { ward: 'B' }),
  shift(7, 'Rosa Neri', { hours: 14 }),
  shift(8, 'Rosa Conti', { day: new Date(2026, 10, 30) }),
  shift(9, 'Carlo Bruni'),
  shift(10, 'Rosa Fontana', { hours: 2 }),
];

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Shifts"
      reorderColumns
      pinColumns
      [style.height.rem]="40"
      [style.width.rem]="60"
      [columns]="columns"
      [columnGroups]="[{ id: 'time', header: 'Time' }]"
      [rows]="rows"
      [rowId]="rowId"
      [initialState]="saved"
      (apiReady)="api = $event"
    />
  `,
})
class SavedStateHost {
  readonly columns: readonly WjGridColumn<Shift>[] = [
    { id: 'day', header: 'Day', field: 'day', type: 'date', filterable: true },
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      sortable: true,
      filterable: true,
      resizable: true,
    },
    { id: 'ward', header: 'Ward', field: 'ward', groupable: true, filterable: true },
    { id: 'role', header: 'Role', field: 'role', groupable: true },
    { id: 'note', header: 'Note', hideable: true },
    { id: 'start', header: 'Start', columnGroup: 'time', showWhen: 'open' },
    { id: 'end', header: 'End', columnGroup: 'time', showWhen: 'open' },
    {
      id: 'hours',
      header: 'Hours',
      field: 'hours',
      type: 'number',
      filterable: true,
      columnGroup: 'time',
    },
  ];
  readonly rows = SHIFTS;
  readonly rowId = (row: Shift): number => row.id;
  readonly saved = JSON.parse(SAVED) as WjGridState;
  api: WjGridApi<Shift> | undefined;
}

/** What each row shown says first: the name of a group, or that of a person. */
function shownRows(): string[] {
  const rows = [...gridElement().querySelectorAll('.sizer > .row')];
  return rows.map((row) => {
    const first = row.querySelector('.group-name') ?? row.querySelector('.cell');
    return first?.textContent.trim() ?? '';
  });
}

describe('WjGrid state: saved by an older version (#788, D7)', () => {
  let host: SavedStateHost;

  beforeEach(async () => {
    const fixture = TestBed.createComponent(SavedStateHost);
    useGrid(fixture);
    host = fixture.componentInstance;
    await settle();
  });

  it('shows the rows with their filters, search, sort and groups', () => {
    expect(shownRows()).toEqual([
      'A (3)',
      'Doctor (1)',
      'Nurse (2)',
      'Rosa Verdi',
      'Rosa Gallo',
      'Blank (1)',
    ]);
  });

  it('shows the columns with their order, widths, pins and open groups', () => {
    const rootFont = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

    expect(headers()).toEqual(['Time', 'Name', 'Day', 'Hours', 'Start', 'End', 'Ward', 'Role']);
    expect(headerCell('Name').getAttribute('data-pin')).toBe('start');
    expect(headerCell('Name').getBoundingClientRect().width / rootFont).toBeCloseTo(12.5, 1);
  });

  // A newer version may add fields, not change these.
  it('gives back the same state', () => {
    expect(host.api?.getState()).toMatchObject(JSON.parse(SAVED) as WjGridState);
  });
});
