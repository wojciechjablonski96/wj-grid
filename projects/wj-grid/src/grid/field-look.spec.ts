import { server, userEvent } from 'vitest/browser';
import {
  type FieldsHost,
  edit,
  filterField,
  openCombinedFilter,
  openFilter,
  part,
  showFields,
  styleOf,
} from './testing/fields-host';
import { layered } from './testing/contrast';
import { forceColors } from './testing/forced-colors';
import { active, gridElement, press, settle } from './testing/grid-dom';

/* The fields, the checkboxes and the radio buttons in one look, in every browser (#859). */

const NATIVE = 'select, input[type=checkbox], input[type=radio]';
const REM = 16;
const ERROR = 'rgb(200, 0, 0)';

function heightOf(selector: string): number {
  return part(selector).getBoundingClientRect().height;
}

/** What each of the native controls on the page has as `property`. */
function each(property: 'appearance' | 'opacity'): readonly string[] {
  return [...document.querySelectorAll(NATIVE)].map((control) => styleOf(control)[property]);
}

function checkedBox(): HTMLElement {
  return part('.sizer .row .select > input:checked');
}

function uncheckedBox(): HTMLInputElement {
  return part('.sizer .row .select > input:not(:checked)');
}

async function writeWrongDate(): Promise<HTMLInputElement> {
  const field = filterField('since');
  field.setAttribute('aria-invalid', 'true');
  await settle();
  return field;
}

/** The parts that are not on the page at once, each with what opens it. */
const OPENED: readonly [string, (host: FieldsHost) => Promise<void>][] = [
  ['the filter by condition', (host) => openFilter(host, 'name', 0)],
  ['the filter by value', (host) => openFilter(host, 'name', 1)],
  ['the filter across columns', openCombinedFilter],
  [
    'the column chooser',
    async (host) => {
      host.api.openColumnChooser();
      await settle();
    },
  ],
  ['the editor of a list', () => edit(5)],
  ['the editor of yes and no', () => edit(3)],
];

describe('WjGrid, one look for the native controls (#859)', () => {
  it('draws those on the page itself', async () => {
    await showFields();

    expect(new Set(each('appearance'))).toEqual(new Set(['none']));
    expect(document.querySelectorAll(NATIVE).length).toBeGreaterThan(15);
  });

  it.each(OPENED)('and those of %s', async (_name, open) => {
    const { host } = await showFields();
    const before = document.querySelectorAll(NATIVE).length;

    await open(host);

    expect(document.querySelectorAll(NATIVE).length).toBeGreaterThan(before);
    expect(new Set(each('appearance'))).toEqual(new Set(['none']));
  });

  it('has no spinners in a field for numbers', async () => {
    await showFields();

    expect(filterField('age').type).toBe('number');
    expect(styleOf(filterField('age')).appearance).toBe('textfield');
  });

  it('prints the fill of a checked box', async () => {
    await showFields();

    expect(styleOf(checkedBox()).getPropertyValue('print-color-adjust')).toBe('exact');
  });
});

describe('WjGrid, the sizes of the fields (#859, D2)', () => {
  it('are 36 px beside the grid and in a dialog', async () => {
    const { host } = await showFields();

    expect(heightOf('wj-grid-quick-filter input')).toBe(2.25 * REM);
    expect(heightOf('wj-grid-find input')).toBe(2.25 * REM);
    expect(heightOf('wj-grid-paginator select')).toBe(2.25 * REM);
    await openFilter(host, 'name', 0);
    expect(heightOf('wj-grid-filter-dialog select')).toBe(2.25 * REM);
    expect(heightOf('wj-grid-filter-dialog .action')).toBe(2.25 * REM);
  });

  it('are 36 px in the sort control, which is there over cards', async () => {
    const { host } = await showFields();
    host.cardBelow.set(99);
    await settle();

    expect(heightOf('wj-grid-sort-control select')).toBe(2.25 * REM);
  });

  it.each(['comfortable', 'compact', 'spacious'] as const)(
    'are 32 px in the filter row, which is 41 px high: %s',
    async (density) => {
      const { host } = await showFields();
      host.density.set(density);
      await settle();

      expect(heightOf('.filter-row')).toBe(41);
      for (const column of ['name', 'age', 'adult', 'since']) {
        const field = filterField(column);
        expect(field.getBoundingClientRect().height, column).toBe(2 * REM);
        const inner = part(`[data-wj-grid-filter="${column}"]`).clientWidth - 0.5 * REM;
        expect(field.getBoundingClientRect().width, column).toBeCloseTo(inner, 0);
      }
    },
  );

  it('are 48 px for a finger', async () => {
    const { host } = await showFields();
    await openFilter(host, 'name', 0);

    gridElement().classList.add('wj-grid-touch');

    expect(filterField('name').getBoundingClientRect().height).toBe(3 * REM);
    expect(heightOf('wj-grid-filter-dialog select')).toBe(3 * REM);
    expect(heightOf('wj-grid-filter-dialog .action')).toBe(3 * REM);
  });

  it('are 48 px on a touch screen, beside the grid too', async () => {
    await showFields();
    const rules = coarseRules();

    for (const field of [
      'quick-filter input',
      'find input',
      'find .move',
      'sort-control select',
      'paginator select',
    ]) {
      const element = part(`wj-grid-${field}`);
      const heights = rules
        .filter((rule) => element.matches(rule.selectorText))
        .map((rule) => rule.style.minBlockSize || rule.style.blockSize);
      expect(heights, field).toContain('3rem');
    }
  });

  it('have a button beside them as large, on a touch screen and with a mouse', async () => {
    const { host } = await showFields();
    await openFilter(host, 'name', 0);
    part<HTMLButtonElement>('wj-grid-filter-dialog .add').click();
    await settle();

    const remove = part('wj-grid-filter-dialog .remove');
    const field = part('wj-grid-filter-dialog select');
    expect(remove.offsetHeight).toBe(field.offsetHeight);
    const styles = coarseRules().filter((rule) => remove.matches(rule.selectorText));
    expect(styles.map((rule) => rule.style.minBlockSize)).toContain('3rem');
    expect(styles.map((rule) => rule.style.minInlineSize)).toContain('3rem');
  });

  it('are 18 px for a box, beside a long name too', async () => {
    await showFields();
    const box = part('wj-grid-side-panel .box');
    box.parentElement!.querySelector('span')!.textContent = 'Name '.repeat(50);

    const { width, height } = box.getBoundingClientRect();
    expect([width, height]).toEqual([1.125 * REM, 1.125 * REM]);
  });
});

/** The rules of the page for a pointer that is a finger, the nested ones too. */
function coarseRules(): readonly CSSStyleRule[] {
  const found: CSSStyleRule[] = [];
  const visit = (rules: CSSRuleList, isCoarse: boolean): void => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule && isCoarse) {
        found.push(rule);
      }
      if (rule instanceof CSSGroupingRule) {
        const media = rule instanceof CSSMediaRule ? rule.media.mediaText : '';
        visit(rule.cssRules, isCoarse || media.includes('pointer: coarse'));
      }
    }
  };
  for (const sheet of document.styleSheets) {
    visit(sheet.cssRules, false);
  }
  return found;
}

describe('WjGrid, the arrow of a select (#859, D3)', () => {
  it.each([
    { dir: 'ltr', side: 'right' },
    { dir: 'rtl', side: 'left' },
  ])('is at the $side, $dir, with room for it', async ({ dir, side }) => {
    const { page } = await showFields();
    page.dir = dir;

    for (const select of page.querySelectorAll('select')) {
      const style = styleOf(select);
      expect(style.backgroundImage).toContain('linear-gradient');
      const paddings = [parseFloat(style.paddingLeft), parseFloat(style.paddingRight)];
      expect(paddings.indexOf(Math.max(...paddings))).toBe(side === 'left' ? 0 : 1);
      const [arrow] = style.backgroundPositionX.split(', ');
      expect(arrow.startsWith('calc(100%') || arrow.startsWith('right')).toBe(side === 'right');
    }
  });

  it('is there in the editor of a list', async () => {
    await showFields();

    await edit(5);

    expect(styleOf(part('wj-grid-cell-editor select')).backgroundImage).toContain('gradient');
  });
});

describe('WjGrid, the ring of a field (#859, D2)', () => {
  // WebKit on Linux needs a rule of its own for a date.
  it.each(['name', 'since', 'adult'])('is over the border, after a key: %s', async (column) => {
    await showFields('light', { 'focus-ring-color': 'rgb(1, 2, 3)' });
    const field = filterField(column);

    await press('{Tab}');
    field.focus();

    const { outlineStyle, outlineColor, outlineOffset } = styleOf(field);
    expect([outlineStyle, outlineColor, outlineOffset]).toEqual(['solid', 'rgb(1, 2, 3)', '-1px']);
  });
});

describe('WjGrid, a wrong value (#859, D2)', () => {
  it('has a thick border in the colour of an error, and keeps the height of the row', async () => {
    await showFields('light', { 'cell-error-color': ERROR });

    const field = await writeWrongDate();

    expect(styleOf(field).borderTopWidth).toBe('2px');
    expect(styleOf(field).borderTopStyle).toBe('solid');
    expect(styleOf(field).borderTopColor).toBe(ERROR);
    expect(heightOf('.filter-row')).toBe(41);
    await userEvent.hover(field);
    expect(styleOf(field).borderTopColor).toBe(ERROR);
  });

  it('has the ring around its border', async () => {
    await showFields();
    filterField('name').focus();
    expect(styleOf(filterField('name')).outlineOffset).toBe('-1px');

    const field = await writeWrongDate();
    field.focus();

    expect(styleOf(field).outlineOffset).toBe('0px');
    expect(styleOf(field).outlineStyle).toBe('solid');
  });

  it('has the same look in a dialog', async () => {
    const { host } = await showFields('light', { 'cell-error-color': ERROR });
    await openFilter(host, 'age', 0);
    const operator = part<HTMLSelectElement>('wj-grid-filter-dialog select');
    await userEvent.selectOptions(operator, 'between');
    await userEvent.fill(part('wj-grid-filter-dialog [data-end=value]'), '3');
    await userEvent.click(part('wj-grid-filter-dialog button[type=submit]'));
    await settle();

    const field = part('wj-grid-filter-dialog [aria-invalid=true]');

    expect(styleOf(field).borderTopWidth).toBe('2px');
    expect(styleOf(field).borderTopColor).toBe(ERROR);
  });
});

describe('WjGrid, a field that filters nothing (#859, D3)', () => {
  const isQuiet = (column: string): boolean =>
    styleOf(filterField(column)).color !== styleOf(filterField('name')).color;

  it('is quiet when it is a date or a yes and no', async () => {
    const { host } = await showFields();
    expect(isQuiet('since')).toBe(true);
    expect(isQuiet('adult')).toBe(true);

    host.filters.set({
      since: { conditions: [{ operator: 'equals', value: '2003-06-15' }] },
      adult: { values: ['false'] },
    });
    await settle();

    expect(isQuiet('since')).toBe(false);
    expect(isQuiet('adult')).toBe(false);
  });

  it('is not with the focus', async () => {
    await showFields();

    filterField('since').focus();
    expect(isQuiet('since')).toBe(false);

    filterField('adult').focus();
    expect(isQuiet('adult')).toBe(false);
    expect(isQuiet('since')).toBe(true);
  });
});

describe('WjGrid, a field and a box under the mouse (#859)', () => {
  const edge = (element: HTMLElement): string => styleOf(element).borderTopColor;

  it('have a stronger edge', async () => {
    await showFields();
    for (const control of [filterField('name'), uncheckedBox()]) {
      const rest = edge(control);

      await userEvent.hover(control);

      expect(edge(control)).not.toBe(rest);
      expect(edge(control)).toBe(styleOf(filterField('name')).color);
    }
  });

  it('do not when the box is checked, wrong or disabled', async () => {
    await showFields();
    const wrong = part('wj-grid-side-panel .box');
    wrong.setAttribute('aria-invalid', 'true');
    const disabled = uncheckedBox();
    disabled.disabled = true;

    for (const control of [checkedBox(), wrong, disabled]) {
      const rest = edge(control);
      await userEvent.hover(control, { force: true });
      expect(edge(control)).toBe(rest);
    }
  });

  it('a disabled box is pale, whichever way it says so', async () => {
    await showFields();
    const disabled = uncheckedBox();
    disabled.disabled = true;

    expect(part('wj-grid-side-panel .box').getAttribute('aria-disabled')).toBe('true');
    expect(styleOf(part('wj-grid-side-panel .box')).opacity).toBe('0.38');
    expect(styleOf(disabled).opacity).toBe('0.38');
  });

  it('a box is filled with the accent when it is checked or mixed', async () => {
    await showFields('light', { 'accent-color': 'rgb(0, 136, 51)' });
    const mixed = uncheckedBox();
    expect(styleOf(mixed).backgroundColor).toBe('rgb(255, 255, 255)');
    mixed.indeterminate = true;

    expect(styleOf(mixed).backgroundColor).toBe('rgb(0, 136, 51)');
    expect(styleOf(checkedBox()).backgroundColor).toBe('rgb(0, 136, 51)');
  });

  it('the ring of a box is that of the grid, outside of it', async () => {
    const { host } = await showFields('light', { 'focus-ring-color': 'rgb(1, 2, 3)' });
    await openFilter(host, 'name', 0);
    // A real key first, for the browser to show the ring. Not Tab up to it: how many it takes
    // differs from one browser to the next.
    await press('{Tab}');
    const radio = part('wj-grid-filter-dialog .radio:checked');
    radio.focus();

    const ring = styleOf(radio);
    expect(active()).toBe(radio);
    expect([ring.outlineStyle, ring.outlineColor]).toEqual(['solid', 'rgb(1, 2, 3)']);
    expect(parseFloat(ring.outlineOffset)).toBeGreaterThan(0);
  });
});

describe('WjGrid, the magnifier (#859, D7)', () => {
  it('lets a click reach the search of the values', async () => {
    const { host } = await showFields();
    await openFilter(host, 'name', 1);
    const field = part('wj-grid-filter-values input[type=search]');
    expect(active()).not.toBe(field);

    await userEvent.click(field, { position: { x: 18, y: 18 } });

    expect(active()).toBe(field);
    const icon = part('wj-grid-filter-values .magnifier');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    const from = icon.getBoundingClientRect().left - field.getBoundingClientRect().left;
    expect(from).toBe(0.625 * REM);
    expect(field.getAttribute('aria-label')).toBe('Search the values');
  });

  it('is in the quick filter too, which keeps its name and its width', async () => {
    await showFields();
    const field = part<HTMLInputElement>('wj-grid-quick-filter input');

    expect(part('wj-grid-quick-filter .magnifier').getAttribute('aria-hidden')).toBe('true');
    expect(styleOf(field).paddingLeft).toBe('32px');
    expect(field.getBoundingClientRect().width).toBe(20 * REM);
    expect(field.labels![0].textContent!.trim()).toBe('Search');
  });
});

// Only Chromium lets a test switch the forced colours on.
describe.skipIf(server.browser !== 'chromium')('WjGrid, fields in forced colours (#859)', () => {
  it('gives the controls back to the system', async () => {
    await forceColors();
    await showFields();

    expect(new Set(each('appearance'))).toEqual(new Set(['auto']));
    expect(styleOf(checkedBox(), '::before').content).toBe('none');
    expect(styleOf(part('wj-grid-paginator select')).backgroundImage).toBe('none');
  });

  it('keeps what filters nothing quiet, and tells a wrong value by its line', async () => {
    await forceColors();
    await showFields();

    const quiet = layered('GrayText');
    expect(layered(styleOf(filterField('name'), '::placeholder').color)).toBe(quiet);
    expect(layered(styleOf(filterField('since')).color)).toBe(quiet);
    const field = await writeWrongDate();
    expect(styleOf(field).borderTopStyle).toBe('dashed');
  });

  it('leaves the grey of a disabled box to the system', async () => {
    await forceColors();
    await showFields();
    const box = uncheckedBox();
    box.disabled = true;

    expect(styleOf(box).opacity).toBe('1');
    expect(styleOf(part('wj-grid-side-panel .box')).opacity).toBe('0.38');
  });
});
