import { Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import { downloadJson } from '@/app/actions';
import { useCockpitData, useRepo, useRepoMutation, useToast } from '@/app/providers';
import { initials } from '@/domain/format';
import type { NotificationPrefs } from '@/domain/types';
import { Button, Card, CardTitle, Switch } from '@/ui/primitives';

export function Profile() {
  const { c } = useCockpitData();
  const repo = useRepo();
  const navigate = useNavigate();
  const say = useToast();
  const prefs = useRepoMutation((r, p: NotificationPrefs) => r.updatePrefs(p));
  const set = (k: keyof NotificationPrefs) => (v: boolean) => prefs.mutate({ ...c.prefs, [k]: v });

  const exportData = async () => {
    downloadJson('mycockpitimo-mes-donnees.json', await repo.exportUserData());
    say('Vos données ont été téléchargées');
  };
  const logout = async () => {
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
        <Switch label="Alertes d'écart anormal" sub="Dès qu'un poste dépasse 1 €" checked={c.prefs.varianceAlerts} onChange={set('varianceAlerts')} />
        <Switch label="Rappel assemblée générale" sub="Avec votre synthèse prête à exporter" checked={c.prefs.agReminder} onChange={set('agReminder')} />
      </Card>
    </div>
  );
}
