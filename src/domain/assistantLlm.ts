/**
 * Client side of the LLM assistant (Claude, called through the `assistant` Supabase Edge Function).
 *
 * Privacy rule (decided with the product owner): only ANONYMISED data leaves the device — amounts, keys,
 * expense items, lot numbers and kinds. Never the owner's name, e-mail, postal address, syndic references,
 * statement labels (they contain the payer's name) or bank details. The model signs letters with a
 * placeholder that is replaced on the device.
 */
import { localAssistant, type AssistantContext, type AssistantEngine, type AssistantReply, type ChatTurn } from './assistant';
import { round2 } from './format';
import { lotsLabel } from './insights';

export const NAME_PLACEHOLDER = '[Votre nom]';
/** History sent with each question (most recent turns). */
export const MAX_HISTORY = 10;
export const MAX_QUESTION_LENGTH = 1000;

export interface LlmLine {
  lot: string;
  name: string;
  fund: 'adf' | 'alur';
  key: string;
  buildingTotal: number;
  billed: number;
  expected: number;
  gap: number;
  status: 'exact' | 'mineur' | 'significatif';
  previousYearBilled: number | null;
}

export interface LlmContext {
  callLabel: string;
  fiscalYear: string;
  alertThresholdEur: number;
  lots: { number: string; kind: string; shares: string }[];
  lines: LlmLine[];
  totals: { billed: number; expected: number; gap: number };
  account: {
    callFrequency: string;
    callAmount: number;
    balanceDue: number | null;
    worksFundBalance: number;
    worksFundTarget: number;
    treasuryAdvance: number;
  };
}

export interface LlmRequest {
  question: string;
  history: ChatTurn[];
  context: LlmContext;
}

const STATUS: Record<string, LlmLine['status']> = { exact: 'exact', minor: 'mineur', big: 'significatif' };

/** What the model is allowed to know: figures only, no identity. */
export const buildLlmContext = (ctx: AssistantContext): LlmContext => ({
  callLabel: ctx.callLabel,
  fiscalYear: ctx.fiscalYearLabel ?? '',
  alertThresholdEur: ctx.alertThreshold ?? 1,
  lots: ctx.lots.map((l) => ({ number: l.number, kind: l.kind, shares: `${l.shares}/${l.totalShares}` })),
  lines: ctx.analysis.lines.map((l) => ({
    lot: l.lot?.number ?? '',
    name: l.name,
    fund: l.fund,
    key: l.sharesLabel,
    buildingTotal: l.posteTotal,
    billed: l.billed,
    expected: l.expected,
    gap: l.variance,
    status: STATUS[l.kind] ?? 'mineur',
    previousYearBilled: l.previousBilled || null,
  })),
  totals: { billed: ctx.analysis.totalBilled, expected: ctx.analysis.totalExpected, gap: ctx.analysis.totalVariance },
  account: {
    callFrequency: ctx.account.callFrequency,
    callAmount: round2(ctx.account.callAmount),
    balanceDue: ctx.account.balanceDue,
    worksFundBalance: ctx.account.worksFundBalance,
    worksFundTarget: ctx.account.worksFundTarget,
    treasuryAdvance: ctx.account.treasuryAdvance,
  },
});

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const IBAN = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/gi;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE = /(?:\+33[ .]?|\b0)[1-9](?:[ .-]?\d{2}){4}\b/g;

/**
 * Remove what identifies the owner from free text (questions, previous answers): name, e-mail,
 * phone numbers, IBAN, syndic references, street address.
 */
export const makeRedactor = (ctx: Pick<AssistantContext, 'profile' | 'account' | 'coproReference' | 'address'>) => {
  const words = ctx.profile.fullName
    .split(/[\s,.-]+/)
    .filter((w) => w.length >= 3)
    .map(escapeRe);
  const refs = [ctx.account.reference, ctx.coproReference].filter((r): r is string => !!r && r.length >= 3).map(escapeRe);
  const street = ctx.address?.split(',')[0]?.trim();
  return (text: string) => {
    let out = text.replace(IBAN, '[IBAN]').replace(EMAIL, '[e-mail]').replace(PHONE, '[téléphone]');
    if (street && street.length >= 6) out = out.replace(new RegExp(escapeRe(street), 'gi'), '[adresse]');
    if (words.length) out = out.replace(new RegExp(`(?<![\\p{L}\\d])(?:${words.join('|')})(?![\\p{L}\\d])`, 'giu'), '[nom]');
    if (refs.length) out = out.replace(new RegExp(`\\b(?:${refs.join('|')})\\b`, 'g'), '[référence]');
    return out;
  };
};

export const buildLlmRequest = (question: string, ctx: AssistantContext, history: ChatTurn[] = []): LlmRequest => {
  const redact = makeRedactor(ctx);
  return {
    question: redact(question).slice(0, MAX_QUESTION_LENGTH),
    history: history.slice(-MAX_HISTORY).map((t) => ({ role: t.role, content: redact(t.content) })),
    context: buildLlmContext(ctx),
  };
};

/** Put the owner's identity back into a drafted letter (the model only writes the placeholder). */
export const personalise = (content: string, ctx: AssistantContext) => {
  const signature = `${ctx.profile.fullName}${ctx.lots.length ? ', ' + lotsLabel(ctx.lots).toLowerCase() : ''}`;
  return content.split(NAME_PLACEHOLDER).join(signature);
};

/** Raised by the transport when the daily question quota is reached. */
export class AssistantQuotaError extends Error {}

/**
 * LLM engine: sends the anonymised request; on any failure (offline, quota, server error) answers with the
 * local engine and says so, so the user always gets an answer.
 */
export const createLlmAssistant =
  (send: (req: LlmRequest) => Promise<AssistantReply>, fallback: AssistantEngine = localAssistant): AssistantEngine =>
  async (question, ctx, history) => {
    try {
      const reply = await send(buildLlmRequest(question, ctx, history));
      return { content: personalise(reply.content, ctx), isDraft: reply.isDraft };
    } catch (e) {
      const local = await fallback(question, ctx, history);
      const why =
        e instanceof AssistantQuotaError
          ? "Limite quotidienne de l'assistant en ligne atteinte"
          : "L'assistant en ligne est indisponible";
      return { ...local, content: `${local.content}\n\n(${why} : réponse simplifiée calculée sur votre appareil.)` };
    }
  };
