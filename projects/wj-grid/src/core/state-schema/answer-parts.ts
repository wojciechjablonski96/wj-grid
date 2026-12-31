import { isPlainObject } from '../logic/plain-object';
import type { WjGridColumnFilter } from '../model/wj-grid-filter';
import type { WjGridSortKey } from '../model/wj-grid-sort';
import type { WjGridStatePart } from '../model/wj-grid-state-schema';
import { AnswerChecks } from './answer-checks';
import { filterOfItem } from './answer-filter';
import { DIRECTIONS } from './json-schema';
import type { StateOffer } from './state-offer';
import { SAME_PART, type StateParts } from './state-parts';

/** What an answer says, or what is wrong in it. */
export type AnswerReading =
  | {
      readonly parts: StateParts;
      readonly cannot: string | null;
      readonly problems?: never;
    }
  | { readonly problems: readonly string[] };

/** What an answer is read with. */
export interface AnswerContext {
  readonly offer: StateOffer;
  /** `textFold` of the language of the grid. */
  readonly fold: (text: string) => string;
  /** What the state says now, to know what an answer changes. */
  readonly now: StateParts;
  /** Whether the grid shows a pivot, which has columns, groups and a sort of its own. */
  readonly hasPivot: boolean;
}

/** Reads an answer, parsed or as text, and finds all that is wrong in it (#894, D8). */
export function readAnswer(answer: unknown, context: AnswerContext): AnswerReading {
  const root = typeof answer === 'string' ? parsed(answer) : answer;
  if (!isPlainObject(root)) {
    return { problems: ['The answer is not a JSON object.'] };
  }
  const checks = new AnswerChecks();
  const reader = new PartsReader(context, checks);
  let parts: StateParts = {};
  let cannot: string | null = null;
  for (const [name, value] of Object.entries(root)) {
    if (name === 'cannot') {
      cannot = (value ?? null) === null ? null : checks.text(value, name) || null;
    } else if (!isOffered(name, context.offer)) {
      checks.report(name, 'not in the schema.');
    } else if ((value ?? null) !== null) {
      parts = { ...parts, ...reader.read(name, value) };
    }
  }
  return checks.problems.length > 0 ? { problems: checks.problems } : { parts, cannot };
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isOffered(name: string, { ids }: StateOffer): name is WjGridStatePart {
  return Object.hasOwn(ids, name);
}

/** Reads the parts of one answer. */
class PartsReader {
  constructor(
    private readonly context: AnswerContext,
    private readonly checks: AnswerChecks,
  ) {}

  read(part: WjGridStatePart, value: unknown): StateParts {
    const list = this.checks.list(value, part);
    if (!list) {
      return {};
    }
    switch (part) {
      case 'sort':
        return this.unlessPivot(part, () => this.sort(list));
      case 'filters':
        return { filters: this.filters(list) };
      case 'groupBy':
        return this.unlessPivot(part, () => this.columnIds(list, part, this.idsOf(part)));
      case 'shownColumns':
        return this.unlessPivot(part, () => this.shownColumns(list));
    }
  }

  /** Under a pivot these parts can only stay as they are. */
  private unlessPivot<P extends Exclude<WjGridStatePart, 'filters'>>(
    part: P,
    read: () => NonNullable<StateParts[P]>,
  ): StateParts {
    const before = this.checks.problems.length;
    const value = read();
    const now = this.context.now[part];
    const isRight = this.checks.problems.length === before;
    if (isRight && this.context.hasPivot && !(now && SAME_PART[part](value, now))) {
      this.checks.report(part, 'the table shows a pivot; only filters can change.');
    }
    return { [part]: value };
  }

  private sort(list: readonly unknown[]): readonly WjGridSortKey[] {
    const { maxSortKeys } = this.context.offer;
    if (list.length > maxSortKeys) {
      this.checks.report('sort', `at most ${maxSortKeys}.`);
    }
    const seen = new Set<string>();
    return list.flatMap((value, index) => this.sortKey(value, `sort.${index}`, seen) ?? []);
  }

  private sortKey(value: unknown, place: string, seen: Set<string>): WjGridSortKey | undefined {
    const item = this.checks.object(value, place);
    if (!item) {
      return undefined;
    }
    const idPlace = `${place}.columnId`;
    const columnId = this.checks.name(item['columnId'], this.idsOf('sort'), idPlace);
    this.reportTwice(columnId, seen, idPlace);
    const names = Object.keys(DIRECTIONS);
    const direction = this.checks.name(item['direction'], names, `${place}.direction`);
    this.checks.noOthers(item, ['columnId', 'direction'], place);
    return columnId === undefined || direction === undefined
      ? undefined
      : { columnId, direction: DIRECTIONS[direction as keyof typeof DIRECTIONS] };
  }

  private filters(list: readonly unknown[]): ReadonlyMap<string, WjGridColumnFilter> {
    const { offer, fold } = this.context;
    const filters = new Map<string, WjGridColumnFilter>();
    const seen = new Set<string>();
    list.forEach((value, index) => {
      const place = `filters.${index}`;
      const item = this.checks.object(value, place);
      if (!item) {
        return;
      }
      const columnId = this.filteredColumn(item['columnId'], `${place}.columnId`, seen);
      if (columnId === undefined) {
        return;
      }
      const reading = { branches: offer.branches, fold };
      const filter = filterOfItem(item, columnId, place, reading, this.checks);
      if (filter) {
        filters.set(columnId, filter);
      }
    });
    return filters;
  }

  /** The column of an item, `undefined` also for one that another item has filtered. */
  private filteredColumn(value: unknown, place: string, seen: Set<string>): string | undefined {
    const columnId = this.checks.name(value, this.idsOf('filters'), place);
    if (columnId === undefined) {
      return undefined;
    }
    if (seen.has(columnId)) {
      const cure = 'use one item with several values, or between.';
      this.checks.report(place, `${JSON.stringify(columnId)} is already filtered; ${cure}`);
      return undefined;
    }
    seen.add(columnId);
    return columnId;
  }

  /** "Only customer and total" is a fair answer, also when customer cannot be hidden. */
  private shownColumns(list: readonly unknown[]): readonly string[] {
    const { alwaysShown } = this.context.offer;
    const hideable = this.idsOf('shownColumns');
    const known = alwaysShown === undefined ? hideable : [alwaysShown, ...hideable];
    return this.columnIds(list, 'shownColumns', known).filter((id) => id !== alwaysShown);
  }

  private columnIds(
    list: readonly unknown[],
    part: WjGridStatePart,
    offered: readonly string[],
  ): readonly string[] {
    const seen = new Set<string>();
    list.forEach((value, index) => {
      const place = `${part}.${index}`;
      this.reportTwice(this.checks.name(value, offered, place), seen, place);
    });
    return [...seen];
  }

  /** Adds an id to those that were seen, and reports one that was. */
  private reportTwice(columnId: string | undefined, seen: Set<string>, place: string): void {
    if (columnId === undefined) {
      return;
    }
    if (seen.has(columnId)) {
      this.checks.report(place, `${JSON.stringify(columnId)} is there twice.`);
    }
    seen.add(columnId);
  }

  private idsOf(part: WjGridStatePart): readonly string[] {
    return this.context.offer.ids[part] ?? [];
  }
}
