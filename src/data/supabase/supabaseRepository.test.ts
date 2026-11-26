import { createRepository } from '../index';
import { createSeed } from '@/data/seed';
import type { ParsedChargeCall } from '@/domain/import';
import { planImport } from '@/domain/import/apply';
import { emptyCockpit, mapAccount, mapCall, mapDocument, mapIncident, mapLine, mapLot, mapResolution, toImportPayload } from './supabaseRepository';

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
