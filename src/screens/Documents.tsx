import { useState } from 'react';
import { openFile } from '@/app/actions';
import { useCockpitData, useRepo, useRepoMutation, useToast } from '@/app/providers';
import { safeStorage } from '@/data/storage';
import { dateShort, fileSize } from '@/domain/format';
import { DOCUMENT_CATEGORIES, guessCategory, nameFromFile, validateDocument, type DocumentInput } from '@/domain/coproData';
import type { CoproDocument, DocumentCategory } from '@/domain/types';
import { Button, Pill, cx } from '@/ui/primitives';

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

/** Import card: a PDF from the device, its name, category and date (guessed from the file, editable). */
function DocumentImport({ onDone }: { onDone: () => void }) {
  const say = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('AG');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const add = useRepoMutation((r, v: { file: File; meta: DocumentInput }) => r.addDocument(v.file, v.meta));

  const pick = (f: File | null) => {
    setFile(f);
    setError('');
    if (!f) return;
    setName(nameFromFile(f.name));
    setCategory(guessCategory(f.name));
    if (f.lastModified) setDate(new Date(f.lastModified).toISOString().slice(0, 10));
  };
  const submit = () => {
    const meta = { name, category, date };
    const err = validateDocument(file, meta);
    if (err) return setError(err);
    add.mutate(
      { file: file!, meta },
      {
        onSuccess: () => {
          say('Document ajouté');
          onDone();
        },
        onError: (e) => setError(e.message),
      },
    );
  };

  return (
    <div className="card stack-12" data-testid="document-import">
      <label className="field">
        Fichier PDF
        <input type="file" accept="application/pdf,.pdf" data-testid="document-file" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
      </label>
      <label className="field">
        Nom
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. PV assemblée générale 2026" />
      </label>
      <div className="form-row">
        <label className="field grow">
          Catégorie
          <select className="input" aria-label="Catégorie" value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)}>
            {DOCUMENT_CATEGORIES.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      <div className="row-8">
        <Button onClick={submit} disabled={add.isPending}>
          {add.isPending ? 'Envoi…' : 'Ajouter'}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Annuler
        </Button>
      </div>
    </div>
  );
}

const EMPTY_TEXT = "Aucun document. Ajoutez le règlement, les PV d'AG ou les contrats en PDF.";

export function Documents() {
  const { c } = useCockpitData();
  const repo = useRepo();
  const say = useToast();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<(typeof CATS)[number]>('Tous');
  const [importing, setImporting] = useState(false);
  const offline = useOffline();
  const remove = useRepoMutation((r, id: string) => r.deleteDocument(id));
  const docs = c.documents.filter((d) => (cat === 'Tous' || d.category === cat) && d.name.toLowerCase().includes(q.trim().toLowerCase()));

  const open = async (d: CoproDocument) => {
    try {
      const file = await repo.getDocumentFile(d);
      if (!file) return say("Fichier non disponible (document d'exemple)");
      openFile(file, `${d.name}.pdf`);
    } catch {
      say("Impossible d'ouvrir le document (hors ligne ?)");
    }
  };
  const del = (d: CoproDocument) => {
    if (!window.confirm(`Supprimer « ${d.name} » ?`)) return;
    remove.mutate(d.id, { onSuccess: () => say('Document supprimé'), onError: () => say('Suppression impossible') });
  };

  return (
    <div className="stack-14">
      <div className="row-8">
        <input className="input input--lg grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un document" aria-label="Rechercher un document" />
        {!importing && (
          <Button style={{ height: 48 }} onClick={() => setImporting(true)}>
            Ajouter un PDF
          </Button>
        )}
      </div>
      {importing && <DocumentImport onDone={() => setImporting(false)} />}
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
              <button type="button" className="doc-row__open grow min0" onClick={() => open(d)} aria-label={`Ouvrir ${d.name}`}>
                <div className="list-row__title">{d.name}</div>
                <div className="muted-xs">
                  {dateShort(d.date)} · {fileSize(d.sizeBytes)}
                </div>
              </button>
              <button
                type="button"
                className={cx('pill pill--sm', off && 'pill--on-success')}
                aria-pressed={off}
                onClick={async () => say((await offline.toggle(d)) ? 'Disponible hors ligne' : 'Retiré du mode hors ligne')}
              >
                {off ? 'Hors ligne ✓' : 'Télécharger'}
              </button>
              <button type="button" className="icon-btn icon-btn--sm" aria-label={`Supprimer ${d.name}`} onClick={() => del(d)}>
                ×
              </button>
            </div>
          );
        })}
        {docs.length === 0 && <div className="empty-row">{c.documents.length ? 'Aucun document ne correspond.' : EMPTY_TEXT}</div>}
      </div>
    </div>
  );
}
