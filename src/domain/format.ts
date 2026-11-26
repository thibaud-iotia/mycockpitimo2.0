/** French formatting helpers. Intl output uses narrow no-break spaces; we normalise to U+00A0/U+202F-free plain spaces where it matters for readability in tests. */

const eurFmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eurRoundFmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const numFmt = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

/** Replace the various no-break spaces Intl emits by a regular no-break space (U+00A0). */
const nbsp = (s: string) => s.replace(/[  ]/g, ' ');

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** 1386.48 -> "1 386,48 €" */
export const eur = (n: number) => nbsp(eurFmt.format(round2(n)));

/** 1240 -> "1 240 €" */
export const eurRound = (n: number) => nbsp(eurRoundFmt.format(n));

/** 0.89 -> "+0,89 €", -0.01 -> "-0,01 €" */
export const signedEur = (n: number) => {
  const r = round2(n);
  return (r > 0 ? '+' : r < 0 ? '-' : '') + eur(Math.abs(r));
};

/** 0.0347 -> "3,5 %" ; signed=true -> "+3,5 %" */
export const pct = (ratio: number, signed = false) => {
  const v = ratio * 100;
  const s = nbsp(numFmt.format(Math.abs(v)));
  const sign = signed ? (v > 0 ? '+' : v < 0 ? '-' : '') : v < 0 ? '-' : '';
  return `${sign}${s} %`;
};

/** Integer percentage: 0.217 -> "22 %" */
export const pctInt = (ratio: number, signed = false) => {
  const v = Math.round(ratio * 100);
  const sign = signed && v > 0 ? '+' : '';
  return `${sign}${v} %`;
};

/** Parse a French-typed number: "346,62" / "1 386,48" -> 346.62 / 1386.48 */
export const parseFrNumber = (s: string): number => {
  const cleaned = s.replace(/[\s  €]/g, '').replace(',', '.');
  return cleaned === '' ? NaN : Number(cleaned);
};

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const parts = (iso: string) => {
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
  return { d, day: d.getDate(), month: d.getMonth(), year: d.getFullYear() };
};

const dayLabel = (day: number) => (day === 1 ? '1er' : String(day));

/** "2026-11-02" -> "2 nov. 2026" */
export const dateShort = (iso: string) => {
  const { day, month, year } = parts(iso);
  return `${day} ${MONTHS_SHORT[month]} ${year}`;
};

/** "2026-12-01" -> "1er décembre 2026" */
export const dateLong = (iso: string) => {
  const { day, month, year } = parts(iso);
  return `${dayLabel(day)} ${MONTHS_LONG[month]} ${year}`;
};

/** "2026-12-01" -> "1er déc." */
export const dayMonthShort = (iso: string) => {
  const { day, month } = parts(iso);
  return `${dayLabel(day)} ${MONTHS_SHORT[month]}`;
};

/** "2027-03-18T18:30:00" -> "18 mars 2027 · 18 h 30" */
export const dateTimeLong = (iso: string) => {
  const { d, day, month, year } = parts(iso);
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${MONTHS_LONG[month]} ${year} · ${d.getHours()} h ${mm}`;
};

/** Whole calendar days from `from` to `to` (local dates). */
export const daysBetween = (from: Date, toIso: string) => {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const t = parts(toIso).d;
  const b = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
};

/** 2_400_000 -> "2,4 Mo", 340_000 -> "340 Ko" */
export const fileSize = (bytes: number) => {
  if (bytes >= 1_000_000) return `${nbsp(numFmt.format(bytes / 1_000_000))} Mo`;
  return `${Math.max(1, Math.round(bytes / 1000))} Ko`;
};

/** "Jean Dubois" -> "JD" */
export const initials = (fullName: string) =>
  fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

export const firstName = (fullName: string) => fullName.trim().split(/\s+/)[0] ?? '';
