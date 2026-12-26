import type { GestureCommands } from './gesture-commands';
import type { TooltipCommands } from './tooltip-commands';

/** What every drag over the rows and cells of a grid reads and calls (`PointerDrag`). */
export interface PointerDragPort {
  readonly host: HTMLElement;
  readonly gestures: Pick<GestureCommands, 'busy'>;
  readonly gate: { swallowNext(): void };
  readonly cellTooltip: Pick<TooltipCommands, 'hideTooltip'>;
}
