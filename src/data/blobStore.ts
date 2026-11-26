/**
 * Files kept on the device: documents imported in demo mode, offline copies in Supabase mode. IndexedDB stores Blobs
 * natively and works in browsers, the installed PWA and Electron (file://); when it is unavailable
 * (private mode, tests) an in-memory map keeps the session working.
 */
export interface BlobStore {
  put(key: string, blob: Blob): Promise<void>;
  get(key: string): Promise<Blob | null>;
  remove(key: string): Promise<void>;
}

export const memoryBlobStore = (): BlobStore => {
  const m = new Map<string, Blob>();
  return {
    put: async (k, b) => void m.set(k, b),
    get: async (k) => m.get(k) ?? null,
    remove: async (k) => void m.delete(k),
  };
};

const DB = 'mycockpitimo';
const STORE = 'files';

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
};

/**
 * `strict`: a failed write (quota, blocked storage) rejects instead of silently keeping the file in memory
 * for the session only; used for offline copies, whose whole point is to survive a restart.
 */
export const indexedDbBlobStore = ({ strict = false } = {}): BlobStore => {
  const fallback = memoryBlobStore();
  const available = typeof indexedDB !== 'undefined';
  return {
    put: async (k, b) => {
      if (strict) {
        if (!available) throw new Error('Stockage indisponible sur cet appareil.');
        await run('readwrite', (s) => s.put(b, k));
        return;
      }
      await fallback.put(k, b);
      if (available) await run('readwrite', (s) => s.put(b, k)).catch(() => undefined);
    },
    get: async (k) => {
      if (available) {
        const b = await run<Blob | undefined>('readonly', (s) => s.get(k)).catch(() => undefined);
        if (b) return b;
      }
      return fallback.get(k);
    },
    remove: async (k) => {
      await fallback.remove(k);
      if (available) await run('readwrite', (s) => s.delete(k)).catch(() => undefined);
    },
  };
};
