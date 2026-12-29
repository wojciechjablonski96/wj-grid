import { computed, signal } from '@angular/core';
import type {
  WjGridEditorOption,
  WjGridEditorOptionsLoad,
} from '../../core/model/wj-grid-editor-base';
import { loadOnce } from '../../core/remote/load-once';

/** How long typing rests before a question, in ms. */
const REST_DELAY = 300;

/** An answer is slow when it takes longer than this, in ms. */
const SLOW_DELAY = 500;

/** Whether there are options for the text of the field. */
export type OptionsStatus = 'loading' | 'here' | 'failed';

/** How a text came to the field: by a key, or by an input method that still composes it. */
export type Typing = 'typed' | 'composed';

/** What the loads call. */
export interface OptionLoadsInputs {
  readonly load: WjGridEditorOptionsLoad;
  /** The answer takes a while. */
  onSlow(): void;
  /** The options are here, or the load failed; the status says which. */
  onSettled(): void;
  /** Why a load failed, just before `onSettled`. */
  onFailure(reason: unknown): void;
}

interface Answer {
  readonly search: string;
  readonly options: readonly WjGridEditorOption[];
}

/** The options that a function of the app gives for the text of one field (#786, D2). */
export class OptionLoads {
  /** The text the options are for; `null` before the first one. */
  private readonly wanted = signal<string | null>(null);

  private readonly answer = signal<Answer | null>(null);

  private readonly hasFailed = signal(false);

  private hasAsked = false;

  /** A question is on its way. */
  private isAsking = false;

  private restTimer: ReturnType<typeof setTimeout> | undefined;

  private slowTimer: ReturnType<typeof setTimeout> | undefined;

  private giveUpQuestion = (): void => undefined;

  /** The options of the last answer, which may be for another text: see `status`. */
  readonly options = computed(() => this.answer()?.options ?? []);

  readonly status = computed<OptionsStatus>(() => {
    const answer = this.answer();
    if (answer !== null && answer.search === this.wanted()) {
      return 'here';
    }
    return this.hasFailed() ? 'failed' : 'loading';
  });

  constructor(private readonly inputs: OptionLoadsInputs) {}

  /**
   * The field has the text `search`. The first question is asked at once, unless the text is still
   * composed: the keyboards of phones compose every word. The others wait until typing rests.
   */
  want(search: string, typing: Typing = 'typed'): void {
    if (search === this.wanted()) {
      return;
    }
    this.stop();
    this.wanted.set(search);
    this.hasFailed.set(false);
    if (this.status() === 'here') {
      return;
    }
    if (this.hasAsked || typing === 'composed') {
      this.restTimer = setTimeout(() => this.ask(search), REST_DELAY);
    } else {
      this.ask(search);
    }
  }

  /** Asks without waiting for typing to rest, or again after a failure. */
  askNow(): void {
    const search = this.wanted();
    if (search !== null && !this.isAsking && this.status() !== 'here') {
      this.ask(search);
    }
  }

  /** Gives up the question, asked or not. */
  stop(): void {
    clearTimeout(this.restTimer);
    clearTimeout(this.slowTimer);
    this.isAsking = false;
    this.giveUpQuestion();
  }

  private ask(search: string): void {
    clearTimeout(this.restTimer);
    this.hasAsked = true;
    this.isAsking = true;
    this.hasFailed.set(false);
    this.slowTimer = setTimeout(() => this.inputs.onSlow(), SLOW_DELAY);
    this.giveUpQuestion = loadOnce((abortSignal) => this.inputs.load({ search }, abortSignal), {
      next: (options) => {
        assertList(options);
        this.answer.set({ search, options });
        this.settle();
      },
      error: (reason) => {
        this.hasFailed.set(true);
        this.inputs.onFailure(reason);
        this.settle();
      },
    });
  }

  private settle(): void {
    clearTimeout(this.slowTimer);
    this.isAsking = false;
    this.inputs.onSettled();
  }
}

/** The function is the app's, and its types may be wrong. */
function assertList(options: unknown): void {
  if (!Array.isArray(options)) {
    throw new TypeError('The answer of `editor.options` is not a list');
  }
}
