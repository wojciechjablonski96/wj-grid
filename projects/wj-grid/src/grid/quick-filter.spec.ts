import { Component, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridColumn,
  WjGridPaginator,
  WjGridQuickFilter,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  elapse,
  fakeDelays,
  gridElement,
  keydown,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';
import { iconIn } from './testing/icons';

/* The quick filter's control and the row filter on a real grid (#274, D5 and D8 to D10). */

@Component({
  imports: [WjGrid, WjGridPaginator, WjGridQuickFilter],
  template: `
    <output>{{ grid.filteredRowCount() }}</output>
    <form (submit)="submits = submits + 1">
      <wj-grid-quick-filter [for]="target() ?? grid" [label]="label()" />
    </form>
    <wj-grid
      #grid
      ariaLabel="People"
      [style.height.rem]="30"
      [style.width.rem]="50"
      [columns]="columns"
      [rows]="rows"
      [rowId]="rowId"
      [rowFilter]="rowFilter"
      [(quickFilter)]="search"
      (quickFilterChange)="onSearch?.($event)"
      (stateChange)="changes.push($event)"
    />
    <wj-grid-paginator [for]="grid" [pageSize]="5" [(pageIndex)]="pageIndex" />
  `,
})
class SearchHost {
  submits = 0;
  readonly grid = viewChild.required<WjGrid<Person>>(WjGrid);
  readonly target = signal<object | undefined>(undefined);
  readonly label = signal<string | undefined>(undefined);
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name' },
    { id: 'city', header: 'City', field: 'city' },
  ];
  readonly rows = people(50);
  readonly rowId = (row: Person): number => row.id;
  readonly leastId = signal(0);
  readonly rowFilter = (row: Person): boolean => row.id >= this.leastId();
  readonly search = signal('');
  readonly pageIndex = signal(0);
  readonly changes: WjGridState[] = [];
  /** What the app does with a text the user wrote, after the binding. */
  onSearch?: (text: string) => void;
}

let fixture: ComponentFixture<SearchHost>;
let host: SearchHost;

async function setUp(configure: (h: SearchHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(SearchHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

function part<E extends HTMLElement>(selector: string): E | null {
  return (fixture.nativeElement as HTMLElement).querySelector<E>(
    `wj-grid-quick-filter ${selector}`,
  );
}

const field = (): HTMLInputElement => part<HTMLInputElement>('input')!;
const clearButton = (): HTMLButtonElement | null => part<HTMLButtonElement>('button');
const shownCount = (): number => Number(fixture.nativeElement.querySelector('output').textContent);

/** Focuses the field, with timers under the spec's control from here on. */
async function goInto(): Promise<void> {
  await userEvent.click(field());
  await settle();
  fakeDelays();
}

/** Writes a value as typing does, with one `input` event. */
function write(text: string): void {
  field().value = text;
  field().dispatchEvent(new Event('input', { bubbles: true }));
}

describe('wj-grid-quick-filter (#274, D8)', () => {
  it('searches 300 ms after the last key: one state, the first page, the rows read out', async () => {
    await setUp((h) => h.pageIndex.set(3));
    await goInto();
    write('p');
    await elapse(200);
    write('P4');
    await elapse(200);
    expect(host.search()).toBe('');
    await elapse(100);
    expect(host.search()).toBe('P4');
    expect(shownCount()).toBe(11);
    expect(host.changes.map((state) => state.quickFilter)).toEqual(['P4']);
    expect(host.pageIndex()).toBe(0);
    await elapse(300);
    expect(announcement()).toBe('11 of 50 rows');
    expect(active()).toBe(field());
  });

  it('applies at once on Enter, without submitting the form of the app', async () => {
    await setUp();
    await goInto();
    write('P4');
    expect(keydown({ key: 'Enter', isComposing: true }).defaultPrevented).toBe(false);
    expect(keydown({ key: 'Enter', keyCode: 229 }).defaultPrevented).toBe(false);
    expect(host.search()).toBe('');
    keydown({ key: 'Enter' });
    expect(host.search()).toBe('P4');
    await elapse();
    expect(host.changes).toHaveLength(1);
    expect(host.submits).toBe(0);
    expect(field().form).toBeNull();
  });

  it('keeps a space added in the state, with nothing read out and the same page', async () => {
    await setUp((h) => h.search.set('P'));
    await goInto();
    host.pageIndex.set(2);
    write('P ');
    await elapse();
    await elapse();
    expect(host.changes.map((state) => state.quickFilter)).toEqual(['P ']);
    expect(host.pageIndex()).toBe(2);
    expect(announcement()).toBe('');
  });

  it('has a button that empties the field, applied or not', async () => {
    await setUp((h) => h.search.set('P4'));
    expect(field().value).toBe('P4');
    expect(clearButton()!.getAttribute('aria-label')).toBe('Clear the search');
    expect(iconIn(clearButton()!)).toBe('close');
    await userEvent.click(clearButton()!);
    fakeDelays();
    await settle();
    expect(host.search()).toBe('');
    expect(field().value).toBe('');
    expect(clearButton()).toBeNull();
    expect(active()).toBe(field());

    write('zz');
    await settle();
    clearButton()!.click();
    await elapse();
    expect(host.search()).toBe('');
    expect(host.changes).toHaveLength(1);
  });

  it('reads out that the search went', async () => {
    await setUp((h) => h.search.set('P4'));
    await goInto();
    write('');
    await elapse(300);
    await elapse(300);
    expect(announcement()).toBe('Search removed. 50 rows');
  });

  it('gives way to a text from elsewhere, silently, and not to its own', async () => {
    await setUp();
    await goInto();
    write('P4');
    await elapse(300);
    write('P41');
    host.search.set('P2');
    await settle();
    expect(field().value).toBe('P2');
    await elapse();
    expect(host.search()).toBe('P2');
    expect(host.changes).toHaveLength(1);
  });

  it('shows the text the app makes of the one typed', async () => {
    await setUp((h) => {
      h.onSearch = (text) => h.search.set(text.slice(0, 2));
    });
    await goInto();
    write('P41');
    await elapse(300);
    expect(host.search()).toBe('P4');
    expect(field().value).toBe('P4');
    expect(shownCount()).toBe(11);
  });

  it('keeps focus and what is typed with no row left', async () => {
    await setUp();
    await goInto();
    write('nobody');
    await elapse(300);
    expect(shownCount()).toBe(0);
    expect(active()).toBe(field());
    expect(gridElement().textContent).not.toContain('P1');
  });

  it('drops what is pending when it turns to another grid, whose text it shows', async () => {
    await setUp();
    const other = TestBed.createComponent(SearchHost);
    await other.whenStable();
    // Not a click: user-event finds two such fields on the page.
    field().focus();
    fakeDelays();
    write('P4');
    host.target.set(other.componentInstance.grid());
    await elapse();
    expect(host.search()).toBe('');
    expect(other.componentInstance.search()).toBe('');
    expect(field().value).toBe('');
    write('P2');
    await elapse(300);
    expect(other.componentInstance.search()).toBe('P2');
    expect(host.search()).toBe('');
  });

  it('shows the text again when it is drawn again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.search.set('P4'));
    host.target.set({});
    await settle();
    host.target.set(undefined);
    await settle();
    expect(field().value).toBe('P4');
    expect(clearButton()).not.toBeNull();
    warn.mockRestore();
  });

  it('writes nothing after it is destroyed', async () => {
    await setUp();
    await goInto();
    write('P4');
    fixture.destroy();
    vi.advanceTimersByTime(1000);
    expect(host.search()).toBe('');
  });

  it('is labelled, and draws nothing for what is not a grid', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp();
    expect(field().labels![0].textContent!.trim()).toBe('Search');
    host.label.set('Search the people');
    await settle();
    expect(field().labels![0].textContent!.trim()).toBe('Search the people');
    host.target.set({});
    await settle();
    expect(part('input')).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('rowFilter (#274, D5)', () => {
  it('runs again when a signal it reads changes, with nothing read out and no state', async () => {
    await setUp();
    expect(shownCount()).toBe(50);
    fakeDelays();
    host.leastId.set(45);
    await elapse();
    expect(shownCount()).toBe(people(50).filter((row) => row.id >= 45).length);
    expect(announcement()).toBe('');
    expect(host.changes).toEqual([]);
  });
});
