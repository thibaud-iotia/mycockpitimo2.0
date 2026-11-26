/** Minimal key/value store. localStorage can throw (private mode, blocked storage), so every access is guarded. */
export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export const memoryStore = (): KeyValueStore => {
  const m = new Map<string, string>();
  return {
    get: (k) => m.get(k) ?? null,
    set: (k, v) => void m.set(k, v),
    remove: (k) => void m.delete(k),
  };
};

export const safeStorage = (): KeyValueStore => {
  const fallback = memoryStore();
  const ls = (): Storage | null => {
    try {
      return typeof window !== 'undefined' ? window.localStorage : null;
    } catch {
      return null;
    }
  };
  return {
    get: (k) => {
      try {
        return ls()?.getItem(k) ?? fallback.get(k);
      } catch {
        return fallback.get(k);
      }
    },
    set: (k, v) => {
      try {
        ls()?.setItem(k, v);
      } catch {
        /* quota / blocked */
      }
      fallback.set(k, v);
    },
    remove: (k) => {
      try {
        ls()?.removeItem(k);
      } catch {
        /* ignore */
      }
      fallback.remove(k);
    },
  };
};
