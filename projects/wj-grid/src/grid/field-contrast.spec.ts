import { server, userEvent } from 'vitest/browser';
import { behind, contrast, layered } from './testing/contrast';
import {
  type FieldsHost,
  filterField,
  openCombinedFilter,
  openFilter,
  part,
  showFields,
  styleOf,
} from './testing/fields-host';
import { chooserButton, press, settle } from './testing/grid-dom';
import { holdDown } from './testing/real-mouse';
import { finishTransitions } from './testing/transitions';

/* What the contrast of a field, a box and a main button must be, whatever is behind (#859). */

const SCHEMES = ['light', 'dark'];

/** WCAG 2.2: 1.4.11 for the edge of a control, 1.4.3 for a text. */
const EDGE = 3;
const TEXT = 4.5;

/** The edge of a control against what is in it and against what is around it: the lesser. */
function edgeContrast(control: HTMLElement): number {
  const edge = styleOf(control).borderTopColor;
  return Math.min(contrast(edge, behind(control)), contrast(edge, behind(control.parentElement!)));
}

/** The text of an element, or the placeholder in it, against its background. */
function textContrast(element: HTMLElement, pseudo?: string): number {
  const { color } = styleOf(element, pseudo);
  return contrast(layered(behind(element), color), behind(element));
}

/** The mark of a checked box against its fill. */
function markContrast(box: HTMLElement): number {
  return contrast(styleOf(box, '::before').borderBottomColor, styleOf(box).backgroundColor);
}

async function openChooser(host: FieldsHost): Promise<HTMLButtonElement> {
  host.api.openColumnChooser();
  await settle();
  return chooserButton('Done') as HTMLButtonElement;
}

describe.each(SCHEMES)('WjGrid, the edge of a field and of a box, %s (#859)', (scheme) => {
  it.each([
    ['in the filter row', '[data-wj-grid-filter=name] .control'],
    ['of the quick filter', 'wj-grid-quick-filter input'],
    ['of the find', 'wj-grid-find input'],
    ['of the sort control', 'wj-grid-sort-control select'],
    ['of the paginator', 'wj-grid-paginator select'],
  ])('can be seen: %s', async (_name, selector) => {
    await showFields(scheme);

    expect(edgeContrast(part(selector))).toBeGreaterThanOrEqual(EDGE);
  });

  it('can be seen in the side panel, checked and not', async () => {
    await showFields(scheme);
    const box = part<HTMLInputElement>('wj-grid-side-panel .box:not([aria-disabled=true])');
    const around = behind(box.parentElement!);
    expect(contrast(styleOf(box).borderTopColor, around)).toBeGreaterThanOrEqual(EDGE);

    box.click();
    await settle();

    expect(box.checked).toBe(false);
    expect(edgeContrast(box)).toBeGreaterThanOrEqual(EDGE);
  });

  it('can be seen in the dialogs', async () => {
    const { host } = await showFields(scheme);

    await openFilter(host, 'name', 0);
    expect(edgeContrast(part('wj-grid-filter-dialog select'))).toBeGreaterThanOrEqual(EDGE);
    expect(edgeContrast(part('wj-grid-filter-dialog .radio:not(:checked)'))).toBeGreaterThanOrEqual(
      EDGE,
    );
    await openFilter(host, 'name', 1);
    expect(edgeContrast(part('wj-grid-filter-values .field'))).toBeGreaterThanOrEqual(EDGE);
  });

  it('of an unchecked box can be seen on every background of a row', async () => {
    const { page } = await showFields(scheme);
    const boxes = [...page.querySelectorAll<HTMLElement>('.sizer .row .select > input')];
    const edge = styleOf(boxes[0]).borderTopColor;
    await userEvent.hover(boxes[0].closest('.row')!, { position: { x: 200, y: 10 } });
    finishTransitions();

    // Under the mouse, striped, selected and plain.
    const backgrounds = boxes.slice(0, 5).map((box) => behind(box.parentElement!));
    expect(new Set(backgrounds).size).toBe(4);
    for (const background of backgrounds) {
      expect(contrast(edge, background)).toBeGreaterThanOrEqual(EDGE);
    }
  });
});

describe.each(SCHEMES)('WjGrid, the texts of the fields, %s (#859)', (scheme) => {
  it('can be read, the quiet ones too', async () => {
    const { host } = await showFields(scheme);

    expect(textContrast(filterField('name'), '::placeholder')).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(filterField('since'))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(filterField('adult'))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(part('wj-grid-sort-control select'))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(part('wj-grid-paginator select'))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(part('wj-grid-quick-filter input'))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(part('wj-grid-find input'))).toBeGreaterThanOrEqual(TEXT);

    await openFilter(host, 'name', 1);
    const search = part('wj-grid-filter-values .field');
    expect(textContrast(search, '::placeholder')).toBeGreaterThanOrEqual(TEXT);
  });

  it('do not take the colour an app gives to the header', async () => {
    await showFields(scheme, { 'header-color': '#fff', 'header-background': '#112' });

    expect(textContrast(filterField('name'))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(filterField('name'), '::placeholder')).toBeGreaterThanOrEqual(TEXT);
  });

  it('on the main button can be read at rest, focused and hovered', async () => {
    const { host } = await showFields(scheme);
    const done = await openChooser(host);
    await userEvent.hover(part('wj-grid-column-chooser .title'));

    const rest = styleOf(done).backgroundColor;
    expect(textContrast(done)).toBeGreaterThanOrEqual(TEXT);

    for (let tabs = 0; !done.matches(':focus-visible') && tabs < 5; tabs++) {
      await press('{Tab}');
    }
    expect(styleOf(done).backgroundColor).toBe(rest);
    expect(textContrast(done)).toBeGreaterThanOrEqual(TEXT);
    const { outlineColor } = styleOf(done);
    expect(contrast(outlineColor, behind(done.parentElement!))).toBeGreaterThanOrEqual(EDGE);

    await userEvent.hover(done);
    expect(styleOf(done).backgroundColor).not.toBe(rest);
    expect(textContrast(done)).toBeGreaterThanOrEqual(TEXT);
  });

  // Only Chromium lets a test hold the button of the mouse down.
  it.skipIf(server.browser !== 'chromium')('on the main button can be read pressed', async () => {
    const { host } = await showFields(scheme);
    const done = await openChooser(host);
    await userEvent.hover(done);
    const hovered = styleOf(done).backgroundColor;

    await holdDown(done);

    expect(styleOf(done).backgroundColor).not.toBe(hovered);
    expect(textContrast(done)).toBeGreaterThanOrEqual(TEXT);
  });
});

describe('WjGrid, what lies on the accent of an app (#859, D5)', () => {
  it.each(['white', 'black', 'yellow', '#777', '#008833', '#6750a4'])(
    'can be read on %s',
    async (accent) => {
      const { host } = await showFields('light', { 'accent-color': accent });

      expect(markContrast(part('.sizer .row .select > input:checked'))).toBeGreaterThanOrEqual(
        TEXT,
      );
      const done = await openChooser(host);
      expect(styleOf(done).backgroundColor).toBe(layered(accent));
      expect(textContrast(done)).toBeGreaterThanOrEqual(TEXT);
    },
  );
});

describe('WjGrid, the main button of a dialog (#859, D6)', () => {
  const mainButtons = (dialog: string): string[] =>
    [...part(dialog).querySelectorAll('button.main')].map((button) => button.textContent!.trim());

  it('is the one that ends it', async () => {
    const { host } = await showFields();

    await openFilter(host, 'name', 0);
    expect(mainButtons('wj-grid-filter-dialog')).toEqual(['Apply']);
    await press('{Escape}');
    await openCombinedFilter();
    expect(mainButtons('wj-grid-combined-filter-dialog')).toEqual(['Apply']);
    await press('{Escape}');
    await openChooser(host);
    expect(mainButtons('wj-grid-column-chooser')).toEqual(['Done']);
  });
});
