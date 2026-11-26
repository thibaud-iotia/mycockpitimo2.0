import type { BlobStore } from './blobStore';
import type { KeyValueStore } from './storage';

const PREFIX = 'offline:';

/**
 * Documents kept available offline on this device: the ids in the key/value store, the file bytes in a
 * BlobStore (IndexedDB). In demo mode files already live on the device, so only the flag is kept (blob null).
 * Everything is per device and wiped at sign-out (Supabase mode).
 */
export class OfflineFiles {
  constructor(
    private kv: KeyValueStore,
    private blobs: BlobStore,
    private key = 'mci_offline_docs',
  ) {}

  ids(): Set<string> {
    try {
      const v = JSON.parse(this.kv.get(this.key) ?? '[]') as unknown;
      return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    } catch {
      return new Set();
    }
  }

  private save(ids: Set<string>) {
    if (ids.size) this.kv.set(this.key, JSON.stringify([...ids]));
    else this.kv.remove(this.key);
  }

  /** Mark the document as offline; with a blob, keep a copy of the file (written before the flag). */
  async keep(id: string, blob: Blob | null) {
    if (blob) await this.blobs.put(PREFIX + id, blob);
    this.save(this.ids().add(id));
  }

  async drop(id: string) {
    const ids = this.ids();
    ids.delete(id);
    this.save(ids);
    await this.blobs.remove(PREFIX + id);
  }

  /** The kept copy of the file, null when the document is not offline or only flagged. */
  async get(id: string): Promise<Blob | null> {
    return this.ids().has(id) ? this.blobs.get(PREFIX + id) : null;
  }

  /** Adds `offline` to each document (the flag the screen shows). */
  mark<T extends { id: string }>(docs: T[]): (T & { offline: boolean })[] {
    const ids = this.ids();
    return docs.map((d) => ({ ...d, offline: ids.has(d.id) }));
  }

  /** Forget documents that no longer exist (deleted from another device). */
  async prune(existing: Iterable<string>) {
    const keep = new Set(existing);
    await Promise.all([...this.ids()].filter((id) => !keep.has(id)).map((id) => this.drop(id)));
  }

  async clear() {
    const ids = [...this.ids()];
    this.kv.remove(this.key);
    await Promise.all(ids.map((id) => this.blobs.remove(PREFIX + id)));
  }
}
