import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCockpitData, useRepoMutation, useToast } from '@/app/providers';
import { emptyResolution, parseAssemblyForm, resolutionToForm, type AssemblyInput, type ResolutionForm } from '@/domain/coproData';
import type { ResolutionImpact } from '@/domain/types';
import { Button, Card, CardTitle, Pill } from '@/ui/primitives';

const IMPACTS: { kind: ResolutionImpact['kind']; label: string }[] = [
  { kind: 'none', label: 'Sans coût' },
  { kind: 'budget', label: 'Variation du budget' },
  { kind: 'works', label: 'Travaux' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const localParts = (iso: string) => {
  const d = new Date(iso);
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};

/** Next general assembly and its resolutions, typed from the convocation sent by the syndic. */
export function AssemblyForm() {
  const { c } = useCockpitData();
  const navigate = useNavigate();
  const say = useToast();
  const ag = c.assembly;
  const start = ag ? localParts(ag.scheduledAt) : { date: '', time: '18:30' };
  const [date, setDate] = useState(start.date);
  const [time, setTime] = useState(start.time);
  const [location, setLocation] = useState(ag?.location ?? '');
  const [resos, setResos] = useState<ResolutionForm[]>(() => (ag?.resolutions.length ? ag.resolutions.map(resolutionToForm) : [emptyResolution()]));
  const [error, setError] = useState('');
  const save = useRepoMutation((r, input: AssemblyInput | null) => r.saveAssembly(input));

  const setReso = (n: number, patch: Partial<ResolutionForm>) => setResos((xs) => xs.map((x, i) => (i === n ? { ...x, ...patch } : x)));
  const move = (n: number, by: number) =>
    setResos((xs) => {
      const next = [...xs];
      const [x] = next.splice(n, 1);
      next.splice(n + by, 0, x!);
      return next;
    });

  const done = (msg: string) => {
    say(msg);
    navigate('/copro/ag');
  };
  const submit = () => {
    const input = parseAssemblyForm({ id: ag?.id, date, time, location, resolutions: resos });
    if (typeof input === 'string') return setError(input);
    setError('');
    save.mutate(input, { onSuccess: () => done('Assemblée générale enregistrée'), onError: (e) => setError(e.message) });
  };
  const remove = () => {
    if (!window.confirm("Supprimer cette assemblée générale, ses résolutions et vos votes ?")) return;
    save.mutate(null, { onSuccess: () => done('Assemblée générale supprimée'), onError: (e) => setError(e.message) });
  };

  return (
    <div className="stack-16">
      <Card className="stack-14">
        <CardTitle>{ag ? "Modifier l'assemblée générale" : 'Planifier une assemblée générale'}</CardTitle>
        <p className="muted-sm">Recopiez la convocation envoyée par le syndic : date, lieu et ordre du jour.</p>
        <div className="form-row">
          <label className="field grow">
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="field">
            Heure
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        <label className="field">
          Lieu
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Salle, adresse ou visioconférence" />
        </label>
      </Card>

      {resos.map((r, n) => (
        <Card key={n} className="stack-12" data-testid="resolution-form">
          <div className="row-between">
            <CardTitle>Résolution {n + 1}</CardTitle>
            <div className="row-8">
              <button type="button" className="icon-btn" aria-label={`Monter la résolution ${n + 1}`} disabled={n === 0} onClick={() => move(n, -1)}>
                ↑
              </button>
              <button type="button" className="icon-btn" aria-label={`Descendre la résolution ${n + 1}`} disabled={n === resos.length - 1} onClick={() => move(n, 1)}>
                ↓
              </button>
              <button type="button" className="icon-btn" aria-label={`Supprimer la résolution ${n + 1}`} onClick={() => setResos((xs) => xs.filter((_, i) => i !== n))}>
                ×
              </button>
            </div>
          </div>
          <label className="field">
            Titre
            <input value={r.title} onChange={(e) => setReso(n, { title: e.target.value })} placeholder="Ex. Ravalement de la façade" />
          </label>
          <label className="field">
            Précision
            <input value={r.subtitle} onChange={(e) => setReso(n, { subtitle: e.target.value })} placeholder="Ex. Majorité de l'article 25" />
            <span className="field__hint">Optionnel</span>
          </label>
          <label className="field">
            Explication
            <textarea className="input textarea" value={r.explanation} onChange={(e) => setReso(n, { explanation: e.target.value })} />
            <span className="field__hint">Optionnel : ce que la résolution change, en clair.</span>
          </label>
          <div className="field__label">Impact sur vos charges</div>
          <div className="pills" role="group" aria-label={`Impact de la résolution ${n + 1}`}>
            {IMPACTS.map((i) => (
              <Pill key={i.kind} active={r.impactKind === i.kind} onClick={() => setReso(n, { impactKind: i.kind })}>
                {i.label}
              </Pill>
            ))}
          </div>
          {r.impactKind === 'budget' && (
            <label className="field">
              Variation du budget annuel (%)
              <input value={r.rate} inputMode="decimal" onChange={(e) => setReso(n, { rate: e.target.value })} placeholder="Ex. 3,5 ou -2" />
            </label>
          )}
          {r.impactKind === 'works' && (
            <div className="form-row">
              <label className="field grow">
                Montant pour l'immeuble (€)
                <input value={r.amount} inputMode="decimal" onChange={(e) => setReso(n, { amount: e.target.value })} placeholder="Ex. 48 000" />
              </label>
              <label className="field">
                Nombre d'appels
                <input value={r.installments} inputMode="numeric" onChange={(e) => setReso(n, { installments: e.target.value })} placeholder="1" />
              </label>
            </div>
          )}
        </Card>
      ))}

      <Card className="stack-12">
        <Button variant="secondary" onClick={() => setResos((xs) => [...xs, emptyResolution()])}>
          Ajouter une résolution
        </Button>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="row-8">
          <Button onClick={submit} disabled={save.isPending}>
            Enregistrer
          </Button>
          <Button variant="ghost" onClick={() => navigate('/copro/ag')}>
            Annuler
          </Button>
          {ag && (
            <Button variant="ghost" onClick={remove} disabled={save.isPending}>
              Supprimer l'AG
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
