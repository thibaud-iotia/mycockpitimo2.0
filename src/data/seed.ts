import type { Cockpit } from '@/domain/types';

/**
 * Demo dataset: a fictitious copro laid out like a real TIMCI "appel de fonds" (one apartment + one parking,
 * one distribution key per expense item, building-level amounts per quarter, ALUR works fund kept apart).
 * Figures are invented but consistent: every "attendu" is recomputed from `posteTotal` and the keys
 * (see charges.test.ts). The e2e fixture PDF (e2e/fixtures/appel-timci-demo.pdf) describes the same copro.
 */
export const DEMO_EMAIL = 'jean.dubois@example.com';
export const DEMO_PASSWORD = 'motdepasse';

const A = 'lot-0101';
const P = 'lot-0012';

export const createSeed = (): Cockpit => ({
  onboarded: true,
  profile: { id: 'demo-user', fullName: 'Jean Dubois', email: DEMO_EMAIL, locale: 'Français', timezone: 'Europe/Paris' },
  copro: {
    id: 'copro-1',
    reference: '01.23456',
    name: 'Résidence Les Chèvrefeuilles',
    address: '12 rue des Lilas, 69003 Lyon',
    syndic: 'Foncia Lyon',
    fiscalStartMonth: 1,
    unpaidRate: 0.04,
    budgetExecutedRate: 0.92,
    benchmark: {
      description: 'Immeubles de 50 à 150 lots avec ascenseur et piscine, en Rhône-Alpes. Données anonymisées.',
      medianPerM2: 22.1,
      minPerM2: 12,
      maxPerM2: 33,
    },
  },
  lots: [
    { id: A, number: '0101', kind: 'Appartement', description: 'Bât. A · 1er étage · porte 101', shares: 114, totalShares: 10000, surfaceM2: 57 },
    { id: P, number: '0012', kind: 'Parking', description: 'Bât. A · sous-sol · place 12', shares: 11, totalShares: 10000, surfaceM2: 0 },
  ],
  account: {
    reference: '00042',
    callFrequency: 'Trimestrielle',
    callAmount: 354.57,
    worksFundBalance: 1240,
    worksFundTarget: 2000,
    treasuryAdvance: 320,
    balanceDue: 354.57,
    balanceDueDate: '2026-12-01',
    statement: [
      { date: '2026-01-01', label: 'Fonds travaux ALUR (5 % du budget)', debit: 16.25, credit: 0 },
      { date: '2026-01-01', label: '1re provision T1 2026', debit: 338.32, credit: 0 },
      { date: '2026-01-06', label: 'Virement de M. Jean Dubois', debit: 0, credit: 354.57 },
      { date: '2026-04-01', label: 'Fonds travaux ALUR (5 % du budget)', debit: 16.25, credit: 0 },
      { date: '2026-04-01', label: '2e provision T2 2026', debit: 338.32, credit: 0 },
      { date: '2026-04-03', label: 'Virement de M. Jean Dubois', debit: 0, credit: 354.57 },
      { date: '2026-07-01', label: 'Fonds travaux ALUR (5 % du budget)', debit: 16.25, credit: 0 },
      { date: '2026-07-01', label: '3e provision T3 2026', debit: 338.32, credit: 0 },
      { date: '2026-07-04', label: 'Virement de M. Jean Dubois', debit: 0, credit: 354.57 },
      { date: '2026-11-15', label: 'Fonds travaux ALUR (5 % du budget)', debit: 16.25, credit: 0 },
      { date: '2026-11-15', label: '4e provision T4 2026', debit: 338.32, credit: 0 },
    ],
  },
  calls: [
    { id: 'call-2026-1', label: 'T1 2026', year: 2026, dueDate: '2026-01-01', amount: 354.57, paid: true },
    { id: 'call-2026-2', label: 'T2 2026', year: 2026, dueDate: '2026-04-01', amount: 354.57, paid: true },
    { id: 'call-2026-3', label: 'T3 2026', year: 2026, dueDate: '2026-07-01', amount: 354.57, paid: true },
    { id: 'call-2026-4', label: 'T4 2026', year: 2026, dueDate: '2026-12-01', amount: 354.57, paid: false, periodStart: '2026-10-01', periodEnd: '2026-12-31', imported: true },
  ],
  previousYearCalls: [338.2, 338.2, 342.55, 342.55],
  currentCallId: 'call-2026-4',
  // Explanations left empty are generated from the variance (see explainVariance).
  lines: [
    { id: 'l1', lotId: A, fund: 'adf', name: 'Charges générales', sharesNum: 114, sharesDen: 10000, posteTotal: 17500, billed: 199.5, previousBilled: 193.8, explanation: '' },
    { id: 'l2', lotId: A, fund: 'adf', name: 'Bâtiment A (Chèvrefeuille)', sharesNum: 114, sharesDen: 2422, posteTotal: 690, billed: 32.47, previousBilled: 31.3, explanation: '' },
    { id: 'l3', lotId: A, fund: 'adf', name: 'Piscine', sharesNum: 3, sharesDen: 218, posteTotal: 1960, billed: 26.97, previousBilled: 26.1, explanation: '' },
    { id: 'l4', lotId: A, fund: 'adf', name: 'Ascenseur bât. A', sharesNum: 61, sharesDen: 1000, posteTotal: 510, billed: 31.11, previousBilled: 30.5, explanation: '' },
    { id: 'l5', lotId: A, fund: 'alur', name: 'Fonds travaux ALUR', sharesNum: 114, sharesDen: 10000, posteTotal: 1300, billed: 14.82, previousBilled: 14.3, explanation: '' },
    { id: 'l6', lotId: P, fund: 'adf', name: 'Charges générales', sharesNum: 11, sharesDen: 10000, posteTotal: 17500, billed: 19.25, previousBilled: 18.7, explanation: '' },
    { id: 'l7', lotId: P, fund: 'adf', name: 'Bâtiment A (Chèvrefeuille)', sharesNum: 11, sharesDen: 2422, posteTotal: 690, billed: 3.13, previousBilled: 3.02, explanation: '' },
    { id: 'l8', lotId: P, fund: 'adf', name: 'Portail commun', sharesNum: 1, sharesDen: 98, posteTotal: 725, billed: 7.7, previousBilled: 7.25, explanation: '' },
    { id: 'l9', lotId: P, fund: 'adf', name: 'Porte de garage bât. A', sharesNum: 1, sharesDen: 15, posteTotal: 180, billed: 12.6, previousBilled: 11.7, explanation: '' },
    { id: 'l10', lotId: P, fund: 'adf', name: 'Ascenseur bât. A', sharesNum: 9, sharesDen: 1000, posteTotal: 510, billed: 5.59, previousBilled: 4.5,
      explanation: 'Votre quote-part dépasse le calcul de 22 %. Un arrondi appliqué sur la clé « ascenseur » est la cause la plus probable. Demandez le détail de répartition au syndic.' },
    { id: 'l11', lotId: P, fund: 'alur', name: 'Fonds travaux ALUR', sharesNum: 11, sharesDen: 10000, posteTotal: 1300, billed: 1.43, previousBilled: 1.38, explanation: '' },
  ],
  annualTotals: [
    { year: 2022, amount: 1205 },
    { year: 2023, amount: 1262 },
    { year: 2024, amount: 1318 },
    { year: 2025, amount: 1361.5 },
    { year: 2026, amount: 1418.28 },
  ],
  budgetItems: [
    { label: 'Charges générales', amount: 70000, color: 'var(--red-400)' },
    { label: 'Fonds travaux', amount: 5200, color: 'var(--green-300)' },
    { label: 'Ascenseur', amount: 2040, color: 'var(--blue-300)' },
    { label: 'Autres', amount: 14220, color: 'var(--gray-300)' },
  ],
  documents: [
    { id: 'd1', name: 'PV assemblée générale 2026', category: 'AG', date: '2026-03-12', sizeBytes: 1_200_000 },
    { id: 'd2', name: 'Budget prévisionnel 2026', category: 'AG', date: '2026-03-12', sizeBytes: 340_000 },
    { id: 'd3', name: 'Règlement de copropriété', category: 'Règlement', date: '2011-05-02', sizeBytes: 4_800_000 },
    { id: 'd4', name: 'Contrat de maintenance ascenseur', category: 'Contrats', date: '2025-01-01', sizeBytes: 890_000 },
    { id: 'd5', name: "Contrat d'entretien piscine", category: 'Contrats', date: '2024-04-01', sizeBytes: 610_000 },
    { id: 'd6', name: 'Diagnostic technique global', category: 'Diagnostics', date: '2023-09-09', sizeBytes: 6_100_000 },
    { id: 'd7', name: 'Appel de charges T3 2026', category: 'Appels', date: '2026-10-12', sizeBytes: 2_400_000 },
    { id: 'd8', name: "Carnet d'entretien", category: 'Diagnostics', date: '2022-06-04', sizeBytes: 2_000_000 },
  ],
  assembly: {
    id: 'ag-2027',
    scheduledAt: '2027-03-18T18:30:00',
    location: 'Salle des fêtes, 12 rue des Lilas',
    rsvp: 'Présent',
    resolutions: [
      { id: 'r1', title: 'Approbation des comptes 2026', subtitle: 'Vote à la majorité simple',
        explanation: 'Vous validez les dépenses de l\'exercice. Les écarts relevés dans vos analyses sont mineurs.', impact: { kind: 'none' }, vote: null },
      { id: 'r2', title: 'Budget prévisionnel 2027 : 94 400 €', subtitle: '+3,2 % vs 2026',
        explanation: "Le budget fixe vos appels trimestriels de 2027. La hausse vient surtout de l'ascenseur et de l'énergie.", impact: { kind: 'budget', rate: 0.032 }, vote: null },
      { id: 'r3', title: 'Ravalement de la façade bât. A', subtitle: '82 000 € · majorité absolue',
        explanation: 'Travaux votés en une fois, appelés ensuite par fractions. Vérifiez les devis comparés avant de voter.', impact: { kind: 'works', amount: 82000, installments: 8 }, vote: null },
      { id: 'r4', title: 'Provision remplacement ascenseur', subtitle: '24 000 € · majorité absolue',
        explanation: 'Anticipe le remplacement du matériel, âgé de 22 ans. Évite un appel exceptionnel brutal plus tard.', impact: { kind: 'works', amount: 24000 }, vote: null },
    ],
  },
  incidents: [
    { id: 'i1', title: "Ascenseur bloqué à l'étage 3", category: 'Ascenseur', location: 'Bât. A', description: '', createdAt: '2026-11-02T09:00:00', step: 1, linkedLine: 'Ascenseur bât. A', hasPhoto: false },
    { id: 'i2', title: 'Ampoule hors service, parking', category: 'Éclairage', location: 'Parking -1', description: '', createdAt: '2026-10-14T09:00:00', step: 2, linkedLine: '', hasPhoto: false },
  ],
  prefs: { reminders: true, varianceAlerts: true, agReminder: false, alertThreshold: 1 },
  imports: [
    { id: 'f1', fileName: 'appel_charges_T3_2026.pdf', sizeBytes: 2_400_000, createdAt: '2026-10-12T10:00:00', status: 'analysed' },
    { id: 'f2', fileName: 'IMG_4821.heic (photo)', sizeBytes: 3_100_000, createdAt: '2026-07-03T10:00:00', status: 'analysed' },
    { id: 'f3', fileName: 'appel_charges_T1_2026.pdf', sizeBytes: 956_000, createdAt: '2026-01-08T10:00:00', status: 'analysed' },
  ],
  chat: [],
});
