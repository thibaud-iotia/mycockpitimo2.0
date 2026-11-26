import { createSeed } from './seed';
import { isNetworkError, loadWithSnapshot, SNAPSHOT_KEY } from './snapshot';
import { memoryStore } from './storage';

const now = () => new Date('2026-11-26T09:30:00Z');
const offline = () => Promise.reject(new Error('TypeError: Failed to fetch'));

describe('cockpit snapshot', () => {
  it('serves the last copy of the same user when the network is down', async () => {
    const kv = memoryStore();
    const seed = createSeed();
    expect(await loadWithSnapshot('u1', async () => seed, kv, now)).toBe(seed);

    const c = await loadWithSnapshot('u1', offline, kv, now);
    expect(c.offlineSince).toBe('2026-11-26T09:30:00.000Z');
    expect(c.account.balanceDue).toBe(seed.account.balanceDue);

    await expect(loadWithSnapshot('u2', offline, kv, now)).rejects.toThrow('Failed to fetch');
  });

  it('rethrows data or session errors and missing copies', async () => {
    const kv = memoryStore();
    await loadWithSnapshot('u1', async () => createSeed(), kv, now);
    await expect(loadWithSnapshot('u1', () => Promise.reject(new Error('permission denied')), kv, now)).rejects.toThrow('permission denied');
    kv.set(SNAPSHOT_KEY, 'not json');
    await expect(loadWithSnapshot('u1', offline, kv, now)).rejects.toThrow('Failed to fetch');
  });

  it('recognises network failures', () => {
    expect(isNetworkError(new Error('NetworkError when attempting to fetch resource.'))).toBe(true);
    expect(isNetworkError(new Error('Load failed'))).toBe(true);
    expect(isNetworkError(new Error('JWT expired'))).toBe(false);
  });
});
