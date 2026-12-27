/** A file of a ZIP, as texts to put one after the other. */
export interface ZipPart {
  readonly name: string;
  readonly texts: Iterable<string>;
}

/** What a ZIP says of a file, twice. */
interface ZipEntry {
  readonly name: Uint8Array<ArrayBuffer>;
  readonly crc: number;
  readonly size: number;
  readonly packed: Blob;
}

const ENCODER = new TextEncoder();

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END = 0x06054b50;
/** 2.0: the first version with folders and `deflate`. */
const VERSION = 20;
const NAMES_ARE_UTF8 = 0x0800;
const DEFLATE = 8;
/** 1 January 1980, the first day a ZIP can say: the same table gives the same file. */
const FIRST_DAY = 0x0021;
/** Offsets and sizes have 32 bits. */
const LARGEST = 0xffffffff;

/** Packs texts as the files of a ZIP (#290, D8); the browser compresses them. */
export async function zip(parts: readonly ZipPart[], type: string): Promise<Blob> {
  const content: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const part of parts) {
    const entry = await entryOf(part);
    const central = centralHeader(entry, offset);
    const local = [localHeader(entry), entry.name, entry.packed];
    content.push(...local);
    directory.push(central, entry.name);
    offset += LOCAL_LENGTH + entry.name.length + entry.packed.size;
    directorySize += central.length + entry.name.length;
    if (offset > LARGEST || entry.size > LARGEST) {
      throw new RangeError('wj-grid: the file is over 4 GiB.');
    }
  }
  const end = endRecord(parts.length, directorySize, offset);
  return new Blob([...content, ...directory, end], { type });
}

async function entryOf({ name, texts }: ZipPart): Promise<ZipEntry> {
  const left = texts[Symbol.iterator]();
  const sum = new Crc32();
  let size = 0;
  // One text at a time, as the compressor asks for it: all of them could be too long for one.
  const bytes = new ReadableStream<BufferSource>({
    pull: (controller) => {
      const next = left.next();
      if (next.done) {
        controller.close();
        return;
      }
      const chunk = ENCODER.encode(next.value);
      sum.add(chunk);
      size += chunk.length;
      controller.enqueue(chunk);
    },
  });
  const packed = await new Response(bytes.pipeThrough(new CompressionStream('deflate-raw'))).blob();
  return { name: ENCODER.encode(name), crc: sum.value(), size, packed };
}

/** The fields of a record in their order, each with its number of bytes. */
type Fields = readonly (readonly [bytes: 2 | 4, value: number])[];

const LOCAL_LENGTH = 30;

function localHeader(entry: ZipEntry): Uint8Array<ArrayBuffer> {
  return record([[4, LOCAL_HEADER], [2, VERSION], ...sharedFields(entry)]);
}

function centralHeader(entry: ZipEntry, offset: number): Uint8Array<ArrayBuffer> {
  return record([
    [4, CENTRAL_HEADER],
    [2, VERSION],
    [2, VERSION],
    ...sharedFields(entry),
    // No comment, on the first disk, no attributes.
    [2, 0],
    [2, 0],
    [2, 0],
    [4, 0],
    [4, offset],
  ]);
}

function sharedFields({ name, crc, size, packed }: ZipEntry): Fields {
  return [
    [2, NAMES_ARE_UTF8],
    [2, DEFLATE],
    [2, 0],
    [2, FIRST_DAY],
    [4, crc],
    [4, packed.size],
    [4, size],
    [2, name.length],
    [2, 0],
  ];
}

function endRecord(count: number, size: number, offset: number): Uint8Array<ArrayBuffer> {
  return record([
    [4, END],
    [2, 0],
    [2, 0],
    [2, count],
    [2, count],
    [4, size],
    [4, offset],
    [2, 0],
  ]);
}

function record(fields: Fields): Uint8Array<ArrayBuffer> {
  const length = fields.reduce((sum, [bytes]) => sum + bytes, 0);
  const view = new DataView(new ArrayBuffer(length));
  let at = 0;
  for (const [bytes, value] of fields) {
    if (bytes === 2) {
      view.setUint16(at, value, true);
    } else {
      view.setUint32(at, value, true);
    }
    at += bytes;
  }
  return new Uint8Array(view.buffer);
}

/** The checksum of a ZIP: CRC-32 with the polynomial of Ethernet, its bits reversed. */
class Crc32 {
  private static readonly TABLE = Uint32Array.from({ length: 256 }, (_, byte) => {
    let rest = byte;
    for (let bit = 0; bit < 8; bit++) {
      rest = rest & 1 ? (rest >>> 1) ^ 0xedb88320 : rest >>> 1;
    }
    return rest;
  });

  private rest = 0xffffffff;

  add(bytes: Uint8Array): void {
    let { rest } = this;
    for (const byte of bytes) {
      rest = Crc32.TABLE[(rest ^ byte) & 0xff] ^ (rest >>> 8);
    }
    this.rest = rest;
  }

  value(): number {
    return (this.rest ^ 0xffffffff) >>> 0;
  }
}
