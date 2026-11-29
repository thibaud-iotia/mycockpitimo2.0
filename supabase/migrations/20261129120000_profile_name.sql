-- Users change their own name from the Profile screen (the row is theirs alone: "own profile" policy).
-- Column grant: the e-mail address (copied from auth.users) and `onboarded` stay read-only.

-- Same limit as MAX_FULL_NAME in src/domain/profile.ts.
alter table public.profiles add constraint profiles_full_name_length check (char_length(full_name) <= 80);

grant update (full_name) on public.profiles to authenticated;
