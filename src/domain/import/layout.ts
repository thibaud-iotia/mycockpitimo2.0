import type { PdfPage, PdfTextItem } from './types';

/** A visual line of text: items sharing (roughly) the same baseline, sorted left to right. */
export interface Row {
  y: number;
  items: PdfTextItem[];
  /** All items joined with a space. */
  text: string;
}

/** Group the items of a page into rows (baseline tolerance in points). Blank items are dropped. */
export const toRows = (page: PdfPage, tolerance = 2.5): Row[] => {
  const items = page.items.filter((i) => i.str.trim() !== '').sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: Row[] = [];
  for (const it of items) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(it.y - last.y) <= tolerance) last.items.push(it);
    else rows.push({ y: it.y, items: [it], text: '' });
  }
  for (const r of rows) {
    r.items.sort((a, b) => a.x - b.x);
    r.text = r.items.map((i) => i.str.trim()).join(' ');
  }
  return rows;
};

const NUMBER_RE = /^-?\d{1,3}(?:[  ]?\d{3})*(?:[.,]\d+)?$|^-?\d+(?:[.,]\d+)?$/;

export const isNumberToken = (s: string) => NUMBER_RE.test(s.trim());

/** "17175.00" / "1 234,56" / "114" -> number ; NaN when not a number. */
export const parseAmount = (s: string): number => {
  const t = s.trim().replace(/[  ]/g, '');
  if (!isNumberToken(t)) return NaN;
  // A single comma is a decimal separator (French); dots are decimal separators otherwise.
  return Number(t.includes(',') && !t.includes('.') ? t.replace(',', '.') : t.replace(/,/g, ''));
};

/** "18/03/2026" -> "2026-03-18" ; "01/04/26" -> "2026-04-01" ; null when not a date. */
export const parseFrDate = (s: string): string | null => {
  const m = /(\d{2})\/(\d{2})\/(\d{2}|\d{4})\b/.exec(s);
  if (!m) return null;
  const [, d, mo, y] = m;
  const year = y!.length === 2 ? 2000 + Number(y) : Number(y);
  const month = Number(mo), day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${mo}-${d}`;
};

export const center = (i: PdfTextItem) => i.x + i.w / 2;

/** Text with letter-spacing removed ("D E B I T" -> "DEBIT") and accents stripped, upper case. */
export const squash = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, '')
    .toUpperCase();
