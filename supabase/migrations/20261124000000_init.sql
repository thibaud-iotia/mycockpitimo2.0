-- Mycockpitimo — initial schema
-- Access model: a user sees a copropriété (and its documents, AG, incidents...) when they own a lot in it.
-- Personal data (lots, owner account, calls, lines, statement, votes, chat, prefs) is restricted to its owner.
-- An owner has ONE account per copro at the syndic (reference, schedule, works fund, statement) and one or
-- more lots (apartment, parking...). A charge call belongs to the account and its lines to a lot.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  locale text not null default 'Français',
  timezone text not null default 'Europe/Paris',
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

-- Create the profile row automatically on sign-up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  insert into public.notification_prefs (user_id) values (new.id);
  return new;
end $$;

-- ---------------------------------------------------------------- copropriétés
create table public.coproprietes (
  id uuid primary key default gen_random_uuid(),
  -- Building reference at the syndic ("03.50071"), learnt from the first imported call.
  reference text not null default '',
  name text not null,
  address text not null default '',
  syndic text not null default '',
  -- First month of the fiscal year ("exercice"): 1 = calendar year, 10 = October -> September.
  -- Fiscal years are identified by the calendar year in which they END (see src/domain/schedule.ts).
  fiscal_start_month smallint not null default 1 check (fiscal_start_month between 1 and 12),
  unpaid_rate numeric(5,4) not null default 0 check (unpaid_rate between 0 and 1),
  budget_executed_rate numeric(5,4) not null default 0 check (budget_executed_rate between 0 and 1),
  benchmark_description text not null default '',
  benchmark_median_m2 numeric(8,2) not null default 0,
  benchmark_min_m2 numeric(8,2) not null default 0,
  benchmark_max_m2 numeric(8,2) not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.lots (
  id uuid primary key default gen_random_uuid(),
  copro_id uuid not null references public.coproprietes (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  number text not null,
  kind text not null default 'Appartement',
  description text not null default '',
  -- Tantièmes généraux.
  shares integer not null check (shares >= 0),
  total_shares integer not null check (total_shares >= shares),
  surface_m2 numeric(8,2) not null default 0,
  created_at timestamptz not null default now()
);
create index lots_owner_idx on public.lots (owner_id);
create index lots_copro_idx on public.lots (copro_id);

create table public.owner_accounts (
  id uuid primary key default gen_random_uuid(),
  copro_id uuid not null references public.coproprietes (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  reference text not null default '',
  call_frequency text not null default 'Trimestrielle' check (call_frequency in ('Mensuelle','Trimestrielle','Semestrielle')),
  call_amount numeric(12,2) not null default 0,
  works_fund_balance numeric(12,2) not null default 0,
  works_fund_target numeric(12,2) not null default 0,
  treasury_advance numeric(12,2) not null default 0,
  -- "Montant à payer" of the latest imported statement (negative = credit in favour of the owner).
  balance_due numeric(12,2),
  balance_due_date date,
  created_at timestamptz not null default now(),
  unique (copro_id, owner_id)
);
create index owner_accounts_owner_idx on public.owner_accounts (owner_id);

-- Membership helper, security definer to avoid recursive RLS evaluation.
create or replace function public.is_copro_member(p_copro uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.lots where copro_id = p_copro and owner_id = auth.uid());
$$;

create or replace function public.owns_account(p_account uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.owner_accounts where id = p_account and owner_id = auth.uid());
$$;

-- ---------------------------------------------------------------- charge calls & lines
create table public.charge_calls (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.owner_accounts (id) on delete cascade,
  label text not null,
  year integer not null,
  due_date date not null,
  amount numeric(12,2) not null,
  paid boolean not null default false,
  is_current boolean not null default false,
  period_start date,
  period_end date,
  imported boolean not null default false,
  created_at timestamptz not null default now()
);
create index charge_calls_account_idx on public.charge_calls (account_id, due_date);

create table public.charge_lines (
  id uuid primary key default gen_random_uuid(),
  call_id uuid not null references public.charge_calls (id) on delete cascade,
  lot_id uuid references public.lots (id) on delete set null,
  fund text not null default 'adf' check (fund in ('adf','alur')),
  position integer not null default 0,
  name text not null,
  shares_num integer not null check (shares_num >= 0),
  shares_den integer not null check (shares_den > 0),
  poste_total numeric(14,2) not null,
  billed numeric(12,2) not null,
  previous_billed numeric(12,2) not null default 0,
  explanation text not null default ''
);
create index charge_lines_call_idx on public.charge_lines (call_id, position);

create table public.annual_totals (
  account_id uuid not null references public.owner_accounts (id) on delete cascade,
  year integer not null,
  amount numeric(12,2) not null,
  primary key (account_id, year)
);

-- Owner's account statement ("relevé de compte"), replaced by each newer import.
create table public.account_entries (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.owner_accounts (id) on delete cascade,
  position integer not null default 0,
  entry_date date not null,
  label text not null,
  debit numeric(12,2) not null default 0,
  credit numeric(12,2) not null default 0,
  -- Id of the app request that wrote the entry (payments): a request replayed from the offline queue is applied once.
  request_id uuid unique
);
create index account_entries_account_idx on public.account_entries (account_id, position);

create table public.budget_items (
  id uuid primary key default gen_random_uuid(),
  copro_id uuid not null references public.coproprietes (id) on delete cascade,
  year integer not null,
  position integer not null default 0,
  label text not null,
  amount numeric(14,2) not null,
  color text not null default 'var(--gray-300)'
);

-- ---------------------------------------------------------------- imports (uploaded calls)
create table public.imports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.owner_accounts (id) on delete cascade,
  file_name text not null,
  size_bytes bigint not null default 0,
  storage_path text not null,
  status text not null default 'pending' check (status in ('pending','analysed','failed')),
  -- What was read from the document (audit / re-processing).
  parsed jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- documents
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  copro_id uuid not null references public.coproprietes (id) on delete cascade,
  name text not null,
  category text not null check (category in ('AG','Contrats','Diagnostics','Règlement','Appels')),
  doc_date date not null,
  size_bytes bigint not null default 0,
  storage_path text
);

-- ---------------------------------------------------------------- assemblée générale
create table public.assemblies (
  id uuid primary key default gen_random_uuid(),
  copro_id uuid not null references public.coproprietes (id) on delete cascade,
  scheduled_at timestamptz not null,
  location text not null default ''
);

create table public.resolutions (
  id uuid primary key default gen_random_uuid(),
  assembly_id uuid not null references public.assemblies (id) on delete cascade,
  position integer not null default 0,
  title text not null,
  subtitle text not null default '',
  explanation text not null default '',
  impact_kind text not null default 'none' check (impact_kind in ('none','budget','works')),
  impact_rate numeric(6,4),
  impact_amount numeric(14,2),
  impact_installments integer
);

create table public.assembly_rsvps (
  assembly_id uuid not null references public.assemblies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  response text not null check (response in ('Présent','Procuration','Absent')),
  primary key (assembly_id, user_id)
);

create table public.votes (
  resolution_id uuid not null references public.resolutions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  choice text not null check (choice in ('Pour','Contre','Abstention')),
  updated_at timestamptz not null default now(),
  primary key (resolution_id, user_id)
);

-- ---------------------------------------------------------------- incidents
create table public.incidents (
  id uuid primary key default gen_random_uuid(),
  copro_id uuid not null references public.coproprietes (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  category text not null check (category in ('Ascenseur','Fuite','Éclairage','Parties communes','Autre')),
  title text not null,
  location text not null default '',
  description text not null default '',
  photo_path text,
  step smallint not null default 0 check (step between 0 and 2),
  linked_line text not null default '',
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- prefs & chat
create table public.notification_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reminders boolean not null default true,
  variance_alerts boolean not null default true,
  ag_reminder boolean not null default false,
  -- A gap of at least this amount (EUR) is significant; 10 % of the expected share also counts (src/domain/charges.ts).
  alert_threshold numeric(8,2) not null default 1 check (alert_threshold > 0)
);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  role text not null check (role in ('user','assistant')),
  content text not null,
  is_draft boolean not null default false,
  created_at timestamptz not null default now()
);
create index chat_messages_user_idx on public.chat_messages (user_id, created_at);

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ================================================================ RLS
alter table public.profiles enable row level security;
alter table public.coproprietes enable row level security;
alter table public.lots enable row level security;
alter table public.owner_accounts enable row level security;
alter table public.account_entries enable row level security;
alter table public.charge_calls enable row level security;
alter table public.charge_lines enable row level security;
alter table public.annual_totals enable row level security;
alter table public.budget_items enable row level security;
alter table public.imports enable row level security;
alter table public.documents enable row level security;
alter table public.assemblies enable row level security;
alter table public.resolutions enable row level security;
alter table public.assembly_rsvps enable row level security;
alter table public.votes enable row level security;
alter table public.incidents enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.chat_messages enable row level security;

create policy "own profile" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());

create policy "members read copro" on public.coproprietes for select using (public.is_copro_member(id) or created_by = auth.uid());
create policy "users create copro" on public.coproprietes for insert with check (created_by = auth.uid());
create policy "creator updates copro" on public.coproprietes for update using (created_by = auth.uid());

create policy "own lots" on public.lots for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "own accounts" on public.owner_accounts for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "own calls" on public.charge_calls for all using (public.owns_account(account_id)) with check (public.owns_account(account_id));
create policy "own lines" on public.charge_lines for all
  using (exists (select 1 from public.charge_calls c where c.id = call_id and public.owns_account(c.account_id)))
  with check (exists (select 1 from public.charge_calls c where c.id = call_id and public.owns_account(c.account_id)));
create policy "own annual totals" on public.annual_totals for all using (public.owns_account(account_id)) with check (public.owns_account(account_id));
create policy "own entries" on public.account_entries for all using (public.owns_account(account_id)) with check (public.owns_account(account_id));
create policy "own imports" on public.imports for all using (public.owns_account(account_id)) with check (public.owns_account(account_id));

create policy "members read budget" on public.budget_items for select using (public.is_copro_member(copro_id));
create policy "members read documents" on public.documents for select using (public.is_copro_member(copro_id));
-- The owner is the only role (decision 26/11/2026): members add and remove the copro's documents.
create policy "members add documents" on public.documents for insert with check (public.is_copro_member(copro_id));
create policy "members remove documents" on public.documents for delete using (public.is_copro_member(copro_id));
create policy "members read assemblies" on public.assemblies for select using (public.is_copro_member(copro_id));
create policy "members read resolutions" on public.resolutions for select
  using (exists (select 1 from public.assemblies a where a.id = assembly_id and public.is_copro_member(a.copro_id)));

create policy "own rsvp" on public.assembly_rsvps for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own votes" on public.votes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "members read incidents" on public.incidents for select using (public.is_copro_member(copro_id));
create policy "members report incidents" on public.incidents for insert
  with check (reporter_id = auth.uid() and public.is_copro_member(copro_id));

create policy "own prefs" on public.notification_prefs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own chat" on public.chat_messages for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ================================================================ Storage
-- Private buckets; objects are stored under "<auth.uid()>/<file>".
insert into storage.buckets (id, name, public) values
  ('charge-calls', 'charge-calls', false),
  ('incident-photos', 'incident-photos', false),
  ('documents', 'documents', false)
on conflict (id) do nothing;

create policy "own uploads read" on storage.objects for select
  using (bucket_id in ('charge-calls','incident-photos') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own uploads write" on storage.objects for insert
  with check (bucket_id in ('charge-calls','incident-photos') and (storage.foldername(name))[1] = auth.uid()::text);
-- Copro documents are stored under "<copro_id>/<file>".
create policy "members read documents files" on storage.objects for select
  using (bucket_id = 'documents' and public.is_copro_member(((storage.foldername(name))[1])::uuid));
create policy "members write documents files" on storage.objects for insert
  with check (bucket_id = 'documents' and public.is_copro_member(((storage.foldername(name))[1])::uuid));
create policy "members delete documents files" on storage.objects for delete
  using (bucket_id = 'documents' and public.is_copro_member(((storage.foldername(name))[1])::uuid));

-- ================================================================ Onboarding RPC
-- Creates the copro, the owner account, the user's first lot and the yearly call schedule in one transaction.
create or replace function public.complete_onboarding(
  p_copro text, p_address text, p_syndic text,
  p_lot text, p_shares integer, p_total_shares integer,
  p_frequency text, p_amount numeric,
  p_reminders boolean, p_variance_alerts boolean,
  p_fiscal_start_month integer default 1
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_copro uuid;
  v_account uuid;
  v_n integer := case p_frequency when 'Mensuelle' then 12 when 'Semestrielle' then 2 else 4 end;
  v_prefix text := case p_frequency when 'Mensuelle' then 'M' when 'Semestrielle' then 'S' else 'T' end;
  v_start integer := coalesce(p_fiscal_start_month, 1);
  -- Current fiscal year (named after its end year) and its first day.
  v_year integer := extract(year from current_date)::integer
                    + case when v_start > 1 and extract(month from current_date) >= v_start then 1 else 0 end;
  v_first date;
  v_due date;
  i integer;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  if v_start not between 1 and 12 then raise exception 'invalid fiscal start month'; end if;
  v_first := make_date(case when v_start = 1 then v_year else v_year - 1 end, v_start, 1);

  -- Always a new copro: joining an existing one must go through an invitation flow (not implemented yet),
  -- otherwise anyone knowing a name + address would gain read access to its documents, AG and incidents.
  insert into coproprietes (name, address, syndic, fiscal_start_month, created_by)
  values (p_copro, p_address, p_syndic, v_start, v_uid) returning id into v_copro;

  insert into owner_accounts (copro_id, owner_id, call_frequency, call_amount)
  values (v_copro, v_uid, p_frequency, p_amount) returning id into v_account;

  insert into lots (copro_id, owner_id, number, shares, total_shares)
  values (v_copro, v_uid, p_lot, p_shares, p_total_shares);

  for i in 0 .. v_n - 1 loop
    v_due := (v_first + make_interval(months => i * (12 / v_n)))::date;
    insert into charge_calls (account_id, label, year, due_date, amount, paid)
    values (v_account, v_prefix || (i + 1) || ' ' || v_year, v_year, v_due, p_amount, v_due < current_date);
  end loop;
  update charge_calls set is_current = true
   where id = (select id from charge_calls where account_id = v_account and not paid order by due_date limit 1);

  insert into notification_prefs (user_id, reminders, variance_alerts) values (v_uid, p_reminders, p_variance_alerts)
  on conflict (user_id) do update set reminders = excluded.reminders, variance_alerts = excluded.variance_alerts;

  update profiles set onboarded = true where id = v_uid;
  return v_account;
end $$;

revoke all on function public.complete_onboarding from public;
grant execute on function public.complete_onboarding to authenticated;

-- ================================================================ Import RPC
-- Saves a charge call read on the device (see src/domain/import). Payload built by toImportPayload():
-- { building:{reference,name,address}, syndic, owner_reference, becomes_current,
--   fiscal:{frequency,start_month,changed}, schedule:[{label,year,due_date,amount,paid}] (empty unless becomes_current),
--   call:{label,year,due_date,amount,period_start,period_end,paid},
--   lots:[{number,kind,description,shares,total_shares,lines:[{name,fund,shares_num,shares_den,poste_total,billed}]}],
--   advances:{treasury,works_fund}, statement:{amount_due,due_date,entries:[{date,label,debit,credit}]}|null }
-- Everything happens in one transaction; ownership is checked explicitly (security definer).
create or replace function public.import_charge_call(p_import uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_acc owner_accounts%rowtype;
  v_copro coproprietes%rowtype;
  v_ref text := coalesce(p_payload #>> '{building,reference}', '');
  v_first boolean;
  v_call jsonb := p_payload -> 'call';
  v_call_id uuid;
  v_prev_call uuid;
  v_current boolean := coalesce((p_payload ->> 'becomes_current')::boolean, true);
  v_lot jsonb;
  v_line jsonb;
  v_lot_id uuid;
  v_lot_ids uuid[] := '{}';
  v_pos integer := 0;
  v_lot_idx integer := 0;
  v_count integer := 0;
  v_prev_label text;
  v_old_prev jsonb;
  v_entry jsonb;
begin
  if v_uid is null then raise exception 'not authenticated'; end if;
  select * into v_acc from owner_accounts where owner_id = v_uid order by created_at limit 1;
  if not found then raise exception 'no owner account'; end if;
  select * into v_copro from coproprietes where id = v_acc.copro_id;
  if not exists (select 1 from imports where id = p_import and account_id = v_acc.id) then raise exception 'import not found'; end if;

  v_first := v_copro.reference = '';
  if not v_first and v_ref <> '' and v_ref <> v_copro.reference then
    raise exception 'other_building' using hint = 'Ce document concerne un autre immeuble.';
  end if;
  if v_first and v_copro.created_by = v_uid then
    update coproprietes set
      reference = v_ref,
      name = coalesce(nullif(p_payload #>> '{building,name}', ''), name),
      address = coalesce(nullif(p_payload #>> '{building,address}', ''), address),
      syndic = coalesce(nullif(p_payload ->> 'syndic', ''), syndic)
    where id = v_copro.id;
  end if;

  -- Lots: upsert by number ("0011" = "11").
  for v_lot in select * from jsonb_array_elements(coalesce(p_payload -> 'lots', '[]')) loop
    select id into v_lot_id from lots
     where owner_id = v_uid and copro_id = v_acc.copro_id
       and upper(regexp_replace(number, '^0+(?=.)', '')) = upper(regexp_replace(v_lot ->> 'number', '^0+(?=.)', ''))
     limit 1;
    if v_lot_id is null then
      insert into lots (copro_id, owner_id, number, kind, description, shares, total_shares)
      values (v_acc.copro_id, v_uid, v_lot ->> 'number', coalesce(v_lot ->> 'kind', 'Lot'), coalesce(v_lot ->> 'description', ''),
              coalesce((v_lot ->> 'shares')::integer, 0), coalesce((v_lot ->> 'total_shares')::integer, 0))
      returning id into v_lot_id;
    else
      update lots set number = v_lot ->> 'number', kind = coalesce(nullif(v_lot ->> 'kind', ''), kind),
        description = coalesce(nullif(v_lot ->> 'description', ''), description),
        shares = coalesce((v_lot ->> 'shares')::integer, shares), total_shares = coalesce((v_lot ->> 'total_shares')::integer, total_shares)
      where id = v_lot_id;
    end if;
    v_lot_ids := v_lot_ids || v_lot_id;
  end loop;
  -- First import: the lot typed at onboarding is replaced by the document's lots.
  if v_first then
    delete from lots where owner_id = v_uid and copro_id = v_acc.copro_id and not (id = any (v_lot_ids));
  end if;

  -- Fiscal calendar learnt from the document. When it differs from the one in place (typically the
  -- calendar-year schedule created at onboarding), the calls not imported yet are dropped and rebuilt.
  if jsonb_typeof(p_payload -> 'fiscal') = 'object' then
    update coproprietes set fiscal_start_month = coalesce((p_payload #>> '{fiscal,start_month}')::smallint, fiscal_start_month)
     where id = v_acc.copro_id and created_by = v_uid;
    update owner_accounts set call_frequency = coalesce(p_payload #>> '{fiscal,frequency}', call_frequency) where id = v_acc.id;
    if coalesce((p_payload #>> '{fiscal,changed}')::boolean, false) then
      delete from charge_calls where account_id = v_acc.id and not imported;
    end if;
  end if;
  -- Schedule of the call's fiscal year (built on the device): adds the missing calls, e.g. a new fiscal year.
  insert into charge_calls (account_id, label, year, due_date, amount, paid)
  select v_acc.id, s ->> 'label', (s ->> 'year')::integer, (s ->> 'due_date')::date, (s ->> 'amount')::numeric,
         coalesce((s ->> 'paid')::boolean, false)
    from jsonb_array_elements(coalesce(p_payload -> 'schedule', '[]')) s
   where not exists (select 1 from charge_calls x where x.account_id = v_acc.id and x.label = s ->> 'label');

  -- Call: matched by schedule label or due date.
  select id into v_call_id from charge_calls
   where account_id = v_acc.id and (label = v_call ->> 'label' or due_date = (v_call ->> 'due_date')::date)
   order by (label = v_call ->> 'label') desc limit 1;
  if v_call_id is null then
    insert into charge_calls (account_id, label, year, due_date, amount, paid)
    values (v_acc.id, v_call ->> 'label', (v_call ->> 'year')::integer, (v_call ->> 'due_date')::date, (v_call ->> 'amount')::numeric,
            coalesce((v_call ->> 'paid')::boolean, false))
    returning id into v_call_id;
  else
    update charge_calls set amount = (v_call ->> 'amount')::numeric, due_date = (v_call ->> 'due_date')::date,
      paid = coalesce((v_call ->> 'paid')::boolean, paid)
    where id = v_call_id;
  end if;
  update charge_calls set imported = true,
    period_start = coalesce((v_call ->> 'period_start')::date, period_start),
    period_end = coalesce((v_call ->> 'period_end')::date, period_end)
  where id = v_call_id;
  if v_current then
    -- Provisions are equal over the fiscal year: later calls not imported yet follow the new amount.
    update charge_calls set amount = (v_call ->> 'amount')::numeric
     where account_id = v_acc.id and not imported and due_date > (v_call ->> 'due_date')::date
       and year = (v_call ->> 'year')::integer;
  end if;

  -- N-1 amounts: same schedule label one year earlier, else the values kept when re-importing the same call.
  v_prev_label := left(v_call ->> 'label', length(v_call ->> 'label') - 4) || ((right(v_call ->> 'label', 4))::integer - 1)::text;
  select id into v_prev_call from charge_calls where account_id = v_acc.id and label = v_prev_label limit 1;
  select coalesce(jsonb_object_agg(upper(regexp_replace(coalesce(l.number, ''), '^0+(?=.)', '')) || '|' || lower(cl.name), cl.previous_billed), '{}')
    into v_old_prev
    from charge_lines cl left join lots l on l.id = cl.lot_id
   where cl.call_id = v_call_id and cl.previous_billed <> 0;
  delete from charge_lines where call_id = v_call_id;

  for v_lot in select * from jsonb_array_elements(coalesce(p_payload -> 'lots', '[]')) loop
    v_lot_idx := v_lot_idx + 1;
    v_lot_id := v_lot_ids[v_lot_idx];
    for v_line in select * from jsonb_array_elements(coalesce(v_lot -> 'lines', '[]')) loop
      v_count := v_count + 1;
      insert into charge_lines (call_id, lot_id, fund, position, name, shares_num, shares_den, poste_total, billed, previous_billed)
      values (v_call_id, v_lot_id, coalesce(v_line ->> 'fund', 'adf'), v_count, v_line ->> 'name',
              (v_line ->> 'shares_num')::integer, (v_line ->> 'shares_den')::integer,
              (v_line ->> 'poste_total')::numeric, (v_line ->> 'billed')::numeric,
              coalesce(
                (select p.billed from charge_lines p where p.call_id = v_prev_call and p.lot_id = v_lot_id and lower(p.name) = lower(v_line ->> 'name') limit 1),
                (v_old_prev ->> (upper(regexp_replace(v_lot ->> 'number', '^0+(?=.)', '')) || '|' || lower(v_line ->> 'name')))::numeric,
                0));
    end loop;
  end loop;

  if v_current then
    update charge_calls set is_current = (id = v_call_id) where account_id = v_acc.id;
    update owner_accounts set
      reference = coalesce(nullif(p_payload ->> 'owner_reference', ''), reference),
      call_amount = (v_call ->> 'amount')::numeric,
      treasury_advance = coalesce((p_payload #>> '{advances,treasury}')::numeric, treasury_advance),
      works_fund_balance = coalesce((p_payload #>> '{advances,works_fund}')::numeric, works_fund_balance)
    where id = v_acc.id;
    if jsonb_typeof(p_payload -> 'statement') = 'object' then
      update owner_accounts set
        balance_due = (p_payload #>> '{statement,amount_due}')::numeric,
        balance_due_date = (p_payload #>> '{statement,due_date}')::date
      where id = v_acc.id;
      delete from account_entries where account_id = v_acc.id;
      v_pos := 0;
      for v_entry in select * from jsonb_array_elements(coalesce(p_payload #> '{statement,entries}', '[]')) loop
        v_pos := v_pos + 1;
        insert into account_entries (account_id, position, entry_date, label, debit, credit)
        values (v_acc.id, v_pos, (v_entry ->> 'date')::date, v_entry ->> 'label',
                coalesce((v_entry ->> 'debit')::numeric, 0), coalesce((v_entry ->> 'credit')::numeric, 0));
      end loop;
    end if;
  end if;

  update imports set status = 'analysed', parsed = p_payload where id = p_import;
  return jsonb_build_object('call_id', v_call_id, 'line_count', v_count);
end $$;

revoke all on function public.import_charge_call from public;
grant execute on function public.import_charge_call to authenticated;

-- ================================================================ Payment RPC
-- First version (no bank connection): marks the selected calls paid and credits the latest statement.
-- Mirrors recordPayment() in src/domain/payment.ts.
-- p_request_id: generated by the app; a payment sent again (answer lost, offline queue) is not counted twice.
create or replace function public.record_payment(p_call_ids uuid[], p_amount numeric, p_request_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_acc owner_accounts%rowtype;
  v_amount numeric := round(p_amount, 2);
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'invalid amount'; end if;
  if p_request_id is not null and exists (select 1 from account_entries where request_id = p_request_id) then return; end if;
  select * into v_acc from owner_accounts where owner_id = auth.uid() order by created_at limit 1;
  if not found then raise exception 'no owner account'; end if;
  update charge_calls set paid = true where account_id = v_acc.id and id = any (coalesce(p_call_ids, '{}'));
  if v_acc.balance_due is not null then
    update owner_accounts set balance_due = balance_due - v_amount where id = v_acc.id;
    insert into account_entries (account_id, position, entry_date, label, debit, credit, request_id)
    values (v_acc.id, coalesce((select max(position) from account_entries where account_id = v_acc.id), 0) + 1,
            current_date, 'Paiement enregistré dans Mycockpitimo', 0, v_amount, p_request_id);
  end if;
end $$;

revoke all on function public.record_payment from public;
grant execute on function public.record_payment to authenticated;

-- ================================================================ Copro data entered by the owner
-- Budget and general assembly are copro-level data: only the user who created the copro may change them
-- (one owner per copro today; see complete_onboarding). Mirrors applyBudget / applyAssembly in src/domain/coproData.ts.
create or replace function public.owned_copro()
returns uuid language sql stable security definer set search_path = public as $$
  select c.id from coproprietes c join owner_accounts a on a.copro_id = c.id
   where a.owner_id = auth.uid() and c.created_by = auth.uid()
   order by a.created_at limit 1;
$$;

create or replace function public.save_budget(
  p_year integer, p_items jsonb, p_unpaid_rate numeric, p_budget_executed_rate numeric, p_works_fund_target numeric
) returns void language plpgsql security definer set search_path = public as $$
declare
  v_copro uuid := public.owned_copro();
  v_item jsonb;
  v_pos integer := 0;
begin
  if v_copro is null then raise exception 'not allowed'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'budget items required'; end if;
  delete from budget_items where copro_id = v_copro and year = p_year;
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_pos := v_pos + 1;
    insert into budget_items (copro_id, year, position, label, amount, color)
    values (v_copro, p_year, v_pos, v_item ->> 'label', (v_item ->> 'amount')::numeric, coalesce(v_item ->> 'color', 'var(--gray-300)'));
  end loop;
  update coproprietes set unpaid_rate = p_unpaid_rate, budget_executed_rate = p_budget_executed_rate where id = v_copro;
  update owner_accounts set works_fund_target = p_works_fund_target where copro_id = v_copro and owner_id = auth.uid();
end $$;

-- p_payload: {id|null, scheduled_at, location, resolutions:[{id|null, title, subtitle, explanation,
--   impact_kind, impact_rate, impact_amount, impact_installments}]} ; null removes the assembly.
-- Resolutions keep their id (and their votes) when they are still in the list.
create or replace function public.save_assembly(p_payload jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_copro uuid := public.owned_copro();
  v_id uuid := nullif(p_payload ->> 'id', '')::uuid;
  v_reso jsonb;
  v_reso_id uuid;
  v_kept uuid[] := '{}';
  v_pos integer := 0;
begin
  if v_copro is null then raise exception 'not allowed'; end if;
  if v_id is not null and not exists (select 1 from assemblies where id = v_id and copro_id = v_copro) then
    raise exception 'assembly not found';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) = 'null' then
    delete from assemblies where copro_id = v_copro and scheduled_at >= now() - interval '1 day';
    return null;
  end if;
  if v_id is null then
    insert into assemblies (copro_id, scheduled_at, location)
    values (v_copro, (p_payload ->> 'scheduled_at')::timestamptz, coalesce(p_payload ->> 'location', '')) returning id into v_id;
  else
    update assemblies set scheduled_at = (p_payload ->> 'scheduled_at')::timestamptz, location = coalesce(p_payload ->> 'location', '') where id = v_id;
  end if;
  for v_reso in select * from jsonb_array_elements(coalesce(p_payload -> 'resolutions', '[]')) loop
    v_pos := v_pos + 1;
    v_reso_id := nullif(v_reso ->> 'id', '')::uuid;
    if v_reso_id is not null and exists (select 1 from resolutions where id = v_reso_id and assembly_id = v_id) then
      update resolutions set position = v_pos, title = v_reso ->> 'title', subtitle = coalesce(v_reso ->> 'subtitle', ''),
        explanation = coalesce(v_reso ->> 'explanation', ''), impact_kind = coalesce(v_reso ->> 'impact_kind', 'none'),
        impact_rate = (v_reso ->> 'impact_rate')::numeric, impact_amount = (v_reso ->> 'impact_amount')::numeric,
        impact_installments = (v_reso ->> 'impact_installments')::integer
      where id = v_reso_id;
    else
      insert into resolutions (assembly_id, position, title, subtitle, explanation, impact_kind, impact_rate, impact_amount, impact_installments)
      values (v_id, v_pos, v_reso ->> 'title', coalesce(v_reso ->> 'subtitle', ''), coalesce(v_reso ->> 'explanation', ''),
              coalesce(v_reso ->> 'impact_kind', 'none'), (v_reso ->> 'impact_rate')::numeric, (v_reso ->> 'impact_amount')::numeric,
              (v_reso ->> 'impact_installments')::integer)
      returning id into v_reso_id;
    end if;
    v_kept := v_kept || v_reso_id;
  end loop;
  delete from resolutions where assembly_id = v_id and not (id = any (v_kept));
  return v_id;
end $$;

revoke all on function public.owned_copro from public;
revoke all on function public.save_budget from public;
revoke all on function public.save_assembly from public;
grant execute on function public.owned_copro to authenticated;
grant execute on function public.save_budget to authenticated;
grant execute on function public.save_assembly to authenticated;
