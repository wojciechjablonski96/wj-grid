import type { Signal } from '@angular/core';
import type { ChooserDirection, ChooserItem } from '../column-list/chooser-item';
import type { ColumnListDrag } from '../column-list/column-list-drag';
import type { WjGridIntl } from '../angular/wj-grid-intl';
import type { AnnouncerVoice } from '../services/grid-announcer';

/** A column the user can filter. */
export interface PanelFilter {
  readonly id: string;
  readonly header: string;
  /** Its filter in words; `null` without one. */
  readonly words: string | null;
}

/** The columns of the grid, as its column chooser has them. */
export interface PanelColumns {
  readonly items: Signal<readonly ChooserItem[]>;
  readonly canMove: Signal<boolean>;
  readonly canReset: Signal<boolean>;
  readonly drag: ColumnListDrag;
  toggleColumn(change: { id: string; visible: boolean }): void;
  toggleGroup(change: { groupId: string; visible: boolean }): void;
  moveColumn(move: { id: string; direction: ChooserDirection }): void;
  moveGroup(move: { groupId: string; originId: string; direction: ChooserDirection }): void;
  reset(): void;
}

/** What a grid gives the side panel next to it (ADR-0007, #292). */
export interface PanelPort {
  /** The grid's texts, so the panel speaks the grid's language. */
  readonly intl: Pick<WjGridIntl, 'texts'>;
  /** `null` when the user can neither hide nor move columns. */
  readonly columns: Signal<PanelColumns | null>;
  /** The `filterable` columns, hidden ones too, in the order of the list of columns. */
  readonly filters: Signal<readonly PanelFilter[]>;
  /** Opens the filter dialog of a column; focus comes back to `from`. */
  openFilter(columnId: string, from: HTMLElement): void;
  removeFilter(columnId: string): void;
  removeAllFilters(): void;
  /** What the grid says goes through `voice` while that has the focus, until the returned call. */
  speakThrough(voice: AnnouncerVoice): () => void;
}
