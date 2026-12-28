import type { GestureCommands } from '../core/contracts/gesture-commands';
import type { MenuStatus } from '../core/contracts/menu-status';
import type { TooltipCommands } from '../core/contracts/tooltip-commands';

/** What an action from outside the grid ends or closes in it first. */
export interface OutsideActionInputs {
  readonly gestures: Pick<GestureCommands, 'endGesture'>;
  readonly menuStatus: Pick<MenuStatus, 'close'>;
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
  isDestroyed(): boolean;
}

/**
 * How a component next to the grid runs an action of it, as when the chooser opens: a gesture is
 * kept as it is, the menu and the tooltip close (#292, D8). Nothing runs in a destroyed grid.
 */
export function outsideAction(inputs: OutsideActionInputs): (run: () => void) => void {
  return (run) => {
    if (inputs.isDestroyed()) {
      return;
    }
    inputs.gestures.endGesture('commit');
    inputs.menuStatus.close();
    inputs.cellTooltip.hideTooltip();
    run();
  };
}
