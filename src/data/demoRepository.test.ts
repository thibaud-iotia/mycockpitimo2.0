import type { ParsedChargeCall } from '@/domain/import';
import { DemoRepository } from './demoRepository';
import { AuthError } from './repository';
import { memoryStore } from './storage';

/** A small T4 2026 call for the demo copro (same building, same lots). */
const parsedT4: ParsedChargeCall = {
  format: 'timci',
  syndic: { name: 'GESTION DEMO SYNDIC', manager: '' },
  building: { reference: '01.23456', name: 'RESIDENCE LES CHEVREFEUILLES', address: '' },
  owner: { reference: '00042', name: 'DUBOIS Jean' },
  issueDate: '2026-11-15',
  callLabel: '4ème provision',
  periodStart: '2026-10-01',
  periodEnd: '2026-12-31',
  fiscal: { frequency: 'Trimestrielle', startMonth: 1 },
  lots: [
    { number: '0101', kind: 'Appartement', description: '', total: 199.5, lines: [{ rawName: 'CHARGES GENERALES', name: 'Charges générales', posteTotal: 17500, sharesNum: 114, sharesDen: 10000, billed: 199.5, fund: 'adf' }] },
    { number: '0012', kind: 'Parking', description: '', total: 5.59, lines: [{ rawName: 'ASCENSEUR BAT A', name: 'Ascenseur bât. A', posteTotal: 510, sharesNum: 9, sharesDen: 1000, billed: 5.59, fund: 'adf' }] },
  ],
  totals: { adf: 205.09, alur: null, total: 205.09 },
  advances: { treasury: null, worksFund: null },
  statement: { entries: [], totalDebit: null, totalCredit: null, amountDue: 205.09, dueDate: '2026-12-01' },
  checks: [],
};

const make = () => new DemoRepository({ store: memoryStore(), tickMs: 1, now: () => new Date('2026-11-24T10:00:00Z') });

describe('DemoRepository', () => {
  it('signs in with any valid credentials and notifies listeners', async () => {
    const repo = make();
    const seen: unknown[] = [];
    repo.onAuthChange((s) => seen.push(s));
    expect(await repo.getSession()).toBeNull();
    await repo.signIn('jean.dubois@example.com', 'motdepasse');
    expect(await repo.getSession()).toEqual({ userId: 'demo-user', email: 'jean.dubois@example.com' });
    await repo.signOut();
    expect(await repo.getSession()).toBeNull();
    expect(seen).toHaveLength(2);
  });

  it('validates credentials', async () => {
    const repo = make();
    await expect(repo.signIn('nope', 'motdepasse')).rejects.toBeInstanceOf(AuthError);
    await expect(repo.signIn('a@b.fr', '123')).rejects.toThrow('6 caractères');
  });

  it('serves the demo dataset (two lots, one call, the account statement)', async () => {
    const c = await make().getCockpit();
    expect(c.onboarded).toBe(true);
    expect(c.copro.name).toBe('Résidence Les Chèvrefeuilles');
    expect(c.lines).toHaveLength(11);
    expect(c.lots.map((l) => l.number)).toEqual(['0101', '0012']);
    expect(c.account.statement).toHaveLength(11);
  });

  it('creates a fresh, not-onboarded account on sign-up, then onboards it', async () => {
    const repo = make();
    await repo.signUp('marie.curie@example.com', 'secret12', { fullName: 'Marie Curie' });
    let c = await repo.getCockpit();
    expect(c.onboarded).toBe(false);
    expect(c.profile.fullName).toBe('Marie Curie');

    await repo.completeOnboarding({
      copro: 'Le Clos',
      address: '1 rue Haute, Paris',
      syndic: '',
      lot: 'B12',
      shares: 50,
      totalShares: 1000,
      callFrequency: 'Semestrielle',
      callAmount: 600,
      reminders: false,
      varianceAlerts: true,
      fiscalStartMonth: 1,
    });
    c = await repo.getCockpit();
    expect(c.onboarded).toBe(true);
    expect(c.copro.name).toBe('Le Clos');
    expect(c.lots).toEqual([expect.objectContaining({ number: 'B12', shares: 50, totalShares: 1000 })]);
    expect(c.copro.reference).toBe('');
    expect(c.lines).toEqual([]);
    expect(c.account.balanceDue).toBeNull();
    expect(c.calls.map((x) => x.label)).toEqual(['S1 2026', 'S2 2026']);
    expect(c.calls.every((x) => x.paid)).toBe(true);
    expect(c.prefs.reminders).toBe(false);
  });

  it('saves a parsed call with progress, records the import and keeps the history', async () => {
    const repo = make();
    const progress: number[] = [];
    const file = new File(['%PDF'], 'appel_T4.pdf', { type: 'application/pdf' });
    const r = await repo.importChargeCall(file, parsedT4, (p) => progress.push(p));
    expect(progress[0]).toBe(10);
    expect(progress[progress.length - 1]).toBe(100);
    expect(r).toMatchObject({ lineCount: 2, bigCount: 1 });
    const c = await repo.getCockpit();
    expect(c.imports[0]?.fileName).toBe('appel_T4.pdf');
    expect(c.lines.map((l) => [l.name, l.lotId, l.previousBilled])).toEqual([
      ['Charges générales', 'lot-0101', 193.8],
      ['Ascenseur bât. A', 'lot-0012', 4.5],
    ]);
    expect(c.account.balanceDue).toBe(205.09);
    expect((await repo.exportUserData()) as { history: object }).toHaveProperty('history');
  });

  it('persists RSVP, votes, prefs, incidents and chat', async () => {
    const repo = make();
    await repo.setRsvp('ag-2027', 'Procuration');
    await repo.setVote('r3', 'Contre');
    await repo.updatePrefs({ reminders: false, varianceAlerts: false, agReminder: true, alertThreshold: 2 });
    await repo.createIncident({ category: 'Ascenseur', location: '', description: 'Bruit anormal', photo: null });
    await repo.appendChat([{ role: 'user', content: 'Bonjour', isDraft: false }]);
    const c = await repo.getCockpit();
    expect(c.assembly?.rsvp).toBe('Procuration');
    expect(c.assembly?.resolutions.find((r) => r.id === 'r3')?.vote).toBe('Contre');
    expect(c.prefs).toEqual({ reminders: false, varianceAlerts: false, agReminder: true, alertThreshold: 2 });
    expect(c.incidents[0]).toMatchObject({ title: 'Ascenseur : Bruit anormal', location: 'Parties communes', step: 0, linkedLine: 'Ascenseur bât. A' });
    expect(c.chat).toHaveLength(1);
  });

  it('recovers from corrupted storage', async () => {
    const store = memoryStore();
    store.set('mci_demo_data_v1', '{oops');
    const c = await new DemoRepository({ store }).getCockpit();
    expect(c.lines).toHaveLength(11);
    expect(c.lots.map((l) => l.number)).toEqual(['0101', '0012']);
    expect(c.account.statement).toHaveLength(11);
  });

  it('exports user data', async () => {
    const e = (await make().exportUserData()) as { mode: string; data: { profile: { email: string } } };
    expect(e.mode).toBe('demo');
    expect(e.data.profile.email).toBe('jean.dubois@example.com');
  });

  it('stores imported documents on the device and removes them', async () => {
    const repo = make();
    const file = new File([new Uint8Array([37, 80, 68, 70])], 'pv.pdf', { type: 'application/pdf' });
    const doc = await repo.addDocument(file, { name: 'PV AG 2026', category: 'AG', date: '2026-12-01' });
    const c = await repo.getCockpit();
    expect(c.documents[0]).toMatchObject({ id: doc.id, name: 'PV AG 2026', sizeBytes: 4 });
    const blob = await repo.getDocumentFile(doc);
    expect(blob).toBeInstanceOf(Blob);
    expect((blob as Blob).size).toBe(4);
    expect(await repo.getDocumentFile(c.documents.find((d) => d.id === 'd1')!)).toBeNull();
    await repo.setDocumentOffline(doc, true);
    expect((await repo.getCockpit()).documents[0]).toMatchObject({ id: doc.id, offline: true });
    await repo.deleteDocument(doc.id);
    expect((await repo.getCockpit()).documents.some((d) => d.id === doc.id)).toBe(false);
    expect(await repo.getDocumentFile(doc)).toBeNull();
  });

  it('saves the budget and the general assembly', async () => {
    const repo = make();
    await repo.saveBudget({ year: 2026, items: [{ label: 'Charges', amount: 1000 }], unpaidRate: 0.1, budgetExecutedRate: 0.5, worksFundTarget: 800 });
    let c = await repo.getCockpit();
    expect(c.budgetItems).toHaveLength(1);
    expect(c.copro.unpaidRate).toBe(0.1);
    await repo.saveAssembly({ scheduledAt: '2027-05-01T18:00:00', location: 'Mairie', resolutions: [{ title: 'Toit', subtitle: '', explanation: '', impact: { kind: 'none' } }] });
    c = await repo.getCockpit();
    expect(c.assembly).toMatchObject({ location: 'Mairie', resolutions: [{ title: 'Toit', vote: null }] });
    await repo.saveAssembly(null);
    expect((await repo.getCockpit()).assembly).toBeNull();
  });
});
