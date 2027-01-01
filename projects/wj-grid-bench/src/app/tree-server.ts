import type { WjGridTreePage, WjGridTreeRequest } from '@wojciechjablonski/grid-angular';

import type { MeasureRow } from './grid-measure';

/** The rows of a block, and how many of each folder are here. */
export const BLOCK = 50;

/** The folders whose first rows are here, next to {@link FIRST_FOLDER} (#885). */
const FILLED_FOLDERS = 200;
const FOLDERS = FILLED_FOLDERS + 1;

/**
 * The folder at the top: nothing in it is here until the server sends its block. Its id, and those
 * after it, are of no row of the page, or the grid would take one for the other.
 */
export const FIRST_FOLDER = 1_000_000;
const FIRST_ROW = FIRST_FOLDER + FOLDERS;

/** What a folder has on the server, twice what is here. */
const ROWS_IN_FOLDER = 2 * BLOCK;

type Page = WjGridTreePage<MeasureRow>;

interface Call {
  readonly parentId: WjGridTreeRequest['parentId'];
  readonly answer: (page: Page) => void;
}

/** The server of a tree, which answers only when it is told to. */
export class TreeServer {
  private readonly calls: Call[] = [];

  /** @param cells the rows whose cells those of the tree have, in turn. */
  constructor(private readonly cells: readonly MeasureRow[]) {}

  /** The id of the folder of a row; `null` for a folder. */
  static folderOf({ id }: MeasureRow): number | null {
    return id < FIRST_ROW ? null : FIRST_FOLDER + Math.floor((id - FIRST_ROW) / ROWS_IN_FOLDER);
  }

  static childCount({ id }: MeasureRow): number {
    return id < FIRST_ROW ? ROWS_IN_FOLDER : 0;
  }

  load({ parentId }: WjGridTreeRequest): Promise<Page> {
    return new Promise((answer) => this.calls.push({ parentId, answer }));
  }

  /** The folders but the first, and the first block of each: 10,000 rows in 200 contents. */
  filledFolders(): readonly MeasureRow[] {
    const folders = this.filledIds();
    return [...folders.map((id) => this.row(id)), ...folders.flatMap((id) => this.firstRows(id))];
  }

  /** The keys of those folders, all open. */
  openFolders(): Readonly<Record<string, boolean>> {
    return Object.fromEntries(this.filledIds().map((id) => [id, true]));
  }

  /** Answers who asked for the top: with the first folder, as if it were alone. */
  sendTop(): void {
    this.answer(null, { rows: [this.row(FIRST_FOLDER)], total: 1 });
  }

  /** Answers who asked for the first folder: with its first block. */
  sendBlock(): void {
    this.answer(FIRST_FOLDER, { rows: this.firstRows(FIRST_FOLDER), total: ROWS_IN_FOLDER });
  }

  private filledIds(): readonly number[] {
    return Array.from({ length: FILLED_FOLDERS }, (_, index) => FIRST_FOLDER + 1 + index);
  }

  private answer(parentId: Call['parentId'], page: Page): void {
    const call = this.calls.find((one) => one.parentId === parentId);
    if (!call) {
      throw new Error('wjGridBench: no work measured');
    }
    call.answer(page);
  }

  private firstRows(folder: number): readonly MeasureRow[] {
    const first = FIRST_ROW + (folder - FIRST_FOLDER) * ROWS_IN_FOLDER;
    return Array.from({ length: BLOCK }, (_, index) => this.row(first + index));
  }

  private row(id: number): MeasureRow {
    return { id, cells: this.cells[id % this.cells.length].cells };
  }
}
