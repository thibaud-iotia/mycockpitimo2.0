-- Table privileges of the app's users. The initial migration relied on the privileges Supabase used to grant
-- automatically on new tables: projects that no longer do so answer "permission denied" (42501) to every query.
--
-- Starts from nothing so that every project (cloud, local stack) ends up with the same privileges, then grants
-- what the app uses (src/data/supabase/supabaseRepository.ts, supabase/functions/assistant). Rows stay filtered by
-- RLS. All other writes go through the security definer RPCs: in particular nobody inserts a lot directly, which
-- would make them a member of any copro. Nothing for anon: the app reads no table before sign-in.
-- A new table needs its own grants (and RLS) in its migration.

revoke all on all tables in schema public from anon, authenticated;

grant select on all tables in schema public to authenticated;
grant insert, update on public.assembly_rsvps, public.votes, public.notification_prefs, public.imports to authenticated;
grant insert on public.incidents, public.chat_messages to authenticated;
grant insert, delete on public.documents to authenticated;
