import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { exportPdf } from '@/app/actions';
import { useCockpitData, useToast } from '@/app/providers';
import { groupByLot, type AnalysedLine } from '@/domain/charges';
import { eur, signedEur } from '@/domain/format';
import type { VarianceKind } from '@/domain/types';
import { Button, Chip, Pill, Stat, cx, type ChipTone } from '@/ui/primitives';
import { PrintSummary } from './PrintSummary';

export const KIND_UI: Record<VarianceKind, { label: string; tone: ChipTone; color: string }> = {
  exact: { label: 'Exact', tone: 'success', color: 'var(--green-text)' },
  minor: { label: 'Écart mineur', tone: 'warning', color: 'var(--amber-text)' },
  big: { label: 'Écart significatif', tone: 'danger', color: 'var(--red-text)' },
};

function LineRow({ l, open, onToggle, showN1, multiLot }: { l: AnalysedLine; open: boolean; onToggle: () => void; showN1: boolean; multiLot: boolean }) {
  const subject = multiLot && l.lot ? `${l.name} (lot ${l.lot.number})` : l.name;
  const navigate = useNavigate();
  const say = useToast();
  const ui = KIND_UI[l.kind];
  const panelId = `line-${l.id}`;
  return (
    <div className={cx('line', open && 'is-open')} data-testid="charge-line">
      <button type="button" className="line__head" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <div className="line__main">
          <div className="line__name">{l.name}</div>
          <div className="line__meta">
            {l.sharesLabel} · facturé {eur(l.billed)} · attendu {eur(l.expected)}
          </div>
        </div>
        <div className="line__side">
          <div className="line__var" style={{ color: ui.color }}>
            {signedEur(l.variance)}
          </div>
          <Chip tone={ui.tone}>{ui.label}</Chip>
        </div>
      </button>
      {open && (
        <div className="line__body" id={panelId}>
          <p className="body-sm">{l.explanation}</p>
          {showN1 && (
            <div className="mono-muted">
              {l.previousBilled ? `Année précédente : ${eur(l.previousBilled)} → cette année : ${eur(l.billed)}` : 'Pas de donnée pour l’année précédente.'}
            </div>
          )}
          <div className="row-8 wrap">
            <Button size="sm" variant="secondary" onClick={() => say('Brouillon de question ajouté à votre export AG')}>
              Préparer une question au syndic
            </Button>
            <Button size="sm" variant="ghost" onClick={() => navigate(`/copro/assistant?q=${encodeURIComponent(`Pourquoi un écart sur ${subject} ?`)}`)}>
              Demander à l'assistant
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Analyse() {
  const { c, d } = useCockpitData();
  const say = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [filter, setFilter] = useState<'all' | 'gap'>('all');
  const [open, setOpen] = useState<string | null>(params.get('ligne'));
  const [showN1, setShowN1] = useState(false);
  const { analysis } = d;
  const visible = analysis.lines.filter((l) => filter === 'all' || l.kind !== 'exact');

  if (!analysis.lines.length)
    return (
      <div className="card empty">
        <p>Aucun appel de charges analysé pour l'instant.</p>
        <Button onClick={() => navigate('/importer')}>Importer un appel</Button>
      </div>
    );

  const onExport = async () => {
    const r = await exportPdf(`analyse-${d.currentCall?.label ?? 'charges'}.pdf`);
    if (r !== 'cancelled') say("Export PDF préparé pour l'assemblée générale");
  };

  return (
    <div className="stack-16">
      <div className="grid-stats">
        <Stat label="Facturé" value={eur(analysis.totalBilled)} testId="total-billed" />
        <Stat label="Attendu (tantièmes)" value={eur(analysis.totalExpected)} testId="total-expected" />
        <Stat label="Écart" value={signedEur(analysis.totalVariance)} tone="warning" testId="total-variance" />
      </div>
      <div className="toolbar no-print">
        <div className="row-8" role="group" aria-label="Filtrer les postes">
          <Pill active={filter === 'all'} onClick={() => setFilter('all')}>
            Tous les postes
          </Pill>
          <Pill active={filter === 'gap'} onClick={() => setFilter('gap')}>
            Écarts seulement
          </Pill>
        </div>
        <div className="row-8">
          <Pill active={showN1} tone="brand" onClick={() => setShowN1((v) => !v)}>
            Comparer à {(d.currentCall?.year ?? new Date().getFullYear()) - 1}
          </Pill>
          <Button variant="secondary" size="sm" onClick={onExport}>
            Export AG (PDF)
          </Button>
        </div>
      </div>
      <div className="stack-16 no-print">
        {groupByLot(visible, c.lots).map((g) => (
          <section key={g.lot?.id ?? 'other'} className="lot-group" aria-label={g.lot ? `Lot ${g.lot.number}` : 'Autres postes'}>
            {c.lots.length > 1 && (
              <div className="lot-group__head">
                <span className="lot-group__title">{g.lot ? `Lot ${g.lot.number} · ${g.lot.kind}` : 'Autres postes'}</span>
                <span className="mono-muted">
                  {eur(g.billed)} · écart {signedEur(g.variance)}
                </span>
              </div>
            )}
            {g.lines.map((l) => (
              <LineRow key={l.id} l={l} multiLot={c.lots.length > 1} open={open === l.id} showN1={showN1} onToggle={() => setOpen(open === l.id ? null : l.id)} />
            ))}
          </section>
        ))}
      </div>
      <PrintSummary />
    </div>
  );
}
