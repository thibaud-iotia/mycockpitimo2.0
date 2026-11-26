import { useCockpitData, useToast } from '@/app/providers';
import { paymentSummary } from '@/domain/charges';
import { dateLong, dateShort, dayMonthShort, eur, pct } from '@/domain/format';
import { Button, Card, CardTitle, Chip, Stat } from '@/ui/primitives';

export function Payments() {
  const { c, d } = useCockpitData();
  const say = useToast();
  const p = paymentSummary(c.calls);
  const year = d.fiscalYearLabel;
  const prev = d.previousFiscalYearLabel;
  const maxBar = Math.max(...c.calls.map((x) => x.amount), ...c.previousYearCalls, 1) * 1.04;

  return (
    <div className="grid-auto">
      <div className="span-all grid-stats grid-stats--sm">
        <Stat label={`Total ${year}`} value={eur(p.total)} testId="pay-total" />
        <Stat label="Payé" value={eur(p.paid)} tone="success" testId="pay-paid" />
        <Stat label="À venir" value={eur(p.remaining)} tone="warning" testId="pay-remaining" />
      </div>

      <Card className="stack-14">
        <CardTitle>Échéancier</CardTitle>
        <div>
          {c.calls.map((s) => (
            <div key={s.id} className="list-row list-row--lg" data-testid="schedule-row">
              <div>
                <div className="list-row__title">{s.label}</div>
                <div className="muted-xs">{dayMonthShort(s.dueDate)}</div>
              </div>
              <div className="row-12">
                <b className="amount-sm">{eur(s.amount)}</b>
                <Chip tone={s.paid ? 'success' : 'warning'}>{s.paid ? 'Payé' : 'À payer'}</Chip>
              </div>
            </div>
          ))}
        </div>
        {p.nextDue && (
          <Button block onClick={() => say(`Paiement de ${eur(p.nextDue!.amount)} : redirection vers votre banque…`)}>
            Payer {p.nextDue.label.split(' ')[0]} · {eur(p.nextDue.amount)}
          </Button>
        )}
      </Card>

      <Card className="stack-14">
        <div className="row-between">
          <CardTitle>
            {year} vs {prev}
          </CardTitle>
          <div className="legend">
            <span>
              <i style={{ background: 'var(--gray-300)' }} />
              {prev}
            </span>
            <span>
              <i style={{ background: 'var(--brand)' }} />
              {year}
            </span>
          </div>
        </div>
        <div className="bars" role="img" aria-label={`Appels ${year} comparés à ${prev}`}>
          {c.calls.map((x, i) => (
            <div key={x.id} className="bars__col">
              <div className="bars__pair">
                <div className="bars__bar" style={{ background: 'var(--gray-300)', height: ((c.previousYearCalls[i] ?? 0) / maxBar) * 100 + '%' }} title={eur(c.previousYearCalls[i] ?? 0)} />
                <div className="bars__bar" style={{ background: 'var(--brand)', height: (x.amount / maxBar) * 100 + '%' }} title={eur(x.amount)} />
              </div>
              <div className="bars__label">{x.label.split(' ')[0]}</div>
            </div>
          ))}
        </div>
        <p className="body-xs">
          {c.previousYearCalls.length > 0 && (
            <>
              Vos appels ont {d.yoy >= 0 ? 'augmenté' : 'baissé'} de <b className={d.yoy > 0 ? 'text-red' : 'text-green'}>{pct(Math.abs(d.yoy))}</b> en moyenne.
            </>
          )}
          {c.prefs.reminders && (
            <>
              {' '}
              Rappels : <b className="strong">J-7 et J-1</b> avant chaque échéance.
            </>
          )}
        </p>
      </Card>
      {c.account.statement.length > 0 && (
        <Card className="span-all stack-12" data-testid="statement">
          <div className="row-between wrap">
            <CardTitle>Relevé de compte</CardTitle>
            {c.account.balanceDue !== null && (
              <span className="body-sm">
                {c.account.balanceDue >= 0 ? 'Montant à payer' : 'Solde en votre faveur'} : <b className="strong">{eur(Math.abs(c.account.balanceDue))}</b>
                {c.account.balanceDueDate && c.account.balanceDue > 0 && ` pour le ${dateLong(c.account.balanceDueDate)}`}
              </span>
            )}
          </div>
          <div className="table-scroll">
            <table className="statement-table">
              <thead>
                <tr>
                  <th className="hide-sm">Date</th>
                  <th>Opération</th>
                  <th className="num">Débit</th>
                  <th className="num">Crédit</th>
                </tr>
              </thead>
              <tbody>
                {c.account.statement.map((e, i) => (
                  <tr key={i} data-testid="statement-row">
                    <td className="num hide-sm" style={{ textAlign: 'left' }}>
                      {dateShort(e.date)}
                    </td>
                    <td>
                      {e.label}
                      <div className="mono-muted show-sm">{dateShort(e.date)}</div>
                    </td>
                    <td className="num">{e.debit ? eur(e.debit) : ''}</td>
                    <td className="num text-green">{e.credit ? eur(e.credit) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="body-xs">Débits : appels de provisions, fonds travaux, régularisations. Crédits : vos versements et les soldes en votre faveur.</p>
        </Card>
      )}
    </div>
  );
}
