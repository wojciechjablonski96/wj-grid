import { Signal, computed, signal } from '@angular/core';
import type { MoveAmong, MovePreview } from '../core/contracts/column-commands';
import { chainOf } from '../core/logic/column-groups';
import {
  MoveGroups,
  MoveUnit,
  Placement,
  legalPlacements,
  limitGroup,
  moveBlock,
  regather,
  unitIds,
} from '../core/logic/column-moves';
import { MoveDirection, MoveTarget, effectiveOrder } from '../core/logic/column-order';
import type { WjGridColumn } from '../core/angular/wj-grid-column';
import type { WjGridPin } from '../core/model/wj-grid-column-base';
import type { WjGridColumnGroup } from '../core/angular/wj-grid-column-group';

/** The inputs {@link ColumnArrangement} reads. */
export interface ColumnArrangementInputs {
  /** The declared columns, in declared order. */
  readonly columns: Signal<readonly Pick<WjGridColumn<unknown>, 'id' | 'columnGroup'>[]>;
  /** The declared groups by id. */
  readonly groups: Signal<ReadonlyMap<string, WjGridColumnGroup>>;
  /** The saved `order` model. */
  readonly order: Signal<readonly string[]>;
  /** The side each declared column is pinned to. */
  readonly sides: Signal<ReadonlyMap<string, WjGridPin>>;
  /** The declared columns the grid shows, by visibility, width and collapse (never by order). */
  readonly shownIds: Signal<ReadonlySet<string>>;
}

/** The group chains of the columns, and the kept groups. */
export function moveGroupsOf(
  columns: ReturnType<ColumnArrangementInputs['columns']>,
  groups: ReadonlyMap<string, WjGridColumnGroup>,
): MoveGroups {
  const planned = new Map(
    [...groups].map(([id, group]) => [id, { header: group.header, parent: group.parent }]),
  );
  return {
    chains: new Map(columns.map(({ id, columnGroup }) => [id, chainOf(columnGroup, planned)])),
    kept: new Set([...groups.values()].filter((group) => group.keepTogether).map(({ id }) => id)),
  };
}

const NOTHING_MOVING: ReadonlySet<string> = new Set();

/**
 * The order of the columns (#447, § 5): the arranged order the grid works with, the order it
 * shows while move mode or a drag holds a pending move, and the legal places of a move.
 * `ColumnModel` builds it and forwards its reads and commands; it writes no model, so
 * `ColumnModel` stays the only writer of `order`.
 */
export class ColumnArrangement {
  private readonly previewState = signal<MovePreview | null>(null);

  /** The unit in move mode or in a drag, and where it is shown, or null. */
  readonly preview = this.previewState.asReadonly();

  /** The group chains of the declared columns and the kept groups. */
  readonly moveGroups = computed(() => moveGroupsOf(this.inputs.columns(), this.inputs.groups()));

  /**
   * The arranged order (D2): every declared column and every unknown id of `order`, in their
   * saved order, with each kept group in one run per side. Never written on load.
   */
  readonly effectiveIds = computed(() =>
    regather(
      effectiveOrder(
        this.inputs.columns().map((column) => column.id),
        this.inputs.order(),
      ),
      this.moveGroups(),
      this.inputs.sides(),
    ),
  );

  /** The shown ids of the unit in move mode, outlined in the header; empty outside the mode. */
  readonly movingIds = computed(() => {
    const preview = this.preview();
    if (preview?.by !== 'moveMode') {
      return NOTHING_MOVING;
    }
    return this.shownIdsOf(preview.unit);
  });

  /** The order shown: the arranged one, with the pending move applied. */
  readonly displayOrder = computed(() => {
    const preview = this.preview();
    return this.orderWith(preview?.unit ?? null, preview?.target ?? null);
  });

  constructor(private readonly inputs: ColumnArrangementInputs) {}

  previewMove(preview: MovePreview): void {
    this.previewState.set(preview);
  }

  clearPreview(): void {
    this.previewState.set(null);
  }

  /**
   * The arranged order with `unit` moved to `target`; the arranged order itself without one. A
   * group's run is found among the shown columns, or among the declared ones with `declared`
   * (#450, D6: the chooser moves a run whose columns are hidden).
   */
  orderWith(
    unit: MoveUnit | null,
    target: MoveTarget | null,
    among: MoveAmong = 'shown',
  ): readonly string[] {
    const ids = this.effectiveIds();
    return unit && target ? moveBlock(ids, this.idsOf(unit, among), target) : ids;
  }

  /** The places `unit` can go, in logical order, its own place (`target: null`) included (D4). */
  legalPlacements(unit: MoveUnit, among: MoveAmong = 'shown'): readonly Placement[] {
    return legalPlacements(
      this.effectiveIds(),
      unit,
      this.moveGroups(),
      this.inputs.sides(),
      this.shownAmong(among),
    );
  }

  /**
   * The header of the kept group that stops `unit` towards `direction` where it is shown, the
   * pending move applied, or null (§ 7).
   */
  limitGroupHeader(
    unit: MoveUnit,
    direction: MoveDirection,
    among: MoveAmong = 'shown',
  ): string | null {
    const groupId = limitGroup(
      unit,
      direction,
      this.displayOrder(),
      this.moveGroups(),
      this.inputs.sides(),
      this.shownAmong(among),
    );
    return groupId === null ? null : this.groupHeaderOf(groupId);
  }

  /** The shown ids `unit` moves, from the arranged order. */
  shownIdsOf(unit: MoveUnit): ReadonlySet<string> {
    const shown = this.inputs.shownIds();
    return new Set(this.idsOf(unit).filter((id) => shown.has(id)));
  }

  /** A declared group's header, else its id. */
  groupHeaderOf(groupId: string): string {
    return this.inputs.groups().get(groupId)?.header ?? groupId;
  }

  /** The ids `unit` moves, from the arranged order. */
  private idsOf(unit: MoveUnit, among: MoveAmong = 'shown'): readonly string[] {
    return unitIds(
      unit,
      this.effectiveIds(),
      this.moveGroups(),
      this.inputs.sides(),
      this.shownAmong(among),
    );
  }

  private shownAmong(among: MoveAmong): ReadonlySet<string> {
    return among === 'shown'
      ? this.inputs.shownIds()
      : new Set(this.inputs.columns().map((column) => column.id));
  }
}
