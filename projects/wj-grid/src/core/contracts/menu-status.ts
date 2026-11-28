/**
 * The header menu as other features see it (#265): whether it is open, and closing it without
 * moving focus. Only `HeaderMenuState` writes which column has the menu open.
 */
export interface MenuStatus {
  /** A header menu is open. */
  isOpen(): boolean;
  /** Closes the open menu without moving focus (`closeMenu(false)`); nothing when none is open. */
  close(): void;
}
