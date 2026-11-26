import { createSeed } from '@/data/seed';
import { callsToSettle, PAYMENT_LABEL, recordPayment } from './payment';

const today = new Date('2026-11-26T10:00:00Z');

describe('recordPayment', () => {
  it('marks the selected calls paid and credits the statement', () => {
    const c = createSeed();
    c.account.balanceDue = 400;
    const unpaid = c.calls.filter((x) => !x.paid);
    const target = unpaid[0]!;
    const next = recordPayment(c, { callIds: [target.id], amount: target.amount }, today);
    expect(next.calls.find((x) => x.id === target.id)!.paid).toBe(true);
    expect(next.calls.filter((x) => !x.paid)).toHaveLength(unpaid.length - 1);
    expect(next.account.balanceDue).toBe(Math.round((400 - target.amount) * 100) / 100);
    expect(next.account.statement.at(-1)).toEqual({ date: '2026-11-26', label: PAYMENT_LABEL, debit: 0, credit: target.amount });
    // Pure: the input is untouched.
    expect(c.calls.find((x) => x.id === target.id)!.paid).toBe(false);
  });

  it('leaves the amount due alone when no statement was imported', () => {
    const c = createSeed();
    c.account.balanceDue = null;
    const statement = c.account.statement.length;
    const next = recordPayment(c, { callIds: [c.calls.at(-1)!.id], amount: 10 }, today);
    expect(next.account.balanceDue).toBeNull();
    expect(next.account.statement).toHaveLength(statement);
  });

  it('rejects empty amounts', () => {
    expect(() => recordPayment(createSeed(), { callIds: [], amount: 0 }, today)).toThrow(RangeError);
  });

  it('selects the calls to settle from the home screen', () => {
    const calls = createSeed().calls.map((x, i) => ({ ...x, paid: i === 0 }));
    expect(callsToSettle(calls, null).map((x) => x.id)).toEqual(calls.slice(1).map((x) => x.id));
    expect(callsToSettle(calls, calls[2]!.dueDate).map((x) => x.id)).toEqual([calls[1]!.id, calls[2]!.id]);
  });
});
