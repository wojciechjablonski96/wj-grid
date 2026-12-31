import { type ErrorHandler, type Signal, computed, signal } from '@angular/core';
import { isSameValue } from '../../core/logic/same-value';
import {
  activeOption,
  foldOptions,
  indexOfValue,
  searchOptions,
} from '../../core/logic/option-search';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import type {
  WjGridEditorOption,
  WjGridEditorOptionsLoad,
} from '../../core/model/wj-grid-editor-base';
import type { GridAnnouncer } from '../../core/services/grid-announcer';
import { OptionLoads, type OptionsStatus, type Typing } from './option-loads';

/** What a list needs to know about its cell and the grid. */
export interface OptionListInputs {
  /** The options, or the function of the app that finds them. */
  readonly options: readonly WjGridEditorOption[] | WjGridEditorOptionsLoad;
  /** The text the cell shows, for a value that no option has, or none that is here. */
  readonly shown: string;
  /** What is typed takes the place of the value. */
  readonly isTyped: boolean;
  /** The value the cell has now, as a signal. */
  readonly value: () => unknown;
  readonly fold: (text: string) => string;
  readonly announcer: Pick<GridAnnouncer, 'announceLater' | 'announceAfterPending'>;
  /** Gets why the options did not load. */
  readonly errorHandler: Pick<ErrorHandler, 'handleError'>;
  readonly texts: () => Pick<
    WjGridTexts,
    'optionsFound' | 'noOptions' | 'optionsLoading' | 'optionsFailed'
  >;
}

/** What the list gives at the end: the value of an option, or why there is none. */
export type OptionChoice =
  { readonly value: unknown } | { readonly missing: 'none' | Exclude<OptionsStatus, 'here'> };

/**
 * The open list of a cell that is edited by searching (#786): the text, the options found, the
 * active one, and what is said about them. `CellEditing` makes and ends it.
 */
export class OptionList {
  /** The options come from a function of the app, which also searches them; `null` for a list. */
  private readonly loads: OptionLoads | null;

  /** Every option, found or not: those of the last answer when a function gives them. */
  readonly options: Signal<readonly WjGridEditorOption[]>;

  /** Whether the options for the text are here; those of a list always are. */
  readonly status = computed<OptionsStatus>(() => this.loads?.status() ?? 'here');

  /** What the field starts with. */
  readonly start: string;

  private readonly written = signal('');

  /** The text of the field, also while an input method composes it. */
  readonly text = this.written.asReadonly();

  /** The option the user moved to since the last text; `null` when none. */
  private readonly moved = signal<number | null>(null);

  private hasEnded = false;

  /** The user waits for what a load gives: not on opening, unless it is slow. */
  private saysAnswer = false;

  /** The user was told that the options for this text load. */
  private hasSaidLoading = false;

  /** What the user searches; `''` when nothing (D5). */
  private readonly search = computed(() => {
    const text = this.text().trim();
    return text === this.start.trim() ? '' : text;
  });

  private readonly query = computed(() => this.inputs.fold(this.search()));

  private readonly isSearched = computed(() => this.query() !== '');

  /** The options there are for the text, before a list is searched. */
  private readonly here = computed(() => (this.status() === 'here' ? this.options() : []));

  /** Folded at the first search, once for the same options. */
  private readonly folded = computed(() => foldOptions(this.here(), this.inputs.fold));

  /** `null` when nothing is searched. An answer is not searched again: it may match a code. */
  private readonly matches = computed(() => {
    if (!this.isSearched()) {
      return null;
    }
    return this.loads ? this.folded() : searchOptions(this.folded(), this.query());
  });

  /** The options to show. */
  readonly found = computed(() => this.matches()?.map(({ option }) => option) ?? this.here());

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
    const { options } = inputs;
    if (typeof options === 'function') {
      this.loads = this.loadsOf(options);
      this.options = this.loads.options;
    } else {
      this.loads = null;
      this.options = signal(options);
    }
    const current = this.options()[indexOfValue(this.options(), inputs.value())];
    this.start = inputs.isTyped ? '' : (current?.label ?? inputs.shown);
    this.written.set(this.start);
    // The character that opened the cell is not written yet.
    if (!inputs.isTyped) {
      this.loads?.want('');
    }
  }

  private loadsOf(load: WjGridEditorOptionsLoad): OptionLoads {
    const { announcer, errorHandler, texts } = this.inputs;
    return new OptionLoads({
      load,
      onSlow: () => {
        this.saysAnswer = true;
        if (!this.hasSaidLoading) {
          announcer.announceAfterPending(texts().optionsLoading);
        }
      },
      onSettled: () => {
        if (this.status() === 'failed') {
          announcer.announceAfterPending(texts().optionsFailed);
        } else if (this.saysAnswer) {
          this.announceCount();
        }
      },
      onFailure: (reason) => errorHandler.handleError(reason),
    });
  }

  /** Whether a function gives the options. */
  get isLoaded(): boolean {
    return this.loads !== null;
  }

  /** The field has a text, maybe the one it had; says whether it is new. */
  type(text: string, typing: Typing = 'typed'): boolean {
    // An input method may confirm the text there is, also when the end takes the focus away.
    if (this.hasEnded) {
      return false;
    }
    const isNew = text !== this.text();
    if (isNew) {
      this.written.set(text);
      this.moved.set(null);
      this.saysAnswer = true;
      this.hasSaidLoading = false;
      this.announceCount();
    }
    // Also for the text there is: a composition that is cancelled leaves the field as it opened.
    this.loads?.want(this.search(), typing);
    return isNew;
  }

  private announceCount(): void {
    this.inputs.announcer.announceLater(() => (this.hasEnded ? '' : this.countText()));
  }

  private countText(): string {
    if (this.status() !== 'here') {
      return '';
    }
    const texts = this.inputs.texts();
    const count = this.found().length;
    return count === 0 ? texts.noOptions : texts.optionsFound(count);
  }

  /** The user cannot wait, and was told that the options load: they are asked for now. */
  hurry(): void {
    if (this.status() === 'loading') {
      this.hasSaidLoading = true;
      this.loads?.askNow();
    }
  }

  /** The user wants the options that did not load. */
  askAgain(): void {
    if (this.status() === 'failed') {
      this.saysAnswer = true;
      this.hasSaidLoading = false;
      this.loads?.askNow();
    }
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
    const status = this.status();
    if (status !== 'here') {
      return { missing: status };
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

  /** Nothing is asked for, or said about the list, any longer. */
  end(): void {
    this.hasEnded = true;
    this.loads?.stop();
  }
}
