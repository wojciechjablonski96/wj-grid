/** A file or a folder, as it is on the disk of the server. */
export interface StoredFile {
  /** Its path. */
  readonly id: string;
  readonly folderId: string | null;
  readonly name: string;
  /** In kB; `null` for a folder. */
  readonly size: number | null;
}

const folder = (name: string, folderId: string | null = null): StoredFile => ({
  id: folderId === null ? name : `${folderId}/${name}`,
  folderId,
  name,
  size: null,
});

const file = (name: string, size: number, folderId: string | null = null): StoredFile => ({
  ...folder(name, folderId),
  size,
});

const twoDigits = (count: number): string => String(count).padStart(2, '0');

const numbered = (count: number, one: (number: number) => StoredFile): readonly StoredFile[] =>
  Array.from({ length: count }, (_, index) => one(index + 1));

const PLACES = ['Harbour', 'Market', 'Old town', 'Beach'];

const photosOf = (year: string, count: number): readonly StoredFile[] => [
  folder(year, 'Photos'),
  ...numbered(count, (number) =>
    file(
      `${PLACES[number % PLACES.length]} ${twoDigits(number)}.jpg`,
      1800 + ((number * 137) % 900),
      `Photos/${year}`,
    ),
  ),
];

const invoicesOf = (year: string, count: number): readonly StoredFile[] => [
  folder(year, 'Invoices'),
  ...numbered(count, (number) =>
    file(`Invoice ${year}-${twoDigits(number)}.pdf`, 80 + ((number * 29) % 60), `Invoices/${year}`),
  ),
];

export const FILES: readonly StoredFile[] = [
  folder('Contracts'),
  file('Harbour rent.pdf', 412, 'Contracts'),
  file('Insurance.pdf', 388, 'Contracts'),
  folder('Drafts'),
  folder('Invoices'),
  ...invoicesOf('2025', 48),
  ...invoicesOf('2026', 36),
  folder('Photos'),
  ...photosOf('2025', 130),
  ...photosOf('2026', 65),
  file('Budget.xlsx', 64),
  file('Read me.txt', 2),
];
