import { createSeed } from '@/data/seed';
import { THRESHOLDS, analyse, analyseLine, cagr, classifyVariance, thresholdsFor, expectedShare, explainVariance, groupByLot, growth, isTruncation, paymentSummary } from './charges';

describe('expectedShare', () => {
  it('applies the tantièmes ratio and rounds to the cent', () => {
    expect(expectedShare(456.67, 9, 1000)).toBe(4.11);
    expect(expectedShare(625.06, 114, 2422)).toBe(29.42);
    expect(expectedShare(100, 1, 3)).toBe(33.33);
  });

  it('rejects invalid shares', () => {
    expect(() => expectedShare(100, 1, 0)).toThrow(RangeError);
    expect(() => expectedShare(100, -1, 10)).toThrow(RangeError);
  });

  it('gives back the "attendu" amounts of the seeded call from building totals and keys', () => {
    const expected = createSeed().lines.map((l) => expectedShare(l.posteTotal, l.sharesNum, l.sharesDen));
    expect(expected).toEqual([199.5, 32.48, 26.97, 31.11, 14.82, 19.25, 3.13, 7.4, 12, 4.59, 1.43]);
  });

  it('matches the shares printed on a real TIMCI call (3rd provision 2026)', () => {
    expect(expectedShare(17175, 114, 10000)).toBe(195.8);
    expect(expectedShare(1925, 3, 218)).toBe(26.49);
    expect(expectedShare(500, 61, 1000)).toBe(30.5);
  });
});

describe('classifyVariance', () => {
  it('treats gaps under 5 centimes as exact', () => {
    expect(classifyVariance(0.04, 10)).toBe('exact');
    expect(classifyVariance(-0.01, 200)).toBe('exact');
  });
  it('flags gaps of 1 € or more as significant', () => {
    expect(classifyVariance(1, 500)).toBe('big');
    expect(classifyVariance(-1.5, 500)).toBe('big');
  });
  it('flags small amounts billed 10 % too much as significant', () => {
    expect(classifyVariance(0.89, 4.11)).toBe('big');
  });
  it('keeps other gaps minor', () => {
    expect(classifyVariance(0.58, 29.42)).toBe('minor');
    expect(classifyVariance(0.7, 19.3)).toBe('minor');
  });
  it('does not divide by zero when nothing is expected', () => {
    expect(classifyVariance(0.3, 0)).toBe('minor');
  });
  it('uses the threshold chosen by the user', () => {
    expect(classifyVariance(1.5, 500, thresholdsFor({ alertThreshold: 2 }))).toBe('minor');
    expect(classifyVariance(0.6, 500, thresholdsFor({ alertThreshold: 0.5 }))).toBe('big');
    // 10 % of the expected share still counts; invalid or missing thresholds fall back to 1 €.
    expect(classifyVariance(0.89, 4.11, thresholdsFor({ alertThreshold: 5 }))).toBe('big');
    expect(thresholdsFor({ alertThreshold: 0 })).toEqual(THRESHOLDS);
    expect(thresholdsFor(undefined).alertAbs).toBe(1);
  });
  it('mentions the user threshold in explanations', () => {
    const l = analyseLine({ id: 'x', lotId: '', fund: 'adf', name: 'Eau', sharesNum: 1, sharesDen: 10, posteTotal: 1000, billed: 101.5, previousBilled: 0, explanation: '' }, [], thresholdsFor({ alertThreshold: 2 }));
    expect(l.kind).toBe('minor');
    expect(l.explanation).toMatch(/seuil d'alerte de 2\s€/);
  });
});

describe('analyse', () => {
  const seed = createSeed();
  const a = analyse(seed.lines, seed.lots);

  it('computes totals and the overall variance', () => {
    expect(a.totalBilled).toBe(354.57);
    expect(a.totalExpected).toBe(352.68);
    expect(a.totalVariance).toBe(1.89);
  });

  it('counts exact lines, gaps and the significant one', () => {
    expect(a.counts).toEqual({ exact: 8, minor: 2, big: 1 });
    expect(a.alerts.map((l) => [l.name, l.lot?.number])).toEqual([['Ascenseur bât. A', '0012']]);
  });

  it('computes the variance rate of a line and attaches its lot', () => {
    const l = analyseLine(seed.lines[9]!, seed.lots);
    expect(l.variance).toBe(1);
    expect(Math.round(l.varianceRate * 100)).toBe(22);
    expect(l.sharesLabel).toBe('9/1000');
    expect(l.lot?.kind).toBe('Parking');
  });

  it('groups lines by lot with subtotals', () => {
    expect(groupByLot(a.lines, seed.lots).map((g) => [g.lot?.number, g.lines.length, g.billed, g.variance])).toEqual([
      ['0101', 5, 304.87, -0.01],
      ['0012', 6, 49.7, 1.9],
    ]);
  });

  it('handles an empty call', () => {
    const e = analyse([]);
    expect(e.totalVariance).toBe(0);
    expect(e.alerts).toEqual([]);
  });
});

describe('explanations', () => {
  const line = (billed: number) => analyseLine({ id: 'x', lotId: '', fund: 'adf', name: 'Porte de garage', sharesNum: 1, sharesDen: 15, posteTotal: 175, billed, previousBilled: 0, explanation: '' });
  it('recognises syndic truncation to the lower cent (TIMCI)', () => {
    expect(isTruncation({ posteTotal: 175, sharesNum: 1, sharesDen: 15, billed: 11.66 })).toBe(true);
    expect(isTruncation({ posteTotal: 175, sharesNum: 1, sharesDen: 15, billed: 11.67 })).toBe(false);
    expect(line(11.66).explanation).toBe('Écart de 1 centime : le syndic arrondit au centime inférieur. Sans conséquence.');
  });
  it('explains minor and significant gaps', () => {
    expect(line(12.17).explanation).toMatch(/^Écart de 50 centimes, sous le seuil/);
    expect(line(13.67).explanation).toMatch(/dépasse le calcul de 17\s%/);
    expect(line(10.67).explanation).toMatch(/en votre faveur/);
  });
  it('keeps a hand-written explanation', () => {
    const l = analyseLine({ ...createSeed().lines[9]! });
    expect(l.explanation).toMatch(/arrondi appliqué sur la clé/);
    expect(explainVariance({ ...l, kind: 'exact', variance: 0 })).toBe('Calcul exact au centime près.');
  });
});

describe('paymentSummary', () => {
  it('sums paid / remaining and finds the next due call', () => {
    const p = paymentSummary(createSeed().calls);
    expect(p.total).toBe(1418.28);
    expect(p.paid).toBe(1063.71);
    expect(p.remaining).toBe(354.57);
    expect(Math.round(p.progress * 100)).toBe(75);
    expect(p.nextDue?.label).toBe('T4 2026');
  });

  it('returns no next due call when everything is paid', () => {
    const calls = createSeed().calls.map((c) => ({ ...c, paid: true }));
    expect(paymentSummary(calls).nextDue).toBeNull();
    expect(paymentSummary([]).progress).toBe(0);
  });
});

describe('growth helpers', () => {
  it('computes year-over-year growth', () => {
    expect(growth(1361.5, 1418.28)).toBeCloseTo(0.0417, 4);
    expect(growth(0, 100)).toBe(0);
  });
  it('computes a compound annual growth rate', () => {
    expect(cagr(1205, 1418.28, 4)).toBeCloseTo(0.0416, 4);
    expect(cagr(0, 10, 2)).toBe(0);
  });
});
