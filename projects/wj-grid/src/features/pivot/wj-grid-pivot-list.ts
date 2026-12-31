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
} from '@angular/core';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import type { WjGridPivotTexts } from '../../core/i18n/pivot-texts';
import type { PivotField, PivotList, PivotTotalName } from './pivot-fields';

/** A field that goes to another place of its list. */
export interface PivotFieldMove {
  readonly field: PivotField;
  readonly to: number;
}

/** A value that is totalled in another way. */
export interface PivotFieldTotal {
  readonly field: PivotField;
  readonly total: PivotTotalName;
}

/** For the id of the title, which names the list. */
let lists = 0;

/**
 * A list of the panel of a pivot (#888, D17): its fields, and those to add. It says what people do
 * and keeps the focus, by the place of a field, as its key changes with the total of a value.
 */
@Component({
  selector: 'wj-grid-pivot-list',
  imports: [WjGridIcon],
  templateUrl: './wj-grid-pivot-list.html',
  styleUrl: './wj-grid-pivot-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', '[attr.aria-labelledby]': 'titleId' },
})
export class WjGridPivotList {
  readonly list = input.required<PivotList>();
  readonly texts = input.required<WjGridPivotTexts>();

  /** The id of the column to add. */
  readonly addField = output<string>();
  readonly removeField = output<PivotField>();
  readonly moveField = output<PivotFieldMove>();
  readonly chooseTotal = output<PivotFieldTotal>();

  protected readonly titleId = `wj-grid-pivot-list-${++lists}`;
  protected readonly title = computed(() => this.texts().listNames[this.list().name]);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);

  /** The focus goes to the fields, for the next one. First, as the change is said by where it is. */
  protected add(offers: HTMLSelectElement): void {
    if (this.list().offers.length > 0) {
      offers.focus();
      this.addField.emit(offers.value);
    }
  }

  protected remove(index: number, event: Event): void {
    focusPressed(event);
    this.removeField.emit(this.list().fields[index]);
    this.focusRendered(() => {
      const buttons = this.host.querySelectorAll<HTMLElement>('[data-remove]');
      return buttons[Math.min(index, buttons.length - 1)] ?? this.host.querySelector('.offers');
    });
  }

  protected move(index: number, step: 1 | -1, event: Event): void {
    const { fields } = this.list();
    const to = index + step;
    if (!fields[to]) {
      return;
    }
    focusPressed(event);
    this.moveField.emit({ field: fields[index], to });
    this.focusRendered(() => {
      const buttons = [...this.host.querySelectorAll<HTMLElement>(`[data-move="${to}"]`)];
      const [up, down] = buttons;
      const [same, other] = step < 0 ? [up, down] : [down, up];
      return same?.ariaDisabled === 'true' ? other : same;
    });
  }

  protected total(field: PivotField, select: HTMLSelectElement): void {
    this.chooseTotal.emit({ field, total: select.value as PivotTotalName });
  }

  private focusRendered(find: () => HTMLElement | null | undefined): void {
    afterNextRender(() => find()?.focus(), { injector: this.injector });
  }
}

/** Safari does not focus a button that is clicked, and the focus decides where a change is said. */
function focusPressed(event: Event): void {
  (event.currentTarget as HTMLElement).focus();
}
