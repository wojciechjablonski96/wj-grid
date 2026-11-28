/** `stop` ends key routing; `pass` hands the key to the next handler (ADR-0007). */
export type KeyOutcome = 'pass' | 'stop';

/**
 * A part of the grid that takes keys on the grid's cells. It calls `preventDefault()` itself,
 * exactly where it acts on a key; the caller never does.
 */
export interface KeyHandler {
  onKey(event: KeyboardEvent, cell: HTMLElement): KeyOutcome;
}
