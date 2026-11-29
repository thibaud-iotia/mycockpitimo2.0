import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCockpit, useRepo, useRepoMutation, useToast } from '@/app/providers';
import { TitleBar } from '@/app/TitleBar';
import { MONTHS_LONG, firstName, parseFrNumber } from '@/domain/format';
import type { CallFrequency, OnboardingInput } from '@/domain/types';
import { Button, Pill, Switch, Wordmark, cx } from '@/ui/primitives';

interface Form {
  copro: string;
  address: string;
  syndic: string;
  lot: string;
  shares: string;
  totalShares: string;
  callFrequency: CallFrequency;
  callAmount: string;
  fiscalStartMonth: number;
  reminders: boolean;
  varianceAlerts: boolean;
}

const DEMO_FORM: Form = {
  copro: 'Résidence Les Chèvrefeuilles',
  address: '12 rue des Lilas, 69003 Lyon',
  syndic: 'Foncia Lyon',
  lot: 'A101',
  shares: '114',
  totalShares: '2422',
  callFrequency: 'Trimestrielle',
  callAmount: '346,62',
  fiscalStartMonth: 1,
  reminders: true,
  varianceAlerts: true,
};
const EMPTY_FORM: Form = { ...DEMO_FORM, copro: '', address: '', syndic: '', lot: '', shares: '', totalShares: '', callAmount: '' };

type FieldKey = 'copro' | 'address' | 'syndic' | 'lot' | 'shares' | 'totalShares' | 'callAmount';
interface FieldDef {
  key: FieldKey;
  label: string;
  ph: string;
  hint?: string;
  numeric?: boolean;
}

const STEPS: { name: string; title: string; sub: string; fields: FieldDef[] }[] = [
  {
    name: 'Copropriété',
    title: 'Où habitez-vous ?',
    sub: "Ces informations personnalisent vos analyses et vos exports pour l'assemblée générale.",
    fields: [
      { key: 'copro', label: 'Nom de la copropriété', ph: 'Résidence…' },
      { key: 'address', label: 'Adresse', ph: 'Numéro, rue, ville' },
      { key: 'syndic', label: 'Syndic', ph: 'Nom du syndic', hint: 'Optionnel' },
    ],
  },
  {
    name: 'Mon lot',
    title: 'Quel est votre lot ?',
    sub: 'Vos tantièmes servent à recalculer chaque quote-part. Ils figurent sur votre appel de charges.',
    fields: [
      { key: 'lot', label: 'Numéro de lot', ph: 'A101' },
      { key: 'shares', label: 'Tantièmes du lot', ph: '114', hint: 'Exemple : 114 sur 2 422', numeric: true },
      { key: 'totalShares', label: 'Total des tantièmes', ph: '2422', numeric: true },
    ],
  },
  {
    name: 'Charges',
    title: 'Vos appels de charges',
    sub: 'Pour suivre votre budget et vous rappeler les échéances.',
    fields: [{ key: 'callAmount', label: "Montant d'un appel (€)", ph: '346,62', hint: "Vous pourrez l'ajuster après import", numeric: true }],
  },
  { name: 'Démarrage', title: 'Tout est prêt', sub: "Importez votre dernier appel pour lancer une première analyse, ou explorez d'abord.", fields: [] },
];

const FREQS: CallFrequency[] = ['Mensuelle', 'Trimestrielle', 'Semestrielle'];

/** Returns the first validation error for a step, or '' when valid. */
export function validateStep(step: number, f: Form): string {
  const shares = parseFrNumber(f.shares);
  const total = parseFrNumber(f.totalShares);
  if (step === 0) {
    if (!f.copro.trim()) return 'Indiquez le nom de la copropriété.';
    if (!f.address.trim()) return "Indiquez l'adresse.";
  }
  if (step === 1) {
    if (!f.lot.trim()) return 'Indiquez votre numéro de lot.';
    if (!Number.isInteger(shares) || shares <= 0) return 'Les tantièmes du lot doivent être un entier positif.';
    if (!Number.isInteger(total) || total < shares) return 'Le total des tantièmes doit être supérieur ou égal à ceux du lot.';
  }
  if (step === 2) {
    const amount = parseFrNumber(f.callAmount);
    if (!(amount > 0)) return "Indiquez le montant d'un appel.";
  }
  return '';
}

const toInput = (f: Form): OnboardingInput => ({
  copro: f.copro.trim(),
  address: f.address.trim(),
  syndic: f.syndic.trim(),
  lot: f.lot.trim(),
  shares: parseFrNumber(f.shares),
  totalShares: parseFrNumber(f.totalShares),
  callFrequency: f.callFrequency,
  callAmount: parseFrNumber(f.callAmount),
  fiscalStartMonth: f.fiscalStartMonth,
  reminders: f.reminders,
  varianceAlerts: f.varianceAlerts,
});

export function Onboarding() {
  const repo = useRepo();
  const { data } = useCockpit();
  const navigate = useNavigate();
  const say = useToast();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(repo.mode === 'demo' ? DEMO_FORM : EMPTY_FORM);
  const [error, setError] = useState('');
  const complete = useRepoMutation((r, input: OnboardingInput) => r.completeOnboarding(input));
  const s = STEPS[step]!;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  const shares = parseFrNumber(form.shares);
  const total = parseFrNumber(form.totalShares);
  const ratio = shares / total;

  /** Validate every step up to `upTo`; jump to the first invalid one. */
  const validateUpTo = (upTo: number) => {
    for (let i = 0; i <= upTo; i++) {
      const err = validateStep(i, form);
      if (err) {
        setStep(i);
        setError(err);
        return false;
      }
    }
    setError('');
    return true;
  };

  const finish = async (to: string, msg?: string) => {
    if (!validateUpTo(2)) return;
    try {
      await complete.mutateAsync(toInput(form));
      navigate(to, { replace: true });
      if (msg) say(msg);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const next = () => {
    if (step < 3) {
      if (validateUpTo(step)) setStep(step + 1);
    } else void finish('/', `Bienvenue ${firstName(data?.profile.fullName ?? '')}. Votre cockpit est prêt.`);
  };

  return (
    <div className="onboarding theme-light">
      <TitleBar dark={false} />
      <div className="onboarding__inner">
        <div className="onboarding__top">
          <Wordmark />
          <button type="button" className="link-btn" onClick={() => finish('/')}>
            Passer
          </button>
        </div>
        <div className="onboarding__progress">
          <div className="dots" aria-hidden>
            {STEPS.map((_, i) => (
              <div key={i} className={cx('dots__dot', i <= step && 'is-on')} />
            ))}
          </div>
          <div className="eyebrow">
            Étape {step + 1} sur 4 · {s.name}
          </div>
        </div>
        <div>
          <h1 className="onboarding__title">{s.title}</h1>
          <p className="onboarding__sub">{s.sub}</p>
        </div>
        <div className="card stack-16">
          {s.fields.map((f) => (
            <label key={f.key} className="field">
              {f.label}
              <input value={form[f.key]} inputMode={f.numeric ? 'decimal' : undefined} placeholder={f.ph} onChange={(e) => set(f.key, e.target.value)} />
              {f.hint && <span className="field__hint">{f.hint}</span>}
            </label>
          ))}
          {step === 1 && ratio > 0 && ratio < 1 && (
            <div className="note note--accent" data-testid="share-ratio">
              Votre lot pèse <b>{(ratio * 100).toFixed(2).replace('.', ',')}&nbsp;%</b> des charges générales.
            </div>
          )}
          {step === 2 && (
            <div className="stack-8">
              <div className="field__label">Fréquence des appels</div>
              <div className="pills">
                {FREQS.map((q) => (
                  <Pill key={q} size="lg" active={form.callFrequency === q} onClick={() => set('callFrequency', q)}>
                    {q}
                  </Pill>
                ))}
              </div>
              <label className="field">
                Début de l'exercice comptable
                <select className="input" value={form.fiscalStartMonth} onChange={(e) => set('fiscalStartMonth', Number(e.target.value))}>
                  {MONTHS_LONG.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m.charAt(0).toUpperCase() + m.slice(1)}
                    </option>
                  ))}
                </select>
                <span className="field__hint">Souvent janvier ou octobre. Corrigé automatiquement au premier import d'appel de fonds.</span>
              </label>
            </div>
          )}
          {step === 3 && (
            <div className="stack-14">
              <div className="dropzone-mini">
                <b>Importer mon dernier appel de charges</b>
                <span>Nous vérifierons vos postes dès maintenant. PDF, photo ou raccourci iPhone.</span>
                <div>
                  <Button variant="secondary" size="sm" onClick={() => finish('/importer')}>
                    Importer maintenant
                  </Button>
                </div>
              </div>
              <Switch label="Rappels d'échéance" sub="J-7 et J-1" checked={form.reminders} onChange={(v) => set('reminders', v)} />
              <Switch label="Alertes d'écart anormal" sub="Dès qu'un poste dépasse 1 €" checked={form.varianceAlerts} onChange={(v) => set('varianceAlerts', v)} />
            </div>
          )}
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </div>
        <div className="onboarding__actions">
          {step > 0 && (
            <Button variant="ghost" onClick={() => (setError(''), setStep(step - 1))}>
              Retour
            </Button>
          )}
          <Button size="lg" style={{ marginLeft: 'auto' }} onClick={next} disabled={complete.isPending}>
            {step === 3 ? 'Ouvrir mon cockpit' : 'Continuer'}
          </Button>
        </div>
      </div>
    </div>
  );
}
