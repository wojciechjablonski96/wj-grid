import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import type { CombinedFilterPort } from '../../core/contracts/combined-filter-port';
import type { WjGridCombinedFilter } from '../../core/model/wj-grid-combined-filter';
import { CombinedEditor, type EditorFocus } from './combined-editor';
import { WjGridCombinedGroup } from './wj-grid-combined-group';

/** Focus is never put on a button that removes: a second Enter would remove one more thing (D10). */
const FIRST_CONTROL = ':is(select, input, button:not(.remove))';

/**
 * The dialog where the user writes the filter across columns (#787, D9 and D10). The bar renders
 * it only while open, and writes the filter it applies. Not part of the public API.
 */
@Component({
  selector: 'wj-grid-combined-filter-dialog',
  templateUrl: './wj-grid-combined-filter-dialog.html',
  styleUrl: './wj-grid-combined-filter-dialog.scss',
  imports: [WjGridCombinedGroup],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridCombinedFilterDialog {
  readonly port = input.required<CombinedFilterPort>();
  /** The id prefix of the dialog's parts, unique per bar. */
  readonly idPrefix = input.required<string>();

  /** The filter to set, or `null` to remove it; never emitted when nothing changed. */
  readonly applied = output<WjGridCombinedFilter | null>();
  /** The dialog closed, whatever the way. */
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly outermost = viewChild.required(WjGridCombinedGroup);
  private readonly injector = inject(Injector);

  protected readonly editor = computed(
    () => new CombinedEditor(this.port(), (to) => this.focusAfterRender(selectorsOf(to))),
  );
  protected readonly texts = computed(() => this.editor().texts());

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      this.focusFirst([FIRST_CONTROL]);
    });
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    // The app may have the bar in a form of its own, which is not submitted.
    event.stopPropagation();
    const result = this.editor().read(this.outermost().read());
    if (result === 'problem') {
      this.focusAfterRender(['[aria-invalid=true]']);
      return;
    }
    if (result !== 'unchanged') {
      this.applied.emit(result.filter);
    }
    this.close();
  }

  /** Escape closes the dialog (natively); kept from an app's own Escape around the bar. */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.stopPropagation();
    }
  }

  private focusAfterRender(selectors: readonly string[]): void {
    afterNextRender(() => this.focusFirst(selectors), { injector: this.injector });
  }

  /** Focuses the first element of the first selector that has one. */
  private focusFirst(selectors: readonly string[]): void {
    const dialog = this.dialog().nativeElement;
    const found = selectors.map((selector) => dialog.querySelector<HTMLElement>(selector));
    found.find((element) => element !== null)?.focus();
  }
}

/** The first control of an item, else its words when it is a kept one. */
function selectorsOf(to: EditorFocus): readonly string[] {
  if ('addTo' in to) {
    return [`[data-add="${to.addTo}"]`];
  }
  const item = `[data-item="${to.item}"]`;
  return [`${item} ${FIRST_CONTROL}`, `${item} [tabindex="-1"]`];
}
