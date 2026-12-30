import { Component, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { userEvent } from 'vitest/browser';
import {
  WjGrid,
  type WjGridColumn,
  WjGridFind,
  type WjGridSortKey,
  type WjGridState,
} from '@wojciechjablonski/grid-angular';
import {
  active,
  announcement,
  cell,
  elapse,
  fakeDelays,
  gridElement,
  keydown,
  settle,
  useGrid,
} from './testing/grid-dom';
import { iconIn } from './testing/icons';
import { type Person, people } from './testing/people';

/* The control that finds a text, on a real grid (#882, D5, D8 and D13 to D15). */

@Component({
  imports: [WjGrid, WjGridFind],
  template: `
    <form (submit)="submits = submits + 1">
      @if (hasFind()) {
        <wj-grid-find [for]="target() ?? grid" [label]="label()" [(text)]="text" />
      }
    </form>
    @if (hasSecond()) {
      <wj-grid-find class="second" label="Second" [for]="grid" />
    }
    <wj-grid
      #grid
      ariaLabel="People"
      [order]="order()"
      [columns]="columns"
      [rowId]="rowId"
      [rows]="rows()"
      [sort]="sort()"
      [style.height.rem]="20"
      [style.width.rem]="50"
      (stateChange)="changes.push($event)"
    />
  `,
})
class FindingHost {
  submits = 0;
  readonly grid = viewChild.required<WjGrid<Person>>(WjGrid);
  readonly find = viewChild(WjGridFind);
  readonly target = signal<object | undefined>(undefined);
  readonly label = signal<string | undefined>(undefined);
  readonly hasFind = signal(true);
  readonly hasSecond = signal(false);
  readonly text = signal('');
  readonly order = signal<readonly string[]>([]);
  readonly sort = signal<readonly WjGridSortKey[]>([]);
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', rowHeader: true, sortable: true },
    { id: 'city', header: 'City', field: 'city' },
  ];
  readonly rows = signal<readonly Person[]>(people(50));
  readonly rowId = (row: Person): number => row.id;
  readonly changes: WjGridState[] = [];
}

let fixture: ComponentFixture<FindingHost>;
let host: FindingHost;

async function setUp(configure: (h: FindingHost) => void = () => undefined): Promise<void> {
  fixture = TestBed.createComponent(FindingHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

function part<E extends HTMLElement>(selector: string): E | null {
  return (fixture.nativeElement as HTMLElement).querySelector<E>(`wj-grid-find ${selector}`);
}

const field = (): HTMLInputElement => part<HTMLInputElement>('input')!;
const button = (name: string): HTMLButtonElement | null =>
  part<HTMLButtonElement>(`button[aria-label="${name}"]`);
const clearButton = (): HTMLButtonElement | null => button('Clear the text to find');
const previous = (): HTMLButtonElement => button('Previous match')!;
const next = (): HTMLButtonElement => button('Next match')!;
const count = (): string => part('.count')!.textContent!.trim();
const currentCell = (): Element | null =>
  gridElement().querySelector('[data-wj-grid-find~=current]');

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

describe('wj-grid-find, typing (#882, D5, D13)', () => {
  it('counts 300 ms after the last key, says so, and moves nothing', async () => {
    await setUp();
    await goInto();
    write('p');
    await elapse(200);
    write('P4');
    await elapse(200);
    expect(host.text()).toBe('');
    expect(count()).toBe('');
    await elapse(100);
    expect(host.text()).toBe('P4');
    expect(count()).toBe('11 matches');
    await elapse(300);
    expect(announcement()).toBe('11 matches');
    expect(active()).toBe(field());
    expect(gridElement().scrollTop).toBe(0);
    expect(currentCell()).toBeNull();
    expect(host.changes).toEqual([]);
  });

  it('says that nothing is found, and again on Enter', async () => {
    await setUp();
    await goInto();
    write('nobody');
    await elapse(300);
    await elapse(300);
    expect(count()).toBe('No matches');
    expect(announcement()).toBe('No matches');
    keydown({ key: 'Enter' });
    await elapse();
    expect(announcement()).toBe('No matches');
  });

  it('says nothing for a space that changes no match', async () => {
    await setUp((h) => h.text.set('P4'));
    await goInto();
    write('P4 ');
    await elapse(300);
    await elapse(300);
    expect(host.text()).toBe('P4 ');
    expect(announcement()).toBe('');
  });

  it('has a button that empties the field, applied or not', async () => {
    await setUp((h) => h.text.set('P4'));
    expect(field().value).toBe('P4');
    expect(iconIn(clearButton()!)).toBe('close');
    await userEvent.click(clearButton()!);
    fakeDelays();
    await settle();
    expect([host.text(), field().value, count()]).toEqual(['', '', '']);
    expect(clearButton()).toBeNull();
    expect(active()).toBe(field());

    write('zz');
    await settle();
    clearButton()!.click();
    await elapse();
    expect(host.text()).toBe('');
  });

  it('gives way to a text of the app, at once and silently', async () => {
    await setUp();
    await goInto();
    write('P41');
    host.text.set('P2');
    await settle();
    expect(field().value).toBe('P2');
    expect(count()).toBe('11 matches');
    await elapse();
    expect(host.text()).toBe('P2');
    expect(announcement()).toBe('');
    expect(currentCell()).toBeNull();
  });

  it('writes nothing after it is destroyed', async () => {
    await setUp();
    await goInto();
    write('P4');
    host.hasFind.set(false);
    await elapse();
    expect(host.text()).toBe('');
  });
});

describe('wj-grid-find, going (#882, D8, D13, D15)', () => {
  it('goes on with Enter and back with Shift+Enter, with the focus in the field', async () => {
    await setUp();
    await goInto();
    write('P4');
    const enter = keydown({ key: 'Enter' });
    await elapse();
    expect(enter.defaultPrevented).toBe(true);
    expect(host.text()).toBe('P4');
    expect(count()).toBe('1 of 11');
    expect(announcement()).toBe('1 of 11: Name: P4');
    keydown({ key: 'Enter' });
    await elapse();
    expect(count()).toBe('2 of 11');
    expect(currentCell()!.textContent!.trim()).toBe('P40');
    keydown({ key: 'Enter', shiftKey: true });
    keydown({ key: 'Enter', shiftKey: true });
    await elapse();
    expect(count()).toBe('11 of 11');
    expect(active()).toBe(field());
    expect(host.submits).toBe(0);
    expect(field().form).toBeNull();
  });

  it('leaves Enter to an input method that composes', async () => {
    await setUp();
    await goInto();
    write('P4');
    expect(keydown({ key: 'Enter', isComposing: true }).defaultPrevented).toBe(false);
    expect(keydown({ key: 'Enter', keyCode: 229 }).defaultPrevented).toBe(false);
    expect(host.text()).toBe('');
  });

  it('goes with the buttons, which first apply what is typed', async () => {
    await setUp();
    expect([iconIn(previous()), iconIn(next())]).toEqual(['chevron-up', 'chevron-down']);
    await goInto();
    expect(next().getAttribute('aria-disabled')).toBe('true');
    write('P4');
    await settle();
    expect(next().getAttribute('aria-disabled')).toBe('false');
    next().click();
    await elapse();
    expect(count()).toBe('1 of 11');
    previous().click();
    await elapse();
    expect(count()).toBe('11 of 11');
  });

  it('keeps the buttons in the Tab order without matches, and they do nothing', async () => {
    await setUp((h) => h.text.set('nobody'));
    expect(previous().getAttribute('aria-disabled')).toBe('true');
    expect(previous().disabled).toBe(false);
    next().click();
    await settle();
    expect(count()).toBe('No matches');
    expect(gridElement().scrollTop).toBe(0);
  });
});

describe('wj-grid-find, a grid that changes under it (#882, D8)', () => {
  /** Finds "P4" and goes to its second match, P40. */
  async function goToP40(): Promise<void> {
    await setUp((h) => h.text.set('P4'));
    next().click();
    next().click();
    await settle();
    expect(count()).toBe('2 of 11');
  }

  it('keeps the current match with a sort', async () => {
    await goToP40();
    host.sort.set([{ columnId: 'name', direction: 'desc' }]);
    await settle();
    expect(count()).toBe('10 of 11');
  });

  it('keeps it when the row is replaced, and drops it when the row goes', async () => {
    await goToP40();
    host.rows.update((rows) => rows.map((row) => ({ ...row })));
    await settle();
    expect(count()).toBe('2 of 11');
    host.rows.update((rows) => rows.filter((row) => row.name !== 'P40'));
    await settle();
    expect(count()).toBe('10 matches');
  });

  it('keeps the matches when the columns are moved', async () => {
    await goToP40();
    host.order.set(['city', 'name']);
    await settle();
    expect(count()).toBe('2 of 11');
    expect(currentCell()!.textContent!.trim()).toBe('P40');
  });
});

describe('wj-grid-find, its grid (#882, D13, D14)', () => {
  it('has a label, which the app may change, and a method that gives it the focus', async () => {
    await setUp();
    expect(field().labels![0].textContent!.trim()).toBe('Find');
    host.label.set('Find a person');
    await settle();
    expect(field().labels![0].textContent!.trim()).toBe('Find a person');
    host.find()!.focus();
    expect(active()).toBe(field());
  });

  it('draws nothing for what is not a grid, and is back with its text', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.text.set('P4'));
    host.target.set({});
    await settle();
    expect(part('input')).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    host.target.set(undefined);
    await settle();
    expect(field().value).toBe('P4');
    expect(count()).toBe('11 matches');
    warn.mockRestore();
  });

  it('is one for each grid: a second one draws nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.hasSecond.set(true));
    expect(document.querySelectorAll('wj-grid-find input')).toHaveLength(1);
    expect(document.querySelector('.second')!.textContent).toBe('');
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('outlives its grid', async () => {
    await setUp();
    const other = TestBed.createComponent(FindingHost);
    other.componentInstance.hasFind.set(false);
    await other.whenStable();
    host.target.set(other.componentInstance.grid());
    host.text.set('P4');
    await settle();
    expect(CSS.highlights.get('wj-grid-find')!.size).toBeGreaterThan(0);
    other.destroy();
    await settle();
    expect(part('input')).toBeNull();
    expect(CSS.highlights.get('wj-grid-find')).toBeUndefined();
  });

  it('shows a value of another cell of the row as current', async () => {
    await setUp((h) => h.rows.set([{ ...people(1)[0], city: 'Zurich' }]));
    host.text.set('zurich');
    await settle();
    next().click();
    await settle();
    expect(currentCell()).toBe(cell(2, 1));
  });
});
