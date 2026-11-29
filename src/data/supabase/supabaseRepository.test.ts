import type { SupabaseClient } from '@supabase/supabase-js';
import { LINK_EXPIRED, LINK_UNVERIFIED, type AuthCallback } from '../authCallback';
import { memoryBlobStore } from '../blobStore';
import { createRepository } from '../index';
import { OfflineFiles } from '../offlineFiles';
import { SNAPSHOT_KEY } from '../snapshot';
import { memoryStore } from '../storage';

const readText = (b: Blob) =>
  new Promise<string>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.readAsText(b);
  });
import { createSeed } from '@/data/seed';
import type { ParsedChargeCall } from '@/domain/import';
import { planImport } from '@/domain/import/apply';
import { emptyCockpit, RECOVERY_KEY, SupabaseRepository, mapAccount, mapCall, mapDocument, mapIncident, mapLine, mapLot, mapResolution, toImportPayload } from './supabaseRepository';

describe('Supabase row mappers', () => {
  it('maps numeric columns returned as strings by PostgREST', () => {
    expect(mapCall({ id: 'c', label: 'T4 2026', year: 2026, due_date: '2026-12-01', amount: '346.62', paid: false })).toEqual({
      id: 'c',
      label: 'T4 2026',
      year: 2026,
      dueDate: '2026-12-01',
      amount: 346.62,
      paid: false,
    });
    expect(mapLine({ id: 'l', lot_id: 'lot', fund: 'alur', name: 'Piscine', shares_num: 11, shares_den: 2422, poste_total: '625.31', billed: '3.00', previous_billed: null, explanation: null })).toEqual({
      id: 'l',
      lotId: 'lot',
      fund: 'alur',
      name: 'Piscine',
      sharesNum: 11,
      sharesDen: 2422,
      posteTotal: 625.31,
      billed: 3,
      previousBilled: 0,
      explanation: '',
    });
  });

  it('maps lots, the owner account and its statement', () => {
    expect(mapLot({ id: 'a', number: '0011', kind: 'Parking', description: null, shares: 11, total_shares: 10000, surface_m2: null })).toEqual({
      id: 'a',
      number: '0011',
      kind: 'Parking',
      description: '',
      shares: 11,
      totalShares: 10000,
      surfaceM2: 0,
    });
    const acc = mapAccount(
      { reference: '00135', call_frequency: 'Trimestrielle', call_amount: '345.56', works_fund_balance: '356.37', works_fund_target: '0', treasury_advance: '314.35', balance_due: '397.78', balance_due_date: '2026-04-01' },
      [{ entry_date: '2025-10-03', label: 'Virement', debit: '0', credit: '200.00' }],
    );
    expect(acc).toMatchObject({ callAmount: 345.56, balanceDue: 397.78, treasuryAdvance: 314.35, statement: [{ date: '2025-10-03', label: 'Virement', debit: 0, credit: 200 }] });
    expect(mapAccount({ call_frequency: 'Mensuelle', balance_due: null }, []).balanceDue).toBeNull();
  });

  it('builds the import RPC payload', () => {
    const parsed: ParsedChargeCall = {
      format: 'timci',
      syndic: { name: 'SYNDIC', manager: '' },
      building: { reference: '01.23456', name: 'RESIDENCE', address: '' },
      owner: { reference: '00042', name: '' },
      issueDate: null,
      callLabel: '4ème provision',
      periodStart: '2026-10-01',
      periodEnd: '2026-12-31',
      fiscal: { frequency: 'Trimestrielle', startMonth: null },
      lots: [{ number: '0012', kind: 'Parking', description: '', total: 19.25, lines: [{ rawName: 'CHARGES GENERALES', name: 'Charges générales', posteTotal: 17500, sharesNum: 11, sharesDen: 10000, billed: 19.25, fund: 'adf' }] }],
      totals: { adf: 19.25, alur: 0, total: 19.25 },
      advances: { treasury: 320, worksFund: null },
      statement: null,
      checks: [],
    };
    const payload = toImportPayload(parsed, planImport(createSeed(), parsed));
    expect(payload).toMatchObject({
      becomes_current: true,
      fiscal: { frequency: 'Trimestrielle', start_month: 1, changed: false },
      call: { label: 'T4 2026', year: 2026, due_date: '2026-10-01', amount: 19.25, paid: null },
      lots: [{ number: '0012', shares: 11, total_shares: 10000, lines: [{ name: 'Charges générales', shares_num: 11, shares_den: 10000, poste_total: 17500, billed: 19.25 }] }],
      advances: { treasury: 320, works_fund: null },
      statement: null,
    });
  });

  it('maps resolution impacts and the user vote', () => {
    const votes = [{ resolution_id: 'r2', choice: 'Pour' }];
    expect(mapResolution({ id: 'r1', title: 'A', impact_kind: 'none' }, votes)).toMatchObject({ impact: { kind: 'none' }, vote: null });
    expect(mapResolution({ id: 'r2', title: 'B', impact_kind: 'budget', impact_rate: '0.0320' }, votes)).toMatchObject({ impact: { kind: 'budget', rate: 0.032 }, vote: 'Pour' });
    expect(mapResolution({ id: 'r3', title: 'C', impact_kind: 'works', impact_amount: '82000', impact_installments: 8 }, votes).impact).toEqual({
      kind: 'works',
      amount: 82000,
      installments: 8,
    });
  });

  it('maps incidents and documents', () => {
    expect(mapIncident({ id: 'i', title: 'T', category: 'Fuite', created_at: 'x', step: 2, photo_path: 'a/b.jpg' })).toMatchObject({ step: 2, hasPhoto: true, linkedLine: '' });
    expect(mapDocument({ id: 'd', name: 'PV', category: 'AG', doc_date: '2026-03-12', size_bytes: '1200000' })).toMatchObject({ sizeBytes: 1_200_000, date: '2026-03-12' });
  });

  it('builds an empty snapshot for accounts without onboarding', () => {
    const c = emptyCockpit({ id: 'u', fullName: 'A', email: 'a@b.fr', locale: 'Français', timezone: 'Europe/Paris' }, { reminders: true, varianceAlerts: true, agReminder: false, alertThreshold: 1 });
    expect(c.onboarded).toBe(false);
    expect(c.lines).toEqual([]);
  });
});

describe('createRepository', () => {
  it('falls back to the demo repository without Supabase keys', () => {
    expect(createRepository({} as ImportMetaEnv).mode).toBe('demo');
    expect(createRepository({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'k', VITE_FORCE_DEMO: 'true' } as ImportMetaEnv).mode).toBe('demo');
  });
  it('uses Supabase when configured', () => {
    expect(createRepository({ VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' } as ImportMetaEnv).mode).toBe('supabase');
  });
});

// Minimal stand-in for the Supabase client: just the calls the offline features make, with a network switch.
const fakeSupabase = () => {
  const net = { up: true };
  const down = { data: null, error: { message: 'TypeError: Failed to fetch' } };
  const ok = (data: unknown = null) => ({ data, error: null });
  const sent: [string, unknown][] = [];
  const refuse = new Map<string, { message: string; code?: string }>();
  const reply = (what: string, payload: unknown, data: unknown = null) => {
    if (!net.up) return down;
    const err = refuse.get(what);
    if (err) return { data: null, error: err };
    sent.push([what, payload]);
    return ok(data);
  };
  const signOut = vi.fn(async () => ({ error: null }));
  const download = vi.fn(async (_path: string) => (net.up ? ok(new Blob(['%PDF-1.4 pv'])) : down));
  const row = async () => (net.up ? ok({ storage_path: 'copro/1_pv.pdf', copro_id: 'copro' }) : down);
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }), signOut },
    rpc: async (fn: string, args: unknown) => reply(`rpc:${fn}`, args),
    from: (table: string) => ({
      select: () => ({ eq: () => ({ single: row, maybeSingle: row, limit: () => ({ single: row }), order: () => ({ limit: () => ({ single: row }) }) }) }),
      upsert: async (v: unknown) => reply(`upsert:${table}`, v),
      insert: async (v: unknown) => reply(`insert:${table}`, v),
      update: (v: unknown) => ({ eq: async (_k: string, id: string) => reply(`update:${table}`, { id, v }) }),
      delete: () => ({ eq: async (_k: string, id: string) => reply(`delete:${table}`, id) }),
    }),
    storage: {
      from: () => ({
        download,
        upload: async (path: string) => reply('storage:upload', path),
        remove: async (paths: string[]) => reply('storage:remove', paths),
        createSignedUrl: async () => ok({ signedUrl: 'https://signed/pv' }),
      }),
    },
  };
  return { client: client as unknown as SupabaseClient, net, sent, refuse, signOut, download };
};

const offlineRepo = () => {
  const kv = memoryStore();
  const offline = new OfflineFiles(kv, memoryBlobStore(), 'k');
  const sb = fakeSupabase();
  const repo = new SupabaseRepository(sb.client, { kv, offline });
  return { kv, offline, sb, repo };
};

describe('Supabase offline documents', () => {
  const doc = { id: 'd1', name: 'PV', category: 'AG' as const, date: '2026-03-12', sizeBytes: 11 };

  it('downloads a copy, opens it without network and wipes it at sign-out', async () => {
    const { kv, offline, sb, repo } = offlineRepo();
    expect(await repo.getDocumentFile(doc)).toBe('https://signed/pv');

    await repo.setDocumentOffline(doc, true);
    expect(sb.download).toHaveBeenCalledWith('copro/1_pv.pdf');
    sb.net.up = false;
    const file = await repo.getDocumentFile(doc);
    expect(file).toBeInstanceOf(Blob);
    expect(await readText(file as Blob)).toBe('%PDF-1.4 pv');
    expect((file as Blob).type).toBe('application/pdf');

    kv.set(SNAPSHOT_KEY, '{}');
    await repo.signOut();
    expect(sb.signOut).toHaveBeenCalled();
    expect(kv.get(SNAPSHOT_KEY)).toBeNull();
    expect(offline.ids().size).toBe(0);
  });

  it('reports a failed download and keeps nothing', async () => {
    const { offline, sb, repo } = offlineRepo();
    sb.net.up = false;
    await expect(repo.setDocumentOffline(doc, true)).rejects.toThrow('Connexion nécessaire pour télécharger le document.');
    expect(offline.ids().size).toBe(0);
  });

  it('opens the app on the copy kept on the device when offline', async () => {
    const { kv, offline, sb, repo } = offlineRepo();
    const seed = createSeed();
    kv.set(SNAPSHOT_KEY, JSON.stringify({ uid: 'u1', at: '2026-11-25T18:00:00.000Z', cockpit: seed }));
    await offline.keep(seed.documents[0]!.id, new Blob(['x']));
    sb.net.up = false;
    const c = await repo.getCockpit();
    expect(c.offlineSince).toBe('2026-11-25T18:00:00.000Z');
    expect(c.documents.filter((d) => d.offline).map((d) => d.id)).toEqual([seed.documents[0]!.id]);
  });
});

describe('Supabase offline queue', () => {
  const offlineWithSnapshot = () => {
    const r = offlineRepo();
    r.kv.set(SNAPSHOT_KEY, JSON.stringify({ uid: 'u1', at: '2026-11-25T18:00:00.000Z', cockpit: createSeed() }));
    r.sb.net.up = false;
    return r;
  };

  it('keeps offline changes, shows them, then sends them in order once', async () => {
    const { sb, repo } = offlineWithSnapshot();
    const seed = createSeed();
    const due = seed.calls.find((x) => !x.paid)!;
    await repo.recordPayment({ callIds: [due.id], amount: 100 });
    await repo.setVote(seed.assembly!.resolutions[0]!.id, 'Contre');

    const off = await repo.getCockpit();
    expect(off.pendingChanges).toBe(2);
    expect(off.calls.find((x) => x.id === due.id)!.paid).toBe(true);
    expect(off.account.balanceDue).toBeCloseTo(seed.account.balanceDue! - 100);
    expect(off.assembly!.resolutions[0]!.vote).toBe('Contre');
    expect(sb.sent).toEqual([]);

    // Back online: the next change sends the queue first, in order, then itself.
    sb.net.up = true;
    await repo.updatePrefs({ ...seed.prefs, agReminder: true });
    expect(sb.sent.map(([what]) => what)).toEqual(['rpc:record_payment', 'upsert:votes', 'upsert:notification_prefs']);
    const payment = sb.sent[0]![1] as { p_request_id: string; p_amount: number };
    expect(payment.p_amount).toBe(100);
    expect(payment.p_request_id).toMatch(/^[0-9a-f-]{36}$/);

    vi.spyOn(repo as unknown as { loadCockpit: () => Promise<unknown> }, 'loadCockpit').mockResolvedValue(createSeed());
    const on = await repo.getCockpit();
    expect(on.pendingChanges).toBeUndefined();
    expect(sb.sent).toHaveLength(3);
  });

  it('saves the name, later when there is no network', async () => {
    const { sb, repo } = offlineWithSnapshot();
    await repo.updateProfile({ fullName: 'Marie Curie' });
    const off = await repo.getCockpit();
    expect(off.pendingChanges).toBe(1);
    expect(off.profile.fullName).toBe('Marie Curie');
    sb.net.up = true;
    vi.spyOn(repo as unknown as { loadCockpit: () => Promise<unknown> }, 'loadCockpit').mockResolvedValue(createSeed());
    await repo.getCockpit();
    expect(sb.sent).toEqual([['update:profiles', { id: 'u1', v: { full_name: 'Marie Curie' } }]]);

    sb.refuse.set('update:profiles', { message: 'permission denied for table profiles', code: '42501' });
    await expect(repo.updateProfile({ fullName: 'X' })).rejects.toThrow('permission denied');
  });

  it('reports a change the server refuses and drops it', async () => {
    const { sb, repo } = offlineWithSnapshot();
    await repo.saveBudget({ year: 2026, items: [{ label: 'Charges', amount: 1000 }], unpaidRate: 0, budgetExecutedRate: 0, worksFundTarget: 0 });
    await repo.setRsvp(createSeed().assembly!.id, 'Présent');
    sb.net.up = true;
    sb.refuse.set('rpc:save_budget', { message: 'not allowed' });
    vi.spyOn(repo as unknown as { loadCockpit: () => Promise<unknown> }, 'loadCockpit').mockResolvedValue(createSeed());

    const c = await repo.getCockpit();
    expect(c.syncErrors).toEqual(['Budget de la copropriété : not allowed']);
    expect(c.pendingChanges).toBeUndefined();
    expect(sb.sent.map(([what]) => what)).toEqual(['upsert:assembly_rsvps']);
    await repo.clearSyncErrors();
    expect((await repo.getCockpit()).syncErrors).toBeUndefined();
  });

  it('treats rows already inserted as sent (answer lost on the way back)', async () => {
    const { sb, repo } = offlineWithSnapshot();
    await repo.appendChat([
      { role: 'user', content: 'Question', isDraft: false },
      { role: 'assistant', content: 'Réponse', isDraft: false },
    ]);
    await repo.createIncident({ category: 'Fuite', location: 'Cave', description: 'Eau', photo: null });
    const off = await repo.getCockpit();
    expect(off.chat.slice(-2).map((m) => m.content)).toEqual(['Question', 'Réponse']);
    expect(off.incidents[0]).toMatchObject({ category: 'Fuite', location: 'Cave' });

    sb.net.up = true;
    sb.refuse.set('insert:chat_messages', { message: 'duplicate key value violates unique constraint', code: '23505' });
    vi.spyOn(repo as unknown as { loadCockpit: () => Promise<unknown> }, 'loadCockpit').mockResolvedValue(createSeed());
    const c = await repo.getCockpit();
    expect(c.syncErrors).toBeUndefined();
    expect(c.pendingChanges).toBeUndefined();
    const incident = sb.sent.find(([what]) => what === 'insert:incidents')![1] as { id: string };
    expect(incident.id).toBe(off.incidents[0]!.id);
  });

  it('needs the connection for files and forgets the queue at sign-out', async () => {
    const { kv, sb, repo } = offlineWithSnapshot();
    const photo = new File(['x'], 'fuite.jpg', { type: 'image/jpeg' });
    await expect(repo.createIncident({ category: 'Fuite', location: '', description: '', photo })).rejects.toThrow('Connexion nécessaire pour envoyer une photo.');
    await expect(repo.addDocument(new File(['%PDF'], 'pv.pdf'), { name: 'PV', category: 'AG', date: '2026-01-01' })).rejects.toThrow('Connexion nécessaire');

    await repo.deleteDocument('d1');
    expect((await repo.getCockpit()).documents.some((d) => d.id === 'd1')).toBe(false);
    await repo.signOut();
    expect(kv.get('mci_pending_ops')).toBeNull();
    expect(sb.sent).toEqual([]);
  });
});

describe('Supabase password recovery', () => {
  const user = { id: 'u1', email: 'a@b.fr' };
  const setup = (callback: AuthCallback | null, { initError = null as { message: string } | null, signedIn = true } = {}) => {
    const kv = memoryStore();
    const emit: { fn: (event: string, s: unknown) => void } = { fn: () => {} };
    const auth = {
      initialize: vi.fn(async () => ({ error: initError })),
      getSession: async () => ({ data: { session: signedIn ? { user } : null } }),
      onAuthStateChange: (fn: (event: string, s: unknown) => void) => {
        emit.fn = fn;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      updateUser: vi.fn(async (_: unknown): Promise<{ error: { code?: string; message: string } | null }> => ({ error: null })),
      signInWithPassword: vi.fn(async (_: unknown): Promise<{ data: { user: unknown }; error: { code?: string; name?: string; message: string } | null }> => ({ data: { user }, error: null })),
      signUp: vi.fn(async (_: unknown) => ({ data: { user, session: {} }, error: null })),
      resetPasswordForEmail: vi.fn(async () => ({ error: null })),
      signOut: async () => ({ error: null }),
    };
    const offline = new OfflineFiles(kv, memoryBlobStore(), 'k');
    return { kv, auth, emit, repo: new SupabaseRepository({ auth } as unknown as SupabaseClient, { kv, offline, callback }) };
  };
  const recovery: AuthCallback = { kind: 'session', type: 'recovery' };

  it('marks the session until a new password is saved, then tells the app', async () => {
    const { kv, auth, emit, repo } = setup(recovery);
    const seen: unknown[] = [];
    repo.onAuthChange((x) => seen.push(x));
    // Event fired before getSession() was ever called: must not let the app open meanwhile.
    emit.fn('INITIAL_SESSION', { user });
    await vi.waitFor(() => expect(seen).toEqual([{ userId: 'u1', email: 'a@b.fr', recovery: true }]));
    expect(await repo.getSession()).toMatchObject({ recovery: true });
    expect(auth.initialize).toHaveBeenCalledTimes(1);

    await expect(repo.updatePassword('abc')).rejects.toThrow('au moins 6 caractères');
    auth.updateUser.mockResolvedValueOnce({ error: { code: 'same_password', message: 'x' } });
    await expect(repo.updatePassword('ancien')).rejects.toThrow("différent de l'ancien");
    expect(kv.get(RECOVERY_KEY)).toBe('u1');

    await repo.updatePassword('nouveau');
    expect(auth.updateUser).toHaveBeenLastCalledWith({ password: 'nouveau' });
    expect(seen.at(-1)).toEqual({ userId: 'u1', email: 'a@b.fr' });
    expect(kv.get(RECOVERY_KEY)).toBeNull();
  });

  it('changes the password from the app once the current one is checked', async () => {
    const { auth, repo } = setup(null);
    await expect(repo.changePassword('ancien', 'abc')).rejects.toThrow('au moins 6 caractères');
    expect(auth.signInWithPassword).not.toHaveBeenCalled();

    const refuse = (error: { code?: string; name?: string; message: string }) => auth.signInWithPassword.mockResolvedValueOnce({ data: { user: null }, error });
    refuse({ code: 'invalid_credentials', message: 'Invalid login credentials' });
    await expect(repo.changePassword('faux', 'nouveau')).rejects.toThrow('Mot de passe actuel incorrect.');
    refuse({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' });
    await expect(repo.changePassword('ancien', 'nouveau')).rejects.toThrow('vérifiez votre réseau');
    expect(auth.updateUser).not.toHaveBeenCalled();

    auth.updateUser.mockResolvedValueOnce({ error: { code: 'same_password', message: 'x' } });
    await expect(repo.changePassword('ancien', 'ancien')).rejects.toThrow("différent de l'ancien");
    await repo.changePassword('ancien', 'nouveau');
    expect(auth.signInWithPassword).toHaveBeenLastCalledWith({ email: 'a@b.fr', password: 'ancien' });
    expect(auth.updateUser).toHaveBeenLastCalledWith({ password: 'nouveau', current_password: 'ancien' });
  });

  it('sends the name with the sign-up, for the profile created by the database', async () => {
    const { auth, repo } = setup(null);
    await repo.signUp('a@b.fr', 'secret', { fullName: 'Marie Curie' });
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'a@b.fr',
      password: 'secret',
      options: { emailRedirectTo: window.location.origin + '/', data: { full_name: 'Marie Curie' } },
    });
  });

  it('needs a session to change the password from the app', async () => {
    const { repo } = setup(null, { signedIn: false });
    await expect(repo.changePassword('ancien', 'nouveau')).rejects.toThrow('Session expirée');
  });

  it('is limited to the user of the link and ends at sign-in and sign-out', async () => {
    const { kv, repo } = setup(null);
    kv.set(RECOVERY_KEY, 'someone-else');
    expect(await repo.getSession()).toEqual({ userId: 'u1', email: 'a@b.fr' });
    kv.set(RECOVERY_KEY, 'u1');
    expect(await repo.signIn('a@b.fr', 'secret')).toEqual({ userId: 'u1', email: 'a@b.fr' });
    kv.set(RECOVERY_KEY, 'u1');
    await repo.signOut();
    expect(kv.get(RECOVERY_KEY)).toBeNull();
  });

  it('asks nothing after an e-mail confirmation link', async () => {
    const { repo } = setup({ kind: 'session', type: 'signup' });
    expect(await repo.getSession()).toEqual({ userId: 'u1', email: 'a@b.fr' });
  });

  it('never mistakes an existing session for the one of a link that failed', async () => {
    const { repo } = setup(recovery, { initError: { message: 'invalid JWT' } });
    expect(await repo.getSession()).toEqual({ userId: 'u1', email: 'a@b.fr' });
    expect(await repo.getLinkError()).toBe(LINK_UNVERIFIED);
  });

  it('explains an expired link until a new one is asked for', async () => {
    const { auth, repo } = setup({ kind: 'error', code: 'otp_expired' }, { signedIn: false });
    expect(await repo.getLinkError()).toBe(LINK_EXPIRED);
    await repo.resetPassword('a@b.fr');
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.fr', { redirectTo: window.location.origin + '/' });
    expect(await repo.getLinkError()).toBeNull();
  });
});
