// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';
import { analyse } from '../charges';
import { parseAmount, parseFrDate, toRows } from './layout';
import { extractPdfPages, type PdfJsLike } from './pdf';
import { parsePages, readChargeCall } from './index';
import { callRank, parseLotDescriptor, prettyLabel } from './timci';
import { ImportFormatError, type PdfPage } from './types';

const FIXTURE = 'e2e/fixtures/appel-timci-demo.pdf';
const lib = pdfjs as unknown as PdfJsLike;
const fixturePages = () => extractPdfPages(new Uint8Array(readFileSync(FIXTURE)), lib);

describe('layout helpers', () => {
  it('parses amounts and dates', () => {
    expect(parseAmount('17175.00')).toBe(17175);
    expect(parseAmount('1 234,56')).toBe(1234.56);
    expect(parseAmount('114')).toBe(114);
    expect(parseAmount('04.93.09.76.00')).toBeNaN();
    expect(parseFrDate('Grasse, le 18/03/2026')).toBe('2026-03-18');
    expect(parseFrDate('01/04/26')).toBe('2026-04-01');
    expect(parseFrDate('32/13/2026')).toBeNull();
  });
  it('groups items sharing a baseline into rows', () => {
    const page: PdfPage = { width: 600, height: 800, items: [{ str: 'B', x: 50, y: 10.5, w: 5 }, { str: 'A', x: 10, y: 10, w: 5 }, { str: 'C', x: 10, y: 20, w: 5 }] };
    expect(toRows(page).map((r) => r.text)).toEqual(['A B', 'C']);
  });
});

describe('labels', () => {
  it('makes syndic labels readable', () => {
    expect(prettyLabel('CHARGES BAT A (CHEVREFEUILLE')).toBe('Charges bât. A (chèvrefeuille)');
    expect(prettyLabel('CHARGES GENERALES')).toBe('Charges générales');
    expect(prettyLabel('Fonds Travaux ALUR 5.00%/BUDGET')).toBe('Fonds travaux ALUR (5 % du budget)');
  });
  it('describes lots', () => {
    expect(parseLotDescriptor('APPARTEMENT Bat:A Eta:2 Por:11')).toEqual({ kind: 'Appartement', description: 'Bât. A · 2e étage · porte 11' });
    expect(parseLotDescriptor('PARKING Bat:A Eta:SSL Por:A11')).toEqual({ kind: 'Parking', description: 'Bât. A · sous-sol · place A11' });
  });

  it('reads the rank of a call', () => {
    expect(['1ère provision', '3ème provision', '2e provision', '4EME PROVISION', 'Appel de fonds', '10 PROV'].map(callRank)).toEqual([1, 3, 2, 4, null, null]);
  });
});

describe('TIMCI appel de fonds (fixture)', () => {
  it('reads the header, the lots, every line and the totals', async () => {
    const p = parsePages(await fixturePages());
    expect(p.syndic).toEqual({ name: 'GESTION DEMO SYNDIC', manager: 'CAMILLE MARTIN' });
    expect(p.building).toEqual({ reference: '01.23456', name: 'RESIDENCE LES CHEVREFEUILLES', address: '12 RUE DES LILAS, 69003 LYON' });
    expect(p.owner).toEqual({ reference: '00042', name: 'DUBOIS Jean' });
    expect(p.issueDate).toBe('2026-11-15');
    expect(p.callLabel).toBe('4ème provision');
    expect([p.periodStart, p.periodEnd]).toEqual(['2026-10-01', '2026-12-31']);
    // 4th quarterly call starting in October: calendar fiscal year.
    expect(p.fiscal).toEqual({ frequency: 'Trimestrielle', startMonth: 1 });
    expect(p.advances).toEqual({ treasury: 320, worksFund: 1240 });
    expect(p.lots.map((l) => [l.number, l.kind, l.description, l.lines.length, l.total])).toEqual([
      ['0101', 'Appartement', 'Bât. A · 1er étage · porte 101', 5, 304.87],
      ['0012', 'Parking', 'Bât. A · sous-sol · place 12', 6, 49.7],
    ]);
    expect(p.lots[1]!.lines[3]).toEqual({ rawName: 'PORTE DE GARAGE BAT A', name: 'Porte de garage bât. A', posteTotal: 180, sharesNum: 1, sharesDen: 15, billed: 13.6, fund: 'adf' });
    expect(p.lots[0]!.lines[4]!.fund).toBe('alur');
    expect(p.totals).toEqual({ adf: 338.32, alur: 16.25, total: 354.57 });
  });

  it('reads the account statement', async () => {
    const s = parsePages(await fixturePages()).statement!;
    expect(s.entries).toHaveLength(11);
    expect(s.entries[2]).toEqual({ date: '2026-01-06', label: 'Virement de M. JEAN DUBOIS', debit: 0, credit: 354.57 });
    expect([s.totalDebit, s.totalCredit, s.amountDue, s.dueDate]).toEqual([1418.28, 1063.71, 354.57, '2026-12-01']);
  });

  it('checks the arithmetic of the document', async () => {
    const p = parsePages(await fixturePages());
    expect(p.checks.map((c) => [c.id, c.ok])).toEqual([
      ['lot-0101', true],
      ['lot-0012', true],
      ['call-total', true],
      ['alur', true],
      ['statement', true],
    ]);
  });

  it('flags the over-billed garage door once analysed', async () => {
    const p = parsePages(await fixturePages());
    const lines = p.lots.flatMap((l, li) => l.lines.map((x, i) => ({ id: `${li}${i}`, lotId: '', previousBilled: 0, explanation: '', ...x })));
    const a = analyse(lines);
    expect(a.counts).toEqual({ exact: 9, minor: 1, big: 1 });
    expect(a.alerts.map((l) => [l.name, l.variance])).toEqual([['Porte de garage bât. A', 1.6]]);
  });

  it('reports inconsistent totals instead of failing', async () => {
    const pages = await fixturePages();
    const tampered = pages.map((pg) => ({ ...pg, items: pg.items.map((i) => (i.str === '304.87' ? { ...i, str: '305.87' } : i)) }));
    const p = parsePages(tampered);
    expect(p.checks.find((c) => c.id === 'lot-0101')).toMatchObject({ ok: false, detail: expect.stringMatching(/somme des postes fait 304,87/) });
  });
});

describe('readChargeCall', () => {
  it('rejects photos and unknown documents with a clear message', async () => {
    await expect(readChargeCall(new File(['x'], 'IMG_1.heic', { type: 'image/heic' }), lib)).rejects.toThrow(/photos arrive bientôt/);
    await expect(readChargeCall(new File(['%PDF-1.4 broken'], 'a.pdf', { type: 'application/pdf' }), lib)).rejects.toBeInstanceOf(ImportFormatError);
    const notACall: PdfPage = { width: 600, height: 800, items: [{ str: 'Facture EDF du mois de novembre 2026', x: 10, y: 10, w: 200 }] };
    expect(() => parsePages([notACall])).toThrow(/pas encore reconnu/);
    expect(() => parsePages([{ width: 600, height: 800, items: [] }])).toThrow(/document scanné/);
  });

  it('reads a PDF file end to end', async () => {
    const file = new File([readFileSync(FIXTURE)], 'appel.pdf', { type: 'application/pdf' });
    const p = await readChargeCall(file, lib);
    expect(p.lots.reduce((s, l) => s + l.lines.length, 0)).toBe(11);
  });
});
