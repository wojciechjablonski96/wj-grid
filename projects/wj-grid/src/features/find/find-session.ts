import { type Signal, computed, linkedSignal, untracked } from '@angular/core';
import type { FindPort, FindRow } from '../../core/contracts/find-port';
import {
  findFold,
  findText,
  matchesOf,
  needleOf,
  nextMatch,
  previousMatch,
} from '../../core/logic/find-matches';
import { type SearchText, searchTexts } from '../../core/logic/quick-filter';
import { textFold } from '../../core/logic/text-fold';

type Fold = (text: string) => string;

/** A match by what it is, as its number changes with the data (#882, D8). */
interface FoundCell {
  readonly row: FindRow;
  /** `null` for a whole card. */
  readonly columnId: string | null;
}

/** One find in one grid: the matches of a text, the current one, and the way from one to the next. */
export class FindSession {
  readonly fold = computed(() => findFold(textFold(this.port.intl.locale())));

  /** What is looked for, folded; `''` while there is nothing to find. */
  readonly needle = computed(() => needleOf(this.text(), this.fold()));

  /** The places as shown of the columns, in the order the app gave them (#882, D18). */
  private readonly places = computed(() => {
    const columns = this.port.columns();
    return columns.map((_, shown) => shown).sort((a, b) => columns[a].place - columns[b].place);
  });

  /** The text of every row, by the row; read only while there is a needle. */
  private readonly texts = linkedSignal<Fold, ReadonlyMap<unknown, SearchText>>({
    source: () => this.fold(),
    computation: (fold, previous) => {
      const columns = this.port.columns();
      const inOrder = this.places().map((shown) => columns[shown]);
      const rows = this.port.rows().map(({ row }) => row);
      const kept = previous?.source === fold ? previous.value : undefined;
      const textOf = (row: unknown): string => findText(inOrder.map(({ text }) => text(row)));
      return searchTexts(rows, textOf, fold, kept);
    },
  });

  /** The number of each match, in order: `row × columns + column`. */
  readonly matches = computed<readonly number[]>(() => {
    const needle = this.needle();
    if (needle === '') {
      return [];
    }
    const [rows, columns, texts] = [this.port.rows(), this.port.columns(), this.texts()];
    return matchesOf(needle, {
      texts: rows.map(({ row }) => texts.get(row)!.folded),
      places: this.places(),
      isRowWhole: this.port.isCardWhole(),
      coverOf: (row) => {
        const isCovered = this.port.coverOf(rows[row]);
        return (place) => isCovered(columns[place].id);
      },
    });
  });

  readonly hasMatches = computed(() => this.matches().length > 0);

  /** The match the user went to; a new needle starts without one. */
  private readonly currentCell = linkedSignal<string, FoundCell | null>({
    source: () => this.needle(),
    computation: () => null,
  });

  /** Which match is the current one; -1 without one. */
  readonly current = computed(() => {
    const cell = this.currentCell();
    if (cell === null) {
      return -1;
    }
    const { section, key } = cell.row;
    const row = this.port.rows().findIndex((one) => one.key === key && one.section === section);
    if (row < 0) {
      return -1;
    }
    return cell.columnId === null ? this.firstMatchIn(row) : this.matchAt(row, cell.columnId);
  });

  /** "12 matches", or "3 of 12" once the user went to one; `''` with nothing to find. */
  readonly count = computed(() => (this.needle() === '' ? '' : this.countText()));

  constructor(
    private readonly port: FindPort,
    private readonly text: Signal<string>,
  ) {}

  /** Which match a cell is, by the place of its row; -1 for none. */
  matchAt(row: number, columnId: string | null): number {
    const columns = this.port.columns();
    const place = this.port.isCardWhole() ? 0 : columns.findIndex(({ id }) => id === columnId);
    if (place < 0) {
      return -1;
    }
    const matches = this.matches();
    const number = row * columns.length + place;
    const index = nextMatch(matches, number);
    return matches[index] === number ? index : -1;
  }

  /** What a card that was one match is when the grid becomes a table (#882, D8); -1 for none. */
  private firstMatchIn(row: number): number {
    const matches = this.matches();
    const columns = this.port.columns().length;
    const index = nextMatch(matches, row * columns);
    return Math.floor(matches[index] / columns) === row ? index : -1;
  }

  /** Goes to the match after the current one, or to the first from the row in view (#882, D6). */
  next(): void {
    const { matches, current } = this.start();
    this.goTo(nextMatch(matches, current < 0 ? this.firstInView() : matches[current] + 1));
  }

  previous(): void {
    const { matches, current } = this.start();
    this.goTo(previousMatch(matches, current < 0 ? this.firstInView() : matches[current]));
  }

  /** Says how many matches there are, once the user stops typing. */
  sayCount(): void {
    this.port.announcer.announceLater(() => untracked(this.count));
  }

  private start(): { readonly matches: readonly number[]; readonly current: number } {
    return untracked(() => ({ matches: this.matches(), current: this.current() }));
  }

  private firstInView(): number {
    return untracked(() => this.port.firstInView() * this.port.columns().length);
  }

  private goTo(index: number): void {
    untracked(() => {
      if (index < 0) {
        this.sayNothingFound();
        return;
      }
      const cell = this.cellOf(this.matches()[index]);
      if (this.port.show(cell.row, cell.columnId)) {
        this.currentCell.set(cell);
        this.port.announcer.announce(this.placeText(cell));
      }
    });
  }

  private sayNothingFound(): void {
    if (this.needle() !== '') {
      this.port.announcer.announce(this.count());
    }
  }

  private cellOf(match: number): FoundCell {
    const columns = this.port.columns();
    const row = this.port.rows()[Math.floor(match / columns.length)];
    const columnId = this.port.isCardWhole() ? null : columns[match % columns.length].id;
    return { row, columnId };
  }

  /** "3 of 12: Anna Rossi"; only the count for a card of the app whose row has no name. */
  private placeText(cell: FoundCell): string {
    const name = this.nameOf(cell);
    return name === '' ? this.count() : `${this.count()}: ${name}`;
  }

  /** "Anna Rossi, Ward: Ward 3"; the name of the row is not said twice. */
  private nameOf({ row, columnId }: FoundCell): string {
    const name = this.port.nameOf(row);
    const column = this.port.columns().find(({ id }) => id === columnId);
    if (!column) {
      return name;
    }
    const value = `${column.header}: ${column.text(row.row)}`;
    return column.namesRow || name === '' ? value : `${name}, ${value}`;
  }

  private countText(): string {
    const texts = this.port.intl.texts();
    const count = this.matches().length;
    const current = this.current();
    const text = current < 0 ? texts.findCount(count) : texts.findPlace(current + 1, count);
    return this.port.hasMoreRows() ? texts.findInLoadedRows(text) : text;
  }
}
