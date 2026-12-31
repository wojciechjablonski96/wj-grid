import { ErrorHandler } from '@angular/core';
import {
  COSTS,
  SALES,
  SHOPS,
  chart,
  chartBeside,
  chartButton,
  chartGroup,
  chartStatus,
  drawingLabel,
  drawnChart,
  fakeClock,
  legend,
  markCells,
  pass,
  sentences,
  shops,
  showChart,
  showShops,
} from './testing/chart-host';
import { cell, settle } from './testing/grid-dom';

/* What a chart does with less of its cells, and with its box and its page (#891). */

const drawing = (): SVGElement => chart().querySelector('svg[role="img"]')!;

/** Where the names of the places are, from the left. */
const placesAcross = (): string[] =>
  [...drawing().querySelectorAll('text')]
    .filter(({ textContent }) => SHOPS.some(({ city }) => city === textContent!.trim()))
    .sort((one, other) => one.getBoundingClientRect().left - other.getBoundingClientRect().left)
    .map(({ textContent }) => textContent!.trim());

/** Waits for what the browser tells of a size or of an attribute. */
async function frames(): Promise<void> {
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  await settle();
}

describe('a chart with less of its cells', () => {
  it('draws the series that are left when the first six are gone', async () => {
    const { host } = await showChart((one) => {
      one.rows.set(shops(8));
      one.open.set(true);
    });
    fakeClock();
    await markCells([0, SALES], [7, COSTS]);
    await pass(100);
    chartButton('Swap rows and columns')!.click();
    await pass(100);
    host.rows.set(shops(8).slice(6));
    await settle();
    await pass(1000);
    expect(legend()).toEqual(['City 7', 'City 8']);
    expect(drawingLabel()).toContain('City 7, City 8');
    expect(sentences()).toEqual(['6 of 8 rows are not in the grid now.']);
  });

  it('says what is gone when there is no room to draw the rest', async () => {
    fakeClock();
    const { host } = await drawnChart((one) => one.chartWidth.set('1rem'));
    host.rows.set(SHOPS.slice(1));
    await settle();
    await pass(1000);
    expect(drawingLabel()).toBeNull();
    expect(sentences()).toEqual(['1 of 3 rows is not in the grid now.']);
  });

  it('has the message in words with its name, for those it opens on', async () => {
    const { host } = await showChart();
    host.open.set(true);
    await settle();
    const group = chart().querySelector('[tabindex="-1"]')!;
    const status = chart().querySelector('[role="status"]')!;
    expect(chartStatus()).not.toBe('');
    expect(group.getAttribute('aria-describedby')).toBe(status.id);
  });
});

describe('the box of a drawing', () => {
  it('keeps the focus when it scrolls no more, and is a stop until it leaves', async () => {
    const { host } = await showChart((one) => {
      one.rows.set(shops(40));
      one.type.set('bars');
    });
    await markCells([0, SALES], [39, SALES]);
    host.open.set(true);
    await frames();
    const box = chart().querySelector<HTMLElement>('[tabindex="0"]')!;
    box.focus();
    host.rows.set(shops(3));
    await vi.waitFor(() => expect(sentences()).toHaveLength(1));
    await frames();
    expect(box.scrollHeight).toBe(box.clientHeight);
    expect(document.activeElement).toBe(box);
    box.blur();
    await settle();
    expect(box.hasAttribute('tabindex')).toBe(false);
  });

  it('is drawn again when the page changes its direction', async () => {
    onTestFinished(() => document.documentElement.removeAttribute('dir'));
    await drawnChart();
    await frames();
    expect(placesAcross()).toEqual(['Bergen', 'Porto', 'Oslo']);
    document.documentElement.dir = 'rtl';
    await frames();
    expect(placesAcross()).toEqual(['Oslo', 'Porto', 'Bergen']);
  });

  it('is a stop still when the window is left and it has the focus there', async () => {
    const { host } = await showChart((one) => {
      one.rows.set(shops(40));
      one.type.set('bars');
    });
    await markCells([0, SALES], [39, SALES]);
    host.open.set(true);
    await frames();
    const box = chart().querySelector<HTMLElement>('[tabindex="0"]')!;
    box.focus();
    host.rows.set(shops(3));
    await vi.waitFor(() => expect(sentences()).toHaveLength(1));
    // What a browser does: the element is still the active one, and does not match any more.
    vi.spyOn(box, 'matches').mockReturnValue(false);
    box.dispatchEvent(new FocusEvent('blur'));
    await settle();
    expect(box.hasAttribute('tabindex')).toBe(true);
  });

  it('is not drawn again for a change of the page that is none for it', async () => {
    onTestFinished(() => document.documentElement.removeAttribute('style'));
    await drawnChart();
    await frames();
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext');
    onTestFinished(() => canvas.mockRestore());
    document.documentElement.style.setProperty('--app-scroll', '1');
    await frames();
    expect(canvas).not.toHaveBeenCalled();
    document.documentElement.style.fontSize = '20px';
    await frames();
    expect(canvas).toHaveBeenCalled();
  });

  it('is drawn where the page tells nothing of its fonts', async () => {
    Object.defineProperty(document, 'fonts', { value: undefined, configurable: true });
    onTestFinished(() => {
      Reflect.deleteProperty(document, 'fonts');
    });
    const { fixture } = await showChart();
    const error = vi.spyOn(fixture.debugElement.injector.get(ErrorHandler), 'handleError');
    await markCells([0, SALES], [2, COSTS]);
    fixture.componentInstance.open.set(true);
    await frames();
    expect(drawingLabel()).not.toBeNull();
    expect(error).not.toHaveBeenCalled();
  });

  it('is drawn again when a font arrives', async () => {
    await drawnChart();
    await frames();
    const measure = vi.spyOn(CanvasRenderingContext2D.prototype, 'measureText');
    document.fonts.dispatchEvent(new Event('loadingdone'));
    await settle();
    expect(measure).toHaveBeenCalled();
    measure.mockRestore();
  });
});

describe('a chart that goes', () => {
  it('gives the focus back to the cell from a shadow root too', async () => {
    const { host } = await drawnChart();
    const element = chart();
    const root = document.createElement('div');
    onTestFinished(() => root.remove());
    document.body.append(root);
    root.attachShadow({ mode: 'open' }).append(element);
    element.querySelector<HTMLElement>('[tabindex="-1"]')!.focus();
    expect(document.activeElement).toBe(root);
    host.open.set(false);
    await settle();
    expect(document.activeElement).toBe(cell(4, COSTS));
  });

  it('closes when its grid is destroyed before it', async () => {
    const { fixture, host } = await showShops();
    await markCells([0, SALES], [2, COSTS]);
    await chartBeside(host.grid());
    expect(chartGroup()).not.toBeNull();
    fixture.destroy();
    await settle();
    expect(chartGroup()).toBeNull();
  });

  it('leaves no timer behind', async () => {
    fakeClock();
    const { host } = await drawnChart();
    await pass(1000);
    const others = vi.getTimerCount();
    host.rows.set(SHOPS.slice(1));
    await settle();
    expect(vi.getTimerCount()).toBe(others + 1);
    host.hasChart.set(false);
    await settle();
    expect(vi.getTimerCount()).toBe(others);
  });
});
