import { LOCALE_ID, effect } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { WjGridIntl } from './wj-grid-intl';
import { WJ_GRID_CHART_EN, WJ_GRID_CHART_IT, type WjGridChartTexts } from '../i18n/chart-texts';
import { WJ_GRID_EN, WJ_GRID_IT, WjGridTextSet } from '../i18n/wj-grid-texts';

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
    expect(seen.filter((text) => text.startsWith('it ') && !text.endsWith('Sì'))).toEqual([]);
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

  it('names the cell shown in place of the cards (#328, D8)', () => {
    const { rowsLoading, noRows, noMatchingRows, rowsFailed } = WJ_GRID_EN.texts;
    expect([rowsLoading, noRows, noMatchingRows, rowsFailed]).toEqual([
      'Loading',
      'No rows',
      'No rows match the filters',
      'Could not load the rows',
    ]);
    expect(WJ_GRID_IT.texts.noRows).toBe('Nessuna riga');
  });

  it('names End in the keys of resize mode', () => {
    expect(WJ_GRID_EN.texts.resizeStarted('Name')).toContain('End fits');
    expect(WJ_GRID_IT.texts.resizeStarted('Nome')).toContain('Fine per adattare');
  });

  it("names the column in its menu's label", () => {
    expect(WJ_GRID_EN.texts.menuLabel('Name')).toBe('Name column menu');
    expect(WJ_GRID_IT.texts.menuLabel('Nome')).toBe('Menu della colonna Nome');
  });

  it('names the column in the chooser buttons and positions', () => {
    expect(WJ_GRID_EN.texts.chooserMoveUp('Date')).toBe('Move Date up');
    expect(WJ_GRID_IT.texts.chooserMoveDown('Data')).toBe('Sposta Data giù');
    expect(WJ_GRID_EN.texts.chooserPosition('Date', 2, 9)).toBe('Date, position 2 of 9');
  });

  it('names the kept group that stops a move (#447)', () => {
    expect(WJ_GRID_EN.texts.keptInGroup('Contact')).toBe('stays in group Contact');
    expect(WJ_GRID_IT.texts.keptInGroup('Contatti')).toBe('resta nel gruppo Contatti');
  });

  it('names groups shown and hidden from the chooser and the menu (#450)', () => {
    const en = WJ_GRID_EN.texts;
    const italian = WJ_GRID_IT.texts;

    expect(en.menuHideGroup('Shift')).toBe('Hide group Shift');
    expect(en.groupHidden('Shift')).toBe('Shift hidden');
    expect(en.groupShown('Shift')).toBe('Shift shown');
    expect(en.chooserShownOpening('Start', 'Shift')).toBe('Start shown, Shift opened');
    expect(en.chooserShownClosing('Hours', 'Shift')).toBe('Hours shown, Shift closed');
    expect(en.chooserShownOpening('May', '2025 and Q2', 2)).toBe('May shown, 2025 and Q2 opened');
    expect(italian.menuHideGroup('Turno')).toBe('Nascondi gruppo Turno');
    expect(italian.groupHidden('Turno')).toBe('Turno nascosto');
    expect(italian.groupShown('Turno')).toBe('Turno mostrato');
    expect(italian.chooserShownOpening('Inizio', 'Turno')).toBe('Inizio mostrata, Turno aperto');
    expect(italian.chooserShownClosing('Ore', 'Turno')).toBe('Ore mostrata, Turno chiuso');
    expect(italian.chooserShownOpening('Maggio', '2025 e T2', 2)).toBe(
      'Maggio mostrata, 2025 e T2 aperti',
    );
    expect(italian.chooserShownClosing('Totale', '2025 e T2', 2)).toBe(
      'Totale mostrata, 2025 e T2 chiusi',
    );
  });

  it('places a moved group by one column or a range of columns (#447)', () => {
    const en = WJ_GRID_EN.texts;
    const italian = WJ_GRID_IT.texts;

    expect(en.menuMoveGroup('Contact')).toBe('Move group Contact');
    expect(en.groupPosition('Contact', 1, 2, 5)).toBe('Group Contact, column 2 of 5');
    expect(en.groupMoved('Contact', 2, 2, 5)).toBe('Group Contact moved to columns 2 to 3 of 5');
    expect(en.groupMoveCancelled('Contact', 1, 2, 5)).toBe(
      'Move cancelled, group Contact stays in column 2 of 5',
    );
    expect(en.groupMoveStarted('Contact', 2, 1, 5)).toContain('columns 1 to 2 of 5');
    expect(italian.menuMoveGroup('Contatti')).toBe('Sposta gruppo Contatti');
    expect(italian.groupPosition('Contatti', 2, 2, 5)).toBe(
      'Gruppo Contatti, colonne da 2 a 3 di 5',
    );
    expect(italian.groupMoved('Contatti', 1, 2, 5)).toBe(
      'Gruppo Contatti spostato alla colonna 2 di 5',
    );
    expect(italian.groupMoved('Contatti', 2, 2, 5)).toBe(
      'Gruppo Contatti spostato alle colonne da 2 a 3 di 5',
    );
    expect(italian.groupMoveCancelled('Contatti', 1, 2, 5)).toBe(
      'Spostamento annullato, il gruppo Contatti resta nella colonna 2 di 5',
    );
    expect(italian.groupMoveCancelled('Contatti', 2, 2, 5)).toContain(
      'nelle colonne da 2 a 3 di 5',
    );
  });

  it('announces a toggled group with a plural count of its shown columns (#264)', () => {
    expect(WJ_GRID_EN.texts.groupExpanded('Shift', 3)).toBe('Shift expanded, 3 columns shown');
    expect(WJ_GRID_EN.texts.groupCollapsed('Shift', 1)).toBe('Shift collapsed, 1 column shown');
    expect(WJ_GRID_IT.texts.groupExpanded('Turno', 3)).toBe(
      'Turno: gruppo espanso, 3 colonne mostrate',
    );
    expect(WJ_GRID_IT.texts.groupCollapsed('Turno', 1)).toBe(
      'Turno: gruppo compresso, 1 colonna mostrata',
    );
  });

  it("formats a column's share with Intl on the set's own locale", () => {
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

  it('counts one loaded row in the singular', () => {
    expect(WJ_GRID_EN.texts.rowsLoaded(1, null)).toBe('1 row loaded');
    expect(WJ_GRID_IT.texts.rowsLoaded(1, null)).toBe('1 riga caricata');
    expect(WJ_GRID_IT.texts.rowsLoaded(2, null)).toBe('2 righe caricate');
  });

  it('counts one loaded row or group in the singular, also of a known total (#990)', () => {
    const { rowsLoaded, groupsLoaded } = WJ_GRID_IT.texts;
    expect([rowsLoaded(1, 200), rowsLoaded(50, 1200)]).toEqual([
      '1 riga caricata su 200',
      `50 righe caricate su ${(1200).toLocaleString('it')}`,
    ]);
    expect([groupsLoaded(1, 5), groupsLoaded(2, 5)]).toEqual([
      '1 gruppo caricato su 5',
      '2 gruppi caricati su 5',
    ]);
  });

  it('speaks of a row without a name in whole sentences (#990)', () => {
    const spoken = ({ texts }: WjGridTextSet) => [
      texts.rowTreeOpened('', 3),
      texts.rowTreeClosed(''),
      texts.rowTreeLoad(''),
      texts.rowTreeLoading(''),
      texts.rowTreeFailed(''),
      texts.rowTreeEmpty(''),
      texts.rowTreeNoneMatch('', 1),
      texts.rowMoveStarted('', 2, 9, null).split('.')[0],
      texts.rowsMoved(''),
      texts.rowMoveCancelled(''),
      texts.rowsMovedTo('', 'Archivio'),
    ];
    expect(spoken(WJ_GRID_EN)).toEqual([
      'Row open, 3 rows',
      'Row closed',
      'Load the rows',
      'Loading the rows',
      'Could not load the rows',
      'No rows',
      '1 row, none matches the filters',
      'Moving the row, position 2 of 9',
      'Row moved',
      'Row not moved',
      'Row moved to Archivio',
    ]);
    expect(spoken(WJ_GRID_IT)).toEqual([
      'Riga aperta, 3 righe',
      'Riga chiusa',
      'Carica le righe',
      'Caricamento delle righe',
      'Impossibile caricare le righe',
      'Nessuna riga',
      '1 riga, nessuna corrisponde ai filtri',
      'Spostamento della riga, posizione 2 di 9',
      'Spostamento eseguito',
      'Spostamento annullato',
      'Spostamento in Archivio eseguito',
    ]);
  });

  it('says the place of a row under one without a name (#990)', () => {
    expect(WJ_GRID_EN.texts.rowPosition(2, 3, '')).toBe('position 2 of 3 under a row');
    expect(WJ_GRID_IT.texts.rowPosition(2, 3, '')).toBe('posizione 2 di 3 sotto una riga');
    expect(WJ_GRID_EN.texts.rowMoveStarted('', 2, null, '')).toContain('position 2 under a row.');
    expect(WJ_GRID_IT.texts.rowMoveStarted('', 2, null, '')).toContain(
      'posizione 2 sotto una riga.',
    );
  });

  it('writes the counts of a chart as its language does (#990)', () => {
    const counted = (words: WjGridChartTexts) => [
      words.noPie.series(12000),
      words.seriesShown(6, 12000),
      words.placesShown(1, 12000),
      words.placesShown(11000, 12000),
      words.goneRows(1, 12000),
      words.goneRows(11000, 12000),
      words.goneColumns(1, 12000),
      words.goneColumns(11000, 12000),
      words.drawingInWords({ kind: '', series: [], count: 12000, first: '', last: '' }),
    ];
    for (const text of [...counted(WJ_GRID_CHART_EN), ...counted(WJ_GRID_CHART_IT)]) {
      expect(text).not.toMatch(/\d{4}/);
    }
    expect(WJ_GRID_CHART_EN.goneRows(11000, 12000)).toContain('11,000 of 12,000 rows');
    expect(WJ_GRID_CHART_IT.goneRows(11000, 12000)).toContain('11.000 righe su 12.000');
  });
});
