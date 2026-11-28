import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';

import { placeMenu } from '../../core/logic/placement';
import { MenuItem, MenuItemId } from './menu-item';

/** Why the menu asks to close: the grid returns focus to the header for all but `outside`. */
export type MenuCloseReason = 'escape' | 'tab' | 'outside' | 'dismiss';

/**
 * The menu of one header (docs/designs/wj-grid-265-header-menu.md): a popover in the top layer,
 * placed under its header, with the ARIA menu pattern's keys. It lives only while open: the grid
 * renders it for the open column and removes it to close it. Not part of the public API.
 *
 * It is outside the grid's focus model: while an item has focus, the grid does not.
 */
@Component({
  selector: 'wj-grid-header-menu',
  templateUrl: './wj-grid-header-menu.html',
  styleUrl: './wj-grid-header-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridHeaderMenu {
  /** The column the menu is open on; a new column places it again and focuses its first item. */
  readonly column = input.required<string>();
  readonly items = input.required<readonly MenuItem[]>();
  /** The accessible name of the menu. */
  readonly label = input.required<string>();
  /** The id prefix of the items, unique per grid. */
  readonly idPrefix = input.required<string>();
  /** The whole sort in words, shown at the start of the sort group (D14); empty for none. */
  readonly caption = input('');
  /** The header cell the menu belongs to, looked up when needed (it can be re-created). */
  readonly anchor = input.required<() => HTMLElement | null>();
  readonly rtl = input(false);

  /** An enabled item was chosen. */
  readonly choose = output<MenuItemId>();
  readonly closed = output<MenuCloseReason>();

  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  constructor() {
    const doc = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.ownerDocument;
    const view = doc.defaultView;
    // A press anywhere else closes the menu and goes on; a press on the glyph that opened it is
    // the glyph's own (it toggles).
    const onPress = (event: Event): void => {
      const target = event.target as Node;
      const glyph = this.anchor()()?.querySelector('.menu-glyph');
      if (!this.root().nativeElement.contains(target) && !glyph?.contains(target)) {
        this.closed.emit('outside');
      }
    };
    // The page or the grid moved under the menu: it would float away from its header. The
    // menu's own scrolling is not a move.
    const onScroll = (event: Event): void => {
      if (!this.root().nativeElement.contains(event.target as Node)) {
        this.closed.emit('dismiss');
      }
    };
    const onResize = (): void => this.closed.emit('dismiss');

    afterRenderEffect(() => {
      this.column();
      untracked(() => {
        const menu = this.root().nativeElement;
        if (!menu.matches(':popover-open')) {
          menu.showPopover();
        }
        this.place();
        this.enabled()[0]?.focus({ preventScroll: true });
      });
    });
    afterNextRender(() => {
      doc.addEventListener('pointerdown', onPress, true);
      doc.addEventListener('scroll', onScroll, true);
      view?.addEventListener('resize', onResize);
      view?.visualViewport?.addEventListener('resize', onResize);
    });
    inject(DestroyRef).onDestroy(() => {
      doc.removeEventListener('pointerdown', onPress, true);
      doc.removeEventListener('scroll', onScroll, true);
      view?.removeEventListener('resize', onResize);
      view?.visualViewport?.removeEventListener('resize', onResize);
    });
  }

  protected itemId(item: MenuItem): string {
    return `${this.idPrefix()}-${item.id}`;
  }

  /** The id of the caption, which describes the radio items. */
  protected readonly captionId = computed(() => `${this.idPrefix()}-key`);

  /** The sort radios are described by the caption (D14), an item with a hint by its hint (#263 D8). */
  protected describedBy(item: MenuItem): string | null {
    const ids = [
      item.group === 'sort' && item.kind === 'radio' && this.caption() ? this.captionId() : null,
      item.hint ? `${this.itemId(item)}-hint` : null,
    ].filter((id) => id !== null);
    return ids.length > 0 ? ids.join(' ') : null;
  }

  /** The caption goes before the first sort item. */
  protected startsSort(index: number): boolean {
    const items = this.items();
    return items[index].group === 'sort' && (index === 0 || items[index - 1].group !== 'sort');
  }

  /** Radio items leave room at their start for the check mark, and the others align with them. */
  protected readonly hasRadio = computed(() => this.items().some((item) => item.kind === 'radio'));

  /** A separator goes before an item that starts a new group. */
  protected startsGroup(index: number): boolean {
    const items = this.items();
    return index > 0 && items[index].group !== items[index - 1].group;
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.isComposing) {
      return;
    }
    if (event.key === 'Escape' || (event.altKey && event.key === 'ArrowUp')) {
      // Kept from an app's own Escape (a dialog around the grid would close too).
      event.preventDefault();
      event.stopPropagation();
      this.closed.emit('escape');
      return;
    }
    if (event.key === 'Tab') {
      // Not prevented: focus goes back to the header, and Tab moves on from there.
      this.closed.emit('tab');
      return;
    }
    if (event.altKey) {
      return;
    }
    const items = this.itemElements();
    const index = items.indexOf(event.target as HTMLElement);
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const from = index < 0 ? (step > 0 ? -1 : 0) : index;
        items[(from + step + items.length) % items.length]?.focus();
        break;
      }
      case 'Home':
        items[0]?.focus();
        break;
      case 'End':
        items.at(-1)?.focus();
        break;
      case 'Enter':
      case ' ':
        if (!event.repeat && index >= 0) {
          this.chooseAt(index);
        }
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  /** A click on an item chooses it; handled on the menu, next to its keys. */
  protected onClick(event: MouseEvent): void {
    const item = (event.target as Element).closest<HTMLElement>('.item');
    if (item) {
      this.chooseAt(Number(item.dataset['index']));
    }
  }

  /** The pointer moving over an item focuses it, as the arrows would. */
  protected onPointerMove(event: PointerEvent): void {
    const item = (event.target as Element).closest<HTMLElement>('.item');
    if (item && item !== item.ownerDocument.activeElement) {
      item.focus({ preventScroll: true });
    }
  }

  /** A press on the menu but not on an item keeps focus where it is. */
  protected onPointerDown(event: PointerEvent): void {
    if (!(event.target as Element).closest('.item')) {
      event.preventDefault();
    }
  }

  private chooseAt(index: number): void {
    const item = this.items()[index];
    if (item && !item.disabled) {
      this.choose.emit(item.id);
    }
  }

  private itemElements(): HTMLElement[] {
    return Array.from(this.root().nativeElement.querySelectorAll<HTMLElement>('.item'));
  }

  private enabled(): HTMLElement[] {
    return this.itemElements().filter((item) => item.getAttribute('aria-disabled') !== 'true');
  }

  /**
   * Under the header, aligned to its start edge; above it when there is more room there. Never
   * taller than the room on its side, so its last item stays on screen (it scrolls inside).
   */
  private place(): void {
    const anchor = this.anchor()();
    if (!anchor) {
      return;
    }
    const menu = this.root().nativeElement;
    const page = menu.ownerDocument.documentElement;
    menu.style.maxBlockSize = '';
    const { top, left, maxHeight } = placeMenu(
      anchor.getBoundingClientRect(),
      { width: menu.offsetWidth, height: menu.offsetHeight },
      { width: page.clientWidth, height: page.clientHeight },
      4,
      this.rtl(),
    );
    menu.style.top = top + 'px';
    menu.style.left = left + 'px';
    menu.style.maxBlockSize = maxHeight + 'px';
  }
}
