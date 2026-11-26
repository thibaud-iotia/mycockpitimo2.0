import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { exportPdf } from '@/app/actions';
import { useCockpitData, useRepoMutation, useToast } from '@/app/providers';
import { dateTimeLong, daysBetween, eur } from '@/domain/format';
import { resolutionImpact, type ImpactResult } from '@/domain/insights';
import type { Rsvp, VoteChoice } from '@/domain/types';
import { Button, Chip, Pill, type ChipTone } from '@/ui/primitives';
import { PrintSummary } from './PrintSummary';

const RSVPS: Rsvp[] = ['Présent', 'Procuration', 'Absent'];
const CHOICES: VoteChoice[] = ['Pour', 'Contre', 'Abstention'];
const VOTE_TONE: Record<VoteChoice, ChipTone> = { Pour: 'success', Contre: 'danger', Abstention: 'neutral' };

export const impactText = (i: ImpactResult) => {
  if (i.kind === 'none') return 'Aucun coût supplémentaire';
  if (i.kind === 'budget') return `environ ${i.total >= 0 ? '+' : ''}${eur(i.total)} par an`;
  if (i.installments && i.perInstallment) return `votre quote-part : ${eur(i.total)}, étalée sur ${i.installments} appels de ${eur(i.perInstallment)}`;
  return `votre quote-part : ${eur(i.total)}`;
};

export function Assembly() {
  const { c, d } = useCockpitData();
  const say = useToast();
  const navigate = useNavigate();
  const ag = c.assembly;
  const [open, setOpen] = useState<string | null>(ag?.resolutions[1]?.id ?? ag?.resolutions[0]?.id ?? null);
  const rsvp = useRepoMutation((r, v: Rsvp) => r.setRsvp(ag!.id, v));
  const vote = useRepoMutation((r, v: { id: string; choice: VoteChoice }) => r.setVote(v.id, v.choice));

  if (!ag)
    return (
      <div className="card empty stack-12">
        <p>Aucune assemblée générale n'est planifiée pour le moment.</p>
        <div>
          <Button onClick={() => navigate('/copro/ag/modifier')}>Planifier une AG</Button>
        </div>
      </div>
    );
  const days = daysBetween(new Date(), ag.scheduledAt);

  const onExport = async () => {
    const r = await exportPdf('synthese-assemblee-generale.pdf');
    if (r !== 'cancelled') say("Export PDF préparé pour l'assemblée générale");
  };

  return (
    <div className="stack-16">
      <div className="ag-hero theme-dark no-print">
        <div className="eyebrow">Prochaine assemblée générale</div>
        <div className="ag-hero__date">{dateTimeLong(ag.scheduledAt)}</div>
        <div className="body-sm">
          {ag.location} · <b className="strong">{days > 0 ? `dans ${days} jours` : days === 0 ? "aujourd'hui" : 'passée'}</b>
        </div>
        <div className="pills" role="group" aria-label="Votre présence">
          {RSVPS.map((r) => (
            <Pill
              key={r}
              size="lg"
              tone="brand"
              active={ag.rsvp === r}
              onClick={async () => {
                await rsvp.mutateAsync(r);
                say('Réponse enregistrée : ' + r.toLowerCase());
              }}
            >
              {r}
            </Pill>
          ))}
        </div>
      </div>
      <div className="row-between no-print">
        <h2 className="card__title">Résolutions à voter</h2>
        <div className="row-8">
          <Button variant="ghost" size="sm" onClick={() => navigate('/copro/ag/modifier')}>
            Modifier
          </Button>
          <Button variant="secondary" size="sm" onClick={onExport}>
            Exporter ma synthèse
          </Button>
        </div>
      </div>
      <div className="stack-10 no-print">
        {ag.resolutions.map((r, i) => {
          const isOpen = open === r.id;
          return (
            <div key={r.id} className="card card--flush" data-testid="resolution">
              <button type="button" className="reso__head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
                <span className="reso__n">{i + 1}</span>
                <span>
                  <span className="list-row__title">{r.title}</span>
                  <span className="muted-xs block">{r.subtitle}</span>
                </span>
                <Chip tone={r.vote ? VOTE_TONE[r.vote] : 'muted'}>{r.vote ?? 'À décider'}</Chip>
              </button>
              {isOpen && (
                <div className="reso__body">
                  {r.explanation && <p className="body-sm">{r.explanation}</p>}
                  <div className="note note--warning">
                    Pour vous : <b>{impactText(resolutionImpact(r.impact, c.lots, d.annualCharges))}</b>
                  </div>
                  <div className="pills" role="group" aria-label={`Votre vote : ${r.title}`}>
                    {CHOICES.map((ch) => (
                      <Pill key={ch} active={r.vote === ch} onClick={() => vote.mutate({ id: r.id, choice: ch })}>
                        {ch}
                      </Pill>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <PrintSummary />
    </div>
  );
}
