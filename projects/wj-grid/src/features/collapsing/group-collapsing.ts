import type { CollapsingPort } from '../../core/contracts/collapsing-port';
import type { KeyHandler, KeyOutcome } from '../../core/contracts/key-handler';
import { hasCtrlMetaOrAlt } from '../../core/logic/key-modifiers';

/**
 * Opening and closing a column group (#264, PR 2): from Enter on the group cell, or a click on
 * its toggle glyph. It writes `openColumnGroups` only through the column model, once per toggle,
 * and announces the group's new state.
 */
export class GroupCollapsing<T> implements KeyHandler {
  constructor(private readonly port: CollapsingPort<T>) {}

  /**
   * Enter on a group cell toggles it, from the active cell (it may be ahead of DOM focus). A
   * held Enter toggles once. Enter on a group that cannot be toggled is left to the next handler.
   */
  onKey(event: KeyboardEvent): KeyOutcome {
    const active = this.port.focus.active();
    if (
      hasCtrlMetaOrAlt(event) ||
      event.shiftKey ||
      event.key !== 'Enter' ||
      active?.kind !== 'group' ||
      !this.canToggle(active.groupId)
    ) {
      return 'pass';
    }
    event.preventDefault();
    if (!event.repeat) {
      this.toggle(active.groupId);
    }
    return 'stop';
  }

  /** Whether collapse applies to the group, so the user can open and close it. */
  canToggle(groupId: string): boolean {
    return this.port.columnModel.collapsibleGroups().has(groupId);
  }

  /**
   * Opens a closed group or closes an open one, and announces its state with the number of its
   * columns now shown. Nothing happens to a group that cannot be toggled, or during a gesture.
   * Focus stays where it is: on the group, whose cell the focus owner recovers.
   */
  toggle(groupId: string): void {
    const isOpen = this.port.columnModel.collapsibleGroups().get(groupId);
    if (isOpen === undefined || this.port.gestures.busy()) {
      return;
    }
    this.port.columnModel.setGroupOpen(groupId, !isOpen);
    const texts = this.port.intl.texts();
    const header = this.headerOf(groupId);
    const shownCount = this.shownCount(groupId);
    this.port.announcer.announce(
      isOpen ? texts.groupCollapsed(header, shownCount) : texts.groupExpanded(header, shownCount),
    );
  }

  private headerOf(groupId: string): string {
    return this.port.columnGroups().find((group) => group.id === groupId)?.header ?? groupId;
  }

  /** The columns shown now that are in the group, or in a group inside it (#888, D8). */
  private shownCount(groupId: string): number {
    const { chains } = this.port.columnModel.moveGroups();
    return this.port.columnModel
      .resolved()
      .filter((column) => chains.get(column.id)?.includes(groupId)).length;
  }
}
