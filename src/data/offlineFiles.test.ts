import { memoryBlobStore } from './blobStore';
import { OfflineFiles } from './offlineFiles';
import { memoryStore } from './storage';

const readText = (b: Blob) =>
  new Promise<string>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.readAsText(b);
  });

describe('offline files', () => {
  it('keeps a copy, flags documents and forgets them', async () => {
    const kv = memoryStore();
    const off = new OfflineFiles(kv, memoryBlobStore(), 'k');
    await off.keep('a', new Blob(['%PDF a']));
    await off.keep('b', null);
    expect([...off.ids()]).toEqual(['a', 'b']);
    expect(await readText((await off.get('a'))!)).toBe('%PDF a');
    expect(await off.get('b')).toBeNull();
    expect(off.mark([{ id: 'a' }, { id: 'c' }])).toEqual([
      { id: 'a', offline: true },
      { id: 'c', offline: false },
    ]);

    await off.prune(['b']);
    expect([...off.ids()]).toEqual(['b']);
    expect(await off.get('a')).toBeNull();

    await off.keep('d', new Blob(['d']));
    await off.clear();
    expect(off.ids().size).toBe(0);
    expect(kv.get('k')).toBeNull();
  });

  it('ignores a corrupted list', () => {
    const kv = memoryStore();
    kv.set('k', '{oops');
    expect(new OfflineFiles(kv, memoryBlobStore(), 'k').ids().size).toBe(0);
    kv.set('k', '{"a":1}');
    expect(new OfflineFiles(kv, memoryBlobStore(), 'k').ids().size).toBe(0);
  });

  it('does not flag a document whose copy could not be written', async () => {
    const failing = { ...memoryBlobStore(), put: () => Promise.reject(new Error('quota')) };
    const off = new OfflineFiles(memoryStore(), failing, 'k');
    await expect(off.keep('a', new Blob(['x']))).rejects.toThrow('quota');
    expect(off.ids().size).toBe(0);
  });
});
