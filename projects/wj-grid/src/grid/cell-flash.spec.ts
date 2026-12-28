import { Component, computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  WjGridCard,
  type WjGridCellsChange,
  type WjGridColumn,
  type WjGridSortKey,
  wjGridChangeRows,
  wjGridRemoteRows,
} from '@wojciechjablonski/grid-angular';
import { cell, gridElement, nextFrame, press, settle, useGrid } from './testing/grid-dom';
import { mouseDown, release } from './testing/mouse';

/* Values that change are seen to change (#284). */

interface Visit {
  readonly id: number;
  readonly name: string;
  readonly minutes: number;
}

const visit = (id: number, minutes = 0): Visit => ({ id, name: `V${id}`, minutes });
const VISITS = Array.from({ length: 100 }, (_, id) => visit(id));

const NAME: WjGridColumn<Visit> = { id: 'name', header: 'Name', field: 'name', rowHeader: true };
const MINUTES: WjGridColumn<Visit> = {
  id: 'minutes',
  header: 'Minutes',
  field: 'minutes',
  type: 'number',
  sortable: true,
  editable: true,
};

@Component({
  imports: [WjGrid, WjGridCard],
  template: `
    <wj-grid
      ariaLabel="Visits"
      style="height: 20rem; width: 40rem"
      undo
      [cardBelow]="cards() ? 60 : undefined"
      [columns]="columns()"
      [flashChanges]="isOn()"
      [pinnedBottomRows]="totals()"
      [rowEditing]="true"
      [rowId]="rowId()"
      [rows]="rows()"
      [sort]="sort()"
      [style.display]="hidden() ? 'none' : null"
      (cellsChange)="onChange($event)"
      (rowEditEnd)="$event.isKept || put(visit($event.row.id, 0))"
    >
      @if (ownCard()) {
        <ng-template let-row wjGridCard>{{ $any(row).minutes }}</ng-template>
      }
    </wj-grid>
  `,
})
class FlashHost {
  readonly isOn = signal(true);
  readonly cards = signal(false);
  readonly ownCard = signal(false);
  readonly hidden = signal(false);
  readonly unit = signal('');
  readonly hasMinutes = signal(true);
  readonly rows = signal<readonly Visit[]>(VISITS);
  readonly totals = signal<readonly Visit[]>([]);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly rowId = signal<((row: Visit) => number) | undefined>((row) => row.id);
  readonly visit = visit;
  readonly asked: WjGridCellsChange<Visit>[] = [];
  /** The app writes at once what the user changes; else the test does, as a slow server. */
  writes = true;
  readonly columns = computed<readonly WjGridColumn<Visit>[]>(() => [
    NAME,
    ...(this.hasMinutes()
      ? [{ ...MINUTES, format: (value: unknown): string => `${value}${this.unit()}` }]
      : []),
  ]);

  put(...put: readonly Visit[]): void {
    this.rows.update((rows) => wjGridChangeRows(rows, { rowId: ({ id }) => id, put }));
  }

  onChange(change: WjGridCellsChange<Visit>): void {
    this.asked.push(change);
    if (this.writes) {
      this.put(...change.changes.map(({ row, value }) => visit(row.id, value as number)));
    }
  }
}

let fixture: ComponentFixture<FlashHost>;
let host: FlashHost;

async function setUp(configure: (h: FlashHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(FlashHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
  await nextFrame();
  await settle();
}

const flashing = (): readonly Element[] => [
  ...gridElement().querySelectorAll('[data-wj-grid-flash]'),
];
const texts = (): readonly (string | undefined)[] =>
  flashing().map(({ textContent }) => textContent?.trim());

/** The animation of the only element that flashes. */
function animation(): Animation {
  expect(flashing()).toHaveLength(1);
  return flashing()[0].getAnimations({ subtree: true })[0];
}

async function put(...rows: readonly Visit[]): Promise<void> {
  host.put(...rows);
  await settle();
}

async function type(row: number, keys: string): Promise<void> {
  mouseDown(cell(row, 1));
  await release();
  await press(`${keys}{Enter}`);
}

describe('`flashChanges`: which cells flash', () => {
  it('flashes the values that differ, and stops after a second', async () => {
    await setUp();
    await put(visit(1, 30), { ...VISITS[2] });
    expect(flashing()).toEqual([cell(3, 1)]);
    animation().finish();
    await vi.waitFor(() => expect(flashing()).toEqual([]));
  });

  it('does nothing when it is off, and nothing about the time it was off', async () => {
    await setUp((h) => h.isOn.set(false));
    await put(visit(1, 30));
    host.isOn.set(true);
    await settle();
    expect(flashing()).toEqual([]);
    await put(visit(1, 31));
    expect(texts()).toEqual(['31']);
  });

  it('leaves alone new rows, a sort, a format and a column that is shown', async () => {
    await setUp((h) => h.hasMinutes.set(false));
    await put(visit(1, 30));
    host.hasMinutes.set(true);
    await settle();
    host.unit.set(' min');
    host.sort.set([{ columnId: 'minutes', direction: 'desc' }]);
    host.rows.update((rows) => [visit(500, 90), ...rows]);
    await settle();
    expect(cell(2, 1).textContent?.trim()).toBe('90 min');
    expect(flashing()).toEqual([]);
  });

  it('leaves alone a row that changed while it was scrolled away', async () => {
    await setUp();
    await put(visit(95, 30));
    gridElement().scrollTop = gridElement().scrollHeight;
    await nextFrame();
    await settle();
    expect(cell(97, 1).textContent?.trim()).toBe('30');
    expect(flashing()).toEqual([]);
  });

  it('flashes totals, also without `rowId`, by their place', async () => {
    await setUp((h) => {
      h.rowId.set(undefined);
      h.totals.set([visit(-1, 10)]);
    });
    host.totals.set([visit(-1, 11)]);
    await settle();
    expect(texts()).toEqual(['11']);
  });

  it('goes on with the flash of a total that is a new object', async () => {
    await setUp((h) => {
      h.rowId.set(undefined);
      h.totals.set([visit(-1, 10)]);
    });
    host.totals.set([visit(-1, 11)]);
    await settle();
    const first = animation();
    first.currentTime = 100;
    host.totals.set([visit(-1, 12)]);
    await settle();
    expect(animation()).toBe(first);
  });

  it('leaves alone a cell with an open field', async () => {
    await setUp();
    mouseDown(cell(2, 1));
    await release();
    await press('9');
    await put(visit(0, 5), visit(1, 6));
    expect(texts()).toEqual(['6']);
  });

  it('flashes the value in a card, or the whole card of the app', async () => {
    await setUp((h) => h.cards.set(true));
    await put(visit(1, 30));
    expect(flashing().map(({ tagName }) => tagName)).toEqual(['DD']);
    animation().finish();
    await vi.waitFor(() => expect(flashing()).toEqual([]));
    host.ownCard.set(true);
    await settle();
    await put(visit(1, 31));
    expect(flashing()).toEqual([cell(2, 0)]);
  });

  it('shows nothing of what changed in a hidden grid', async () => {
    await setUp();
    host.hidden.set(true);
    await settle();
    await put(visit(1, 30));
    host.hidden.set(false);
    await settle();
    expect(flashing()).toEqual([]);
  });
});

describe('`flashChanges`: what the system asks for', () => {
  const matching = (wanted: string): void => {
    const real = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
      query.includes(wanted) ? ({ matches: true } as MediaQueryList) : real(query),
    );
  };

  afterEach(() => vi.restoreAllMocks());

  it('does not fade with reduced motion', async () => {
    matching('prefers-reduced-motion');
    await setUp();
    await put(visit(1, 30));
    animation().currentTime = 900;
    expect(getComputedStyle(flashing()[0], '::before').opacity).toBe('1');
  });

  it('asks nothing of the browser when nothing changed', async () => {
    const matchMedia = vi.spyOn(window, 'matchMedia');
    await setUp((h) => h.isOn.set(false));
    await put(visit(1, 30));
    const asked = matchMedia.mock.calls.map(([query]) => query);
    expect(asked.filter((query) => query.includes('reduced-motion'))).toEqual([]);
  });
});

describe('`flashChanges`: how often', () => {
  it('goes on with a flash that just started, and starts an older one again', async () => {
    await setUp();
    await put(visit(1, 30));
    const first = animation();
    first.currentTime = 100;
    await put(visit(1, 31));
    expect(animation()).toBe(first);
    first.currentTime = 600;
    await put(visit(1, 32));
    expect(animation()).not.toBe(first);
    expect(Number(animation().currentTime)).toBeLessThan(200);
  });

  it('goes on when a sort moves the row', async () => {
    await setUp((h) => h.sort.set([{ columnId: 'minutes', direction: 'desc' }]));
    await put(visit(5, 30));
    const first = animation();
    first.currentTime = 700;
    await put(visit(6, 40), visit(7, 50));
    const moved = flashing().find(({ textContent }) => textContent?.trim() === '30')!;
    expect(moved).toBe(cell(4, 1));
    expect(moved.getAnimations({ subtree: true })).toEqual([first]);
    await put(visit(8, 60));
    await put(visit(9, 70));
    expect(moved.getAnimations({ subtree: true })).toEqual([first]);
    expect(Number(first.currentTime)).toBeGreaterThanOrEqual(700);
  });
});

describe('`flashChanges`: what the user changed', () => {
  it('does not flash, whoever writes it and when', async () => {
    await setUp();
    await type(2, '9');
    expect(cell(2, 1).textContent?.trim()).toBe('9');
    expect(flashing()).toEqual([]);
    host.writes = false;
    await type(3, '8');
    await type(4, '7');
    await put(visit(1, 8));
    await put(visit(2, 7));
    expect(flashing()).toEqual([]);
    // Written: what comes now is of someone else.
    await put(visit(2, 6));
    expect(texts()).toEqual(['6']);
  });

  it('flashes when the server makes something else of it', async () => {
    await setUp((h) => (h.writes = false));
    await type(2, '9');
    await put(visit(0, 10));
    expect(texts()).toEqual(['10']);
  });

  it('waits for each value of a cell that was changed twice', async () => {
    await setUp((h) => (h.writes = false));
    await type(2, '9');
    await type(2, '8');
    await put(visit(0, 9));
    await put(visit(0, 8));
    expect(flashing()).toEqual([]);
  });

  it('does not flash after undo and redo', async () => {
    await setUp((h) =>
      h.rows.update(([first, ...others]) => [{ ...first, minutes: 4 }, ...others]),
    );
    await type(2, '9');
    mouseDown(cell(2, 1));
    await release();
    await press('{Control>}z{/Control}');
    expect(cell(2, 1).textContent?.trim()).toBe('4');
    await press('{Control>}y{/Control}');
    expect(cell(2, 1).textContent?.trim()).toBe('9');
    expect(flashing()).toEqual([]);
  });

  it('waits a minute at most for a value the app never writes', async () => {
    await setUp((h) => (h.writes = false));
    await type(2, '9');
    const now = performance.now();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(now + 61_000);
    await put(visit(0, 9));
    clock.mockRestore();
    expect(texts()).toEqual(['9']);
  });

  it('forgets a value given up with Escape before it was written', async () => {
    await setUp((h) => (h.writes = false));
    await type(2, '9');
    await press('{Escape}');
    await put(visit(5, 1));
    await put(visit(0, 9));
    expect(texts()).toEqual(['1', '9'].reverse());
  });

  it('does not flash when Escape gives the row up', async () => {
    await setUp();
    await type(2, '9');
    await press('{Escape}');
    expect(cell(2, 1).textContent?.trim()).toBe('0');
    expect(flashing()).toEqual([]);
    await put(visit(0, 5));
    expect(texts()).toEqual(['5']);
  });
});

@Component({
  imports: [WjGrid],
  template: `
    <wj-grid
      ariaLabel="Weeks"
      flashChanges
      style="height: 20rem"
      [columns]="columns"
      [remote]="remote"
      [rowId]="rowId"
      [rows]="remote.rows"
    />
  `,
})
class WeeksHost {
  readonly week = signal(1);
  minutes = 0;
  readonly remote = wjGridRemoteRows<Visit, number>({
    params: () => this.week(),
    load: ({ params }) => Promise.resolve({ rows: [visit(1, params * 100 + this.minutes)] }),
  });
  readonly columns = [NAME, MINUTES];
  readonly rowId = (row: Visit): number => row.id;
}

it('`flashChanges` tells a reload from another question to a server', async () => {
  const weeks = TestBed.createComponent(WeeksHost);
  useGrid(weeks);
  await settle();
  await settle();
  weeks.componentInstance.week.set(2);
  await settle();
  await settle();
  expect(cell(2, 1).textContent?.trim()).toBe('200');
  expect(flashing()).toEqual([]);
  weeks.componentInstance.minutes = 5;
  weeks.componentInstance.remote.reload();
  await settle();
  await settle();
  expect(texts()).toEqual(['205']);
});
