import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  type OnChanges,
  type OnDestroy,
  type SimpleChanges,
  afterRenderEffect,
  computed,
  input,
  isDevMode,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { FindPort } from '../../core/contracts/find-port';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import { isComposingKey } from '../../core/logic/key-modifiers';
import { gridPortsOf } from '../../core/services/grid-ports';
import { FindPainter } from './find-painter';
import { FindSession } from './find-session';

/** From the last change of the field to the search, as in the quick filter (#274, D8). */
const APPLY_DELAY = 300;

/** The grid it is bound to, and what runs on it. */
interface BoundGrid {
  readonly port: FindPort;
  readonly session: FindSession;
  readonly painter: FindPainter;
  /** Leaves the place of the grid free. */
  readonly unbind: () => void;
}

/**
 * Finds a text in a `wj-grid`, marks it, and goes from one match to the next (#882). A sibling of
 * the grid, bound with a template reference:
 *
 * ```html
 * <wj-grid-find [for]="grid" />
 * <wj-grid #grid [rows]="members()" [columns]="columns" />
 * ```
 *
 * It hides no row, and counts the matches of every page, and of closed groups and rows of a tree:
 * going to one opens what it is in. Enter goes to the next match and Shift+Enter to the previous
 * one, with the focus still in the field. One for each grid: a second one is refused with a dev
 * warning and draws nothing.
 */
@Component({
  selector: 'wj-grid-find',
  imports: [WjGridIcon],
  templateUrl: './wj-grid-find.html',
  styleUrl: './wj-grid-find.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridFind implements OnChanges, OnDestroy {
  /** The grid to look in: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** The label, "Find" by default: a page with two grids names each field. */
  readonly label = input<string>();
  /** The text to find, once the user stops typing; two-way. It is not part of the grid's state. */
  readonly text = model('');

  private readonly bound = signal<BoundGrid | null>(null);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  /** `undefined` when `for` is not a grid, or has a find: nothing is then drawn. @internal */
  protected readonly texts = computed(() => this.bound()?.port.intl.texts());
  /** @internal */
  protected readonly count = computed(() => this.bound()?.session.count() ?? '');

  /** Whether the field holds something to clear, applied or not. @internal */
  protected readonly isFilled = signal(false);
  /** Whether what is typed is still to be applied. */
  private readonly isWaiting = signal(false);
  /** With a text that waits nobody knows yet whether there are matches. @internal */
  protected readonly canGo = computed(
    () => this.isWaiting() || this.bound()?.session.hasMatches() === true,
  );

  /** The last text the field wrote or was given; any other comes from the app. */
  private known = '';
  /** The field that `known` is about. */
  private knownField: HTMLInputElement | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterRenderEffect(() => {
      const field = this.field()?.nativeElement;
      const text = this.text();
      untracked(() => this.follow(field, text));
    });
    afterRenderEffect(() => this.bound()?.painter.paint());
  }

  /** Binds when `for` changes. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['for']) {
      this.leave();
      this.bindTo(this.for());
    }
  }

  /** Takes the marks out of the grid. */
  ngOnDestroy(): void {
    this.dropPending();
    this.leave();
  }

  /** Moves the focus to the field, for a key or a button of the app. */
  focus(): void {
    this.field()?.nativeElement.focus();
  }

  /** @internal */
  protected onInput(): void {
    this.dropPending();
    this.isFilled.set(this.field()!.nativeElement.value !== '');
    this.isWaiting.set(true);
    this.timer = setTimeout(() => this.applyAndSay(), APPLY_DELAY);
  }

  /**
   * Enter goes on and Shift+Enter back; it is never the app's form's, and while composing it is the
   * keyboard's.
   *
   * @internal
   */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || isComposingKey(event)) {
      return;
    }
    event.preventDefault();
    if (event.shiftKey) {
      this.previous();
    } else {
      this.next();
    }
  }

  /** @internal */
  protected next(): void {
    this.applyTyped();
    this.bound()?.session.next();
  }

  /** @internal */
  protected previous(): void {
    this.applyTyped();
    this.bound()?.session.previous();
  }

  /** @internal */
  protected clear(): void {
    const field = this.field()!.nativeElement;
    field.value = '';
    this.isFilled.set(false);
    this.isWaiting.set(true);
    this.applyTyped();
    // The button goes away with the text.
    field.focus();
  }

  private bindTo(grid: object): void {
    const port = gridPortsOf(grid)?.find;
    if (!port) {
      if (isDevMode()) {
        console.warn('wj-grid-find: `for` is not a wj-grid; bind it with a template reference.');
      }
      return;
    }
    const unbind = port.bind(() => this.leave());
    if (unbind) {
      const session = new FindSession(port, this.text);
      this.bound.set({ port, session, painter: new FindPainter(port, session), unbind });
    }
  }

  private leave(): void {
    const bound = untracked(this.bound);
    this.bound.set(null);
    bound?.painter.end();
    bound?.unbind();
  }

  /** Shows a text the app wrote; its own, coming back, leaves what is typed alone. */
  private follow(field: HTMLInputElement | undefined, text: string): void {
    if (field && field === this.knownField && text === this.known) {
      return;
    }
    this.dropPending();
    this.knownField = field;
    this.known = text;
    if (field) {
      field.value = text;
    }
    this.isFilled.set(text !== '');
  }

  private applyAndSay(): void {
    const session = this.bound()?.session;
    const needle = session?.needle();
    this.applyTyped();
    if (session && session.needle() !== needle) {
      session.sayCount();
    }
  }

  private applyTyped(): void {
    if (this.isWaiting()) {
      this.dropPending();
      this.known = this.field()!.nativeElement.value;
      this.text.set(this.known);
    }
  }

  private dropPending(): void {
    clearTimeout(this.timer);
    this.isWaiting.set(false);
  }
}
