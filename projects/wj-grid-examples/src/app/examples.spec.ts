import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import axe from 'axe-core';

import { routes } from './routes';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The cell of a detail has the name of its row, and its text is another: a decision of #293 (D3). */
const isDetailCell = (rule: string, html: string): boolean =>
  rule === 'label-content-name-mismatch' && html.includes('data-wj-grid-detail');

/* What every example of the documentation has to do (#297, D7). */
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

  it.each(routes.map(({ path }) => path!))('%s shows rows, without an error', async (path) => {
    await open(path);
    expect(logged).not.toHaveBeenCalled();
  });

  it.each(routes.map(({ path }) => path!))('%s keeps the rules of WCAG', async (path) => {
    const { violations } = await axe.run(await open(path), { runOnly: WCAG });
    const found = violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => [id, html]));
    expect(found.filter(([id, html]) => !isDetailCell(id, html))).toEqual([]);
  });
});
