import { Component, linkedSignal, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  WJ_GRID_IT,
  WjGrid,
  type WjGridColumn,
  type WjGridColumnGroup,
  type WjGridFilters,
  WjGridIntl,
  WjGridSidePanel,
} from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import {
  active,
  announcement,
  elapse,
  fakeDelays,
  headers,
  inMoveMode,
  press,
  settle,
  useGrid,
} from './testing/grid-dom';
import { type Person, people } from './testing/people';
import { iconIn } from './testing/icons';

/* The side panel next to a grid (#292): its columns and its filters. */

const COLUMNS: readonly WjGridColumn<Person>[] = [
  { id: 'name', header: 'Name', field: 'name', rowHeader: true, filterable: true },
  { id: 'age', header: 'Age', field: 'age', type: 'number', filterable: true, hideable: true },
  { id: 'city', header: 'City', field: 'city', hideable: true },
];
const TEXT_ONLY = COLUMNS.map((column) => ({ ...column, filterable: false, hideable: false }));
const OVER_THREE: WjGridFilters = { age: { conditions: [{ operator: 'greaterThan', value: 3 }] } };

@Component({
  imports: [WjGrid, WjGridSidePanel],
  template: `
    @if (hasGrid()) {
      <div
        [style.visibility]="isGridSeen() ? null : 'hidden'"
        [style.display]="isGridShown() ? null : 'none'"
      >
        <wj-grid
          #grid
          ariaLabel="People"
          style="width: 40rem"
          [cardBelow]="cards() ? 60 : undefined"
          [columnGroups]="groups()"
          [columns]="columns()"
          [reorderColumns]="moves()"
          [rows]="rows"
          [rowId]="rowId"
          [(filters)]="filters"
          [(visibility)]="visibility"
        />
      </div>
    }
    <wj-grid #second ariaLabel="Others" [columns]="others" [rows]="rows" [rowId]="rowId" />
    @if (hasPanel()) {
      <wj-grid-side-panel
        class="first-panel"
        [for]="{ grid: grid(), second: second, none: notGrid }[target()] ?? notGrid"
        [label]="label()"
      />
    }
    @if (hasTwoPanels()) {
      <wj-grid-side-panel class="second-panel" [for]="grid()!" />
    }
    <button type="button" id="outside">Outside</button>
  `,
})
class PanelHost {
  readonly columns = signal(COLUMNS);
  readonly others: readonly WjGridColumn<Person>[] = [
    { id: 'id', header: 'Number', field: 'id', filterable: true },
  ];
  readonly rows = people(8);
  readonly rowId = (row: Person): number => row.id;
  readonly moves = signal(true);
  readonly filters = signal<WjGridFilters>({});
  readonly visibility = signal<Readonly<Record<string, boolean>>>({});
  readonly cards = signal(false);
  readonly groups = signal<readonly WjGridColumnGroup[]>([]);
  readonly hasGrid = signal(true);
  readonly isGridSeen = signal(true);
  readonly isGridShown = signal(true);
  private readonly shown = viewChild<WjGrid<Person>>('grid');
  /** The first grid, kept after it went as an app might. */
  readonly grid = linkedSignal<WjGrid<Person> | undefined, WjGrid<Person> | undefined>({
    source: () => this.shown(),
    computation: (grid, previous) => grid ?? previous?.value,
  });
  readonly hasPanel = signal(true);
  readonly hasTwoPanels = signal(false);
  readonly target = signal<'grid' | 'second' | 'none'>('grid');
  readonly notGrid = {};
  readonly label = signal<string | undefined>(undefined);
}

let fixture: ComponentFixture<PanelHost>;
let host: PanelHost;

async function setUp(configure: (h: PanelHost) => void = () => undefined): Promise<void> {
  fakeDelays();
  fixture = TestBed.createComponent(PanelHost);
  useGrid(fixture);
  host = fixture.componentInstance;
  configure(host);
  await settle();
}

function panel(which: 'first' | 'second' = 'first'): HTMLElement {
  return fixture.nativeElement.querySelector(`.${which}-panel`);
}

const said = (which?: 'first' | 'second'): string =>
  panel(which).querySelector('[aria-live]')!.textContent.trim();

const titles = (): string[] => [...panel().querySelectorAll('h2')].map((h) => h.textContent.trim());

/** The buttons of the filters, as they are read. */
const filterTexts = (): string[] =>
  [...panel().querySelectorAll('[data-filter]')].map((button) =>
    button.textContent.replaceAll(/\s+/g, ' ').trim(),
  );

function button(name: string): HTMLButtonElement {
  return [...panel().querySelectorAll('button')].find(
    (one) => (one.getAttribute('aria-label') ?? one.textContent).trim() === name,
  )!;
}

function box(columnId: string): HTMLInputElement {
  return panel().querySelector(`[data-row="${columnId}"] input`)!;
}

const openButton = (columnId: string): HTMLElement =>
  panel().querySelector(`[data-filter="${columnId}"]`)!;

const dialog = (): HTMLDialogElement | null => document.querySelector('dialog[open]');

describe('the parts of the side panel', () => {
  it('are those the grid has', async () => {
    await setUp();
    expect(titles()).toEqual(['Columns', 'Filters']);
    host.moves.set(false);
    host.columns.set(COLUMNS.map((column) => ({ ...column, hideable: false })));
    await settle();
    expect(titles()).toEqual(['Filters']);
    host.columns.set(TEXT_ONLY);
    await settle();
    expect(panel().querySelector('[role=group]')).toBeNull();
    host.moves.set(true);
    await settle();
    expect(titles()).toEqual(['Columns']);
  });

  it('have names, and the panel one the app may change', async () => {
    await setUp();
    const named = [...panel().querySelectorAll('[role=group]')].map(
      (group) =>
        group.getAttribute('aria-label') ??
        document.getElementById(group.getAttribute('aria-labelledby')!)!.textContent.trim(),
    );
    expect(named).toEqual(['Columns and filters', 'Columns', 'Filters']);
    host.label.set('Of the people');
    await settle();
    expect(panel().querySelector('[role=group]')!.getAttribute('aria-label')).toBe('Of the people');
  });

  it('speak the language of the grid', async () => {
    await setUp((h) => h.filters.set(OVER_THREE));
    TestBed.inject(WjGridIntl).use(WJ_GRID_IT);
    await settle();
    expect(titles()).toEqual(['Colonne', 'Filtri']);
    expect(button('Rimuovi il filtro di Age')).toBeDefined();
  });

  it('are of another grid when the app says so', async () => {
    await setUp();
    host.target.set('second');
    await settle();
    expect(filterTexts()).toEqual(['Number No filter']);
  });

  it('are not there for what is no grid, with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h.target.set('none'));
    expect(panel().children).toHaveLength(0);
    expect(panel().getBoundingClientRect().width).toBe(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('wj-grid-side-panel'));
    warn.mockRestore();
  });
});

describe('the columns in the side panel', () => {
  it('are hidden and shown by keyboard, and it says so', async () => {
    await setUp();
    box('city').focus();
    await press(' ');
    expect(headers()).toEqual(['Name', 'Age']);
    await elapse();
    expect(said()).toContain('City');
    expect(announcement()).toBe('');
    expect(active()).toBe(box('city'));
    await press(' ');
    expect(headers()).toEqual(['Name', 'Age', 'City']);
  });

  it('move, and the button keeps the focus', async () => {
    await setUp();
    const up = (): HTMLElement => panel().querySelector('[data-row="city"] [data-move="up"]')!;
    up().focus();
    await press('{Enter}');
    expect(headers()).toEqual(['Name', 'City', 'Age']);
    expect(active()).toBe(up());
    await elapse();
    expect(said()).toContain('City');
  });

  it('have the icons of the grid', async () => {
    await setUp((h) => h.filters.set(OVER_THREE));
    const iconOf = (selector: string): string | null => iconIn(panel().querySelector(selector)!);
    expect(iconOf('[data-row="city"] [data-move="up"]')).toBe('chevron-up');
    expect(iconOf('[data-row="city"] [data-move="down"]')).toBe('chevron-down');
    expect(iconOf('[data-row="city"] .handle')).toBe('grip');
    expect(iconIn(button('Remove the filter of Age'))).toBe('close');
  });

  it('go back to the declared ones', async () => {
    await setUp();
    const reset = button('Reset columns');
    expect(reset.getAttribute('aria-disabled')).toBe('true');
    host.visibility.set({ city: false });
    await settle();
    reset.focus();
    await press('{Enter}');
    expect(headers()).toEqual(['Name', 'Age', 'City']);
    expect(active()).toBe(reset);
    await elapse();
    expect(said()).not.toBe('');
  });

  it('are hidden and moved by their group, and the button keeps the focus', async () => {
    const [name, age, city] = COLUMNS;
    await setUp((h) => {
      h.groups.set([{ id: 'about', header: 'About' }]);
      h.columns.set([name, { ...age, columnGroup: 'about' }, { ...city, columnGroup: 'about' }]);
    });
    const group = (): HTMLElement => panel().querySelector('[data-group-id="about"] > .group-row')!;
    const up = (): HTMLElement => group().querySelector('[data-move="up"]')!;
    up().focus();
    await press('{Enter}');
    expect(headers()).toEqual(['About', 'Age', 'City', 'Name']);
    expect(active()).toBe(up());
    group().querySelector<HTMLElement>('input')!.click();
    await settle();
    expect(headers()).toEqual(['Name']);
  });

  it('give the focus to what is pressed, where the browser does not', async () => {
    await setUp();
    document.getElementById('outside')!.focus();
    // `click()` moves no focus, as a press in Safari.
    box('city').click();
    expect(active()).toBe(box('city'));
    await settle();
    await elapse();
    expect(said()).toContain('City');
  });

  it('end the move mode of the grid first', async () => {
    await setUp();
    const grid = fixture.nativeElement.querySelector('wj-grid') as HTMLElement;
    grid.querySelector<HTMLElement>('[role=columnheader]')!.focus();
    await press('{Shift>}{F10}{/Shift}');
    const move = [...grid.querySelectorAll<HTMLElement>('[role=menuitem]')].find((item) =>
      item.textContent.includes('Move'),
    )!;
    move.click();
    await settle();
    expect(inMoveMode()).toBe(true);
    box('city').click();
    await settle();
    expect(inMoveMode()).toBe(false);
    expect(headers()).toEqual(['Name', 'Age']);
  });
});

describe('the filters in the side panel', () => {
  it('are in words, in the order of the columns, hidden ones too', async () => {
    await setUp((h) => {
      h.filters.set(OVER_THREE);
      h.visibility.set({ age: false });
    });
    expect(filterTexts()).toEqual(['Name No filter', expect.stringMatching(/^Age .*3/)]);
    panel().querySelector<HTMLElement>('[data-row="age"] [data-move="up"]')!.click();
    await settle();
    expect(filterTexts()[1]).toBe('Name No filter');
  });

  it('open the dialog of their column, and get the focus back', async () => {
    await setUp();
    openButton('age').focus();
    await press('{Enter}');
    expect(dialog()!.textContent).toContain('Age');
    await press('{Escape}');
    expect(dialog()).toBeNull();
    expect(active()).toBe(openButton('age'));
  });

  it('go one by one, and the focus stays on their column', async () => {
    await setUp((h) => h.filters.set(OVER_THREE));
    button('Remove the filter of Age').focus();
    await press('{Enter}');
    expect(host.filters()).toEqual({});
    expect(active()).toBe(openButton('age'));
    await elapse();
    expect(said()).toContain('8 rows');
    expect(announcement()).toBe('');
  });

  it('go all together, and the focus is on the first', async () => {
    await setUp();
    expect(button('Clear all filters')).toBeUndefined();
    host.filters.set(OVER_THREE);
    await settle();
    button('Clear all filters').focus();
    await press('{Enter}');
    expect(host.filters()).toEqual({});
    expect(active()).toBe(openButton('name'));
    expect(button('Clear all filters')).toBeUndefined();
  });

  it('open next to cards too', async () => {
    await setUp((h) => h.cards.set(true));
    openButton('age').focus();
    await press('{Enter}');
    expect(dialog()).not.toBeNull();
    await press('{Escape}');
    expect(active()).toBe(openButton('age'));
  });

  it.each(['isGridShown', 'isGridSeen'] as const)('do not open without %s', async (how) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await setUp((h) => h[how].set(false));
    openButton('age').click();
    await settle();
    expect(dialog()).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('only while the grid is shown'));
    warn.mockRestore();
  });
});

describe('what is said next to a side panel', () => {
  it('is said by the grid while the focus is elsewhere', async () => {
    await setUp((h) => h.filters.set(OVER_THREE));
    document.getElementById('outside')!.focus();
    panel().querySelector<HTMLElement>('[data-row="city"] input')!.click();
    document.getElementById('outside')!.focus();
    await settle();
    await elapse();
    expect(said()).toBe('');
    expect(announcement()).toContain('City');
  });

  it('is said once, in the panel that has the focus', async () => {
    await setUp((h) => h.hasTwoPanels.set(true));
    const second = panel('second').querySelector<HTMLElement>('[data-row="city"] input')!;
    second.focus();
    await press(' ');
    await elapse();
    expect(said('second')).toContain('City');
    expect(said()).toBe('');
    expect(announcement()).toBe('');
  });

  it('is said by the dialog over it, with ids of its own', async () => {
    await setUp();
    const grid = host.grid() as unknown as {
      chooser: { openChooser(to: { element: HTMLElement }): void };
    };
    grid.chooser.openChooser({ element: box('city') });
    await settle();
    const ids = [...document.querySelectorAll('[id]')].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    dialog()!.querySelector<HTMLElement>('[data-row="city"] input')!.click();
    await settle();
    await elapse();
    expect(dialog()!.querySelector('[aria-live]')!.textContent).toContain('City');
    expect(said()).toBe('');
    expect(announcement()).toBe('');
  });

  it('is said by the grid again once the panel is gone', async () => {
    await setUp();
    box('city').focus();
    await press(' ');
    host.hasPanel.set(false);
    await settle();
    await elapse();
    expect(announcement()).toContain('City');
  });
});

describe('a grid that goes away', () => {
  it('is written no more by its side panel', async () => {
    await setUp((h) => h.filters.set(OVER_THREE));
    host.hasGrid.set(false);
    await settle();
    box('city').click();
    button('Remove the filter of Age').click();
    openButton('name').click();
    await settle();
    expect(host.visibility()).toEqual({});
    expect(host.filters()).toEqual(OVER_THREE);
    expect(dialog()).toBeNull();
  });
});

describe('the look of the side panel', () => {
  it('stays in a narrow page, also with large text', async () => {
    await setUp();
    const root = document.documentElement;
    onTestFinished(() => void root.style.removeProperty('font-size'));
    root.style.fontSize = '32px';
    const frame = document.createElement('div');
    frame.style.inlineSize = '320px';
    panel().replaceWith(frame);
    const element = fixture.debugElement.query((one) => one.name === 'wj-grid-side-panel');
    frame.append(element.nativeElement);
    expect(element.nativeElement.getBoundingClientRect().width).toBeLessThanOrEqual(320);
    expect(element.nativeElement.scrollWidth).toBeLessThanOrEqual(
      element.nativeElement.clientWidth,
    );
  });

  it('opens a filter with the mouse too', async () => {
    await setUp();
    await userEvent.click(openButton('name'));
    await settle();
    expect(dialog()).not.toBeNull();
    await press('{Escape}');
  });
});
