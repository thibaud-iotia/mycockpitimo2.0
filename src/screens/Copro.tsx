import { useNavigate } from 'react-router-dom';
import { useCockpitData } from '@/app/providers';
import { eurRound, pctInt } from '@/domain/format';
import { budgetSplit, worksFundRatio } from '@/domain/insights';
import { Icon, type IconName } from '@/ui/Icon';
import { Badge, Button, Card, CardTitle, ProgressBar, ProgressRing } from '@/ui/primitives';

const HUB: { to: string; label: string; sub: string; icon: IconName }[] = [
  { to: 'assistant', label: 'Assistant', sub: 'Comprenez un écart, rédigez au syndic', icon: 'chat' },
  { to: 'documents', label: 'Documents', sub: 'PV, contrats, règlement, hors ligne', icon: 'file' },
  { to: 'ag', label: 'Assemblée générale', sub: 'Résolutions, impact, votre vote', icon: 'list' },
  { to: 'signalements', label: 'Signalements', sub: 'Un problème ? Photo et suivi', icon: 'alert' },
  { to: 'tendances', label: 'Tendances', sub: 'Vos charges depuis 2022', icon: 'trend' },
];

const healthValue = (key: string, ratio: number) =>
  key === 'unpaid' ? `${pctInt(ratio)} des charges` : key === 'fund' ? `${pctInt(ratio)} de l'objectif` : pctInt(ratio);

export function Copro() {
  const { c, d } = useCockpitData();
  const navigate = useNavigate();
  const fundRatio = worksFundRatio(c.account);
  const split = budgetSplit(c.budgetItems);
  const since = c.annualTotals[0] ? d.yearLabel(c.annualTotals[0].year) : undefined;

  return (
    <div className="grid-auto">
      <div className="span-all grid-hub">
        {HUB.map((h) => (
          <button key={h.to} type="button" className="card hub-card" onClick={() => navigate(`/copro/${h.to}`)}>
            <span className="hub-card__icon">
              <Icon name={h.icon} />
            </span>
            <span className="hub-card__label">{h.label}</span>
            <span className="hub-card__sub">{h.to === 'tendances' && since ? `Vos charges depuis ${since}` : h.sub}</span>
          </button>
        ))}
      </div>

      <Card className="stack-16">
        <div className="row-18">
          <ProgressRing value={d.health.score} tone="accent" size={104} label={String(d.health.score)} sublabel="/100" />
          <div>
            <div className="card__title card__title--lg">{c.copro.name}</div>
            <p className="body-sm">Score de santé calculé sur {d.health.criteria.length} critères.</p>
            <button type="button" className="link-btn" onClick={() => navigate('/copro/budget')}>
              Mettre à jour les chiffres
            </button>
          </div>
        </div>
        {d.health.criteria.map((h) => (
          <div key={h.key} className="stack-6">
            <div className="row-between body-sm">
              <span className="strong">{h.label}</span>
              <span className="muted">{healthValue(h.key, h.ratio)}</span>
            </div>
            <div className="meter">
              <div className="meter__fill" style={{ width: h.score + '%', background: h.score >= 75 ? 'var(--green-400)' : 'var(--amber-400)' }} />
            </div>
          </div>
        ))}
      </Card>

      <Card className="stack-14">
        <div className="row-between">
          <CardTitle>Fonds travaux ALUR</CardTitle>
          <Badge tone={fundRatio >= 0.5 ? 'success' : 'warning'}>{fundRatio >= 0.5 ? 'Conforme' : 'À surveiller'}</Badge>
        </div>
        <div className="big-amount big-amount--md">{eurRound(c.account.worksFundBalance)}</div>
        <div className="muted-xs">Votre quote-part cumulée · objectif légal 5 % du budget</div>
        <ProgressBar value={fundRatio * 100} tone="accent" label="Fonds travaux" />
        <div className="row-between mono-muted">
          <span>{pctInt(fundRatio)}</span>
          <span>objectif {eurRound(c.account.worksFundTarget)}</span>
        </div>
      </Card>

      {split.length === 0 && (
        <Card className="span-all stack-12">
          <CardTitle>Où va votre argent</CardTitle>
          <p className="body-sm">Saisissez le budget prévisionnel voté en AG pour voir sa répartition.</p>
          <div>
            <Button onClick={() => navigate('/copro/budget')}>Saisir le budget</Button>
          </div>
        </Card>
      )}
      {split.length > 0 && (
        <Card className="span-all stack-14">
          <div className="row-between">
            <CardTitle>Où va votre argent</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => navigate('/copro/budget')}>
              Modifier
            </Button>
          </div>
          {split.map((s) => (
            <div key={s.label} className="split-row">
              <span className="strong">{s.label}</span>
              <div className="meter meter--lg">
                <div className="meter__fill" style={{ width: s.ratio * 100 + '%', background: s.color }} />
              </div>
              <span className="mono-muted">{pctInt(s.ratio)}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
