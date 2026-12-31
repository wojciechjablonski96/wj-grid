import { type Signal, computed, signal } from '@angular/core';
import { type CellValue, changedColumns, looksSame } from '../core/logic/changed-cells';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import type { WjGridCellChange } from '../core/model/wj-grid-cells-change';

/** How long a flash is, and how long it is at its full strength, in ms. */
const DURATION = 1000;
const FULL_STRENGTH = 250;
/** A flash starts again only after this time: never more than twice a second (WCAG 2.3.1). */
const SHORTEST_INTERVAL = 500;

/** How long a value asked for is waited for, in ms: an app may refuse it and say nothing. */
const WAIT_LIMIT = 60_000;

const FLASH = 'data-wj-grid-flash';

/** A row as drawn; its `key` tells it from the others of its section. */
export interface FlashRow<T> {
  readonly section: 'top' | 'data' | 'bottom';
  readonly key: unknown;
  readonly row: T;
  readonly logicalRow: number;
}

/** What {@link CellFlash} reads. */
export interface CellFlashInputs<T> {
  readonly host: HTMLElement;
  readonly isOn: Signal<boolean>;
  readonly drawnRows: Signal<readonly FlashRow<T>[]>;
  readonly drawnColumns: Signal<readonly WjGridResolvedColumn<T>[]>;
  /** The question a server answered: the rows of another one are not compared. */
  readonly question: Signal<unknown>;
  /** All the rows, and all the columns, of the app. */
  readonly rows: Signal<readonly T[]>;
  readonly columns: Signal<readonly WjGridResolvedColumn<T>[]>;
  readonly rowKey: (row: T) => unknown;
  readonly isEditing: (rowKey: unknown, columnId: string) => boolean;
  /** Where a value is shown. */
  readonly elementOf: (row: FlashRow<T>, columnId: string) => HTMLElement | null;
}

/** A cell the user changed, until the app writes it (D3). */
interface SentCell<T> {
  /** What the cell had when it was last looked at. */
  readonly current: CellValue<T>;
  /** The values the app was asked to write, the last one at the end. */
  readonly wanted: readonly unknown[];
  /** When the last one was asked for, by `performance.now()`. */
  readonly askedAt: number;
}

/** Shows which cells got another value while the user could see them (#284). */
export class CellFlash<T> {
  /** The rows last drawn, by section and then by key. */
  private drawn = new Map<string, Map<unknown, T>>();
  private question: unknown;
  /** By column id, then by row key. */
  private readonly sent = new Map<string, Map<unknown, SentCell<T>>>();
  /** Rows whose changes the user just gave up. */
  private readonly takenBack = new Set<unknown>();
  /** Makes the render that follows `noteTakenBack` one that is looked at. */
  private readonly takenBackChanges = signal(0);
  private readonly running = new WeakMap<Element, Animation>();

  /** Made only while values are waited for, and again when the rows change. */
  private readonly rowsByKey = computed(
    () => new Map(this.inputs.rows().map((row) => [this.inputs.rowKey(row), row])),
  );

  private readonly columnsById = computed(
    () => new Map(this.inputs.columns().map((column) => [column.id, column])),
  );

  constructor(private readonly inputs: CellFlashInputs<T>) {}

  /** The user changes these cells; called before the app hears of it. */
  note(changes: readonly WjGridCellChange<T>[]): void {
    if (!this.inputs.isOn()) {
      return;
    }
    const askedAt = performance.now();
    for (const { row, columnId, value } of changes) {
      const cells = this.sent.get(columnId) ?? new Map<unknown, SentCell<T>>();
      const key = this.inputs.rowKey(row);
      const wanted = [...(cells.get(key)?.wanted ?? []), value];
      const current = { value: this.columnsById().get(columnId)?.stored(row), row };
      cells.set(key, { current, wanted, askedAt });
      this.sent.set(columnId, cells);
    }
  }

  /** The app takes back what the user changed in this row, if it does so at once. */
  noteTakenBack(row: T): void {
    const key = this.inputs.rowKey(row);
    this.takenBack.add(key);
    this.sent.forEach((cells) => cells.delete(key));
    this.takenBackChanges.update((count) => count + 1);
  }

  /** The elements that show another value since the last call; run after each render. */
  changedElements(): readonly HTMLElement[] {
    this.takenBackChanges();
    if (!this.inputs.isOn()) {
      this.drawn.clear();
      this.sent.clear();
      this.takenBack.clear();
      return [];
    }
    const own = this.writtenForUser();
    const old = this.drawn;
    const isSameQuestion = this.inputs.question() === this.question;
    this.question = this.inputs.question();
    this.drawn = new Map();
    const elements = new Set<HTMLElement>();
    for (const drawnRow of this.inputs.drawnRows()) {
      const { section, key, row } = drawnRow;
      const rows = this.drawn.get(section) ?? new Map<unknown, T>();
      this.drawn.set(section, rows.set(key, row));
      const before = isSameQuestion ? old.get(section)?.get(key) : undefined;
      if (before !== undefined) {
        this.changedIn(drawnRow, before, own).forEach((element) => elements.add(element));
      }
    }
    this.takenBack.clear();
    // In a hidden grid nobody saw it.
    return this.inputs.host.getClientRects().length > 0 ? [...elements] : [];
  }

  /** Where the row shows another value than `before`, which the user does not know of. */
  private changedIn(
    drawnRow: FlashRow<T>,
    before: T,
    own: ReadonlyMap<string, ReadonlySet<unknown>>,
  ): readonly HTMLElement[] {
    const { section, key, row } = drawnRow;
    const isData = section === 'data';
    if (isData && this.takenBack.has(key)) {
      return [];
    }
    return changedColumns(this.inputs.drawnColumns(), before, row)
      .filter(({ id }) => !isData || !(own.get(id)?.has(key) || this.inputs.isEditing(key, id)))
      .map(({ id }) => this.inputs.elementOf(drawnRow, id))
      .filter((element) => element !== null);
  }

  flash(elements: readonly HTMLElement[]): void {
    if (elements.length === 0) {
      return;
    }
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hasSystemColors = matchMedia('(forced-colors: active)').matches;
    for (const element of elements) {
      const last = this.running.get(element);
      const isTooSoon = last && Number(last.currentTime) < SHORTEST_INTERVAL;
      // An error has a line of its own there, which would fade.
      if (isTooSoon || (hasSystemColors && element.classList.contains('invalid'))) {
        continue;
      }
      last?.cancel();
      element.setAttribute(FLASH, '');
      const fade = [
        { opacity: 1 },
        { opacity: 1, offset: FULL_STRENGTH / DURATION },
        { opacity: 0 },
      ];
      // Not a CSS animation: that starts again whenever a sort moves the row in the DOM.
      const animation = element.animate(isStill ? { opacity: [1, 1] } : fade, {
        duration: DURATION,
        pseudoElement: '::before',
      });
      this.running.set(element, animation);
      animation.onfinish = () => {
        element.removeAttribute(FLASH);
        this.running.delete(element);
      };
    }
  }

  /** The cells that got the value the user asked for, by column id and row key. */
  private writtenForUser(): ReadonlyMap<string, ReadonlySet<unknown>> {
    const written = new Map<string, Set<unknown>>();
    if (this.sent.size === 0) {
      return written;
    }
    for (const [columnId, cells] of this.sent) {
      const column = this.columnsById().get(columnId);
      const keys = [...cells].filter(([key, cell]) => {
        const row = this.rowsByKey().get(key);
        const isWaitedFor = performance.now() - cell.askedAt < WAIT_LIMIT;
        const answer =
          column && row !== undefined && isWaitedFor ? answerTo(cell, column, row) : 'gone';
        if (answer === 'gone' || (answer !== null && answer.wanted.length === 0)) {
          cells.delete(key);
        } else if (answer !== null) {
          cells.set(key, answer);
        }
        return answer !== null && answer !== 'gone' && answer.isWanted;
      });
      written.set(columnId, new Set(keys.map(([key]) => key)));
      if (cells.size === 0) {
        this.sent.delete(columnId);
      }
    }
    return written;
  }
}

/** What is left to wait for once the cell has another value; `null` while it has the same. */
function answerTo<T>(
  { current, wanted, askedAt }: SentCell<T>,
  column: WjGridResolvedColumn<T>,
  row: T,
): (SentCell<T> & { readonly isWanted: boolean }) | null {
  const now = { value: column.stored(row), row };
  if (looksSame(column, now, current)) {
    return null;
  }
  const answered = wanted.findIndex((value) => looksSame(column, now, { value, row }));
  const isWanted = answered >= 0;
  return { current: now, wanted: isWanted ? wanted.slice(answered + 1) : [], askedAt, isWanted };
}
