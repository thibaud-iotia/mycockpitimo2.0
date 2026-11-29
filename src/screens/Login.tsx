import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useRepo, useSession, useToast } from '@/app/providers';
import { TitleBar } from '@/app/TitleBar';
import { DEMO_EMAIL, DEMO_PASSWORD } from '@/data/seed';
import { Button, Monogram, Wordmark } from '@/ui/primitives';

export function Login() {
  const repo = useRepo();
  const { session } = useSession();
  const navigate = useNavigate();
  const say = useToast();
  const demo = repo.mode === 'demo';
  const [email, setEmail] = useState(demo ? DEMO_EMAIL : '');
  const [password, setPassword] = useState(demo ? DEMO_PASSWORD : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'in' | 'up' | null>(null);

  // The app was opened by an e-mail link that failed (expired, already used…).
  useEffect(() => {
    let alive = true;
    void repo.getLinkError().then((e) => alive && e && setError(e));
    return () => {
      alive = false;
    };
  }, [repo]);

  if (session && !busy) return <Navigate to="/" replace />;

  const run = async (kind: 'in' | 'up') => {
    setError('');
    setBusy(kind);
    try {
      if (kind === 'in') {
        await repo.signIn(email.trim(), password);
        navigate('/', { replace: true });
      } else {
        await repo.signUp(email.trim(), password);
        navigate('/bienvenue', { replace: true });
      }
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run('in');
  };

  const forgot = async () => {
    setError('');
    try {
      await repo.resetPassword(email.trim());
      say('Lien de réinitialisation envoyé à ' + email.trim());
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="login theme-dark">
      <TitleBar dark />
      <div className="login__inner">
        <div className="login__intro">
          <Monogram size={48} />
          <Wordmark size={28} />
          <p>Vérifiez vos charges de copropriété en 30 secondes. Chaque quote-part, recalculée au tantième près.</p>
        </div>
        <form className="card login__card" onSubmit={onSubmit} noValidate>
          <h1 className="card__title login__title">Bon retour</h1>
          <label className="field">
            Adresse e-mail
            <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="field">
            Mot de passe
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
          <Button type="submit" size="lg" block disabled={!!busy}>
            {busy === 'in' ? 'Connexion…' : 'Se connecter'}
          </Button>
          <div className="login__forgot">
            <button type="button" className="link-btn" onClick={forgot}>
              Mot de passe oublié ?
            </button>
          </div>
          <div className="divider">ou</div>
          <Button variant="secondary" size="lg" block disabled={!!busy} onClick={() => run('up')}>
            {busy === 'up' ? 'Création…' : 'Créer un compte'}
          </Button>
          {demo && <p className="login__demo">Mode démo : données d'exemple stockées sur cet appareil.</p>}
        </form>
        <div className="login__usps">
          <span>✓ Calcul par tantièmes</span>
          <span>✓ Alertes d'écart</span>
          <span>✓ Export AG</span>
        </div>
      </div>
    </div>
  );
}
