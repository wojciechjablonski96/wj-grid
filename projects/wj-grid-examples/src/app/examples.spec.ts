import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import axe from 'axe-core';

import { routes } from './routes';
import { bareButtons } from './testing/bare-buttons';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The cell of a detail has the name of its row, and its text is another: a decision of #293 (D3). */
const isDetailCell = (rule: string, html: string): boolean =>
  rule === 'label-content-name-mismatch' && html.includes('data-wj-grid-detail');

const PATHS = routes.map(({ path }) => path!);

/** The width that a guide, and the padding of the page, leave to an example on a phone of 360 px. */
const PHONE = 312;

/** Lets the grids read their new size and draw themselves again. */
async function nextFrames(): Promise<void> {
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
}

/** What is drawn around the grids of an example, and the grids: not what scrolls inside them. */
const aroundTheGrids = (example: HTMLElement): Element[] =>
  [...example.querySelectorAll('*')].filter(
    (element) =>
      !element.parentElement!.closest('wj-grid') &&
      element.checkVisibility() &&
      element.getBoundingClientRect().width > 0,
  );

/** The names of the elements that go over the edges of a box, by more than a rounding. */
function wider(elements: readonly Element[], box: Element): string[] {
  const { left, right } = box.getBoundingClientRect();
  return elements
    .filter((element) => {
      const edges = element.getBoundingClientRect();
      return edges.left < left - 1 || edges.right > right + 1;
    })
    .map(({ localName, className }) => `${localName}.${className}`);
}

/** The texts of what goes over the top or the bottom of its cell, by more than a rounding. */
function cut(example: HTMLElement): string[] {
  return [...example.querySelectorAll('[role=gridcell] :is(button, span)')]
    .filter((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      const cell = element.closest('[role=gridcell]')!.getBoundingClientRect();
      return element.checkVisibility() && (top < cell.top - 1 || bottom > cell.bottom + 1);
    })
    .map(({ textContent }) => textContent.trim());
}

/** Whether a word of a text is on more than one line. */
function hasBrokenWord({ firstChild }: Element): boolean {
  const range = document.createRange();
  return [...(firstChild?.textContent ?? '').matchAll(/\S+/g)].some(({ 0: word, index }) => {
    range.setStart(firstChild!, index);
    range.setEnd(firstChild!, index + word.length);
    return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1;
  });
}

/** The headers that break inside a word, for want of room. */
const brokenHeaders = (example: HTMLElement): string[] =>
  [...example.querySelectorAll('[role=columnheader] .header-text')]
    .filter(hasBrokenWord)
    .map((header) => header.textContent.trim());

/* What every example of the documentation has to do (#297, D7; #861, D5). */
describe('Examples', () => {
  let logged: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logged = vi.spyOn(console, 'error');
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
  });

  afterEach(() => logged.mockRestore());

  /** Opens an example and waits for its rows, which a server may take a moment to give. */
  async function open(path: string): Promise<HTMLElement> {
    const harness = await RouterTestingHarness.create(`/${path}`);
    await harness.fixture.whenStable();
    const example = harness.routeNativeElement!;
    await vi.waitFor(
      () => expect(example.querySelectorAll('[role=gridcell]').length).toBeGreaterThan(0),
      { timeout: 3000 },
    );
    return example;
  }

  it.each(PATHS)('%s shows rows, without an error', async (path) => {
    await open(path);
    expect(logged).not.toHaveBeenCalled();
  });

  it.each(PATHS)('%s has no button as the browser draws it', async (path) => {
    expect(bareButtons(await open(path))).toEqual([]);
  });

  it.each(PATHS)('%s cuts nothing in its cells', async (path) => {
    expect(cut(await open(path))).toEqual([]);
  });

  it.each(PATHS)('%s fits a phone', async (path) => {
    const example = await open(path);
    const page = example.parentElement!;
    page.style.width = `${PHONE}px`;
    // As wide as the fonts of phones, and the same on every system that runs this.
    page.style.fontFamily = 'Arial, sans-serif';
    await nextFrames();
    expect(aroundTheGrids(example)).not.toHaveLength(0);
    await expect.poll(() => wider(aroundTheGrids(example), page)).toEqual([]);
    await expect.poll(() => brokenHeaders(example)).toEqual([]);
  });

  describe.each(['light', 'dark'])('in the %s colours', (theme) => {
    beforeEach(() => (document.documentElement.dataset['theme'] = theme));
    afterEach(() => delete document.documentElement.dataset['theme']);

    it.each(PATHS)('%s keeps the rules of WCAG', async (path) => {
      const { violations } = await axe.run(await open(path), { runOnly: WCAG });
      const found = violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => [id, html]));
      expect(found.filter(([id, html]) => !isDetailCell(id, html))).toEqual([]);
    });
  });

  it('colours checkboxes, radio buttons and sliders with the accent', () => {
    expect(getComputedStyle(document.documentElement).accentColor).not.toBe('auto');
  });
});
