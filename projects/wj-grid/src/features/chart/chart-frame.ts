import { DestroyRef, Directive, ElementRef, afterNextRender, inject, output } from '@angular/core';
import type { ChartFrame } from '../../core/logic/chart-shapes';
import { textMeasure } from './text-measure';

/** What the page says of the box of a drawing; the locale is the grid's. */
export type ChartBoxFrame = Omit<ChartFrame, 'locale'>;

/**
 * Gives the size and the font of the box of a drawing, once it is rendered and each time its size
 * changes (#891, D15), or the page: its direction, its theme, a font that arrives. Nothing on a
 * server, so nothing is drawn there.
 */
@Directive({ selector: '[wjChartFrame]' })
export class ChartFrameReader {
  readonly wjChartFrame = output<ChartBoxFrame>();

  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const tell = (): void => this.wjChartFrame.emit(this.read());
      const { documentElement, fonts } = this.element.ownerDocument;
      const size = new ResizeObserver(tell);
      const page = new MutationObserver(tell);
      size.observe(this.element);
      page.observe(documentElement, { attributeFilter: ['class', 'dir', 'style'] });
      fonts.addEventListener('loadingdone', tell);
      destroyRef.onDestroy(() => {
        size.disconnect();
        page.disconnect();
        fonts.removeEventListener('loadingdone', tell);
      });
    });
  }

  private read(): ChartBoxFrame {
    const { clientWidth: width, clientHeight: height, ownerDocument } = this.element;
    const style = getComputedStyle(this.element);
    return {
      width,
      height,
      rem: Number.parseFloat(getComputedStyle(ownerDocument.documentElement).fontSize) || 16,
      fontSize: Number.parseFloat(style.fontSize) || 16,
      isRtl: style.direction === 'rtl',
      measure: textMeasure(style, ownerDocument),
    };
  }
}
