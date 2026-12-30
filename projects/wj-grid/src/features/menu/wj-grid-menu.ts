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

import { domIdPart } from '../../core/logic/dom-id';
import { focusAfterInput } from '../../core/logic/focus-target';
import { isComposingKey, isCtrlOrMeta } from '../../core/logic/key-modifiers';
import { type Box, placeMenu } from '../../core/logic/placement';
import { focusedFrom, isFrom, listenToScrolls } from '../../core/logic/shadow-root';
import { wrapIndex } from '../../core/logic/wrap-index';
import { WjGridIcon } from '../../core/icon/wj-grid-icon';
import type { MenuItem } from '../../core/contracts/menu-contributor';

/** Why the menu asks to close: the grid returns focus to the header for all but `outside`. */
export type MenuCloseReason = 'escape' | 'tab' | 'outside' | 'dismiss';

/** A chosen item: the index of its contributor in the menu, and its id there. */
export interface MenuChoice {
  readonly contributor: number;
  readonly id: string;
}

/** Where a menu is placed. */
export interface MenuAnchor {
  /** The box of its cell, or the empty one of a point, in the viewport. */
  readonly box: Box;
  /** What opens and closes the menu itself, such as the glyph of a header. */
  readonly toggle: Element | null;
}

/** One rendered item, with its contributor, the id that names it in the DOM, and its ARIA. */
interface MenuEntry {
  readonly item: MenuItem;
  readonly contributor: number;
  readonly domId: string;
  readonly role: 'menuitem' | 'menuitemradio';
  /** A radio's state; null for the other items. */
  readonly checked: boolean | null;
  /** With a hint, the label and the hint have ids of their own: the label names, the hint describes. */
  readonly labelId: string | null;
  readonly hintId: string | null;
  /** The radio's caption and the item's hint, as `aria-describedby` lists them; else null. */
  readonly describedBy: string | null;
  /** The icon of an item of the app, as the value of a CSS mask. */
  readonly mask: string | null;
}

/** Characters that would end the quoted address in `url("…")`, or are not allowed in it. */
const NOT_IN_QUOTES = /["\\\n\r\f]/g;

/** The image at `address` as a CSS value; nothing in the address can add CSS (#856, D7). */
function cssUrl(address: string): string {
  return `url("${address.replace(NOT_IN_QUOTES, encodeURIComponent)}")`;
}

/** A caption or a disabled item does nothing when chosen. */
function isChoosable(entry: MenuEntry): boolean {
  return entry.item.kind !== 'caption' && !entry.item.disabled;
}

function isNewGroup({ item }: MenuEntry, before: MenuEntry): boolean {
  return item.startsGroup === true || item.group !== before.item.group;
}

/** The entry of `item`; `captionId` is its contributor's caption, which describes its radios. */
function toEntry(
  item: MenuItem,
  contributor: number,
  domId: string,
  captionId: string | null,
): MenuEntry {
  const radio = item.kind === 'radio';
  const hintId = item.hint ? `${domId}-hint` : null;
  const described = [radio ? captionId : null, hintId].filter((id) => id !== null);
  return {
    item,
    contributor,
    domId,
    role: radio ? 'menuitemradio' : 'menuitem',
    checked: radio ? !!item.checked : null,
    labelId: item.hint ? `${domId}-label` : null,
    hintId,
    describedBy: described.length > 0 ? described.join(' ') : null,
    mask: item.iconUrl ? cssUrl(item.iconUrl) : null,
  };
}

/**
 * The menu of a header or of a cell (#278): a popover in the top layer, placed under it or at a
 * point, with the ARIA menu pattern's keys. It lives only while open: the grid renders it for the
 * open target and removes it to close it. Not part of the public API.
 *
 * It is outside the grid's focus model: while an item has focus, the grid does not.
 */
@Component({
  selector: 'wj-grid-menu',
  imports: [WjGridIcon],
  templateUrl: './wj-grid-menu.html',
  styleUrl: './wj-grid-menu.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WjGridMenu {
  /**
   * The identity of what the menu is open on: a column, a group fragment (#449) or a cell; a new
   * one places the menu again and focuses its first item.
   */
  readonly target = input.required<string>();
  /** The items of each contributor, in menu order. */
  readonly contributions = input.required<readonly (readonly MenuItem[])[]>();
  /** The accessible name of the menu. */
  readonly label = input.required<string>();
  /** The id prefix of the items, unique per grid. */
  readonly idPrefix = input.required<string>();
  /** Looked up when needed: a header cell can be re-created. */
  readonly anchor = input.required<() => MenuAnchor | null>();
  readonly rtl = input(false);
  /** Whether the last input in the grid was a key: the first item then shows its focus ring. */
  readonly isLastInputKey = input<() => boolean>(() => false);

  /** An enabled item was chosen. */
  readonly choose = output<MenuChoice>();
  readonly closed = output<MenuCloseReason>();

  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const doc = host.ownerDocument;
    const listeners = new AbortController();
    const view = doc.defaultView;
    // A press anywhere else closes the menu and goes on; a press on the glyph that opened it is
    // the glyph's own (it toggles).
    const onPress = (event: Event): void => {
      const glyph = this.anchor()()?.toggle;
      if (!isFrom(event, this.root().nativeElement) && !isFrom(event, glyph)) {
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
    // A change of height only, as from the on-screen keyboard that leaves, keeps the menu.
    const widths = (): string => `${view?.innerWidth} ${view?.visualViewport?.width}`;
    const openedAt = widths();
    const onResize = (): void => {
      if (widths() === openedAt) {
        this.place();
      } else {
        this.closed.emit('dismiss');
      }
    };

    afterRenderEffect(() => {
      this.target();
      untracked(() => {
        const menu = this.root().nativeElement;
        if (!menu.matches(':popover-open')) {
          menu.showPopover();
        }
        this.place();
        // On macOS a right click marks a word, which Ctrl+C would then copy.
        doc.getSelection()?.removeAllRanges();
        this.focusFirstItem({ preventScroll: true });
      });
    });
    // The item with the focus can go, as Remove filter when the app clears the filters (#746). The
    // focus is then on the page, from where no key reaches the menu.
    afterRenderEffect(() => {
      this.entries();
      if (doc.activeElement === doc.body) {
        // It may be out of view in a menu that scrolls.
        this.focusFirstItem();
      }
    });
    afterNextRender(() => {
      const { signal } = listeners;
      doc.addEventListener('pointerdown', onPress, { capture: true, signal });
      listenToScrolls(host, onScroll, signal);
      view?.addEventListener('resize', onResize, { signal });
      view?.visualViewport?.addEventListener('resize', onResize, { signal });
    });
    inject(DestroyRef).onDestroy(() => listeners.abort());
  }

  /**
   * Every item in menu order. Ids are unique per contributor only, so the DOM id holds the
   * contributor's index too.
   */
  protected readonly entries = computed<readonly MenuEntry[]>(() => {
    const prefix = this.idPrefix();
    return this.contributions().flatMap((items, contributor) => {
      let captionId: string | null = null;
      return items.map((item) => {
        const domId = `${prefix}-${contributor}-${domIdPart(item.id)}`;
        if (item.kind === 'caption') {
          captionId = domId;
        }
        return toEntry(item, contributor, domId, captionId);
      });
    });
  });

  /** With one icon in the menu every item keeps its room, so that the labels line up. */
  protected readonly hasIcon = computed(() =>
    this.entries().some(({ item, mask }) => item.icon !== undefined || mask !== null),
  );

  /** With radios every item keeps the room of the check mark: a choice moves nothing. */
  protected readonly hasRadio = computed(() =>
    this.entries().some(({ item }) => item.kind === 'radio'),
  );

  /** A separator goes before an item that starts a new group. */
  protected startsGroup(index: number): boolean {
    const entries = this.entries();
    return index > 0 && isNewGroup(entries[index], entries[index - 1]);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (isCtrlOrMeta(event) || isComposingKey(event)) {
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
        focusNextItem(items, index, 1);
        break;
      case 'ArrowUp':
        focusNextItem(items, index, -1);
        break;
      case 'Home':
        items[0]?.focus();
        break;
      case 'End':
        items.at(-1)?.focus();
        break;
      case 'Enter':
      case ' ':
        this.chooseFocusedItem(event, items, index);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  /** Enter or Space on an item chooses it, once however long the key is held. */
  private chooseFocusedItem(event: KeyboardEvent, items: HTMLElement[], index: number): void {
    if (!event.repeat && index >= 0) {
      this.chooseAt(Number(items[index].dataset['index']));
    }
  }

  /** A click on an item chooses it; handled on the menu, next to its keys. */
  protected onClick(event: MouseEvent): void {
    const item = (event.target as Element).closest<HTMLElement>('.item');
    if (item) {
      this.chooseAt(Number(item.dataset['index']));
    }
  }

  /**
   * The pointer moving over an item focuses it, as the arrows would. One that rests does not:
   * WebKit sends an event without movement when something scrolls under it, and a menu opened with
   * a key there would not start at its first item (#789).
   */
  protected onPointerMove(event: PointerEvent): void {
    if (event.movementX === 0 && event.movementY === 0) {
      return;
    }
    const item = (event.target as Element).closest<HTMLElement>('.item');
    if (item && item !== focusedFrom(item)) {
      item.focus({ preventScroll: true });
    }
  }

  /** A press on the menu but not on an item keeps focus where it is. */
  protected onPointerDown(event: PointerEvent): void {
    if (!(event.target as Element).closest('.item')) {
      event.preventDefault();
    }
  }

  /** Chooses the entry at `index`, an index of `entries` (captions count) as `data-index` gives. */
  private chooseAt(index: number): void {
    const entry = this.entries()[index];
    if (entry && isChoosable(entry)) {
      this.choose.emit({ contributor: entry.contributor, id: entry.item.id });
    }
  }

  private itemElements(): HTMLElement[] {
    return Array.from(this.root().nativeElement.querySelectorAll<HTMLElement>('.item'));
  }

  private focusFirstItem(options?: FocusOptions): void {
    const item = this.firstItem();
    if (item) {
      focusAfterInput(item, this.isLastInputKey()(), options);
    }
  }

  /** The first enabled item, else the first one. */
  private firstItem(): HTMLElement | undefined {
    return this.enabled()[0] ?? this.itemElements()[0];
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
      anchor.box,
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

/**
 * Focuses the item one step down (1) or up (-1) from `index`, wrapping; from outside every item,
 * down goes to the first one and up to the last one.
 */
function focusNextItem(items: HTMLElement[], index: number, step: 1 | -1): void {
  const from = index < 0 && step < 0 ? 0 : index;
  items[wrapIndex(from + step, items.length)]?.focus();
}
