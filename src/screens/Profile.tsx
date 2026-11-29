import { Fragment, useState, type FormEvent } from 'react';
import { requestSystemPermission, systemPermission, type SystemPermission } from '@/app/notifications';
import { useNavigate } from 'react-router-dom';
import { downloadJson } from '@/app/actions';
import { useCockpitData, useRepo, useRepoMutation, useSession, useToast } from '@/app/providers';
import { MIN_PASSWORD, PASSWORD_TOO_SHORT } from '@/data/repository';
import { initials } from '@/domain/format';
import { editableName, MAX_FULL_NAME, parseProfileForm, type ProfileInput } from '@/domain/profile';
import type { NotificationPrefs } from '@/domain/types';
import { Button, Card, CardTitle, Pill, Switch } from '@/ui/primitives';

const THRESHOLD_CHOICES = [0.5, 1, 2, 5];
const euros = (v: number) => (Number.isInteger(v) ? `${v} €` : `${v.toFixed(2).replace('.', ',')} €`);

function FormError({ children }: { children: string }) {
  return children ? (
    <div className="form-error" role="alert">
      {children}
    </div>
  ) : null;
}

/** Name of the user, read first; « Modifier » turns it into a form. */
function Identity() {
  const { c } = useCockpitData();
  const say = useToast();
  const [name, setName] = useState<string | null>(null); // null: not being edited
  const [error, setError] = useState('');
  const save = useRepoMutation((r, input: ProfileInput) => r.updateProfile(input));

  const open = () => {
    setError('');
    setName(editableName(c.profile));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const input = parseProfileForm({ fullName: name ?? '' });
    if (typeof input === 'string') return setError(input);
    setError('');
    save.mutate(input, {
      onSuccess: () => {
        setName(null);
        say('Nom enregistré');
      },
      onError: (err) => setError(err.message),
    });
  };

  return (
    <>
      <div className="row-14">
        <span className="avatar avatar--lg">{initials(c.profile.fullName)}</span>
        <div className="grow min0 profile-name">
          <div className="card__title card__title--lg" data-testid="profile-name">
            {c.profile.fullName}
          </div>
          {c.profile.fullName !== c.profile.email && <div className="muted-sm">{c.profile.email}</div>}
        </div>
        {name === null && (
          <Button variant="secondary" size="sm" onClick={open} aria-label="Modifier mon nom">
            Modifier
          </Button>
        )}
      </div>
      {name !== null && (
        <form className="stack-12" onSubmit={submit} noValidate>
          <label className="field">
            Nom complet
            <input value={name} autoComplete="name" maxLength={MAX_FULL_NAME} placeholder="Prénom Nom" autoFocus onChange={(e) => setName(e.target.value)} />
            <span className="field__hint">Utilisé dans le menu, la synthèse PDF et vos courriers au syndic.</span>
          </label>
          <FormError>{error}</FormError>
          <div className="row-8">
            <Button type="submit" size="sm" disabled={save.isPending}>
              Enregistrer
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setName(null)} disabled={save.isPending}>
              Annuler
            </Button>
          </div>
        </form>
      )}
    </>
  );
}

function PasswordCard() {
  const repo = useRepo();
  const { session } = useSession();
  const say = useToast();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(false);
    setCurrent('');
    setPassword('');
    setConfirmation('');
    setError('');
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!current) return setError('Indiquez votre mot de passe actuel.');
    if (password.length < MIN_PASSWORD) return setError(PASSWORD_TOO_SHORT);
    if (password !== confirmation) return setError('Les deux mots de passe sont différents.');
    setError('');
    setBusy(true);
    try {
      await repo.changePassword(current, password);
      close();
      say('Mot de passe modifié');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="stack-14">
      <div className="row-between">
        <CardTitle>Mot de passe</CardTitle>
        {!open && (
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)} aria-label="Modifier mon mot de passe">
            Modifier
          </Button>
        )}
      </div>
      {open ? (
        <form className="stack-12" onSubmit={(e) => void submit(e)} noValidate>
          {/* Tells password managers which account the password belongs to. */}
          <input type="email" autoComplete="username" value={session?.email ?? ''} readOnly hidden />
          <label className="field">
            Mot de passe actuel
            <input type="password" autoComplete="current-password" value={current} autoFocus onChange={(e) => setCurrent(e.target.value)} />
          </label>
          <label className="field">
            Nouveau mot de passe
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label className="field">
            Confirmer le mot de passe
            <input type="password" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
          </label>
          <FormError>{error}</FormError>
          <div className="row-8">
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? 'Enregistrement…' : 'Enregistrer'}
            </Button>
            <Button variant="ghost" size="sm" onClick={close} disabled={busy}>
              Annuler
            </Button>
          </div>
        </form>
      ) : (
        <p className="muted-sm">Vos autres appareils devront se reconnecter avec le nouveau mot de passe.</p>
      )}
    </Card>
  );
}

export function Profile() {
  const { c } = useCockpitData();
  const repo = useRepo();
  const navigate = useNavigate();
  const say = useToast();
  const prefs = useRepoMutation((r, p: NotificationPrefs) => r.updatePrefs(p));
  const set = (k: 'reminders' | 'varianceAlerts' | 'agReminder') => (v: boolean) => prefs.mutate({ ...c.prefs, [k]: v });
  const threshold = c.prefs.alertThreshold ?? 1;
  const [permission, setPermission] = useState<SystemPermission>(systemPermission);

  const exportData = async () => {
    downloadJson('mycockpitimo-mes-donnees.json', await repo.exportUserData());
    say('Vos données ont été téléchargées');
  };
  const logout = async () => {
    const n = c.pendingChanges ?? 0;
    if (n && !window.confirm(`Modifications faites hors ligne pas encore envoyées : ${n}. Elles seront perdues. Se déconnecter quand même ?`)) return;
    await repo.signOut();
    navigate('/connexion', { replace: true });
  };

  return (
    <div className="grid-auto">
      <Card className="stack-14">
        <Identity />
        <dl className="kv">
          {c.lots.map((l) => (
            <Fragment key={l.id}>
              <dt>Lot {l.number}</dt>
              <dd>
                {l.kind} · {l.shares}/{l.totalShares}
              </dd>
            </Fragment>
          ))}
          {c.account.reference && (
            <>
              <dt>Réf. copropriétaire</dt>
              <dd>{c.account.reference}</dd>
            </>
          )}
          <dt>Langue</dt>
          <dd>{c.profile.locale}</dd>
          <dt>Fuseau</dt>
          <dd>{c.profile.timezone}</dd>
        </dl>
        <div className="row-8 wrap">
          <Button variant="secondary" size="sm" onClick={exportData}>
            Télécharger mes données
          </Button>
          <Button variant="ghost" size="sm" onClick={logout}>
            Se déconnecter
          </Button>
        </div>
      </Card>
      <PasswordCard />
      <Card className="stack-16">
        <CardTitle>Notifications</CardTitle>
        <Switch label="Rappels d'échéance" sub="J-7 et J-1 avant chaque appel" checked={c.prefs.reminders} onChange={set('reminders')} />
        <Switch label="Alertes d'écart anormal" sub={`Dès qu'un poste dépasse ${euros(threshold)}`} checked={c.prefs.varianceAlerts} onChange={set('varianceAlerts')} />
        <Switch label="Rappel assemblée générale" sub="Avec votre synthèse prête à exporter" checked={c.prefs.agReminder} onChange={set('agReminder')} />
        <div className="switch-row" data-testid="system-notifications">
          <div>
            <div className="switch-row__label">Notifications de l'appareil</div>
            <div className="switch-row__sub">
              {permission === 'granted'
                ? "Activées : les rappels s'affichent aussi hors de l'application quand elle est ouverte."
                : permission === 'denied'
                  ? 'Bloquées : autorisez-les dans les réglages du navigateur. Les rappels restent visibles dans la cloche.'
                  : permission === 'unsupported'
                    ? "Non disponibles sur cet appareil : les rappels restent visibles dans la cloche."
                    : 'Recevez les rappels sous forme de notification.'}
            </div>
          </div>
          {permission === 'default' && (
            <Button size="sm" variant="secondary" onClick={async () => setPermission(await requestSystemPermission())}>
              Activer
            </Button>
          )}
        </div>
      </Card>
      <Card className="stack-14">
        <CardTitle>Seuil d'alerte</CardTitle>
        <p className="muted-sm">
          Un écart est signalé dès qu'il atteint ce montant, ou 10&nbsp;% de la quote-part calculée. Les écarts de moins de 5 centimes restent des
          arrondis.
        </p>
        <div className="pills" role="group" aria-label="Seuil d'alerte">
          {THRESHOLD_CHOICES.map((v) => (
            <Pill key={v} active={threshold === v} onClick={() => prefs.mutate({ ...c.prefs, alertThreshold: v })}>
              {euros(v)}
            </Pill>
          ))}
        </div>
      </Card>
    </div>
  );
}
