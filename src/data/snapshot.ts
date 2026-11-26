import type { Cockpit } from '@/domain/types';
import type { KeyValueStore } from './storage';

export const SNAPSHOT_KEY = 'mci_snapshot';

interface Snapshot {
  uid: string;
  at: string;
  cockpit: Cockpit;
}

/** Failure caused by the network (no connection, DNS, server unreachable), not by the data or the session. */
export function isNetworkError(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = e instanceof Error ? e.message : String(e);
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|err_internet_disconnected/i.test(msg);
}

/**
 * Loads the cockpit and keeps the last good copy on the device. Offline, the copy of the same user is served
 * with `offlineSince` (time of that copy) so the app opens and shows its data read-only; otherwise the error is
 * rethrown. Removed at sign-out.
 */
export async function loadWithSnapshot(uid: string, load: () => Promise<Cockpit>, kv: KeyValueStore, now = () => new Date()): Promise<Cockpit> {
  try {
    const cockpit = await load();
    kv.set(SNAPSHOT_KEY, JSON.stringify({ uid, at: now().toISOString(), cockpit } satisfies Snapshot));
    return cockpit;
  } catch (e) {
    if (!isNetworkError(e)) throw e;
    const snap = readSnapshot(kv);
    if (!snap || snap.uid !== uid) throw e;
    return { ...snap.cockpit, offlineSince: snap.at };
  }
}

function readSnapshot(kv: KeyValueStore): Snapshot | null {
  try {
    const s = JSON.parse(kv.get(SNAPSHOT_KEY) ?? 'null') as Snapshot | null;
    return s && typeof s.uid === 'string' && s.cockpit ? s : null;
  } catch {
    return null;
  }
}
