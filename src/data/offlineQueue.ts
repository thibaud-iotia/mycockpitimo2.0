import type { PendingOp } from '@/domain/pendingOps';
import type { KeyValueStore } from './storage';

export interface QueuedOp {
  /** Also the request id sent to the server (a change replayed twice is applied once). */
  id: string;
  uid: string;
  at: string;
  op: PendingOp;
}

export interface SyncError {
  uid: string;
  label: string;
  message: string;
}

const OPS_KEY = 'mci_pending_ops';
const ERRORS_KEY = 'mci_sync_errors';

const parse = <T>(raw: string | null): T[] => {
  try {
    const v = JSON.parse(raw ?? '[]') as unknown;
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
};

/** Changes made offline, per user, in order (localStorage: small JSON, survives a restart). */
export class OfflineQueue {
  constructor(private kv: KeyValueStore) {}

  private all(): QueuedOp[] {
    return parse<QueuedOp>(this.kv.get(OPS_KEY));
  }
  private save(ops: QueuedOp[]) {
    if (ops.length) this.kv.set(OPS_KEY, JSON.stringify(ops));
    else this.kv.remove(OPS_KEY);
  }

  list(uid: string): QueuedOp[] {
    return this.all().filter((e) => e.uid === uid);
  }
  push(entry: QueuedOp) {
    this.save([...this.all(), entry]);
  }
  remove(id: string) {
    this.save(this.all().filter((e) => e.id !== id));
  }

  /** Changes the server refused when they were sent (shown once to the user, until dismissed). */
  errors(uid: string): SyncError[] {
    return parse<SyncError>(this.kv.get(ERRORS_KEY)).filter((e) => e.uid === uid);
  }
  fail(error: SyncError) {
    this.kv.set(ERRORS_KEY, JSON.stringify([...parse<SyncError>(this.kv.get(ERRORS_KEY)), error]));
  }
  clearErrors(uid: string) {
    const rest = parse<SyncError>(this.kv.get(ERRORS_KEY)).filter((e) => e.uid !== uid);
    if (rest.length) this.kv.set(ERRORS_KEY, JSON.stringify(rest));
    else this.kv.remove(ERRORS_KEY);
  }

  /** Sign-out: nothing of the account stays on the device. */
  clear(uid: string) {
    this.save(this.all().filter((e) => e.uid !== uid));
    this.clearErrors(uid);
  }
}
