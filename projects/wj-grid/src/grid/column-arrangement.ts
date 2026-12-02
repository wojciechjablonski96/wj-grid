import { Signal, computed, signal } from '@angular/core';
import type { MovePreview } from '../core/contracts/column-commands';
import { effectiveOrder, move } from '../core/logic/column-order';

/** The inputs {@link ColumnArrangement} reads. */
export interface ColumnArrangementInputs {
  /** The ids of the declared columns, in declared order. */
  readonly declaredIds: Signal<readonly string[]>;
  /** The saved `order` model. */
  readonly order: Signal<readonly string[]>;
}

/**
 * The order of the columns (#447, § 5): the order the grid works with, and the order it shows
 * while move mode or a drag holds a pending move. `ColumnModel` builds it and forwards its reads
 * and commands; it writes no model, so `ColumnModel` stays the only writer of `order`.
 */
export class ColumnArrangement {
  private readonly previewState = signal<MovePreview | null>(null);

  /** The column in move mode and where it is shown, or null. */
  readonly preview = this.previewState.asReadonly();

  /** The ids of every declared column and every unknown id of `order`, in their saved order. */
  readonly effectiveIds = computed(() =>
    effectiveOrder(this.inputs.declaredIds(), this.inputs.order()),
  );

  /** The column in move mode, outlined in the header; null outside the mode. */
  readonly movingId = computed(() => this.preview()?.columnId ?? null);

  /** The order shown: the effective one, with the pending move of move mode applied. */
  readonly displayOrder = computed(() => {
    const preview = this.preview();
    const ids = this.effectiveIds();
    return preview?.target
      ? move(ids, preview.columnId, preview.target.anchorId, preview.target.side)
      : ids;
  });

  constructor(private readonly inputs: ColumnArrangementInputs) {}

  previewMove(preview: MovePreview): void {
    this.previewState.set(preview);
  }

  clearPreview(): void {
    this.previewState.set(null);
  }
}
