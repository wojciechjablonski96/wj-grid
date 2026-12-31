import { signal } from '@angular/core';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { WjGridPin } from '../core/model/wj-grid-column-base';
import type { Pivot } from '../core/contracts/pivot-port';
import { GridColumns } from './grid-columns';

type Column = WjGridColumn<object>;

const column = (id: string, extra: Partial<Column> = {}): Column => ({ id, header: id, ...extra });

const BOX = column('box', { rowSelector: true });
const NAME = column('name');
const HOURS = column('hours', { hideable: true });
const COLUMNS = [BOX, NAME, HOURS];
const GROUPS: readonly WjGridColumnGroup[] = [{ id: 'app', header: 'App' }];
const MADE = [column('pivot:rows'), column('pivot:[]')];
const MADE_GROUPS: readonly WjGridColumnGroup[] = [{ id: 'pivot:["2025"]', header: '2025' }];

describe('GridColumns (#888, D19)', () => {
  function setUp() {
    const pivot = signal<Pivot<object> | null>(null);
    const visibility = signal<Readonly<Record<string, boolean>>>({});
    const resolved = COLUMNS.map((source) => ({ source }) as WjGridResolvedColumn<object>);
    const shown = { allResolved: signal(resolved) };
    const order = signal<readonly string[]>([]);
    const pinning = signal<Readonly<Record<string, WjGridPin>>>({});
    const columns = signal(COLUMNS);
    const columnGroups = signal(GROUPS);
    const lists = new GridColumns({
      columns,
      columnGroups,
      pivot,
      isRemote: signal(false),
      visibility,
      order,
      pinning,
      pinColumns: signal(true),
      resolved: signal(new Map(resolved.map((one) => [one.source.id, one]))),
      shown,
    });
    const made = {
      columns: signal(MADE),
      columnGroups: signal(MADE_GROUPS),
    } as Partial<Pivot<object>> as Pivot<object>;
    return { lists, pivot, visibility, order, pinning, columns, columnGroups, shown, made };
  }

  it('has one list without a pivot, of the same objects', () => {
    const { lists, columns, columnGroups, shown } = setUp();

    expect(lists.shown()).toBe(columns());
    expect(lists.shownGroups()).toBe(columnGroups());
    expect(lists.alwaysShown()).toBe('name');
    expect(lists.searched()).toEqual(COLUMNS);
    expect(lists.allResolved()).toBe(shown.allResolved());
    expect(lists.listed()).toEqual(COLUMNS);
  });

  it('lists the columns of the app as people ordered and pinned them, in a pivot too', () => {
    const { lists, pivot, order, pinning, columnGroups, columns, made } = setUp();
    order.set(['hours', 'gone', 'name']);
    pinning.set({ name: 'start' });

    expect(lists.sides().get('name')).toBe('start');
    expect(lists.listed()).toEqual([NAME, HOURS, BOX]);
    pivot.set(made);
    expect(lists.listed()).toEqual([NAME, HOURS, BOX]);

    pinning.set({});
    columnGroups.set([{ id: 'app', header: 'App', keepTogether: true }]);
    columns.set([{ ...NAME, columnGroup: 'app' }, BOX, { ...HOURS, columnGroup: 'app' }]);
    order.set(['hours', 'box', 'name']);
    expect(lists.listed().map(({ id }) => id)).toEqual(['hours', 'name', 'box']);
  });

  it('shows the columns of a pivot after the boxes, which stay at the start', () => {
    const { lists, pivot, made } = setUp();
    pivot.set(made);

    expect(lists.shown()).toEqual([{ ...BOX, pinned: 'start' }, ...MADE]);
    expect(lists.shownGroups()).toBe(MADE_GROUPS);
  });

  it('gives the columns of the app to what reads its rows, while pivoted', () => {
    const { lists, pivot, visibility, made } = setUp();
    pivot.set(made);

    expect(lists.alwaysShown()).toBe('name');
    expect(lists.listed()).toEqual(COLUMNS);
    expect(lists.allResolved().map(({ source }) => source.id)).toEqual(['box', 'name', 'hours']);
    expect(lists.searched()).toContain(HOURS);

    visibility.set({ hours: false });
    expect(lists.searched()).not.toContain(HOURS);
  });

  it('reads nothing of the columns shown while pivoted, which would be a circle', () => {
    const { lists, pivot, shown, made } = setUp();
    pivot.set(made);
    const before = [lists.searched(), lists.allResolved(), lists.listed()];

    shown.allResolved.set([]);
    expect([lists.searched(), lists.allResolved(), lists.listed()]).toEqual(before);
  });
});
