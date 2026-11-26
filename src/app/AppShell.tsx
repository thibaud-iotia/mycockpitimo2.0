import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { dateTimeLong, firstName, initials } from '@/domain/format';
import { Icon, type IconName } from '@/ui/Icon';
import { Button, Monogram, Wordmark, cx } from '@/ui/primitives';
import { NotificationBell } from './NotificationBell';
import { useCockpit, useCockpitData, useSession, useTheme } from './providers';
import { useIsDesktop } from './useIsDesktop';

export const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Accueil', icon: 'home' },
  { to: '/analyse', label: 'Analyse', icon: 'search' },
  { to: '/importer', label: 'Importer', icon: 'upload' },
  { to: '/paiements', label: 'Paiements', icon: 'wallet' },
  { to: '/copro', label: 'Copro', icon: 'building' },
];

export const COPRO_SUBPAGES = ['assistant', 'documents', 'ag', 'signalements', 'tendances'];

function useHeader() {
  const { c, d } = useCockpitData();
  const path = useLocation().pathname;
  const call = d.currentCall?.label ?? '';
  const map: Record<string, [string, string]> = {
    '/': [`Bonjour ${firstName(c.profile.fullName)}`, [d.lotsLabel, call].filter(Boolean).join(' · ')],
    '/analyse': ['Analyse des charges', call ? `Appel ${call}` : 'Aucun appel'],
    '/importer': ['Importer', 'Appel de charges'],
    '/paiements': ['Paiements', `Exercice ${d.fiscalYearLabel}`],
    '/copro': ['Ma copropriété', c.copro.name],
    '/profil': ['Profil', 'Compte'],
    '/copro/assistant': ['Assistant', 'Vos charges, expliquées'],
    '/copro/documents': ['Documents', 'Coffre-fort de la copro'],
    '/copro/ag': ['Assemblée générale', 'Préparez votre vote'],
    '/copro/ag/modifier': ['Assemblée générale', 'Convocation et résolutions'],
    '/copro/budget': ['Budget de la copro', `Exercice ${d.fiscalYearLabel}`],
    '/copro/signalements': ['Signalements', "Problèmes dans l'immeuble"],
    '/copro/tendances': ['Tendances', `Charges depuis ${c.annualTotals[0] ? d.yearLabel(c.annualTotals[0].year) : '—'}`],
  };
  const [title, eyebrow] = map[path] ?? ['', ''];
  return { title, eyebrow, isSub: path.startsWith('/copro/') };
}

function ThemeButton() {
  const { dark, toggle } = useTheme();
  const label = dark ? 'Clair' : 'Sombre';
  return (
    <button type="button" className="theme-btn" onClick={toggle} aria-label={`Passer en thème ${label.toLowerCase()}`}>
      <Icon name={dark ? 'sun' : 'moon'} size={18} />
      <span className="theme-btn__label">{label}</span>
    </button>
  );
}

function Sidebar() {
  const { c, d } = useCockpitData();
  const navigate = useNavigate();
  return (
    <aside className="sidebar no-print">
      <div className="sidebar__brand">
        <Monogram />
        <Wordmark />
      </div>
      <nav className="sidebar__nav" aria-label="Navigation principale">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => cx('sidenav', isActive && 'is-active')}>
            <Icon name={t.icon} />
            {t.label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar__foot">
        <div className="sidebar__tip">
          <b>Raccourci iPhone</b>
          <br />
          Envoyez un appel de charges depuis Photos ou Mail en un geste.
        </div>
        <button type="button" className="sidebar__me" onClick={() => navigate('/profil')}>
          <span className="avatar">{initials(c.profile.fullName)}</span>
          <span>
            {c.profile.fullName}
            <small>{d.lotsLabel}</small>
          </span>
        </button>
      </div>
    </aside>
  );
}

function BottomNav() {
  return (
    <nav className="bottomnav no-print" aria-label="Navigation principale">
      {TABS.map((t) => (
        <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => cx('bottomnav__tab', isActive && 'is-active')}>
          <Icon name={t.icon} size={22} />
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppShell() {
  const desktop = useIsDesktop();
  const { dark } = useTheme();
  const { c } = useCockpitData();
  const { title, eyebrow, isSub } = useHeader();
  const navigate = useNavigate();
  return (
    <div className={cx('shell', dark ? 'theme-dark' : 'theme-light', desktop ? 'shell--desktop' : 'shell--mobile')}>
      {desktop && <Sidebar />}
      <main className="main">
        <div className="main__inner">
          <header className="page-header no-print">
            <div>
              {isSub && (
                <Link to="/copro" className="back-link">
                  ← Ma copropriété
                </Link>
              )}
              <div className="eyebrow">{eyebrow}</div>
              <h1 className="page-title">{title}</h1>
            </div>
            <div className="page-header__actions">
              <NotificationBell />
              <ThemeButton />
              {!desktop && (
                <button type="button" className="avatar avatar--btn" aria-label="Profil" onClick={() => navigate('/profil')}>
                  {initials(c.profile.fullName)}
                </button>
              )}
            </div>
          </header>
          {c.offlineSince && (
            <div className="offline-banner no-print" role="status" data-testid="offline-banner">
              Hors ligne · données du {dateTimeLong(c.offlineSince)}. Les modifications reprendront avec la connexion.
            </div>
          )}
          <Outlet />
        </div>
      </main>
      {!desktop && <BottomNav />}
    </div>
  );
}

// ---------------------------------------------------------------- guards
export function Splash() {
  return (
    <div className="splash" aria-busy="true">
      <Monogram size={48} />
    </div>
  );
}

export function RequireAuth() {
  const { session, loading } = useSession();
  if (loading) return <Splash />;
  if (!session) return <Navigate to="/connexion" replace />;
  return <Outlet />;
}

/** Loads the cockpit and redirects to onboarding while the account is not set up. */
export function RequireCockpit({ onboarding = false }: { onboarding?: boolean }) {
  const q = useCockpit();
  if (q.isPending) return <Splash />;
  if (q.isError)
    return (
      <div className="splash">
        <div className="card" style={{ maxWidth: 420, textAlign: 'center' }}>
          <p>Impossible de charger vos données : {(q.error as Error).message}</p>
          <Button onClick={() => q.refetch()}>Réessayer</Button>
        </div>
      </div>
    );
  if (!onboarding && !q.data.onboarded) return <Navigate to="/bienvenue" replace />;
  return <Outlet />;
}
