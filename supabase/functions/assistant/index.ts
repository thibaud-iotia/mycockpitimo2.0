// Supabase Edge Function (Deno): the cockpit assistant, answered by Claude.
//
// POST { question, history, context } with the user's JWT (supabase.functions.invoke('assistant')).
//   200 { content, isDraft } | 400 invalid body | 401 not signed in | 422 declined | 429 daily quota | 502 upstream error
//
// Secrets (supabase secrets set ...): ANTHROPIC_API_KEY (required), ASSISTANT_DAILY_LIMIT (optional, default 30).
// The key never reaches the client. The body carries anonymised figures only (see src/domain/assistantLlm.ts).
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { askClaude, parseRequest, RefusalError, RequestError } from './core.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const anthropic = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
const DAILY_LIMIT = Number(Deno.env.get('ASSISTANT_DAILY_LIMIT') ?? 30);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);

  const auth = req.headers.get('Authorization');
  if (!auth) return json({ error: 'Non connecté.' }, 401);
  // User-scoped client: RLS applies to every query below.
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data: userData, error: authError } = await sb.auth.getUser();
  if (authError || !userData.user) return json({ error: 'Non connecté.' }, 401);

  let body;
  try {
    body = parseRequest(await req.json());
  } catch (e) {
    return json({ error: e instanceof RequestError ? e.message : 'Corps de requête invalide.' }, 400);
  }

  // Daily quota: questions already saved by the app in the last 24 hours (chat_messages, own rows only).
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count, error: countError } = await sb.from('chat_messages').select('id', { count: 'exact', head: true }).eq('role', 'user').gte('created_at', since);
  if (countError) return json({ error: 'Quota indisponible.' }, 502);
  if ((count ?? 0) >= DAILY_LIMIT) return json({ error: 'Limite quotidienne atteinte.', code: 'quota' }, 429);

  try {
    return json(await askClaude(anthropic, body));
  } catch (e) {
    if (e instanceof RefusalError) return json({ error: 'Question refusée par le modèle.', code: 'refusal' }, 422);
    console.error('assistant upstream error', e instanceof Error ? e.message : e);
    return json({ error: 'Assistant indisponible.' }, 502);
  }
});
