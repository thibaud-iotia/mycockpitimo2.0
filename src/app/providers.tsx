import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Repository, Session } from '@/data';
import { safeStorage } from '@/data/storage';
import { deriveCockpit } from '@/domain/insights';
import type { Cockpit } from '@/domain/types';

// ---------------------------------------------------------------- repository
const RepoCtx = createContext<Repository | null>(null);
export const useRepo = () => {
  const r = useContext(RepoCtx);
  if (!r) throw new Error('useRepo outside <AppProviders>');
  return r;
};

// ---------------------------------------------------------------- session
interface SessionState {
  session: Session | null;
  loading: boolean;
}
const SessionCtx = createContext<SessionState>({ session: null, loading: true });
export const useSession = () => useContext(SessionCtx);

function SessionProvider({ children }: { children: ReactNode }) {
  const repo = useRepo();
  const qc = useQueryClient();
  const [state, setState] = useState<SessionState>({ session: null, loading: true });
  useEffect(() => {
    let alive = true;
    let userId: string | undefined;
    repo.getSession().then((session) => {
      if (!alive) return;
      userId = session?.userId;
      setState({ session, loading: false });
    });
    const off = repo.onAuthChange((session) => {
      // Same user (token refreshed, tab focused, password changed): keep the screen and what is being typed on it.
      if (session?.userId !== userId) qc.removeQueries({ queryKey: ['cockpit'] });
      userId = session?.userId;
      setState({ session, loading: false });
    });
    return () => {
      alive = false;
      off();
    };
  }, [repo, qc]);
  return <SessionCtx.Provider value={state}>{children}</SessionCtx.Provider>;
}

// ---------------------------------------------------------------- theme
const store = safeStorage();
interface ThemeState {
  dark: boolean;
  toggle: () => void;
}
const ThemeCtx = createContext<ThemeState>({ dark: false, toggle: () => {} });
export const useTheme = () => useContext(ThemeCtx);

function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(() => store.get('mci_dark') === '1');
  const toggle = useCallback(() => {
    setDark((d) => {
      store.set('mci_dark', d ? '0' : '1');
      return !d;
    });
  }, []);
  return <ThemeCtx.Provider value={useMemo(() => ({ dark, toggle }), [dark, toggle])}>{children}</ThemeCtx.Provider>;
}

// ---------------------------------------------------------------- toast
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const say = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 2600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <ToastCtx.Provider value={say}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {msg && <div className="toast">{msg}</div>}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------------------------------------------------------------- data hooks
export const COCKPIT_KEY = ['cockpit'] as const;

export function useCockpit() {
  const repo = useRepo();
  const { session } = useSession();
  // Back online: reload at once, which also sends the changes queued offline (Supabase mode).
  return useQuery({ queryKey: [...COCKPIT_KEY, session?.userId], queryFn: () => repo.getCockpit(), enabled: !!session, refetchOnReconnect: 'always' });
}

/** Cockpit snapshot + derived figures. Only call below <RequireCockpit>, which guarantees data is loaded. */
export function useCockpitData(): { c: Cockpit; d: ReturnType<typeof deriveCockpit> } {
  const { data } = useCockpit();
  if (!data) throw new Error('useCockpitData used before data was loaded');
  const d = useMemo(() => deriveCockpit(data), [data]);
  return { c: data, d };
}

/** Mutation that refreshes the cockpit snapshot afterwards. */
export function useRepoMutation<A, R = unknown>(fn: (repo: Repository, arg: A) => Promise<R>) {
  const repo = useRepo();
  const qc = useQueryClient();
  return useMutation<R, Error, A>({
    mutationFn: (arg: A) => fn(repo, arg),
    onSuccess: () => qc.invalidateQueries({ queryKey: COCKPIT_KEY }),
  });
}

// ---------------------------------------------------------------- root
export function AppProviders({ repo, children, queryClient }: { repo: Repository; children: ReactNode; queryClient?: QueryClient }) {
  // networkMode 'always': offline, queries still run (the repository serves the snapshot kept on the device) and
  // mutations fail with an error instead of staying paused forever.
  const [qc] = useState(
    () =>
      queryClient ??
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false, networkMode: 'always' },
          mutations: { networkMode: 'always' },
        },
      }),
  );
  return (
    <RepoCtx.Provider value={repo}>
      <QueryClientProvider client={qc}>
        <SessionProvider>
          <ThemeProvider>
            <ToastProvider>{children}</ToastProvider>
          </ThemeProvider>
        </SessionProvider>
      </QueryClientProvider>
    </RepoCtx.Provider>
  );
}
