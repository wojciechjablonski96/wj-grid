import { type Signal, type WritableSignal, signal, untracked } from '@angular/core';
import type {
  CombinedFilterColumn,
  CombinedFilterPort,
} from '../../core/contracts/combined-filter-port';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { WjGridCombinedFilter } from '../../core/model/wj-grid-combined-filter';
import {
  type BooleanChoice,
  type CombinedDraft,
  addCondition,
  addGroup,
  chooseColumn,
  isSameCombinedDraft,
  neighbourOf,
  openCombinedDraft,
  parentOf,
  readCombinedDraft,
  removeItem,
  setChoice,
  setJoin,
  setRow,
} from './combined-draft';
import type { ConditionDraft, DraftProblem } from './filter-draft';

/** Where focus goes after a change: an item, or the button that adds a condition to a group. */
export type EditorFocus = { readonly item: number } | { readonly addTo: number };

/** What Apply does: writes a filter, writes nothing, or stops at a problem. */
export type EditorResult =
  'unchanged' | 'problem' | { readonly filter: WjGridCombinedFilter | null };

/**
 * The state of the dialog of the filter across columns (#787, D9), which its groups share. It
 * reads the grid once, when it is made: the filter and the columns stay as they were.
 */
export class CombinedEditor {
  readonly texts: Signal<WjGridTexts>;
  readonly locale: Signal<string>;
  /** Every column: a kept item may be on one that does not filter. */
  readonly columns: readonly CombinedFilterColumn[];
  /** The columns the user can choose. */
  readonly choices: readonly CombinedFilterColumn[];

  readonly draft: Signal<CombinedDraft>;
  /** What the dialog opened with. */
  private readonly initial: CombinedDraft;
  private readonly draftNow: WritableSignal<CombinedDraft>;
  /** What stopped the last Apply, until something changes. */
  private readonly problemNow = signal<DraftProblem | null>(null);
  readonly problem = this.problemNow.asReadonly();

  constructor(
    private readonly port: CombinedFilterPort,
    private readonly moveFocus: (to: EditorFocus) => void,
  ) {
    this.texts = port.intl.texts;
    this.locale = port.intl.locale;
    this.columns = untracked(port.columns);
    this.choices = this.columns.filter(({ isFilterable }) => isFilterable);
    const types = new Map(this.choices.map(({ id, type }) => [id, type]));
    this.initial = openCombinedDraft(untracked(port.filter), types, untracked(port.fold));
    this.draftNow = signal(this.initial);
    this.draft = this.draftNow.asReadonly();
  }

  setJoin(group: number, join: string): void {
    this.change((draft) => setJoin(draft, group, join === 'or' ? 'or' : 'and'));
  }

  addCondition(group: number): void {
    const item = this.draft().nextKey;
    this.change((draft) => addCondition(draft, group));
    this.moveFocus({ item });
  }

  addGroup(group: number): void {
    const item = this.draft().nextKey;
    this.change((draft) => addGroup(draft, group));
    this.moveFocus({ item });
  }

  /** Removes an item; focus goes to the one next to it, else to the button that adds one. */
  remove(key: number): void {
    const next = neighbourOf(this.draft(), key);
    const group = parentOf(this.draft(), key);
    this.change((draft) => removeItem(draft, key));
    if (next !== null) {
      this.moveFocus({ item: next });
    } else if (group) {
      this.moveFocus({ addTo: group.key });
    }
  }

  chooseColumn(key: number, columnId: string): void {
    const type = this.choices.find(({ id }) => id === columnId)?.type ?? null;
    this.change((draft) => chooseColumn(draft, key, columnId, type));
  }

  setChoice(key: number, choice: string): void {
    this.change((draft) => setChoice(draft, key, choice as BooleanChoice));
  }

  setRow(row: ConditionDraft): void {
    this.change((draft) => setRow(draft, row));
  }

  /** Reads the draft, with the rows as their fields are now. */
  read(rows: readonly ConditionDraft[]): EditorResult {
    this.change((draft) => rows.reduce((current, row) => setRow(current, row), draft));
    if (isSameCombinedDraft(this.draft(), this.initial)) {
      return 'unchanged';
    }
    const reading = readCombinedDraft(this.draft(), this.port.fold());
    if (reading.problem) {
      this.problemNow.set(reading.problem);
      return 'problem';
    }
    return { filter: reading.filter };
  }

  private change(change: (draft: CombinedDraft) => CombinedDraft): void {
    this.problemNow.set(null);
    this.draftNow.update(change);
  }
}
