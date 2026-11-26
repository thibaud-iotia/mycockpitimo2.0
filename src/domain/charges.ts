import { eur, pctInt, round2 } from './format';
import type { ChargeCall, ChargeLine, Lot, VarianceKind } from './types';

/**
 * Variance thresholds.
 * - below `exactAbs` (5 centimes) the line is considered exact (rounding noise);
 * - a line is "significant" when the gap reaches `alertAbs` (1 €, the alert threshold shown to users)
 *   OR when it represents at least `alertRel` of the expected amount (catches small items billed 20 % too much).
 */
export interface Thresholds {
  exactAbs: number;
  alertAbs: number;
  alertRel: number;
}
export const THRESHOLDS: Thresholds = { exactAbs: 0.05, alertAbs: 1, alertRel: 0.1 };

/** Alert thresholds of a user: the € threshold is a preference, the others are fixed. */
export const thresholdsFor = (prefs?: { alertThreshold?: number } | null): Thresholds => {
  const abs = prefs?.alertThreshold;
  return abs && abs > THRESHOLDS.exactAbs ? { ...THRESHOLDS, alertAbs: abs } : THRESHOLDS;
};

/** Expected share of an expense item for a lot, rounded to the cent. */
export const expectedShare = (posteTotal: number, num: number, den: number): number => {
  if (!(den > 0) || num < 0) throw new RangeError(`Invalid shares ${num}/${den}`);
  return round2((posteTotal * num) / den);
};

export const classifyVariance = (variance: number, expected: number, t = THRESHOLDS): VarianceKind => {
  const a = Math.abs(round2(variance));
  if (a < t.exactAbs) return 'exact';
  if (a >= t.alertAbs) return 'big';
  if (expected > 0 && a / expected >= t.alertRel) return 'big';
  return 'minor';
};

export interface AnalysedLine extends ChargeLine {
  expected: number;
  variance: number;
  /** variance / expected (0 when expected is 0). */
  varianceRate: number;
  kind: VarianceKind;
  sharesLabel: string;
  /** Lot the line belongs to (when known). */
  lot?: Lot;
}

export interface Analysis {
  lines: AnalysedLine[];
  totalBilled: number;
  totalExpected: number;
  totalVariance: number;
  counts: Record<VarianceKind, number>;
  /** Lines with a significant gap, largest first. */
  alerts: AnalysedLine[];
}

/** True when the syndic truncated the share to the lower cent instead of rounding it (frequent with TIMCI). */
export const isTruncation = (l: Pick<ChargeLine, 'posteTotal' | 'sharesNum' | 'sharesDen' | 'billed'>) => {
  const raw = (l.posteTotal * l.sharesNum) / l.sharesDen;
  return Math.abs(Math.floor(raw * 100 + 1e-6) / 100 - l.billed) < 0.001;
};

/** Plain-French explanation of a line's variance, used when the line has no hand-written explanation. */
export const explainVariance = (l: Omit<AnalysedLine, 'explanation'>, t: Thresholds = THRESHOLDS): string => {
  const cents = Math.round(Math.abs(l.variance) * 100);
  const gap = cents < 100 ? `${cents} centime${cents > 1 ? 's' : ''}` : eur(Math.abs(l.variance));
  switch (l.kind) {
    case 'exact':
      if (cents === 0) return 'Calcul exact au centime près.';
      return isTruncation(l)
        ? `Écart de ${gap} : le syndic arrondit au centime inférieur. Sans conséquence.`
        : `Écart de ${gap}, cohérent avec un arrondi de facturation.`;
    case 'minor':
      return `Écart de ${gap}, sous le seuil d'alerte de ${eur(t.alertAbs).replace(',00', '')}. À surveiller s'il se répète au prochain appel.`;
    case 'big':
      return l.variance > 0
        ? `Votre quote-part dépasse le calcul de ${pctInt(l.varianceRate)} (${gap}). Vérifiez la clé « ${l.sharesLabel} » et demandez le détail de répartition au syndic.`
        : `Votre quote-part est inférieure au calcul de ${pctInt(-l.varianceRate)} (${gap}), en votre faveur. Une régularisation peut suivre en fin d'exercice.`;
  }
};

export const analyseLine = (l: ChargeLine, lots: Lot[] = [], t: Thresholds = THRESHOLDS): AnalysedLine => {
  const expected = expectedShare(l.posteTotal, l.sharesNum, l.sharesDen);
  const variance = round2(l.billed - expected);
  const base = {
    ...l,
    expected,
    variance,
    varianceRate: expected > 0 ? variance / expected : 0,
    kind: classifyVariance(variance, expected, t),
    sharesLabel: `${l.sharesNum}/${l.sharesDen}`,
    lot: lots.find((x) => x.id === l.lotId),
  };
  return { ...base, explanation: l.explanation || explainVariance(base, t) };
};

export const analyse = (lines: ChargeLine[], lots: Lot[] = [], t: Thresholds = THRESHOLDS): Analysis => {
  const analysed = lines.map((l) => analyseLine(l, lots, t));
  const totalBilled = round2(analysed.reduce((s, l) => s + l.billed, 0));
  const totalExpected = round2(analysed.reduce((s, l) => s + l.expected, 0));
  const counts: Record<VarianceKind, number> = { exact: 0, minor: 0, big: 0 };
  analysed.forEach((l) => counts[l.kind]++);
  return {
    lines: analysed,
    totalBilled,
    totalExpected,
    totalVariance: round2(totalBilled - totalExpected),
    counts,
    alerts: analysed.filter((l) => l.kind === 'big').sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance)),
  };
};

export interface PaymentSummary {
  total: number;
  paid: number;
  remaining: number;
  /** paid / total (0..1) */
  progress: number;
  nextDue: ChargeCall | null;
}

export const paymentSummary = (calls: ChargeCall[]): PaymentSummary => {
  const total = round2(calls.reduce((s, c) => s + c.amount, 0));
  const paid = round2(calls.filter((c) => c.paid).reduce((s, c) => s + c.amount, 0));
  const nextDue = [...calls].filter((c) => !c.paid).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null;
  return { total, paid, remaining: round2(total - paid), progress: total > 0 ? paid / total : 0, nextDue };
};

/** Year-over-year change between two totals, as a ratio (0.0347 = +3,47 %). */
export const growth = (previous: number, current: number) => (previous > 0 ? current / previous - 1 : 0);

/** Compound annual growth rate between the first and last values of a series. */
export const cagr = (first: number, last: number, years: number) =>
  first > 0 && years > 0 ? Math.pow(last / first, 1 / years) - 1 : 0;

/** Lines grouped by lot, in the order of `lots` (lines without a known lot come last). */
export const groupByLot = (lines: AnalysedLine[], lots: Lot[]) => {
  const groups = lots.map((lot) => ({ lot: lot as Lot | undefined, lines: lines.filter((l) => l.lotId === lot.id) }));
  const orphans = lines.filter((l) => !lots.some((lot) => lot.id === l.lotId));
  if (orphans.length) groups.push({ lot: undefined, lines: orphans });
  return groups
    .filter((g) => g.lines.length)
    .map((g) => ({ ...g, billed: round2(g.lines.reduce((s, l) => s + l.billed, 0)), variance: round2(g.lines.reduce((s, l) => s + l.variance, 0)) }));
};
