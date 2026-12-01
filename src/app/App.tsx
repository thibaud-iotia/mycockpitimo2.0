import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { Repository } from '@/data';
import { Analyse } from '@/screens/Analyse';
import { Assembly } from '@/screens/Assembly';
import { AssemblyForm } from '@/screens/AssemblyForm';
import { Assistant } from '@/screens/Assistant';
import { BudgetForm } from '@/screens/BudgetForm';
import { Copro } from '@/screens/Copro';
import { Documents } from '@/screens/Documents';
import { Home } from '@/screens/Home';
import { Import } from '@/screens/Import';
import { Incidents } from '@/screens/Incidents';
import { Login } from '@/screens/Login';
import { NewPassword } from '@/screens/NewPassword';
import { Onboarding } from '@/screens/Onboarding';
import { Payments } from '@/screens/Payments';
import { Profile } from '@/screens/Profile';
import { Trends } from '@/screens/Trends';
import { AppShell, RequireAuth, RequireCockpit } from './AppShell';
import { AppProviders } from './providers';
import { PlatformRoot } from './PlatformRoot';

/** Opt in to React Router v7 behaviours now (silences deprecation warnings, eases the upgrade). */
export const ROUTER_FUTURE = { v7_startTransition: true, v7_relativeSplatPath: true } as const;

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/connexion" element={<Login />} />
      <Route path="/nouveau-mot-de-passe" element={<NewPassword />} />
      <Route element={<RequireAuth />}>
        <Route element={<RequireCockpit onboarding />}>
          <Route path="/bienvenue" element={<Onboarding />} />
        </Route>
        <Route element={<RequireCockpit />}>
          <Route element={<AppShell />}>
            <Route index element={<Home />} />
            <Route path="analyse" element={<Analyse />} />
            <Route path="importer" element={<Import />} />
            <Route path="paiements" element={<Payments />} />
            <Route path="copro" element={<Copro />} />
            <Route path="copro/assistant" element={<Assistant />} />
            <Route path="copro/documents" element={<Documents />} />
            <Route path="copro/ag" element={<Assembly />} />
            <Route path="copro/ag/modifier" element={<AssemblyForm />} />
            <Route path="copro/budget" element={<BudgetForm />} />
            <Route path="copro/signalements" element={<Incidents />} />
            <Route path="copro/tendances" element={<Trends />} />
            <Route path="profil" element={<Profile />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

/** HashRouter: works identically on a static host, in an iOS home-screen web app and under Electron's file:// protocol. */
export function App({ repo }: { repo: Repository }) {
  return (
    <AppProviders repo={repo}>
      <PlatformRoot />
      <HashRouter future={ROUTER_FUTURE}>
        <AppRoutes />
      </HashRouter>
    </AppProviders>
  );
}
