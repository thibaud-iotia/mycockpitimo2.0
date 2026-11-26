import { Fragment, useState } from 'react';
import { requestSystemPermission, systemPermission, type SystemPermission } from '@/app/notifications';
import { useNavigate } from 'react-router-dom';
import { downloadJson } from '@/app/actions';
import { useCockpitData, useRepo, useRepoMutation, useToast } from '@/app/providers';
import { initials } from '@/domain/format';
import type { NotificationPrefs } from '@/domain/types';
import { Button, Card, CardTitle, Pill, Switch } from '@/ui/primitives';

const THRESHOLD_CHOICES = [0.5, 1, 2, 5];
const euros = (v: number) => (Number.isInteger(v) ? `${v} €` : `${v.toFixed(2).replace('.', ',')} €`);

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
        <div className="row-14">
          <span className="avatar avatar--lg">{initials(c.profile.fullName)}</span>
          <div>
            <div className="card__title card__title--lg">{c.profile.fullName}</div>
            <div className="muted-sm">{c.profile.email}</div>
          </div>
        </div>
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
