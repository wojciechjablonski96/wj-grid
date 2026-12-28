import { type RowPlace, type SentGroup, addToAll, countedIn } from '../logic/place-in-groups';

/** How {@link RowPlaces} reads a row. */
export interface RowPlaceReads<T> {
  rowKey(row: T): unknown;
  /** The path of the innermost group that the values of a row give. */
  pathOf(row: T): string;
}

/**
 * Which loaded row is in which group of a server, and how many rows each group has with the
 * changes of the app (#785, D3).
 */
export class RowPlaces<T> {
  /** By row key. */
  readonly places = new Map<unknown, RowPlace>();
  /** By path; a group without a number is not there. */
  readonly counts = new Map<string, number>();
  private readonly groups = new Map<string, SentGroup>();

  constructor(private readonly reads: RowPlaceReads<T>) {}

  /** The group that has a row. */
  groupOf(row: T): string | undefined {
    return this.places.get(this.reads.rowKey(row))?.group;
  }

  /** Groups are there. One that was sent anew has the number it came with. */
  addGroups(groups: readonly SentGroup[]): void {
    for (const group of groups) {
      if (this.groups.get(group.path) !== group) {
        this.groups.set(group.path, group);
        this.counts.set(group.path, group.count);
      }
    }
  }

  /** Rows came for a group, which no other has from now on. */
  addRows(group: string, rows: readonly T[]): void {
    for (const row of rows) {
      const own = this.reads.pathOf(row);
      this.places.set(this.reads.rowKey(row), { group, cameWith: own, now: own });
    }
  }

  /** Rows of a group are not here any more; those that another group has by now stay. */
  removeRows(group: string, rows: readonly T[]): void {
    for (const row of rows) {
      if (this.groupOf(row) === group) {
        this.places.delete(this.reads.rowKey(row));
      }
    }
  }

  removeGroups(isGone: (path: string) => boolean): void {
    for (const path of [...this.groups.keys()].filter(isGone)) {
      this.groups.delete(path);
      this.counts.delete(path);
    }
  }

  /** The app changed the loaded rows. */
  change(before: readonly T[], after: readonly T[]): void {
    const changes = new Map<string, number>();
    const kept = new Set(after.map((row) => this.reads.rowKey(row)));
    before
      .map((row) => this.reads.rowKey(row))
      .filter((key) => !kept.has(key))
      .forEach((key) => this.remove(key, changes));
    after.forEach((row) => this.move(row, changes));
    changes.forEach((added, path) => {
      const count = this.counts.get(path);
      if (count !== undefined) {
        this.counts.set(path, count + added);
      }
    });
  }

  private remove(key: unknown, changes: Map<string, number>): void {
    const place = this.places.get(key);
    if (place) {
      addToAll(changes, countedIn(place, place.now), -1);
      this.places.delete(key);
    }
  }

  /** Puts a row that is new, or whose values give another group, where they say. */
  private move(row: T, changes: Map<string, number>): void {
    const key = this.reads.rowKey(row);
    const own = this.reads.pathOf(row);
    const place = this.places.get(key);
    if (place?.now === own) {
      return;
    }
    const goal = place ? countedIn(place, own) : own;
    if (place) {
      addToAll(changes, countedIn(place, place.now), -1);
    }
    addToAll(changes, goal, 1);
    const canGo = !place || this.counts.has(goal);
    this.places.set(key, canGo ? { group: goal, cameWith: own, now: own } : { ...place, now: own });
  }
}
