// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { analyse } from '../charges';
import { parsePages } from './index';
import { extractPdfPages, type PdfJsLike } from './pdf';

/**
 * Integration test on real calls kept OUT of the repository (personal data, see .gitignore): every PDF in docs/
 * must be read without error and pass the arithmetic checks. Skipped when docs/ has no PDF (CI).
 */
const DIR = 'docs';
const files = existsSync(DIR) ? readdirSync(DIR).filter((f) => f.toLowerCase().endsWith('.pdf')) : [];

describe.skipIf(files.length === 0)('real syndic calls (docs/*.pdf, local only)', () => {
  it.each(files)('%s is fully read and consistent', async (f) => {
    const pages = await extractPdfPages(new Uint8Array(readFileSync(`${DIR}/${f}`)), pdfjs as unknown as PdfJsLike);
    const p = parsePages(pages);
    expect(p.lots.length).toBeGreaterThan(0);
    expect(p.checks.filter((c) => !c.ok)).toEqual([]);
    expect(p.fiscal.frequency).not.toBeNull();
    expect(p.fiscal.startMonth).not.toBeNull();
    const lines = p.lots.flatMap((l, li) => l.lines.map((x, i) => ({ id: `${li}${i}`, lotId: '', previousBilled: 0, explanation: '', ...x })));
    // Syndic rounding (truncation to the cent) must never be reported as a significant gap.
    expect(analyse(lines).alerts).toEqual([]);
  });
});
