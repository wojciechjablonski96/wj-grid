/**
 * The keys during a drag in the list of the columns (#858, D8): none reaches the page. After an
 * Escape that ended the drag its repeats are kept too, or the browser would close the dialog.
 */
export class ListDragKeys {
  private listeners: AbortController | null = null;
  private isEscapeHeld = false;

  constructor(
    private readonly page: Document,
    private readonly onKey: (event: KeyboardEvent) => void,
  ) {}

  /** The drag starts. */
  hold(): void {
    this.release();
    this.listeners = new AbortController();
    const options = { capture: true, signal: this.listeners.signal };
    this.page.addEventListener('keydown', (event) => this.onDown(event), options);
    this.page.addEventListener('keyup', (event) => this.onUp(event), options);
    // Not capturing: that would hear each element that loses the focus.
    this.page.defaultView?.addEventListener('blur', () => this.onBlur(), {
      signal: this.listeners.signal,
    });
  }

  /** The drag is over: only an Escape that is still down is kept. */
  letGo(): void {
    if (!this.isEscapeHeld) {
      this.release();
    }
  }

  /** Every key is the page's again. */
  release(): void {
    this.listeners?.abort();
    this.listeners = null;
    this.isEscapeHeld = false;
  }

  private onDown(event: KeyboardEvent): void {
    if (this.isEscapeHeld && event.key !== 'Escape') {
      return;
    }
    keep(event);
    if (event.key !== 'Escape') {
      this.onKey(event);
    } else if (!this.isEscapeHeld) {
      this.isEscapeHeld = true;
      this.onKey(event);
    }
  }

  private onUp(event: KeyboardEvent): void {
    if (!this.isEscapeHeld) {
      keep(event);
    } else if (event.key === 'Escape') {
      keep(event);
      this.release();
    }
  }

  /** The key may be let go in another window. */
  private onBlur(): void {
    if (this.isEscapeHeld) {
      this.release();
    }
  }
}

function keep(event: KeyboardEvent): void {
  event.preventDefault();
  event.stopPropagation();
}
