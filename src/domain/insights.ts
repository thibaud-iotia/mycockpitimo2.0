import { analyse, cagr, growth, thresholdsFor, type AnalysedLine } from './charges';
import { round2 } from './format';
import { fiscalYearLabel, fiscalYearOf } from './schedule';
import type { AnnualTotal, BudgetItem, Cockpit, Copropriete, Lot, OwnerAccount, ResolutionImpact } from './types';

/** Share of the building owned through all the user's lots (tantièmes généraux). */
export const shareRatio = (lots: Pick<Lot, 'shares' | 'totalShares'>[]) =>
  lots.reduce((s, l) => s + (l.totalShares > 0 ? l.shares / l.totalShares : 0), 0);

export const totalSurface = (lots: Pick<Lot, 'surfaceM2'>[]) => lots.reduce((s, l) => s + (l.surfaceM2 || 0), 0);

/** Money impact of an AG resolution for the user's lots. */
export interface ImpactResult {
  kind: ResolutionImpact['kind'];
  total: number;
  perInstallment?: number;
  installments?: number;
}

export const resolutionImpact = (impact: ResolutionImpact, lots: Lot[], annualCharges: number): ImpactResult => {
  switch (impact.kind) {
    case 'none':
      return { kind: 'none', total: 0 };
    case 'budget':
      return { kind: 'budget', total: round2(annualCharges * impact.rate) };
    case 'works': {
      const total = round2(impact.amount * shareRatio(lots));
      if (impact.installments && impact.installments > 1)
        return { kind: 'works', total, installments: impact.installments, perInstallment: round2(total / impact.installments) };
      return { kind: 'works', total };
    }
  }
};

/** Health score (0..100) from three criteria, each mapped to a 0..100 sub-score. */
export interface HealthCriterion {
  key: 'unpaid' | 'budget' | 'fund';
  label: string;
  score: number;
  ratio: number;
}

export const worksFundRatio = (a: Pick<OwnerAccount, 'worksFundBalance' | 'worksFundTarget'>) =>
  a.worksFundTarget > 0 ? a.worksFundBalance / a.worksFundTarget : 0;

export const healthScore = (copro: Copropriete, account: OwnerAccount) => {
  const clamp = (n: number) => Math.max(0, Math.min(100, n));
  const fundRatio = worksFundRatio(account);
  const criteria: HealthCriterion[] = [
    // 0 % unpaid = 100, 50 % unpaid = 0
    { key: 'unpaid', label: 'Impayés', ratio: copro.unpaidRate, score: clamp(Math.round(100 - copro.unpaidRate * 200)) },
    { key: 'budget', label: 'Budget exécuté', ratio: copro.budgetExecutedRate, score: clamp(Math.round(copro.budgetExecutedRate * 100)) },
    { key: 'fund', label: 'Fonds travaux', ratio: fundRatio, score: clamp(Math.round(fundRatio * 100)) },
  ];
  const score = Math.round(criteria.reduce((s, c) => s + c.score, 0) / criteria.length);
  const verdict = score >= 75 ? 'Bonne' : score >= 50 ? 'Correcte' : 'Fragile';
  return { score, verdict, criteria };
};

export const budgetSplit = (items: BudgetItem[]) => {
  const total = items.reduce((s, i) => s + i.amount, 0);
  return items.map((i) => ({ ...i, ratio: total > 0 ? i.amount / total : 0 }));
};

export const trendSummary = (totals: AnnualTotal[]) => {
  const sorted = [...totals].sort((a, b) => a.year - b.year);
  if (sorted.length < 2) return { sorted, totalGrowth: 0, annualGrowth: 0, first: sorted[0], last: sorted[0] };
  const first = sorted[0]!, last = sorted[sorted.length - 1]!;
  return {
    sorted,
    first,
    last,
    totalGrowth: growth(first.amount, last.amount),
    annualGrowth: cagr(first.amount, last.amount, last.year - first.year),
  };
};

/**
 * Per-item evolution vs. previous year (items with the same name on several lots are summed):
 * the N largest changes, the rest grouped as "Autres postes". Items without N-1 data are ignored.
 */
export const lineEvolution = (lines: AnalysedLine[], top = 4) => {
  const byName = new Map<string, number>();
  for (const l of lines) if (l.previousBilled) byName.set(l.name, (byName.get(l.name) ?? 0) + l.billed - l.previousBilled);
  const deltas = [...byName]
    .map(([name, delta]) => ({ name, delta: round2(delta) }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  const head = deltas.slice(0, top);
  const rest = deltas.slice(top);
  if (rest.length) head.push({ name: 'Autres postes', delta: round2(rest.reduce((s, d) => s + d.delta, 0)) });
  return head;
};

export const benchmarkPosition = (copro: Copropriete, lots: Lot[], annualCharges: number) => {
  const { medianPerM2, minPerM2, maxPerM2 } = copro.benchmark;
  const surface = totalSurface(lots);
  const yours = surface > 0 ? annualCharges / surface : 0;
  const pos = (v: number) => Math.max(0, Math.min(1, (v - minPerM2) / (maxPerM2 - minPerM2 || 1)));
  return {
    yours: Math.round(yours * 10) / 10,
    median: medianPerM2,
    yoursPos: pos(yours),
    medianPos: pos(medianPerM2),
    vsMedian: medianPerM2 > 0 ? yours / medianPerM2 - 1 : 0,
  };
};

/** All derived figures for a cockpit snapshot, in one place so screens stay declarative. */
export const deriveCockpit = (c: Cockpit) => {
  const analysis = analyse(c.lines, c.lots, thresholdsFor(c.prefs));
  const annualCharges = round2(c.calls.reduce((s, x) => s + x.amount, 0));
  const previousAnnual = round2(c.previousYearCalls.reduce((s, x) => s + x, 0));
  const currentCall = c.calls.find((x) => x.id === c.currentCallId) ?? c.calls[c.calls.length - 1] ?? null;
  const start = c.copro.fiscalStartMonth ?? 1;
  const fiscalYear = currentCall?.year ?? fiscalYearOf(new Date().toISOString(), start);
  return {
    analysis,
    annualCharges,
    previousAnnual,
    yoy: growth(previousAnnual, annualCharges),
    currentCall,
    /** Fiscal year shown (named after its end year) and its label: "2026" or "2025/2026". */
    fiscalYear,
    fiscalYearLabel: fiscalYearLabel(fiscalYear, start),
    previousFiscalYearLabel: fiscalYearLabel(fiscalYear - 1, start),
    /** Label of any fiscal year of this copro. */
    yearLabel: (year: number) => fiscalYearLabel(year, start),
    /** Compact label for charts: "2026" or "25/26". */
    shortYearLabel: (year: number) => (start === 1 ? String(year) : `${String(year - 1).slice(2)}/${String(year).slice(2)}`),
    health: healthScore(c.copro, c.account),
    shareRatio: shareRatio(c.lots),
    /** "Lot 0011" or "Lots 0011 · 0075" */
    lotsLabel: lotsLabel(c.lots),
  };
};

/** "Lot 0011" / "Lots 0011 · 0075" / "" */
export const lotsLabel = (lots: Pick<Lot, 'number'>[]) =>
  lots.length === 0 ? '' : `${lots.length > 1 ? 'Lots' : 'Lot'} ${lots.map((l) => l.number).join(' · ')}`;
