import { Component, ErrorHandler, computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WjGrid,
  type WjGridApi,
  type WjGridColumn,
  type WjGridLazyChildren,
  type WjGridTreeSelection,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  findCell,
  gridElement,
  liveRegionText,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { iconIn } from './testing/icons';

/* Rows of a tree that load when the user opens the one above (#286, D6), on a real grid. */

interface Unit {
  readonly id: number;
  readonly name: string;
  readonly parentId: number | null;
  readonly hasMore?: boolean;
}

const HOSPITAL: Unit = { id: 1, name: 'Hospital', parentId: null, hasMore: true };
const CLINIC: Unit = { id: 2, name: 'Clinic', parentId: null };
const WARDS: readonly Unit[] = [
  { id: 11, name: 'Ward A', parentId: 1 },
  { id: 12, name: 'Ward B', parentId: 1 },
];

/** A load the spec ends as it likes. */
interface Request {
  readonly row: Unit;
  readonly signal: AbortSignal;
  readonly resolve: () => void;
  readonly reject: (failure: unknown) => void;
}

@Component({
  imports: [WjGrid],
  template: `
    @if (isThere()) {
      <wj-grid
        ariaLabel="Units"
        rowSelection="multiple"
        [cardBelow]="cards() ? 100 : undefined"
        [columns]="columns()"
        [lazyChildren]="lazy()"
        [parentId]="parentOf"
        [rowId]="rowId"
        [rowsOpenByDefault]="rowsOpenByDefault()"
        [rows]="rows()"
        [style.height.rem]="30"
        [style.width.rem]="40"
        [treeSelection]="treeSelection()"
        [(openRows)]="open"
        [(quickFilter)]="quick"
        [(selectedKeys)]="selected"
        (apiReady)="api = $event"
      />
    }
  `,
})
class LoadsHost {
  readonly isThere = signal(true);
  readonly rows = signal<readonly Unit[]>([HOSPITAL, CLINIC]);
  readonly rowId = (row: Unit): number => row.id;
  readonly parentOf = (row: Unit): number | null => row.parentId;
  readonly rowsOpenByDefault = signal(false);
  readonly cards = signal(false);
  readonly treeSelection = signal<WjGridTreeSelection>('descendants');
  readonly open = signal<Readonly<Record<string, boolean>>>({});
  readonly quick = signal('');
  readonly selected = signal<readonly unknown[]>([]);
  api!: WjGridApi<Unit>;
  readonly requests: Request[] = [];
  readonly lazy = signal<WjGridLazyChildren<Unit>>({
    hasMore: (row) => row.hasMore === true,
    load: (row, abortSignal) =>
      new Promise<void>((resolve, reject) =>
        this.requests.push({ row, signal: abortSignal, resolve, reject }),
      ),
  });
  readonly columns = computed<readonly WjGridColumn<Unit>[]>(() => [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, editable: true },
    { id: 'id', header: 'Id', field: 'id', type: 'number' },
  ]);

  /** What an app does with its answer: the rows, and the parent without more. */
  add(rows: readonly Unit[], parent: number): void {
    this.rows.update((all) => [
      ...all.map((row) => (row.id === parent ? { ...row, hasMore: false } : row)),
      ...rows,
    ]);
  }
}

let host: LoadsHost;
let fixture: ComponentFixture<LoadsHost>;
const handleError = vi.fn();

async function setUp(configure: (h: LoadsHost) => void = () => undefined): Promise<void> {
  handleError.mockClear();
  TestBed.configureTestingModule({
    providers: [{ provide: ErrorHandler, useValue: { handleError } }],
  });
  fixture = TestBed.createComponent(LoadsHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

const rowOf = (name: string): HTMLElement =>
  [...gridElement().querySelectorAll<HTMLElement>('.sizer > .row')].find((row) =>
    row.textContent!.includes(name),
  )!;
const names = (): string[] =>
  ['Hospital', 'Ward A', 'Ward B', 'Clinic', 'Bed 1'].filter((name) => rowOf(name));
const labelOf = (name: string): HTMLElement =>
  rowOf(name).querySelector<HTMLElement>('.in-group, .card')!;
const toggleOf = (name: string): HTMLElement | null =>
  rowOf(name).querySelector<HTMLElement>('button.tree-toggle');

async function click(name: string): Promise<void> {
  toggleOf(name)!.click();
  await settle();
}

async function answer(index: number, act: (request: Request) => void): Promise<void> {
  act(host.requests[index]);
  await settle();
}

const done = (request: Request): void => request.resolve();

describe('rows that load when their parent opens (#286, D6)', () => {
  it('asks once, shows them as open, and says how many came', async () => {
    await setUp();
    expect(labelOf('Hospital').getAttribute('aria-expanded')).toBe('false');
    expect(iconIn(toggleOf('Hospital')!)).toBe('chevron-right');
    expect(toggleOf('Clinic')).toBeNull();
    await click('Hospital');
    expect(host.requests.map(({ row }) => row.id)).toEqual([1]);
    expect(host.open()).toEqual({ 1: true });
    expect(toggleOf('Hospital')!.classList).toContain('loading');
    expect(iconIn(toggleOf('Hospital')!)).toBeNull();
    expect(labelOf('Hospital').textContent).toContain('Loading the rows of Hospital');
    host.add(WARDS, 1);
    await settle();
    expect(names()).toEqual(['Hospital', 'Ward A', 'Ward B', 'Clinic']);
    await answer(0, done);
    expect(toggleOf('Hospital')!.classList).not.toContain('loading');
    expect(liveRegionText()).toContain('Hospital open, 2 rows');
  });

  it('opens by the keys, and asks no more while it loads', async () => {
    await setUp();
    findCell(2, 0)!.focus();
    await press('{ArrowRight}');
    expect(host.requests).toHaveLength(1);
    await press('{ArrowLeft}');
    expect(host.open()).toEqual({ 1: false });
    await press('{Enter}');
    expect(host.open()).toEqual({ 1: true });
    expect(host.requests).toHaveLength(1);
    expect(host.requests[0].signal.aborted).toBe(false);
  });

  it('says nothing of a row that was closed meanwhile', async () => {
    await setUp();
    await click('Hospital');
    await click('Hospital');
    expect(liveRegionText()).toContain('Hospital closed');
    host.add(WARDS, 1);
    await answer(0, done);
    expect(liveRegionText()).toContain('Hospital closed');
    expect(names()).toEqual(['Hospital', 'Clinic']);
  });

  it('says that it loads only when that takes long', async () => {
    await setUp();
    await click('Hospital');
    expect(liveRegionText()).not.toContain('Loading');
    await expect.poll(liveRegionText, { timeout: 5000 }).toContain('Loading the rows of Hospital');
    await answer(0, done);
  });

  it('says at once that it still loads when it is opened again meanwhile', async () => {
    await setUp();
    await click('Hospital');
    await click('Hospital');
    await click('Hospital');
    expect(host.requests).toHaveLength(1);
    await expect.poll(liveRegionText, { timeout: 400 }).toContain('Loading the rows of Hospital');
    await answer(0, done);
  });

  it('never loads for `openRows`, `rowsOpenByDefault` or the API, and shows the row closed', async () => {
    await setUp((h) => {
      h.open.set({ 1: true });
      h.rowsOpenByDefault.set(true);
      h.rows.update((rows) => [...rows, ...WARDS]);
    });
    expect(names()).toEqual(['Hospital', 'Clinic']);
    host.api.openAllRows();
    await settle();
    expect(labelOf('Hospital').getAttribute('aria-expanded')).toBe('false');
    expect(host.requests).toHaveLength(0);
  });

  it('stays open after a load with more to come, and loads it when opened again', async () => {
    await setUp();
    await click('Hospital');
    host.rows.update((rows) => [...rows, WARDS[0]]);
    await answer(0, done);
    expect(names()).toEqual(['Hospital', 'Ward A', 'Clinic']);
    await click('Hospital');
    expect(names()).toEqual(['Hospital', 'Clinic']);
    await click('Hospital');
    expect(host.requests).toHaveLength(2);
    expect(names()).toEqual(['Hospital', 'Ward A', 'Clinic']);
  });

  it('has no toggle after a load without rows, until the row changes', async () => {
    await setUp();
    await click('Hospital');
    await answer(0, done);
    expect(liveRegionText()).toContain('Hospital has no rows');
    expect(toggleOf('Hospital')).toBeNull();
    expect(host.open()).toEqual({ 1: false });
    host.rows.update((rows) => [...rows, { id: 3, name: 'Office', parentId: null }]);
    await settle();
    expect(toggleOf('Hospital')).toBeNull();
    host.rows.update(([first, ...others]) => [{ ...first }, ...others]);
    await settle();
    expect(toggleOf('Hospital')).not.toBeNull();
  });

  it('is closed again when a refresh takes what it loaded away', async () => {
    await setUp();
    await click('Hospital');
    host.add(WARDS, 1);
    await answer(0, done);
    host.rows.set([{ ...HOSPITAL }, CLINIC]);
    await settle();
    expect(labelOf('Hospital').getAttribute('aria-expanded')).toBe('false');
    await click('Hospital');
    expect(host.requests).toHaveLength(2);
  });

  it('loads under two rows at once', async () => {
    await setUp((h) => h.rows.set([HOSPITAL, { ...CLINIC, hasMore: true }]));
    await click('Hospital');
    await click('Clinic');
    host.add([{ id: 21, name: 'Bed 1', parentId: 2 }], 2);
    await answer(1, done);
    expect(liveRegionText()).toContain('Clinic open, 1 row');
    expect(toggleOf('Hospital')!.classList).toContain('loading');
    host.add(WARDS, 1);
    await answer(0, done);
    expect(names()).toEqual(['Hospital', 'Ward A', 'Ward B', 'Clinic', 'Bed 1']);
  });

  it('follows the API while it loads', async () => {
    await setUp();
    await click('Hospital');
    host.api.closeAllRows();
    host.add(WARDS, 1);
    await answer(0, done);
    expect(names()).toEqual(['Hospital', 'Clinic']);
    host.api.openAllRows();
    await settle();
    expect(names()).toEqual(['Hospital', 'Ward A', 'Ward B', 'Clinic']);
  });

  it('takes a value that comes at once', async () => {
    await setUp((h) =>
      h.lazy.set({
        hasMore: (row) => row.hasMore === true,
        load: () => ({
          subscribe: (observer) => {
            h.add(WARDS, 1);
            observer.next('done');
            return { unsubscribe: () => undefined };
          },
        }),
      }),
    );
    await click('Hospital');
    expect(names()).toEqual(['Hospital', 'Ward A', 'Ward B', 'Clinic']);
    expect(toggleOf('Hospital')!.classList).not.toContain('loading');
  });

  it('takes the end of a stream without a value as done', async () => {
    await setUp((h) =>
      h.lazy.set({
        hasMore: (row) => row.hasMore === true,
        load: () => ({
          subscribe: (observer) => {
            h.add(WARDS, 1);
            observer.complete();
            return { unsubscribe: () => undefined };
          },
        }),
      }),
    );
    await click('Hospital');
    expect(names()).toEqual(['Hospital', 'Ward A', 'Ward B', 'Clinic']);
    expect(liveRegionText()).toContain('2 rows');
    expect(handleError).not.toHaveBeenCalled();
  });
});

describe('a load that fails (#286, D6)', () => {
  it('closes the row, keeps what came, and asks again when opened', async () => {
    await setUp();
    await click('Hospital');
    host.rows.update((rows) => [...rows, WARDS[0]]);
    const failure = new Error('offline');
    await answer(0, ({ reject }) => reject(failure));
    expect(handleError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(names()).toEqual(['Hospital', 'Clinic']);
    expect(host.open()).toEqual({ 1: false });
    const text = 'Could not load the rows of Hospital';
    expect(liveRegionText()).toContain(text);
    expect(labelOf('Hospital').textContent).toContain(text);
    expect(labelOf('Hospital').dataset['wjGridProblem']).toBe(text);
    expect(labelOf('Hospital').getAttribute('aria-invalid')).toBeNull();
    expect(toggleOf('Hospital')!.classList).toContain('failed');
    expect(iconIn(toggleOf('Hospital')!)).toBeNull();
    await click('Hospital');
    expect(host.requests).toHaveLength(2);
    expect(toggleOf('Hospital')!.classList).not.toContain('failed');
    expect(names()).toEqual(['Hospital', 'Ward A', 'Clinic']);
  });

  it('is over when the app says there is nothing to load', async () => {
    await setUp();
    await click('Hospital');
    await answer(0, ({ reject }) => reject(new Error('offline')));
    host.add(WARDS, 1);
    await settle();
    expect(toggleOf('Hospital')!.classList).not.toContain('failed');
  });

  it('may fail at once', async () => {
    await setUp((h) =>
      h.lazy.set({
        hasMore: (row) => row.hasMore === true,
        load: () => {
          throw new Error('at once');
        },
      }),
    );
    await click('Hospital');
    expect(host.open()).toEqual({ 1: false });
    expect(toggleOf('Hospital')!.classList).toContain('failed');
  });

  it('shows why on a card', async () => {
    await setUp((h) => h.cards.set(true));
    await click('Hospital');
    await answer(0, ({ reject }) => reject(new Error('offline')));
    const note = labelOf('Hospital').querySelector<HTMLElement>('.tree-note')!;
    expect(note.textContent).toBe('Could not load the rows of Hospital');
    expect(note.getBoundingClientRect().width).toBeGreaterThan(50);
  });

  it('gives the focus to the row that closes over it', async () => {
    await setUp();
    await click('Hospital');
    host.rows.update((rows) => [...rows, WARDS[0]]);
    await settle();
    findCell(3, 0)!.focus();
    await settle();
    await answer(0, ({ reject }) => reject(new Error('offline')));
    expect(active()).toBe(labelOf('Hospital'));
  });
});

describe('loads that are given up (#286, D6)', () => {
  it('aborts when the row leaves, and does nothing with a late answer', async () => {
    await setUp();
    await click('Hospital');
    host.rows.set([CLINIC]);
    await settle();
    expect(host.requests[0].signal.aborted).toBe(true);
    await answer(0, ({ reject }) => reject(new Error('late')));
    expect(handleError).not.toHaveBeenCalled();
    host.rows.set([HOSPITAL, CLINIC]);
    await settle();
    expect(labelOf('Hospital').getAttribute('aria-expanded')).toBe('false');
    expect(toggleOf('Hospital')!.classList).not.toContain('loading');
  });

  it('does nothing when the row leaves with the answer', async () => {
    await setUp();
    await click('Hospital');
    host.rows.set([CLINIC]);
    await answer(0, done);
    expect(liveRegionText()).not.toContain('Hospital has no rows');
    expect(names()).toEqual(['Clinic']);
  });

  it('aborts when the grid goes', async () => {
    await setUp();
    await click('Hospital');
    host.isThere.set(false);
    await fixture.whenStable();
    expect(host.requests[0].signal.aborted).toBe(true);
  });
});

describe('loads under a filter (#286, D6)', () => {
  it('keeps a row with matches open, and loads the rest at the first press', async () => {
    await setUp((h) => h.rows.update((rows) => [...rows, WARDS[0]]));
    host.quick.set('ward');
    await settle();
    expect(names()).toEqual(['Hospital', 'Ward A']);
    expect(toggleOf('Hospital')!.getAttribute('aria-label')).toBe('Load the rows of Hospital');
    await click('Hospital');
    expect(host.requests).toHaveLength(1);
    expect(names()).toEqual(['Hospital', 'Ward A']);
    expect(host.open()).toEqual({ 1: true });
    await answer(0, ({ reject }) => reject(new Error('offline')));
    expect(names()).toEqual(['Hospital', 'Ward A']);
    expect(host.open()).toEqual({ 1: false });
  });

  it.each(['{Enter}', '{ArrowRight}'])('loads the rest by %s too', async (key) => {
    await setUp((h) => h.rows.update((rows) => [...rows, WARDS[0]]));
    host.quick.set('ward');
    await settle();
    findCell(2, 0)!.focus();
    await press(key);
    expect(host.requests).toHaveLength(1);
    expect(names()).toEqual(['Hospital', 'Ward A']);
  });

  it('closes such a row by Left, without a load', async () => {
    await setUp((h) => h.rows.update((rows) => [...rows, WARDS[0]]));
    host.quick.set('ward');
    await settle();
    findCell(2, 0)!.focus();
    await press('{ArrowLeft}');
    expect(names()).toEqual(['Hospital']);
    expect(host.requests).toHaveLength(0);
  });

  it('says when none of what came matches', async () => {
    await setUp();
    host.quick.set('hospital');
    await settle();
    await click('Hospital');
    host.add(WARDS, 1);
    await answer(0, done);
    expect(liveRegionText()).toContain('Hospital has 2 rows, none matches the filters');
  });
});

describe('rows that load under a selected one (#286, D9)', () => {
  const bed: Unit = { id: 111, name: 'Bed 1', parentId: 11 };

  it('are selected with it, at every level, in steps too, and nothing is said', async () => {
    await setUp((h) => h.selected.set([1]));
    await click('Hospital');
    host.rows.update((rows) => [...rows, WARDS[0], bed]);
    await settle();
    expect(host.selected()).toEqual([1, 11, 111]);
    host.add([WARDS[1]], 1);
    await answer(0, done);
    expect(host.selected()).toEqual([1, 11, 111, 12]);
    host.rows.update((rows) => [...rows, { id: 13, name: 'Ward C', parentId: 1 }]);
    await settle();
    expect(host.selected()).toEqual([1, 11, 111, 12]);
  });

  it('are selected when the load fails after they came', async () => {
    await setUp((h) => h.selected.set([1]));
    await click('Hospital');
    host.rows.update((rows) => [...rows, WARDS[0]]);
    await answer(0, ({ reject }) => reject(new Error('offline')));
    expect(host.selected()).toEqual([1, 11]);
  });

  it('are selected when the stream adds them and fails at once', async () => {
    await setUp((h) => {
      h.selected.set([1]);
      h.lazy.set({
        hasMore: (row) => row.hasMore === true,
        load: () => {
          h.rows.update((rows) => [...rows, WARDS[0]]);
          throw new Error('at once');
        },
      });
    });
    await click('Hospital');
    expect(host.selected()).toEqual([1, 11]);
  });

  it('are not when the app only moved them there', async () => {
    const office: Unit = { id: 3, name: 'Office', parentId: 2 };
    await setUp((h) => {
      h.rows.set([HOSPITAL, CLINIC, office]);
      h.selected.set([1]);
    });
    await click('Hospital');
    host.rows.set([HOSPITAL, CLINIC, { ...office, parentId: 1 }, WARDS[0]]);
    await answer(0, done);
    expect(host.selected()).toEqual([1, 11]);
  });

  it('are not when it was unselected meanwhile', async () => {
    await setUp((h) => h.selected.set([1]));
    await click('Hospital');
    host.selected.set([]);
    host.add(WARDS, 1);
    await answer(0, done);
    expect(host.selected()).toEqual([]);
  });

  it('are not with `treeSelection="self"`', async () => {
    await setUp((h) => {
      h.selected.set([1]);
      h.treeSelection.set('self');
    });
    await click('Hospital');
    host.add([...WARDS, bed], 1);
    await answer(0, done);
    expect(host.selected()).toEqual([1]);
  });
});
