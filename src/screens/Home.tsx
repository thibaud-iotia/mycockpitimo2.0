import { Link, useNavigate } from 'react-router-dom';
import { useCockpitData, useRepoMutation, useToast } from '@/app/providers';
import { paymentSummary } from '@/domain/charges';
import { callsToSettle, type PaymentInput } from '@/domain/payment';
import { dateLong, daysBetween, eur, pct, pctInt, signedEur } from '@/domain/format';
import { Badge, Button, Card, CardTitle, ProgressBar, ProgressRing } from '@/ui/primitives';

export function Home() {
  const { c, d } = useCockpitData();
  const navigate = useNavigate();
  const say = useToast();
  const pay = paymentSummary(c.calls);
  const alert = d.analysis.alerts[0];
  const due = pay.nextDue;
  // The syndic's statement is the source of truth for what is owed (it includes past balances and works calls).
  const owed = c.account.balanceDue ?? pay.remaining;
  const dueDate = c.account.balanceDue !== null ? c.account.balanceDueDate : (due?.dueDate ?? null);
  const days = dueDate ? daysBetween(new Date(), dueDate) : 0;
  const hasLines = d.analysis.lines.length > 0;
  const payNow = useRepoMutation((r, input: PaymentInput) => r.recordPayment(input));
  const settle = () =>
    payNow.mutate(
      { callIds: callsToSettle(c.calls, dueDate).map((x) => x.id), amount: owed },
      { onSuccess: () => say(`Paiement de ${eur(owed)} enregistré`), onError: () => say("Le paiement n'a pas pu être enregistré") },
    );

  return (
    <div className="grid-auto">
      <Card className="span-all hero-due">
        <div className="stack-6">
          <div className="muted-label">{owed < 0 ? 'Solde en votre faveur' : `Reste à payer${due ? ` · ${due.label}` : ''}`}</div>
          <div className="big-amount" data-testid="remaining">
            {eur(Math.abs(owed))}
          </div>
          {dueDate && owed > 0 && (
            <div className="row-8">
              <Badge tone={days < 0 ? 'danger' : 'warning'} dot>
                {days < 0 ? `En retard de ${-days} jour${days < -1 ? 's' : ''}` : days === 0 ? "Échéance aujourd'hui" : `Échéance dans ${days} jour${days > 1 ? 's' : ''}`}
              </Badge>
              <span className="muted-sm">{dateLong(dueDate)}</span>
            </div>
          )}
        </div>
        <div className="row-10">
          {owed > 0 && (
            <Button disabled={payNow.isPending} onClick={settle}>
              Payer maintenant
            </Button>
          )}
          <Button variant="secondary" onClick={() => navigate('/paiements')}>
            Échéancier
          </Button>
        </div>
      </Card>

      {alert && (
        <Card tone="danger" className="stack-10" data-testid="alert-card">
          <div className="alert-eyebrow">
            <span className="alert-eyebrow__dot" />
            Écart détecté
          </div>
          <div className="card__title card__title--lg">
            {alert.name} : {signedEur(alert.variance)} ({pctInt(alert.varianceRate, true)})
          </div>
          <p className="body-sm">
            Votre quote-part ({alert.sharesLabel}) est au-dessus du calcul attendu. Vérifiez l'arrondi appliqué par le syndic.
          </p>
          <div>
            <Button size="sm" onClick={() => navigate(`/analyse?ligne=${alert.id}`)}>
              Voir le détail
            </Button>
          </div>
        </Card>
      )}

      <Card className="stack-14">
        <CardTitle>Mon budget {d.fiscalYearLabel}</CardTitle>
        <ProgressBar value={pay.progress * 100} tone="accent" label="Part du budget payée" />
        <div className="row-between body-sm">
          <span>
            <b className="strong">{eur(pay.paid)}</b> payés
          </span>
          <span className="muted">sur {eur(pay.total)}</span>
        </div>
        {c.previousYearCalls.length > 0 && (
          <div className="muted-sm">
            Par rapport à {d.previousFiscalYearLabel} : <b className={d.yoy > 0 ? 'text-red' : 'text-green'}>{pct(d.yoy, true)}</b>
          </div>
        )}
      </Card>

      <Card className="row-18">
        <ProgressRing value={d.health.score} tone="accent" size={92} label={String(d.health.score)} />
        <div className="stack-6">
          <CardTitle>Santé de la copro</CardTitle>
          <p className="body-sm">{d.health.verdict}. Impayés {d.health.criteria[0]!.score >= 75 ? 'faibles' : 'à surveiller'}, budget {c.copro.budgetExecutedRate <= 1 ? 'maîtrisé' : 'dépassé'}.</p>
          <Link to="/copro" className="link-sm">
            Voir le score
          </Link>
        </div>
      </Card>

      <Card tone="info" className="stack-10">
        <CardTitle>Une question sur vos charges ?</CardTitle>
        <p className="body-sm">L'assistant explique chaque écart et rédige votre message au syndic.</p>
        <div>
          <Button size="sm" onClick={() => navigate('/copro/assistant')}>
            Demander à l'assistant
          </Button>
        </div>
      </Card>

      <Card className="stack-12">
        <CardTitle>Dernière analyse</CardTitle>
        {hasLines ? (
          <>
            <div className="row-between body-sm">
              <span>Postes exacts</span>
              <b className="strong" data-testid="exact-count">
                {d.analysis.counts.exact} / {d.analysis.lines.length}
              </b>
            </div>
            <div className="row-between body-sm">
              <span>Écart total</span>
              <b className="strong">{signedEur(d.analysis.totalVariance)}</b>
            </div>
            <div>
              <Button variant="secondary" size="sm" onClick={() => navigate('/analyse')}>
                Ouvrir l'analyse
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="body-sm">Aucun appel analysé pour l'instant.</p>
            <div>
              <Button variant="secondary" size="sm" onClick={() => navigate('/importer')}>
                Importer un appel
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
