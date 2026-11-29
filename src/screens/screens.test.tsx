import { act, screen, waitFor, within } from '@testing-library/react';
import { renderApp } from '@/test/renderApp';
import { validateStep } from './Onboarding';
import { DemoRepository } from '@/data/demoRepository';
import { memoryStore } from '@/data/storage';
import type { LlmRequest } from '@/domain/assistantLlm';

const n = (s: string | null) => (s ?? '').replace(/ /g, ' ');

describe('Login', () => {
  it('redirects anonymous users to the login screen and signs in', async () => {
    const { user } = await renderApp('/', { signedIn: false });
    expect(await screen.findByRole('heading', { name: 'Bon retour' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('heading', { name: 'Bonjour Jean' })).toBeInTheDocument();
  });

  it('shows validation errors', async () => {
    const { user } = await renderApp('/connexion', { signedIn: false });
    const email = await screen.findByLabelText('Adresse e-mail');
    await user.clear(email);
    await user.type(email, 'pas-un-email');
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Adresse e-mail invalide.');
  });

  it('creates an account and starts onboarding', async () => {
    const { user, repo } = await renderApp('/connexion', { signedIn: false });
    await user.click(await screen.findByRole('button', { name: 'Créer un compte' }));
    expect(screen.getByRole('heading', { name: 'Créer un compte' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mot de passe oublié ?' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Indiquez votre nom.');
    expect(await repo.getSession()).toBeNull();

    await user.type(screen.getByLabelText('Nom complet'), ' Marie  Curie ');
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(await screen.findByText('Étape 1 sur 4 · Copropriété')).toBeInTheDocument();
    expect((await repo.getCockpit()).profile.fullName).toBe('Marie Curie');
  });

  it('comes back from the sign-up form, and explains a refused sign-up', async () => {
    const { user, repo } = await renderApp('/connexion', { signedIn: false });
    vi.spyOn(repo, 'signUp').mockRejectedValueOnce(new Error('Vérifiez votre boîte mail'));
    await user.click(await screen.findByRole('button', { name: 'Créer un compte' }));
    await user.type(screen.getByLabelText('Nom complet'), 'Marie Curie');
    await user.click(screen.getByRole('button', { name: 'Créer mon compte' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Vérifiez votre boîte mail');

    await user.click(screen.getByRole('button', { name: "J'ai déjà un compte" }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Nom complet')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Se connecter' }));
    expect(await screen.findByRole('heading', { name: 'Bonjour Jean' })).toBeInTheDocument();
  });
});

describe('Home', () => {
  it('shows the amount due, the main alert and the last analysis', async () => {
    await renderApp('/');
    expect(n((await screen.findByTestId('remaining')).textContent)).toBe('354,57 €');
    expect(n(screen.getByTestId('alert-card').textContent)).toContain('Ascenseur bât. A : +1,00 € (+22 %)');
    expect(screen.getByTestId('exact-count')).toHaveTextContent('8 / 11');
    expect(screen.getByText('Lots 0101 · 0012 · T4 2026')).toBeInTheDocument();
  });
});

describe('Analyse', () => {
  it('groups lines by lot, filters exact lines out and expands a line', async () => {
    const { user } = await renderApp('/analyse');
    expect(await screen.findAllByTestId('charge-line')).toHaveLength(11);
    expect(n(screen.getByTestId('total-variance').textContent)).toContain('+1,89 €');
    expect(within(screen.getByRole('region', { name: 'Lot 0012' })).getAllByTestId('charge-line')).toHaveLength(6);

    await user.click(screen.getByRole('button', { name: 'Écarts seulement' }));
    expect(screen.getAllByTestId('charge-line')).toHaveLength(3);
    expect(screen.queryByRole('region', { name: 'Lot 0101' })).not.toBeInTheDocument();

    const lift = screen.getAllByTestId('charge-line').find((el) => el.textContent?.includes('Ascenseur'))!;
    await user.click(within(lift).getByRole('button', { expanded: false }));
    expect(within(lift).getByText(/arrondi appliqué sur la clé/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Comparer à 2025' }));
    expect(n(within(lift).getByText(/Année précédente/).textContent)).toContain('4,50 € → cette année : 5,59 €');
  });

  it('explains truncation by the syndic', async () => {
    await renderApp('/analyse?ligne=l2');
    expect(await screen.findByText(/le syndic arrondit au centime inférieur/)).toBeInTheDocument();
  });

  it('opens the line passed in the URL', async () => {
    await renderApp('/analyse?ligne=l10');
    expect(await screen.findByText(/arrondi appliqué sur la clé/)).toBeInTheDocument();
  });
});

describe('Assistant', () => {
  it('answers a suggested question and drafts a letter', async () => {
    const { user, repo } = await renderApp('/copro/assistant');
    expect(await screen.findByText(/J'ai relu votre appel T4 2026/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Rédige un message au syndic' }));
    expect(await screen.findByText(/Madame, Monsieur/, {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copier' })).toBeInTheDocument();
    await waitFor(async () => expect((await repo.getCockpit()).chat).toHaveLength(2));
  });

  it('uses the online assistant with a backend, anonymised, and signs the letter locally', async () => {
    const repo = new DemoRepository({ store: memoryStore(), tickMs: 1 });
    Object.defineProperty(repo, 'mode', { value: 'supabase' });
    const sent: LlmRequest[] = [];
    repo.askAssistant = async (req) => {
      sent.push(req);
      return { content: 'Madame, Monsieur,\nMerci de détailler la répartition.\n[Votre nom]', isDraft: true };
    };
    const { user } = await renderApp('/copro/assistant', { repo });
    expect(await screen.findByTestId('assistant-privacy')).toHaveTextContent('Claude');
    await user.type(screen.getByLabelText('Votre question'), 'Je suis Jean Dubois, rédige un courrier{Enter}');
    expect(await screen.findByText(/Jean Dubois, lots 0101 · 0012/)).toBeInTheDocument();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.question).toBe('Je suis [nom] [nom], rédige un courrier');
    expect(JSON.stringify(sent[0])).not.toMatch(/Dubois|jean\.dubois|Lilas/);
  });
});

describe('Documents', () => {
  it('searches and filters by category', async () => {
    const { user } = await renderApp('/copro/documents');
    expect(await screen.findAllByTestId('doc-row')).toHaveLength(8);
    await user.click(screen.getByRole('button', { name: 'Contrats' }));
    expect(screen.getAllByTestId('doc-row')).toHaveLength(2);
    await user.type(screen.getByLabelText('Rechercher un document'), 'zzz');
    expect(screen.getByText('Aucun document ne correspond.')).toBeInTheDocument();
  });
});

describe('Assembly', () => {
  it('shows the personal impact of a resolution and records a vote', async () => {
    const { user, repo } = await renderApp('/copro/ag');
    expect(n((await screen.findByText(/Pour vous/)).textContent)).toContain('environ +45,38 € par an');
    const reso = screen.getAllByTestId('resolution')[1]!;
    await user.click(within(reso).getByRole('button', { name: 'Pour' }));
    await waitFor(async () => expect((await repo.getCockpit()).assembly?.resolutions[1]?.vote).toBe('Pour'));
  });
});

describe('Incidents', () => {
  it('reports a new incident', async () => {
    const { user } = await renderApp('/copro/signalements');
    await user.click(await screen.findByRole('button', { name: 'Signaler un problème' }));
    await user.click(screen.getByRole('button', { name: 'Fuite' }));
    await user.type(screen.getByLabelText('Lieu'), 'Cave 12');
    await user.type(screen.getByLabelText('Description'), 'Tuyau qui goutte');
    await user.click(screen.getByRole('button', { name: 'Envoyer au syndic' }));
    expect(await screen.findByText('Fuite : Tuyau qui goutte')).toBeInTheDocument();
    expect(screen.getAllByTestId('incident')).toHaveLength(3);
  });
});

describe('Payments', () => {
  it('shows the schedule and the account statement', async () => {
    await renderApp('/paiements');
    expect(await screen.findAllByTestId('schedule-row')).toHaveLength(4);
    expect(screen.getAllByTestId('statement-row')).toHaveLength(11);
    expect(n(screen.getByTestId('statement').textContent)).toContain('Montant à payer : 354,57 € pour le 1er décembre 2026');
  });
});

describe('Profile', () => {
  it('toggles a notification preference', async () => {
    const { user, repo } = await renderApp('/profil');
    const sw = await screen.findByRole('switch', { name: 'Rappel assemblée générale' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await user.click(sw);
    await waitFor(() => expect(sw).toHaveAttribute('aria-checked', 'true'));
    expect((await repo.getCockpit()).prefs.agReminder).toBe(true);
  });
});

describe('Profile: personal details', () => {
  it('changes the name everywhere it is shown', async () => {
    const { user, repo } = await renderApp('/profil');
    await user.click(await screen.findByRole('button', { name: 'Modifier mon nom' }));
    const input = screen.getByLabelText(/Nom complet/);
    expect(input).toHaveValue('Jean Dubois');
    await user.clear(input);
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Indiquez votre nom.');

    await user.type(input, '  Marie   Curie ');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await waitFor(() => expect(screen.getByTestId('profile-name')).toHaveTextContent('Marie Curie'));
    expect(screen.getByRole('button', { name: /^MC\s*Marie Curie/ })).toBeInTheDocument(); // sidebar card
    expect(screen.queryByLabelText(/Nom complet/)).not.toBeInTheDocument();
    expect((await repo.getCockpit()).profile).toMatchObject({ fullName: 'Marie Curie', email: 'jean.dubois@example.com' });
  });

  it('forgets a cancelled change and explains a refused one', async () => {
    const { user, repo } = await renderApp('/profil');
    await user.click(await screen.findByRole('button', { name: 'Modifier mon nom' }));
    await user.type(screen.getByLabelText(/Nom complet/), ' Martin');
    await user.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.getByTestId('profile-name')).toHaveTextContent('Jean Dubois');

    vi.spyOn(repo, 'updateProfile').mockRejectedValueOnce(new Error('refusé'));
    await user.click(screen.getByRole('button', { name: 'Modifier mon nom' }));
    expect(screen.getByLabelText(/Nom complet/)).toHaveValue('Jean Dubois');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('refusé');
  });

  it('changes the password after checking the form', async () => {
    const { user, repo } = await renderApp('/profil');
    const change = vi.spyOn(repo, 'changePassword');
    await user.click(await screen.findByRole('button', { name: 'Modifier mon mot de passe' }));
    const save = () => user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await save();
    expect(screen.getByRole('alert')).toHaveTextContent('Indiquez votre mot de passe actuel.');
    await user.type(screen.getByLabelText('Mot de passe actuel'), 'motdepasse');
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'abc');
    await save();
    expect(screen.getByRole('alert')).toHaveTextContent('au moins 6 caractères');
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'defg');
    await save();
    expect(screen.getByRole('alert')).toHaveTextContent('Les deux mots de passe sont différents.');
    expect(change).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Confirmer le mot de passe'), 'abcdefg');
    change.mockRejectedValueOnce(new Error('Mot de passe actuel incorrect.'));
    await save();
    expect(await screen.findByText('Mot de passe actuel incorrect.')).toBeInTheDocument();
    await save();
    expect(change).toHaveBeenLastCalledWith('motdepasse', 'abcdefg');
    expect(await screen.findByText('Mot de passe modifié')).toBeInTheDocument();
    expect(screen.queryByLabelText('Nouveau mot de passe')).not.toBeInTheDocument();
  });

  it('keeps what is being typed when the session of the same user is renewed', async () => {
    const { user, repo } = await renderApp('/profil');
    await user.click(await screen.findByRole('button', { name: 'Modifier mon nom' }));
    await user.type(screen.getByLabelText(/Nom complet/), ' Martin');
    await act(async () => void (await repo.signIn('jean.dubois@example.com', 'motdepasse')));
    expect(screen.getByLabelText(/Nom complet/)).toHaveValue('Jean Dubois Martin');
  });
});

describe('Title bar (Windows app)', () => {
  afterEach(() => {
    delete window.mycockpit;
  });

  it('does not exist in a browser', async () => {
    await renderApp('/');
    expect(await screen.findByRole('heading', { name: 'Bonjour Jean' })).toBeInTheDocument();
    expect(screen.queryByTestId('titlebar')).not.toBeInTheDocument();
  });

  it('gives the window buttons the colour of the screen shown', async () => {
    const setTitleBar = vi.fn();
    window.mycockpit = { platform: 'win32', isDesktop: true, printToPDF: async () => null, setTitleBar };
    const { user } = await renderApp('/', { signedIn: false });
    const signIn = await screen.findByRole('button', { name: 'Se connecter' });
    expect(setTitleBar).toHaveBeenLastCalledWith(true); // sign-in screen: always dark
    await user.click(signIn);
    expect(await screen.findByRole('heading', { name: 'Bonjour Jean' })).toBeInTheDocument();
    expect(screen.getAllByTestId('titlebar')).toHaveLength(1);
    expect(setTitleBar).toHaveBeenLastCalledWith(false);
    await user.click(screen.getByRole('button', { name: /thème sombre/ }));
    expect(setTitleBar).toHaveBeenLastCalledWith(true);
    await user.click(screen.getByRole('button', { name: /thème clair/ }));
    expect(setTitleBar).toHaveBeenLastCalledWith(false);
  });
});

describe('Onboarding validation', () => {
  const ok = {
    copro: 'Le Clos',
    address: '1 rue Haute',
    syndic: '',
    lot: 'B12',
    shares: '50',
    totalShares: '1000',
    callFrequency: 'Trimestrielle' as const,
    callAmount: '300,50',
    fiscalStartMonth: 1,
    reminders: true,
    varianceAlerts: true,
  };
  it('accepts a complete form', () => {
    expect([0, 1, 2, 3].map((s) => validateStep(s, ok))).toEqual(['', '', '', '']);
  });
  it('rejects missing or inconsistent values', () => {
    expect(validateStep(0, { ...ok, copro: ' ' })).toMatch(/nom de la copropriété/);
    expect(validateStep(1, { ...ok, shares: '1,5' })).toMatch(/entier positif/);
    expect(validateStep(1, { ...ok, totalShares: '10' })).toMatch(/supérieur ou égal/);
    expect(validateStep(2, { ...ok, callAmount: '0' })).toMatch(/montant/);
  });
});

describe('Offline sync notice', () => {
  it('shows changes waiting to be sent and the ones the server refused', async () => {
    const repo = new DemoRepository({ store: memoryStore(), tickMs: 1 });
    const base = repo.getCockpit.bind(repo);
    let errors: string[] | undefined = ['Vote : resolution not found'];
    repo.getCockpit = async () => ({ ...(await base()), offlineSince: '2026-11-25T18:00:00', pendingChanges: 2, syncErrors: errors });
    repo.clearSyncErrors = async () => {
      errors = undefined;
    };
    const { user } = await renderApp('/', { repo });
    expect(await screen.findByTestId('offline-banner')).toHaveTextContent("Hors ligne · données du 25 novembre 2026 · 18 h 00. 2 modifications en attente d'envoi");
    expect(screen.getByTestId('sync-errors')).toHaveTextContent('Vote : resolution not found');
    await user.click(within(screen.getByTestId('sync-errors')).getByRole('button', { name: 'Fermer' }));
    await waitFor(() => expect(screen.queryByTestId('sync-errors')).not.toBeInTheDocument());
  });
});
