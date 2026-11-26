import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { copyText } from '@/app/actions';
import { useCockpitData, useRepo, useRepoMutation, useToast } from '@/app/providers';
import type { ImportResult } from '@/data';
import { analyseLine } from '@/domain/charges';
import { dateLong, dateShort, eur, fileSize, signedEur } from '@/domain/format';
import { ImportFormatError, readChargeCall, type ParsedChargeCall } from '@/domain/import';
import { planImport, type ImportPlan } from '@/domain/import/apply';
import { Icon } from '@/ui/Icon';
import { Button, Card, CardTitle, Chip, ProgressBar } from '@/ui/primitives';
import { KIND_UI } from './Analyse';

type State =
  | { kind: 'idle' }
  | { kind: 'reading'; file: string }
  | { kind: 'review'; file: File; parsed: ParsedChargeCall }
  | { kind: 'saving'; pct: number; phase: 'upload' | 'save'; file: string }
  | { kind: 'done'; result: ImportResult }
  | { kind: 'error'; message: string };

const ACCEPT = 'application/pdf,image/*,.heic';

/** URL an iOS Shortcut opens after sharing a file ("Ouvrir les URL"). */
export const shortcutUrl = () => `${window.location.origin}${window.location.pathname}#/importer?source=raccourci`;

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

function Review({ parsed, plan, mode, onSave, onCancel }: { parsed: ParsedChargeCall; plan: ImportPlan; mode: 'demo' | 'supabase'; onSave: () => void; onCancel: () => void }) {
  const { c } = useCockpitData();
  const blocked = plan.building === 'other' && mode === 'supabase';
  const failed = parsed.checks.filter((x) => !x.ok);
  const period =
    parsed.periodStart && parsed.periodEnd ? `du ${dateShort(parsed.periodStart)} au ${dateShort(parsed.periodEnd)}` : parsed.issueDate ? `émis le ${dateShort(parsed.issueDate)}` : '';
  const lots = parsed.lots.map((lot, li) => {
    const lines = lot.lines.map((l, i) =>
      analyseLine({ id: `${li}-${i}`, lotId: '', fund: l.fund, name: l.name, sharesNum: l.sharesNum, sharesDen: l.sharesDen, posteTotal: l.posteTotal, billed: l.billed, previousBilled: 0, explanation: '' }),
    );
    return { lot, lines };
  });
  const all = lots.flatMap((x) => x.lines);
  const big = all.filter((l) => l.kind === 'big').length;

  return (
    <div className="span-all stack-16" data-testid="import-review">
      <Card className="stack-12">
        <div className="row-between wrap">
          <div className="stack-4">
            <div className="muted-label">{parsed.syndic.name || 'Appel de fonds'}</div>
            <div className="card__title card__title--lg">
              {parsed.callLabel} {period}
            </div>
            <div className="muted-sm">
              {parsed.building.name}
              {parsed.building.reference && ` · immeuble ${parsed.building.reference}`}
              {parsed.owner.reference && ` · copropriétaire ${parsed.owner.reference}`}
            </div>
          </div>
          <div className="stack-4 review-total">
            <div className="muted-xs">Total de l'appel</div>
            <div className="big-amount big-amount--md" data-testid="review-total">
              {eur(plan.amount)}
            </div>
            {parsed.totals.alur !== null && <div className="mono-muted">dont fonds ALUR {eur(parsed.totals.alur)}</div>}
          </div>
        </div>

        {plan.building === 'other' && (
          <div className={blocked ? 'note note--danger' : 'note note--warning'} role={blocked ? 'alert' : undefined}>
            Cet appel concerne l'immeuble <b>{parsed.building.name || parsed.building.reference}</b>, pas « {c.copro.name} ».{' '}
            {blocked ? 'Il ne peut pas être ajouté à votre copropriété.' : 'En mode démo, ses données remplacent celles de la démonstration.'}
          </div>
        )}
        {plan.building === 'new' && <div className="note note--info">Premier import : le nom de la copropriété et vos lots sont repris de ce document.</div>}
        {plan.building === 'same' && !plan.becomesCurrent && (
          <div className="note note--info">Cet appel est plus ancien que celui affiché dans l'analyse : il sera ajouté à l'historique.</div>
        )}

        <ul className="checks" aria-label="Vérifications du document">
          {parsed.checks.map((x) => (
            <li key={x.id} className={x.ok ? 'is-ok' : 'is-ko'}>
              <span aria-hidden>{x.ok ? '✓' : '!'}</span>
              <span>
                {x.label}
                {x.detail && <span className="muted"> · {x.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
        {failed.length > 0 && <p className="body-xs">Certains totaux ne correspondent pas : vérifiez les montants ci-dessous avec votre document avant d'enregistrer.</p>}
      </Card>

      {lots.map(({ lot, lines }) => (
        <Card key={lot.number} className="stack-10">
          <div className="row-between wrap">
            <CardTitle>
              Lot {lot.number} · {lot.kind}
            </CardTitle>
            <div className="row-8">
              {plan.newLots.includes(lot.number) && <Chip tone="neutral">Nouveau lot</Chip>}
              {lot.total !== null && <b className="amount-sm">{eur(lot.total)}</b>}
            </div>
          </div>
          {lot.description && <div className="muted-xs">{lot.description}</div>}
          <div className="table-scroll">
            <table className="review-table">
              <thead>
                <tr>
                  <th>Poste</th>
                  <th className="num hide-sm">À répartir</th>
                  <th className="num hide-sm">Clé</th>
                  <th className="num">Facturé</th>
                  <th className="num">Écart</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.id} data-testid="review-line">
                    <td>
                      {l.name}
                      {l.fund === 'alur' && <span className="muted-2xs"> · ALUR</span>}
                      <div className="mono-muted show-sm">
                        {l.sharesLabel} de {eur(l.posteTotal)}
                      </div>
                    </td>
                    <td className="num hide-sm">{eur(l.posteTotal)}</td>
                    <td className="num hide-sm">{l.sharesLabel}</td>
                    <td className="num">{eur(l.billed)}</td>
                    <td className="num" style={{ color: KIND_UI[l.kind].color }} title={KIND_UI[l.kind].label}>
                      {signedEur(l.variance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}

      {parsed.statement && (
        <Card className="stack-10">
          <CardTitle>Relevé de compte</CardTitle>
          <div className="row-between body-sm">
            <span>{plural(parsed.statement.entries.length, 'opération')}</span>
            {parsed.statement.amountDue !== null && (
              <span>
                {parsed.statement.amountDue >= 0 ? 'Montant à payer' : 'Solde en votre faveur'} : <b className="strong">{eur(Math.abs(parsed.statement.amountDue))}</b>
                {parsed.statement.dueDate && ` pour le ${dateLong(parsed.statement.dueDate)}`}
              </span>
            )}
          </div>
        </Card>
      )}

      <div className="row-10 wrap review-actions">
        <Button onClick={onSave} disabled={blocked}>
          Enregistrer l'appel
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Annuler
        </Button>
        <span className="muted-sm">
          {plural(plan.lineCount, 'poste')} · {plural(big, 'écart significatif')}
        </span>
      </div>
    </div>
  );
}

export function Import() {
  const { c } = useCockpitData();
  const repo = useRepo();
  const navigate = useNavigate();
  const say = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [showShortcut, setShowShortcut] = useState(false);
  const importer = useRepoMutation((r, v: { file: File; parsed: ParsedChargeCall }) =>
    r.importChargeCall(v.file, v.parsed, (pct, phase) => setState({ kind: 'saving', pct, phase, file: v.file.name })),
  );
  const plan = useMemo(() => (state.kind === 'review' ? planImport(c, state.parsed) : null), [c, state]);

  const reset = () => {
    if (fileRef.current) fileRef.current.value = '';
    if (photoRef.current) photoRef.current.value = '';
  };

  const onFile = async (files: FileList | null) => {
    const file = files?.[0];
    reset();
    if (!file) return;
    if (file.size > 20_000_000) {
      setState({ kind: 'error', message: 'Fichier trop volumineux (20 Mo maximum).' });
      return;
    }
    setState({ kind: 'reading', file: file.name });
    try {
      setState({ kind: 'review', file, parsed: await readChargeCall(file) });
    } catch (e) {
      setState({ kind: 'error', message: e instanceof ImportFormatError ? e.message : 'Lecture du document impossible.' });
    }
  };

  const save = async () => {
    if (state.kind !== 'review') return;
    const { file, parsed } = state;
    setState({ kind: 'saving', pct: 0, phase: 'upload', file: file.name });
    try {
      setState({ kind: 'done', result: await importer.mutateAsync({ file, parsed }) });
    } catch (e) {
      setState({ kind: 'error', message: (e as Error).message });
    }
  };

  const addShortcut = async () => {
    setShowShortcut(true);
    if (await copyText(shortcutUrl())) say('Lien du raccourci copié');
  };

  if (state.kind === 'review' && plan)
    return (
      <div className="grid-auto">
        <Review parsed={state.parsed} plan={plan} mode={repo.mode} onSave={save} onCancel={() => setState({ kind: 'idle' })} />
      </div>
    );

  return (
    <div className="grid-auto">
      <div className="span-all dropzone">
        {(state.kind === 'idle' || state.kind === 'error') && (
          <>
            <div className="dropzone__icon">
              <Icon name="upload" size={26} />
            </div>
            <div className="card__title card__title--lg">Importez votre appel de charges</div>
            <p className="body-sm dropzone__text">Le PDF envoyé par votre syndic. Nous lisons les postes et les tantièmes sur votre appareil, rien n'est envoyé à un tiers.</p>
            {state.kind === 'error' && (
              <div className="form-error" role="alert">
                {state.message}
              </div>
            )}
            <div className="row-10 center wrap">
              <Button onClick={() => fileRef.current?.click()}>Choisir un fichier</Button>
              <Button variant="secondary" onClick={() => photoRef.current?.click()}>
                Prendre en photo
              </Button>
            </div>
            <input ref={fileRef} type="file" accept={ACCEPT} hidden data-testid="file-input" onChange={(e) => onFile(e.target.files)} />
            <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden data-testid="photo-input" onChange={(e) => onFile(e.target.files)} />
          </>
        )}
        {state.kind === 'reading' && (
          <>
            <div className="card__title card__title--lg">Lecture des postes et des tantièmes…</div>
            <div className="mono-muted">{state.file}</div>
          </>
        )}
        {state.kind === 'saving' && (
          <>
            <div className="card__title card__title--lg">{state.phase === 'upload' ? 'Envoi du fichier…' : 'Enregistrement…'}</div>
            <div className="dropzone__bar">
              <ProgressBar value={state.pct} label="Progression de l'import" />
            </div>
            <div className="mono-muted">{state.file}</div>
          </>
        )}
        {state.kind === 'done' && (
          <>
            <div className="dropzone__ok">✓</div>
            <div className="card__title card__title--lg">Analyse terminée</div>
            <p className="body-sm">
              {plural(state.result.lineCount, 'poste')} lu{state.result.lineCount > 1 ? 's' : ''} · {plural(state.result.bigCount, 'écart significatif')} détecté
              {state.result.bigCount > 1 ? 's' : ''}
            </p>
            <Button onClick={() => navigate('/analyse')}>Voir l'analyse</Button>
          </>
        )}
      </div>

      <Card className="stack-12">
        <CardTitle>Depuis votre iPhone</CardTitle>
        <ol className="steps-list">
          <li>Ajoutez le raccourci « Envoyer à Mycockpit »</li>
          <li>Dans Mail, Fichiers ou Photos : Partager</li>
          <li>Choisissez le raccourci. L'analyse démarre seule.</li>
        </ol>
        <div>
          <Button variant="secondary" size="sm" onClick={addShortcut}>
            Ajouter le raccourci
          </Button>
        </div>
        {showShortcut && (
          <div className="note note--info" data-testid="shortcut-help">
            Dans l'app Raccourcis : nouveau raccourci, activez « Afficher dans la feuille de partage », puis action « Ouvrir les URL » avec :
            <code className="code-url">{shortcutUrl()}</code>
          </div>
        )}
      </Card>

      <Card className="stack-4">
        <CardTitle>Imports précédents</CardTitle>
        {c.imports.length === 0 && <p className="body-sm">Aucun import pour l'instant.</p>}
        {c.imports.map((f) => (
          <div key={f.id} className="list-row" data-testid="import-row">
            <div className="min0">
              <div className="list-row__title ellipsis">{f.fileName}</div>
              <div className="muted-xs">
                {dateShort(f.createdAt)} · {fileSize(f.sizeBytes)}
              </div>
            </div>
            <Chip tone={f.status === 'analysed' ? 'success' : f.status === 'pending' ? 'warning' : 'danger'}>
              {f.status === 'analysed' ? 'Analysé' : f.status === 'pending' ? 'En cours' : 'Échec'}
            </Chip>
          </div>
        ))}
      </Card>
    </div>
  );
}
