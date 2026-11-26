import type { SupabaseClient } from '@supabase/supabase-js';
import type { AssistantReply } from '@/domain/assistant';
import { AssistantQuotaError, type LlmRequest } from '@/domain/assistantLlm';
import { analyse, thresholdsFor } from '@/domain/charges';
import type { ParsedChargeCall } from '@/domain/import';
import { planImport, type ImportPlan } from '@/domain/import/apply';
import type { PaymentInput } from '@/domain/payment';
import { budgetItemsOf, type AssemblyInput, type BudgetInput, type DocumentInput } from '@/domain/coproData';
import { buildSchedule, fiscalYearOf } from '@/domain/schedule';
import type {
  AccountEntry,
  Assembly,
  ChargeCall,
  ChargeLine,
  ChatMessage,
  Cockpit,
  CoproDocument,
  Incident,
  Lot,
  NewIncident,
  OwnerAccount,
  NotificationPrefs,
  OnboardingInput,
  Resolution,
  Rsvp,
  VoteChoice,
} from '@/domain/types';
import { indexedDbBlobStore } from '../blobStore';
import { OfflineFiles } from '../offlineFiles';
import { AuthError, type ImportResult, type ProgressFn, type Repository, type Session } from '../repository';
import { loadWithSnapshot, SNAPSHOT_KEY } from '../snapshot';
import { safeStorage, type KeyValueStore } from '../storage';

// Rows come untyped from PostgREST; the mappers below are the typed boundary.
type Row = Record<string, any>;

const num = (v: unknown) => (v == null ? 0 : Number(v));

// ---------------------------------------------------------------- mappers (pure, unit-tested)
export const mapCall = (r: Row): ChargeCall => ({
  id: r.id,
  label: r.label,
  year: r.year,
  dueDate: r.due_date,
  amount: num(r.amount),
  paid: !!r.paid,
  ...(r.period_start ? { periodStart: r.period_start } : {}),
  ...(r.period_end ? { periodEnd: r.period_end } : {}),
  ...(r.imported ? { imported: true } : {}),
});

export const mapLot = (r: Row): Lot => ({
  id: r.id,
  number: r.number,
  kind: r.kind ?? 'Appartement',
  description: r.description ?? '',
  shares: r.shares,
  totalShares: r.total_shares,
  surfaceM2: num(r.surface_m2),
});

export const mapAccount = (r: Row, entries: Row[]): OwnerAccount => ({
  reference: r.reference ?? '',
  callFrequency: r.call_frequency,
  callAmount: num(r.call_amount),
  worksFundBalance: num(r.works_fund_balance),
  worksFundTarget: num(r.works_fund_target),
  treasuryAdvance: num(r.treasury_advance),
  balanceDue: r.balance_due == null ? null : num(r.balance_due),
  balanceDueDate: r.balance_due_date ?? null,
  statement: entries.map((e): AccountEntry => ({ date: e.entry_date, label: e.label, debit: num(e.debit), credit: num(e.credit) })),
});

/** Body of the `import_charge_call` RPC (see the migration). */
export const toImportPayload = (p: ParsedChargeCall, plan: ImportPlan, now = new Date()) => ({
  building: p.building,
  syndic: p.syndic.name,
  owner_reference: p.owner.reference,
  becomes_current: plan.becomesCurrent,
  fiscal: { frequency: plan.frequency, start_month: plan.fiscalStartMonth, changed: plan.calendarChanged },
  schedule: plan.becomesCurrent
    ? buildSchedule(plan.year, plan.frequency, plan.amount, now, plan.fiscalStartMonth).map((x) => ({
        label: x.label,
        year: x.year,
        due_date: x.dueDate,
        amount: x.amount,
        paid: x.paid,
      }))
    : [],
  call: {
    label: plan.label,
    year: plan.year,
    due_date: plan.dueDate,
    amount: plan.amount,
    period_start: p.periodStart,
    period_end: p.periodEnd,
    paid: p.statement?.amountDue != null ? p.statement.amountDue <= 0.005 : null,
  },
  lots: p.lots.map((l) => {
    const general = l.lines.find((x) => /G[EÉ]N[EÉ]RAL/i.test(x.rawName)) ?? l.lines.find((x) => x.fund === 'adf') ?? l.lines[0];
    return {
      number: l.number,
      kind: l.kind,
      description: l.description,
      shares: general?.sharesNum ?? null,
      total_shares: general?.sharesDen ?? null,
      lines: l.lines.map((x) => ({ name: x.name, fund: x.fund, shares_num: x.sharesNum, shares_den: x.sharesDen, poste_total: x.posteTotal, billed: x.billed })),
    };
  }),
  advances: { treasury: p.advances.treasury, works_fund: p.advances.worksFund },
  statement: p.statement ? { amount_due: p.statement.amountDue, due_date: p.statement.dueDate, entries: p.statement.entries } : null,
});

/** Body of the `save_assembly` RPC (see the migration). */
export const toAssemblyPayload = (a: AssemblyInput) => ({
  id: a.id ?? null,
  // Typed as local time on the device: sent as an absolute instant.
  scheduled_at: new Date(a.scheduledAt).toISOString(),
  location: a.location,
  resolutions: a.resolutions.map((r) => ({
    id: r.id ?? null,
    title: r.title,
    subtitle: r.subtitle,
    explanation: r.explanation,
    impact_kind: r.impact.kind,
    impact_rate: r.impact.kind === 'budget' ? r.impact.rate : null,
    impact_amount: r.impact.kind === 'works' ? r.impact.amount : null,
    impact_installments: r.impact.kind === 'works' ? (r.impact.installments ?? null) : null,
  })),
});

export const mapLine = (r: Row): ChargeLine => ({
  id: r.id,
  lotId: r.lot_id ?? '',
  fund: r.fund === 'alur' ? 'alur' : 'adf',
  name: r.name,
  sharesNum: r.shares_num,
  sharesDen: r.shares_den,
  posteTotal: num(r.poste_total),
  billed: num(r.billed),
  previousBilled: num(r.previous_billed),
  explanation: r.explanation ?? '',
});

export const mapResolution = (r: Row, votes: Row[]): Resolution => ({
  id: r.id,
  title: r.title,
  subtitle: r.subtitle ?? '',
  explanation: r.explanation ?? '',
  impact:
    r.impact_kind === 'budget'
      ? { kind: 'budget', rate: num(r.impact_rate) }
      : r.impact_kind === 'works'
        ? { kind: 'works', amount: num(r.impact_amount), installments: r.impact_installments ?? undefined }
        : { kind: 'none' },
  vote: (votes.find((v) => v.resolution_id === r.id)?.choice as VoteChoice) ?? null,
});

export const mapIncident = (r: Row): Incident => ({
  id: r.id,
  title: r.title,
  category: r.category,
  location: r.location ?? '',
  description: r.description ?? '',
  createdAt: r.created_at,
  step: (r.step ?? 0) as Incident['step'],
  linkedLine: r.linked_line ?? '',
  hasPhoto: !!r.photo_path,
});

export const mapDocument = (r: Row): CoproDocument => ({
  id: r.id,
  name: r.name,
  category: r.category,
  date: r.doc_date,
  sizeBytes: num(r.size_bytes),
});

const must = <T>(res: { data: T | null; error: { message: string } | null }): T => {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
};

const toSession = (u: { id: string; email?: string | null } | null | undefined): Session | null =>
  u ? { userId: u.id, email: u.email ?? '' } : null;

const OTHER_BUILDING = 'Cet appel concerne un autre immeuble que votre copropriété.';

const safeName = (name: string) => name.replace(/[^\w.-]+/g, '_');

export class SupabaseRepository implements Repository {
  readonly mode = 'supabase' as const;
  private kv: KeyValueStore;
  private offline: OfflineFiles;

  constructor(
    private sb: SupabaseClient,
    opts: { kv?: KeyValueStore; offline?: OfflineFiles } = {},
  ) {
    this.kv = opts.kv ?? safeStorage();
    this.offline = opts.offline ?? new OfflineFiles(this.kv, indexedDbBlobStore({ strict: true }), 'mci_offline_docs_sb');
  }

  // The session stored on the device (no network round trip, works offline); every query is still checked
  // server side against the JWT by RLS.
  private async uid(): Promise<string> {
    const { data } = await this.sb.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new AuthError('Session expirée, reconnectez-vous.');
    return id;
  }

  // ---------- auth ----------
  async getSession() {
    const { data } = await this.sb.auth.getSession();
    return toSession(data.session?.user);
  }
  onAuthChange(cb: (s: Session | null) => void) {
    const { data } = this.sb.auth.onAuthStateChange((_e, s) => cb(toSession(s?.user)));
    return () => data.subscription.unsubscribe();
  }
  async signIn(email: string, password: string) {
    const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new AuthError(error?.message === 'Invalid login credentials' ? 'Identifiants incorrects.' : (error?.message ?? 'Connexion impossible.'));
    return toSession(data.user)!;
  }
  async signUp(email: string, password: string) {
    const { data, error } = await this.sb.auth.signUp({ email, password });
    if (error || !data.user) throw new AuthError(error?.message ?? 'Inscription impossible.');
    if (!data.session) throw new AuthError('Vérifiez votre boîte mail pour confirmer votre compte, puis connectez-vous.');
    return toSession(data.user)!;
  }
  async signOut() {
    // Nothing of the account stays on a shared device: offline documents and the cached snapshot go first.
    this.kv.remove(SNAPSHOT_KEY);
    await this.offline.clear();
    await this.sb.auth.signOut();
  }
  async resetPassword(email: string) {
    const { error } = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname + '#/login' });
    if (error) throw new AuthError(error.message);
  }

  // ---------- data ----------
  async getCockpit(): Promise<Cockpit> {
    const uid = await this.uid();
    const c = await loadWithSnapshot(uid, () => this.loadCockpit(uid), this.kv);
    if (!c.offlineSince) await this.offline.prune(c.documents.map((d) => d.id));
    return { ...c, documents: this.offline.mark(c.documents) };
  }

  private async loadCockpit(uid: string): Promise<Cockpit> {
    const profile = must(await this.sb.from('profiles').select('*').eq('id', uid).single()) as Row;
    const prefsRow = (await this.sb.from('notification_prefs').select('*').eq('user_id', uid).maybeSingle()).data as Row | null;
    const prefs: NotificationPrefs = {
      reminders: prefsRow?.reminders ?? true,
      varianceAlerts: prefsRow?.variance_alerts ?? true,
      agReminder: prefsRow?.ag_reminder ?? false,
      alertThreshold: prefsRow?.alert_threshold != null ? num(prefsRow.alert_threshold) : 1,
    };
    const account = (await this.sb.from('owner_accounts').select('*, copro:coproprietes(*)').eq('owner_id', uid).order('created_at').limit(1).maybeSingle()).data as Row | null;

    const base = {
      profile: { id: uid, fullName: profile.full_name || profile.email, email: profile.email, locale: profile.locale, timezone: profile.timezone },
      prefs,
    };
    if (!account || !profile.onboarded) return emptyCockpit(base.profile, prefs);

    const c = account.copro as Row;
    const fiscalStartMonth = Number(c.fiscal_start_month) || 1;
    const year = fiscalYearOf(new Date().toISOString(), fiscalStartMonth);
    const [lots, entries, calls, totals, budget, docs, assemblyRows, incidents, imports, chat] = await Promise.all([
      this.sb.from('lots').select('*').eq('owner_id', uid).eq('copro_id', c.id).order('number'),
      this.sb.from('account_entries').select('*').eq('account_id', account.id).order('position'),
      this.sb.from('charge_calls').select('*').eq('account_id', account.id).in('year', [year, year - 1]).order('due_date'),
      this.sb.from('annual_totals').select('*').eq('account_id', account.id).order('year'),
      this.sb.from('budget_items').select('*').eq('copro_id', c.id).order('year', { ascending: false }).order('position'),
      this.sb.from('documents').select('*').eq('copro_id', c.id).order('doc_date', { ascending: false }),
      this.sb.from('assemblies').select('*, resolutions(*)').eq('copro_id', c.id).gte('scheduled_at', new Date().toISOString()).order('scheduled_at').limit(1),
      this.sb.from('incidents').select('*').eq('copro_id', c.id).order('created_at', { ascending: false }),
      this.sb.from('imports').select('id, file_name, size_bytes, created_at, status').eq('account_id', account.id).order('created_at', { ascending: false }),
      this.sb.from('chat_messages').select('*').eq('user_id', uid).order('created_at'),
    ]);
    const callRows = must(calls) as Row[];
    const current = callRows.filter((r) => r.year === year);
    // Fall back to the most recent year with calls (e.g. at the very beginning of a year).
    const shownYear = current.length ? year : Math.max(...callRows.map((r) => r.year), year);
    const thisYear = callRows.filter((r) => r.year === shownYear);
    const prevYear = callRows.filter((r) => r.year === shownYear - 1);
    const currentCall = callRows.find((r) => r.is_current) ?? thisYear.find((r) => !r.paid) ?? thisYear[thisYear.length - 1];
    const lines = currentCall ? (must(await this.sb.from('charge_lines').select('*').eq('call_id', currentCall.id).order('position')) as Row[]) : [];

    const budgetRows = must(budget) as Row[];
    const latestBudgetYear = budgetRows[0]?.year;

    let assembly: Assembly | null = null;
    const ag = (must(assemblyRows) as Row[])[0];
    if (ag) {
      const resoRows = ((ag.resolutions ?? []) as Row[]).sort((a, b) => a.position - b.position);
      const [votes, rsvp] = await Promise.all([
        this.sb.from('votes').select('*').in('resolution_id', resoRows.map((r) => r.id)),
        this.sb.from('assembly_rsvps').select('*').eq('assembly_id', ag.id).maybeSingle(),
      ]);
      assembly = {
        id: ag.id,
        scheduledAt: ag.scheduled_at,
        location: ag.location,
        rsvp: ((rsvp.data as Row | null)?.response as Rsvp) ?? null,
        resolutions: resoRows.map((r) => mapResolution(r, (votes.data as Row[]) ?? [])),
      };
    }

    return {
      onboarded: true,
      ...base,
      copro: {
        id: c.id,
        reference: c.reference ?? '',
        name: c.name,
        address: c.address,
        syndic: c.syndic,
        fiscalStartMonth,
        unpaidRate: num(c.unpaid_rate),
        budgetExecutedRate: num(c.budget_executed_rate),
        benchmark: { description: c.benchmark_description, medianPerM2: num(c.benchmark_median_m2), minPerM2: num(c.benchmark_min_m2), maxPerM2: num(c.benchmark_max_m2) },
      },
      lots: (must(lots) as Row[]).map(mapLot),
      account: mapAccount(account, must(entries) as Row[]),
      calls: thisYear.map(mapCall),
      previousYearCalls: prevYear.map((r) => num(r.amount)),
      currentCallId: currentCall?.id ?? '',
      lines: lines.map(mapLine),
      annualTotals: (must(totals) as Row[]).map((r) => ({ year: r.year, amount: num(r.amount) })),
      budgetItems: budgetRows.filter((r) => r.year === latestBudgetYear).map((r) => ({ label: r.label, amount: num(r.amount), color: r.color })),
      documents: (must(docs) as Row[]).map(mapDocument),
      assembly,
      incidents: (must(incidents) as Row[]).map(mapIncident),
      imports: (must(imports) as Row[]).map((r) => ({ id: r.id, fileName: r.file_name, sizeBytes: num(r.size_bytes), createdAt: r.created_at, status: r.status })),
      chat: (must(chat) as Row[]).map((r): ChatMessage => ({ id: r.id, role: r.role, content: r.content, isDraft: r.is_draft, createdAt: r.created_at })),
    };
  }

  async completeOnboarding(i: OnboardingInput) {
    must(
      await this.sb.rpc('complete_onboarding', {
        p_copro: i.copro,
        p_address: i.address,
        p_syndic: i.syndic,
        p_lot: i.lot,
        p_shares: i.shares,
        p_total_shares: i.totalShares,
        p_frequency: i.callFrequency,
        p_amount: i.callAmount,
        p_reminders: i.reminders,
        p_variance_alerts: i.varianceAlerts,
        p_fiscal_start_month: i.fiscalStartMonth,
      }),
    );
  }

  async importChargeCall(file: File, parsed: ParsedChargeCall, onProgress: ProgressFn): Promise<ImportResult> {
    const uid = await this.uid();
    const plan = planImport(await this.getCockpit(), parsed);
    if (plan.building === 'other') throw new Error(OTHER_BUILDING);
    const account = must(await this.sb.from('owner_accounts').select('id').eq('owner_id', uid).order('created_at').limit(1).single()) as Row;
    const path = uid + '/' + Date.now() + '_' + safeName(file.name);
    onProgress(10, 'upload');
    must(await this.sb.storage.from('charge-calls').upload(path, file, { contentType: file.type || 'application/octet-stream' }));
    onProgress(60, 'save');
    const rec = must(
      await this.sb.from('imports').insert({ account_id: account.id, file_name: file.name, size_bytes: file.size, storage_path: path }).select().single(),
    ) as Row;
    const { error } = await this.sb.rpc('import_charge_call', { p_import: rec.id, p_payload: toImportPayload(parsed, plan) });
    if (error) {
      await this.sb.from('imports').update({ status: 'failed' }).eq('id', rec.id);
      throw new Error(error.message === 'other_building' ? OTHER_BUILDING : 'Enregistrement impossible : ' + error.message);
    }
    onProgress(100, 'save');
    const cockpit = await this.getCockpit();
    const call = cockpit.calls.find((x) => x.label === plan.label);
    const lines =
      call && call.id !== cockpit.currentCallId
        ? (must(await this.sb.from('charge_lines').select('*').eq('call_id', call.id).order('position')) as Row[]).map(mapLine)
        : cockpit.lines;
    const a = analyse(lines, cockpit.lots, thresholdsFor(cockpit.prefs));
    return {
      record: { id: rec.id, fileName: rec.file_name, sizeBytes: num(rec.size_bytes), createdAt: rec.created_at, status: 'analysed' },
      lineCount: a.lines.length,
      bigCount: a.counts.big,
    };
  }

  async setRsvp(assemblyId: string, rsvp: Rsvp) {
    must(await this.sb.from('assembly_rsvps').upsert({ assembly_id: assemblyId, user_id: await this.uid(), response: rsvp }));
  }

  async setVote(resolutionId: string, choice: VoteChoice) {
    must(await this.sb.from('votes').upsert({ resolution_id: resolutionId, user_id: await this.uid(), choice, updated_at: new Date().toISOString() }));
  }

  async createIncident(i: NewIncident) {
    const uid = await this.uid();
    const lot = must(await this.sb.from('lots').select('copro_id').eq('owner_id', uid).limit(1).single()) as Row;
    let photo_path: string | null = null;
    if (i.photo) {
      photo_path = `${uid}/${Date.now()}_${safeName(i.photo.name)}`;
      must(await this.sb.storage.from('incident-photos').upload(photo_path, i.photo));
    }
    must(
      await this.sb.from('incidents').insert({
        copro_id: lot.copro_id,
        reporter_id: uid,
        category: i.category,
        title: i.category + (i.description ? ' : ' + i.description.slice(0, 40) : ''),
        location: i.location || 'Parties communes',
        description: i.description,
        photo_path,
        linked_line: i.category === 'Ascenseur' ? 'Ascenseur' : '',
      }),
    );
  }

  async updatePrefs(p: NotificationPrefs) {
    must(
      await this.sb.from('notification_prefs').upsert({ user_id: await this.uid(), reminders: p.reminders, variance_alerts: p.varianceAlerts, ag_reminder: p.agReminder, alert_threshold: p.alertThreshold }),
    );
  }

  private async coproId(): Promise<string> {
    const acc = must(await this.sb.from('owner_accounts').select('copro_id').eq('owner_id', await this.uid()).order('created_at').limit(1).single()) as Row;
    return acc.copro_id;
  }

  async saveBudget(input: BudgetInput) {
    must(
      await this.sb.rpc('save_budget', {
        p_year: input.year,
        p_items: budgetItemsOf(input),
        p_unpaid_rate: input.unpaidRate,
        p_budget_executed_rate: input.budgetExecutedRate,
        p_works_fund_target: input.worksFundTarget,
      }),
    );
  }

  async saveAssembly(input: AssemblyInput | null) {
    must(await this.sb.rpc('save_assembly', { p_payload: input ? toAssemblyPayload(input) : null }));
  }

  async addDocument(file: File, meta: DocumentInput) {
    const copro = await this.coproId();
    const path = `${copro}/${crypto.randomUUID()}_${safeName(file.name)}`;
    must(await this.sb.storage.from('documents').upload(path, file, { contentType: 'application/pdf' }));
    const { data, error } = await this.sb
      .from('documents')
      .insert({ copro_id: copro, name: meta.name.trim(), category: meta.category, doc_date: meta.date, size_bytes: file.size, storage_path: path })
      .select()
      .single();
    if (error) {
      await this.sb.storage.from('documents').remove([path]);
      throw new Error(error.message);
    }
    return mapDocument(data as Row);
  }

  async deleteDocument(id: string) {
    const row = must(await this.sb.from('documents').select('storage_path').eq('id', id).single()) as Row;
    must(await this.sb.from('documents').delete().eq('id', id));
    if (row.storage_path) await this.sb.storage.from('documents').remove([row.storage_path]);
    await this.offline.drop(id);
  }

  private async storagePath(id: string): Promise<string | null> {
    const row = must(await this.sb.from('documents').select('storage_path').eq('id', id).single()) as Row;
    return row.storage_path ?? null;
  }

  async getDocumentFile(doc: { id: string }) {
    const kept = await this.offline.get(doc.id);
    if (kept) return kept;
    const path = await this.storagePath(doc.id);
    if (!path) return null;
    const signed = must(await this.sb.storage.from('documents').createSignedUrl(path, 300)) as { signedUrl: string };
    return signed.signedUrl;
  }

  async setDocumentOffline(doc: { id: string }, on: boolean) {
    if (!on) return this.offline.drop(doc.id);
    const path = await this.storagePath(doc.id);
    if (!path) throw new Error('Fichier non disponible pour ce document.');
    const blob = must(await this.sb.storage.from('documents').download(path)) as Blob;
    await this.offline.keep(doc.id, new Blob([blob], { type: 'application/pdf' }));
  }

  async recordPayment(input: PaymentInput) {
    must(await this.sb.rpc('record_payment', { p_call_ids: input.callIds, p_amount: input.amount }));
  }

  async askAssistant(request: LlmRequest): Promise<AssistantReply> {
    const { data, error } = await this.sb.functions.invoke('assistant', { body: request });
    if (error) {
      const status = (error as { context?: { status?: number } }).context?.status;
      throw status === 429 ? new AssistantQuotaError(error.message) : new Error(error.message);
    }
    const reply = data as Partial<AssistantReply> | null;
    if (!reply || typeof reply.content !== 'string') throw new Error('Réponse de l’assistant invalide.');
    return { content: reply.content, isDraft: reply.isDraft === true };
  }

  async appendChat(messages: Omit<ChatMessage, 'id' | 'createdAt'>[]) {
    const uid = await this.uid();
    must(await this.sb.from('chat_messages').insert(messages.map((m) => ({ user_id: uid, role: m.role, content: m.content, is_draft: m.isDraft }))));
  }

  async exportUserData() {
    return { exportedAt: new Date().toISOString(), mode: this.mode, data: await this.getCockpit() };
  }
}

/** Placeholder snapshot for an account that has not completed onboarding yet. */
export const emptyCockpit = (profile: Cockpit['profile'], prefs: NotificationPrefs): Cockpit => ({
  onboarded: false,
  profile,
  copro: { id: '', reference: '', name: '', address: '', syndic: '', fiscalStartMonth: 1, unpaidRate: 0, budgetExecutedRate: 0, benchmark: { description: '', medianPerM2: 0, minPerM2: 0, maxPerM2: 0 } },
  lots: [],
  account: {
    reference: '',
    callFrequency: 'Trimestrielle',
    callAmount: 0,
    worksFundBalance: 0,
    worksFundTarget: 0,
    treasuryAdvance: 0,
    balanceDue: null,
    balanceDueDate: null,
    statement: [],
  },
  calls: [],
  previousYearCalls: [],
  currentCallId: '',
  lines: [],
  annualTotals: [],
  budgetItems: [],
  documents: [],
  assembly: null,
  incidents: [],
  prefs,
  imports: [],
  chat: [],
});
