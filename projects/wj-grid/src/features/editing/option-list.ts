import { computed, signal } from '@angular/core';
import { isSameValue } from '../../core/logic/cell-fill';
import {
  activeOption,
  foldOptions,
  indexOfValue,
  searchOptions,
} from '../../core/logic/option-search';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type { WjGridEditorOption } from '../../core/model/wj-grid-editor-base';
import type { GridAnnouncer } from '../../core/services/grid-announcer';

/** What a list needs to know about its cell and the grid. */
export interface OptionListInputs {
  readonly options: readonly WjGridEditorOption[];
  /** The text the cell shows, for a value that no option has. */
  readonly shown: string;
  /** What is typed takes the place of the value. */
  readonly isTyped: boolean;
  /** The value the cell has now, as a signal. */
  readonly value: () => unknown;
  readonly fold: (text: string) => string;
  readonly announcer: Pick<GridAnnouncer, 'announceLater'>;
  readonly texts: () => Pick<WjGridTexts, 'optionsFound' | 'noOptions'>;
}

/** What the list gives at the end: the value of an option, or why there is none. */
export type OptionChoice = { readonly value: unknown } | { readonly missing: 'none' };

/**
 * The open list of a cell that is edited by searching (#786): the text, the options found, the
 * active one, and what is said about them. `CellEditing` makes and ends it.
 */
export class OptionList {
  /** Every option, found or not. */
  readonly options: readonly WjGridEditorOption[];

  /** What the field starts with. */
  readonly start: string;

  private readonly written = signal('');

  /** The text of the field, also while an input method composes it. */
  readonly text = this.written.asReadonly();

  /** The option the user moved to since the last text; `null` when none. */
  private readonly moved = signal<number | null>(null);

  private hasEnded = false;

  /** The text as it is searched; `''` when the user searches nothing (D5). */
  private readonly query = computed(() => {
    const text = this.text().trim();
    return text === this.start.trim() ? '' : this.inputs.fold(text);
  });

  private readonly isSearched = computed(() => this.query() !== '');

  /** Folded at the first search, once. */
  private readonly folded = computed(() => foldOptions(this.options, this.inputs.fold));

  private readonly matches = computed(() =>
    this.isSearched() ? searchOptions(this.folded(), this.query()) : null,
  );

  /** The options to show. */
  readonly found = computed(() => this.matches()?.map(({ option }) => option) ?? this.options);

  /** The index of the one with the value of the cell, or -1. */
  readonly checked = computed(() => indexOfValue(this.found(), this.inputs.value()));

  /** The index of the option that Enter keeps, or -1. */
  readonly active = computed(() => this.moved() ?? this.unmoved());

  private readonly unmoved = computed(() => {
    const matches = this.matches();
    return matches === null
      ? this.checked()
      : activeOption(matches, this.query(), this.inputs.value());
  });

  constructor(private readonly inputs: OptionListInputs) {
    this.options = inputs.options;
    const current = this.options[indexOfValue(this.options, inputs.value())];
    this.start = inputs.isTyped ? '' : (current?.label ?? inputs.shown);
    this.written.set(this.start);
  }

  /** The field has a text, maybe the one it had; says whether it is new. */
  type(text: string): boolean {
    // An input method may confirm the text there is, also when the end takes the focus away.
    if (this.hasEnded || text === this.text()) {
      return false;
    }
    this.written.set(text);
    this.moved.set(null);
    this.inputs.announcer.announceLater(() => (this.hasEnded ? '' : this.countText()));
    return true;
  }

  private countText(): string {
    const texts = this.inputs.texts();
    const count = this.found().length;
    return count === 0 ? texts.noOptions : texts.optionsFound(count);
  }

  /**
   * Goes `step` options down, or up when negative, and stops at both ends. One where it stays counts
   * as moved to: who pressed the key has looked at it.
   */
  move(step: number): void {
    const last = this.found().length - 1;
    const from = this.active();
    if (from < 0) {
      this.moveTo(step > 0 ? 0 : last);
    } else {
      this.moveTo(Math.min(Math.max(from + step, 0), last));
    }
  }

  /** Makes one option of those found the active one; none when there is none. */
  moveTo(index: number): void {
    this.moved.set(this.found()[index] ? index : null);
  }

  /**
   * What the cell gets (D6); `undefined` when there is nothing to send. Focus that `left` does not
   * keep an option that is only the first of those found: nobody may have looked at it.
   */
  choice(end: 'chosen' | 'left'): OptionChoice | undefined {
    const hasMoved = this.moved() !== null;
    if (!this.isSearched() && !hasMoved) {
      return undefined;
    }
    const option = this.found()[this.active()];
    if (!option) {
      return { missing: 'none' };
    }
    if (isSameValue(option.value, this.inputs.value())) {
      return undefined;
    }
    const isNamed = hasMoved || this.inputs.fold(option.label.trim()) === this.query();
    return isNamed || end === 'chosen' ? { value: option.value } : { missing: 'none' };
  }

  /** Nothing is said about the list any longer. */
  end(): void {
    this.hasEnded = true;
  }
}
