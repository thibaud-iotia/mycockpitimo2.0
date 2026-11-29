import type { AssistantReply } from '@/domain/assistant';
import type { LlmRequest } from '@/domain/assistantLlm';
import type { ParsedChargeCall } from '@/domain/import';
import type { AssemblyInput, BudgetInput, DocumentInput } from '@/domain/coproData';
import type { PaymentInput } from '@/domain/payment';
import type { ProfileInput } from '@/domain/profile';
import type {
  ChatMessage,
  Cockpit,
  CoproDocument,
  ImportRecord,
  NewIncident,
  NotificationPrefs,
  OnboardingInput,
  Rsvp,
  VoteChoice,
} from '@/domain/types';

export interface Session {
  userId: string;
  email: string;
  /** Opened by a « mot de passe oublié » link: the app asks for a new password first. */
  recovery?: boolean;
}

export interface ImportResult {
  record: ImportRecord;
  lineCount: number;
  bigCount: number;
}

export type ProgressFn = (pct: number, phase: 'upload' | 'save') => void;

/**
 * Data access contract. Two implementations:
 *  - `DemoRepository`: local, seeded with the mockup data, persisted in localStorage (offline, used by e2e tests);
 *  - `SupabaseRepository`: Supabase Auth + Postgres (RLS) + Storage.
 */
export interface Repository {
  readonly mode: 'demo' | 'supabase';

  getSession(): Promise<Session | null>;
  onAuthChange(cb: (s: Session | null) => void): () => void;
  signIn(email: string, password: string): Promise<Session>;
  signUp(email: string, password: string, profile: ProfileInput): Promise<Session>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  /** Set the password of the signed-in user; ends the recovery. */
  updatePassword(password: string): Promise<void>;
  /** Change the password from the app: the current one is checked first (the device may be unattended). */
  changePassword(current: string, next: string): Promise<void>;
  /** Go on with the session of the recovery link, password unchanged. */
  skipRecovery(): Promise<void>;
  /** Why the e-mail link that opened the app failed, if it did. */
  getLinkError(): Promise<string | null>;

  getCockpit(): Promise<Cockpit>;
  completeOnboarding(input: OnboardingInput): Promise<void>;
  /**
   * Save a charge call read on the device (see domain/import): stores the original file (Supabase Storage),
   * then merges lots, call, lines and account statement.
   */
  importChargeCall(file: File, parsed: ParsedChargeCall, onProgress: ProgressFn): Promise<ImportResult>;
  /**
   * Writes below (payment, budget, AG, RSVP, vote, incident without photo, prefs, profile, chat, document removal) are
   * queued on the device when there is no network (Supabase mode) and sent when it is back. Writes that carry a
   * file (import, document, incident photo, offline copy) need the connection.
   */
  /** Record a payment of the selected calls (first version: no bank connection, see domain/payment.ts). */
  recordPayment(input: PaymentInput): Promise<void>;
  /** Copro data entered by the owner (domain/coproData.ts). */
  saveBudget(input: BudgetInput): Promise<void>;
  /** Create or update the next general assembly (votes of kept resolutions survive); null removes it. */
  saveAssembly(input: AssemblyInput | null): Promise<void>;
  addDocument(file: File, meta: DocumentInput): Promise<CoproDocument>;
  deleteDocument(id: string): Promise<void>;
  /**
   * The document's file, null when none: the copy kept on the device when there is one (demo files, offline
   * documents), else a short-lived signed URL (Supabase).
   */
  getDocumentFile(doc: CoproDocument): Promise<Blob | string | null>;
  /** Keep (download) or remove the document's copy on this device; reflected by `CoproDocument.offline`. */
  setDocumentOffline(doc: CoproDocument, on: boolean): Promise<void>;
  setRsvp(assemblyId: string, rsvp: Rsvp): Promise<void>;
  setVote(resolutionId: string, choice: VoteChoice): Promise<void>;
  createIncident(input: NewIncident): Promise<void>;
  updatePrefs(prefs: NotificationPrefs): Promise<void>;
  updateProfile(input: ProfileInput): Promise<void>;
  appendChat(messages: Omit<ChatMessage, 'id' | 'createdAt'>[]): Promise<void>;
  /**
   * Ask the online assistant (Claude, through the `assistant` Edge Function) with an anonymised request.
   * Throws when unavailable (demo mode, offline, quota: AssistantQuotaError); callers fall back to the local engine.
   */
  askAssistant(request: LlmRequest): Promise<AssistantReply>;
  exportUserData(): Promise<unknown>;
  /** Dismiss the notice of offline changes the server refused (Cockpit.syncErrors). */
  clearSyncErrors(): Promise<void>;
}

export class AuthError extends Error {}

/** Same rule as Supabase's default, which has the last word (`weak_password`). */
export const MIN_PASSWORD = 6;
export const PASSWORD_TOO_SHORT = `Le mot de passe doit contenir au moins ${MIN_PASSWORD} caractères.`;
