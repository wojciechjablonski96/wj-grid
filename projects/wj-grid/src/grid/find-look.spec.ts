import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { server } from 'vitest/browser';
import { WjGrid, type WjGridColumn, WjGridFind } from '@wojciechjablonski/grid-angular';
import { behind, contrast, layered } from './testing/contrast';
import { forceColors } from './testing/forced-colors';
import { cell, gridElement, settle, useGrid } from './testing/grid-dom';
import { SELECTED_ROW, markCells, showLook } from './testing/look-host';
import { type Person, people } from './testing/people';
import { finishTransitions } from './testing/transitions';

/* How the marks of a find look (#882, D10 and D12): the words of the attribute are the painter's. */

const TEXT = 4.5;
const SHAPE = 3;

const markAs = (element: Element, words: string): void =>
  element.setAttribute('data-wj-grid-find', words);

/** The two colours of a mark, which is a layer with one colour. */
function markOf(element: Element): { readonly text: string; readonly back: string } {
  finishTransitions();
  const { backgroundImage, color } = getComputedStyle(element);
  const [back] = /(rgb|color|oklch|lab)[a-z]*\([^()]+\)/.exec(backgroundImage)!;
  return { text: color, back: layered(back) };
}

@Component({
  imports: [WjGrid, WjGridFind],
  template: `
    <wj-grid-find text="same" [for]="grid" />
    <wj-grid
      #grid
      ariaLabel="People"
      [cardBelow]="cards() ? 100 : undefined"
      [cellMenu]="hasMenu()"
      [columns]="columns"
      [rowId]="rowId"
      [rows]="rows"
      [style.height.rem]="20"
      [style.width.rem]="40"
    />
  `,
})
class MarkedHost {
  readonly cards = signal(false);
  readonly hasMenu = signal(false);
  readonly rows = people(4).map((row) => ({ ...row, city: 'Same' }));
  readonly rowId = (row: Person): number => row.id;
  readonly columns: readonly WjGridColumn<Person>[] = [
    { id: 'name', header: 'Name', field: 'name', pinned: 'start' },
    { id: 'city', header: 'City', field: 'city', spanRows: true },
  ];
}

describe.each(['light', 'dark'])('the marks of a find, contrasts, %s (#882, D12)', (scheme) => {
  it('a text on its mark, and the line of the current match on it', async () => {
    await showLook(scheme);
    markAs(cell(2, 1), 'current whole');
    const { text, back } = markOf(cell(2, 1));
    const { outlineColor, outlineStyle } = getComputedStyle(cell(2, 1));

    expect(contrast(text, back)).toBeGreaterThanOrEqual(TEXT);
    expect(outlineStyle).toBe('solid');
    expect(contrast(outlineColor, back)).toBeGreaterThanOrEqual(SHAPE);
  });

  it('the line of the current match on the backgrounds of the rows', async () => {
    await showLook(scheme);
    await markCells();

    for (const row of [2, SELECTED_ROW - 1, SELECTED_ROW]) {
      const element = cell(row, 1);
      markAs(element, 'current');
      finishTransitions();
      const { backgroundColor, content } = getComputedStyle(element, '::after');
      const tint = content === 'none' ? 'transparent' : backgroundColor;
      const back = layered(behind(element), tint);
      expect(contrast(getComputedStyle(element).outlineColor, back)).toBeGreaterThanOrEqual(SHAPE);
    }
  });
});

describe('the marks of a find on the cells (#882, D10)', () => {
  async function show(configure: (host: MarkedHost) => void = () => undefined): Promise<void> {
    const fixture = TestBed.createComponent(MarkedHost);
    configure(fixture.componentInstance);
    useGrid(fixture);
    await settle();
  }

  const nextButton = (): HTMLElement =>
    document.querySelector<HTMLElement>('wj-grid-find [aria-label="Next match"]')!;

  it('win over the background of a pinned cell and of joined ones, which stay opaque', async () => {
    await show();
    for (const element of [cell(2, 0), cell(3, 1)]) {
      markAs(element, 'whole');
      expect(markOf(element).back).toBe(layered('#ffdf6b'));
      expect(getComputedStyle(element).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
    }
  });

  it('show the value of a joined cell that is the current match', async () => {
    await show();
    const opacityOf = (row: number): string =>
      getComputedStyle(cell(row, 1).querySelector('.run-value')!).opacity;
    expect([opacityOf(2), opacityOf(3)]).toEqual(['1', '0']);

    nextButton().click();
    nextButton().click();
    await settle();

    expect(cell(3, 1).getAttribute('data-wj-grid-find')).toBe('current');
    expect(opacityOf(3)).toBe('1');
  });

  it.each([false, true])('are on the whole value after a touch, cards: %s', async (cards) => {
    await show((host) => {
      host.hasMenu.set(true);
      host.cards.set(cards);
    });
    const marked = () => gridElement().querySelectorAll('[data-wj-grid-find=whole]').length;
    expect(marked()).toBe(0);

    const target = gridElement().querySelector('.cell, .card')!;
    const init = { bubbles: true, pointerId: 7, pointerType: 'touch' };
    target.dispatchEvent(new PointerEvent('pointerdown', init));
    target.dispatchEvent(new PointerEvent('pointercancel', init));
    await settle();

    expect(marked()).toBe(4);
    expect(CSS.highlights.get('wj-grid-find')).toBeUndefined();
  });

  it.skipIf(server.browser !== 'chromium')(
    'are those of the system in forced colours',
    async () => {
      await forceColors();
      await show();
      markAs(cell(2, 0), 'current whole');
      const { backgroundColor, color, outlineColor } = getComputedStyle(cell(2, 0));

      expect(layered(backgroundColor)).toBe(layered('Mark'));
      expect(layered(color)).toBe(layered('MarkText'));
      expect(layered(outlineColor)).toBe(layered('Highlight'));
    },
  );
});
