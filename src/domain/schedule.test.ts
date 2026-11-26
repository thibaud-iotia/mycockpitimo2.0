import { buildSchedule, fiscalYearLabel, fiscalYearOf, fiscalYearStart, inferFiscalCalendar, scheduleLabel } from './schedule';

describe('fiscal calendar', () => {
  it('names a fiscal year after the calendar year it ends in', () => {
    expect(fiscalYearOf('2026-04-01')).toBe(2026);
    expect(fiscalYearOf('2025-09-30', 10)).toBe(2025);
    expect(fiscalYearOf('2025-10-01', 10)).toBe(2026);
    expect(fiscalYearOf('2026-04-01', 10)).toBe(2026);
    expect(fiscalYearLabel(2026)).toBe('2026');
    expect(fiscalYearLabel(2026, 10)).toBe('2025/2026');
    expect(fiscalYearStart(2026, 10)).toBe('2025-10-01');
    expect(fiscalYearStart(2026)).toBe('2026-01-01');
  });

  it('labels calls by their rank in the fiscal year', () => {
    expect(scheduleLabel('2026-04-01', 'Trimestrielle')).toBe('T2 2026');
    expect(scheduleLabel('2026-04-01', 'Trimestrielle', 10)).toBe('T3 2026');
    expect(scheduleLabel('2025-10-01', 'Trimestrielle', 10)).toBe('T1 2026');
    expect(scheduleLabel('2026-09-01', 'Mensuelle', 10)).toBe('M12 2026');
    expect(scheduleLabel('2026-07-01', 'Semestrielle', 7)).toBe('S1 2027');
  });

  it('builds the schedule of a shifted fiscal year', () => {
    const s = buildSchedule(2026, 'Trimestrielle', 345.556, new Date('2026-05-10T10:00:00Z'), 10);
    expect(s.map((x) => [x.label, x.dueDate, x.paid])).toEqual([
      ['T1 2026', '2025-10-01', true],
      ['T2 2026', '2026-01-01', true],
      ['T3 2026', '2026-04-01', true],
      ['T4 2026', '2026-07-01', false],
    ]);
    expect(s[0]!.amount).toBe(345.56);
    expect(buildSchedule(2026, 'Mensuelle', 10, new Date('2026-01-01'), 1).map((x) => x.dueDate).slice(-1)).toEqual(['2026-12-01']);
  });

  it('infers the frequency and the fiscal year start from the document', () => {
    // "3ème provision du 01/04/2026 au 30/06/2026" -> quarterly, fiscal year from October.
    expect(inferFiscalCalendar({ rank: 3, periodStart: '2026-04-01', periodEnd: '2026-06-30' })).toEqual({ frequency: 'Trimestrielle', startMonth: 10 });
    // "4ème provision du 01/10 au 31/12" -> calendar year.
    expect(inferFiscalCalendar({ rank: 4, periodStart: '2026-10-01', periodEnd: '2026-12-31' })).toEqual({ frequency: 'Trimestrielle', startMonth: 1 });
    expect(inferFiscalCalendar({ rank: 1, periodStart: '2026-07-01', periodEnd: '2026-12-31' })).toEqual({ frequency: 'Semestrielle', startMonth: 7 });
    // The statement's "Solde début d'exercice" date wins.
    expect(inferFiscalCalendar({ rank: null, periodStart: '2026-04-01', periodEnd: '2026-06-30', fiscalYearStartDate: '2025-10-01' })).toEqual({
      frequency: 'Trimestrielle',
      startMonth: 10,
    });
    expect(inferFiscalCalendar({ rank: null, periodStart: null, periodEnd: null })).toEqual({ frequency: null, startMonth: null });
    // Inconsistent rank (5th quarterly call) or odd period: nothing guessed.
    expect(inferFiscalCalendar({ rank: 5, periodStart: '2026-04-01', periodEnd: '2026-06-30' }).startMonth).toBeNull();
    expect(inferFiscalCalendar({ rank: 1, periodStart: '2026-04-01', periodEnd: '2026-07-31' })).toEqual({ frequency: null, startMonth: null });
  });
});
