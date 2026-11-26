import { useRef, useState } from 'react';
import { useCockpitData, useRepoMutation, useToast } from '@/app/providers';
import { dateShort } from '@/domain/format';
import type { IncidentCategory, NewIncident } from '@/domain/types';
import { Button, Card, CardTitle, Chip, Pill, cx } from '@/ui/primitives';

const CATS: IncidentCategory[] = ['Ascenseur', 'Fuite', 'Éclairage', 'Parties communes', 'Autre'];
const STEPS = ['Envoyé', 'Pris en charge', 'Résolu'];

export function Incidents() {
  const { c } = useCockpitData();
  const say = useToast();
  const [form, setForm] = useState(false);
  const [cat, setCat] = useState<IncidentCategory>('Ascenseur');
  const [loc, setLoc] = useState('');
  const [desc, setDesc] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const create = useRepoMutation((r, i: NewIncident) => r.createIncident(i));

  const reset = () => {
    setForm(false);
    setLoc('');
    setDesc('');
    setPhoto(null);
  };

  const send = async () => {
    await create.mutateAsync({ category: cat, location: loc.trim(), description: desc.trim(), photo });
    reset();
    say('Signalement envoyé au syndic');
  };

  return (
    <div className="stack-16">
      {!form && (
        <div>
          <Button onClick={() => setForm(true)}>Signaler un problème</Button>
        </div>
      )}
      {form && (
        <Card className="stack-14">
          <CardTitle>Nouveau signalement</CardTitle>
          <div className="pills" role="group" aria-label="Catégorie">
            {CATS.map((x) => (
              <Pill key={x} active={cat === x} onClick={() => setCat(x)}>
                {x}
              </Pill>
            ))}
          </div>
          <input className="input" value={loc} onChange={(e) => setLoc(e.target.value)} placeholder="Où ? (ex. hall bât. A, 2e étage)" aria-label="Lieu" />
          <textarea className="input textarea" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Décrivez le problème" aria-label="Description" />
          <button type="button" className="dropzone-btn" onClick={() => photoRef.current?.click()}>
            {photo ? `✓ 1 photo ajoutée (${photo.name})` : 'Ajouter une photo'}
          </button>
          <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden data-testid="incident-photo" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          <div className="row-10 end">
            <Button variant="ghost" size="sm" onClick={reset}>
              Annuler
            </Button>
            <Button onClick={send} disabled={create.isPending}>
              Envoyer au syndic
            </Button>
          </div>
        </Card>
      )}
      {c.incidents.map((i) => {
        const done = i.step >= 2;
        return (
          <Card key={i.id} className="stack-12" data-testid="incident">
            <div className="row-between start">
              <div>
                <div className="list-row__title">{i.title}</div>
                <div className="muted-xs">
                  {i.location} · {dateShort(i.createdAt)}
                </div>
              </div>
              <Chip tone={done ? 'success' : 'warning'}>{STEPS[i.step]}</Chip>
            </div>
            <div className="tracker" aria-label={`Avancement : ${STEPS[i.step]}`}>
              {STEPS.map((s, k) => (
                <div key={s} className="tracker__step">
                  <div className={cx('tracker__bar', k <= i.step && (done ? 'is-done' : 'is-active'))} />
                  <div className="muted-2xs">{s}</div>
                </div>
              ))}
            </div>
            {i.linkedLine && (
              <div className="note note--info note--sm">
                Lié à vos charges : <b>{i.linkedLine}</b>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
