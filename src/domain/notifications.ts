/**
 * Notifications, computed on the device from the cockpit (product decision 26/11/2026: in-app centre +
 * system notifications when the app is open; no push, no e-mail, no background process).
 * Ids are stable: the same reminder keeps its id across app launches, so "read" and "already shown"
 * states survive reloads and a reminder is never shown twice by the system.
 */
import type { Analysis } from './charges';
import { daysBetween, eur } from './format';
import type { Cockpit } from './types';

export type NotificationKind = 'reminder' | 'late' | 'variance' | 'assembly';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  /** Route opened when the notification is clicked. */
  to: string;
  /** Sort key: the most urgent first. */
  priority: number;
}

/** Reminders are sent 7 days and 1 day before a due date (the "J-7 et J-1" promised in the settings). */
export const REMINDER_DAYS = 7;
export const ASSEMBLY_NOTICE_DAYS = 14;

const inDays = (n: number) => (n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : `dans ${n} jours`);

export const computeNotifications = (c: Cockpit, analysis: Analysis, today: Date): AppNotification[] => {
  const out: AppNotification[] = [];

  if (c.prefs.reminders) {
    for (const call of c.calls) {
      if (call.paid) continue;
      const days = daysBetween(today, call.dueDate);
      if (days < 0) {
        out.push({
          id: `late-${call.id}`,
          kind: 'late',
          title: `Échéance ${call.label} en retard`,
          body: `${eur(call.amount)} attendus depuis ${-days} jour${days < -1 ? 's' : ''}.`,
          to: '/paiements',
          priority: 0,
        });
      } else if (days <= REMINDER_DAYS) {
        // J-7 window, then a second reminder from J-1.
        const step = days <= 1 ? 'j1' : 'j7';
        out.push({
          id: `due-${call.id}-${step}`,
          kind: 'reminder',
          title: `Échéance ${call.label} ${inDays(days)}`,
          body: `${eur(call.amount)} à régler.`,
          to: '/paiements',
          priority: days <= 1 ? 1 : 3,
        });
      }
    }
  }

  if (c.prefs.varianceAlerts && analysis.alerts.length > 0 && c.currentCallId) {
    const n = analysis.alerts.length;
    const top = analysis.alerts[0]!;
    const call = c.calls.find((x) => x.id === c.currentCallId);
    out.push({
      id: `variance-${c.currentCallId}-${n}`,
      kind: 'variance',
      title: `${n} écart${n > 1 ? 's' : ''} significatif${n > 1 ? 's' : ''}${call ? ` sur l'appel ${call.label}` : ''}`,
      body: `« ${top.name} » : ${eur(top.billed)} facturés pour ${eur(top.expected)} attendus.`,
      to: '/analyse',
      priority: 2,
    });
  }

  if (c.prefs.agReminder && c.assembly) {
    const days = daysBetween(today, c.assembly.scheduledAt);
    if (days >= 0 && days <= ASSEMBLY_NOTICE_DAYS) {
      out.push({
        id: `ag-${c.assembly.id}-${days <= 1 ? 'j1' : 'j14'}`,
        kind: 'assembly',
        title: `Assemblée générale ${inDays(days)}`,
        body: c.assembly.rsvp ? 'Votre synthèse est prête à exporter.' : 'Indiquez votre présence et préparez vos votes.',
        to: '/copro/ag',
        priority: 4,
      });
    }
  }

  return out.sort((a, b) => a.priority - b.priority);
};

/** Per-device state: what was read in the centre, what the system already showed. */
export interface NotificationState {
  read: string[];
  shown: string[];
}

export const EMPTY_STATE: NotificationState = { read: [], shown: [] };

/** Keep only ids still relevant, so the stored state does not grow forever. */
export const pruneState = (s: NotificationState, current: AppNotification[]): NotificationState => {
  const ids = new Set(current.map((n) => n.id));
  return { read: s.read.filter((id) => ids.has(id)), shown: s.shown.filter((id) => ids.has(id)) };
};
