/**
 * Copro data entered by the owner (product decision 26/11/2026: the owner is the only role, so they fill
 * in the budget and the general assembly through forms and import the documents as PDF files).
 * Validation and pure updates, shared by the screens, the demo repository and (for the rules) the SQL functions.
 */
import { parseFrNumber, round2 } from './format';
import type { Assembly, BudgetItem, Cockpit, CoproDocument, DocumentCategory, Resolution, ResolutionImpact } from './types';

// ---------------------------------------------------------------- budget
/** Colours given to budget items by position (design-system tokens, readable in both themes). */
export const BUDGET_COLORS = ['var(--red-400)', 'var(--blue-300)', 'var(--green-300)', 'var(--amber-400)', 'var(--violet-300)', 'var(--gray-300)'];

export interface BudgetInput {
  /** Fiscal year of the budget (see domain/schedule.ts). */
  year: number;
  items: { label: string; amount: number }[];
  /** Share of charges left unpaid by co-owners (0..1), from the syndic's annual accounts. */
  unpaidRate: number;
  /** Share of the yearly budget already executed (0..1). */
  budgetExecutedRate: number;
  /** Works fund target of the owner (€). */
  worksFundTarget: number;
}

/** Form values (strings typed by the user) -> input, or the first error. */
export const parseBudgetForm = (
  year: number,
  f: { items: { label: string; amount: string }[]; unpaidPct: string; executedPct: string; worksFundTarget: string },
): BudgetInput | string => {
  const items = f.items.filter((i) => i.label.trim() || i.amount.trim());
  if (items.length === 0) return 'Ajoutez au moins un poste de budget.';
  if (items.length > BUDGET_COLORS.length * 2) return `${BUDGET_COLORS.length * 2} postes au plus.`;
  const parsed: BudgetInput['items'] = [];
  for (const i of items) {
    const amount = parseFrNumber(i.amount);
    if (!i.label.trim()) return 'Chaque poste doit avoir un libellé.';
    if (!(amount >= 0)) return `Montant invalide pour « ${i.label.trim()} ».`;
    parsed.push({ label: i.label.trim(), amount: round2(amount) });
  }
  if (parsed.every((i) => i.amount === 0)) return 'Le budget total ne peut pas être nul.';
  const pct = (s: string, what: string) => {
    const v = s.trim() === '' ? 0 : parseFrNumber(s);
    return v >= 0 && v <= 100 ? v / 100 : `${what} : entre 0 et 100 %.`;
  };
  const unpaid = pct(f.unpaidPct, 'Impayés');
  if (typeof unpaid === 'string') return unpaid;
  const executed = pct(f.executedPct, 'Budget exécuté');
  if (typeof executed === 'string') return executed;
  const target = f.worksFundTarget.trim() === '' ? 0 : parseFrNumber(f.worksFundTarget);
  if (!(target >= 0)) return 'Objectif du fonds travaux invalide.';
  return { year, items: parsed, unpaidRate: unpaid, budgetExecutedRate: executed, worksFundTarget: round2(target) };
};

export const budgetItemsOf = (input: BudgetInput): BudgetItem[] =>
  input.items.map((i, n) => ({ label: i.label, amount: i.amount, color: BUDGET_COLORS[n % BUDGET_COLORS.length]! }));

export const applyBudget = (c: Cockpit, input: BudgetInput): Cockpit => ({
  ...c,
  budgetItems: budgetItemsOf(input),
  copro: { ...c.copro, unpaidRate: input.unpaidRate, budgetExecutedRate: input.budgetExecutedRate },
  account: { ...c.account, worksFundTarget: input.worksFundTarget },
});

// ---------------------------------------------------------------- general assembly
export interface ResolutionInput {
  /** Existing resolution (its votes are kept), absent for a new one. */
  id?: string;
  title: string;
  subtitle: string;
  explanation: string;
  impact: ResolutionImpact;
}

export interface AssemblyInput {
  id?: string;
  /** Local date-time "2027-03-18T18:30". */
  scheduledAt: string;
  location: string;
  resolutions: ResolutionInput[];
}

export interface ResolutionForm {
  id?: string;
  title: string;
  subtitle: string;
  explanation: string;
  impactKind: ResolutionImpact['kind'];
  /** Budget change in % ("3,5"). */
  rate: string;
  /** Works amount for the whole building (€). */
  amount: string;
  installments: string;
}

export const emptyResolution = (): ResolutionForm => ({ title: '', subtitle: '', explanation: '', impactKind: 'none', rate: '', amount: '', installments: '' });

export const resolutionToForm = (r: Resolution): ResolutionForm => ({
  id: r.id,
  title: r.title,
  subtitle: r.subtitle,
  explanation: r.explanation,
  impactKind: r.impact.kind,
  rate: r.impact.kind === 'budget' ? String(round2(r.impact.rate * 100)).replace('.', ',') : '',
  amount: r.impact.kind === 'works' ? String(r.impact.amount).replace('.', ',') : '',
  installments: r.impact.kind === 'works' && r.impact.installments ? String(r.impact.installments) : '',
});

export const parseAssemblyForm = (f: { id?: string; date: string; time: string; location: string; resolutions: ResolutionForm[] }): AssemblyInput | string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return "Indiquez la date de l'assemblée.";
  const time = /^\d{2}:\d{2}$/.test(f.time) ? f.time : '18:00';
  if (!f.location.trim()) return 'Indiquez le lieu.';
  const resolutions: ResolutionInput[] = [];
  for (const [n, r] of f.resolutions.entries()) {
    if (!r.title.trim()) return `Résolution ${n + 1} : titre manquant.`;
    let impact: ResolutionImpact = { kind: 'none' };
    if (r.impactKind === 'budget') {
      const rate = parseFrNumber(r.rate);
      if (!Number.isFinite(rate) || rate < -100 || rate > 100) return `Résolution ${n + 1} : variation du budget invalide (en %).`;
      impact = { kind: 'budget', rate: rate / 100 };
    } else if (r.impactKind === 'works') {
      const amount = parseFrNumber(r.amount);
      if (!(amount > 0)) return `Résolution ${n + 1} : montant des travaux invalide.`;
      const inst = r.installments.trim() ? Number(r.installments) : undefined;
      if (inst !== undefined && !(Number.isInteger(inst) && inst >= 1 && inst <= 24)) return `Résolution ${n + 1} : nombre d'appels entre 1 et 24.`;
      impact = { kind: 'works', amount: round2(amount), ...(inst && inst > 1 ? { installments: inst } : {}) };
    }
    resolutions.push({ ...(r.id ? { id: r.id } : {}), title: r.title.trim(), subtitle: r.subtitle.trim(), explanation: r.explanation.trim(), impact });
  }
  return { ...(f.id ? { id: f.id } : {}), scheduledAt: `${f.date}T${time}:00`, location: f.location.trim(), resolutions };
};

export const applyAssembly = (c: Cockpit, input: AssemblyInput | null, newId: (p: string) => string): Cockpit => {
  if (!input) return { ...c, assembly: null };
  const previous = c.assembly && c.assembly.id === input.id ? c.assembly : null;
  const assembly: Assembly = {
    id: previous?.id ?? newId('ag'),
    scheduledAt: input.scheduledAt,
    location: input.location,
    rsvp: previous?.rsvp ?? null,
    resolutions: input.resolutions.map((r) => {
      const kept = previous?.resolutions.find((x) => x.id === r.id);
      return { id: kept?.id ?? newId('reso'), title: r.title, subtitle: r.subtitle, explanation: r.explanation, impact: r.impact, vote: kept?.vote ?? null };
    }),
  };
  return { ...c, assembly };
};

// ---------------------------------------------------------------- documents
export const DOCUMENT_CATEGORIES: DocumentCategory[] = ['AG', 'Contrats', 'Diagnostics', 'Règlement', 'Appels'];
export const MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;

export interface DocumentInput {
  name: string;
  category: DocumentCategory;
  date: string; // ISO date
}

export const isPdfFile = (f: { type: string; name: string }) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

/** "PV_AG-2026.pdf" -> "PV AG 2026" */
export const nameFromFile = (fileName: string) =>
  fileName
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Category guessed from the file name, to save a tap. */
export const guessCategory = (fileName: string): DocumentCategory => {
  const n = fileName.toLowerCase();
  if (/\b(ag|assembl|pv|proc[eè]s|convocation|budget)/.test(n)) return 'AG';
  if (/(r[eè]glement|rcp)/.test(n)) return 'Règlement';
  if (/(diagnostic|dpe|amiante|plomb|dtg|termite|audit)/.test(n)) return 'Diagnostics';
  if (/(appel|charges|relev[eé]|r[eé]gularisation)/.test(n)) return 'Appels';
  return 'Contrats';
};

export const validateDocument = (file: { type: string; name: string; size: number } | null, meta: DocumentInput): string => {
  if (!file) return 'Choisissez un fichier PDF.';
  if (!isPdfFile(file)) return 'Seuls les fichiers PDF sont acceptés.';
  if (file.size > MAX_DOCUMENT_BYTES) return 'Fichier trop volumineux (20 Mo au plus).';
  if (!meta.name.trim()) return 'Donnez un nom au document.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) return 'Date invalide.';
  return '';
};

export const addDocumentTo = (c: Cockpit, doc: CoproDocument): Cockpit => ({
  ...c,
  documents: [doc, ...c.documents].sort((a, b) => b.date.localeCompare(a.date)),
});
