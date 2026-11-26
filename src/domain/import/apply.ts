/**
 * Merge a parsed charge call into the user's data (pure; used by the demo repository and mirrored by the
 * `import_charge_call` SQL function for Supabase).
 */
import { round2 } from '../format';
import { buildSchedule, fiscalYearOf, scheduleLabel } from '../schedule';
import type { CallFrequency, ChargeCall, ChargeLine, Cockpit, Lot } from '../types';

export { scheduleLabel };
import type { ParsedChargeCall, ParsedLot } from './types';

/** Lines of past calls, keyed by schedule label ("T2 2025"), so the N-1 comparison survives new imports. */
export type LineArchive = Record<string, ChargeLine[]>;

export type BuildingStatus = 'new' | 'same' | 'other';

export interface ImportPlan {
  /** 'new': the copro has no reference yet (first import) ; 'other': the call is about another building. */
  building: BuildingStatus;
  /** Schedule label of the call ("T2 2026"). */
  label: string;
  /** Fiscal calendar used (the document's when it prints one, else the copro's). */
  frequency: CallFrequency;
  fiscalStartMonth: number;
  /** The document reveals another frequency or fiscal year start: the schedule is rebuilt. */
  calendarChanged: boolean;
  year: number;
  dueDate: string;
  amount: number;
  /** Existing call updated by the import (null: a new call is created). */
  matchId: string | null;
  /** The call becomes the one shown in Analyse (most recent document). */
  becomesCurrent: boolean;
  /** Lot numbers not known yet. */
  newLots: string[];
  lineCount: number;
}

const previousYearLabel = (label: string) => label.replace(/(\d{4})$/, (y) => String(Number(y) - 1));

/** "0011" and "11" designate the same lot. */
export const sameLotNumber = (a: string, b: string) => a.replace(/^0+(?=.)/, '').toUpperCase() === b.replace(/^0+(?=.)/, '').toUpperCase();

const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'sur', 'en', 'au', 'aux']);
/** "49 ROUTE DE PEGOMAS" -> "49 Route de Pegomas" */
export const titleCase = (s: string) =>
  s
    .toLowerCase()
    .split(/(\s+|-|')/)
    .map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join('');

const callAmount = (p: ParsedChargeCall) =>
  p.totals.total ?? round2(p.lots.reduce((s, l) => s + (l.total ?? l.lines.reduce((t, x) => t + x.billed, 0)), 0));

const lineKey = (lotNumber: string, name: string) => `${lotNumber.replace(/^0+(?=.)/, '')}|${name.toLowerCase()}`;

/** General key of a lot: the "charges générales" line, else its first operating-budget line. */
const generalKey = (lot: ParsedLot) => {
  const line = lot.lines.find((l) => /G[EÉ]N[EÉ]RAL/i.test(l.rawName)) ?? lot.lines.find((l) => l.fund === 'adf') ?? lot.lines[0];
  return line ? { shares: line.sharesNum, totalShares: line.sharesDen } : null;
};

export const planImport = (c: Cockpit, p: ParsedChargeCall): ImportPlan => {
  const ref = p.building.reference;
  const building: BuildingStatus = !c.copro.reference ? 'new' : !ref || ref === c.copro.reference ? 'same' : 'other';
  const start = p.periodStart ?? p.statement?.dueDate ?? p.issueDate ?? new Date().toISOString().slice(0, 10);
  const frequency = p.fiscal?.frequency ?? c.account.callFrequency;
  const fiscalStartMonth = p.fiscal?.startMonth ?? c.copro.fiscalStartMonth ?? 1;
  const calendarChanged = frequency !== c.account.callFrequency || fiscalStartMonth !== (c.copro.fiscalStartMonth ?? 1);
  const label = scheduleLabel(start, frequency, fiscalStartMonth);
  const year = fiscalYearOf(start, fiscalStartMonth);
  const dueDate = p.statement?.dueDate ?? p.periodStart ?? start;
  const replace = building !== 'same';
  const rebuild = replace || calendarChanged;
  const match = rebuild && year !== c.calls[0]?.year ? undefined : c.calls.find((x) => x.label === label || x.dueDate === dueDate);
  const current = c.calls.find((x) => x.id === c.currentCallId);
  const becomesCurrent = replace || !current || c.lines.length === 0 || match?.id === current.id || dueDate >= current.dueDate;
  return {
    building,
    label,
    frequency,
    fiscalStartMonth,
    calendarChanged,
    year,
    dueDate,
    amount: callAmount(p),
    matchId: match?.id ?? null,
    becomesCurrent,
    newLots: replace ? p.lots.map((l) => l.number) : p.lots.filter((l) => !c.lots.some((x) => sameLotNumber(x.number, l.number))).map((l) => l.number),
    lineCount: p.lots.reduce((s, l) => s + l.lines.length, 0),
  };
};

export interface ApplyOptions {
  now: Date;
  newId: (prefix: string) => string;
  archive?: LineArchive;
}

/**
 * Apply an import. When the call is about another building (or the copro has no reference yet),
 * the copro identity and the lots are replaced by the document's — callers decide whether that is allowed.
 */
export const applyImport = (c: Cockpit, p: ParsedChargeCall, opts: ApplyOptions): { cockpit: Cockpit; archive: LineArchive; callId: string } => {
  const plan = planImport(c, p);
  const replace = plan.building !== 'same';
  const rebuild = replace || plan.calendarChanged;
  // Another building's history is meaningless here.
  const archive: LineArchive = replace ? {} : { ...(opts.archive ?? {}) };
  const next: Cockpit = structuredClone(c);

  // --- copro identity
  if (replace) {
    next.copro = {
      ...next.copro,
      reference: p.building.reference,
      name: p.building.name ? titleCase(p.building.name) : next.copro.name,
      address: p.building.address ? titleCase(p.building.address) : next.copro.address,
      syndic: p.syndic.name || next.copro.syndic,
    };
  }

  // --- lots
  const lotIdByNumber = new Map<string, string>();
  const lots: Lot[] = replace ? [] : [...next.lots];
  for (const pl of p.lots) {
    const key = generalKey(pl);
    const existing = plan.building === 'other' ? undefined : c.lots.find((x) => sameLotNumber(x.number, pl.number));
    const keep = replace ? undefined : lots.find((x) => sameLotNumber(x.number, pl.number));
    const lot: Lot = {
      id: keep?.id ?? (replace && existing ? existing.id : opts.newId('lot')),
      number: pl.number || existing?.number || '?',
      kind: pl.kind || existing?.kind || 'Lot',
      description: pl.description || existing?.description || '',
      shares: key?.shares ?? existing?.shares ?? 0,
      totalShares: key?.totalShares ?? existing?.totalShares ?? 0,
      surfaceM2: existing?.surfaceM2 ?? 0,
    };
    if (keep) lots[lots.indexOf(keep)] = lot;
    else lots.push(lot);
    lotIdByNumber.set(pl.number, lot.id);
  }
  next.lots = lots;

  // --- fiscal calendar (learnt from the document)
  next.copro.fiscalStartMonth = plan.fiscalStartMonth;
  next.account.callFrequency = plan.frequency;

  // --- schedule: rebuilt for a new copro, rolled over to a new fiscal year when the call is more recent than the whole schedule
  const scheduleYear = next.calls[0]?.year;
  const newSchedule = () =>
    buildSchedule(plan.year, plan.frequency, plan.amount, opts.now, plan.fiscalStartMonth).map((x) => ({ ...x, id: opts.newId('call') }));
  if (rebuild) {
    next.calls = newSchedule();
    // Amounts laid out on another calendar cannot be compared call by call.
    if (plan.calendarChanged) next.previousYearCalls = [];
    if (plan.building === 'other') {
      next.previousYearCalls = [];
      next.annualTotals = [];
    }
  } else if (scheduleYear !== undefined && plan.year > scheduleYear && plan.becomesCurrent) {
    next.previousYearCalls = next.calls.map((x) => x.amount);
    const lastTotal = round2(next.calls.reduce((s, x) => s + x.amount, 0));
    next.annualTotals = [...next.annualTotals.filter((t) => t.year !== scheduleYear), { year: scheduleYear, amount: lastTotal }];
    next.calls = newSchedule();
  }
  let call: ChargeCall | undefined = next.calls.find((x) => x.label === plan.label || x.dueDate === plan.dueDate);
  const paid = p.statement?.amountDue != null ? p.statement.amountDue <= 0.005 : (call?.paid ?? false);
  if (call) {
    Object.assign(call, { amount: plan.amount, dueDate: plan.dueDate, paid, imported: true });
  } else {
    call = { id: opts.newId('call'), label: plan.label, year: plan.year, dueDate: plan.dueDate, amount: plan.amount, paid, imported: true };
    next.calls = [...next.calls, call].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }
  if (p.periodStart) call.periodStart = p.periodStart;
  if (p.periodEnd) call.periodEnd = p.periodEnd;
  // Provisions are equal over the fiscal year: later calls not imported yet follow the new amount.
  if (plan.becomesCurrent) for (const x of next.calls) if (!x.imported && x.dueDate > call.dueDate) x.amount = plan.amount;

  // --- lines (N-1 from the archive, or kept when the same call is imported again)
  const lotNumberById = new Map(c.lots.map((l) => [l.id, l.number]));
  const previous = new Map<string, number>();
  for (const l of archive[previousYearLabel(plan.label)] ?? []) previous.set(lineKey(lotNumberById.get(l.lotId) ?? '', l.name), l.billed);
  if (!replace && c.currentCallId === call.id) for (const l of c.lines) if (l.previousBilled) previous.set(lineKey(lotNumberById.get(l.lotId) ?? '', l.name), l.previousBilled);
  const lines: ChargeLine[] = p.lots.flatMap((pl) =>
    pl.lines.map((pline) => ({
      id: opts.newId('line'),
      lotId: lotIdByNumber.get(pl.number) ?? '',
      fund: pline.fund,
      name: pline.name,
      sharesNum: pline.sharesNum,
      sharesDen: pline.sharesDen,
      posteTotal: pline.posteTotal,
      billed: pline.billed,
      previousBilled: previous.get(lineKey(pl.number, pline.name)) ?? 0,
      explanation: '',
    })),
  );

  if (plan.becomesCurrent) {
    const old = c.calls.find((x) => x.id === c.currentCallId);
    if (!replace && old && old.id !== call.id && c.lines.length) archive[old.label] = c.lines;
    next.lines = lines;
    next.currentCallId = call.id;
  } else {
    archive[plan.label] = lines;
  }

  // --- owner account
  if (plan.becomesCurrent) {
    const a = next.account;
    a.reference = p.owner.reference || a.reference;
    a.callAmount = plan.amount;
    if (p.advances.treasury !== null) a.treasuryAdvance = p.advances.treasury;
    if (p.advances.worksFund !== null) a.worksFundBalance = p.advances.worksFund;
    if (p.statement) {
      a.statement = p.statement.entries;
      a.balanceDue = p.statement.amountDue;
      a.balanceDueDate = p.statement.dueDate;
    } else if (replace) {
      a.statement = [];
      a.balanceDue = null;
      a.balanceDueDate = null;
    }
  }
  return { cockpit: next, archive, callId: call.id };
};
