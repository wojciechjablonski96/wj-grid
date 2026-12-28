import { Injectable, LOCALE_ID, computed, inject, signal } from '@angular/core';

import { WJ_GRID_EN, WjGridTextSet, WjGridTexts } from '../i18n/wj-grid-texts';

/**
 * The words and the locale of every grid in the app. Both are signals: a change re-renders open
 * grids, with no reload.
 *
 * Until {@link WjGridIntl.use} is called the grid speaks English and formats with the app's
 * `LOCALE_ID`.
 *
 * - Switch language at runtime: `inject(WjGridIntl).use(WJ_GRID_IT)`, for example from an
 *   `effect` on the app's active language.
 * - Change one key and keep the rest: `use(WJ_GRID_IT, { yes: 'Vero' })`.
 * - Set an app-wide default:
 *   `provideAppInitializer(() => inject(WjGridIntl).use(WJ_GRID_IT))`.
 * - Another language: build a {@link WjGridTextSet} with every key of {@link WjGridTexts}; a key
 *   that needs parameters is a function.
 */
@Injectable({ providedIn: 'root' })
export class WjGridIntl {
  private readonly current = signal<WjGridTextSet>({
    locale: inject(LOCALE_ID),
    texts: WJ_GRID_EN.texts,
  });

  /** The texts in use. */
  readonly texts = computed(() => this.current().texts);
  /** The locale that formats dates and numbers. */
  readonly locale = computed(() => this.current().locale);

  /** Uses a text set and its locale, with some keys replaced; both change in one write. */
  use(set: WjGridTextSet, overrides?: Partial<WjGridTexts>): void {
    this.current.set({ locale: set.locale, texts: { ...set.texts, ...overrides } });
  }
}
