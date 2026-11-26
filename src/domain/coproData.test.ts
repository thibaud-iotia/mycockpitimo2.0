import { createSeed } from '@/data/seed';
import {
  applyAssembly,
  applyBudget,
  BUDGET_COLORS,
  emptyResolution,
  guessCategory,
  nameFromFile,
  parseAssemblyForm,
  parseBudgetForm,
  resolutionToForm,
  validateDocument,
} from './coproData';
import { healthScore } from './insights';

const budgetForm = {
  items: [
    { label: 'Charges générales', amount: '70 000' },
    { label: 'Ascenseur', amount: '2 040,50' },
    { label: '', amount: '' },
  ],
  unpaidPct: '4',
  executedPct: '92,5',
  worksFundTarget: '1 500',
};

describe('budget form', () => {
  it('parses French numbers, ignores empty rows and assigns colours', () => {
    const b = parseBudgetForm(2026, budgetForm);
    expect(b).toEqual({
      year: 2026,
      items: [
        { label: 'Charges générales', amount: 70000 },
        { label: 'Ascenseur', amount: 2040.5 },
      ],
      unpaidRate: 0.04,
      budgetExecutedRate: 0.925,
      worksFundTarget: 1500,
    });
    const c = applyBudget(createSeed(), b as Exclude<typeof b, string>);
    expect(c.budgetItems.map((i) => i.color)).toEqual(BUDGET_COLORS.slice(0, 2));
    expect(healthScore(c.copro, c.account).criteria.find((x) => x.key === 'budget')!.score).toBe(93);
    expect(c.account.worksFundTarget).toBe(1500);
  });

  it('rejects incomplete or impossible values', () => {
    expect(parseBudgetForm(2026, { ...budgetForm, items: [] })).toMatch(/au moins un poste/);
    expect(parseBudgetForm(2026, { ...budgetForm, items: [{ label: '', amount: '10' }] })).toMatch(/libellé/);
    expect(parseBudgetForm(2026, { ...budgetForm, items: [{ label: 'X', amount: 'abc' }] })).toMatch(/Montant invalide/);
    expect(parseBudgetForm(2026, { ...budgetForm, items: [{ label: 'X', amount: '0' }] })).toMatch(/nul/);
    expect(parseBudgetForm(2026, { ...budgetForm, unpaidPct: '120' })).toMatch(/Impayés/);
    expect(parseBudgetForm(2026, { ...budgetForm, worksFundTarget: '-5' })).toMatch(/fonds travaux/);
  });
});

describe('general assembly form', () => {
  const resos = [
    { ...emptyResolution(), title: 'Budget 2027', impactKind: 'budget' as const, rate: '3,5' },
    { ...emptyResolution(), title: 'Toiture', impactKind: 'works' as const, amount: '48 000', installments: '4' },
    { ...emptyResolution(), title: 'Divers' },
  ];

  it('builds the assembly with each impact', () => {
    expect(parseAssemblyForm({ date: '2027-03-18', time: '18:30', location: ' Salle ', resolutions: resos })).toEqual({
      scheduledAt: '2027-03-18T18:30:00',
      location: 'Salle',
      resolutions: [
        { title: 'Budget 2027', subtitle: '', explanation: '', impact: { kind: 'budget', rate: 0.035 } },
        { title: 'Toiture', subtitle: '', explanation: '', impact: { kind: 'works', amount: 48000, installments: 4 } },
        { title: 'Divers', subtitle: '', explanation: '', impact: { kind: 'none' } },
      ],
    });
  });

  it('reports the first error', () => {
    expect(parseAssemblyForm({ date: '', time: '', location: 'x', resolutions: [] })).toMatch(/date/);
    expect(parseAssemblyForm({ date: '2027-03-18', time: '', location: '', resolutions: [] })).toMatch(/lieu/);
    expect(parseAssemblyForm({ date: '2027-03-18', time: '', location: 'x', resolutions: [emptyResolution()] })).toMatch(/Résolution 1 : titre/);
    expect(parseAssemblyForm({ date: '2027-03-18', time: '', location: 'x', resolutions: [{ ...resos[1]!, amount: '0' }] })).toMatch(/montant/);
    expect(parseAssemblyForm({ date: '2027-03-18', time: '', location: 'x', resolutions: [{ ...resos[1]!, installments: '40' }] })).toMatch(/entre 1 et 24/);
  });

  it('keeps the votes of resolutions still on the agenda', () => {
    const seed = createSeed();
    seed.assembly!.resolutions[1]!.vote = 'Pour';
    seed.assembly!.rsvp = 'Présent';
    const kept = seed.assembly!.resolutions[1]!;
    const form = { id: seed.assembly!.id, date: '2027-04-01', time: '19:00', location: 'Mairie', resolutions: [resolutionToForm(kept), { ...emptyResolution(), title: 'Nouvelle' }] };
    const input = parseAssemblyForm(form);
    let n = 0;
    const c = applyAssembly(seed, input as Exclude<typeof input, string>, (p) => `${p}-${++n}`);
    expect(c.assembly).toMatchObject({ id: seed.assembly!.id, location: 'Mairie', rsvp: 'Présent', scheduledAt: '2027-04-01T19:00:00' });
    expect(c.assembly!.resolutions.map((r) => [r.id, r.vote])).toEqual([
      [kept.id, 'Pour'],
      ['reso-1', null],
    ]);
    expect(resolutionToForm(kept)).toMatchObject({ impactKind: kept.impact.kind });
    expect(applyAssembly(seed, null, () => 'x').assembly).toBeNull();
  });
});

describe('documents', () => {
  it('derives a name and a category from the file name', () => {
    expect(nameFromFile('PV_AG-2026.pdf')).toBe('PV AG 2026');
    expect(guessCategory('PV_AG-2026.pdf')).toBe('AG');
    expect(guessCategory('Reglement de copropriete.PDF')).toBe('Règlement');
    expect(guessCategory('DPE collectif.pdf')).toBe('Diagnostics');
    expect(guessCategory('appel de fonds T3.pdf')).toBe('Appels');
    expect(guessCategory('contrat entretien.pdf')).toBe('Contrats');
  });

  it('accepts PDF files up to 20 MB only', () => {
    const meta = { name: 'PV', category: 'AG' as const, date: '2026-03-12' };
    expect(validateDocument(null, meta)).toMatch(/Choisissez/);
    expect(validateDocument({ name: 'photo.jpg', type: 'image/jpeg', size: 10 }, meta)).toMatch(/PDF/);
    expect(validateDocument({ name: 'gros.pdf', type: 'application/pdf', size: 21 * 1024 * 1024 }, meta)).toMatch(/volumineux/);
    expect(validateDocument({ name: 'pv.pdf', type: '', size: 10 }, { ...meta, name: ' ' })).toMatch(/nom/);
    expect(validateDocument({ name: 'pv.pdf', type: '', size: 10 }, meta)).toBe('');
  });
});
