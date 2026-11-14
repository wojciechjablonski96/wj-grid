import { LOCALE_ID, effect } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { WjGridIntl } from './wj-grid-intl';
import { WJ_GRID_EN, WJ_GRID_IT, WjGridTextSet } from './wj-grid-texts';

describe('WjGridIntl', () => {
  it("speaks English with the app's LOCALE_ID until a set is used", () => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'de-DE' }] });
    const intl = TestBed.inject(WjGridIntl);

    expect(intl.texts()).toEqual(WJ_GRID_EN.texts);
    expect(intl.locale()).toBe('de-DE');
  });

  it('switches texts and locale together, never one without the other', () => {
    const intl = TestBed.inject(WjGridIntl);
    const seen: string[] = [];
    TestBed.runInInjectionContext(() =>
      effect(() => seen.push(`${intl.locale()} ${intl.texts().yes}`)),
    );
    TestBed.tick();

    intl.use(WJ_GRID_IT);
    TestBed.tick();

    expect(seen.at(-1)).toBe('it Sì');
    expect(seen.filter((s) => s.startsWith('it ') && !s.endsWith('Sì'))).toEqual([]);
  });

  it('applies overrides over the set', () => {
    const intl = TestBed.inject(WjGridIntl);

    intl.use(WJ_GRID_IT, { yes: 'Vero' });

    expect(intl.texts()).toEqual({ ...WJ_GRID_IT.texts, yes: 'Vero' });
  });
});

describe('text sets', () => {
  const sets: Record<string, WjGridTextSet> = { en: WJ_GRID_EN, it: WJ_GRID_IT };
  const keys = Object.keys(WJ_GRID_EN.texts).sort();

  for (const [name, set] of Object.entries(sets)) {
    it(`${name} has every key, none empty`, () => {
      expect(Object.keys(set.texts).sort()).toEqual(keys);
      for (const value of Object.values(set.texts)) {
        expect(typeof value === 'function' || String(value).trim().length > 0).toBe(true);
      }
    });
  }

  it('names End in the keys of resize mode (D5)', () => {
    expect(WJ_GRID_EN.texts.resizeStarted('Name')).toContain('End fits');
    expect(WJ_GRID_IT.texts.resizeStarted('Nome')).toContain('Fine per adattare');
  });

  it("names the column in its menu's label (#265, § 9)", () => {
    expect(WJ_GRID_EN.texts.menuLabel('Name')).toBe('Name column menu');
    expect(WJ_GRID_IT.texts.menuLabel('Nome')).toBe('Menu della colonna Nome');
  });

  it('names the column in the chooser buttons and positions (#262, § 10)', () => {
    expect(WJ_GRID_EN.texts.chooserMoveUp('Date')).toBe('Move Date up');
    expect(WJ_GRID_IT.texts.chooserMoveDown('Data')).toBe('Sposta Data giù');
    expect(WJ_GRID_EN.texts.chooserPosition('Date', 2, 9)).toBe('Date, position 2 of 9');
  });

  it("formats a column's share with Intl on the set's own locale (D8)", () => {
    const share = (locale: string) =>
      new Intl.NumberFormat(locale, { style: 'percent' }).format(0.31);

    expect(WJ_GRID_EN.texts.columnWidth('Name', 0.31)).toBe(
      `Name, ${share('en')} of the grid width`,
    );
    expect(WJ_GRID_IT.texts.columnWidth('Nome', 0.31)).toBe(
      `Nome, ${share('it')} della larghezza della griglia`,
    );
    expect(WJ_GRID_EN.texts.widthFitted('Name', 0.31)).toBe(
      `Name fitted, ${share('en')} of the grid width`,
    );
    expect(WJ_GRID_IT.texts.widthFitted('Nome', 0.31)).toBe(
      `Nome adattata, ${share('it')} della larghezza della griglia`,
    );
  });
});
