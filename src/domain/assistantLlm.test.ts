import { createSeed } from '@/data/seed';
import type { AssistantContext } from './assistant';
import { AssistantQuotaError, buildLlmContext, buildLlmRequest, createLlmAssistant, makeRedactor, NAME_PLACEHOLDER, personalise, type LlmRequest } from './assistantLlm';
import { deriveCockpit } from './insights';

const seed = createSeed();
seed.account.statement = [{ date: '2025-10-03', label: 'Virement de MONSIEUR JEAN DUBOIS', debit: 0, credit: 200 }];
const d = deriveCockpit(seed);
const ctx: AssistantContext = {
  profile: seed.profile,
  lots: seed.lots,
  account: seed.account,
  analysis: d.analysis,
  callLabel: 'T4 2026',
  fiscalYearLabel: '2026',
  alertThreshold: 2,
  coproReference: seed.copro.reference,
  address: seed.copro.address,
};

describe('LLM assistant: anonymised context', () => {
  it('sends figures, never the identity of the owner', () => {
    const sent = JSON.stringify(buildLlmContext(ctx));
    for (const secret of ['Jean', 'Dubois', 'DUBOIS', seed.profile.email, seed.account.reference, seed.copro.reference, 'Lilas', 'Lyon', 'Virement', 'porte 101', 'Chèvrefeuilles', 'Foncia'])
      expect(sent).not.toContain(secret);
    const c = buildLlmContext(ctx);
    expect(c.lines).toHaveLength(seed.lines.length);
    expect(c.lines[0]).toMatchObject({ lot: '0101', key: expect.stringMatching(/^\d+\/\d+$/), status: expect.stringMatching(/exact|mineur|significatif/) });
    expect(c.alertThresholdEur).toBe(2);
    expect(c.lots).toEqual([
      { number: '0101', kind: 'Appartement', shares: '114/10000' },
      { number: '0012', kind: 'Parking', shares: '11/10000' },
    ]);
  });

  it('redacts identity from free text', () => {
    const redact = makeRedactor({ ...ctx, profile: { ...ctx.profile, fullName: 'Élodie Dubois-Martin' } });
    expect(redact("Je suis élodie DUBOIS, joignable au 06 12 34 56 78 ou e.d@mail.fr, réf. 00042, 12 rue des Lilas")).toBe(
      'Je suis [nom] [nom], joignable au [téléphone] ou [e-mail], réf. [référence], [adresse]',
    );
    expect(redact('IBAN : FR76 3000 6000 0112 3456 7890 189')).toBe('IBAN : [IBAN]');
    // Words that merely contain the name are kept; amounts and keys are untouched.
    expect(redact('Martinez paie 12,50 € pour 114/10000')).toBe('Martinez paie 12,50 € pour 114/10000');
  });

  it('redacts the question and the history, bounded to the last turns', () => {
    const history = Array.from({ length: 14 }, (_, i) => ({ role: (i % 2 ? 'assistant' : 'user') as 'user' | 'assistant', content: `Cordialement, Jean Dubois ${i}` }));
    const req = buildLlmRequest('Jean Dubois demande : pourquoi ?', ctx, history);
    expect(req.question).toBe('[nom] [nom] demande : pourquoi ?');
    expect(req.history).toHaveLength(10);
    expect(JSON.stringify(req)).not.toMatch(/Jean|Dubois/);
  });

  it('signs drafted letters on the device', () => {
    expect(personalise(`Cordialement,\n${NAME_PLACEHOLDER}`, ctx)).toBe('Cordialement,\nJean Dubois, lots 0101 · 0012');
  });
});

describe('LLM assistant engine', () => {
  it('returns the online answer, personalised', async () => {
    let sent: LlmRequest | undefined;
    const engine = createLlmAssistant(async (req) => {
      sent = req;
      return { content: `Madame, Monsieur,\n…\n${NAME_PLACEHOLDER}`, isDraft: true };
    });
    const reply = await engine('Rédige un courrier', ctx, []);
    expect(reply).toEqual({ content: 'Madame, Monsieur,\n…\nJean Dubois, lots 0101 · 0012', isDraft: true });
    expect(sent!.context.callLabel).toBe('T4 2026');
  });

  it('falls back to the local engine and says why', async () => {
    const offline = createLlmAssistant(async () => {
      throw new Error('network');
    });
    const r1 = await offline('Mon fonds travaux est-il normal ?', ctx);
    expect(r1.content).toMatch(/fonds travaux/i);
    expect(r1.content).toMatch(/assistant en ligne est indisponible/);
    const quota = createLlmAssistant(async () => {
      throw new AssistantQuotaError('429');
    });
    expect((await quota('Pourquoi ?', ctx)).content).toMatch(/Limite quotidienne/);
  });
});
