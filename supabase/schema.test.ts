// @vitest-environment node
// Runs the real migrations on PGlite (Postgres in WASM), with stubs for what Supabase provides, then acts as the
// app's users: role `authenticated` + their id, so that both table privileges and RLS apply.
import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const DIR = 'supabase/migrations/';
const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

const STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  grant usage on schema auth to anon, authenticated;
`;

/** `autoGrants`: the privileges Supabase used to give on every new table (older projects, local stack). */
async function migrated(autoGrants: boolean) {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(STUBS);
  if (autoGrants) await db.exec('alter default privileges in schema public grant all on tables to anon, authenticated;');
  for (const f of readdirSync(DIR).filter((x) => x.endsWith('.sql')).sort()) await db.exec(readFileSync(DIR + f, 'utf8'));
  await db.exec(`insert into auth.users (id, email) values ('${ALICE}', 'alice@example.com'), ('${BOB}', 'bob@example.com');`);
  return db;
}

describe.each([
  ['project without automatic privileges', false],
  ['project with automatic privileges', true],
])('Supabase schema, %s', (_name, autoGrants) => {
  let db: PGlite;
  let copro: string;
  beforeAll(async () => {
    db = await migrated(autoGrants);
    await as(ALICE, `select public.complete_onboarding('Les Tilleuls', '1 rue X', 'Syndic', '0101', 100, 10000, 'Trimestrielle', 300, true, true)`);
    copro = (await as<{ id: string }>(ALICE, 'select id from coproprietes'))[0]!.id;
  }, 60_000);
  afterAll(() => db.close());

  async function as<T = Record<string, unknown>>(uid: string | null, sql: string): Promise<T[]> {
    await db.exec(`select set_config('test.uid', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
    try {
      return (await db.query<T>(sql)).rows;
    } finally {
      await db.exec('reset role;');
    }
  }

  it('grants exactly what the app uses, on tables protected by RLS', async () => {
    const { rows } = await db.query<{ t: string; rls: boolean; granted: string; anon: string }>(`
      select c.relname as t, c.relrowsecurity as rls,
        (select coalesce(string_agg(p, ',' order by p), '') from unnest(array['delete','insert','select','truncate','update']) p where has_table_privilege('authenticated', c.oid, p)) as granted,
        (select coalesce(string_agg(p, ','), '') from unnest(array['delete','insert','select','truncate','update']) p where has_table_privilege('anon', c.oid, p)) as anon
      from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'`);
    expect(rows).toHaveLength(18);
    expect(rows.filter((r) => !r.rls || r.anon)).toEqual([]);
    const writable = Object.fromEntries(rows.filter((r) => r.granted !== 'select').map((r) => [r.t, r.granted]));
    expect(writable).toEqual({
      assembly_rsvps: 'insert,select,update',
      votes: 'insert,select,update',
      notification_prefs: 'insert,select,update',
      imports: 'insert,select,update',
      incidents: 'insert,select',
      chat_messages: 'insert,select',
      documents: 'delete,insert,select',
    });
  });

  it('lets a new user read their profile and onboard', async () => {
    expect(await as(ALICE, 'select email, onboarded from profiles')).toEqual([{ email: 'alice@example.com', onboarded: true }]);
    expect(await as(BOB, 'select email, onboarded from profiles')).toEqual([{ email: 'bob@example.com', onboarded: false }]);
    expect(await as(ALICE, 'select id from charge_calls')).toHaveLength(4);
  });

  it('copies the name given at sign-up to the profile', async () => {
    const id = '33333333-3333-4333-8333-333333333333';
    await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${id}', 'carla@example.com', '{"full_name":"Carla Dupont"}')`);
    expect(await as(id, 'select full_name, email from profiles')).toEqual([{ full_name: 'Carla Dupont', email: 'carla@example.com' }]);
  });

  it('lets a user change their own name, nothing else of their profile', async () => {
    await as(BOB, `update profiles set full_name = 'Bob Martin' where id = '${BOB}'`);
    await as(BOB, `update profiles set full_name = 'Pirate' where id = '${ALICE}'`); // hidden by RLS: no row updated
    expect(await as(BOB, 'select full_name from profiles')).toEqual([{ full_name: 'Bob Martin' }]);
    expect(await as(ALICE, 'select full_name from profiles')).toEqual([{ full_name: '' }]);
    await expect(as(BOB, `update profiles set email = 'x@y.fr' where id = '${BOB}'`)).rejects.toThrow('permission denied');
    await expect(as(BOB, `update profiles set onboarded = true where id = '${BOB}'`)).rejects.toThrow('permission denied');
    await expect(as(BOB, `update profiles set full_name = repeat('a', 81) where id = '${BOB}'`)).rejects.toThrow('profiles_full_name_length');
  });

  it('lets a user do the direct writes of the app', async () => {
    const account = (await as<{ id: string }>(ALICE, 'select id from owner_accounts'))[0]!.id;
    await as(ALICE, `insert into notification_prefs (user_id, ag_reminder) values ('${ALICE}', true) on conflict (user_id) do update set user_id = excluded.user_id, ag_reminder = excluded.ag_reminder`);
    await as(ALICE, `insert into chat_messages (user_id, role, content) values ('${ALICE}', 'user', 'Bonjour')`);
    await as(ALICE, `insert into incidents (copro_id, reporter_id, category, title) values ('${copro}', '${ALICE}', 'Fuite', 'Fuite cave')`);
    const imp = await as<{ id: string }>(ALICE, `insert into imports (account_id, file_name, storage_path) values ('${account}', 'a.pdf', 'p') returning id`);
    await as(ALICE, `update imports set status = 'failed' where id = '${imp[0]!.id}'`);
    const doc = await as<{ id: string }>(ALICE, `insert into documents (copro_id, name, category, doc_date) values ('${copro}', 'PV', 'AG', '2026-03-12') returning id`);
    expect(await as(ALICE, `delete from documents where id = '${doc[0]!.id}' returning id`)).toHaveLength(1);
    expect(await as(ALICE, 'select ag_reminder from notification_prefs')).toEqual([{ ag_reminder: true }]);
    expect(await as(ALICE, 'select status from imports')).toEqual([{ status: 'failed' }]);

    await as(ALICE, `select public.save_assembly('{"scheduled_at":"2030-03-12T18:00:00Z","resolutions":[{"title":"Budget"}]}'::jsonb)`);
    const { id: ag } = (await as<{ id: string }>(ALICE, 'select id from assemblies'))[0]!;
    const { id: reso } = (await as<{ id: string }>(ALICE, 'select id from resolutions'))[0]!;
    for (const [answer, choice] of [['Présent', 'Pour'], ['Absent', 'Contre']]) {
      await as(ALICE, `insert into assembly_rsvps (assembly_id, user_id, response) values ('${ag}', '${ALICE}', '${answer}') on conflict (assembly_id, user_id) do update set assembly_id = excluded.assembly_id, user_id = excluded.user_id, response = excluded.response`);
      await as(ALICE, `insert into votes (resolution_id, user_id, choice) values ('${reso}', '${ALICE}', '${choice}') on conflict (resolution_id, user_id) do update set resolution_id = excluded.resolution_id, user_id = excluded.user_id, choice = excluded.choice`);
    }
    expect(await as(ALICE, 'select response from assembly_rsvps')).toEqual([{ response: 'Absent' }]);
    expect(await as(ALICE, 'select choice from votes')).toEqual([{ choice: 'Contre' }]);
  });

  it('hides the data of a user from the others and from visitors', async () => {
    for (const t of ['coproprietes', 'lots', 'owner_accounts', 'charge_calls', 'imports', 'incidents', 'chat_messages', 'assemblies', 'votes']) {
      expect(await as(ALICE, `select * from ${t}`), t).not.toEqual([]);
      expect(await as(BOB, `select * from ${t}`), t).toEqual([]);
      await expect(as(null, `select * from ${t}`), t).rejects.toThrow('permission denied');
    }
    await expect(as(BOB, `insert into incidents (copro_id, reporter_id, category, title) values ('${copro}', '${BOB}', 'Fuite', 'x')`)).rejects.toThrow('row-level security');
  });

  it('does not let a user join a copro or change their accounts directly', async () => {
    await expect(as(BOB, `insert into lots (copro_id, owner_id, number, shares, total_shares) values ('${copro}', '${BOB}', '1', 1, 10)`)).rejects.toThrow('permission denied');
    await expect(as(ALICE, 'update owner_accounts set balance_due = 0')).rejects.toThrow('permission denied');
    await expect(as(null, `select public.complete_onboarding('a', 'b', 'c', '1', 1, 10, 'Mensuelle', 1, true, true)`)).rejects.toThrow('permission denied');
  });
});
