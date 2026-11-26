import { useCockpitData } from '@/app/providers';
import { dateLong, dateTimeLong, eur, signedEur } from '@/domain/format';
import { resolutionImpact } from '@/domain/insights';

/** Printable AG synthesis (only visible in print / PDF export). */
export function PrintSummary() {
  const { c, d } = useCockpitData();
  const kindLabel = { exact: 'Exact', minor: 'Écart mineur', big: 'Écart significatif' } as const;
  return (
    <section className="print-only print-summary" aria-hidden>
      <h1>Synthèse pour l'assemblée générale</h1>
      <p>
        {c.copro.name} — {c.copro.address}
        <br />
        {c.profile.fullName}, {c.lots.map((l) => `lot ${l.number} (${l.shares}/${l.totalShares})`).join(', ')} · édité le {dateLong(new Date().toISOString().slice(0, 10))}
      </p>
      <h2>Analyse de l'appel {d.currentCall?.label}</h2>
      <table>
        <thead>
          <tr>
            {c.lots.length > 1 && <th>Lot</th>}
            <th>Poste</th>
            <th>Tantièmes</th>
            <th>Facturé</th>
            <th>Attendu</th>
            <th>Écart</th>
            <th>Statut</th>
          </tr>
        </thead>
        <tbody>
          {d.analysis.lines.map((l) => (
            <tr key={l.id}>
              {c.lots.length > 1 && <td>{l.lot?.number ?? ''}</td>}
              <td>{l.name}</td>
              <td>{l.sharesLabel}</td>
              <td>{eur(l.billed)}</td>
              <td>{eur(l.expected)}</td>
              <td>{signedEur(l.variance)}</td>
              <td>{kindLabel[l.kind]}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={c.lots.length > 1 ? 3 : 2}>Total</td>
            <td>{eur(d.analysis.totalBilled)}</td>
            <td>{eur(d.analysis.totalExpected)}</td>
            <td>{signedEur(d.analysis.totalVariance)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
      {c.assembly && (
        <>
          <h2>Assemblée du {dateTimeLong(c.assembly.scheduledAt)}</h2>
          <ul>
            {c.assembly.resolutions.map((r, i) => {
              const imp = resolutionImpact(r.impact, c.lots, d.annualCharges);
              return (
                <li key={r.id}>
                  {i + 1}. {r.title} — vote : {r.vote ?? 'à décider'}
                  {imp.total > 0 && ` — impact pour vous : ${eur(imp.total)}`}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
