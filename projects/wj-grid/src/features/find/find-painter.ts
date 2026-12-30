import { computed, untracked } from '@angular/core';
import type { FindPort } from '../../core/contracts/find-port';
import { type TextPart, occurrencesOf } from '../../core/logic/find-matches';
import { foldWithPlaces } from '../../core/logic/text-fold';
import type { FindSession } from './find-session';

/** The name of the highlight, shared by the grids of a page (#882, D9). */
const HIGHLIGHT = 'wj-grid-find';
/** On the element of a value: `current`, `whole`, or both (#882, D10). */
const MARK = 'data-wj-grid-find';
/** What the grid adds to a value: it is not of its text. */
const ADDED = '[data-wj-grid-added], [data-wj-grid-overlay]';

interface Marks {
  readonly ranges: readonly Range[];
  /** The words of {@link MARK}, by the element. */
  readonly words: ReadonlyMap<HTMLElement, string>;
}

const NO_MARKS: Marks = { ranges: [], words: new Map() };

/** Shows the matches of a find in the drawn cells, without a change of what is in them (#882, D9). */
export class FindPainter {
  private marks = NO_MARKS;
  private observer: MutationObserver | null = null;
  private readonly place = computed(() =>
    foldWithPlaces(this.port.intl.locale(), this.session.fold()),
  );

  constructor(
    private readonly port: FindPort,
    private readonly session: FindSession,
  ) {}

  /** Runs after a render: again when the matches, the current one or the touch state change. */
  paint(): void {
    const { needle, matches, current } = this.session;
    if (needle() === '') {
      this.end();
      return;
    }
    matches();
    current();
    this.port.canPaintText();
    untracked(() => {
      this.watch();
      this.show(this.marksOfDrawn());
    });
  }

  /** Takes every mark away, and looks at the grid no more. */
  end(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.show(NO_MARKS);
  }

  /** The grid draws other rows as it scrolls, and a template may change by itself (#882, D11). */
  private watch(): void {
    if (this.observer) {
      return;
    }
    this.observer = new MutationObserver(() => untracked(() => this.show(this.marksOfDrawn())));
    this.observer.observe(this.port.host, { childList: true, characterData: true, subtree: true });
  }

  private marksOfDrawn(): Marks {
    const current = this.session.current();
    const ranges: Range[] = [];
    const words = new Map<HTMLElement, string>();
    for (const value of this.port.drawn()) {
      const match = this.session.matchAt(value.row, value.columnId);
      const element = match < 0 ? null : value.element();
      if (element === null) {
        continue;
      }
      const painted = this.rangesIn(element, value.columnId);
      ranges.push(...painted);
      const marks = [match === current && 'current', painted.length === 0 && 'whole'];
      words.set(element, marks.filter(Boolean).join(' '));
    }
    return { ranges, words };
  }

  /** The text to paint in a value; none where the whole of it is marked. */
  private rangesIn(element: HTMLElement, columnId: string | null): readonly Range[] {
    if (columnId === null || !this.port.canPaintText() || !hasHighlights()) {
      return [];
    }
    const nodes = textNodesOf(element);
    const text = nodes.map(({ data }) => data).join('');
    const found = occurrencesOf(this.session.needle(), this.place()(text));
    return found.flatMap((part) => rangesOf(part, nodes));
  }

  private show(marks: Marks): void {
    const { ranges, words } = this.marks;
    this.marks = marks;
    replaceRanges(ranges, marks.ranges);
    for (const element of words.keys()) {
      if (!marks.words.get(element)) {
        element.removeAttribute(MARK);
      }
    }
    for (const [element, value] of marks.words) {
      if (value !== '' && element.getAttribute(MARK) !== value) {
        element.setAttribute(MARK, value);
      }
    }
  }
}

function hasHighlights(): boolean {
  return typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight === 'function';
}

/** Changes the ranges of this grid only: other grids have theirs under the same name. */
function replaceRanges(old: readonly Range[], ranges: readonly Range[]): void {
  if (old.length === 0 && ranges.length === 0) {
    return;
  }
  const highlight = CSS.highlights.get(HIGHLIGHT) ?? new Highlight();
  old.forEach((range) => highlight.delete(range));
  ranges.forEach((range) => highlight.add(range));
  if (highlight.size > 0) {
    CSS.highlights.set(HIGHLIGHT, highlight);
  } else {
    CSS.highlights.delete(HIGHLIGHT);
  }
}

function textNodesOf(element: HTMLElement): readonly Text[] {
  const walker = document.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
    (node) => (isAdded(node) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  );
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    if (walker.currentNode instanceof Text) {
      nodes.push(walker.currentNode);
    }
  }
  return nodes;
}

function isAdded(node: Node): boolean {
  return node instanceof Element && node.matches(ADDED);
}

/** One range for each text node, as Firefox paints no more than one of a range. */
function rangesOf({ start, end }: TextPart, nodes: readonly Text[]): readonly Range[] {
  const ranges: Range[] = [];
  let offset = 0;
  for (const node of nodes) {
    const from = Math.max(start - offset, 0);
    const to = Math.min(end - offset, node.length);
    if (from < to) {
      const range = document.createRange();
      range.setStart(node, from);
      range.setEnd(node, to);
      ranges.push(range);
    }
    offset += node.length;
  }
  return ranges;
}
