// Supabase Edge Function (Deno) — RESERVED for the server-side fallback reader (photos, scans, unknown layouts).
// STATUS: stub (501).
//
// Text PDFs from known syndic software (TIMCI today) are read ON THE DEVICE (src/domain/import) and saved with the
// `import_charge_call` RPC: no document content leaves the device. This function will handle what the local
// parser cannot (OCR / LLM). The API key stays server-side, and it must return the same `ParsedChargeCall`
// shape so the review screen and the RPC are reused unchanged.
// Contract: POST { importId } with the user's JWT -> 200 ParsedChargeCall | 422 unreadable.
import { createClient } from 'jsr:@supabase/supabase-js@2';

Deno.serve(async (req) => {
  const auth = req.headers.get('Authorization');
  if (!auth) return new Response('Unauthorized', { status: 401 });
  const { importId } = await req.json().catch(() => ({}));
  if (!importId) return new Response('importId required', { status: 400 });

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  // RLS: only the owner of the import's account can read it.
  const { data: imp, error } = await sb.from('imports').select('id, storage_path').eq('id', importId).single();
  if (error || !imp) return new Response('Import not found', { status: 404 });

  // TODO: download imp.storage_path from the "charge-calls" bucket, extract the call (OCR / LLM), return a ParsedChargeCall.
  return new Response(JSON.stringify({ status: 'pending', message: 'Server-side reading not implemented yet' }), {
    status: 501,
    headers: { 'Content-Type': 'application/json' },
  });
});
