// @vitest-environment node
import { readFileSync } from 'node:fs';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeAll, describe, expect, it } from 'vitest';
import { createSeed } from '@/data/seed';
import { analyse } from '../charges';
import { applyImport, planImport, sameLotNumber, scheduleLabel, titleCase } from './apply';
import { parsePages } from './index';
import { extractPdfPages, type PdfJsLike } from './pdf';
import type { ParsedChargeCall } from './types';

let fixture: ParsedChargeCall;
beforeAll(async () => {
  fixture = parsePages(await extractPdfPages(new Uint8Array(readFileSync('e2e/fixtures/appel-timci-demo.pdf')), pdfjs as unknown as PdfJsLike));
});

let n = 0;
const opts = (archive = {}) => ({ now: new Date('2026-11-25T10:00:00'), newId: (p: string) => `${p}-${++n}`, archive });

/** The fixture, moved to another period / building. */
const variant = (patch: Partial<ParsedChargeCall>): ParsedChargeCall => ({ ...structuredClone(fixture), ...patch });

describe('helpers', () => {
  it('labels calls like the schedule', () => {
    expect(scheduleLabel('2026-04-01', 'Trimestrielle')).toBe('T2 2026');
    expect(scheduleLabel('2026-10-01', 'Semestrielle')).toBe('S2 2026');
    expect(scheduleLabel('2026-03-01', 'Mensuelle')).toBe('M3 2026');
  });
  it('compares lot numbers and formats names', () => {
    expect(sameLotNumber('0011', '11')).toBe(true);
    expect(sameLotNumber('0011', '0111')).toBe(false);
    expect(titleCase('49 ROUTE DE PEGOMAS, 06130 GRASSE')).toBe('49 Route de Pegomas, 06130 Grasse');
  });
});

describe('importing a newer version of the current call (same building)', () => {
  it('plans an update of T4 2026', () => {
    expect(planImport(createSeed(), fixture)).toMatchObject({
      building: 'same',
      label: 'T4 2026',
      dueDate: '2026-12-01',
      amount: 354.57,
      matchId: 'call-2026-4',
      becomesCurrent: true,
      newLots: [],
      lineCount: 11,
    });
  });

  it('replaces the lines, keeps lots, N-1 values and the schedule', () => {
    const seed = createSeed();
    const { cockpit: c, callId } = applyImport(seed, fixture, opts());
    expect(callId).toBe('call-2026-4');
    expect(c.currentCallId).toBe('call-2026-4');
    expect(c.lots.map((l) => [l.id, l.number, l.shares, l.totalShares, l.surfaceM2])).toEqual([
      ['lot-0101', '0101', 114, 10000, 57],
      ['lot-0012', '0012', 11, 10000, 0],
    ]);
    expect(c.calls).toHaveLength(4);
    expect(c.calls[3]).toMatchObject({ amount: 354.57, paid: false, imported: true, periodStart: '2026-10-01' });
    expect(c.lines).toHaveLength(11);
    const garage = c.lines.find((l) => l.name === 'Porte de garage bât. A')!;
    expect(garage).toMatchObject({ lotId: 'lot-0012', billed: 13.6, previousBilled: 11.7 });
    expect(analyse(c.lines, c.lots).alerts.map((l) => l.name)).toEqual(['Porte de garage bât. A']);
    expect(c.account).toMatchObject({ reference: '00042', treasuryAdvance: 320, worksFundBalance: 1240, balanceDue: 354.57, balanceDueDate: '2026-12-01' });
    expect(c.account.statement).toHaveLength(11);
    expect(c.copro.name).toBe('Résidence Les Chèvrefeuilles');
    // The input snapshot is not mutated.
    expect(seed.lines[9]!.billed).toBe(5.59);
  });
});

describe('importing an older call', () => {
  it('keeps the current analysis and stores the call in the history', () => {
    const older = variant({ periodStart: '2026-07-01', periodEnd: '2026-09-30', statement: null });
    const plan = planImport(createSeed(), older);
    expect(plan).toMatchObject({ label: 'T3 2026', matchId: 'call-2026-3', becomesCurrent: false });
    const { cockpit, archive } = applyImport(createSeed(), older, opts());
    expect(cockpit.currentCallId).toBe('call-2026-4');
    expect(cockpit.lines[0]!.id).toBe('l1');
    expect(archive['T3 2026']).toHaveLength(11);
    expect(cockpit.calls[2]).toMatchObject({ imported: true, paid: true });
  });
});

describe('importing the first call of a new year', () => {
  it('rolls the schedule over and compares with the same quarter of last year', () => {
    const t1 = variant({ periodStart: '2027-01-01', periodEnd: '2027-03-31', statement: { ...fixture.statement!, dueDate: '2027-01-01', amountDue: 354.57 } });
    const archive = { 'T1 2026': createSeed().lines.map((l) => ({ ...l, billed: l.billed - 1 })) };
    const { cockpit: c } = applyImport(createSeed(), t1, opts(archive));
    expect(c.calls.map((x) => x.label)).toEqual(['T1 2027', 'T2 2027', 'T3 2027', 'T4 2027']);
    expect(c.calls.every((x) => x.amount === 354.57)).toBe(true);
    expect(c.previousYearCalls).toEqual([354.57, 354.57, 354.57, 354.57]);
    expect(c.annualTotals.at(-1)).toEqual({ year: 2026, amount: 1418.28 });
    expect(c.lines.find((l) => l.name === 'Charges générales' && l.lotId === 'lot-0101')!.previousBilled).toBe(198.5);
  });
});

describe('importing a call from another building', () => {
  it('replaces the copro identity, the lots and the schedule', () => {
    const other = variant({
      building: { reference: '03.99999', name: 'LE PARC DES PINS', address: '5 AVENUE DES PINS, 06000 NICE' },
      syndic: { name: 'AUTRE SYNDIC', manager: '' },
      periodStart: '2026-04-01',
      periodEnd: '2026-06-30',
      statement: { ...fixture.statement!, dueDate: '2026-04-01', amountDue: 397.78 },
    });
    const seed = createSeed();
    expect(planImport(seed, other)).toMatchObject({ building: 'other', label: 'T2 2026', newLots: ['0101', '0012'] });
    const { cockpit: c, archive } = applyImport(seed, other, opts({ 'T4 2025': seed.lines }));
    expect(c.copro).toMatchObject({ reference: '03.99999', name: 'Le Parc des Pins', address: '5 Avenue des Pins, 06000 Nice', syndic: 'AUTRE SYNDIC' });
    expect(c.lots).toHaveLength(2);
    expect(c.lines.every((l) => c.lots.some((lot) => lot.id === l.lotId))).toBe(true);
    expect(c.lines.every((l) => l.previousBilled === 0)).toBe(true);
    expect(c.calls.find((x) => x.id === c.currentCallId)).toMatchObject({ label: 'T2 2026', amount: 354.57, paid: false });
    expect(c.previousYearCalls).toEqual([]);
    expect(c.account.balanceDue).toBe(397.78);
    expect(archive).toEqual({});
  });

  it('adopts the building of the first import after onboarding', () => {
    const fresh = createSeed();
    fresh.copro.reference = '';
    fresh.lots = [{ id: 'lot-x', number: '101', kind: 'Appartement', description: '', shares: 100, totalShares: 10000, surfaceM2: 60 }];
    const plan = planImport(fresh, fixture);
    expect(plan.building).toBe('new');
    const { cockpit: c } = applyImport(fresh, fixture, opts());
    expect(c.copro.reference).toBe('01.23456');
    // "101" typed at onboarding is lot "0101" of the document: its id and surface are kept.
    expect(c.lots.map((l) => [l.id, l.number, l.surfaceM2])).toEqual([
      ['lot-x', '0101', 60],
      [expect.stringMatching(/^lot-/), '0012', 0],
    ]);
  });
});

describe('fiscal year not aligned on the calendar year', () => {
  /** The syndic's "3ème provision" of an October → September fiscal year. */
  const shifted = () =>
    variant({
      callLabel: '3ème provision',
      periodStart: '2026-04-01',
      periodEnd: '2026-06-30',
      fiscal: { frequency: 'Trimestrielle', startMonth: 10 },
      statement: { ...fixture.statement!, dueDate: '2026-04-01', amountDue: 397.78 },
    });

  it('learns the fiscal calendar on the first import and rebuilds the schedule', () => {
    const fresh = createSeed();
    fresh.copro.reference = '';
    const plan = planImport(fresh, shifted());
    expect(plan).toMatchObject({ label: 'T3 2026', year: 2026, fiscalStartMonth: 10, calendarChanged: true });
    const { cockpit: c } = applyImport(fresh, shifted(), opts());
    expect(c.copro.fiscalStartMonth).toBe(10);
    expect(c.calls.map((x) => [x.label, x.dueDate])).toEqual([
      ['T1 2026', '2025-10-01'],
      ['T2 2026', '2026-01-01'],
      ['T3 2026', '2026-04-01'],
      ['T4 2026', '2026-07-01'],
    ]);
    expect(c.calls.find((x) => x.id === c.currentCallId)).toMatchObject({ label: 'T3 2026', imported: true });
    expect(c.previousYearCalls).toEqual([]);
  });

  it('keeps the calendar when a later document does not print it', () => {
    const { cockpit: first } = applyImport({ ...createSeed(), copro: { ...createSeed().copro, reference: '' } }, shifted(), opts());
    const next = variant({ callLabel: 'Appel', periodStart: '2026-07-01', periodEnd: '2026-09-30', fiscal: { frequency: null, startMonth: null }, statement: null });
    const plan = planImport(first, next);
    expect(plan).toMatchObject({ label: 'T4 2026', calendarChanged: false, fiscalStartMonth: 10 });
    // October starts fiscal year 2027: the schedule rolls over.
    const oct = variant({ callLabel: '1ère provision', periodStart: '2026-10-01', periodEnd: '2026-12-31', fiscal: { frequency: 'Trimestrielle', startMonth: 10 }, statement: null });
    const { cockpit: c } = applyImport(first, oct, opts());
    expect(c.calls.map((x) => x.label)).toEqual(['T1 2027', 'T2 2027', 'T3 2027', 'T4 2027']);
    expect(c.calls[0]!.dueDate).toBe('2026-10-01');
    expect(c.previousYearCalls).toHaveLength(4);
    expect(c.annualTotals.at(-1)!.year).toBe(2026);
  });
});
