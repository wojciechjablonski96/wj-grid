import type { WjGridTable } from '../model/wj-grid-table';
import type { wjGridPdf } from './pdf';
import { readPdf } from './pdf-pages.testing';
import { rowOf, tableOf } from './xlsx-files.testing';

/*
 * The file on a page with a strict policy (#893). The policy is that of a frame: one of the page
 * itself would stay for all the other specs.
 */

const NONCE = 'grid';
const POLICY = `default-src 'none'; script-src 'self' 'nonce-${NONCE}'`;

type StrictWindow = Window & typeof globalThis & { wjGridPdf: typeof wjGridPdf };

/** A page that runs the scripts of its own server alone, with the function that writes the file. */
async function strictPage(): Promise<StrictWindow> {
  const frame = document.createElement('iframe');
  frame.srcdoc = `<!doctype html>
    <meta http-equiv="Content-Security-Policy" content="${POLICY}">
    <script type="module" nonce="${NONCE}">
      import { wjGridPdf } from '/projects/wj-grid/src/core/export/pdf.ts';
      window.wjGridPdf = wjGridPdf;
    </script>`;
  document.body.append(frame);
  onTestFinished(() => frame.remove());
  const page = () => frame.contentWindow as StrictWindow | null;
  await vi.waitFor(() => expect(page()?.wjGridPdf).toBeDefined(), { timeout: 10_000 });
  return page()!;
}

/** What the policy of a page stops from now on. */
function violationsOf({ document }: StrictWindow): readonly string[] {
  const violations: string[] = [];
  document.addEventListener('securitypolicyviolation', ({ effectiveDirective }) =>
    violations.push(effectiveDirective),
  );
  return violations;
}

const requestsOf = ({ performance }: StrictWindow): number =>
  performance.getEntriesByType('resource').length;

const TEXTS = ['Łódź żółć', 'مرحبا'];
const table: WjGridTable = tableOf(TEXTS.map((text) => rowOf([{ text }])));

describe('a PDF on a page with a strict policy', () => {
  it('is written in Polish and in Arabic, with no violation and no request', async () => {
    const page = await strictPage();
    const violations = violationsOf(page);
    const requests = requestsOf(page);

    const file = await page.wjGridPdf(table, { title: TEXTS[0] });

    const { title, pages } = await readPdf(file);
    expect(title).toBe(TEXTS[0]);
    expect(pages[0].tags).toEqual(expect.arrayContaining(TEXTS.map((text) => `    TD ${text}`)));
    expect(violations).toEqual([]);
    expect(requestsOf(page)).toBe(requests);
  });

  it('would have shown a request that the policy stops', async () => {
    const page = await strictPage();
    const violations = violationsOf(page);
    await expect(page.fetch('/favicon.ico')).rejects.toThrow();
    await vi.waitFor(() => expect(violations).toEqual(['connect-src']));
  });
});
