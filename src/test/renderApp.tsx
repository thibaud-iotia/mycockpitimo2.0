import { QueryClient } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes, ROUTER_FUTURE } from '@/app/App';
import { AppProviders } from '@/app/providers';
import { DemoRepository } from '@/data/demoRepository';
import { memoryStore } from '@/data/storage';

/** Renders the full app on a route with an isolated demo repository. */
export async function renderApp(path = '/', { signedIn = true, repo = new DemoRepository({ store: memoryStore(), tickMs: 1 }) } = {}) {
  if (signedIn) await repo.signIn('jean.dubois@example.com', 'motdepasse');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  const utils = render(
    <AppProviders repo={repo} queryClient={qc}>
      <MemoryRouter initialEntries={[path]} future={ROUTER_FUTURE}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
  await act(async () => {}); // flush the async session lookup
  return { ...utils, user, repo };
}
