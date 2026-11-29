import { expect, test as base, type Page } from '@playwright/test';

// Real supabase-js client and real HashRouter: both use the URL hash, this is what these tests are about.
const USER = { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'marie.curie@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-11-01T00:00:00Z' };
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

/** Hash of a Supabase e-mail link once verified by the Auth server (implicit flow). */
const linkHash = (type: string) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER.id, exp, role: 'authenticated' })}.c2ln`;
  return `#access_token=${token}&expires_at=${exp}&expires_in=3600&refresh_token=r1&token_type=bearer&type=${type}`;
};

interface Server {
  recover: { url: string; body: unknown }[];
  passwords: string[];
  /** Answer of the next password change, when it must fail. */
  refuse: { status: number; code: string } | null;
  userStatus: number;
}

const test = base.extend<{ server: Server }>({
  server: [
    async ({ page }, use) => {
      const server: Server = { recover: [], passwords: [], refuse: null, userStatus: 200 };
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      await page.route('https://e2e.supabase.co/**', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        const json = (body: unknown, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(body) });
        if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        if (url.pathname === '/auth/v1/recover') {
          server.recover.push({ url: req.url(), body: req.postDataJSON() });
          return json({});
        }
        if (url.pathname === '/auth/v1/user' && req.method() === 'PUT') {
          if (server.refuse) return json({ code: server.refuse.code, error_code: server.refuse.code, message: 'refused', msg: 'refused' }, server.refuse.status);
          server.passwords.push((req.postDataJSON() as { password: string }).password);
          return json(USER);
        }
        if (url.pathname === '/auth/v1/user') return server.userStatus === 200 ? json(USER) : json({ code: 'bad_jwt', message: 'invalid JWT' }, server.userStatus);
        // New account: the cockpit leads to the onboarding.
        if (url.pathname === '/rest/v1/profiles') return json({ id: USER.id, full_name: 'Marie Curie', email: USER.email, locale: 'Français', timezone: 'Europe/Paris', onboarded: false });
        if (url.pathname.startsWith('/rest/v1/')) return json([]);
        return json({ message: 'not mocked' }, 404);
      });
      await use(server);
    },
    { auto: true },
  ],
});

const heading = (page: Page, name: string) => page.getByRole('heading', { name });
const onboarding = (page: Page) => page.getByText('Étape 1 sur 4 · Copropriété');
const fill = async (page: Page, password: string, confirmation = password) => {
  await page.getByLabel('Nouveau mot de passe').fill(password);
  await page.getByLabel('Confirmer le mot de passe').fill(confirmation);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
};

test.describe('Mot de passe oublié (Supabase)', () => {
  test("la demande envoie un lien vers l'app, sans hash", async ({ page, server }) => {
    await page.goto('./#/connexion');
    await page.getByRole('button', { name: 'Mot de passe oublié ?' }).click();
    await expect(page.getByRole('alert')).toHaveText('Adresse e-mail invalide.');
    await page.getByLabel('Adresse e-mail').fill(USER.email);
    await page.getByRole('button', { name: 'Mot de passe oublié ?' }).click();
    await expect(page.getByRole('status')).toContainText('Lien de réinitialisation envoyé');
    await expect(page.getByRole('alert')).toHaveCount(0);
    expect(server.recover).toHaveLength(1);
    expect(server.recover[0]!.body).toMatchObject({ email: USER.email });
    expect(new URL(server.recover[0]!.url).searchParams.get('redirect_to')).toBe(new URL('/', page.url()).href);
  });

  test("le lien ouvre l'écran, le nouveau mot de passe est enregistré, l'app s'ouvre", async ({ page, server }) => {
    await page.goto('./' + linkHash('recovery'));
    await expect(heading(page, 'Nouveau mot de passe')).toBeVisible();
    await expect(page).toHaveURL(/#\/nouveau-mot-de-passe$/);
    await expect(page.getByLabel('Adresse e-mail')).toHaveValue(USER.email);

    await fill(page, 'abc');
    await expect(page.getByRole('alert')).toHaveText('Le mot de passe doit contenir au moins 6 caractères.');
    await fill(page, 'nouveau-secret', 'autre-secret');
    await expect(page.getByRole('alert')).toHaveText('Les deux mots de passe sont différents.');
    expect(server.passwords).toEqual([]);

    await fill(page, 'nouveau-secret');
    await expect(onboarding(page)).toBeVisible();
    await expect(page.getByRole('status')).toContainText('Mot de passe modifié');
    expect(server.passwords).toEqual(['nouveau-secret']);

    // Done for good: a reload or the URL of the screen does not bring it back.
    await page.reload();
    await expect(onboarding(page)).toBeVisible();
    await page.goto('./#/nouveau-mot-de-passe');
    await expect(onboarding(page)).toBeVisible();
  });

  test("l'écran reste demandé après un rechargement ou sur une autre page", async ({ page }) => {
    await page.goto('./' + linkHash('recovery'));
    await expect(heading(page, 'Nouveau mot de passe')).toBeVisible();
    await page.reload();
    await expect(heading(page, 'Nouveau mot de passe')).toBeVisible();
    await page.goto('./#/analyse');
    await expect(heading(page, 'Nouveau mot de passe')).toBeVisible();
    await page.getByRole('button', { name: 'Continuer sans changer' }).click();
    await expect(onboarding(page)).toBeVisible();
  });

  test('un refus du serveur est expliqué et permet de réessayer', async ({ page, server }) => {
    server.refuse = { status: 422, code: 'same_password' };
    await page.goto('./' + linkHash('recovery'));
    await fill(page, 'nouveau-secret');
    await expect(page.getByRole('alert')).toHaveText("Choisissez un mot de passe différent de l'ancien.");
    server.refuse = null;
    await fill(page, 'nouveau-secret');
    await expect(onboarding(page)).toBeVisible();
  });

  test('un lien expiré est signalé une seule fois', async ({ page }) => {
    await page.goto('./#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    await expect(heading(page, 'Bon retour')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Ce lien a expiré ou a déjà été utilisé.');
    await page.reload();
    await expect(heading(page, 'Bon retour')).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('un jeton refusé ramène à la connexion avec une explication', async ({ page, server }) => {
    server.userStatus = 403;
    await page.goto('./' + linkHash('recovery'));
    await expect(heading(page, 'Bon retour')).toBeVisible();
    await expect(page.getByRole('alert')).toContainText("Ce lien n'a pas pu être vérifié.");
    expect(page.url()).not.toContain('access_token');
  });

  test("le lien de confirmation d'e-mail connecte sans demander de mot de passe", async ({ page }) => {
    await page.goto('./' + linkHash('signup'));
    await expect(onboarding(page)).toBeVisible();
    expect(page.url()).not.toContain('access_token');
  });
});
