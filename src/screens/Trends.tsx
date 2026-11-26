import { useCockpitData } from '@/app/providers';
import { pct, pctInt, signedEur } from '@/domain/format';
import { benchmarkPosition, lineEvolution, trendSummary } from '@/domain/insights';
import { Card, CardTitle } from '@/ui/primitives';

export function Trends() {
  const { c, d } = useCockpitData();
  const t = trendSummary(c.annualTotals);
  const evo = lineEvolution(d.analysis.lines);
  const bench = benchmarkPosition(c.copro, c.lots, d.annualCharges);
  const max = Math.max(...t.sorted.map((y) => y.amount), 1);
  const min = Math.min(...t.sorted.map((y) => y.amount), 0);
  // Bars start from ~75 % of the minimum to make year-to-year differences readable (as in the mockup).
  const floor = min * 0.75;
  const fmtInt = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/[  ]/g, ' ') + ' €';

  return (
    <div className="grid-auto">
      <Card className="span-all stack-14">
        <div className="row-between wrap baseline">
          <CardTitle>Vos charges annuelles</CardTitle>
          {t.first && t.last && t.first !== t.last && (
            <div className="body-xs" data-testid="trend-summary">
              Depuis {d.yearLabel(t.first.year)} : <b className="text-red">{pct(t.totalGrowth, true)}</b> · soit {pct(t.annualGrowth)} par an
            </div>
          )}
        </div>
        {t.sorted.length ? (
          <div className="years" role="img" aria-label="Charges annuelles">
            {t.sorted.map((y, i) => {
              const h = ((y.amount - floor) / (max - floor || 1)) * 100 + '%';
              return (
                <div key={y.year} className="years__col">
                  <div className="years__track">
                    <div className="years__value" style={{ bottom: `calc(${h} + 6px)` }}>
                      {fmtInt(y.amount)}
                    </div>
                    <div className="years__bar" style={{ height: h, background: i === t.sorted.length - 1 ? 'var(--brand)' : 'var(--gray-300)' }} />
                  </div>
                  <div className="years__label">{d.shortYearLabel(y.year)}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="body-sm">Pas encore d'historique.</p>
        )}
      </Card>

      <Card className="stack-14">
        <CardTitle>
          Évolution par poste {d.previousFiscalYearLabel} → {d.fiscalYearLabel}
        </CardTitle>
        {evo.map((e) => (
          <div key={e.name} className="row-between body-sm evo-row">
            <span className="strong">{e.name}</span>
            <b className="mono" style={{ color: e.delta > 5 ? 'var(--red-text)' : 'var(--text-body)' }}>
              {signedEur(e.delta)}
            </b>
          </div>
        ))}
      </Card>

      <Card className="stack-16">
        <CardTitle>Copropriétés similaires</CardTitle>
        <p className="body-sm">{c.copro.benchmark.description}</p>
        <div className="gauge" role="img" aria-label={`Vous : ${bench.yours} € par m², médiane ${bench.median}`}>
          <div className="gauge__track" />
          <div className="gauge__median" style={{ left: bench.medianPos * 100 + '%' }} />
          <div className="gauge__median-label" style={{ left: bench.medianPos * 100 + '%' }}>
            médiane {bench.median.toLocaleString('fr-FR')}
          </div>
          <div className="gauge__you-label" style={{ left: bench.yoursPos * 100 + '%' }}>
            vous {bench.yours.toLocaleString('fr-FR')}
          </div>
          <div className="gauge__you" style={{ left: bench.yoursPos * 100 + '%' }} />
        </div>
        <p className="muted-xs">
          € par m² et par an. Vous êtes {pctInt(Math.abs(bench.vsMedian))} {bench.vsMedian >= 0 ? 'au-dessus' : 'en dessous'} de la médiane.
        </p>
      </Card>
    </div>
  );
}
