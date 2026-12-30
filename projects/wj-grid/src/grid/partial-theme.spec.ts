import { userEvent } from 'vitest/browser';
import { behind, contrast, layered } from './testing/contrast';
import { active, cell, focusHeader, headerCell, press, settle } from './testing/grid-dom';
import { markCells, showLook } from './testing/look-host';
import { finishTransitions } from './testing/transitions';

/* An app that sets a few properties and leaves the others to their fallbacks (#854, D2 and D3). */

const ACCENT = 'rgb(120, 0, 60)';
const WHITE = 'rgb(255, 255, 255)';
const DARK = 'rgb(20, 20, 60)';
const TEXT = 4.5;

function colorOf(element: Element | null): string {
  finishTransitions();
  return getComputedStyle(element!).color;
}

function sortedArrow(): Element {
  return headerCell('Name').querySelector('.sort-indicator')!;
}

function find(page: HTMLElement, selector: string): HTMLElement {
  return page.querySelector<HTMLElement>(selector)!;
}

const FILTER_BUTTON = 'wj-grid-combined-filter .action';
const PANEL_BUTTON = 'wj-grid-side-panel .action:not([aria-disabled])';
const BUSY_LINE = '.slow .busy-line';

function readable(element: HTMLElement): number {
  finishTransitions();
  return contrast(layered(behind(element), getComputedStyle(element).color), behind(element));
}

describe('WjGrid, the accent alone (#854, D2)', () => {
  it('colours the sorted header, the buttons with a word and the busy line', async () => {
    const { page } = await showLook('light', { 'accent-color': ACCENT });

    expect(colorOf(headerCell('Name'))).toBe(ACCENT);
    expect(colorOf(sortedArrow())).toBe(ACCENT);
    expect(colorOf(headerCell('Age'))).not.toBe(ACCENT);
    expect(colorOf(find(page, FILTER_BUTTON))).toBe(ACCENT);
    expect(colorOf(find(page, PANEL_BUTTON))).toBe(ACCENT);
    expect(colorOf(find(page, BUSY_LINE))).toBe(ACCENT);
  });

  it('colours the selection and its tint, the marked cells and the checkboxes', async () => {
    const { page } = await showLook('light', { 'accent-color': ACCENT });
    const row = find(page, '.row[aria-selected=true]');
    await markCells();

    expect(getComputedStyle(row, '::before').backgroundColor).toBe(ACCENT);
    expect(layered('white', getComputedStyle(row).backgroundColor)).toBe(
      layered('white', `color-mix(in srgb, ${ACCENT} 12%, transparent)`),
    );
    const mark = getComputedStyle(find(page, '[data-wj-grid-range]'), '::after');
    expect(mark.borderTopColor).toBe(ACCENT);
    expect(layered('white', mark.backgroundColor)).toBe(
      layered('white', `color-mix(in srgb, ${ACCENT} 14%, transparent)`),
    );
    const box = find(page, 'wj-grid-side-panel input[type=checkbox]:checked');
    expect(getComputedStyle(box).backgroundColor).toBe(ACCENT);
  });

  it('colours the resize handle under the mouse', async () => {
    const { page } = await showLook('light', { 'accent-color': ACCENT });
    const handle = find(page, '.resize-handle');
    expect(colorOf(handle)).not.toBe(ACCENT);

    await userEvent.hover(handle);

    expect(colorOf(handle)).toBe(ACCENT);
  });

  it('leaves the focus ring in the colour of the text it is around', async () => {
    await showLook('light', { 'accent-color': ACCENT });
    await markCells();

    // The end of the marked cells: the one with the ring.
    expect(active()).toBe(cell(5, 2));
    const { color, outlineColor, outlineStyle } = getComputedStyle(active());
    expect(outlineStyle).toBe('solid');
    expect(outlineColor).toBe(color);
    expect(color).not.toBe(ACCENT);
  });

  it('tints the focused item of a menu', async () => {
    await showLook('light', { 'accent-color': ACCENT });
    await focusHeader(1);
    await press('{Alt>}{ArrowDown}{/Alt}');

    expect(active().closest('[role=menu]')).not.toBeNull();
    expect(layered('white', getComputedStyle(active()).backgroundColor)).toBe(
      layered('white', `color-mix(in srgb, ${ACCENT} 12%, transparent)`),
    );
  });
});

describe('WjGrid, a partial theme stays readable (#854, D3)', () => {
  it('a dark header with white labels: the sorted one is white too', async () => {
    const { page } = await showLook('light', { 'header-background': DARK, 'header-color': WHITE });

    for (const name of ['Name', 'Age', 'City']) {
      expect(readable(headerCell(name))).toBeGreaterThanOrEqual(TEXT);
    }
    expect(colorOf(sortedArrow())).toBe(WHITE);
    expect(colorOf(find(page, BUSY_LINE))).toBe(WHITE);
  });

  it('the header, its sorted label and the busy line follow the text of the grid', async () => {
    const { page } = await showLook('light', {
      color: WHITE,
      background: DARK,
      'header-background': DARK,
    });

    expect(colorOf(headerCell('Age'))).toBe(WHITE);
    expect(colorOf(headerCell('Name'))).toBe(WHITE);
    expect(colorOf(find(page, BUSY_LINE))).toBe(WHITE);
    expect(readable(cell(2, 1))).toBeGreaterThanOrEqual(TEXT);
  });

  it('the filter bar follows the text of the grid, and not that of the menus', async () => {
    const { page } = await showLook('dark', { color: WHITE, 'menu-color': DARK });

    expect(colorOf(find(page, FILTER_BUTTON))).toBe(WHITE);
  });

  it('dark menus with white text: the buttons in them are white', async () => {
    const { page } = await showLook('light', { 'menu-background': DARK, 'menu-color': WHITE });

    expect(colorOf(find(page, PANEL_BUTTON))).toBe(WHITE);
    expect(readable(find(page, PANEL_BUTTON))).toBeGreaterThanOrEqual(TEXT);
    expect(getComputedStyle(find(page, 'wj-grid-side-panel')).backgroundColor).toBe(DARK);
  });

  it('a dark header leaves the side panel as it is', async () => {
    const { page } = await showLook('light', { 'header-background': DARK, 'header-color': WHITE });

    expect(readable(find(page, 'wj-grid-side-panel .title'))).toBeGreaterThanOrEqual(TEXT);
    expect(readable(find(page, PANEL_BUTTON))).toBeGreaterThanOrEqual(TEXT);
  });

  it('group rows follow the background of the header, as before', async () => {
    const { page, host } = await showLook('dark', { 'header-background': DARK });
    host.isGrouped.set(true);
    await settle();

    expect(getComputedStyle(find(page, '.row-group')).backgroundColor).toBe(DARK);
  });

  it('what the app sets for one thing wins over the accent', async () => {
    const { page } = await showLook('light', {
      'accent-color': ACCENT,
      'header-sorted-color': DARK,
      'row-selected-marker-color': DARK,
      'cell-range-border-color': DARK,
      'resize-handle-active-color': DARK,
    });
    await markCells();

    expect(colorOf(headerCell('Name'))).toBe(DARK);
    const row = find(page, '.row[aria-selected=true]');
    expect(getComputedStyle(row, '::before').backgroundColor).toBe(DARK);
    const mark = getComputedStyle(find(page, '[data-wj-grid-range]'), '::after');
    expect(mark.borderTopColor).toBe(DARK);
    await userEvent.hover(find(page, '.resize-handle'));
    expect(colorOf(find(page, '.resize-handle'))).toBe(DARK);
  });
});

describe('WjGrid, cells that the app colours by a class (#854, D2 and D3)', () => {
  function addStyles(css: string): void {
    const sheet = document.createElement('style');
    sheet.textContent = css;
    document.head.append(sheet);
    onTestFinished(() => sheet.remove());
  }

  it('the arrow of a sorted header takes the colour of its label', async () => {
    addStyles(`.app-header { background: ${DARK}; color: ${WHITE}; }`);
    await showLook('light');

    expect(colorOf(sortedArrow())).toBe(WHITE);
  });

  it('the focus ring of a cell takes the colour of its text', async () => {
    addStyles(`.app-cell { background: ${DARK}; color: ${WHITE}; }`);
    await showLook('light');
    await userEvent.click(cell(2, 0));
    await userEvent.keyboard('{ArrowDown}');

    expect(active()).toBe(cell(3, 0));
    const { outlineColor, outlineStyle } = getComputedStyle(active());
    expect(outlineStyle).toBe('solid');
    expect(outlineColor).toBe(WHITE);
  });
});
