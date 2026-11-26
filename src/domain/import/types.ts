import type { CallFrequency } from '../types';

/** Positioned text extracted from a PDF page. Coordinates in PDF points, `y` measured from the TOP of the page. */
export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  /** Width of the run. */
  w: number;
}

export interface PdfPage {
  width: number;
  height: number;
  items: PdfTextItem[];
}

export type Fund = 'adf' | 'alur';

export interface ParsedLine {
  /** Label as printed by the syndic (upper case, possibly truncated). */
  rawName: string;
  /** Human-friendly label. */
  name: string;
  /** Amount of the item for the whole building over the period ("A répartir"). */
  posteTotal: number;
  sharesNum: number;
  sharesDen: number;
  /** Amount billed to the lot ("Votre Q/part"). */
  billed: number;
  fund: Fund;
}

export interface ParsedLot {
  /** Lot number as printed ("0011"). */
  number: string;
  /** "Appartement", "Parking"... */
  kind: string;
  /** "Bât. A · 2e étage · porte 11" */
  description: string;
  lines: ParsedLine[];
  /** "Total du lot" printed by the syndic (null if absent). */
  total: number | null;
}

export interface StatementEntry {
  date: string; // ISO
  label: string;
  debit: number;
  credit: number;
}

export interface ParsedStatement {
  entries: StatementEntry[];
  totalDebit: number | null;
  totalCredit: number | null;
  /** "Montant à payer" (negative = credit in favour of the owner). */
  amountDue: number | null;
  dueDate: string | null; // ISO
}

export interface ImportCheck {
  id: string;
  label: string;
  ok: boolean;
  detail?: string;
}

/** A charge call ("appel de fonds") read from a syndic document. */
export interface ParsedChargeCall {
  format: 'timci';
  syndic: { name: string; manager: string };
  building: { reference: string; name: string; address: string };
  owner: { reference: string; name: string };
  issueDate: string | null; // ISO
  /** "3ème provision" */
  callLabel: string;
  periodStart: string | null; // ISO
  periodEnd: string | null; // ISO
  /** Call frequency and first month of the fiscal year inferred from the document (null: unknown). */
  fiscal: { frequency: CallFrequency | null; startMonth: number | null };
  lots: ParsedLot[];
  totals: { adf: number | null; alur: number | null; total: number | null };
  /** Balances printed in the header box (treasury advance, works fund). */
  advances: { treasury: number | null; worksFund: number | null };
  statement: ParsedStatement | null;
  /** Arithmetic consistency checks (sums, balances) — not the tantième analysis. */
  checks: ImportCheck[];
}

export class ImportFormatError extends Error {}
