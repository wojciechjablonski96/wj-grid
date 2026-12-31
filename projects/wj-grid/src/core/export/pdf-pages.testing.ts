/* A PDF as a program shows it: by pdf.js, which knows nothing of how we write it. */
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
// With this one it reads the file here, without a worker of its own.
import 'pdfjs-dist/legacy/build/pdf.worker.mjs';

export interface ReadText {
  readonly text: string;
  /** In points from the lower left corner: the start of the text, and where it stands. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly size: number;
  readonly isBold: boolean;
}

export interface ReadPage {
  readonly width: number;
  readonly height: number;
  readonly texts: readonly ReadText[];
  /** The tags with their texts, one a line, each further in than the one that has it. */
  readonly tags: readonly string[];
  /** The texts that no tag has. */
  readonly artifacts: readonly string[];
}

export interface ReadPdf {
  readonly title: string | undefined;
  readonly language: string | null;
  readonly pages: readonly ReadPage[];
}

type PdfDocument = Awaited<ReturnType<typeof getDocument>['promise']>;
type PdfPage = Awaited<ReturnType<PdfDocument['getPage']>>;
type Content = Awaited<ReturnType<PdfPage['getTextContent']>>;
type Tag = Awaited<ReturnType<PdfPage['getStructTree']>>;

export async function readPdf(file: Blob): Promise<ReadPdf> {
  const data = new Uint8Array(await file.arrayBuffer());
  const task = getDocument({ data, stopAtErrors: true, useSystemFonts: true });
  const document = await task.promise;
  const { info } = await document.getMetadata();
  const { Title: title, Language: language } = info as { Title?: string; Language: string | null };
  const pages: ReadPage[] = [];
  for (let number = 1; number <= document.numPages; number++) {
    pages.push(await readPage(await document.getPage(number)));
  }
  await task.destroy();
  return { title, language, pages };
}

async function readPage(page: PdfPage): Promise<ReadPage> {
  const [left, bottom, right, top] = page.view;
  const content = await page.getTextContent({ includeMarkedContent: true });
  const marked = textsByMark(content);
  const boldFonts = await boldFontsOf(page, content);
  const texts = content.items.flatMap((item) =>
    'str' in item && item.str.trim()
      ? [
          {
            text: item.str,
            x: item.transform[4],
            y: item.transform[5],
            width: item.width,
            size: item.height,
            isBold: boldFonts.has(item.fontName),
          },
        ]
      : [],
  );
  const tree = (await page.getStructTree()) as Tag | null;
  return {
    width: right - left,
    height: top - bottom,
    texts,
    tags: tree ? linesOfTag(tree, marked, 0).slice(1) : [],
    artifacts: marked.get('') ?? [],
  };
}

/** The names of the fonts of a sheet that are bold: only what draws a sheet loads them. */
async function boldFontsOf(page: PdfPage, { styles }: Content): Promise<ReadonlySet<string>> {
  await page.getOperatorList();
  const fonts = Object.keys(styles).map(
    (name) =>
      new Promise<string>((resolve) => {
        page.commonObjs.get(name, ({ bold }: { bold: boolean }) => resolve(bold ? name : ''));
      }),
  );
  return new Set(await Promise.all(fonts));
}

/** The texts of each mark; those of artifacts are under an empty name. */
function textsByMark({ items }: Content): ReadonlyMap<string, string[]> {
  const texts = new Map<string, string[]>();
  let mark = '';
  for (const item of items) {
    if ('type' in item) {
      mark = item.type === 'beginMarkedContentProps' ? (item.id ?? '') : '';
    } else if (item.str.trim()) {
      texts.set(mark, [...(texts.get(mark) ?? []), item.str]);
    }
  }
  return texts;
}

function linesOfTag(
  { role, children }: Tag,
  marked: ReadonlyMap<string, readonly string[]>,
  depth: number,
): readonly string[] {
  const texts = children.flatMap((child) =>
    'id' in child ? (marked.get(child.id as string) ?? ['?']) : [],
  );
  const inner = children.flatMap((child) =>
    'role' in child ? linesOfTag(child as Tag, marked, depth + 1) : [],
  );
  return [[' '.repeat(Math.max(0, depth - 1)) + role, ...texts].join(' '), ...inner];
}
