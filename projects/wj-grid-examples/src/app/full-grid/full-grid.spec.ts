import { type ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { server } from 'vitest/browser';

import { REGIONS } from '../data/sales';
import { FullGrid } from './full-grid';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const REM = 16;
/** What an example has on a phone of 360 px. */
const PHONE = 312 / REM;
const SWITCHES = ['Filters in a row', 'Columns and filters', 'Chart', 'Months', 'Move rows'];

let fixture: ComponentFixture<FullGrid>;
let example: HTMLElement;

async function open(rem = 60): Promise<void> {
  fixture = TestBed.createComponent(FullGrid);
  example = fixture.nativeElement as HTMLElement;
  example.style.width = `${rem}rem`;
  // About as wide as the fonts of most systems, and the same on every one that runs this.
  example.style.fontFamily = 'Arial, sans-serif';
  await settle();
}

/** Lets the grid read its size, and draw itself again. */
async function settle(): Promise<void> {
  await fixture.whenStable();
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  await fixture.whenStable();
}

const all = <E extends HTMLElement>(selector: string): E[] => [
  ...example.querySelectorAll<E>(selector),
];
const textOf = (element: Element | null | undefined): string =>
  element?.textContent.trim() ?? 'none';

// ----- The controls -----

const control = (label: string): HTMLInputElement =>
  all('label')
    .find((one) => textOf(one) === label)!
    .querySelector('input')!;
const choose = async (label: string): Promise<void> => {
  control(label).click();
  await settle();
};
const chooseAll = async (): Promise<void> => {
  for (const label of SWITCHES.filter((one) => !control(one).disabled)) {
    await choose(label);
  }
};
const view = (): string =>
  textOf(example.querySelector('input[type=radio]:checked')!.parentElement);
const line = (): string => textOf(example.querySelector('.example-note'));

// ----- The table -----

const headers = (): string[] => all('[role=columnheader] .header-text').map(textOf);
const columnOf = (header: string): string =>
  all('[role=columnheader]')
    .find((one) => textOf(one.querySelector('.header-text')) === header)!
    .getAttribute('aria-colindex')!;
/** The names of the groups, but not the copy of the one that stays in sight at the top. */
const GROUP_NAME = '.group-name:not([inert] *)';
/** The names of the groups and the products, from the top. */
const nameCells = (): HTMLElement[] =>
  all(`[role=rowheader]:not([data-wj-grid-row-group]), ${GROUP_NAME}`);
/** Without the number of rows of a group. */
const nameOf = (name: Element): string => textOf(name).replace(/ \([\d,]+\)$/, '');
const names = (): string[] => nameCells().map(nameOf);
const rowOf = (name: string): HTMLElement =>
  nameCells()
    .find((one) => nameOf(one) === name)!
    .closest<HTMLElement>('[role=row]')!;
const cell = (name: string, header: string): HTMLElement =>
  rowOf(name).querySelector<HTMLElement>(`[aria-colindex="${columnOf(header)}"]`)!;
const valueOf = (name: string, header: string): string => textOf(cell(name, header));
const products = (): string[] => all('[role=rowheader]:not([data-wj-grid-row-group])').map(nameOf);
const groups = (): string[] => all(GROUP_NAME).map(nameOf);
const table = (): HTMLElement => example.querySelector('wj-grid')!;
const isTable = (): boolean => headers().length > 0;

const press = async (key: string, modifiers: KeyboardEventInit = {}): Promise<void> => {
  document.activeElement!.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...modifiers }),
  );
  await settle();
};
const write = async (name: string, header: string, text: string): Promise<void> => {
  cell(name, header).focus();
  await press('Enter');
  const field = document.activeElement as HTMLInputElement;
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await press('Enter');
};

describe('FullGrid views', () => {
  it('starts with the sales by region, the first one open', async () => {
    await open();
    expect(view()).toBe('Groups');
    expect(groups()).toEqual([...REGIONS]);
    expect(products()).toHaveLength(4);
    expect(headers()).toContain('Revenue');
  });

  it('lists the sales, without groups', async () => {
    await open();
    await choose('List');
    expect(groups()).toEqual([]);
    expect(products().length).toBeGreaterThan(4);
  });

  it('puts the quarters in columns', async () => {
    await open();
    await choose('Pivot');
    expect(headers().join()).toMatch(/Q1.*Q2.*Q3.*Q4/);
    expect(groups()).toEqual([...REGIONS]);
    expect(products()).toEqual([]);
    const cut = all(GROUP_NAME).filter((one) => one.scrollWidth > one.clientWidth);
    expect(cut.map(textOf)).toEqual([]);
    await choose('Groups');
    expect(products()).toHaveLength(4);
  });

  it('follows the groups that people take away and add', async () => {
    await open(38);
    const groupBy = async (value: string): Promise<void> => {
      const [, group] = all<HTMLSelectElement>('wj-grid-sort-control select');
      group.value = value;
      group.dispatchEvent(new Event('change'));
      await settle();
    };
    await groupBy('');
    expect(view()).toBe('List');
    await groupBy('by:region');
    expect(view()).toBe('Groups');
  });
});

describe('FullGrid switches', () => {
  it('are all off at first', async () => {
    await open();
    const switches = all('.page [role=switch]');
    expect(switches.map((one) => textOf(one.parentElement))).toEqual(SWITCHES);
    expect(switches.filter((one) => one.matches(':checked'))).toEqual([]);
  });

  it.each([
    ['Filters in a row', '.filter-row'],
    ['Columns and filters', 'wj-grid-side-panel [role=group]'],
    ['Chart', 'wj-grid-chart [role=group]'],
    ['Months', '[data-wj-grid-detail]'],
    ['Move rows', '[data-wj-grid-row-handle]'],
  ])('%s adds its part, and takes it away', async (label, part) => {
    await open();
    expect(all(part)).toEqual([]);
    await choose(label);
    expect(all(part)).not.toEqual([]);
    await choose(label);
    expect(all(part)).toEqual([]);
  });

  it('are kept where they do nothing, and the line says why', async () => {
    await open();
    expect(line()).toContain('units × price');
    await choose('Months');
    await choose('Pivot');
    expect(control('Months').disabled).toBe(true);
    expect(control('Months').checked).toBe(true);
    expect(all('[data-wj-grid-detail]')).toEqual([]);
    expect(line()).toBe('Not in a pivot: Filters in a row, Months, Move rows.');
    await choose('Groups');
    expect(control('Months').disabled).toBe(false);
    expect(all('[data-wj-grid-detail]')).not.toEqual([]);
  });

  it('give both reasons for a pivot in cards', async () => {
    await open(38);
    expect(line()).toBe('Not with cards: Filters in a row, Chart.');
    await choose('Pivot');
    expect(line()).toBe(
      'Not in a pivot: Filters in a row, Months, Move rows. Not with cards: Filters in a row, Chart.',
    );
  });

  it('follow the chart that is closed with Escape', async () => {
    await open();
    await choose('Chart');
    example.querySelector<HTMLElement>('wj-grid-chart [role=group]')!.focus();
    await press('Escape');
    expect(control('Chart').checked).toBe(false);
  });
});

describe('FullGrid changes', () => {
  const [FIRST, SECOND] = REGIONS;

  it('calculate the revenue and the total again, and can be undone', async () => {
    await open();
    const [product] = products();
    const revenues = (): string[] => [valueOf(product, 'Revenue'), valueOf(FIRST, 'Revenue')];
    const before = revenues();
    await write(product, 'Units', '1000');
    expect(revenues()[0]).not.toBe(before[0]);
    expect(revenues()[1]).not.toBe(before[1]);

    await press('z', { ctrlKey: true });
    expect(revenues()).toEqual(before);
  });

  it('can be a formula', async () => {
    await open();
    const [product] = products();
    cell(product, 'Revenue').focus();
    await press('=');
    const field = example.querySelector('textarea')!;
    field.value = '=6 * 7';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await press('Enter');
    expect(valueOf(product, 'Revenue')).toBe('€42');
  });

  it('refuse a price below zero', async () => {
    await open();
    const [product] = products();
    const before = valueOf(product, 'Price');
    await write(product, 'Price', '-1');
    expect(document.activeElement!.ariaInvalid).toBe('true');
    await press('Escape');
    expect(valueOf(product, 'Price')).toBe(before);
  });

  it.each([[['Move rows']], [['Move rows', 'Months']]])(
    'move a row to another region, with %s on',
    async (labels) => {
      await open();
      // The second group open, so that the row is seen where it goes.
      cell(SECOND, 'Product').focus();
      await press('Enter');
      for (const label of labels) {
        await choose(label);
      }
      const product = products()[3];
      const handle = rowOf(product).querySelector('[data-wj-grid-row-handle]')!;
      handle.closest<HTMLElement>('[data-wj-grid-cell]')!.focus();
      await press('Enter');
      await press('ArrowDown');
      await press('Enter');

      expect(names().indexOf(SECOND)).toBe(4);
      expect(names()[5]).toBe(product);
      expect(valueOf(product, 'Region')).toBe(SECOND);
    },
  );

  it('are written as notes', async () => {
    await open();
    const product = products()[3];
    cell(product, 'Units').focus();
    await press('F2', { shiftKey: true });
    example.querySelector<HTMLTextAreaElement>('dialog textarea')!.value = 'Counted twice.';
    example.querySelector<HTMLButtonElement>('dialog [type=submit]')!.click();
    await settle();
    const note = cell(product, 'Units').querySelector('[role=img]');
    expect(note?.getAttribute('aria-label')).toContain('Counted twice.');
  });
});

describe('FullGrid files', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['Groups', 'Pivot'])('are saved from %s', async (name) => {
    await open();
    await choose(name);
    const files: Blob[] = [];
    vi.stubGlobal('URL', {
      createObjectURL: (file: Blob) => `blob:${files.push(file)}`,
      revokeObjectURL: () => undefined,
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const [excel, pdf] = all('.example-bar > button');
    excel.click();
    await vi.waitFor(() => expect(files[0]?.type).toContain('spreadsheetml'));
    // The names of the files in the archive are not compressed.
    expect((await files[0].text()).includes('comments')).toBe(name === 'Groups');
    pdf.click();
    await vi.waitFor(() => expect(files[1]?.type).toBe('application/pdf'));
  });
});

describe('FullGrid layout', () => {
  const bars = document.createElement('style');
  afterEach(() => bars.remove());

  const boxOf = (selector: string): DOMRect =>
    example.querySelector(selector)!.getBoundingClientRect();
  const details = (): HTMLDetailsElement => example.querySelector('details')!;

  it('has the totals of every region in sight at first', async () => {
    await open();
    const last = rowOf(REGIONS.at(-1)!).getBoundingClientRect();
    expect(last.bottom).toBeLessThanOrEqual(table().getBoundingClientRect().bottom);
    expect(example.scrollHeight).toBe(example.clientHeight);
  });

  it('shows every column at first, without a scroll', async () => {
    // A page of the site gives 60 rem, a picture of the README 59: 960 px without the padding.
    await open(59);
    const last = all('[role=columnheader]').at(-1)!.getBoundingClientRect();
    expect(last.right).toBeLessThanOrEqual(table().getBoundingClientRect().right);
  });

  it('opens the features where there is room for them', async () => {
    await open(48);
    expect(details().open).toBe(true);
    fixture.destroy();
    await open(47);
    expect(details().open).toBe(false);
  });

  it.each([50, 60])('breaks no header inside a word, at %d rem', async (rem) => {
    await open(rem);
    await choose('Columns and filters');
    await choose('Months');
    // Every header is one word, so one line.
    const broken = all('[role=columnheader] .header-text').filter(
      (one) => one.offsetHeight > 1.5 * Number.parseFloat(getComputedStyle(one).lineHeight),
    );
    expect(broken.map(textOf)).toEqual([]);
  });

  it('puts the side panel under the grid, or beside it', async () => {
    await open(50);
    await choose('Columns and filters');
    expect(isTable()).toBe(true);
    expect(boxOf('wj-grid-side-panel').top).toBeGreaterThanOrEqual(boxOf('wj-grid').bottom);
    await choose('Columns and filters');
    expect(example.querySelector('wj-grid-side-panel')).toBeNull();

    example.style.width = '60rem';
    await settle();
    await choose('Columns and filters');
    expect(isTable()).toBe(true);
    expect(boxOf('wj-grid-side-panel').left).toBeGreaterThanOrEqual(boxOf('wj-grid').right);
  });

  it.each([PHONE, 50, 60])('never has a grid lower than 16 rem, at %d rem', async (rem) => {
    await open(rem);
    details().open = true;
    await chooseAll();
    expect(boxOf('wj-grid').height).toBeGreaterThanOrEqual(16 * REM);
  });

  // Only Chromium gives room to a bar that a style draws.
  it.runIf(server.browser === 'chromium')(
    'keeps its layout where a scroll bar takes room',
    async () => {
      bars.textContent = 'example-full-grid::-webkit-scrollbar { width: 15px }';
      document.head.append(bars);
      await open(41.5);
      expect(example.offsetWidth - example.clientWidth).toBe(15);
      const before = isTable();
      await choose('Columns and filters');
      for (let frame = 0; frame < 5; frame += 1) {
        await settle();
        expect(isTable()).toBe(before);
      }
    },
  );
});

describe.each([PHONE, 60])('FullGrid with every switch on, at %d rem', (rem) => {
  afterEach(() => {
    delete document.documentElement.dataset['theme'];
    vi.restoreAllMocks();
  });

  /**
   * The cell of a detail has the name of its row: a decision of #293 (D3). The name of a card has
   * all the words that it shows: axe reads them without spaces ("StateLateTrend"), and finds the
   * words of the sparkline in the name only.
   */
  const isKnown = (rule: string, html: string): boolean =>
    rule === 'label-content-name-mismatch' && /data-wj-grid-(detail|card)=/.test(html);

  async function problemsIn(theme: string): Promise<string[]> {
    document.documentElement.dataset['theme'] = theme;
    await Promise.all(document.getAnimations().map(({ finished }) => finished));
    const { violations } = await axe.run(example, { runOnly: WCAG });
    return violations.flatMap(({ id, nodes }) =>
      nodes.filter(({ html }) => !isKnown(id, html)).map(({ html }) => `${id}: ${html}`),
    );
  }

  it.each(['Groups', 'List', 'Pivot'])('%s is accessible, fits, logs nothing', async (name) => {
    const logged = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
    await open(rem);
    example.querySelector('details')!.open = true;
    await chooseAll();
    await choose(name);

    expect(await problemsIn('light')).toEqual([]);
    expect(await problemsIn('dark')).toEqual([]);
    expect(example.scrollWidth).toBeLessThanOrEqual(example.clientWidth);
    expect(logged.flatMap(({ mock }) => mock.calls)).toEqual([]);
  });
});
