import { DestroyRef, Directive, ElementRef, afterNextRender, inject, output } from '@angular/core';
import type { ChartFrame } from '../../core/logic/chart-shapes';
import { fontOf, textMeasure } from './text-measure';

/** What the page says of the box of a drawing; the locale is the grid's. */
export type ChartBoxFrame = Omit<ChartFrame, 'locale'>;

type BoxLook = Omit<ChartBoxFrame, 'measure'>;

/**
 * Gives the size and the font of the box of a drawing, once it is rendered and each time its size
 * changes (#891, D15), or the page: its direction, its theme, a font that arrives. Nothing on a
 * server, so nothing is drawn there.
 *
 * An app may write a style of the page at each frame: what changes nothing here is not told.
 */
@Directive({ selector: '[wjChartFrame]' })
export class ChartFrameReader {
  readonly wjChartFrame = output<ChartBoxFrame>();

  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** What was told last. */
  private told = '';

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const look = (): void => this.look();
      const measureAgain = (): void => this.tell();
      const { documentElement } = this.element.ownerDocument;
      // Not in every DOM an app is tested in.
      const fonts: FontFaceSet | undefined = this.element.ownerDocument.fonts;
      const size = new ResizeObserver(look);
      const page = new MutationObserver(look);
      size.observe(this.element);
      page.observe(documentElement, { attributeFilter: ['class', 'dir', 'style'] });
      fonts?.addEventListener('loadingdone', measureAgain);
      destroyRef.onDestroy(() => {
        size.disconnect();
        page.disconnect();
        fonts?.removeEventListener('loadingdone', measureAgain);
      });
    });
  }

  private look(): void {
    if (this.inWords() !== this.told) {
      this.tell();
    }
  }

  private tell(): void {
    this.told = this.inWords();
    const measure = textMeasure(this.font(), this.element.ownerDocument);
    this.wjChartFrame.emit({ ...this.read(), measure });
  }

  private inWords(): string {
    return JSON.stringify([this.read(), this.font()]);
  }

  private font(): string {
    return fontOf(getComputedStyle(this.element));
  }

  private read(): BoxLook {
    const { clientWidth: width, clientHeight: height, ownerDocument } = this.element;
    const style = getComputedStyle(this.element);
    return {
      width,
      height,
      rem: Number.parseFloat(getComputedStyle(ownerDocument.documentElement).fontSize) || 16,
      fontSize: Number.parseFloat(style.fontSize) || 16,
      isRtl: style.direction === 'rtl',
    };
  }
}
