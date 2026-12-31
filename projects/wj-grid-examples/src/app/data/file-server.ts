import type {
  WjGridFilters,
  WjGridSortKey,
  WjGridTreePage,
  WjGridTreeRequest,
} from '@wojciechjablonski/grid-angular';

import { FILES, StoredFile } from './files';
import { passesFilter } from './passes-filter';
import { slowAnswer } from './slow-answer';

/** What the server says of a file or a folder. */
export interface FileEntry extends StoredFile {
  /** How many entries are directly in it, of those that the filters leave. */
  readonly entryCount: number;
  /** `false` for a folder that is there only for what is in it. */
  readonly isMatch: boolean;
}

/** Stands for your server. It gives what is in one folder, folders first, and filters by name. */
export class FileServer {
  /** Whether it fails. */
  isDown = false;

  /** One page of what is in a folder; of the disk for `null`. */
  readFolder(
    { parentId, filters, pageIndex, pageSize, sort }: WjGridTreeRequest,
    abortSignal: AbortSignal,
  ): Promise<WjGridTreePage<FileEntry>> {
    const found = entriesIn(parentId, filters).sort((one, other) => compare(one, other, sort[0]));
    const rows = found.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
    const rowCount = FILES.filter((file) => isMatch(file, filters)).length;
    return slowAnswer({ rows, total: found.length, rowCount }, () => this.isDown, abortSignal);
  }
}

const isMatch = (file: StoredFile, filters: WjGridFilters): boolean =>
  passesFilter(file.name, filters['name']);

/** What matches in a folder, and the folders with a match somewhere below. */
function entriesIn(folderId: string | number | null, filters: WjGridFilters): FileEntry[] {
  return FILES.filter((file) => file.folderId === folderId)
    .map((file) => ({
      ...file,
      entryCount: entriesIn(file.id, filters).length,
      isMatch: isMatch(file, filters),
    }))
    .filter((entry) => entry.isMatch || entry.entryCount > 0);
}

function compare(one: FileEntry, other: FileEntry, key: WjGridSortKey | undefined): number {
  const foldersFirst = Number(one.size !== null) - Number(other.size !== null);
  const sign = key?.direction === 'desc' ? -1 : 1;
  const bySize = key?.columnId === 'size' ? (one.size ?? 0) - (other.size ?? 0) : 0;
  return (
    foldersFirst || sign * (bySize || one.name.localeCompare(other.name, 'en', { numeric: true }))
  );
}
