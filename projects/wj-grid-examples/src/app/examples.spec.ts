import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import axe from 'axe-core';

import { routes } from './routes';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/* What every example of the documentation has to do (#297, D7). */
describe('Examples', () => {
  let logged: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logged = vi.spyOn(console, 'error');
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
  });

  afterEach(() => logged.mockRestore());

  it.each(routes.map(({ path }) => path!))('%s shows rows, without an error', async (path) => {
    const harness = await RouterTestingHarness.create(`/${path}`);
    await harness.fixture.whenStable();

    const example = harness.routeNativeElement!;
    expect(example.querySelectorAll('[role=gridcell]').length).toBeGreaterThan(0);
    expect(logged).not.toHaveBeenCalled();
  });

  it.each(routes.map(({ path }) => path!))('%s keeps the rules of WCAG', async (path) => {
    const harness = await RouterTestingHarness.create(`/${path}`);
    await harness.fixture.whenStable();

    const { violations } = await axe.run(harness.routeNativeElement!, { runOnly: WCAG });
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  });
});
