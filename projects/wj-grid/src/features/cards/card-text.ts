import { Pipe, PipeTransform } from '@angular/core';
import type { WjGridResolvedColumn } from '../../core/angular/wj-grid-resolved-column';
import type { WjGridCardContext } from '../../core/angular/wj-grid-card';

/**
 * The `text` function of one card (#328, D4): a column's value as its table cell shows it. A pure
 * pipe, so a card keeps the same function until its row or the columns change. Internal.
 */
@Pipe({ name: 'wjCardText' })
export class CardText implements PipeTransform {
  transform<T>(row: T, columns: readonly WjGridResolvedColumn<T>[]): WjGridCardContext<T>['text'] {
    return (column) => columns.find((shown) => shown.id === column.id)?.text(row) ?? '';
  }
}
