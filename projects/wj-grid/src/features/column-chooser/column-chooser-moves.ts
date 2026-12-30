import { type Signal, computed } from '@angular/core';
import type { ChooserDirection, ChooserStep } from '../../core/column-list/chooser-item';
import type { ColumnListDrag, ListPlace } from '../../core/column-list/column-list-drag';
import { columnsOf } from '../../core/column-list/list-places';
import type { ColumnChooserPort } from '../../core/contracts/column-chooser-port';
import type { WjGridTexts } from '../../core/i18n/wj-grid-texts';
import { type ChooserNode, chooserTree } from '../../core/logic/chooser-tree';
import type { MoveUnit, Placement } from '../../core/logic/column-moves';
import { type MoveTarget, sameTarget } from '../../core/logic/column-order';
import { pinSideOrder } from '../../core/logic/pin-layout';

/** What {@link ColumnChooserMoves} reads of the grid, and calls. */
export interface ColumnChooserMovesInputs {
  /** The user moves columns (`reorderColumns`); else no row can. */
  readonly canMove: Signal<boolean>;
  readonly columnModel: Pick<
    ColumnChooserPort<unknown>['columnModel'],
    | 'effectiveIds'
    | 'chosenSides'
    | 'moveGroups'
    | 'headerOf'
    | 'groupHeaderOf'
    | 'legalPlacements'
    | 'orderWith'
    | 'limitGroupHeader'
    | 'move'
  >;
  texts(): Pick<WjGridTexts, 'chooserPosition'>;
  say(text: string): void;
}

/**
 * The order of the chooser's list, and the moves from it: one place with a button (#262, D11; #450,
 * D6), any place with a drag (#858). Every declared column counts as shown.
 */
export class ColumnChooserMoves implements ColumnListDrag {
  /** The list, as nested runs (#450, D1). */
  readonly tree = computed(() => this.treeOf(this.inputs.columnModel.effectiveIds()));

  /** The declared ids in the order of the list: grouped by pin side. */
  readonly ids = computed(() => this.listed(this.inputs.columnModel.effectiveIds()));

  constructor(private readonly inputs: ColumnChooserMovesInputs) {}

  placesOf(unit: MoveUnit): readonly ListPlace[] {
    return this.placementsOf(unit).map(({ target }) => ({
      target,
      tree: this.treeOf(this.inputs.columnModel.orderWith(unit, target, 'declared')),
    }));
  }

  drop(unit: MoveUnit, target: MoveTarget | null): void {
    const placement = this.placementsOf(unit).find((legal) => sameTarget(legal.target, target));
    this.moveTo(unit, placement?.target ?? null);
  }

  /** One legal place up or down: a kept group is crossed in one step and never left. */
  step(unit: MoveUnit, direction: ChooserDirection): void {
    const target = stepFrom(this.placementsOf(unit), direction);
    if (target) {
      this.moveTo(unit, target);
    }
  }

  /** Whether the unit can move one place in `direction`, and the kept group that stops it. */
  stepOf(unit: MoveUnit, direction: ChooserDirection): ChooserStep {
    if (!this.inputs.canMove()) {
      return { possible: false, keptIn: null };
    }
    if (stepFrom(this.placementsOf(unit), direction)) {
      return { possible: true, keptIn: null };
    }
    const towards = direction === 'up' ? 'start' : 'end';
    const keptIn = this.inputs.columnModel.limitGroupHeader(unit, towards, 'declared');
    return { possible: false, keptIn };
  }

  /** Writes the order with `unit` at `target`, if there is one, and says where the unit is then. */
  private moveTo(unit: MoveUnit, target: MoveTarget | null): void {
    const { columnModel, texts, say } = this.inputs;
    if (target) {
      columnModel.move([...columnModel.orderWith(unit, target, 'declared')]);
    }
    const ids = this.ids();
    // A group is where the run that holds its column now starts (#450, D8).
    const [first] = columnsOf(unit, this.tree());
    const position = ids.indexOf(first) + 1;
    if (position > 0) {
      const header =
        unit.kind === 'column'
          ? columnModel.headerOf(unit.id)
          : columnModel.groupHeaderOf(unit.groupId);
      say(texts().chooserPosition(header, position, ids.length));
    }
  }

  private placementsOf(unit: MoveUnit): readonly Placement[] {
    return this.inputs.canMove() ? this.inputs.columnModel.legalPlacements(unit, 'declared') : [];
  }

  /** The list of an order. */
  private treeOf(order: readonly string[]): readonly ChooserNode[] {
    const { chosenSides, moveGroups } = this.inputs.columnModel;
    return chooserTree(this.listed(order), moveGroups().chains, chosenSides());
  }

  private listed(order: readonly string[]): readonly string[] {
    const { chosenSides, moveGroups } = this.inputs.columnModel;
    const { chains } = moveGroups();
    return pinSideOrder(order, chosenSides()).filter((id) => chains.has(id));
  }
}

/** The target one placement up or down from the unit's own place, or null at an end. */
function stepFrom(
  placements: readonly Placement[],
  direction: ChooserDirection,
): MoveTarget | null {
  const own = placements.findIndex((placement) => placement.target === null);
  const next = placements[direction === 'up' ? own - 1 : own + 1];
  return own >= 0 && next ? next.target : null;
}
