/** Domain model shared by the UI, the demo repository and the Supabase repository. */

export type VarianceKind = 'exact' | 'minor' | 'big';
export type CallFrequency = 'Mensuelle' | 'Trimestrielle' | 'Semestrielle';
export type Rsvp = 'Présent' | 'Procuration' | 'Absent';
export type VoteChoice = 'Pour' | 'Contre' | 'Abstention';
export type IncidentCategory = 'Ascenseur' | 'Fuite' | 'Éclairage' | 'Parties communes' | 'Autre';
export type DocumentCategory = 'AG' | 'Contrats' | 'Diagnostics' | 'Règlement' | 'Appels';

export interface Profile {
  id: string;
  fullName: string;
  email: string;
  locale: string;
  timezone: string;
}

export interface Copropriete {
  id: string;
  /** Building reference at the syndic ("03.50071"); empty until a call has been imported. */
  reference: string;
  name: string;
  address: string;
  syndic: string;
  /** First month (1..12) of the fiscal year ("exercice"): 1 = calendar year, 10 = October → September. */
  fiscalStartMonth: number;
  /** Share of charges left unpaid by co-owners (0..1). */
  unpaidRate: number;
  /** Share of the yearly budget already executed (0..1). */
  budgetExecutedRate: number;
  benchmark: Benchmark;
}

export interface Benchmark {
  /** Human description of the comparison panel. */
  description: string;
  /** Median cost of similar buildings, € per m² per year. */
  medianPerM2: number;
  /** Gauge bounds (€ / m² / year). */
  minPerM2: number;
  maxPerM2: number;
}

export interface Lot {
  id: string;
  number: string;
  /** "Appartement", "Parking"... */
  kind: string;
  /** "Bât. A · 2e étage · porte 11" */
  description: string;
  /** Tantièmes généraux of the lot. */
  shares: number;
  totalShares: number;
  surfaceM2: number;
}

/** One line of the owner's account statement ("relevé de compte"). */
export interface AccountEntry {
  date: string; // ISO date
  label: string;
  debit: number;
  credit: number;
}

/** The owner's account at the syndic: schedule settings, works fund and latest statement. Shared by all their lots. */
export interface OwnerAccount {
  /** Owner reference at the syndic ("00135"). */
  reference: string;
  callFrequency: CallFrequency;
  callAmount: number;
  worksFundBalance: number;
  worksFundTarget: number;
  /** Treasury advance ("avance de trésorerie") held by the syndic. */
  treasuryAdvance: number;
  /** "Montant à payer" of the latest statement (null when no statement was imported). */
  balanceDue: number | null;
  balanceDueDate: string | null;
  statement: AccountEntry[];
}

export interface ChargeCall {
  id: string;
  label: string; // "T4 2026"
  year: number;
  dueDate: string; // ISO date
  amount: number;
  paid: boolean;
  /** Period covered, when known from an imported call. */
  periodStart?: string;
  periodEnd?: string;
  /** True once the syndic's document for this call has been imported. */
  imported?: boolean;
}

export interface ChargeLine {
  id: string;
  /** Lot the line is billed to ('' when unknown). */
  lotId: string;
  /** Operating budget ("ADF") or ALUR works fund. */
  fund: 'adf' | 'alur';
  name: string;
  sharesNum: number;
  sharesDen: number;
  /** Total amount of the expense item for the whole building over the period. */
  posteTotal: number;
  /** Amount billed to this lot by the syndic. */
  billed: number;
  /** Amount billed for the same item on the same period of the previous year. */
  previousBilled: number;
  /** Free text; generated from the variance when empty. */
  explanation: string;
}

export interface AnnualTotal {
  year: number;
  amount: number;
}

export interface BudgetItem {
  label: string;
  amount: number;
  color: string;
}

export interface CoproDocument {
  id: string;
  name: string;
  category: DocumentCategory;
  date: string; // ISO date
  sizeBytes: number;
  /** Kept on this device for offline reading (per device, set by the repository). */
  offline?: boolean;
}

export type ResolutionImpact =
  | { kind: 'none' }
  | { kind: 'budget'; rate: number }
  | { kind: 'works'; amount: number; installments?: number };

export interface Resolution {
  id: string;
  title: string;
  subtitle: string;
  explanation: string;
  impact: ResolutionImpact;
  vote: VoteChoice | null;
}

export interface Assembly {
  id: string;
  scheduledAt: string; // ISO datetime
  location: string;
  rsvp: Rsvp | null;
  resolutions: Resolution[];
}

export interface Incident {
  id: string;
  title: string;
  category: IncidentCategory;
  location: string;
  description: string;
  createdAt: string; // ISO datetime
  /** 0 = envoyé, 1 = pris en charge, 2 = résolu */
  step: 0 | 1 | 2;
  linkedLine: string;
  hasPhoto: boolean;
}

export interface NotificationPrefs {
  reminders: boolean;
  varianceAlerts: boolean;
  agReminder: boolean;
  /** A gap of at least this amount (€) is significant (default 1 €; 10 % of the expected share also counts). */
  alertThreshold: number;
}

export interface ImportRecord {
  id: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
  status: 'pending' | 'analysed' | 'failed';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  isDraft: boolean;
  createdAt: string;
}

/** Everything the cockpit needs for the signed-in user, loaded as a single snapshot. */
export interface Cockpit {
  onboarded: boolean;
  profile: Profile;
  copro: Copropriete;
  /** The user's lots in the copro (apartment, parking...). */
  lots: Lot[];
  account: OwnerAccount;
  /** Calls of the current fiscal year (schedule, see domain/schedule.ts). Lines below belong to `currentCallId`. */
  calls: ChargeCall[];
  /** Amounts of the previous fiscal year, same order as `calls`. */
  previousYearCalls: number[];
  currentCallId: string;
  lines: ChargeLine[];
  annualTotals: AnnualTotal[];
  budgetItems: BudgetItem[];
  documents: CoproDocument[];
  assembly: Assembly | null;
  incidents: Incident[];
  prefs: NotificationPrefs;
  imports: ImportRecord[];
  chat: ChatMessage[];
  /** Set when the snapshot is the copy kept on the device (no network): time of that copy. */
  offlineSince?: string;
  /** Changes made offline, shown already but not sent yet (Supabase mode, see domain/pendingOps.ts). */
  pendingChanges?: number;
  /** Offline changes the server refused when they were sent ("label : reason"), until dismissed. */
  syncErrors?: string[];
}

export interface OnboardingInput {
  copro: string;
  address: string;
  syndic: string;
  lot: string;
  shares: number;
  totalShares: number;
  callFrequency: CallFrequency;
  callAmount: number;
  /** First month of the fiscal year (1 = January). */
  fiscalStartMonth: number;
  reminders: boolean;
  varianceAlerts: boolean;
}

export interface NewIncident {
  category: IncidentCategory;
  location: string;
  description: string;
  photo: File | null;
}
