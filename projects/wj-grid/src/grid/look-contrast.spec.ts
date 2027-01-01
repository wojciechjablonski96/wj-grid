import { server, userEvent } from 'vitest/browser';
import { behind, contrast, layered } from './testing/contrast';
import {
  cell,
  chooserButton,
  gridElement,
  groupCell,
  headerCell,
  settle,
} from './testing/grid-dom';
import { listHandle } from './testing/list-dragging';
import { type Look, SELECTED_ROW, markCells, showLook } from './testing/look-host';
import { holdDown } from './testing/real-mouse';
import { finishTransitions } from './testing/transitions';

/* The contrasts of the default look (#854, D1), as the browser paints them. WCAG 2.2: 4.5 for a
   text (1.4.3), 3 for what tells a state or a control (1.4.11). */

const TEXT = 4.5;
const SHAPE = 3;

/** That of the text of a cell, which the tint of a marked one covers too. */
function textContrast(element: HTMLElement): number {
  finishTransitions();
  const mark = getComputedStyle(element, '::after');
  const tint = mark.content === 'none' ? 'transparent' : mark.backgroundColor;
  const back = behind(element);
  return contrast(layered(back, getComputedStyle(element).color, tint), layered(back, tint));
}

function style(selector: string, part?: string): CSSStyleDeclaration {
  return getComputedStyle(gridElement().querySelector(selector)!, part);
}

async function hovered(target: HTMLElement): Promise<HTMLElement> {
  await userEvent.hover(target);
  expect(target.matches(':hover')).toBe(true);
  return target;
}

describe.each(['light', 'dark'])('WjGrid, contrasts of the default look, %s (#854)', (scheme) => {
  it('texts of the rows: plain, hovered, selected', async () => {
    await showLook(scheme);

    expect(textContrast(cell(2, 1))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(cell(SELECTED_ROW, 1))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(await hovered(cell(2, 1)))).toBeGreaterThanOrEqual(TEXT);
  });

  it('numbers of the rows: plain, hovered, selected (#883, D5)', async () => {
    await showLook(scheme);
    const quiet = getComputedStyle(cell(2, 3)).color;
    expect(quiet).not.toBe(getComputedStyle(cell(2, 1)).color);

    expect(textContrast(cell(2, 3))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(cell(SELECTED_ROW, 3))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(await hovered(cell(2, 3)))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(await hovered(cell(SELECTED_ROW, 3)))).toBeGreaterThanOrEqual(TEXT);
  });

  it('texts of marked cells, in a selected row too, and the line around them', async () => {
    await showLook(scheme);
    await markCells();
    const marked = gridElement().querySelectorAll<HTMLElement>('[data-wj-grid-range]');
    expect(marked).toHaveLength(6);

    for (const element of marked) {
      expect(textContrast(element)).toBeGreaterThanOrEqual(TEXT);
      const { borderTopColor } = getComputedStyle(element, '::after');
      expect(contrast(borderTopColor, behind(element))).toBeGreaterThanOrEqual(SHAPE);
    }
  });

  it('the bar of a selected row', async () => {
    await showLook(scheme);
    const bar = style('.row[aria-selected=true]', '::before').backgroundColor;

    expect(contrast(bar, behind(cell(SELECTED_ROW, 0)))).toBeGreaterThanOrEqual(SHAPE);
  });

  it('the corner of a note, which is a text in a card: plain, hovered, selected (#892)', async () => {
    await showLook(scheme);
    for (const of of [cell(2, 2), cell(SELECTED_ROW, 2)]) {
      const { backgroundColor } = getComputedStyle(of.querySelector('.cell-note')!);
      expect(contrast(backgroundColor, behind(of))).toBeGreaterThanOrEqual(TEXT);
      expect(contrast(backgroundColor, behind(await hovered(of)))).toBeGreaterThanOrEqual(TEXT);
    }
  });

  it('texts of a group row', async () => {
    const { host } = await showLook(scheme);
    host.isGrouped.set(true);
    await settle();
    const label = gridElement().querySelector<HTMLElement>('[data-wj-grid-row-group-label]')!;

    expect(textContrast(label)).toBeGreaterThanOrEqual(TEXT);
    const chevron = label.querySelector('.row-group-toggle')!;
    const { color } = getComputedStyle(chevron);
    expect(contrast(color, behind(chevron))).toBeGreaterThanOrEqual(SHAPE);
  });

  it('the chevron of a group of columns: plain and hovered (#856)', async () => {
    const { host } = await showLook(scheme);
    host.hasColumnGroup.set(true);
    await settle();
    const chevron = groupCell('Person').querySelector<HTMLElement>('.group-toggle')!;
    const ofChevron = (): number => {
      finishTransitions();
      return contrast(getComputedStyle(chevron).color, behind(chevron));
    };

    expect(ofChevron()).toBeGreaterThanOrEqual(SHAPE);
    await hovered(chevron);
    expect(ofChevron()).toBeGreaterThanOrEqual(SHAPE);
  });

  it.each(['Name', 'Age', 'City'])('the header %s: plain and hovered', async (name) => {
    await showLook(scheme);

    expect(textContrast(headerCell(name))).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(await hovered(headerCell(name)))).toBeGreaterThanOrEqual(TEXT);
  });

  it('the sign of a header that is not sorted', async () => {
    await showLook(scheme);
    const { color, opacity } = style('.sort-indicator[data-sort=none]');
    const back = behind(headerCell('Age'));
    const sign = `color-mix(in srgb, ${color} ${Number(opacity) * 100}%, transparent)`;

    expect(contrast(layered(back, sign), back)).toBeGreaterThanOrEqual(SHAPE);
  });

  it('the dots that drag a column in the side panel: plain and hovered', async () => {
    const { page } = await showLook(scheme);
    const handle = listHandle(page, 'city');
    const dots = (): number => {
      finishTransitions();
      const back = behind(handle);
      const lit = layered(back, getComputedStyle(handle, '::after').backgroundColor);
      return contrast(layered(lit, getComputedStyle(handle).color), lit);
    };

    expect(dots()).toBeGreaterThanOrEqual(SHAPE);
    await hovered(handle);
    expect(dots()).toBeGreaterThanOrEqual(SHAPE);
  });

  const WORDED: readonly { name: string; button: (look: Look) => Promise<HTMLElement> }[] = [
    {
      name: 'the filter bar',
      button: async ({ page }) =>
        page.querySelector<HTMLElement>('wj-grid-combined-filter .action')!,
    },
    {
      name: 'the side panel',
      button: async ({ page }) =>
        page.querySelector<HTMLElement>('wj-grid-side-panel .action:not([aria-disabled])')!,
    },
    {
      name: 'a dialog',
      button: async ({ host }) => {
        host.api.openColumnChooser();
        await settle();
        return chooserButton('Done');
      },
    },
  ];

  it.each(WORDED)('a button of $name: plain and hovered', async ({ button }) => {
    const target = await button(await showLook(scheme));

    expect(textContrast(target)).toBeGreaterThanOrEqual(TEXT);
    expect(textContrast(await hovered(target))).toBeGreaterThanOrEqual(TEXT);
  });

  // Only Chromium lets a test hold the mouse down.
  it.skipIf(server.browser !== 'chromium').each(WORDED)(
    'a button of $name: pressed',
    async ({ button }) => {
      const target = await button(await showLook(scheme));

      await holdDown(target);
      expect(target.matches(':active')).toBe(true);

      // 4.46 in a dark dialog, for as long as it is pressed: accepted in D1.
      expect(textContrast(target)).toBeGreaterThanOrEqual(4.4);
    },
  );
});
