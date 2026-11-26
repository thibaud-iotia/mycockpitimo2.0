/**
 * Parser for "appels de fonds" produced by the TIMCI syndic software (used by many French syndics,
 * e.g. AGEFIM-OXIA). Page 1 is the call itself (one block per lot, one row per expense item with its
 * own distribution key), the following page is usually the owner's account statement ("relevé de compte").
 *
 * The parser works on positioned text (see pdf.ts) and relies on the table headers to locate the columns,
 * so it tolerates small layout shifts between syndics using the same software.
 */
import { eur, round2 } from '../format';
import { inferFiscalCalendar } from '../schedule';
import { center, isNumberToken, parseAmount, parseFrDate, squash, toRows, type Row } from './layout';
import {
  ImportFormatError,
  type ImportCheck,
  type ParsedChargeCall,
  type ParsedLine,
  type ParsedLot,
  type ParsedStatement,
  type PdfPage,
  type PdfTextItem,
  type StatementEntry,
} from './types';

// ---------------------------------------------------------------- labels

const ACRONYMS = new Set(['ALUR', 'VMC', 'TVA', 'EDF', 'GDF', 'AG', 'ASL', 'AFUL', 'DPE', 'SDC', 'CTA', 'RIA', 'TV', 'ECS']);
const ACCENTS: Record<string, string> = {
  generales: 'générales',
  generale: 'générale',
  generaux: 'généraux',
  general: 'général',
  batiment: 'bâtiment',
  batiments: 'bâtiments',
  bat: 'bât.',
  electricite: 'électricité',
  menage: 'ménage',
  securite: 'sécurité',
  controle: 'contrôle',
  controles: 'contrôles',
  recuperables: 'récupérables',
  recuperable: 'récupérable',
  equipement: 'équipement',
  equipements: 'équipements',
  reserve: 'réserve',
  interets: 'intérêts',
  etancheite: 'étanchéité',
  refection: 'réfection',
  facade: 'façade',
  chevrefeuille: 'chèvrefeuille',
  chevrefeuilles: 'chèvrefeuilles',
  ascenseurs: 'ascenseurs',
  entree: 'entrée',
  energie: 'énergie',
  degats: 'dégâts',
};

/** "3ème provision" -> 3, "1ère provision" -> 1 (null when the label has no rank). */
export const callRank = (label: string): number | null => {
  const m = /^\s*(\d{1,2})\s*(?:ère|ere|er|ème|eme|e)\s/i.exec(label);
  return m ? Number(m[1]) : null;
};

/** "CHARGES BAT A (CHEVREFEUILLE" -> "Charges bât. A (chèvrefeuille)" */
export const prettyLabel = (raw: string): string => {
  const words = raw
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((w) => {
      const core = w.replace(/^[([]+|[)\],.:;]+$/g, '');
      if (ACRONYMS.has(core.toUpperCase()) && core === core.toUpperCase()) return w;
      if (/^[A-Z]$/.test(core)) return w; // building letters: "BAT A"
      const lower = w.toLowerCase();
      const key = core.toLowerCase();
      return ACCENTS[key] ? lower.replace(key, ACCENTS[key]!) : lower;
    });
  let s = words
    .join(' ')
    // "5.00%/budget" -> "(5 % du budget)"
    .replace(/\s*(\d+(?:[.,]\d+)?)\s*%\s*\/\s*budget/i, (_, n: string) => ` (${String(Number(n.replace(',', '.'))).replace('.', ',')} % du budget)`);
  s = s.charAt(0).toUpperCase() + s.slice(1);
  const open = (s.match(/\(/g) ?? []).length - (s.match(/\)/g) ?? []).length;
  if (open > 0) s += ')'.repeat(open);
  return s;
};

const KINDS: Record<string, string> = { APPARTEMENT: 'Appartement', PARKING: 'Parking', CAVE: 'Cave', BOX: 'Box', GARAGE: 'Garage', LOCAL: 'Local', COMMERCE: 'Commerce', BUREAU: 'Bureau' };

const PLACES = new Set(['Parking', 'Box', 'Garage', 'Cave']);

const floorLabel = (v: string) => {
  const u = v.toUpperCase();
  if (u === 'RDC' || u === '0') return 'rez-de-chaussée';
  if (u.startsWith('SS') || u === 'SOUS-SOL') return 'sous-sol';
  return /^\d+$/.test(v) ? `${v === '1' ? '1er' : v + 'e'} étage` : `étage ${v}`;
};

/** "APPARTEMENT Bat:A Eta:2 Por:11" -> { kind: "Appartement", description: "Bât. A · 2e étage · porte 11" } */
export const parseLotDescriptor = (s: string): { kind: string; description: string } => {
  const tokens = s.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return { kind: 'Lot', description: '' };
  const first = tokens[0]!.toUpperCase();
  const kind = KINDS[first] ?? (first.includes(':') ? 'Lot' : first.charAt(0) + first.slice(1).toLowerCase());
  const rest = first.includes(':') ? tokens : tokens.slice(1);
  const parts = rest.map((t) => {
    const [k, v = ''] = t.split(':');
    switch ((k ?? '').toLowerCase()) {
      case 'bat':
        return `Bât. ${v}`;
      case 'eta':
        return floorLabel(v);
      case 'por':
        return PLACES.has(kind) ? `place ${v}` : `porte ${v}`;
      default:
        return t;
    }
  });
  return { kind, description: parts.filter((p) => p.trim()).join(' · ') };
};

const isAlur = (name: string) => /ALUR|FONDS\s+(DE\s+)?TRAVAUX/i.test(name);

// ---------------------------------------------------------------- page 1 helpers

type Col = 'amount' | 'num' | 'den' | 'billed' | 'tenant' | 'vat';
interface Columns {
  labelEnd: number;
  starts: { col: Col; x: number }[];
}

const HEADER_KEYS: [Col, string][] = [
  ['amount', 'AREPARTIR'],
  ['num', 'TANTIEMES'],
  ['den', 'TOTALTANT'],
  ['billed', 'VOTREQ/PART'],
  ['tenant', 'CH.LOCATIVES'],
  ['vat', 'T.V.A'],
];

const findColumns = (row: Row): Columns | null => {
  const starts: Columns['starts'] = [];
  for (const it of row.items) {
    const k = squash(it.str);
    const hit = HEADER_KEYS.find(([, key]) => k.startsWith(key));
    if (hit) starts.push({ col: hit[0], x: it.x });
  }
  if (!starts.some((s) => s.col === 'billed') || !starts.some((s) => s.col === 'amount')) return null;
  starts.sort((a, b) => a.x - b.x);
  return { labelEnd: starts[0]!.x - 4, starts };
};

const colOf = (cols: Columns, it: PdfTextItem): Col | null => {
  const c = center(it);
  let found: Col | null = null;
  for (const s of cols.starts) if (c >= s.x - 4) found = s.col;
  return found;
};

interface SplitRow {
  label: string;
  cells: Partial<Record<Col, number>>;
}

const splitRow = (row: Row, cols: Columns): SplitRow => {
  const label: string[] = [];
  const cells: SplitRow['cells'] = {};
  for (const it of row.items) {
    if (it.x + it.w <= cols.labelEnd + 6 || !isNumberToken(it.str)) {
      if (it.x < cols.labelEnd) label.push(it.str.trim());
      continue;
    }
    const col = colOf(cols, it);
    if (col && cells[col] === undefined) cells[col] = parseAmount(it.str);
  }
  return { label: label.join(' ').trim(), cells };
};

const firstLeftText = (row: Row, maxX: number) =>
  row.items
    .filter((i) => i.x < maxX)
    .map((i) => i.str.trim())
    .join(' ')
    .trim();

// ---------------------------------------------------------------- statement (relevé de compte)

const parseStatement = (page: PdfPage): ParsedStatement | null => {
  const rows = toRows(page);
  const hi = rows.findIndex((r) => r.items.some((i) => squash(i.str) === 'DEBIT') && r.items.some((i) => squash(i.str) === 'CREDIT'));
  if (hi < 0) return null;
  const header = rows[hi]!;
  const debitH = header.items.find((i) => squash(i.str) === 'DEBIT')!;
  const creditH = header.items.find((i) => squash(i.str) === 'CREDIT')!;
  const split = (center(debitH) + center(creditH)) / 2;
  const amountsStart = debitH.x - 30;

  const entries: StatementEntry[] = [];
  let totalDebit: number | null = null;
  let totalCredit: number | null = null;
  let amountDue: number | null = null;
  let dueDate: string | null = null;

  for (const r of rows.slice(hi + 1)) {
    const sq = squash(r.text);
    const amounts = r.items.filter((i) => isNumberToken(i.str) && i.x >= amountsStart);
    const date = r.items[0] && r.items[0].x < amountsStart ? parseFrDate(r.items[0].str) : null;
    if (date && /^\d{2}\/\d{2}\/\d{4}$/.test(r.items[0]!.str.trim())) {
      const label = r.items
        .slice(1)
        .filter((i) => !amounts.includes(i))
        .map((i) => i.str.trim())
        .join(' ');
      let debit = 0, credit = 0;
      for (const a of amounts) {
        if (center(a) < split) debit += parseAmount(a.str);
        else credit += parseAmount(a.str);
      }
      entries.push({ date, label, debit: round2(debit), credit: round2(credit) });
      continue;
    }
    if (sq.includes('MONTANTAPAYER') && amountDue === null) {
      const a = amounts[0];
      if (a) amountDue = center(a) < split ? parseAmount(a.str) : -parseAmount(a.str);
      continue;
    }
    if (entries.length && totalDebit === null && amounts.length && amounts.length === r.items.length) {
      for (const a of amounts) {
        if (center(a) < split) totalDebit = parseAmount(a.str);
        else totalCredit = parseAmount(a.str);
      }
      totalDebit ??= 0;
      totalCredit ??= 0;
      continue;
    }
    if (!dueDate) {
      const m = /r[eéEÉ]gler\s*pour\s*le\s*(\d{2}\/\d{2}\/\d{2,4})/i.exec(r.text);
      if (m) dueDate = parseFrDate(m[1]!);
    }
  }
  if (!entries.length && amountDue === null) return null;
  return { entries, totalDebit, totalCredit, amountDue, dueDate };
};

// ---------------------------------------------------------------- checks

const near = (a: number, b: number, tol = 0.011) => Math.abs(a - b) <= tol;

const buildChecks = (lots: ParsedLot[], totals: ParsedChargeCall['totals'], statement: ParsedStatement | null, unreadable: string[]): ImportCheck[] => {
  const checks: ImportCheck[] = [];
  const sumLines = (l: ParsedLot) => round2(l.lines.reduce((s, x) => s + x.billed, 0));
  for (const lot of lots) {
    if (lot.total === null) continue;
    const s = sumLines(lot);
    checks.push({
      id: `lot-${lot.number}`,
      label: `Total du lot ${lot.number} : ${eur(lot.total)}`,
      ok: near(s, lot.total),
      detail: near(s, lot.total) ? undefined : `La somme des postes fait ${eur(s)}.`,
    });
  }
  const all = round2(lots.reduce((s, l) => s + (l.total ?? sumLines(l)), 0));
  if (totals.total !== null) {
    checks.push({
      id: 'call-total',
      label: `Total de l'appel : ${eur(totals.total)}`,
      ok: near(all, totals.total),
      detail: near(all, totals.total) ? undefined : `La somme des lots fait ${eur(all)}.`,
    });
  }
  if (totals.alur !== null) {
    const alur = round2(lots.flatMap((l) => l.lines).filter((x) => x.fund === 'alur').reduce((s, x) => s + x.billed, 0));
    const ok = near(alur, totals.alur) && (totals.adf === null || totals.total === null || near(totals.adf + totals.alur, totals.total));
    checks.push({ id: 'alur', label: `Fonds travaux ALUR : ${eur(totals.alur)}`, ok, detail: ok ? undefined : `Les postes ALUR font ${eur(alur)}.` });
  }
  if (statement && statement.totalDebit !== null && statement.totalCredit !== null) {
    const d = round2(statement.entries.reduce((s, e) => s + e.debit, 0));
    const c = round2(statement.entries.reduce((s, e) => s + e.credit, 0));
    const balance = round2(statement.totalDebit - statement.totalCredit);
    const ok = near(d, statement.totalDebit) && near(c, statement.totalCredit) && (statement.amountDue === null || near(balance, statement.amountDue));
    checks.push({
      id: 'statement',
      label: `Relevé de compte : solde ${eur(statement.amountDue ?? balance)}`,
      ok,
      detail: ok ? undefined : `Débits ${eur(d)}, crédits ${eur(c)}.`,
    });
  }
  for (const u of unreadable) checks.push({ id: `unreadable-${u}`, label: `Ligne non lue : ${u}`, ok: false });
  return checks;
};

// ---------------------------------------------------------------- main

/** True when the document looks like a TIMCI "appel de fonds". */
export const isTimciCall = (pages: PdfPage[]): boolean => {
  const first = pages[0];
  if (!first) return false;
  const rows = toRows(first);
  return rows.some((r) => squash(r.text).includes('APPELDEFONDS')) && rows.some((r) => findColumns(r) !== null);
};

export const parseTimci = (pages: PdfPage[]): ParsedChargeCall => {
  const page1 = pages[0];
  if (!page1 || !isTimciCall(pages)) throw new ImportFormatError("Ce document n'est pas un appel de fonds reconnu.");
  const half = page1.width / 2;
  const rows1 = toRows(page1);

  // --- header
  const syndicName = rows1[0] ? firstLeftText(rows1[0], half) : '';
  const managerRow = rows1.find((r) => /Gestionnaire\s*:/i.test(r.text));
  const manager = managerRow ? managerRow.text.replace(/.*Gestionnaire\s*:\s*/i, '').trim() : '';
  const bIdx = rows1.findIndex((r) => /Immeuble\s*:/i.test(r.text));
  const reference = bIdx >= 0 ? (/Immeuble\s*:\s*([\w.\-/]+)/i.exec(rows1[bIdx]!.text)?.[1] ?? '') : '';
  const buildingLines: string[] = [];
  let issueDate: string | null = null;
  for (const r of rows1.slice(bIdx + 1)) {
    const left = firstLeftText(r, half);
    const dateMatch = /\ble\s+(\d{2}\/\d{2}\/\d{4})/.exec(r.text);
    if (dateMatch) {
      issueDate = parseFrDate(dateMatch[1]!);
      break;
    }
    if (/Avance|Charges\s+par/i.test(r.text)) break;
    if (left) buildingLines.push(left);
    if (buildingLines.length >= 5) break;
  }
  if (!issueDate) {
    const d = rows1.map((r) => /\ble\s+(\d{2}\/\d{2}\/\d{4})/.exec(r.text)).find(Boolean);
    issueDate = d ? parseFrDate(d[1]!) : null;
  }
  const ownerItem = page1.items.find((i) => i.x >= half && i.y < 130 && /^\d{3,}\s+\S/.test(i.str.trim()));
  const ownerMatch = ownerItem ? /^(\d{3,})\s+(.+)$/.exec(ownerItem.str.trim()) : null;

  // --- advances box
  const advances: ParsedChargeCall['advances'] = { treasury: null, worksFund: null };
  const aIdx = rows1.findIndex((r) => squash(r.text).includes('AVANCETRESORERIE'));
  if (aIdx >= 0) {
    const headers = rows1[aIdx]!.items.filter((i) => /[a-z]/i.test(i.str) && i.str.trim().length > 2);
    const valuesRow = rows1.slice(aIdx + 1, aIdx + 4).find((r) => r.items.some((i) => isNumberToken(i.str)) && r.y - rows1[aIdx]!.y < 20);
    for (const v of valuesRow?.items.filter((i) => isNumberToken(i.str)) ?? []) {
      const c = center(v);
      const h = headers.find((x) => c >= x.x - 2 && c <= x.x + x.w + 2) ?? headers.reduce((b, x) => (Math.abs(center(x) - c) < Math.abs(center(b) - c) ? x : b), headers[0]!);
      if (!h) continue;
      const k = squash(h.str);
      if (k.startsWith('AVANCETRESORERIE')) advances.treasury = parseAmount(v.str);
      else if (k.startsWith('FONDSTRAVAUX')) advances.worksFund = parseAmount(v.str);
    }
  }

  // --- charges table (may span several pages, each repeating the header)
  const lots: ParsedLot[] = [];
  const unreadable: string[] = [];
  const totals: ParsedChargeCall['totals'] = { adf: null, alur: null, total: null };
  let callLabel = '';
  let periodStart: string | null = null;
  let periodEnd: string | null = null;
  let lot: ParsedLot | null = null;
  let ended = false;

  for (const page of pages) {
    if (ended) break;
    const rows = toRows(page);
    const hIdx = rows.findIndex((r) => findColumns(r) !== null);
    if (hIdx < 0) continue;
    const cols = findColumns(rows[hIdx]!)!;
    for (const r of rows.slice(hIdx + 1)) {
      const { label, cells } = splitRow(r, cols);
      if (/A\s+reporter\s+sur\s+le\s+compte/i.test(r.text)) {
        const adf = /ADF\s*:\s*(-?[\d\s.,]+?)\s*(?:\+|\))/i.exec(r.text);
        const alur = /Alur\s*:\s*(-?[\d\s.,]+?)\s*\)/i.exec(r.text);
        totals.adf = adf ? parseAmount(adf[1]!) : null;
        totals.alur = alur ? parseAmount(alur[1]!) : null;
        totals.total = cells.billed ?? null;
        ended = true;
        break;
      }
      const period = /^(.*?)\s+(\d{2}\/\d{2}\/\d{4})\s+AU\s+(\d{2}\/\d{2}\/\d{4})/i.exec(label);
      if (period && !callLabel) {
        callLabel = prettyLabel(period[1]!);
        periodStart = parseFrDate(period[2]!);
        periodEnd = parseFrDate(period[3]!);
        continue;
      }
      const lotMatch = /^Lot\s+(\S+)\s*(?:\((.*?)\)?\s*)?$/i.exec(label);
      if (lotMatch) {
        lot = { number: lotMatch[1]!, ...parseLotDescriptor(lotMatch[2] ?? ''), lines: [], total: null };
        lots.push(lot);
        continue;
      }
      const totalMatch = /^Total\s+du\s+lot\s+(\S+)/i.exec(label);
      if (totalMatch) {
        const target = lots.find((l) => l.number === totalMatch[1]) ?? lot;
        if (target) target.total = cells.billed ?? null;
        continue;
      }
      if (cells.billed === undefined || !label) continue;
      if (!lot) {
        lot = { number: '', kind: 'Lot', description: '', lines: [], total: null };
        lots.push(lot);
      }
      const { amount, num, den, billed } = cells;
      if (amount === undefined || num === undefined || den === undefined || !(den > 0)) {
        unreadable.push(label);
        continue;
      }
      const line: ParsedLine = { rawName: label, name: prettyLabel(label), posteTotal: amount, sharesNum: num, sharesDen: den, billed, fund: isAlur(label) ? 'alur' : 'adf' };
      lot.lines.push(line);
    }
  }

  const lineCount = lots.reduce((s, l) => s + l.lines.length, 0);
  if (!lineCount) throw new ImportFormatError("Aucun poste de charges n'a pu être lu dans ce document.");

  // --- statement
  const statementPage = pages.find((p, i) => i > 0 && toRows(p).some((r) => squash(r.text).includes('RELEVEDECOMPTE'))) ?? pages.find((p) => toRows(p).some((r) => squash(r.text).includes('RELEVEDECOMPTE')));
  const statement = statementPage ? parseStatement(statementPage) : null;

  return {
    format: 'timci',
    syndic: { name: syndicName, manager },
    building: { reference, name: buildingLines[0] ?? '', address: buildingLines.slice(1).join(', ') },
    owner: { reference: ownerMatch?.[1] ?? '', name: ownerMatch?.[2] ?? '' },
    issueDate,
    callLabel: callLabel || 'Appel de fonds',
    periodStart,
    periodEnd,
    fiscal: inferFiscalCalendar({
      rank: callRank(callLabel),
      periodStart,
      periodEnd,
      fiscalYearStartDate: statement?.entries.find((e) => /d[ée]but\s+d.?exercice/i.test(e.label))?.date ?? null,
    }),
    lots,
    totals,
    advances,
    statement,
    checks: buildChecks(lots, totals, statement, unreadable),
  };
};
