import { createSeed } from '@/data/seed';
import { applyOp, opLabel, type PendingOp } from './pendingOps';

const at = new Date('2026-11-26T10:00:00');

describe('pending offline changes', () => {
  it('shows each change on the cockpit', () => {
    const c = createSeed();
    const reso = c.assembly!.resolutions[0]!;
    expect(applyOp(c, { kind: 'setRsvp', assemblyId: c.assembly!.id, rsvp: 'Procuration' }, at).assembly!.rsvp).toBe('Procuration');
    expect(applyOp(c, { kind: 'setRsvp', assemblyId: 'other', rsvp: 'Présent' }, at)).toBe(c);
    expect(applyOp(c, { kind: 'setVote', resolutionId: reso.id, choice: 'Abstention' }, at).assembly!.resolutions[0]!.vote).toBe('Abstention');
    expect(applyOp(c, { kind: 'updatePrefs', prefs: { ...c.prefs, alertThreshold: 5 } }, at).prefs.alertThreshold).toBe(5);
    expect(applyOp(c, { kind: 'deleteDocument', id: c.documents[0]!.id }, at).documents).toHaveLength(c.documents.length - 1);
    expect(applyOp(c, { kind: 'updateProfile', input: { fullName: 'Marie Curie' } }, at).profile).toEqual({ ...c.profile, fullName: 'Marie Curie' });
    expect(c.assembly!.rsvp).toBe('Présent'); // the snapshot itself is untouched
  });

  it('adds new rows once, with the ids made on the device', () => {
    const c = createSeed();
    const incident: PendingOp = { kind: 'createIncident', incident: { id: 'i-1', createdAt: at.toISOString(), category: 'Ascenseur', location: '', description: 'Bloqué au 3e' } };
    const once = applyOp(c, incident, at);
    expect(once.incidents[0]).toMatchObject({ id: 'i-1', title: 'Ascenseur : Bloqué au 3e', location: 'Parties communes', step: 0 });
    expect(once.incidents[0]!.linkedLine).toMatch(/Ascenseur/);
    expect(applyOp(once, incident, at).incidents).toHaveLength(once.incidents.length);

    const chat: PendingOp = { kind: 'appendChat', messages: [{ id: 'm-1', role: 'user', content: 'Bonjour', isDraft: false, createdAt: at.toISOString() }] };
    const withChat = applyOp(c, chat, at);
    expect(applyOp(withChat, chat, at).chat).toHaveLength(c.chat.length + 1);
  });

  it('gives stable ids to resolutions created offline', () => {
    const op: PendingOp = {
      kind: 'saveAssembly',
      input: { scheduledAt: '2027-03-18T18:30:00', location: 'Salle', resolutions: [{ title: 'Toiture', subtitle: '', explanation: '', impact: { kind: 'none' } }] },
    };
    const a = applyOp(createSeed(), op, at, 'q1').assembly!;
    const b = applyOp(createSeed(), op, at, 'q1').assembly!;
    expect(a.resolutions[0]!.id).toBe(b.resolutions[0]!.id);
  });

  it('labels changes for the "not saved" notice', () => {
    expect(opLabel({ kind: 'recordPayment', input: { callIds: [], amount: 346.62 } }).replace(/\s/g, ' ')).toBe('Paiement de 346,62 €');
    expect(opLabel({ kind: 'updateProfile', input: { fullName: 'Marie Curie' } })).toBe('Nom du profil');
    expect(opLabel({ kind: 'saveAssembly', input: null })).toBe("Suppression de l'assemblée générale");
  });
});
