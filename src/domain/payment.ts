/**
 * Payment, first version (product decision 26/11/2026): no bank or syndic connection yet. "Payer" records
 * that the selected calls are paid and lowers the amount due; a real payment flow will replace this later.
 * Pure function used by the demo repository and mirrored by the `record_payment` SQL function.
 */
import { round2 } from './format';
import type { ChargeCall, Cockpit } from './types';

export const PAYMENT_LABEL = 'Paiement enregistré dans Mycockpitimo';

export interface PaymentInput {
  callIds: string[];
  amount: number;
}

/** Calls covered by "Payer maintenant" on the home screen: unpaid ones due by the statement date (all unpaid ones without a statement). */
export const callsToSettle = (calls: ChargeCall[], dueBy: string | null): ChargeCall[] =>
  calls.filter((x) => !x.paid && (!dueBy || x.dueDate <= dueBy));

export const recordPayment = (c: Cockpit, p: PaymentInput, today: Date): Cockpit => {
  const amount = round2(p.amount);
  if (!(amount > 0)) throw new RangeError('Montant de paiement invalide.');
  const next = structuredClone(c);
  const ids = new Set(p.callIds);
  for (const call of next.calls) if (ids.has(call.id)) call.paid = true;
  const a = next.account;
  // The statement stays the reference for what is owed: the payment is credited on it.
  if (a.balanceDue !== null) {
    a.balanceDue = round2(a.balanceDue - amount);
    a.statement = [...a.statement, { date: today.toISOString().slice(0, 10), label: PAYMENT_LABEL, debit: 0, credit: amount }];
  }
  return next;
};
