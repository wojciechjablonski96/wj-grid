import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  isDevMode,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { QuickFilterPort } from '../../core/contracts/quick-filter-port';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import { isComposingKey } from '../../core/logic/key-modifiers';
import { gridPortsOf } from '../../core/services/grid-ports';

/** From the last change of the field to the search, as in the filter row (#273, D13). */
const APPLY_DELAY = 300;

/**
 * Searches the rows of a `wj-grid` in all its columns (#274). A sibling of the grid, bound with a
 * template reference:
 *
 * ```html
 * <wj-grid-quick-filter [for]="grid" />
 * <wj-grid #grid [rows]="members()" [columns]="columns" [(quickFilter)]="search" />
 * ```
 *
 * A labelled field that writes the grid's own `quickFilter` while the user types, and a button
 * that empties it. The number of rows left is announced, and a paginator goes back to the first
 * page.
 */
@Component({
  selector: 'wj-grid-quick-filter',
  imports: [WjGridIcon],
  templateUrl: './wj-grid-quick-filter.html',
  styleUrl: './wj-grid-quick-filter.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridQuickFilter {
  /** The grid to search: a template reference to a `wj-grid`. */
  readonly for = input.required<object>();
  /** The label, "Search" by default: a page with two grids names each field. */
  readonly label = input<string>();

  /** The grid's port; `undefined` when `for` is not a grid, and nothing is then drawn. */
  private readonly port = computed(() => gridPortsOf(this.for())?.quickFilter);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  /** @internal */
  protected readonly texts = computed(() => this.port()?.intl.texts());

  /** Whether the field holds something to clear, applied or not. @internal */
  protected readonly isFilled = signal(false);

  /** The last text the field wrote or was given; any other comes from elsewhere. */
  private known = '';
  /** The field and the grid that `known` is about. */
  private knownField: HTMLInputElement | undefined;
  private knownPort: QuickFilterPort | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      if (isDevMode() && !this.port()) {
        console.warn(
          'wj-grid-quick-filter: `for` is not a wj-grid; bind it with a template reference.',
        );
      }
    });
    afterRenderEffect(() => {
      const field = this.field()?.nativeElement;
      const port = this.port();
      if (!field || !port) {
        untracked(() => this.dropPending());
      } else {
        const text = port.text();
        untracked(() => this.follow(field, port, text));
      }
    });
    inject(DestroyRef).onDestroy(() => this.dropPending());
  }

  /** @internal */
  protected onInput(): void {
    this.dropPending();
    const field = this.field()!.nativeElement;
    this.isFilled.set(field.value !== '');
    const port = this.port();
    this.timer = setTimeout(() => this.apply(field, port), APPLY_DELAY);
  }

  /**
   * Enter applies at once, and is never the app's form's; while composing it is the keyboard's.
   *
   * @internal
   */
  protected onEnter(event: Event): void {
    if (isComposingKey(event as KeyboardEvent)) {
      return;
    }
    event.preventDefault();
    this.apply(this.field()!.nativeElement, this.port());
  }

  /** @internal */
  protected clear(): void {
    const field = this.field()!.nativeElement;
    field.value = '';
    this.isFilled.set(false);
    this.apply(field, this.port());
    // The button goes away with the text.
    field.focus();
  }

  /** Shows a text written elsewhere; its own, coming back, leaves what is typed alone. */
  private follow(field: HTMLInputElement, port: QuickFilterPort, text: string): void {
    const isSameField = field === this.knownField && port === this.knownPort;
    if (isSameField && text === this.known) {
      return;
    }
    this.knownField = field;
    this.knownPort = port;
    this.dropPending();
    this.known = text;
    field.value = text;
    this.isFilled.set(text !== '');
  }

  private apply(field: HTMLInputElement, port: QuickFilterPort | undefined): void {
    this.dropPending();
    this.known = field.value;
    port?.apply(field.value);
  }

  private dropPending(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
