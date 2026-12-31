import { type PdfFile, ref } from './pdf-file';
import type { PdfRow } from './pdf-rows';

/** What a screen reader knows of a cell, by its row: a header says of what it is one. */
const CELLS = {
  header: { tag: 'TH', scope: '/A<</O/Table/Scope/Column>>' },
  label: { tag: 'TH', scope: '/A<</O/Table/Scope/Row>>' },
  row: { tag: 'TD', scope: '' },
} as const;

/** The end of anything that has a mark. */
export const END_OF_MARK = 'EMC\n';
/** The start of what screen readers skip. */
export const ARTIFACT = '/Artifact BMC\n';

/** An element of the tree, whose children are still to come. */
interface PdfElement {
  readonly id: number;
  readonly tag: string;
  readonly parent: number;
  readonly children: string[];
}

/**
 * The tree that says what the texts are: a title, and a table on each sheet (#893, D9). Each text has
 * a mark, a number on its sheet, by which its element finds it.
 */
export class PdfTags {
  /** The object that the document names as the root of the tree. */
  readonly root: number;
  private readonly document: PdfElement;
  private heading: PdfElement | undefined;
  /** For each sheet, the object with the elements of its marks. */
  private readonly sheets: number[] = [];

  /** What follows is of the sheet that is written now. */
  private sheet = 0;
  private marks: number[] = [];
  /** Its table, the sections of it and their rows, in the order in which they came. */
  private elements: PdfElement[] = [];

  constructor(private readonly file: PdfFile) {
    this.root = file.reserve();
    this.document = { id: file.reserve(), tag: 'Document', parent: this.root, children: [] };
  }

  /** What the sheet, the object `id`, says of its marks; those that follow are on it. */
  startSheet(id: number): string {
    this.sheet = id;
    this.marks = [];
    this.elements = [];
    return `/StructParents ${this.sheets.length}/Tabs/S`;
  }

  /** The mark of the lines of the title that are on this sheet. */
  startTitle(): string {
    this.heading ??= this.childOf(this.document, 'H1');
    const mark = this.marks.length;
    this.heading.children.push(`<</Type/MCR/Pg ${ref(this.sheet)}/MCID ${mark}>>`);
    return this.startMark(this.heading);
  }

  /** The mark of each cell of the next row, in order; a cell without text is there without one. */
  startRow(kind: PdfRow['kind']): (isEmpty: boolean) => string {
    const row = this.addToSheet(this.sectionFor(kind === 'header' ? 'THead' : 'TBody'), 'TR');
    return (isEmpty) => {
      // The label is the first cell; those after it are as in any row.
      const isAfterLabel = kind === 'label' && row.children.length > 0;
      const { tag, scope } = CELLS[isAfterLabel ? 'row' : kind];
      const cell = this.childOf(row, tag);
      if (isEmpty) {
        this.write(cell, scope);
        return '';
      }
      this.write(cell, `${scope}/Pg ${ref(this.sheet)}/K ${this.marks.length}`);
      return this.startMark(cell);
    };
  }

  endSheet(): void {
    this.elements.forEach((element) => this.writeWithChildren(element));
    this.sheets.push(this.file.add(`[${this.marks.map(ref).join(' ')}]`));
  }

  /** Writes what the sheets have in common. */
  end(): void {
    if (this.heading) {
      this.writeWithChildren(this.heading);
    }
    this.writeWithChildren(this.document);
    const sheets = this.sheets.map((id, index) => `${index} ${ref(id)}`).join(' ');
    const parents = `/ParentTree<</Nums[${sheets}]>>/ParentTreeNextKey ${this.sheets.length}`;
    this.file.set(this.root, `<</Type/StructTreeRoot/K ${ref(this.document.id)}${parents}>>`);
  }

  /** The head or the body of the table of this sheet; its rows come one section after the other. */
  private sectionFor(tag: 'THead' | 'TBody'): PdfElement {
    const table = this.elements[0] ?? this.addToSheet(this.document, 'Table');
    const section = this.elements.find((element) => element.tag === tag);
    return section ?? this.addToSheet(table, tag);
  }

  private addToSheet(parent: PdfElement, tag: string): PdfElement {
    const element = this.childOf(parent, tag);
    this.elements.push(element);
    return element;
  }

  private childOf(parent: PdfElement, tag: string): PdfElement {
    const id = this.file.reserve();
    parent.children.push(ref(id));
    return { id, tag, parent: parent.id, children: [] };
  }

  private startMark({ id, tag }: PdfElement): string {
    return `/${tag} <</MCID ${this.marks.push(id) - 1}>> BDC\n`;
  }

  private writeWithChildren(element: PdfElement): void {
    this.write(element, `/K[${element.children.join(' ')}]`);
  }

  private write({ id, tag, parent }: PdfElement, entries: string): void {
    this.file.set(id, `<</Type/StructElem/S/${tag}/P ${ref(parent)}${entries}>>`);
  }
}
