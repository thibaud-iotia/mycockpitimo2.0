import { createClient } from '@supabase/supabase-js';
import { DemoRepository } from './demoRepository';
import type { Repository } from './repository';
import { SupabaseRepository } from './supabase/supabaseRepository';

export type { Repository, Session, ImportResult } from './repository';

/** Picks the backend from build-time env: Supabase when configured, otherwise the local demo. */
export const createRepository = (env: ImportMetaEnv = import.meta.env): Repository => {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_ANON_KEY;
  if (env.VITE_FORCE_DEMO === 'true' || !url || !key) return new DemoRepository();
  return new SupabaseRepository(createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }));
};
