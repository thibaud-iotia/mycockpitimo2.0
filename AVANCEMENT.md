# Mycockpitimo 2.0 — choix techniques et avancement

> Dernière mise à jour : 29/11/2026 (profil modifiable, fenêtre Windows intégrée)
> Source des maquettes : projet Claude Design « Mycockpitimo » (`Mycockpitimo.dc.html` + design system Certflix). Une copie décodée est dans `design/` pour référence.

## 1. Objectif

Mettre en œuvre les maquettes Mycockpitimo (vérification des charges de copropriété au tantième près) sur trois cibles avec **un seul code** :

| Cible | Comment |
|---|---|
| Web | Build Vite statique, hébergeable n'importe où (sous-dossier compris, `base: './'`). **Cible : GitHub Pages** (`.github/workflows/pages.yml`, vérifié servi depuis un sous-dossier) |
| Mobile (raccourci iPhone) | PWA : manifeste, icône `apple-touch-icon`, `apple-mobile-web-app-capable`, service worker (démarrage hors ligne). « Partager › Sur l'écran d'accueil » dans Safari |
| Desktop (**Windows seul**) | Electron charge le même build (`dist/index.html`) ; export PDF natif via IPC ; installeur NSIS |

## 2. Choix techniques

| Sujet | Choix | Pourquoi |
|---|---|---|
| Front | **React 18 + TypeScript + Vite 6** | Demandé (React) ; Vite = build rapide, sortie statique compatible web/PWA/Electron |
| Routage | **HashRouter** (react-router 6, flags v7 activés) | Seul mode qui marche à l'identique sur hébergement statique, web app iOS et `file://` d'Electron |
| Données côté client | **TanStack Query** | Cache, invalidation après mutation, états chargement/erreur |
| Backend | **Supabase** (Auth email/mot de passe, Postgres + RLS, Storage, Edge Functions) | Demandé ; RLS = sécurité au niveau des lignes sans API maison |
| Abstraction données | Interface `Repository` avec 2 implémentations : `SupabaseRepository` et `DemoRepository` (localStorage, données de la maquette) | L'app tourne **sans backend** (démo, dev, e2e déterministes). Bascule automatique : pas de `VITE_SUPABASE_URL` ⇒ mode démo |
| Styles | CSS natif + **tokens du design system** copiés dans `src/styles/tokens/` ; composants DS (Button, Badge, ProgressBar, ProgressRing) portés en React dans `src/ui/primitives.tsx` | Fidélité à la maquette sans dépendre du bundle global `window.CertflixDesignSystem` |
| Polices | `@fontsource` (auto-hébergées) au lieu de Google Fonts | Fonctionne hors ligne (PWA, Electron) et compatible CSP stricte |
| Logique métier | Fonctions pures dans `src/domain/` (quote-parts, écarts, échéancier, santé, tendances, assistant) | Testables unitairement, partagées par tous les écrans |
| Lecture des appels de fonds | **pdfjs-dist** (build legacy, chargé à la demande) extrait le texte positionné **sur l'appareil**, puis un parseur par logiciel de syndic (`src/domain/import/timci.ts`) lit l'en-tête, les lots, les postes, les totaux et le relevé de compte. Écran de relecture avec contrôles arithmétiques avant enregistrement | Gratuit, hors ligne, aucune donnée envoyée à un tiers ; déterministe et testable. Repli serveur (OCR / LLM) prévu pour les photos et les formats inconnus |
| Assistant | **Claude Opus 5.5** (`claude-opus-5-5`) via l'Edge Function `assistant` (SDK `@anthropic-ai/sdk` 1.8.0, clé en secret Supabase) ; sortie structurée `{content, isDraft}`, effort `medium`, repli serveur automatique en cas de refus (`fallbacks: "default"`) ; quota quotidien par utilisateur (30 par défaut). **Données anonymisées** : le contexte est construit sur l'appareil (`src/domain/assistantLlm.ts`) avec montants, clés, postes, numéros et types de lots ; nom, e-mail, adresse, références syndic, libellés du relevé et IBAN ne partent jamais (caviardage des questions et de l'historique, deuxième passe côté serveur) ; le courrier est signé « [Votre nom] » puis complété sur l'appareil. Sans backend ou en cas d'erreur : moteur local, avec mention | Décision produit 26/11 ; même interface `AssistantEngine` |
| Desktop | **Electron 45**, `contextIsolation`, `sandbox`, preload minimal (`window.mycockpit`) ; liens externes ouverts dans le navigateur | Sécurité Electron recommandée |
| Sécurité web | CSP injectée au build (pas en dev, Fast Refresh a besoin d'inline) | |
| Tests unitaires | **Vitest + Testing Library** (jsdom) | Même config que Vite |
| Qualité | **ESLint 9** (flat config, typescript-eslint, react-hooks), 0 avertissement toléré ; **GitHub Actions** (`.github/workflows/ci.yml`) : typecheck + lint + Vitest + build, e2e web, smoke Electron sous xvfb | |
| Tests e2e | **Playwright** : projets `desktop` (1280×860) et `mobile` (iPhone 13, rendu Chromium) + smoke test **Electron** | Couvre les deux mises en page et l'app desktop |

### Règles métier implémentées (`src/domain/charges.ts`, `src/domain/import/`)

- Un copropriétaire a **un compte** chez le syndic (référence, échéancier, fonds travaux, relevé) et **plusieurs lots** (appartement, parking…). Chaque poste a **sa propre clé** (114/10000, 3/218, 61/1000…) et appartient à un lot.
- Fonds travaux ALUR séparé du budget (ADF) ; « Reste à payer » = **montant à payer du dernier relevé** quand il existe (il inclut soldes antérieurs, régularisations, appels travaux), sinon somme des appels non payés.
- Le syndic TIMCI **tronque** au centime (ex. 175 × 1/15 = 11,666 facturé 11,66) : détecté et expliqué, classé « exact ».
- **Exercice comptable** : mois de début par copro (`fiscalStartMonth`, 1 = année civile). Un exercice porte le nom de l'année où il **se termine** (oct. 2025 → sept. 2026 = exercice 2026, affiché « 2025/2026 ») ; les échéances sont numérotées dans l'exercice (avril–juin 2026 = « T3 2026 », la « 3ème provision » du syndic). Fréquence et début d'exercice sont **déduits du document** (date « Solde début d'exercice » du relevé, sinon rang de la provision + période) ; s'ils diffèrent de ceux en place (typiquement après l'onboarding), l'échéancier est reconstruit. Onboarding : sélecteur « Début de l'exercice comptable ».
- Import : l'appel est rattaché à l'échéance (T1…T4) de sa période ; s'il est le plus récent il devient l'appel analysé, sinon il part dans l'historique ; comparaison N-1 = même échéance l'année précédente. Premier import après onboarding : la référence d'immeuble et les lots du document remplacent ceux saisis. Appel d'un autre immeuble : refusé (Supabase), remplace les données (démo).

- **Attendu** d'un poste = `total du poste pour l'immeuble × tantièmes du lot / total des tantièmes`, arrondi au centime.
- **Écart** = facturé − attendu. Classement :
  - `exact` si |écart| < 0,05 € (bruit d'arrondi) ;
  - `significatif` si |écart| ≥ seuil d'alerte (**1 € par défaut, réglable dans le Profil** : 0,50 / 1 / 2 / 5 €) **ou** ≥ 10 % de l'attendu ;
  - sinon `mineur`.
- Santé de la copro = moyenne de 3 sous-scores : impayés (0 % ⇒ 100, 50 % ⇒ 0), budget exécuté, fonds travaux vs objectif.
- Impact AG : budget ⇒ `charges annuelles × taux` ; travaux ⇒ `montant × tantièmes / total`, éventuellement ÷ nombre d'appels.

### Écarts volontaires avec la maquette (chiffres recalculés)

La maquette contient des valeurs écrites à la main qui ne sont pas cohérentes entre elles. L'app **calcule** tout à partir des données ; résultat :

| Endroit | Maquette | App | Explication |
|---|---|---|---|
| Accueil / Paiements « vs 2025 » | +4,7 % | **+3,5 %** | 1 386,48 € vs 1 340 € (somme des appels 2025 de la maquette) |
| Tendances « par an » | 3,1 % | **3,9 %** | Taux annuel composé 2022→2026 (+16,5 % sur 4 ans) |
| Score santé | 78 | **82** | Moyenne des 3 critères affichés (92, 92, 62) |
| Jeu de démo | 1 lot, clés incohérentes | **2 lots (0101 + parking 0012)**, clés réelles au format TIMCI | Données fictives mais structurées comme un vrai appel de fonds ; tous les chiffres de démo ont été recalculés |
| Seuil « significatif » | < 0,50 € = mineur | règle ci-dessus | Avec la règle de la maquette, 3 postes seraient significatifs alors que les textes en annoncent 1 |
| Évolution par poste | ordre fixe | 4 plus fortes variations + « Autres » | |

→ À valider (voir questions).

## 3. Arborescence

```
src/
  app/        providers (repo, session, thème, toasts, query), shell responsive, routes, actions plateforme
  data/       Repository, DemoRepository + seed (données maquette), SupabaseRepository (+ mappers)
  domain/     types, calculs (charges, insights, échéancier), formatage FR, assistant local + client LLM anonymisé
    import/   lecture des PDF (pdf.ts), parseur TIMCI (timci.ts), fusion dans les données (apply.ts)
  screens/    Login, Onboarding, Home, Analyse, Import, Payments, Copro, Assistant, Documents, Assembly, Incidents, Trends, Profile, PrintSummary
  ui/         primitives du DS (Button, Badge, ProgressBar, ProgressRing, Pill, Switch, Card…), icônes
  styles/     tokens DS + app.css
electron/     main.cjs, preload.cjs
supabase/     migrations (schéma + RLS + storage + RPC onboarding/import), seed.sql, config.toml,
              functions/assistant (Claude ; core.ts testé sous Node), functions/parse-charge-call (stub, repli serveur)
e2e/          Playwright web (desktop + mobile ; supabase/ = build Supabase, serveur simulé) ; fixtures/appel-timci-demo.pdf (appel fictif généré par scripts/make-fixture-pdf.mjs)
e2e-electron/ Playwright Electron
scripts/      generate-icons.mjs (PNG depuis le SVG), serve-dist.mjs (serveur statique des e2e), make-fixture-pdf.mjs (npm run fixtures)
docs/         vrais appels de fonds pour les tests locaux — **ignorés par git** (données personnelles)
design/       maquette et bundle DS décodés (référence, non utilisés au runtime)
```

## 4. Lancer le projet

```bash
npm install
npm run dev               # web en mode démo : http://localhost:5173 (identifiants pré-remplis)
npm run build && npm run preview
npm run electron:dev      # Electron + Vite en hot reload
npm run electron:dist     # installeur (release/)
```

Avec Supabase local (Docker requis) :

```bash
npx supabase start        # applique migrations + seed (compte jean.dubois@example.com / motdepasse)
cp .env.example .env.local   # puis renseigner VITE_SUPABASE_URL=http://127.0.0.1:54321 et la clé anon affichée
npm run dev
```

Installer sur iPhone : ouvrir l'URL HTTPS dans Safari › Partager › « Sur l'écran d'accueil ».
Raccourci « Envoyer à Mycockpit » : bouton « Ajouter le raccourci » (écran Importer) qui copie l'URL `…#/importer?source=raccourci` à mettre dans une action « Ouvrir les URL » de l'app Raccourcis.

### Publier une version (installeur Windows)

```bash
npm version 0.2.0         # met à jour package.json et crée le tag v0.2.0
git push --follow-tags    # la CI teste, puis publie l'installeur
```

`.github/workflows/ci.yml` : tests web (Ubuntu) + smoke test Electron (Windows) ; sur un tag `v*` : vérifie que le tag = version de `package.json`, crée un **brouillon** de release dans le dépôt **privé** de releases, y envoie `Mycockpitimo-Setup-<version>-win.exe` (un seul installeur x64 + ARM64), puis publie la release. Brouillon tant que l'installeur n'est pas envoyé : « latest » ne pointe jamais sur une version incomplète. Aucun artefact Actions (pas de quota de stockage).
L'installeur utilise les mêmes variables Supabase que le site ; la publication s'arrête avant le brouillon si un réglage manque ou est invalide. Non signé : Windows SmartScreen affiche un avertissement au premier lancement.
Prérequis : variable de dépôt `RELEASES_REPO` = `thibaud-iotia/mycockpitimo2.0-release` (dépôt privé, avec au moins un commit : GitHub refuse une release sur un dépôt vide) et secret `RELEASES_TOKEN` (jeton à accès fin, « Contents: Read and write » sur ce dépôt uniquement). Signature : `CSC_LINK` / `CSC_KEY_PASSWORD` le jour où un certificat existe.

## 5. Tests

```bash
npm test                  # unitaires (Vitest)
npm run test:e2e          # e2e web, desktop + mobile (build "e2e" en mode démo, servi par scripts/serve-dist.mjs)
npm run test:e2e:electron # smoke test de l'app desktop
npm run lint              # ESLint
npm run test:all          # typecheck + lint + unitaires + e2e web
```

État au 01/12/2026 : **223 tests unitaires OK** (dont les migrations sur PGlite sous le rôle `authenticated`, le parseur sur la fixture et, en local, sur les vrais PDF de `docs/`), **77 e2e OK** (29 scénarios démo × 2 viewports + 12 scénarios iPhone + 7 scénarios Supabase avec serveur simulé), **1 e2e Electron OK** (inclut la lecture d'un PDF depuis `file://`), typecheck, lint et build OK.
Les migrations sont rejouées à chaque `npm test` sur PGlite (`supabase/schema.test.ts` : droits, RLS, onboarding, écritures directes de l'app). Le SQL (migration + seed + RPC `complete_onboarding` et `import_charge_call`) a été exécuté avec succès sur PGlite (Postgres WASM) avec des stubs `auth`/`storage` : upsert des lots (« 12 » = « 0012 »), N-1 conservé, relevé remplacé, refus d'un autre immeuble et d'un autre utilisateur. Projet Supabase cloud créé le 29/11 (migration initiale appliquée, parcours réel encore à tester).

> La migration `20261124000000_init.sql` est **en production depuis le 29/11/2026 : ne plus la modifier**. Toute évolution passe par une nouvelle migration. Une nouvelle table y reçoit sa RLS **et ses `grant`** (`20261129000000_grants.sql` : droits minimaux pour `authenticated`, aucun pour `anon`).

Note poste local : Playwright tourne avec **1 worker** par défaut. Avec plusieurs navigateurs en parallèle, les requêtes vers `127.0.0.1` restaient bloquées sur cette machine (même avec un serveur Node minimal, alors que `curl` en parallèle passe) ; Avast (Web Shield) est le suspect le plus probable. `PW_WORKERS=4 npm run test:e2e` pour forcer.

## 6. Avancement

### Fait
- [x] Import de la maquette Claude Design + design system (tokens, composants utilisés)
- [x] Les 13 écrans de la maquette : connexion, onboarding 4 étapes (validation), accueil, analyse (filtres, comparaison N-1, détail), import (fichier/photo, progression, historique, raccourci iPhone), paiements (échéancier, graphique), copro (hub, santé, fonds ALUR, répartition), assistant, documents (recherche, catégories, hors ligne par appareil), AG (présence, votes, impact personnel), signalements (catégorie, lieu, photo, suivi), tendances (historique, évolution, comparaison), profil (préférences, export RGPD JSON, déconnexion)
- [x] Responsive : barre latérale ≥ 900 px, barre d'onglets en dessous (zones sûres iPhone)
- [x] **Affichage iPhone** (30/11) : sur téléphone l'écran est un cadre (`position: absolute`), seul `.main` défile (barre d'onglets toujours en bas) ; marges de 20 px ; champs à 16 px (sinon iOS zoome et reste zoomé) ; `src/app/iosViewport.ts` rétablit la hauteur après le clavier (contournement d'un bug iOS, non vérifiable hors iPhone). Tests : `e2e/iphone.spec.ts` (zones sûres simulées)
- [x] **Fond jusqu'en haut de l'écran iPhone** (01/12) : depuis iOS 26.1, `black-translucent` dessine un voile sombre sur la barre de statut (WebKit 317153 : Apple demande de retirer la balise) et l'app y ajoutait sa propre bande noire. Plus de balise `apple-mobile-web-app-status-bar-style` ni de `theme_color` dans le manifeste : iOS donne à la barre la couleur de la page. `src/app/screenTone.ts` tient `theme-color` et le fond de page à la couleur de l'écran affiché ; `public/boot.js` la rétablit avant le premier affichage (sinon l'app s'ouvre avec la couleur d'un autre écran). Le halo de connexion s'efface avant le bord haut. Réglage lu à l'ajout : **après déploiement, supprimer puis rajouter le raccourci**. **Pas d'élément `position: fixed` de la taille de l'écran** : iOS 26 fige la barre sur sa couleur (constaté sur iPhone : la barre ne suivait pas le thème une fois connecté ; `LocalFrameView::fixedContainerEdges` de WebKit)
- [x] Thème clair/sombre mémorisé
- [x] Mode démo hors ligne + persistance locale
- [x] Schéma Supabase complet avec RLS, buckets privés, trigger de profil, RPC `complete_onboarding`, seed
- [x] PWA (manifeste, icônes générées, service worker, meta iOS)
- [x] Electron (sécurisé, export PDF natif, packaging electron-builder)
- [x] Export « AG (PDF) » : vue imprimable (impression navigateur / PDF natif sous Electron)
- [x] Tests unitaires + e2e + smoke Electron
- [x] **Lecture des appels de fonds PDF** au format TIMCI (AGEFIM-OXIA et autres syndics équipés) sur l'appareil, écran de relecture avec contrôles (totaux par lot, total, ALUR, solde du relevé), enregistrement transactionnel (RPC `import_charge_call`)
- [x] **Multi-lots** (appartement + parking…), analyse groupée par lot, assistant qui distingue les lots
- [x] **Relevé de compte** importé : montant réellement dû, opérations, avance de trésorerie et fonds travaux mis à jour
- [x] Explications automatiques des écarts (dont la troncature du syndic)
- [x] **Données copro saisies par le copropriétaire** (décision 26/11) : formulaire **budget** (`/copro/budget` : postes du budget voté, impayés, budget exécuté, objectif fonds travaux ⇒ répartition et score de santé), formulaire **AG** (`/copro/ag/modifier` : date, lieu, résolutions avec impact sans coût / variation du budget / travaux ; les votes des résolutions conservées sont gardés ; suppression), **import de documents PDF** (nom et catégorie devinés du nom de fichier, 20 Mo max ; ouverture dans le lecteur PDF ; suppression). Démo : fichiers dans IndexedDB. Supabase : bucket `documents` (`<copro>/<uuid>_<nom>`), URL signée 5 min, RPC `save_budget` / `save_assembly` réservées au créateur de la copro (`owned_copro()`), politiques d'écriture des documents pour les membres. Validé sur PGlite
- [x] **Notifications** (décision 26/11 : calculées sur l'appareil, app ouverte, pas de push / e-mail / processus résident) : cloche avec compteur et panneau (`src/domain/notifications.ts`, `src/app/notifications.ts`) — rappels J-7 et J-1, échéance en retard, écarts significatifs du dernier appel, AG à 14 jours (selon les préférences du Profil). Notification système (navigateur, PWA via le service worker, Windows via Electron avec AppUserModelID) une seule fois par rappel, après autorisation (bouton « Activer » dans le Profil). États « lu » / « déjà affiché » par appareil (localStorage). iPhone : pas de notification système hors push, la cloche suffit
- [x] **Paiement (v1)** : cases à cocher dans l'échéancier (prochaine échéance par défaut) + « Payer » ; « Payer maintenant » (accueil) règle le montant dû. Les échéances passent « Payé », le montant dû baisse et une ligne « Paiement enregistré dans Mycockpitimo » est ajoutée au relevé (`recordPayment`, RPC `record_payment`). Aucun argent ne circule
- [x] **Assistant LLM** (Claude Opus 5.5, Edge Function `assistant`, données anonymisées, quota, repli local)
- [x] **Mot de passe oublié** (29/11) : le lien de l'e-mail ouvre `/nouveau-mot-de-passe` (`src/screens/NewPassword.tsx`), demandé tant que le mot de passe n'est pas changé ou l'étape passée (« Continuer sans changer »), même après un rechargement. `src/data/authCallback.ts` lit le hash du lien avant le client Supabase et le routeur ; lien expiré ou refusé expliqué sur l'écran de connexion. Flux implicite voulu : PKCE exigerait d'ouvrir le lien dans le navigateur qui l'a demandé (impossible depuis Electron et la web app iPhone, où le lien s'ouvre dans le navigateur ; on revient ensuite s'y connecter). Testé avec le vrai `supabase-js` et un serveur simulé (`e2e/supabase/`), pas encore avec de vrais e-mails
- [x] **Profil modifiable** (29/11) : nom complet (`updateProfile`, mis en file hors ligne) et mot de passe (`changePassword`, mot de passe actuel vérifié). Droit SQL limité à la colonne `profiles.full_name` (80 caractères max), migration `20261129120000_profile_name.sql`. Une session renouvelée pour le même utilisateur ne recharge plus l'écran (la saisie en cours était perdue)
- [x] **Nom demandé à l'inscription** (29/11) : « Créer un compte » ouvre un formulaire (nom, e-mail, mot de passe) ; le nom part dans les métadonnées Supabase, recopié dans `profiles` par `handle_new_user`
- [x] **Fenêtre Windows intégrée** (29/11) : plus de barre de titre système (`titleBarStyle: 'hidden'` + `titleBarOverlay` transparent) ; boutons natifs (Snap Layouts conservés) teintés selon l'écran affiché (`src/app/TitleBar.tsx`, IPC `set-title-bar`), bande de déplacement en haut de page, barre de défilement aux couleurs de l'app
- [x] Nom et lots trop longs : tronqués dans la carte du menu (texte complet au survol), retour à la ligne ailleurs
- [x] Seuil d'alerte réglable (préférence `alertThreshold`, colonne `notification_prefs.alert_threshold`)
- [x] ESLint + CI GitHub Actions (premier passage 26/11 : typecheck, lint, tests unitaires et smoke Electron verts)
- [x] **Exercice décalé** (ex. octobre → septembre) : détecté à l'import, échéancier, libellés « 2025/2026 », RPC Supabase (`fiscal`, `schedule` dans la charge utile ; bascule d'exercice côté serveur)

### Reste à faire / pistes
- [ ] **Autres formats de syndic** (Foncia, Nexity, Citya… : autres logiciels) : ajouter un parseur par format dans `src/domain/import/index.ts` ; il faut des PDF exemples
- [ ] **Photos / scans** : repli serveur (Edge Function `parse-charge-call`, OCR ou LLM) renvoyant le même `ParsedChargeCall`
- [ ] Appels de travaux / régularisation de fin d'exercice (autres documents TIMCI) : à vérifier sur des exemples
- [ ] Assistant : déployer la fonction (`npx supabase functions deploy assistant`, `npx supabase secrets set ANTHROPIC_API_KEY=…`) et l'essayer sur de vraies questions (non testé contre l'API réelle : tests avec client simulé) ; réponses en flux (streaming) si la latence gêne
- [ ] Paiement réel (lien syndic, virement ou prestataire) : plus tard ; pour l'instant le bouton enregistre le paiement
- [ ] Notifications app fermée (push web, e-mail) : non retenu pour l'instant (décision 26/11) ; il faudrait clés VAPID + Edge Function planifiée
- [ ] Benchmark (comparaison avec des immeubles similaires) : toujours alimenté par le seed seulement ; source de données à trouver
- Pas d'invitations ni de rôles conseil syndical / syndic (décision 26/11 : copropriétaire seul)
- [x] Hors ligne avec Supabase : « Télécharger » garde une copie du PDF dans IndexedDB (`src/data/offlineFiles.ts`), ouverte sans réseau ; la dernière copie des données est servie quand le réseau manque (`src/data/snapshot.ts`, bandeau « Hors ligne », lecture seule) ; copies et données effacées à la déconnexion
- [x] File d'attente hors ligne (Supabase) : paiement, budget, AG, présence, votes, signalement sans photo, préférences, messages de l'assistant et suppression de document sont gardés sur l'appareil (`src/data/offlineQueue.ts`), affichés tout de suite (`src/domain/pendingOps.ts`) et envoyés dans l'ordre au retour du réseau. Ids créés sur l'appareil et `record_payment(..., p_request_id)` : un envoi rejoué n'est compté qu'une fois. Refus du serveur signalés dans un bandeau. Les envois de fichiers (import, document, photo) demandent la connexion
- [ ] Signature du binaire Windows (certificat de signature de code) et mises à jour automatiques
- [x] GitHub : dépôt `thibaud-iotia/mycockpitimo2.0` créé, Pages activé (27/11) ⇒ https://thibaud-iotia.github.io/mycockpitimo2.0/ (premier déploiement au prochain push). Job CI web épinglé sur `ubuntu-24.04` (installation Playwright en échec sur `ubuntu-latest`)
- [ ] GitHub : dépôt privé de releases (+ `RELEASES_REPO`, `RELEASES_TOKEN`), renseigner les variables `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (vides ⇒ site en mode démo) et ajouter l'URL Pages dans Supabase Auth (Site URL `https://thibaud-iotia.github.io/mycockpitimo2.0/` ; Redirect URLs : la même suivie de `**`, et `http://localhost:5173/**`) ; SMTP à prévoir avant de vrais utilisateurs (envoi intégré de Supabase très limité)
- [ ] Générer les types Supabase (`npm run supabase:types`) une fois la stack lancée

## 7. Questions ouvertes

1. ~~Extraction des appels de charges~~ : **décidé** — parseur local par format, repli LLM plus tard. Il faut des exemples d'autres syndics pour élargir.
2. ~~Assistant~~ : **décidé** — LLM (Claude) avec données anonymisées, moteur local en repli.
3. ~~Seuils d'alerte~~ : **décidé** — règle gardée, seuil en € réglable (Profil).
4. **Chiffres de la maquette** (+4,7 %, 3,1 %/an, score 78) : on garde les valeurs calculées ?
5. ~~Paiement~~ : **décidé** — bouton qui enregistre le paiement des échéances sélectionnées ; vrai paiement plus tard.
6. ~~Multi-lots~~ : **fait** (une copro, plusieurs lots). Multi-copros (bailleur) : toujours ouvert.
7. ~~Rôles~~ : **décidé** — copropriétaire seul.
8. ~~Hébergement~~ : **décidé** — GitHub Pages pour l'instant (pas de domaine).
9. ~~Desktop~~ : **décidé** — Windows seul.
10. ~~Données copro~~ : **décidé** — formulaires pour budget et AG, import PDF pour les documents.
