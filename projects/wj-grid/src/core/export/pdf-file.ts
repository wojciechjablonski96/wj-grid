const ENCODER = new TextEncoder();
/** The second line has bytes over 127, which say that the file is not a text. */
const START = Uint8Array.from([
  ...ENCODER.encode('%PDF-1.7\n%'),
  ...[0xe2, 0xe3, 0xcf, 0xd3, 0x0a],
]);

/** The most objects that the reader of Chromium takes. */
const MOST_OBJECTS = 4_194_304;
/** The table of places has 32 bits for each. */
const LARGEST = 0xffffffff;
/** How many objects are compressed together. */
const PACK = 500;

/** Where an object is, as the table of places says it: a type and two numbers. */
type Place = readonly [type: number, first: number, second: number];
const NOWHERE: Place = [0, 0, 0];
/** What the format wants in the place of an object 0, which there is not. */
const NO_OBJECT: Place = [0, 0, 0xffff];
const IN_FILE = 1;
const IN_PACK = 2;
/** The bytes of each of the three. */
const PLACE_WIDTHS = [1, 4, 2] as const;
const PLACE_LENGTH = 7;

/**
 * The objects of a PDF, one after the other (#893, D8). An object has a number, by which the others
 * name it, also before it is written.
 */
export class PdfFile {
  private readonly content: BlobPart[] = [START];
  private size = START.length;
  /** By the number of the object. */
  private readonly places: Place[] = [NO_OBJECT];
  private pack: { readonly id: number; readonly text: string }[] = [];

  /** The number of an object whose content comes later. */
  reserve(): number {
    if (this.places.length > MOST_OBJECTS) {
      throw new RangeError('wj-grid: the table is too large for a PDF.');
    }
    return this.places.push(NOWHERE) - 1;
  }

  /** Writes an object that is not a stream. */
  set(id: number, text: string): void {
    this.pack.push({ id, text });
  }

  add(text: string): number {
    const id = this.reserve();
    this.set(id, text);
    return id;
  }

  /** Writes a stream, compressed, with what its dictionary has more. */
  async setStream(
    id: number,
    content: string | Uint8Array<ArrayBuffer>,
    entries = '',
  ): Promise<void> {
    const bytes = typeof content === 'string' ? ENCODER.encode(content) : content;
    const packed = await deflate(bytes);
    const length = packed.reduce((sum, chunk) => sum + chunk.length, 0);
    this.places[id] = [IN_FILE, this.size, 0];
    this.write(
      ENCODER.encode(`${id} 0 obj\n<<${entries}/Filter/FlateDecode/Length ${length}>>stream\n`),
      ...packed,
      ENCODER.encode('\nendstream\nendobj\n'),
    );
  }

  /** Writes the objects that wait, if they are enough to be compressed together. */
  async flush(least = PACK): Promise<void> {
    while (this.pack.length >= least && this.pack.length > 0) {
      await this.writePack(this.pack.splice(0, PACK));
    }
  }

  /** The whole file; `entries` name the first objects that a reader looks for. */
  async end(entries: string): Promise<Blob> {
    await this.flush(1);
    const id = this.reserve();
    const start = this.size;
    // It says its own place too.
    this.places[id] = [IN_FILE, start, 0];
    const widths = PLACE_WIDTHS.join(' ');
    const dictionary = `/Type/XRef/Size ${this.places.length}/W[${widths}]${entries}`;
    await this.setStream(id, this.placesAsBytes(), dictionary);
    this.write(ENCODER.encode(`startxref\n${start}\n%%EOF\n`));
    return new Blob(this.content, { type: 'application/pdf' });
  }

  private async writePack(objects: readonly { id: number; text: string }[]): Promise<void> {
    const pack = this.reserve();
    let at = 0;
    const index = objects.map(({ id, text }, position) => {
      const entry = `${id} ${at}`;
      this.places[id] = [IN_PACK, pack, position];
      // The texts have only ASCII, so that a character is a byte.
      at += text.length + 1;
      return entry;
    });
    const head = `${index.join(' ')}\n`;
    const body = objects.map(({ text }) => text).join('\n');
    const dictionary = `/Type/ObjStm/N ${objects.length}/First ${head.length}`;
    await this.setStream(pack, head + body, dictionary);
  }

  private placesAsBytes(): Uint8Array<ArrayBuffer> {
    const bytes = new Uint8Array(this.places.length * PLACE_LENGTH);
    const view = new DataView(bytes.buffer);
    this.places.forEach(([type, first, second], id) => {
      const at = id * PLACE_LENGTH;
      view.setUint8(at, type);
      view.setUint32(at + 1, first);
      view.setUint16(at + 5, second);
    });
    return bytes;
  }

  private write(...chunks: readonly Uint8Array<ArrayBuffer>[]): void {
    this.content.push(...chunks);
    this.size += chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    if (this.size > LARGEST) {
      throw new RangeError('wj-grid: the file is over 4 GiB.');
    }
  }
}

/** How a dictionary names another object. */
export function ref(id: number): string {
  return `${id} 0 R`;
}

/** A text for the reader of the file, such as its title, in codes: it cannot end the text itself. */
export function hexText(text: string): string {
  return `<FEFF${hexUnits(text)}>`;
}

/** The units of UTF-16 in four digits each. */
export function hexUnits(text: string): string {
  const units = Array.from({ length: text.length }, (_, index) => text.charCodeAt(index));
  return units.map((unit) => unit.toString(16).padStart(4, '0')).join('');
}

/** Read directly: through a `Response` WebKit takes 15 ms for each stream, however small. */
async function deflate(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<readonly Uint8Array<ArrayBuffer>[]> {
  const { writable, readable } = new CompressionStream('deflate');
  const [packed] = await Promise.all([chunksOf(readable), writeTo(writable, bytes)]);
  return packed;
}

async function writeTo(
  writable: WritableStream<BufferSource>,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<void> {
  const writer = writable.getWriter();
  await Promise.all([writer.write(bytes), writer.close()]);
}

async function chunksOf(
  readable: ReadableStream<Uint8Array<ArrayBuffer>>,
): Promise<readonly Uint8Array<ArrayBuffer>[]> {
  const reader = readable.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    chunks.push(next.value);
  }
  return chunks;
}
