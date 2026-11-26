import { useState } from 'react';
import { useCockpitData, useToast } from '@/app/providers';
import { safeStorage } from '@/data/storage';
import { dateShort, fileSize } from '@/domain/format';
import type { CoproDocument, DocumentCategory } from '@/domain/types';
import { Pill, cx } from '@/ui/primitives';

const CATS: ('Tous' | DocumentCategory)[] = ['Tous', 'AG', 'Contrats', 'Diagnostics', 'Règlement', 'Appels'];
const TONE: Record<DocumentCategory, [string, string]> = {
  AG: ['var(--info-subtle)', 'var(--blue-300)'],
  Contrats: ['var(--warning-subtle)', 'var(--amber-text)'],
  Diagnostics: ['var(--success-subtle)', 'var(--green-text)'],
  Règlement: ['var(--brand-subtle)', 'var(--red-text)'],
  Appels: ['var(--surface-inset)', 'var(--text-heading)'],
};
const tag = (cat: DocumentCategory) => (cat === 'Règlement' ? 'RC' : cat.slice(0, 2).toUpperCase());

const OFFLINE_KEY = 'mci_offline_docs';
const store = safeStorage();
const CACHE = 'mci-documents';

/** Offline availability is per device: ids in localStorage + file bytes in Cache Storage when a URL exists. */
function useOffline() {
  const [ids, setIds] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(store.get(OFFLINE_KEY) ?? '[]') as string[]);
    } catch {
      return new Set();
    }
  });
  const toggle = async (doc: CoproDocument) => {
    const next = new Set(ids);
    const on = !next.has(doc.id);
    if (on) next.add(doc.id);
    else next.delete(doc.id);
    setIds(next);
    store.set(OFFLINE_KEY, JSON.stringify([...next]));
    if (doc.url && 'caches' in window) {
      try {
        const cache = await caches.open(CACHE);
        if (on) await cache.add(doc.url);
        else await cache.delete(doc.url);
      } catch {
        /* network or quota error: the flag stays, the file will be fetched online */
      }
    }
    return on;
  };
  return { ids, toggle };
}

export function Documents() {
  const { c } = useCockpitData();
  const say = useToast();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<(typeof CATS)[number]>('Tous');
  const offline = useOffline();
  const docs = c.documents.filter((d) => (cat === 'Tous' || d.category === cat) && d.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="stack-14">
      <input className="input input--lg" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un document" aria-label="Rechercher un document" />
      <div className="pills" role="group" aria-label="Catégories">
        {CATS.map((x) => (
          <Pill key={x} active={cat === x} onClick={() => setCat(x)}>
            {x}
          </Pill>
        ))}
      </div>
      <div className="card card--list">
        {docs.map((d) => {
          const off = offline.ids.has(d.id);
          const [tint, ink] = TONE[d.category];
          return (
            <div key={d.id} className="doc-row" data-testid="doc-row">
              <div className="doc-row__tag" style={{ background: tint, color: ink }}>
                {tag(d.category)}
              </div>
              <div className="grow min0">
                <div className="list-row__title">{d.name}</div>
                <div className="muted-xs">
                  {dateShort(d.date)} · {fileSize(d.sizeBytes)}
                </div>
              </div>
              <button
                type="button"
                className={cx('pill pill--sm', off && 'pill--on-success')}
                aria-pressed={off}
                onClick={async () => say((await offline.toggle(d)) ? 'Disponible hors ligne' : 'Retiré du mode hors ligne')}
              >
                {off ? 'Hors ligne ✓' : 'Télécharger'}
              </button>
            </div>
          );
        })}
        {docs.length === 0 && <div className="empty-row">Aucun document ne correspond.</div>}
      </div>
    </div>
  );
}
