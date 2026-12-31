/** The size of a sheet of paper, in mm. */
export interface WjGridPaper {
  /** From side to side. */
  readonly width: number;
  /** From top to bottom. */
  readonly height: number;
}

/** A sheet in points, the unit of a PDF: 72 for an inch. */
export interface PdfPaper {
  readonly width: number;
  readonly height: number;
  readonly margin: number;
}

const POINTS_IN_MM = 72 / 25.4;
/** In mm: 200 inches, the most that readers take. */
const LONGEST_SIDE = 5080;
/** Between the margins, in mm: less has no room for two columns. */
const LEAST_ROOM = 50;

const PAPERS = {
  a4: { width: 210, height: 297 },
  letter: { width: 215.9, height: 279.4 },
} as const;

/** The sheet that an app asks for (#893, D1), or an error that says what is wrong with it (D12). */
export function paperOf(
  paper: keyof typeof PAPERS | WjGridPaper,
  isLandscape: boolean,
  margin: number,
): PdfPaper {
  const sides: WjGridPaper | undefined = typeof paper === 'string' ? PAPERS[paper] : paper;
  if (!sides) {
    throw new RangeError(`wj-grid: there is no paper "${String(paper)}": give its size in mm.`);
  }
  const width = isLandscape ? Math.max(sides.width, sides.height) : sides.width;
  const height = isLandscape ? Math.min(sides.width, sides.height) : sides.height;
  check(width, height, margin);
  return {
    width: width * POINTS_IN_MM,
    height: height * POINTS_IN_MM,
    margin: margin * POINTS_IN_MM,
  };
}

function check(width: number, height: number, margin: number): void {
  if (![width, height, margin].every((size) => Number.isFinite(size)) || margin < 0) {
    throw new RangeError('wj-grid: the paper and the margin of a PDF are sizes in mm.');
  }
  if (Math.max(width, height) > LONGEST_SIDE) {
    throw new RangeError(`wj-grid: a side of the paper is over ${LONGEST_SIDE} mm.`);
  }
  if (Math.min(width, height) - 2 * margin < LEAST_ROOM) {
    throw new RangeError(`wj-grid: less than ${LEAST_ROOM} mm are left between the margins.`);
  }
}
