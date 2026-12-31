import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { CalculatedColumnsPort } from '../../core/contracts/calculated-columns-port';
import { totalsOf } from '../../core/logic/aggregate-names';
import { shownExpression } from '../../core/logic/expression-notation';
import { isComposingKey, isCtrlOrMeta } from '../../core/logic/key-modifiers';
import type { WjGridAggregateName } from '../../core/model/wj-grid-aggregate';
import type { WjGridCalculatedColumn } from '../../core/model/wj-grid-calculated-column';
import type { WjGridColumnType } from '../../core/model/wj-grid-column-base';
import { FormDialog } from '../../core/services/form-dialog';
import { type CalculatedDraft, checkDraft, nameProblem, newId, rowLine } from './calculated-draft';
import { columnInsertions, functionInsertions } from './calculated-insertions';
import { type CalculationOptions, calculationOf } from './calculation';

/** After the last key, so that a screen reader does not speak at each one (#886, D13). */
const CHECK_DELAY = 500;

let nextDialogId = 0;

/**
 * The dialog where a calculated column is written (#886, D12, D13), modal from the moment it is
 * rendered. `WjGridCalculatedColumns` renders it and drops it when it ends. Not part of the public
 * API.
 */
@Component({
  selector: 'wj-grid-calculated-dialog',
  templateUrl: './wj-grid-calculated-dialog.html',
  styleUrl: './wj-grid-calculated-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridCalculatedDialog {
  readonly port = input.required<CalculatedColumnsPort>();
  readonly options = input.required<CalculationOptions>();
  /** The column to change; `null` for a new one. */
  readonly entry = input.required<WjGridCalculatedColumn | null>();

  /** The entry for the list; only for a change, once the dialog is closed. */
  readonly saved = output<WjGridCalculatedColumn>();
  /** The dialog closed, and nothing changes. */
  readonly closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly nameField = viewChild.required<ElementRef<HTMLInputElement>>('name');
  private readonly field = viewChild.required<ElementRef<HTMLTextAreaElement>>('field');
  private readonly status = viewChild.required<ElementRef<HTMLElement>>('status');

  protected readonly id = `wj-grid-calculated-${nextDialogId++}`;
  protected readonly texts = computed(() => this.options().texts);
  private readonly calculation = computed(() => calculationOf(this.port(), this.options()));
  protected readonly form = new FormDialog({
    dialog: () => this.dialog().nativeElement,
    status: () => this.status().nativeElement,
    isChanged: () => this.written() !== this.writtenAtStart,
    focusCell: () => this.port().focusCell(),
  });

  /** Once: a header that changes later must not write over what people typed. */
  protected readonly shownAtStart = computed(() => {
    const { notation } = untracked(this.calculation);
    return shownExpression(this.entry()?.expression ?? '', notation);
  });
  /** Why the name is wrong, after Save. */
  protected readonly nameProblem = signal('');
  /** The expression is wrong, after Save. */
  protected readonly isWrong = signal(false);
  /** How the expression goes (#886, D13). */
  protected readonly line = signal('');
  /** What the last right expression gives. */
  private readonly kind = signal<WjGridColumnType | null>(null);

  protected readonly total = signal<WjGridAggregateName | ''>('');
  protected readonly totals = computed(() => totalsOf(this.kind()));
  protected readonly hasTotal = computed(
    () =>
      !this.port().isRemote() &&
      this.port()
        .appColumns()
        .some(({ groupable }) => groupable),
  );

  protected readonly columns = computed(() =>
    columnInsertions(this.calculation().notation, this.entry()?.id),
  );
  protected readonly functions = computed(() =>
    functionInsertions(this.texts(), this.calculation().notation),
  );
  private readonly chosenKey = signal('');
  /** What the button inserts: the first of the list until something is chosen, as the list shows. */
  protected readonly chosen = computed(() => {
    const all = [...this.columns(), ...this.functions()];
    return all.find(({ key }) => key === this.chosenKey()) ?? all[0];
  });

  /** The id of a new column, the same at each check. */
  private readonly newId = computed(() => {
    const columns = [...this.port().appColumns(), ...untracked(this.port().list)];
    return newId(new Set(columns.map(({ id }) => id)), Date.now());
  });
  private writtenAtStart = '';
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    afterNextRender(() => this.show());
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected onNameInput(): void {
    this.form.isWarned.set(false);
    this.nameProblem.set('');
  }

  protected onExpressionInput(): void {
    this.form.isWarned.set(false);
    this.isWrong.set(false);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.checkExpression(), CHECK_DELAY);
  }

  protected onTotalChange(event: Event): void {
    this.form.isWarned.set(false);
    this.total.set((event.target as HTMLSelectElement).value as WjGridAggregateName | '');
  }

  protected onChoice(event: Event): void {
    this.chosenKey.set((event.target as HTMLSelectElement).value);
  }

  /** Puts the chosen column or function at the cursor, in place of what is selected. */
  protected insert(): void {
    const field = this.field().nativeElement;
    const { piece, cursorBack } = this.chosen();
    field.setRangeText(piece, field.selectionStart, field.selectionEnd, 'end');
    const cursor = field.selectionEnd - cursorBack;
    field.focus();
    field.setSelectionRange(cursor, cursor);
    this.onExpressionInput();
  }

  protected onFormKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && isCtrlOrMeta(event) && !isComposingKey(event)) {
      event.preventDefault();
      this.save();
    }
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    // The app may have the component in a form of its own, which is not submitted.
    event.stopPropagation();
    this.save();
  }

  protected cancel(): void {
    this.form.close();
    this.closed.emit();
  }

  /** The browser closed the dialog. */
  protected onClose(): void {
    this.form.giveFocusBack();
    this.closed.emit();
  }

  private show(): void {
    this.total.set(this.entry()?.aggregate ?? '');
    this.form.show();
    this.checkExpression();
    this.writtenAtStart = this.written();
    const first = (this.entry() ? this.field() : this.nameField()).nativeElement;
    first.focus();
    first.setSelectionRange(first.value.length, first.value.length);
  }

  private save(): void {
    clearTimeout(this.timer);
    const problem = nameProblem(this.draft(), this.calculation());
    this.nameProblem.set(problem);
    const checked = this.checkExpression();
    this.isWrong.set(!problem && 'problem' in checked);
    if (problem) {
      this.nameField().nativeElement.focus();
    } else if ('problem' in checked) {
      this.selectWrong(checked.problem);
    } else if (this.written() === this.writtenAtStart) {
      this.cancel();
    } else {
      this.form.close();
      this.saved.emit(checked.entry);
    }
  }

  /** The wrong part selected, or the cursor where something is missing. */
  private selectWrong({ message, start, end }: { message: string; start: number; end: number }) {
    this.line.set(message);
    const field = this.field().nativeElement;
    field.focus();
    field.setSelectionRange(start, end);
  }

  /** Checks what is written now, and says how it goes. */
  private checkExpression(): ReturnType<typeof checkDraft> {
    const calculation = this.calculation();
    const checked = checkDraft(this.draft(), calculation);
    if ('problem' in checked) {
      this.line.set(this.draft().expression === '' ? '' : checked.problem.message);
      return checked;
    }
    this.kind.set(checked.kind);
    const total = this.total();
    if (total && !this.totals().includes(total)) {
      this.total.set('');
    }
    const row = this.port().firstRow();
    this.line.set(row === null ? '' : rowLine(checked, row, calculation));
    return { ...checked, entry: this.withTotal(checked.entry) };
  }

  private withTotal(entry: WjGridCalculatedColumn): WjGridCalculatedColumn {
    const { id, header, expression } = entry;
    const aggregate = this.total();
    return { id, header, expression, ...(aggregate && { aggregate }) };
  }

  private draft(): CalculatedDraft {
    const expression = this.field().nativeElement.value;
    return this.withTotal({
      id: this.entry()?.id ?? this.newId(),
      header: this.nameField().nativeElement.value.trim(),
      expression: expression.trim() === '' ? '' : expression,
    });
  }

  /** All that people can change, to compare. */
  private written(): string {
    const { header, expression, aggregate } = this.draft();
    return JSON.stringify([header, expression, aggregate]);
  }
}
