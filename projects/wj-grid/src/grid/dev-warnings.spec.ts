import { Signal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { WJ_GRID_EN } from '../core/i18n/wj-grid-texts';
import { resolveColumn } from '../core/logic/resolve-column';
import type { WjGridColumn } from '../core/model/wj-grid-column';
import type { MockInstance } from 'vitest';
import { DevWarningInputs, warnInDevMode } from './dev-warnings';

/*
 * The dev-mode width warnings, each logged once per column and value. The other warnings are
 * asserted through the grid in the wj-grid*.spec.ts files.
 */

interface Row {
  name: string;
}

const NAME: WjGridColumn<Row> = {
  id: 'name',
  header: 'Name',
  field: 'name',
  resizable: true,
  maxWidth: 20,
};

function inputsWith(widths: Signal<Readonly<Record<string, number>>>): DevWarningInputs<Row> {
  return {
    columns: signal([NAME]),
    order: signal([]),
    widths,
    ariaLabel: signal('People'),
    ariaLabelledby: signal(undefined),
    keys: signal([0]),
    resolved: signal([resolveColumn(NAME, 'en-US', WJ_GRID_EN.texts)]),
    alwaysShown: signal('name'),
  };
}

describe('warnInDevMode widths (ADR-0007)', () => {
  let warn: MockInstance<typeof console.warn>;

  /** The warnings logged so far that contain `fragment`. */
  function warnings(fragment: string): string[] {
    return warn.mock.calls
      .map(([message]) => String(message))
      .filter((message) => message.includes(fragment));
  }

  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('warns once that a width is not a positive number', () => {
    const widths = signal<Readonly<Record<string, number>>>({ name: 0 });
    TestBed.runInInjectionContext(() => warnInDevMode(inputsWith(widths)));
    TestBed.tick();
    widths.set({ name: 0 });
    TestBed.tick();

    expect(warnings('is not a positive number')).toEqual([
      'wj-grid: widths["name"] is not a positive number; it is ignored.',
    ]);
  });

  it('warns once that a width is outside its bounds', () => {
    const widths = signal<Readonly<Record<string, number>>>({ name: 9999 });
    TestBed.runInInjectionContext(() => warnInDevMode(inputsWith(widths)));
    TestBed.tick();
    widths.set({ name: 9999 });
    TestBed.tick();

    expect(warnings('outside its bounds')).toEqual([
      'wj-grid: column "name" has a width outside its bounds; it is clamped.',
    ]);
  });
});
