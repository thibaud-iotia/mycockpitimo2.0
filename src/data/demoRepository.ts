import type { AssistantReply } from '@/domain/assistant';
import type { LlmRequest } from '@/domain/assistantLlm';
import { analyse, thresholdsFor } from '@/domain/charges';
import { applyImport, type LineArchive } from '@/domain/import/apply';
import { recordPayment, type PaymentInput } from '@/domain/payment';
import type { ProfileInput } from '@/domain/profile';
import { addDocumentTo, applyAssembly, applyBudget, type AssemblyInput, type BudgetInput, type DocumentInput } from '@/domain/coproData';
import { indexedDbBlobStore, memoryBlobStore, type BlobStore } from './blobStore';
import { OfflineFiles } from './offlineFiles';
import type { ParsedChargeCall } from '@/domain/import';
import { buildSchedule, fiscalYearOf } from '@/domain/schedule';
import { buildIncident } from '@/domain/pendingOps';
import type { ChatMessage, Cockpit, NewIncident, NotificationPrefs, OnboardingInput, Rsvp, VoteChoice } from '@/domain/types';
import { AuthError, MIN_PASSWORD, PASSWORD_TOO_SHORT, type ImportResult, type ProgressFn, type Repository, type Session } from './repository';
import { createSeed } from './seed';
import { safeStorage, type KeyValueStore } from './storage';

const DATA_KEY = 'mci_demo_data_v2';
const ARCHIVE_KEY = 'mci_demo_archive_v2';
const SESSION_KEY = 'mci_demo_session_v1';

const nameFromEmail = (email: string) =>
  email
    .split('@')[0]!
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(' ') || 'Copropriétaire';

let idCounter = 0;
const newId = (p: string) => `${p}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

export interface DemoOptions {
  store?: KeyValueStore;
  /** Delay between two progress ticks of the simulated import (ms). */
  tickMs?: number;
  now?: () => Date;
  /** Where imported document files are kept (IndexedDB by default). */
  files?: BlobStore;
}

/** Local repository seeded with the mockup data. Any e-mail/password is accepted. */
export class DemoRepository implements Repository {
  readonly mode = 'demo' as const;
  private store: KeyValueStore;
  private tickMs: number;
  private now: () => Date;
  private files: BlobStore;
  private offline: OfflineFiles;
  private listeners = new Set<(s: Session | null) => void>();

  constructor(opts: DemoOptions = {}) {
    this.store = opts.store ?? safeStorage();
    this.tickMs = opts.tickMs ?? 220;
    this.now = opts.now ?? (() => new Date());
    this.files = opts.files ?? indexedDbBlobStore();
    this.offline = new OfflineFiles(this.store, memoryBlobStore());
  }

  // ---------- persistence ----------
  private read(): Cockpit {
    const raw = this.store.get(DATA_KEY);
    if (raw) {
      try {
        return JSON.parse(raw) as Cockpit;
      } catch {
        /* corrupted => reseed */
      }
    }
    const seed = createSeed();
    this.write(seed);
    return seed;
  }
  private write(c: Cockpit) {
    this.store.set(DATA_KEY, JSON.stringify(c));
  }
  private mutate(fn: (c: Cockpit) => void) {
    const c = this.read();
    fn(c);
    this.write(c);
  }
  private readArchive(): LineArchive {
    try {
      return JSON.parse(this.store.get(ARCHIVE_KEY) ?? '{}') as LineArchive;
    } catch {
      return {};
    }
  }
  private emit(s: Session | null) {
    this.listeners.forEach((l) => l(s));
  }

  // ---------- auth ----------
  async getSession(): Promise<Session | null> {
    const raw = this.store.get(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  }
  onAuthChange(cb: (s: Session | null) => void) {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  }
  private validate(email: string, password: string) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError('Adresse e-mail invalide.');
    this.validatePassword(password);
  }
  private validatePassword(password: string) {
    if (password.length < MIN_PASSWORD) throw new AuthError(PASSWORD_TOO_SHORT);
  }
  async signIn(email: string, password: string): Promise<Session> {
    this.validate(email, password);
    const s = { userId: 'demo-user', email };
    this.store.set(SESSION_KEY, JSON.stringify(s));
    this.emit(s);
    return s;
  }
  async signUp(email: string, password: string): Promise<Session> {
    this.validate(email, password);
    const fresh = createSeed();
    fresh.onboarded = false;
    this.store.remove(ARCHIVE_KEY);
    fresh.profile = { ...fresh.profile, email, fullName: nameFromEmail(email) };
    this.write(fresh);
    return this.signIn(email, password);
  }
  async signOut() {
    this.store.remove(SESSION_KEY);
    this.emit(null);
  }
  async resetPassword(email: string) {
    if (!email.includes('@')) throw new AuthError('Adresse e-mail invalide.');
  }
  // No e-mail in demo mode, hence no recovery link: any valid password is accepted at sign-in.
  async updatePassword(password: string) {
    this.validatePassword(password);
  }
  // Any password signs in, so the current one cannot be checked.
  async changePassword(_current: string, next: string) {
    this.validatePassword(next);
  }
  async skipRecovery() {}
  async getLinkError() {
    return null;
  }

  // ---------- data ----------
  async getCockpit(): Promise<Cockpit> {
    const c = this.read();
    return { ...c, documents: this.offline.mark(c.documents) };
  }

  async completeOnboarding(i: OnboardingInput) {
    const today = this.now();
    this.mutate((c) => {
      c.onboarded = true;
      // A new copro: its reference is learnt from the first imported call.
      c.copro = { ...c.copro, reference: '', name: i.copro, address: i.address, syndic: i.syndic, fiscalStartMonth: i.fiscalStartMonth };
      c.lots = [{ id: newId('lot'), number: i.lot, kind: 'Appartement', description: '', shares: i.shares, totalShares: i.totalShares, surfaceM2: 0 }];
      c.account = { ...c.account, reference: '', callFrequency: i.callFrequency, callAmount: i.callAmount, balanceDue: null, balanceDueDate: null, statement: [] };
      c.calls = buildSchedule(fiscalYearOf(today.toISOString(), i.fiscalStartMonth), i.callFrequency, i.callAmount, today, i.fiscalStartMonth);
      c.previousYearCalls = [];
      c.currentCallId = (c.calls.find((x) => !x.paid) ?? c.calls[c.calls.length - 1]!).id;
      c.lines = [];
      c.imports = [];
      c.prefs = { ...c.prefs, reminders: i.reminders, varianceAlerts: i.varianceAlerts };
    });
  }

  async importChargeCall(file: File, parsed: ParsedChargeCall, onProgress: ProgressFn): Promise<ImportResult> {
    // No upload in demo mode (the file stays on the device): short simulated progress, then merge.
    await new Promise<void>((resolve) => {
      let pct = 10;
      onProgress(pct, 'upload');
      const t = setInterval(() => {
        pct += 30;
        if (pct >= 100) {
          clearInterval(t);
          onProgress(100, 'save');
          resolve();
        } else onProgress(pct, pct > 50 ? 'save' : 'upload');
      }, this.tickMs);
    });
    const record = { id: newId('imp'), fileName: file.name, sizeBytes: file.size, createdAt: this.now().toISOString(), status: 'analysed' as const };
    const { cockpit, archive, callId } = applyImport(this.read(), parsed, { now: this.now(), newId, archive: this.readArchive() });
    cockpit.imports = [record, ...cockpit.imports];
    this.write(cockpit);
    this.store.set(ARCHIVE_KEY, JSON.stringify(archive));
    const lines = cockpit.currentCallId === callId ? cockpit.lines : (archive[cockpit.calls.find((x) => x.id === callId)?.label ?? ''] ?? []);
    const a = analyse(lines, cockpit.lots, thresholdsFor(cockpit.prefs));
    return { record, lineCount: a.lines.length, bigCount: a.counts.big };
  }

  async setRsvp(_assemblyId: string, rsvp: Rsvp) {
    this.mutate((c) => {
      if (c.assembly) c.assembly.rsvp = rsvp;
    });
  }

  async setVote(resolutionId: string, choice: VoteChoice) {
    this.mutate((c) => {
      const r = c.assembly?.resolutions.find((x) => x.id === resolutionId);
      if (r) r.vote = choice;
    });
  }

  async createIncident(i: NewIncident) {
    this.mutate((c) => {
      const incident = buildIncident({ ...i, id: newId('inc'), createdAt: this.now().toISOString() }, c, !!i.photo);
      c.incidents = [incident, ...c.incidents];
    });
  }

  async updatePrefs(prefs: NotificationPrefs) {
    this.mutate((c) => {
      c.prefs = prefs;
    });
  }

  async updateProfile(input: ProfileInput) {
    this.mutate((c) => {
      c.profile = { ...c.profile, ...input };
    });
  }

  async saveBudget(input: BudgetInput) {
    this.write(applyBudget(this.read(), input));
  }

  async saveAssembly(input: AssemblyInput | null) {
    this.write(applyAssembly(this.read(), input, newId));
  }

  async addDocument(file: File, meta: DocumentInput) {
    const doc = { id: newId('doc'), name: meta.name.trim(), category: meta.category, date: meta.date, sizeBytes: file.size };
    await this.files.put(doc.id, file);
    this.write(addDocumentTo(this.read(), doc));
    return doc;
  }

  async deleteDocument(id: string) {
    await this.files.remove(id);
    await this.offline.drop(id);
    this.mutate((c) => {
      c.documents = c.documents.filter((d) => d.id !== id);
    });
  }

  async getDocumentFile(doc: { id: string }) {
    return this.files.get(doc.id);
  }

  async setDocumentOffline(doc: { id: string }, on: boolean) {
    // Files of the demo already live on the device: only the flag is kept.
    if (on) await this.offline.keep(doc.id, null);
    else await this.offline.drop(doc.id);
  }

  async recordPayment(input: PaymentInput) {
    this.write(recordPayment(this.read(), input, this.now()));
  }

  async askAssistant(_request: LlmRequest): Promise<AssistantReply> {
    // Demo mode is offline by design: the screen uses the local engine.
    throw new Error("L'assistant en ligne n'est pas disponible en mode démo.");
  }

  async appendChat(messages: Omit<ChatMessage, 'id' | 'createdAt'>[]) {
    const at = this.now().toISOString();
    this.mutate((c) => {
      c.chat = [...c.chat, ...messages.map((m) => ({ ...m, id: newId('msg'), createdAt: at }))];
    });
  }

  async exportUserData() {
    return { exportedAt: this.now().toISOString(), mode: this.mode, data: this.read(), history: this.readArchive() };
  }

  async clearSyncErrors() {
    // Demo changes are saved on the device at once: nothing is ever queued.
  }

  /** Test/demo helper: restore the mockup dataset. */
  reset() {
    this.store.remove(ARCHIVE_KEY);
    this.write(createSeed());
  }
}
