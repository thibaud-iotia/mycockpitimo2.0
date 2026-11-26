import { createSeed } from '@/data/seed';
import { draftLetter, findLine, greeting, localAssistant, suggestions, type AssistantContext } from './assistant';
import { analyse } from './charges';

const seed = createSeed();
const analysis = analyse(seed.lines, seed.lots);
const ctx: AssistantContext = { profile: seed.profile, lots: seed.lots, account: seed.account, analysis, callLabel: 'T4 2026' };
const ask = (q: string) => localAssistant(q, ctx) as { content: string; isDraft: boolean };
const n = (s: string) => s.replace(/ /g, ' ');

describe('localAssistant', () => {
  it('greets with the analysis summary', () => {
    expect(greeting(ctx)).toBe("Bonjour Jean. J'ai relu votre appel T4 2026 : 8 postes sont exacts, 3 présentent un écart, dont 1 significatif. Que voulez-vous comprendre ?");
  });

  it('finds the line a question is about, accent-insensitively', () => {
    expect(findLine('pourquoi l’ascenseur ?', analysis.lines)?.name).toBe('Ascenseur bât. A');
    expect(findLine('et la PISCINE', analysis.lines)?.name).toBe('Piscine');
    expect(findLine('ascenseur ?', analysis.lines)?.lot?.number).toBe('0012');
    expect(findLine('ascenseur du lot 101 ?', analysis.lines)?.lot?.number).toBe('0101');
    expect(findLine('bonjour', analysis.lines)).toBeUndefined();
  });

  it('explains a significant gap with real figures', () => {
    const r = ask("Pourquoi +1,00 € sur l'ascenseur ?");
    expect(r.isDraft).toBe(false);
    expect(n(r.content)).toContain('(lot 0012)');
    expect(n(r.content)).toContain('5,59 €');
    expect(n(r.content)).toContain('4,59 €');
    expect(n(r.content)).toContain('+22 %');
    expect(r.content).toContain('rédiger un message au syndic');
  });

  it('explains a minor gap without suggesting a complaint', () => {
    expect(ask('Et le portail ?').content).toContain('mineur');
  });

  it('drafts a letter to the syndic about the main alert', () => {
    const r = ask('Rédige un message au syndic');
    expect(r.isDraft).toBe(true);
    expect(r.content).toBe(draftLetter(analysis.alerts[0]!, ctx));
    expect(r.content).toContain('« Ascenseur bât. A » du lot 0012');
    expect(r.content).toContain('Jean Dubois, lots 0101 · 0012');
    expect(r.content).toContain('9/1000');
  });

  it('answers about the works fund', () => {
    const r = ask('Mon fonds travaux est-il normal ?');
    expect(n(r.content)).toContain('conforme');
    expect(n(r.content)).toContain('62 %');
  });

  it('falls back to help text', () => {
    expect(ask('Quel temps fait-il ?').content).toContain('Essayez');
  });

  it('suggests a question about the main alert', () => {
    expect(n(suggestions(analysis)[0]!)).toBe('Pourquoi +1,00 € sur « Ascenseur bât. A » ?');
    expect(suggestions(analyse([]))[0]).toBe('Pourquoi un écart sur mes charges ?');
  });
});
