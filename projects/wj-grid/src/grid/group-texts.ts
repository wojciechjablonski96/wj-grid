import { type Signal, computed } from '@angular/core';
import type { WjGridIntl } from '../core/angular/wj-grid-intl';
import type { WjGridResolvedColumn } from '../core/angular/wj-grid-resolved-column';
import { type Total, totalOf } from '../core/logic/aggregates';
import { isBlank } from '../core/logic/blank';
import type { GroupRow } from '../core/logic/group-rows';
import { resolveColumn } from '../core/logic/resolve-column';
import { type SortColumn, sortColumn } from '../core/logic/sort-rows';
import { tableCell } from '../core/logic/table-cell';
import type { TextOrder } from '../core/logic/text-order';
import type { WjGridColumnType } from '../core/model/wj-grid-column-base';
import type { WjGridTableCell } from '../core/model/wj-grid-table';
import { givenValues } from './given-values';

/** What {@link GroupTexts} reads. */
export interface GroupTextsInputs<T> {
  /** Every column, the hidden ones too, by id. */
  readonly columns: Signal<ReadonlyMap<string, WjGridResolvedColumn<T>>>;
  readonly textOrder: Signal<TextOrder>;
  readonly intl: WjGridIntl;
}

/**
 * The labels and the totals of the groups: of the rows (#285), or as a server sent them
 * (#785, D2).
 */
export class GroupTexts<T> {
  /** How a column of each type without `format` writes a value; one formatter for all the groups. */
  private readonly defaultTexts = computed(() => {
    const { locale, texts } = this.inputs.intl;
    const textOf = (type: WjGridColumnType) =>
      resolveColumn<T>({ id: '', header: '', type }, locale(), texts()).textOf;
    return {
      text: textOf('text'),
      number: textOf('number'),
      date: textOf('date'),
      boolean: textOf('boolean'),
    };
  });

  /**
   * The totals asked for: gone with their group, and all of them when the columns change. Each is a
   * signal, as the `value` and the `aggregate` of a column may read signals of the app.
   */
  private readonly totals = computed(() => {
    this.inputs.columns();
    return new WeakMap<GroupRow<T>, Map<string, Signal<Total<T>>>>();
  });

  constructor(private readonly inputs: GroupTextsInputs<T>) {}

  /** The value the rows of a group share, as its label says it (#285, D5). */
  labelOf(group: GroupRow<T>): string {
    const texts = this.inputs.intl.texts();
    const column = this.inputs.columns().get(group.columnId);
    if (group.label !== null) {
      return group.label;
    }
    if (group.valueKey === null) {
      return texts.rowGroupBlank;
    }
    if (!column) {
      // A server has not answered yet to what is asked without the column (#889, D7).
      return group.valueKey;
    }
    return group.totals === null
      ? this.labelOfRows(group, group.valueKey, column)
      : this.labelOfKey(group.valueKey, column);
  }

  private labelOfRows(
    group: GroupRow<T>,
    valueKey: string,
    column: WjGridResolvedColumn<T>,
  ): string {
    if (column.source.type === 'date' && column.source.valueKey) {
      // As a month: the day of one row would say something else.
      return valueKey;
    }
    if (column.source.type === 'date') {
      // The group is of a day: a format with the time would say that of one row.
      return this.defaultTexts().date(column.value(group.rows[0]), group.rows[0]);
    }
    // A format may leave a value without text.
    return column.text(group.rows[0]) || valueKey;
  }

  /** A server sent only the key, and maybe no row is loaded. */
  private labelOfKey(valueKey: string, { source }: WjGridResolvedColumn<T>): string {
    const given = givenValues(source, this.inputs.intl.texts());
    const text = given.find(({ key }) => key === valueKey)?.text;
    if (text) {
      return text;
    }
    const isDay = source.type === 'date' && !source.valueKey;
    return isDay ? this.defaultTexts().date(valueKey, NO_ROW) : valueKey;
  }

  /** The text of a column's total in a group; `''` without one. */
  totalText(group: GroupRow<T>, column: WjGridResolvedColumn<T>): string {
    const { aggregate, aggregateFormat, format } = column.source;
    if (aggregate === undefined) {
      return '';
    }
    const total = this.totalOf(group, column);
    if (isBlank(total.value)) {
      return '';
    }
    if (aggregateFormat) {
      return aggregateFormat(total.value);
    }
    if (total.row !== undefined && format) {
      return format(total.value, total.row);
    }
    // Of no row, so not a value of the column: its default text, never its `format`.
    const textOf = this.defaultTexts()[totalType(column) ?? 'text'];
    return textOf(total.value, group.rows[0] ?? NO_ROW);
  }

  /** The total for a file, with what is behind the text (#290, D4). */
  totalCell(group: GroupRow<T>, column: WjGridResolvedColumn<T>): WjGridTableCell {
    const { aggregateFormat, format, type } = column.source;
    const text = this.totalText(group, column);
    if (aggregateFormat && type !== 'number') {
      return { text };
    }
    const { value, row } = this.totalOf(group, column);
    const isFormatted = row !== undefined && format !== undefined;
    return tableCell(text, { value, type: totalType(column), isFormatted });
  }

  /** The total of a column that has an `aggregate`. */
  totalOf(group: GroupRow<T>, column: WjGridResolvedColumn<T>): Total<T> {
    if (group.totals !== null) {
      return { value: Object.hasOwn(group.totals, column.id) ? group.totals[column.id] : null };
    }
    const totals = this.totals().get(group) ?? new Map<string, Signal<Total<T>>>();
    this.totals().set(group, totals);
    const known = totals.get(column.id);
    if (known) {
      return known();
    }
    const total = computed(() =>
      totalOf(
        {
          aggregate: column.source.aggregate!,
          value: (row) => column.value(row),
          isWrong: (row) => column.isWrong(row),
          order: this.orderOf(column),
        },
        group.rows,
      ),
    );
    totals.set(column.id, total);
    return total();
  }

  /** How the values of a column sort. */
  orderOf(column: WjGridResolvedColumn<T>): SortColumn<T> {
    return sortColumn(column.source, column.value, column.text, this.inputs.textOrder());
  }
}

/** For the default texts, which read the value alone. */
const NO_ROW = undefined as never;

/** The type of a total: that of the column for one of its values or for the app's own total. */
function totalType<T>({ source }: WjGridResolvedColumn<T>): WjGridColumnType | undefined {
  const { aggregate, type } = source;
  const isOfColumn = aggregate === 'min' || aggregate === 'max' || typeof aggregate === 'function';
  return isOfColumn ? type : 'number';
}
