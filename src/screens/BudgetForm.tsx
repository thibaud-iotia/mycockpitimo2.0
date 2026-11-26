import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCockpitData, useRepoMutation, useToast } from '@/app/providers';
import { BUDGET_COLORS, parseBudgetForm, type BudgetInput } from '@/domain/coproData';
import { eur, parseFrNumber, round2 } from '@/domain/format';
import { Button, Card, CardTitle } from '@/ui/primitives';

const num = (n: number) => (n ? String(round2(n)).replace('.', ',') : '');

/** Budget of the copro and health inputs, entered by the owner (from the budget voted at the AG and the syndic's accounts). */
export function BudgetForm() {
  const { c, d } = useCockpitData();
  const navigate = useNavigate();
  const say = useToast();
  const [items, setItems] = useState(() =>
    c.budgetItems.length ? c.budgetItems.map((i) => ({ label: i.label, amount: num(i.amount) })) : [{ label: 'Charges générales', amount: '' }],
  );
  const [unpaidPct, setUnpaid] = useState(num(c.copro.unpaidRate * 100));
  const [executedPct, setExecuted] = useState(num(c.copro.budgetExecutedRate * 100));
  const [target, setTarget] = useState(num(c.account.worksFundTarget));
  const [error, setError] = useState('');
  const save = useRepoMutation((r, input: BudgetInput) => r.saveBudget(input));

  const total = round2(items.reduce((s, i) => s + (parseFrNumber(i.amount) || 0), 0));
  const setItem = (n: number, k: 'label' | 'amount', v: string) => setItems((xs) => xs.map((x, i) => (i === n ? { ...x, [k]: v } : x)));

  const submit = () => {
    const input = parseBudgetForm(d.fiscalYear, { items, unpaidPct, executedPct, worksFundTarget: target });
    if (typeof input === 'string') return setError(input);
    setError('');
    save.mutate(input, {
      onSuccess: () => {
        say('Budget enregistré');
        navigate('/copro');
      },
      onError: (e) => setError(e.message),
    });
  };

  return (
    <div className="grid-auto">
      <Card className="stack-14">
        <CardTitle>Budget prévisionnel {d.fiscalYearLabel}</CardTitle>
        <p className="muted-sm">Les postes du budget voté en assemblée générale, pour tout l'immeuble.</p>
        {items.map((it, n) => (
          <div key={n} className="budget-row" data-testid="budget-item">
            <span className="budget-row__swatch" style={{ background: BUDGET_COLORS[n % BUDGET_COLORS.length] }} aria-hidden />
            <input className="input grow" value={it.label} onChange={(e) => setItem(n, 'label', e.target.value)} aria-label={`Poste ${n + 1}`} placeholder="Poste" />
            <input
              className="input budget-row__amount"
              value={it.amount}
              inputMode="decimal"
              onChange={(e) => setItem(n, 'amount', e.target.value)}
              aria-label={`Montant du poste ${n + 1}`}
              placeholder="0"
            />
            <button type="button" className="icon-btn icon-btn--sm" aria-label={`Supprimer le poste ${n + 1}`} onClick={() => setItems((xs) => xs.filter((_, i) => i !== n))} disabled={items.length === 1}>
              ×
            </button>
          </div>
        ))}
        <div className="row-between">
          <Button variant="secondary" size="sm" onClick={() => setItems((xs) => [...xs, { label: '', amount: '' }])}>
            Ajouter un poste
          </Button>
          <span className="body-sm">
            Total : <b className="strong">{eur(total)}</b>
          </span>
        </div>
      </Card>

      <Card className="stack-14">
        <CardTitle>Santé de la copropriété</CardTitle>
        <p className="muted-sm">Chiffres des comptes annuels présentés par le syndic.</p>
        <label className="field">
          Impayés des copropriétaires (% des charges)
          <input value={unpaidPct} inputMode="decimal" onChange={(e) => setUnpaid(e.target.value)} placeholder="0" />
        </label>
        <label className="field">
          Budget de l'exercice déjà exécuté (%)
          <input value={executedPct} inputMode="decimal" onChange={(e) => setExecuted(e.target.value)} placeholder="0" />
        </label>
        <label className="field">
          Objectif de votre fonds travaux (€)
          <input value={target} inputMode="decimal" onChange={(e) => setTarget(e.target.value)} placeholder="0" />
          <span className="field__hint">Votre quote-part de l'objectif (au moins 5 % du budget par an, loi ALUR).</span>
        </label>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="row-8">
          <Button onClick={submit} disabled={save.isPending}>
            Enregistrer
          </Button>
          <Button variant="ghost" onClick={() => navigate('/copro')}>
            Annuler
          </Button>
        </div>
      </Card>
    </div>
  );
}
