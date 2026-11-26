import type { Analysis, AnalysedLine } from './charges';
import { eur, pctInt, signedEur, eurRound } from './format';
import { lotsLabel, worksFundRatio } from './insights';
import type { Lot, OwnerAccount, Profile } from './types';

/**
 * Local, deterministic assistant. It answers from the user's own analysis (no network, no LLM).
 * The `AssistantEngine` signature is what a server-side LLM implementation (Supabase Edge Function) must honour,
 * so the UI does not change when it is plugged in.
 */
export interface AssistantContext {
  profile: Profile;
  lots: Lot[];
  account: OwnerAccount;
  analysis: Analysis;
  callLabel: string;
  /** "2026" or "2025/2026". */
  fiscalYearLabel?: string;
  /** € alert threshold chosen by the user. */
  alertThreshold?: number;
  /** Known only to redact them from what is sent to an LLM (see assistantLlm.ts). */
  coproReference?: string;
  address?: string;
}

/** A previous message of the conversation. */
export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantReply {
  content: string;
  isDraft: boolean;
}

/** Local engine (below) or LLM engine (assistantLlm.ts): same signature, the UI does not change. */
export type AssistantEngine = (question: string, ctx: AssistantContext, history?: ChatTurn[]) => Promise<AssistantReply> | AssistantReply;

const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/**
 * Find the charge line a question is about, by matching significant words of the line name.
 * The same item exists on several lots (apartment, parking): a lot number in the question narrows the search,
 * otherwise the line with the largest gap wins (that is what people ask about).
 */
export const findLine = (question: string, lines: AnalysedLine[]): AnalysedLine | undefined => {
  const q = normalise(question);
  const lotMatch = /\blot\s+0*(\w+)/.exec(q);
  const pool = lotMatch ? lines.filter((l) => l.lot && l.lot.number.replace(/^0+(?=.)/, '').toLowerCase() === lotMatch[1]) : [];
  let best: { line: AnalysedLine; score: number } | undefined;
  for (const line of pool.length ? pool : lines) {
    const words = normalise(line.name)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3);
    const score = words.filter((w) => q.includes(w)).length;
    if (score === 0) continue;
    if (!best || score > best.score || (score === best.score && Math.abs(line.variance) > Math.abs(best.line.variance))) best = { line, score };
  }
  return best?.line;
};

export const greeting = (ctx: AssistantContext): string => {
  const { counts } = ctx.analysis;
  const gaps = counts.minor + counts.big;
  const first = ctx.profile.fullName.split(' ')[0];
  return (
    `Bonjour ${first}. J'ai relu votre appel ${ctx.callLabel} : ${counts.exact} poste${counts.exact > 1 ? 's sont exacts' : ' est exact'}, ` +
    `${gaps} présente${gaps > 1 ? 'nt' : ''} un écart, dont ${counts.big} significatif${counts.big > 1 ? 's' : ''}. Que voulez-vous comprendre ?`
  );
};

export const explainLine = (l: AnalysedLine): string => {
  const name = l.lot ? `${l.name} » (lot ${l.lot.number})` : `${l.name} »`;
  if (l.kind === 'exact')
    return `« ${name} : ${eur(l.billed)} facturés pour ${eur(l.expected)} attendus (${l.sharesLabel}). ${l.variance === 0 ? 'Calcul exact au centime près.' : 'Écart d’arrondi sans conséquence.'}`;
  const base =
    `Votre quote-part « ${name} est de ${eur(l.billed)}, alors que ${l.sharesLabel} donne ${eur(l.expected)}. ` +
    `L'écart de ${signedEur(l.variance)} (${pctInt(l.varianceRate, true)}) `;
  if (l.kind === 'big')
    return base + `vient probablement d'un arrondi sur la clé de répartition. Je peux rédiger un message au syndic.`;
  return base + `est mineur, cohérent avec un arrondi de facturation. Rien à contester pour l'instant.`;
};

export const draftLetter = (l: AnalysedLine, ctx: AssistantContext): string =>
  `Madame, Monsieur,\n\nJe constate sur l'appel de charges ${ctx.callLabel} un écart de ${signedEur(l.variance)} sur le poste « ${l.name} »${l.lot && ctx.lots.length > 1 ? ` du lot ${l.lot.number}` : ''} ` +
  `(${l.sharesLabel} : ${eur(l.billed)} facturés pour ${eur(l.expected)} attendus). ` +
  `Pourriez-vous me transmettre le détail de la clé de répartition appliquée ?\n\nCordialement,\n${ctx.profile.fullName}${ctx.lots.length ? ', ' + lotsLabel(ctx.lots).toLowerCase() : ''}`;

export const localAssistant: AssistantEngine = (question, ctx) => {
  const q = normalise(question);
  const target = findLine(question, ctx.analysis.lines) ?? ctx.analysis.alerts[0];

  if (/(syndic|redige|message|courrier|lettre)/.test(q)) {
    if (!target) return { content: "Aucun écart significatif à signaler au syndic sur cet appel.", isDraft: false };
    return { content: draftLetter(target, ctx), isDraft: true };
  }
  if (/(fonds|travaux|alur)/.test(q)) {
    const fund = ctx.analysis.lines.filter((l) => l.fund === 'alur' || /fonds/i.test(l.name));
    const billed = fund.reduce((s, l) => s + l.billed, 0);
    const expected = fund.reduce((s, l) => s + l.expected, 0);
    const ok = fund.every((l) => l.kind === 'exact');
    const status = fund.length ? `Votre cotisation au fonds travaux ALUR est de ${eur(billed)} pour ${eur(expected)} attendus : ${ok ? 'conforme' : 'à vérifier'}. ` : '';
    return { content: `${status}Cumulé : ${eurRound(ctx.account.worksFundBalance)}, soit ${pctInt(worksFundRatio(ctx.account))} de l'objectif légal.`, isDraft: false };
  }
  const named = findLine(question, ctx.analysis.lines);
  if (named) return { content: explainLine(named), isDraft: false };
  if (/(ecart|pourquoi|explique)/.test(q) && target) return { content: explainLine(target), isDraft: false };
  return {
    content: 'Je peux expliquer un poste, rédiger un message au syndic ou comparer avec l\'an dernier. Essayez l\'une des suggestions ci-dessous.',
    isDraft: false,
  };
};

export const suggestions = (analysis: Analysis): string[] => {
  const top = analysis.alerts[0];
  return [
    top ? `Pourquoi ${signedEur(top.variance)} sur « ${top.name} » ?` : 'Pourquoi un écart sur mes charges ?',
    'Rédige un message au syndic',
    'Mon fonds travaux est-il normal ?',
  ];
};
