import { createSeed } from '@/data/seed';
import { analyse } from './charges';
import { benchmarkPosition, budgetSplit, deriveCockpit, healthScore, lineEvolution, lotsLabel, resolutionImpact, shareRatio, trendSummary } from './insights';

const seed = createSeed();

describe('resolutionImpact', () => {
  it('returns nothing for a resolution without cost', () => {
    expect(resolutionImpact({ kind: 'none' }, seed.lots, 1418.28)).toEqual({ kind: 'none', total: 0 });
  });
  it('applies a budget change to the annual charges', () => {
    expect(resolutionImpact({ kind: 'budget', rate: 0.032 }, seed.lots, 1418.28).total).toBe(45.38);
  });
  it('splits works by the tantièmes of all lots and by installments', () => {
    const r = resolutionImpact({ kind: 'works', amount: 82000, installments: 8 }, seed.lots, 0);
    expect(r.total).toBe(1025);
    expect(r.perInstallment).toBe(128.13);
    expect(resolutionImpact({ kind: 'works', amount: 24000 }, seed.lots, 0)).toEqual({ kind: 'works', total: 300 });
  });
});

describe('shareRatio', () => {
  it('is 0 when the total is unknown', () => {
    expect(shareRatio([{ shares: 10, totalShares: 0 }])).toBe(0);
    expect(shareRatio([])).toBe(0);
  });
  it('adds up the lots (apartment + parking)', () => {
    expect(shareRatio(seed.lots)).toBeCloseTo(0.0125, 6);
    expect(lotsLabel(seed.lots)).toBe('Lots 0101 · 0012');
    expect(lotsLabel(seed.lots.slice(0, 1))).toBe('Lot 0101');
  });
});

describe('healthScore', () => {
  it('averages three criteria', () => {
    const h = healthScore(seed.copro, seed.account);
    expect(h.criteria.map((c) => c.score)).toEqual([92, 92, 62]);
    expect(h.score).toBe(82);
    expect(h.verdict).toBe('Bonne');
  });
  it('clamps and degrades the verdict', () => {
    const h = healthScore({ ...seed.copro, unpaidRate: 0.6, budgetExecutedRate: 1.4 }, { ...seed.account, worksFundBalance: 0 });
    expect(h.criteria.map((c) => c.score)).toEqual([0, 100, 0]);
    expect(h.verdict).toBe('Fragile');
  });
});

describe('budgetSplit', () => {
  it('turns amounts into ratios', () => {
    const s = budgetSplit(seed.budgetItems).map((i) => Math.round(i.ratio * 100));
    expect(s).toEqual([77, 6, 2, 16]);
    expect(budgetSplit([])).toEqual([]);
  });
});

describe('trendSummary', () => {
  it('computes total and annualised growth', () => {
    const t = trendSummary(seed.annualTotals);
    expect(t.first?.year).toBe(2022);
    expect(t.totalGrowth).toBeCloseTo(0.177, 3);
    expect(t.annualGrowth).toBeCloseTo(0.0416, 4);
  });
  it('copes with a single year', () => {
    expect(trendSummary([{ year: 2026, amount: 10 }]).totalGrowth).toBe(0);
  });
});

describe('lineEvolution', () => {
  it('sums the same item over the lots, keeps the largest changes and groups the rest', () => {
    const e = lineEvolution(analyse(seed.lines).lines);
    expect(e.map((x) => [x.name, x.delta])).toEqual([
      ['Charges générales', 6.25],
      ['Ascenseur bât. A', 1.7],
      ['Bâtiment A (Chèvrefeuille)', 1.28],
      ['Porte de garage bât. A', 0.9],
      ['Autres postes', 1.89],
    ]);
  });
});

describe('benchmarkPosition', () => {
  it('places the lot on the comparison gauge', () => {
    const b = benchmarkPosition(seed.copro, seed.lots, 1418.28);
    expect(b.yours).toBe(24.9);
    expect(Math.round(b.vsMedian * 100)).toBe(13);
    expect(b.yoursPos).toBeGreaterThan(b.medianPos);
  });
  it('is safe without a surface', () => {
    expect(benchmarkPosition(seed.copro, seed.lots.map((l) => ({ ...l, surfaceM2: 0 })), 1000).yours).toBe(0);
  });
});

describe('deriveCockpit', () => {
  it('derives the current call and year-over-year change', () => {
    const d = deriveCockpit(seed);
    expect(d.currentCall?.label).toBe('T4 2026');
    expect(d.annualCharges).toBe(1418.28);
    expect(d.previousAnnual).toBe(1361.5);
    expect(d.yoy).toBeCloseTo(0.0417, 4);
  });
});
