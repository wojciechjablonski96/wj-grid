import { WJ_GRID_PIVOT_IT, type WjGridPivot } from '@wojciechjablonski/grid-angular';
import { userEvent } from 'vitest/browser';
import { active, press, settle } from './testing/grid-dom';
import { BY_YEAR, type PivotHost, pivotTable, showPivot } from './testing/pivot-host';

/* The panel of `wj-grid-pivot` (#888, D17): what people put in a pivot, and what is said and focused. */

let host: PivotHost;
let root: HTMLElement;

async function setUp(configure?: (h: PivotHost) => void): Promise<void> {
  const shown = await showPivot(configure);
  host = shown.host;
  root = shown.fixture.nativeElement;
  host.states.length = 0;
}

type ListName = 'Rows' | 'Columns' | 'Values';

const panel = (): HTMLElement => root.querySelector('wj-grid-pivot')!;
const toggle = (): HTMLInputElement => panel().querySelector('[role=switch]')!;
const said = (): string => panel().querySelector('[aria-live]')!.textContent.trim();

function listOf(name: ListName): HTMLElement {
  return [...panel().querySelectorAll<HTMLElement>('[role=group]')].find(
    (group) => group.querySelector('h3')!.textContent.trim() === name,
  )!;
}

/** The texts of the fields of a list, a value with the total that is chosen. */
const fields = (name: ListName): readonly string[] =>
  [...listOf(name).querySelectorAll('li')].map((item) => {
    const total = item.querySelector('select')?.selectedOptions[0].textContent.trim();
    const header = item.querySelector('.name')!.textContent.trim();
    return total ? `${header}: ${total}` : header;
  });

/** The `<select>` of the fields to add. */
const offered = (name: ListName): HTMLSelectElement =>
  [...listOf(name).querySelectorAll('select')].at(-1)!;
const offers = (name: ListName): readonly string[] =>
  [...offered(name).options].map((option) => option.textContent.trim());

function button(name: string): HTMLButtonElement {
  return [...panel().querySelectorAll('button')].find(
    (one) => (one.getAttribute('aria-label') ?? one.textContent).trim() === name,
  )!;
}

async function click(target: Element): Promise<void> {
  await userEvent.click(target);
  await settle();
}

async function choose(select: HTMLSelectElement, option: string): Promise<void> {
  await userEvent.selectOptions(select, option);
  await settle();
}

const BOTH: WjGridPivot = {
  columns: ['year', 'quarter'],
  values: [{ columnId: 'hours' }, { columnId: 'hours', aggregate: 'max' }],
};

describe('the switch of a pivot', () => {
  it('turns the pivot on, with the groups there are', async () => {
    await setUp((h) => h.pivot.set(null));
    expect(toggle().checked).toBe(false);
    expect(panel().querySelectorAll('[role=group]')).toHaveLength(0);

    await click(toggle());
    expect(host.pivot()).toEqual({ columns: [], values: [] });
    expect(pivotTable()).toEqual(['A (3) | 3', 'B (3) | 3', 'C (1) | 1', 'Total | 7']);
    expect(said()).toBe('1 column');
    expect(host.states).toHaveLength(1);
  });

  it('brings back what it turned off', async () => {
    await setUp();
    toggle().focus();

    await press(' ');
    expect(host.pivot()).toBeNull();
    await press(' ');
    expect(host.pivot()).toEqual(BY_YEAR);
    expect(active()).toBe(toggle());
    expect(said()).toBe('3 columns');
  });

  it('forgets it when the app writes a pivot', async () => {
    await setUp();
    await click(toggle());
    host.pivot.set(BOTH);
    await settle();
    host.pivot.set(null);
    await settle();

    await click(toggle());
    expect(host.pivot()).toEqual({ columns: [], values: [] });
  });

  it('is named by the title, which a click turns it on by', async () => {
    await setUp((h) => h.pivot.set(null));
    const section = panel().querySelector('section')!;
    const title = panel().querySelector('h2')!;

    expect(section.getAttribute('aria-labelledby')).toBe(title.id);
    expect(toggle().labels![0].textContent.trim()).toBe('Pivot');
    await click(title.querySelector('label')!);
    expect(host.pivot()).not.toBeNull();
  });
});

describe('the lists of a pivot', () => {
  it('have the fields of the models and those to add', async () => {
    await setUp((h) => h.pivot.set(BOTH));

    expect(fields('Rows')).toEqual(['Ward']);
    expect(fields('Columns')).toEqual(['Year', 'Quarter']);
    expect(fields('Values')).toEqual(['Hours: Sum', 'Hours: Maximum']);
    expect(offers('Rows')).toEqual(['Role']);
    expect(offers('Columns')).toEqual(['Role']);
    expect(offers('Values')).toEqual(['Hours']);
  });

  it('say so when they have none', async () => {
    await setUp((h) => {
      h.groupBy.set([]);
      h.pivot.set({ columns: [], values: [] });
    });

    expect(listOf('Rows').textContent).toContain('No field: one row with the totals');
    expect(listOf('Columns').textContent).toContain('No field: only the totals');
    expect(listOf('Values').textContent).toContain('No value: how many rows there are');
    expect(panel().querySelectorAll('ul')).toHaveLength(0);
  });

  it('add a field, and offer the next one', async () => {
    await setUp();

    await choose(offered('Rows'), 'Quarter');
    await click(button('Add to Rows'));
    expect(host.grid().groupBy()).toEqual(['ward', 'quarter']);
    expect(fields('Rows')).toEqual(['Ward', 'Quarter']);
    expect(offers('Columns')).toEqual(['Role']);
    expect(active()).toBe(offered('Rows'));
    expect(said()).toBe('Quarter added to Rows. 3 columns');
    expect(host.states).toHaveLength(1);
  });

  it('add with the keys', async () => {
    await setUp();
    offered('Columns').focus();

    await press('{Tab}{Enter}');
    expect(host.pivot()?.columns).toEqual(['year', 'role']);
    expect(active()).toBe(offered('Columns'));
    expect(said()).toMatch(/^Role added to Columns\. \d+ columns$/);
  });

  it('add a value with a total of its own', async () => {
    await setUp();

    await click(button('Add to Values'));
    expect(fields('Values')).toEqual(['Hours: Sum', 'Hours: Average']);
    expect(said()).toBe('Average of Hours added to Values. 6 columns');
  });

  it('have nothing to add when every field is used', async () => {
    await setUp((h) => h.groupBy.set(['ward', 'role', 'quarter']));

    expect(offers('Rows')).toEqual(['No field to add']);
    expect(button('Add to Rows').getAttribute('aria-disabled')).toBe('true');
    button('Add to Rows').click();
    await settle();
    expect(host.states).toHaveLength(0);
    expect(said()).toBe('');
  });

  it('move a field, and the focus with it', async () => {
    await setUp((h) => h.groupBy.set(['ward', 'role', 'quarter']));

    await click(button('Move Ward down'));
    expect(host.grid().groupBy()).toEqual(['role', 'ward', 'quarter']);
    expect(active()).toBe(button('Move Ward down'));
    expect(said()).toBe('Ward moved, 2 of 3. 3 columns');

    // At the end there is nowhere to go but back.
    await press('{Enter}');
    expect(host.grid().groupBy()).toEqual(['role', 'quarter', 'ward']);
    expect(button('Move Ward down').getAttribute('aria-disabled')).toBe('true');
    expect(active()).toBe(button('Move Ward up'));
  });

  it('move a value past another of the same column', async () => {
    await setUp((h) => h.pivot.set(BOTH));

    await click(button('Move Sum of Hours down'));
    expect(fields('Values')).toEqual(['Hours: Maximum', 'Hours: Sum']);
    expect(active()).toBe(button('Move Sum of Hours up'));
  });

  it('do not move a field that is alone', async () => {
    await setUp();

    button('Move Ward up').click();
    button('Move Ward down').click();
    await settle();
    expect(host.states).toHaveLength(0);
  });

  it('remove a field, and focus the next one, the one before, then the fields to add', async () => {
    await setUp((h) => h.groupBy.set(['ward', 'role', 'quarter']));

    await click(button('Remove Role'));
    expect(host.grid().groupBy()).toEqual(['ward', 'quarter']);
    expect(active()).toBe(button('Remove Quarter'));
    expect(said()).toBe('Role removed from Rows. 3 columns');

    await press('{Enter}');
    expect(active()).toBe(button('Remove Ward'));
    await press('{Enter}');
    expect(fields('Rows')).toEqual([]);
    expect(active()).toBe(offered('Rows'));
  });

  it('remove a value before another of the same column', async () => {
    await setUp((h) => h.pivot.set(BOTH));

    await click(button('Remove Sum of Hours'));
    expect(fields('Values')).toEqual(['Hours: Maximum']);
    expect(active()).toBe(button('Remove Maximum of Hours'));
  });
});

describe('the totals of a value', () => {
  const totals = (): HTMLSelectElement => listOf('Values').querySelector('li select')!;

  it('are written at once, and keep the focus', async () => {
    await setUp();
    const select = totals();
    expect(select.getAttribute('aria-label')).toBe('Total of Hours');

    select.focus();
    await choose(select, 'Average');
    expect(host.pivot()?.values).toEqual([{ columnId: 'hours', aggregate: 'average' }]);
    expect(host.states).toHaveLength(1);
    expect(active()).toBe(totals());
    expect(button('Remove Average of Hours')).toBeDefined();
  });

  it('cannot be those of another value', async () => {
    await setUp((h) => h.pivot.set(BOTH));

    const taken = [...totals().options].filter((option) => option.disabled);
    expect(taken.map((option) => option.textContent.trim())).toEqual(['Maximum']);
  });
});

describe('the panel of a pivot', () => {
  it('is empty where there can be no pivot, and hidden when the app says so', async () => {
    await setUp((h) => h.parentId.set(() => undefined));
    expect(panel().childElementCount).toBe(0);
    expect(getComputedStyle(panel()).display).toBe('none');

    host.parentId.set(undefined);
    await settle();
    expect(getComputedStyle(panel()).display).toBe('block');

    host.isPanelHidden.set(true);
    await settle();
    expect(getComputedStyle(panel()).display).toBe('none');
    expect(pivotTable().at(-1)).toMatch(/^Total/);
  });

  it('has its lists side by side where there is room', async () => {
    const tops = (): number =>
      new Set(
        (['Rows', 'Columns', 'Values'] as const).map(
          (name) => listOf(name).getBoundingClientRect().top,
        ),
      ).size;
    await setUp((h) => h.panelWidth.set(60));
    expect(tops()).toBe(1);

    host.panelWidth.set(20);
    await settle();
    expect(tops()).toBe(3);
  });

  it('speaks in the language of its texts', async () => {
    await setUp((h) => h.texts.set(WJ_GRID_PIVOT_IT));

    await click(button('Aggiungi a Valori'));
    expect(said()).toBe('Media di Hours aggiunto a Valori. 6 colonne');
    await click(button('Rimuovi Media di Hours'));
    expect(said()).toBe('Media di Hours rimosso da Valori. 3 colonne');
  });

  it('says after the change that the columns are too many', async () => {
    await setUp((h) => h.maxColumns.set(4));

    await click(button('Add to Columns'));
    await vi.waitFor(() => expect(said()).toMatch(/^\d+ columns are too many/));
    expect(host.excess).toHaveLength(1);
  });

  it('shows that the columns are too many for as long as they are', async () => {
    const shown = (): string | undefined => panel().querySelector('.excess')?.textContent.trim();
    await setUp((h) => h.maxColumns.set(4));
    expect(shown()).toBeUndefined();

    await click(button('Add to Columns'));
    expect(shown()).toMatch(/^\d+ columns are too many: at most 4 are shown/);
    host.maxColumns.set(200);
    await settle();
    expect(shown()).toBeUndefined();
  });

  it('tells apart the totals of a column that is there twice', async () => {
    await setUp((h) => h.pivot.set(BOTH));

    const names = [...listOf('Values').querySelectorAll('li select')].map((select) =>
      select.getAttribute('aria-label'),
    );
    expect(names).toEqual(['Total of Hours', 'Total of Hours (2)']);
  });
});
