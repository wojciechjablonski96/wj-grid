import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridFilterValue,
  type WjGridFilters,
  type WjGridGroupsRequest,
  type WjGridRowsRequest,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import type { MockInstance } from 'vitest';
import { gridElement, nextFrame, settle, useGrid } from './testing/grid-dom';
import { type Person, people } from './testing/people';

/* A filter with conditions and values, and what the server says it reads of it (#884, D4). */

const BOTH: WjGridFilters = {
  name: { conditions: [{ operator: 'startsWith', value: 'P' }], andValues: ['P1', 'P2'] },
};
const ALONE: WjGridFilters = { name: { conditions: BOTH['name'].conditions! } };

const valuesOf = (...keys: readonly string[]): readonly WjGridFilterValue[] =>
  keys.map((key) => ({ key, label: key }));

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="People"
      style="height: 20rem"
      [columns]="columns"
      [showFilterRow]="true"
      [remote]="readsBoth() ? both : one"
      [rows]="(readsBoth() ? both : one).rows"
      [groupBy]="groupBy()"
      [(filters)]="filters"
      (apiReady)="api = $event"
    />
  `,
})
class ServerHost {
  readonly asked: (WjGridRowsRequest<void> | WjGridGroupsRequest<void>)[] = [];
  private readonly server = {
    load: (request: WjGridRowsRequest<void>) => {
      this.asked.push(request);
      return Promise.resolve({ rows: people(3), total: 3 });
    },
    loadGroups: (request: WjGridGroupsRequest<void>) => {
      this.asked.push(request);
      return Promise.resolve({ groups: [], total: 0 });
    },
  };
  readonly one = wjGridRemoteRows<Person>(this.server);
  readonly both = wjGridRemoteRows<Person>({ ...this.server, conditionsWithValues: true });
  readonly readsBoth = signal(false);
  readonly names = signal<readonly WjGridFilterValue[]>(valuesOf('P1', 'P2', 'P3'));
  readonly columns: readonly WjGridColumn<Person>[] = [
    {
      id: 'name',
      header: 'Name',
      field: 'name',
      filterable: true,
      filterValues: this.names,
    },
    { id: 'age', header: 'Age', field: 'age', type: 'number', filterable: true },
    { id: 'city', header: 'City', field: 'city', groupable: true },
  ];
  readonly groupBy = signal<readonly string[]>([]);
  readonly filters = signal<WjGridFilters>(BOTH);
  api!: WjGridApi<Person>;
}

let host: ServerHost;
let warn: MockInstance<typeof console.warn>;

async function setUp(configure: (h: ServerHost) => void = () => undefined): Promise<void> {
  const fixture = TestBed.createComponent(ServerHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

async function kindsOffered(columnId: string): Promise<string[]> {
  host.api.openColumnFilter(columnId);
  await settle();
  return [...gridElement().querySelectorAll('dialog .kind')].map((kind) =>
    kind.textContent!.trim(),
  );
}

const lastFilters = (): WjGridFilters => host.asked.at(-1)!.filters;
const filterRow = (): string => gridElement().querySelector('.filter-row')!.textContent!;
const setWarnings = (): string[] =>
  warn.mock.calls.map(([text]) => String(text)).filter((text) => text.includes('andValues'));

describe('A server and a filter with conditions and values (#884, D4)', () => {
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => warn.mockRestore());

  it('gets the conditions alone when it does not say that it reads both', async () => {
    await setUp();
    expect(lastFilters()).toEqual(ALONE);
    expect(host.filters()).toEqual(BOTH);
    expect(filterRow()).not.toContain('2 values');
    expect(await kindsOffered('name')).toEqual(['Condition', 'Values']);
  });

  it('gets no filter when the conditions beside the set do not fit', async () => {
    await setUp((h) => {
      h.filters.set({
        name: { conditions: [{ operator: 'contains', value: '' }], andValues: ['P1'] },
      });
    });
    expect(lastFilters()).toEqual({});
  });

  it('gets both when it reads both, and the user is offered both', async () => {
    await setUp((h) => h.readsBoth.set(true));
    expect(lastFilters()).toEqual(BOTH);
    expect(filterRow()).toContain('2 values');
    expect(await kindsOffered('name')).toHaveLength(3);
    expect(setWarnings()).toEqual([]);
  });

  it('is asked for its groups with the same filter as for its rows', async () => {
    await setUp((h) => h.groupBy.set(['city']));
    expect(host.asked.at(-1)).toHaveProperty('columnId', 'city');
    expect(lastFilters()).toEqual(ALONE);
    host.readsBoth.set(true);
    await settle();
    expect(host.asked.at(-1)).toHaveProperty('columnId', 'city');
    expect(lastFilters()).toEqual(BOTH);
  });

  it('is asked again when another one reads both', async () => {
    await setUp();
    host.readsBoth.set(true);
    await settle();
    expect(lastFilters()).toEqual(BOTH);
  });

  it('is asked again, without the set, when another one reads one half', async () => {
    await setUp((h) => h.readsBoth.set(true));
    host.readsBoth.set(false);
    await settle();
    expect(lastFilters()).toEqual(ALONE);
    expect(host.filters()).toEqual(BOTH);
  });

  it('shows 0 for a value of the set that the app no longer gives', async () => {
    await setUp((h) => {
      h.names.set(valuesOf('P1'));
      h.filters.set({ name: { values: ['P1', 'P2'] } });
    });
    await kindsOffered('name');
    const counts = [...gridElement().querySelectorAll('dialog .count')];
    expect(counts.map((count) => count.textContent!.trim())).toEqual(['0']);
  });

  it('goes to the kind when nothing is checked and the values are gone (D7)', async () => {
    await setUp((h) => {
      h.readsBoth.set(true);
      h.filters.set({});
    });
    await kindsOffered('name');
    gridElement().querySelectorAll<HTMLInputElement>('dialog .kind input')[2].click();
    await settle();
    gridElement()
      .querySelectorAll<HTMLElement>('dialog .choices .box')
      .forEach((box) => box.click());
    await settle();
    host.names.set([]);
    await settle();
    gridElement().querySelector<HTMLElement>('dialog [type=submit]')!.click();
    await settle();
    expect(document.activeElement).toBe(gridElement().querySelector('dialog .radio:checked'));
    expect(host.filters()).toEqual({});
  });

  it('shows a set on a column without a list, with no counts', async () => {
    await setUp((h) => {
      h.readsBoth.set(true);
      h.filters.set({ age: { conditions: [{ operator: 'atLeast', value: 1 }], andValues: ['2'] } });
    });
    expect(await kindsOffered('age')).toEqual(['Condition', 'Condition and values']);
    expect(gridElement().querySelectorAll('dialog .choices .box')).toHaveLength(1);
    expect(gridElement().querySelector('dialog .count')).toBeNull();
  });

  it('is asked nothing by Apply after its values went and came back (D7)', async () => {
    await setUp((h) => h.readsBoth.set(true));
    await kindsOffered('name');
    host.names.set([]);
    await settle();
    host.names.set(valuesOf('P1', 'P2', 'P3', 'P4'));
    await settle();
    const boxes = [...gridElement().querySelectorAll<HTMLInputElement>('dialog .choices .box')];
    expect(boxes.map(({ checked }) => checked)).toEqual([true, true, false, false]);
    const calls = host.asked.length;
    gridElement().querySelector<HTMLElement>('dialog [type=submit]')!.click();
    await nextFrame();
    await settle();
    expect(gridElement().querySelector('dialog')).toBeNull();
    expect(host.filters()).toBe(BOTH);
    expect(host.asked).toHaveLength(calls);
  });

  it('warns once for each column whose set has no effect', async () => {
    await setUp((h) => {
      h.filters.set({
        ...BOTH,
        age: { conditions: [{ operator: 'atLeast', value: '' }], andValues: ['2'] },
      });
    });
    host.filters.update((filters) => ({ ...filters }));
    await settle();
    expect(setWarnings()).toEqual([
      expect.stringMatching(/"name".*conditionsWithValues/),
      expect.stringMatching(/"age".*conditionsWithValues/),
    ]);
  });
});
