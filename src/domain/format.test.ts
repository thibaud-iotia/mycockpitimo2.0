import { buildSchedule } from './schedule';
import { dateLong, dateShort, dateTimeLong, dayMonthShort, daysBetween, eur, eurRound, fileSize, firstName, initials, parseFrNumber, pct, pctInt, round2, signedEur } from './format';

/** Normalise no-break spaces for readable assertions. */
const n = (s: string) => s.replace(/ /g, ' ');

describe('money', () => {
  it('formats euros the French way', () => {
    expect(n(eur(1386.48))).toBe('1 386,48 €');
    expect(n(eur(5))).toBe('5,00 €');
    expect(n(eurRound(1240))).toBe('1 240 €');
  });
  it('signs variances', () => {
    expect(n(signedEur(0.89))).toBe('+0,89 €');
    expect(n(signedEur(-0.01))).toBe('-0,01 €');
    expect(n(signedEur(0))).toBe('0,00 €');
  });
  it('rounds half up to the cent despite float noise', () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
  it('parses numbers typed in French', () => {
    expect(parseFrNumber('346,62')).toBe(346.62);
    expect(parseFrNumber('1 386,48 €')).toBe(1386.48);
    expect(parseFrNumber('')).toBeNaN();
  });
});

describe('percentages', () => {
  it('formats with one decimal', () => {
    expect(n(pct(0.0347, true))).toBe('+3,5 %');
    expect(n(pct(-0.02, true))).toBe('-2,0 %');
    expect(n(pct(0.62))).toBe('62,0 %');
  });
  it('formats as integers', () => {
    expect(n(pctInt(0.217, true))).toBe('+22 %');
    expect(n(pctInt(0.62))).toBe('62 %');
  });
});

describe('dates', () => {
  it('formats short, long and day-month dates', () => {
    expect(dateShort('2026-11-02')).toBe('2 nov. 2026');
    expect(dateLong('2026-12-01')).toBe('1er décembre 2026');
    expect(dayMonthShort('2026-07-01')).toBe('1er juil.');
    expect(dateTimeLong('2027-03-18T18:30:00')).toBe('18 mars 2027 · 18 h 30');
  });
  it('counts calendar days', () => {
    expect(daysBetween(new Date(2026, 10, 24, 22, 0), '2026-12-01')).toBe(7);
    expect(daysBetween(new Date(2026, 10, 24), '2027-03-18T18:30:00')).toBe(114);
    expect(daysBetween(new Date(2026, 11, 3), '2026-12-01')).toBe(-2);
  });
});

describe('misc', () => {
  it('formats file sizes', () => {
    expect(fileSize(2_400_000)).toBe('2,4 Mo');
    expect(fileSize(340_000)).toBe('340 Ko');
    expect(fileSize(10)).toBe('1 Ko');
  });
  it('derives initials and first names', () => {
    expect(initials('Jean Dubois')).toBe('JD');
    expect(initials('  ')).toBe('?');
    expect(firstName('Jean Dubois')).toBe('Jean');
  });
});

describe('buildSchedule', () => {
  it('builds a quarterly schedule, past calls marked paid', () => {
    const s = buildSchedule(2026, 'Trimestrielle', 346.62, new Date('2026-11-24T12:00:00Z'));
    expect(s.map((c) => c.label)).toEqual(['T1 2026', 'T2 2026', 'T3 2026', 'T4 2026']);
    expect(s.map((c) => c.dueDate)).toEqual(['2026-01-01', '2026-04-01', '2026-07-01', '2026-10-01']);
    expect(s.every((c) => c.paid)).toBe(true);
  });
  it('supports monthly and half-yearly calls', () => {
    expect(buildSchedule(2026, 'Mensuelle', 100, new Date('2026-01-15')).filter((c) => !c.paid)).toHaveLength(11);
    expect(buildSchedule(2026, 'Semestrielle', 100, new Date('2026-01-15')).map((c) => c.dueDate)).toEqual(['2026-01-01', '2026-07-01']);
  });
});
