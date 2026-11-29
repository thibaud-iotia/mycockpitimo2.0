import { applyAssembly, applyBudget, type AssemblyInput, type BudgetInput } from './coproData';
import { eur } from './format';
import { recordPayment, type PaymentInput } from './payment';
import type { ProfileInput } from './profile';
import type { ChatMessage, Cockpit, Incident, IncidentCategory, NotificationPrefs, Rsvp, VoteChoice } from './types';

/**
 * Changes that can be made without network (Supabase mode): kept in a queue on the device, shown at once on
 * the cockpit (applyOp), sent in order when the connection is back. Plain JSON only: changes that carry a
 * file (import, document, incident photo) need the connection. Ids created offline are made here, so a
 * change sent twice (answer lost on the way back) is recognised by the server.
 */
export type PendingOp =
  | { kind: 'recordPayment'; input: PaymentInput }
  | { kind: 'saveBudget'; input: BudgetInput }
  | { kind: 'saveAssembly'; input: AssemblyInput | null }
  | { kind: 'setRsvp'; assemblyId: string; rsvp: Rsvp }
  | { kind: 'setVote'; resolutionId: string; choice: VoteChoice }
  | { kind: 'createIncident'; incident: { id: string; createdAt: string; category: IncidentCategory; location: string; description: string } }
  | { kind: 'updatePrefs'; prefs: NotificationPrefs }
  | { kind: 'updateProfile'; input: ProfileInput }
  | { kind: 'appendChat'; messages: ChatMessage[] }
  | { kind: 'deleteDocument'; id: string };

export const incidentTitle = (category: IncidentCategory, description: string) => category + (description ? ' : ' + description.slice(0, 40) : '');

export function buildIncident(i: { id: string; createdAt: string; category: IncidentCategory; location: string; description: string }, c: Cockpit, hasPhoto = false): Incident {
  const keyword = i.category.toLowerCase();
  return {
    id: i.id,
    title: incidentTitle(i.category, i.description),
    category: i.category,
    location: i.location || 'Parties communes',
    description: i.description,
    createdAt: i.createdAt,
    step: 0,
    linkedLine: c.lines.find((l) => l.name.toLowerCase().includes(keyword))?.name ?? '',
    hasPhoto,
  };
}

/**
 * The cockpit as it will be once the change is saved. `key` makes the ids of new rows stable (the queue
 * entry id), so recomputing the view gives the same ids.
 */
export function applyOp(c: Cockpit, op: PendingOp, at: Date, key = 'local'): Cockpit {
  switch (op.kind) {
    case 'recordPayment':
      return recordPayment(c, op.input, at);
    case 'saveBudget':
      return applyBudget(c, op.input);
    case 'saveAssembly': {
      let n = 0;
      return applyAssembly(c, op.input, (p) => `${p}-${key}-${++n}`);
    }
    case 'setRsvp':
      return c.assembly?.id === op.assemblyId ? { ...c, assembly: { ...c.assembly, rsvp: op.rsvp } } : c;
    case 'setVote':
      return c.assembly ? { ...c, assembly: { ...c.assembly, resolutions: c.assembly.resolutions.map((r) => (r.id === op.resolutionId ? { ...r, vote: op.choice } : r)) } } : c;
    case 'createIncident':
      return c.incidents.some((x) => x.id === op.incident.id) ? c : { ...c, incidents: [buildIncident(op.incident, c), ...c.incidents] };
    case 'updatePrefs':
      return { ...c, prefs: op.prefs };
    case 'updateProfile':
      return { ...c, profile: { ...c.profile, ...op.input } };
    case 'appendChat': {
      const known = new Set(c.chat.map((m) => m.id));
      return { ...c, chat: [...c.chat, ...op.messages.filter((m) => !known.has(m.id))] };
    }
    case 'deleteDocument':
      return { ...c, documents: c.documents.filter((d) => d.id !== op.id) };
  }
}

/** Short French description, for the "not saved" notice. */
export function opLabel(op: PendingOp): string {
  switch (op.kind) {
    case 'recordPayment':
      return `Paiement de ${eur(op.input.amount)}`;
    case 'saveBudget':
      return 'Budget de la copropriété';
    case 'saveAssembly':
      return op.input ? 'Assemblée générale' : "Suppression de l'assemblée générale";
    case 'setRsvp':
      return 'Réponse à la convocation';
    case 'setVote':
      return 'Vote';
    case 'createIncident':
      return `Signalement « ${incidentTitle(op.incident.category, op.incident.description)} »`;
    case 'updatePrefs':
      return 'Préférences de notification';
    case 'updateProfile':
      return 'Nom du profil';
    case 'appendChat':
      return "Message de l'assistant";
    case 'deleteDocument':
      return "Suppression d'un document";
  }
}
