import { type WritableSignal, computed, signal } from '@angular/core';
import type { FindColumn, FindPort, FindRow } from '../../core/contracts/find-port';
import { WJ_GRID_EN } from '../../core/i18n/wj-grid-texts';
import { FindSession } from './find-session';

/* The matches, the current one and what is said (#882, D5 to D8 and D15), without a grid. */

interface Person {
  readonly id: number;
  readonly name: string;
  readonly ward: string;
}

const PEOPLE: readonly Person[] = [
  { id: 1, name: 'Anna Rossi', ward: 'Ward 3' },
  { id: 2, name: 'Bruno Neri', ward: 'Ward 1' },
  { id: 3, name: 'Carla Rossi', ward: 'Rossi  wing' },
];

const NAME: FindColumn = {
  id: 'name',
  header: 'Name',
  namesRow: true,
  place: 0,
  text: (row) => (row as Person).name,
};
const WARD: FindColumn = {
  id: 'ward',
  header: 'Ward',
  namesRow: false,
  place: 1,
  text: (row) => (row as Person).ward,
};

class FakePort implements FindPort {
  readonly people: WritableSignal<readonly Person[]> = signal(PEOPLE);
  readonly columns = signal<readonly FindColumn[]>([NAME, WARD]);
  readonly isCardWhole = signal(false);
  readonly hasMoreRows = signal(false);
  readonly canPaintText = signal(true);
  readonly rows = computed<readonly FindRow[]>(() =>
    this.people().map((row) => ({ section: 'data', key: row.id, row })),
  );
  readonly host = document.createElement('div');
  readonly intl = { texts: signal(WJ_GRID_EN.texts), locale: signal('en') };
  readonly said: string[] = [];
  readonly shown: string[] = [];
  readonly announcer = {
    announce: (text: string) => this.said.push(text),
    announceLater: (text: () => string) => this.said.push(`later: ${text()}`),
  };
  inView = 0;
  canShow = true;
  hasNames = true;
  covered = '';

  bind(): () => void {
    return () => undefined;
  }
  coverOf({ key }: FindRow): (columnId: string) => boolean {
    return (columnId) => `${key} ${columnId}` === this.covered;
  }
  firstInView(): number {
    return this.inView;
  }
  drawn(): readonly [] {
    return [];
  }
  show({ key }: FindRow, columnId: string | null): boolean {
    this.shown.push(`${key} ${columnId}`);
    return this.canShow;
  }
  nameOf({ row }: FindRow): string {
    return this.hasNames ? (row as Person).name : '';
  }
}

function start(needle: string): {
  port: FakePort;
  text: WritableSignal<string>;
  session: FindSession;
} {
  const port = new FakePort();
  const text = signal(needle);
  return { port, text, session: new FindSession(port, text) };
}

describe('the matches of a find (#882, D1 to D5)', () => {
  it('are counted, and nothing is said of a blank text', () => {
    const { session, text } = start('rossi');
    expect(session.count()).toBe('3 matches');
    text.set('anna');
    expect(session.count()).toBe('1 match');
    text.set('nobody');
    expect(session.count()).toBe('No matches');
    expect(session.hasMatches()).toBe(false);
    text.set('  ');
    expect(session.count()).toBe('');
  });

  it('are said to be of the loaded rows when others are not here', () => {
    const { session, text, port } = start('rossi');
    port.hasMoreRows.set(true);
    expect(session.count()).toBe('3 matches in the loaded rows');
    session.next();
    expect(session.count()).toBe('1 of 3 in the loaded rows');
    text.set('nobody');
    expect(session.count()).toBe('No matches in the loaded rows');
  });

  it('know the cells they are in', () => {
    const { session, port } = start('rossi');
    expect(session.matchAt(0, 'name')).toBe(0);
    expect(session.matchAt(0, 'ward')).toBe(-1);
    expect(session.matchAt(2, 'ward')).toBe(2);
    expect(session.matchAt(2, 'gone')).toBe(-1);
    port.covered = '3 name';
    port.columns.set([WARD, NAME]);
    expect(session.matchAt(2, 'name')).toBe(-1);
    expect(session.matchAt(2, 'ward')).toBe(1);
  });

  it('are found over the white space of a text', () => {
    expect(start('rossi wing').session.count()).toBe('1 match');
  });

  it('are one for each card that the app draws', () => {
    const { session, port } = start('rossi');
    port.isCardWhole.set(true);
    expect(session.count()).toBe('2 matches');
    expect(session.matchAt(2, null)).toBe(1);
    session.previous();
    expect(port.shown).toEqual(['3 null']);
    expect(port.said).toEqual(['2 of 2: Carla Rossi']);
    port.hasNames = false;
    session.previous();
    expect(port.said.at(-1)).toBe('1 of 2');
  });
});

describe('the current match (#882, D6 and D8)', () => {
  it('goes on from the first row in view, and round', () => {
    const { session, port } = start('rossi');
    port.inView = 1;
    session.next();
    session.next();
    session.next();
    expect(port.shown).toEqual(['3 name', '3 ward', '1 name']);
    session.previous();
    expect(port.shown.at(-1)).toBe('3 ward');
    expect(session.current()).toBe(2);
  });

  it('goes back from the first row in view', () => {
    const { session, port } = start('rossi');
    port.inView = 2;
    session.previous();
    expect(port.shown).toEqual(['1 name']);
  });

  it('is looked up again when the rows or the columns move', () => {
    const { session, port } = start('rossi');
    session.next();
    port.people.set([...PEOPLE].reverse());
    expect(session.count()).toBe('3 of 3');
    port.columns.set([WARD, NAME]);
    expect(session.count()).toBe('3 of 3');
    session.previous();
    expect(port.shown.at(-1)).toBe('3 name');
  });

  it('is the card of its cell when the app draws the cards', () => {
    const { session, port } = start('rossi');
    port.inView = 2;
    session.next();
    session.next();
    expect(port.shown.at(-1)).toBe('3 ward');
    port.isCardWhole.set(true);
    expect(session.count()).toBe('2 of 2');
  });

  it('is the first in its row when a card of the app becomes cells', () => {
    const { session, port } = start('rossi');
    port.isCardWhole.set(true);
    session.previous();
    port.isCardWhole.set(false);
    expect(session.count()).toBe('2 of 3');
    port.covered = '3 name';
    port.columns.set([WARD, NAME]);
    expect(session.count()).toBe('2 of 2');
    port.people.update(([anna, bruno, carla]) => [anna, bruno, { ...carla, name: '', ward: '' }]);
    expect(session.current()).toBe(-1);
  });

  it('ends with its row, its text or its column', () => {
    const { session, port } = start('rossi');
    session.next();
    port.people.set(PEOPLE.slice(1));
    expect(session.current()).toBe(-1);
    expect(session.count()).toBe('2 matches');
    session.next();
    port.people.set([{ ...PEOPLE[2], name: 'Carla Neri' }]);
    expect(session.count()).toBe('1 match');
    session.next();
    port.columns.set([NAME]);
    expect(session.count()).toBe('No matches');
  });

  it('ends with a new needle, but not with a space more', () => {
    const { session, text } = start('rossi');
    session.next();
    text.set('Rossi ');
    expect(session.count()).toBe('1 of 3');
    text.set('ross');
    expect(session.count()).toBe('3 matches');
  });

  it('stays when the grid cannot go there, and nothing is said', () => {
    const { session, port } = start('rossi');
    port.canShow = false;
    session.next();
    expect(session.current()).toBe(-1);
    expect(port.said).toEqual([]);
  });
});

describe('what a find says (#882, D15)', () => {
  it('is the count after typing, with the delay of the grid', () => {
    const { session, port } = start('rossi');
    session.sayCount();
    expect(port.said).toEqual(['later: 3 matches']);
  });

  it('is the place, the row, the column and the text of a match', () => {
    const { session, port, text } = start('ward 3');
    session.next();
    expect(port.said).toEqual(['1 of 1: Anna Rossi, Ward: Ward 3']);
    text.set('anna');
    session.next();
    expect(port.said.at(-1)).toBe('1 of 1: Name: Anna Rossi');
  });

  it('is that nothing is found, at each try', () => {
    const { session, port, text } = start('nobody');
    session.next();
    session.previous();
    expect(port.said).toEqual(['No matches', 'No matches']);
    text.set('');
    session.next();
    expect(port.said).toHaveLength(2);
    expect(port.shown).toEqual([]);
  });
});
