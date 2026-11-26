import { round2 } from './format';
import type { CallFrequency, ChargeCall } from './types';

const PER_YEAR: Record<CallFrequency, number> = { Mensuelle: 12, Trimestrielle: 4, Semestrielle: 2 };
const PREFIX: Record<CallFrequency, string> = { Mensuelle: 'M', Trimestrielle: 'T', Semestrielle: 'S' };

/** Build the yearly call schedule. Calls due before `today` are assumed paid. */
export const buildSchedule = (year: number, frequency: CallFrequency, amount: number, today: Date): ChargeCall[] => {
  const n = PER_YEAR[frequency];
  const step = 12 / n;
  const todayIso = today.toISOString().slice(0, 10);
  return Array.from({ length: n }, (_, i) => {
    const month = String(i * step + 1).padStart(2, '0');
    const dueDate = `${year}-${month}-01`;
    return {
      id: `call-${year}-${i + 1}`,
      label: `${PREFIX[frequency]}${i + 1} ${year}`,
      year,
      dueDate,
      amount: round2(amount),
      paid: dueDate < todayIso,
    };
  });
};

export const callsPerYear = (f: CallFrequency) => PER_YEAR[f];
