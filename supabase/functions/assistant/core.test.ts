// @vitest-environment node
import type Anthropic from '@anthropic-ai/sdk';
import { askClaude, buildMessages, MODEL, parseRequest, RefusalError, RequestError, scrub } from './core';

const context = { callLabel: 'T4 2026', lines: [{ name: 'Eau froide', billed: 12.5, expected: 11.9, gap: 0.6 }] };

/** Minimal stand-in for the SDK client: records the request, returns a canned message. */
const fakeClient = (message: Record<string, unknown>) => {
  const calls: Record<string, unknown>[] = [];
  const client = {
    beta: {
      messages: {
        create: async (params: Record<string, unknown>) => {
          calls.push(params);
          return { content: [], stop_reason: 'end_turn', stop_details: null, ...message };
        },
      },
    },
  } as unknown as Anthropic;
  return { client, calls };
};

describe('assistant function core', () => {
  it('validates and bounds the request', () => {
    expect(() => parseRequest(null)).toThrow(RequestError);
    expect(() => parseRequest({ question: ' ', context })).toThrow(/Question manquante/);
    expect(() => parseRequest({ question: 'x'.repeat(1001), context })).toThrow(/trop longue/);
    expect(() => parseRequest({ question: 'ok', context: [] })).toThrow(/Contexte/);
    expect(() => parseRequest({ question: 'ok', context, history: [{ role: 'system', content: 'x' }] })).toThrow(/Historique/);
    const history = Array.from({ length: 14 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` }));
    const r = parseRequest({ question: '  Pourquoi ?  ', context, history });
    expect(r.question).toBe('Pourquoi ?');
    expect(r.history).toHaveLength(10);
    expect(r.history[0]!.content).toBe('m4');
  });

  it('scrubs bank details, e-mails and phone numbers', () => {
    expect(scrub('IBAN FR76 3000 6000 0112 3456 7890 189, a.b@x.fr, 06 12 34 56 78')).toBe('IBAN [IBAN], [e-mail], [téléphone]');
    expect(scrub('Eau froide : 12,50 € pour 114/10000')).toBe('Eau froide : 12,50 € pour 114/10000');
  });

  it('puts the data in the last user turn and starts with a user turn', () => {
    const msgs = buildMessages({ question: 'Et le parking ?', context, history: [{ role: 'assistant', content: 'Bonjour' }, { role: 'user', content: 'Q1' }, { role: 'assistant', content: 'R1' }] });
    expect(msgs.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(msgs.at(-1)!.content).toMatch(/^<donnees>\n\{"callLabel":"T4 2026".*<\/donnees>\n\nEt le parking \?$/s);
  });

  it('calls Claude Opus 5.5 with structured output and refusal fallbacks', async () => {
    const { client, calls } = fakeClient({ content: [{ type: 'text', text: '{"content":"Écart d\'arrondi.","isDraft":false}' }] });
    expect(await askClaude(client, parseRequest({ question: 'Pourquoi ?', context }))).toEqual({ content: "Écart d'arrondi.", isDraft: false });
    expect(calls[0]).toMatchObject({
      model: MODEL,
      fallbacks: 'default',
      betas: ['server-side-fallback-2026-07-01'],
      output_config: { effort: 'medium', format: { type: 'json_schema' } },
    });
    expect(calls[0]).not.toHaveProperty('thinking');
    expect(MODEL).toBe('claude-opus-5-5');
  });

  it('reports refusals, truncation and malformed answers', async () => {
    const req = parseRequest({ question: 'Q', context });
    await expect(askClaude(fakeClient({ stop_reason: 'refusal', stop_details: { explanation: 'non' } }).client, req)).rejects.toThrow(RefusalError);
    await expect(askClaude(fakeClient({ stop_reason: 'max_tokens' }).client, req)).rejects.toThrow(/tronquée/);
    await expect(askClaude(fakeClient({ content: [{ type: 'text', text: '{"content":"","isDraft":true}' }] }).client, req)).rejects.toThrow(/vide/);
  });
});
