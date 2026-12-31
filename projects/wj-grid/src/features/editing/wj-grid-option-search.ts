import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterEveryRender,
  computed,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { EditorField } from '../../core/contracts/cell-editing-port';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import { hasAnyModifier, isComposingKey } from '../../core/logic/key-modifiers';
import { longestLabels } from '../../core/logic/option-search';
import { visibleRange } from '../../core/logic/visible-range';
import type { WjGridEditorOption } from '../../core/model/wj-grid-editor-base';
import { whenPageMoves } from '../../core/services/editing-popover';
import { ListPlacement } from './list-placement';
import type { OptionList } from './option-list';
import type { Typing } from './option-loads';

/** The labels that are measured for the size of the list. */
const MEASURED_LABELS = 5;

/** Options drawn beyond those in view, on each side. */
const OVERSCAN = 4;

/** An option as it is drawn. */
interface DrawnOption {
  readonly index: number;
  readonly option: WjGridEditorOption;
}

/**
 * The field of a cell that is edited by searching a list, and that list (#786). It draws an
 * `OptionList` and hears its keys; `CellEditing` hears the others and decides how the editing ends.
 * Not part of the public API.
 */
@Component({
  selector: 'wj-grid-option-search',
  imports: [WjGridIcon],
  templateUrl: './wj-grid-option-search.html',
  styleUrl: './wj-grid-option-search.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridOptionSearch implements Pick<EditorField, 'focus'> {
  readonly list = input.required<OptionList>();
  /** The accessible name of the field and of the list. */
  readonly label = input.required<string>();
  /** Why the value cannot be kept, or what is wrong with it from the start. */
  readonly error = input<string | null>(null);
  readonly errorId = input.required<string>();
  readonly rtl = input(false);
  readonly texts =
    input.required<Pick<WjGridTexts, 'noOptions' | 'optionsLoading' | 'optionsFailed' | 'retry'>>();

  /** The user changed the text, or moved to another option. */
  readonly typed = output();
  /** The user pressed an option, which is the active one by now. */
  readonly chosen = output();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly control = viewChild.required<ElementRef<HTMLInputElement>>('control');
  private readonly popover = viewChild.required<ElementRef<HTMLElement>>('popover');
  private readonly sample = viewChild.required<ElementRef<HTMLElement>>('sample');
  private readonly cutLine = viewChild<ElementRef<HTMLElement>>('cutLine');
  private readonly listbox = viewChild<ElementRef<HTMLElement>>('listbox');

  protected readonly listId = computed(() => `${this.errorId()}-list`);
  protected readonly insteadId = computed(() => `${this.errorId()}-instead`);
  protected readonly hasOptions = computed(() => this.list().found().length > 0);

  /** What the line in place of the options says. */
  protected readonly insteadText = computed(() => {
    const { noOptions, optionsLoading, optionsFailed } = this.texts();
    const texts = { here: noOptions, loading: optionsLoading, failed: optionsFailed };
    return texts[this.list().status()];
  });

  /** Written once for each list: writing it again would disturb an input method that composes. */
  protected readonly firstText = computed(() => {
    const { text } = this.list();
    return untracked(text);
  });

  protected readonly describedBy = computed(() => {
    const ids = [this.error() ? this.errorId() : '', this.hasOptions() ? '' : this.insteadId()];
    return ids.filter((id) => id !== '').join(' ') || null;
  });

  protected readonly activeId = computed(() => {
    const active = this.list().active();
    return active < 0 ? null : this.optionId(active);
  });

  /** Drawn unseen: they give the list its width, and every option its height. */
  protected readonly measured = computed(() =>
    longestLabels(this.list().options(), MEASURED_LABELS),
  );

  /** The height of every option, in pixels; 0 until it is measured. */
  protected readonly optionHeight = signal(0);

  private readonly scrollTop = signal(0);
  private readonly viewHeight = signal(0);

  /** The options in view, and the active one wherever it is: the field points at it. */
  protected readonly drawn = computed(() =>
    drawnOptions(this.list(), this.scrollTop(), this.viewHeight(), this.optionHeight()),
  );

  /** The whole label of the active option, when the list cuts it. */
  protected readonly cutLabel = signal<string | null>(null);

  /** The active option, or the text, is new: the list scrolls to it. */
  private shouldReveal = true;

  /** The options the list scrolled for last: an answer may come long after the key. */
  private revealedIn: readonly WjGridEditorOption[] | null = null;

  private readonly placement = new ListPlacement();

  constructor() {
    // Also after a render that moved the row, which closes a popover.
    afterEveryRender(() => this.afterRender());
    whenPageMoves(this.host, () => this.show());
  }

  focus(marksAll: boolean): void {
    this.show();
    const control = this.control().nativeElement;
    control.focus({ preventScroll: true });
    if (marksAll) {
      control.select();
    }
  }

  protected optionId(index: number): string {
    return `${this.errorId()}-option-${index}`;
  }

  // ----- What the user does -----

  protected onInput(event: Event): void {
    // Also while an input method composes: the keyboards of phones compose every word.
    this.read((event as InputEvent).isComposing ? 'composed' : 'typed');
  }

  protected onCompositionEnd(): void {
    this.read('typed');
  }

  private read(typing: Typing): void {
    const isNew = this.list().type(this.control().nativeElement.value, typing);
    if (isNew) {
      this.noteChange();
    }
  }

  private noteChange(): void {
    this.shouldReveal = true;
    this.typed.emit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (hasAnyModifier(event) || isComposingKey(event)) {
      return;
    }
    const step = this.stepOf(event.key);
    if (step !== 0) {
      event.preventDefault();
      this.move(step);
    } else if (event.key === 'Enter' && this.list().status() === 'failed') {
      event.preventDefault();
      if (!event.repeat) {
        this.list().askAgain();
      }
    }
  }

  private move(step: number): void {
    const before = this.list().active();
    this.list().move(step);
    this.shouldReveal = true;
    if (this.list().active() !== before) {
      this.noteChange();
    }
  }

  /** How many options a key goes down, or up when negative; 0 for the other keys. */
  private stepOf(key: string): number {
    switch (key) {
      case 'ArrowDown':
        return 1;
      case 'ArrowUp':
        return -1;
      case 'PageDown':
        return this.pageSize();
      case 'PageUp':
        return -this.pageSize();
      default:
        return 0;
    }
  }

  private pageSize(): number {
    return Math.max(1, Math.floor(this.viewHeight() / (this.optionHeight() || 1)));
  }

  protected onOptionClick(index: number): void {
    this.list().moveTo(index);
    this.noteChange();
    this.chosen.emit();
  }

  protected onRetry(): void {
    this.list().askAgain();
  }

  protected onScroll(): void {
    this.scrollTop.set(this.listbox()?.nativeElement.scrollTop ?? 0);
  }

  // ----- Where the list is -----

  private afterRender(): void {
    const drawnWith = this.optionHeight();
    const found = this.list().found();
    if (found !== this.revealedIn) {
      this.revealedIn = found;
      this.shouldReveal = true;
    }
    this.show();
    // With another height the options are drawn again first, and that render comes here too.
    if (this.optionHeight() === drawnWith) {
      this.revealActive();
      this.noteCutLabel();
    }
  }

  /** Opens the list beside the cell, and measures it. */
  private show(): void {
    const popover = this.popover().nativeElement;
    if (!popover.matches(':popover-open')) {
      this.open(popover);
    }
    this.optionHeight.set(this.sample().nativeElement.offsetHeight);
    const list = this.list();
    this.placement.place(popover, {
      cell: this.host.getBoundingClientRect(),
      grid: this.host.closest('wj-grid')!.getBoundingClientRect(),
      // How many the next answers have is not known.
      optionsHeight: list.isLoaded ? Infinity : list.options().length * this.optionHeight(),
      keepsHeight: list.status() === 'loading',
      isRtl: this.rtl(),
    });
    this.viewHeight.set(this.listbox()?.nativeElement.clientHeight ?? 0);
  }

  private open(popover: HTMLElement): void {
    popover.showPopover();
    // A render that moved the row took the scroll of the list, and the focus of the field.
    const listbox = this.listbox()?.nativeElement;
    if (listbox) {
      listbox.scrollTop = this.scrollTop();
    }
    const page = this.host.ownerDocument;
    if (page.activeElement === page.body) {
      this.control().nativeElement.focus({ preventScroll: true });
    }
  }

  private revealActive(): void {
    const listbox = this.listbox()?.nativeElement;
    if (!this.shouldReveal || !listbox) {
      return;
    }
    this.shouldReveal = false;
    const top = Math.max(0, this.list().active()) * this.optionHeight();
    const lowest = top + this.optionHeight() - listbox.clientHeight;
    const isNone = this.list().active() < 0;
    listbox.scrollTop = isNone ? 0 : Math.min(top, Math.max(lowest, listbox.scrollTop));
    this.onScroll();
  }

  private noteCutLabel(): void {
    const label = this.listbox()?.nativeElement.querySelector('[aria-selected="true"] > .label');
    // In Firefox the letters of a line are 1 px taller than it (#789, D5).
    const isCut = !!label && label.scrollHeight > label.clientHeight + 2;
    const cutLabel = isCut ? label.textContent : null;
    if (cutLabel !== this.cutLabel()) {
      this.cutLabel.set(cutLabel);
      // The line may be the one of the option before, scrolled.
      this.cutLine()?.nativeElement.scrollTo(0, 0);
      // Its line makes the list shorter.
      this.shouldReveal = true;
    }
  }
}

function drawnOptions(
  list: OptionList,
  scrollTop: number,
  viewHeight: number,
  optionHeight: number,
): readonly DrawnOption[] {
  const found = list.found();
  const active = list.active();
  const { first, end } = visibleRange(scrollTop, viewHeight, optionHeight, found.length, OVERSCAN);
  const drawn = found.slice(first, end).map((option, at) => ({ index: first + at, option }));
  const isActiveDrawn = active < 0 || (active >= first && active < end);
  return isActiveDrawn ? drawn : [...drawn, { index: active, option: found[active] }];
}
