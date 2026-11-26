import { createSeed } from '@/data/seed';
import { analyse } from './charges';
import { computeNotifications, pruneState } from './notifications';

const at = (iso: string) => new Date(`${iso}T09:00:00`);
const run = (c = createSeed(), today = '2026-11-26') => computeNotifications(c, analyse(c.lines, c.lots), at(today));

describe('computeNotifications', () => {
  it('reminds 7 days and 1 day before a due date, then flags it late', () => {
    // Seed: T4 2026 due 1 December, unpaid.
    expect(run(undefined, '2026-11-23').filter((n) => n.kind === 'reminder')).toEqual([]);
    const j7 = run(undefined, '2026-11-24').find((n) => n.kind === 'reminder')!;
    expect(j7).toMatchObject({ id: 'due-call-2026-4-j7', title: 'Échéance T4 2026 dans 7 jours', to: '/paiements' });
    expect(run(undefined, '2026-11-30').find((n) => n.kind === 'reminder')).toMatchObject({ id: 'due-call-2026-4-j1', title: 'Échéance T4 2026 demain' });
    expect(run(undefined, '2026-12-01').find((n) => n.kind === 'reminder')!.title).toBe("Échéance T4 2026 aujourd'hui");
    expect(run(undefined, '2026-12-04').find((n) => n.kind === 'late')).toMatchObject({ id: 'late-call-2026-4', title: 'Échéance T4 2026 en retard' });
  });

  it('alerts on significant gaps of the analysed call', () => {
    const v = run().find((n) => n.kind === 'variance')!;
    expect(v.title).toMatch(/^1 écart significatif sur l'appel T4 2026$/);
    expect(v.body).toMatch(/Ascenseur bât\. A/);
    expect(v.to).toBe('/analyse');
  });

  it('announces the general assembly when the user asked for it', () => {
    const c = createSeed();
    expect(run(c, '2027-03-10').some((n) => n.kind === 'assembly')).toBe(false); // agReminder off in the seed
    c.prefs.agReminder = true;
    expect(run(c, '2027-03-01').some((n) => n.kind === 'assembly')).toBe(false);
    expect(run(c, '2027-03-10').find((n) => n.kind === 'assembly')).toMatchObject({ title: 'Assemblée générale dans 8 jours', to: '/copro/ag' });
  });

  it('respects the preferences and sorts the most urgent first', () => {
    const c = createSeed();
    c.prefs.reminders = false;
    c.prefs.varianceAlerts = false;
    expect(run(c)).toEqual([]);
    const all = run(undefined, '2026-12-04');
    expect(all.map((n) => n.kind)).toEqual(['late', 'variance']);
  });

  it('prunes stored ids that no longer apply', () => {
    const current = run();
    expect(pruneState({ read: ['old', current[0]!.id], shown: ['gone'] }, current)).toEqual({ read: [current[0]!.id], shown: [] });
  });
});
