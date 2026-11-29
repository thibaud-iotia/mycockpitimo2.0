import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Splash } from '@/app/AppShell';
import { useRepo, useSession, useToast } from '@/app/providers';
import { TitleBar } from '@/app/TitleBar';
import { MIN_PASSWORD, PASSWORD_TOO_SHORT } from '@/data/repository';
import { Button, Monogram, Wordmark } from '@/ui/primitives';

/** Opened by a « mot de passe oublié » link. Leaves by itself once the session is no longer a recovery. */
export function NewPassword() {
  const repo = useRepo();
  const { session, loading } = useSession();
  const say = useToast();
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (loading) return <Splash />;
  if (!session?.recovery) return <Navigate to="/" replace />;

  const run = async (action: () => Promise<void>, done?: string) => {
    setError('');
    setBusy(true);
    try {
      await action();
      if (done) say(done);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (password.length < MIN_PASSWORD) return setError(PASSWORD_TOO_SHORT);
    if (password !== confirmation) return setError('Les deux mots de passe sont différents.');
    void run(() => repo.updatePassword(password), 'Mot de passe modifié');
  };

  return (
    <div className="login theme-dark">
      <TitleBar dark />
      <div className="login__inner">
        <div className="login__intro">
          <Monogram size={48} />
          <Wordmark size={28} />
        </div>
        <form className="card login__card" onSubmit={onSubmit} noValidate>
          <h1 className="card__title login__title">Nouveau mot de passe</h1>
          {/* Read-only: tells password managers which account the new password belongs to. */}
          <label className="field">
            Adresse e-mail
            <input type="email" autoComplete="username" value={session.email} readOnly />
          </label>
          <label className="field">
            Nouveau mot de passe
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <label className="field">
            Confirmer le mot de passe
            <input type="password" autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
          </label>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <Button type="submit" size="lg" block disabled={busy}>
            {busy ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
          <div className="login__forgot">
            <button type="button" className="link-btn" disabled={busy} onClick={() => void run(() => repo.skipRecovery())}>
              Continuer sans changer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
