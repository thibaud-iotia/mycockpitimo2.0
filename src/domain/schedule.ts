import { round2 } from './format';
import type { CallFrequency, ChargeCall } from './types';

/**
 * Fiscal years ("exercices"). A copro's fiscal year starts on the 1st of `startMonth` (1 = calendar year,
 * 10 = October → September). A fiscal year is identified by the calendar year in which it ENDS:
 * October 2025 → September 2026 is fiscal year 2026, shown "2025/2026" (the syndics' own notation).
 * Schedule labels follow the fiscal year: with an October start, the April–June 2026 call is "T3 2026"
 * (the syndic's "3ème provision").
 */

const PER_YEAR: Record<CallFrequency, number> = { Mensuelle: 12, Trimestrielle: 4, Semestrielle: 2 };
const PREFIX: Record<CallFrequency, string> = { Mensuelle: 'M', Trimestrielle: 'T', Semestrielle: 'S' };
const MONTHS_TO_FREQUENCY: Record<number, CallFrequency> = { 1: 'Mensuelle', 3: 'Trimestrielle', 6: 'Semestrielle' };

export const callsPerYear = (f: CallFrequency) => PER_YEAR[f];

const validStart = (m: number | undefined) => (m && Number.isInteger(m) && m >= 1 && m <= 12 ? m : 1);

/** Fiscal year (identified by its end year) containing an ISO date. */
export const fiscalYearOf = (isoDate: string, startMonth = 1) => {
  const start = validStart(startMonth);
  const y = Number(isoDate.slice(0, 4));
  const m = Number(isoDate.slice(5, 7));
  return start > 1 && m >= start ? y + 1 : y;
};

/** "2026" for a calendar fiscal year, "2025/2026" for a shifted one. */
export const fiscalYearLabel = (year: number, startMonth = 1) => (validStart(startMonth) === 1 ? String(year) : `${year - 1}/${year}`);

/** First day of a fiscal year. */
export const fiscalYearStart = (year: number, startMonth = 1) => {
  const start = validStart(startMonth);
  return `${start === 1 ? year : year - 1}-${String(start).padStart(2, '0')}-01`;
};

/** Position (1-based) of the call period containing `isoDate` within its fiscal year. */
const periodIndex = (isoDate: string, frequency: CallFrequency, startMonth: number) => {
  const m = Number(isoDate.slice(5, 7));
  const offset = (m - validStart(startMonth) + 12) % 12;
  return Math.floor(offset / (12 / PER_YEAR[frequency])) + 1;
};

/** "2026-04-01" + Trimestrielle + October start -> "T3 2026" ; calendar year -> "T2 2026". */
export const scheduleLabel = (isoDate: string, frequency: CallFrequency, startMonth = 1) =>
  `${PREFIX[frequency]}${periodIndex(isoDate, frequency, startMonth)} ${fiscalYearOf(isoDate, startMonth)}`;

const addMonths = (isoDate: string, months: number) => {
  const y = Number(isoDate.slice(0, 4));
  const m = Number(isoDate.slice(5, 7)) - 1 + months;
  return `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-01`;
};

/** Build the call schedule of a fiscal year. Calls due before `today` are assumed paid. */
export const buildSchedule = (year: number, frequency: CallFrequency, amount: number, today: Date, startMonth = 1): ChargeCall[] => {
  const n = PER_YEAR[frequency];
  const step = 12 / n;
  const first = fiscalYearStart(year, startMonth);
  const todayIso = today.toISOString().slice(0, 10);
  return Array.from({ length: n }, (_, i) => {
    const dueDate = addMonths(first, i * step);
    return {
      id: `call-${year}-${i + 1}`,
      label: `${PREFIX[frequency]}${i + 1} ${year}`,
      year,
      dueDate,
      amount: round2(amount),
      paid: dueDate < todayIso,
    };
  });
};

/** Number of whole months covered by a call period ("2026-04-01".."2026-06-30" -> 3). */
const periodMonths = (start: string, end: string) => {
  const months = (Number(end.slice(0, 4)) - Number(start.slice(0, 4))) * 12 + Number(end.slice(5, 7)) - Number(start.slice(5, 7)) + 1;
  return months;
};

export interface FiscalHints {
  /** Rank of the call in the fiscal year ("3ème provision" -> 3), when printed. */
  rank: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  /** Date of the "Solde début d'exercice" statement entry, when present. */
  fiscalYearStartDate?: string | null;
}

/**
 * Infer the call frequency and the first month of the fiscal year from what a document prints.
 * The statement's "début d'exercice" date wins; otherwise the call rank and its period are used
 * ("3ème provision du 01/04 au 30/06" -> quarterly, fiscal year starting in October).
 */
export const inferFiscalCalendar = (h: FiscalHints): { frequency: CallFrequency | null; startMonth: number | null } => {
  const months = h.periodStart && h.periodEnd ? periodMonths(h.periodStart, h.periodEnd) : null;
  const frequency = months ? (MONTHS_TO_FREQUENCY[months] ?? null) : null;
  if (h.fiscalYearStartDate) return { frequency, startMonth: Number(h.fiscalYearStartDate.slice(5, 7)) };
  if (!frequency || !h.periodStart || !h.rank || h.rank > PER_YEAR[frequency]) return { frequency, startMonth: null };
  const m = Number(h.periodStart.slice(5, 7)) - 1 - (h.rank - 1) * (12 / PER_YEAR[frequency]);
  return { frequency, startMonth: (((m % 12) + 12) % 12) + 1 };
};
