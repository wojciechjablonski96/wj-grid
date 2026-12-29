import { ChangeDetectionStrategy, Component, computed, input, viewChildren } from '@angular/core';
import { MAX_COMBINED_LEVELS } from '../../core/logic/combined-filter';
import {
  type BooleanChoice,
  type CombinedDraftItem,
  type GroupItem,
  hasNoEffect,
} from './combined-draft';
import type { CombinedEditor } from './combined-editor';
import { combinedConditionText } from './combined-filter-text';
import { type ConditionNames, conditionNames } from './condition-names';
import type { ConditionDraft, DraftProblem } from './filter-draft';
import { WjGridConditionFields } from './wj-grid-condition-fields';

const BOOLEAN_CHOICES: readonly BooleanChoice[] = ['', 'true', 'false', 'blank', 'notBlank'];

/** An item with what is said of it. */
interface ItemView {
  readonly item: CombinedDraftItem;
  /** Its place, "2.1" for the first item of the second item. */
  readonly position: string;
  readonly names: ConditionNames;
  readonly hasNoEffect: boolean;
}

/**
 * A group of the filter across columns, with the groups in it (#787, D9): how its items are
 * joined, the items, and the buttons that add one. The editor is that of the dialog. Not part of
 * the public API.
 */
@Component({
  selector: 'wj-grid-combined-group',
  templateUrl: './wj-grid-combined-group.html',
  styleUrl: './wj-grid-combined-group.scss',
  imports: [WjGridConditionFields],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridCombinedGroup {
  readonly editor = input.required<CombinedEditor>();
  readonly group = input.required<GroupItem>();
  /** Its place, `''` for the outermost. */
  readonly position = input.required<string>();
  /** 1 for the outermost. */
  readonly level = input.required<number>();
  /** The id prefix of the dialog's parts. */
  readonly idPrefix = input.required<string>();

  private readonly fields = viewChildren(WjGridConditionFields);
  private readonly groups = viewChildren(WjGridCombinedGroup);

  protected readonly booleanChoices = BOOLEAN_CHOICES;
  protected readonly texts = computed(() => this.editor().texts());
  protected readonly canAddGroup = computed(() => this.level() < MAX_COMBINED_LEVELS);
  protected readonly items = computed(() =>
    this.group().items.map((item, index) => this.viewOf(item, index)),
  );

  /** Every row of the group and of those in it, with what the fields hold. */
  read(): readonly ConditionDraft[] {
    return [
      ...this.fields().map((fields) => fields.read()),
      ...this.groups().flatMap((group) => group.read()),
    ];
  }

  /** The name of a button that adds to the group, `null` when its words are enough. */
  protected addName(kind: 'condition' | 'group'): string | null {
    const position = this.position();
    return position === '' ? null : this.texts().combinedFilterAddTo(kind, position);
  }

  protected conditionText({ condition }: Extract<CombinedDraftItem, { kind: 'kept' }>): string {
    const { columns, locale } = this.editor();
    return combinedConditionText(condition, columns, locale(), this.texts());
  }

  protected choiceLabel(choice: BooleanChoice): string {
    const texts = this.texts();
    switch (choice) {
      case '':
        return texts.filterAnyValue;
      case 'true':
        return texts.yes;
      case 'false':
        return texts.no;
      default:
        return texts.filterOperator(choice, 'boolean');
    }
  }

  protected problemOf(key: number): DraftProblem | null {
    const problem = this.editor().problem();
    return problem?.key === key ? problem : null;
  }

  private viewOf(item: CombinedDraftItem, index: number): ItemView {
    const place = String(index + 1);
    const position = this.position() === '' ? place : `${this.position()}.${place}`;
    const names = conditionNames((control) => this.texts().combinedFilterField(position, control));
    return { item, position, names, hasNoEffect: hasNoEffect(item) };
  }
}
