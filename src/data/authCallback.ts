/** What an e-mail link of Supabase Auth (implicit flow: values in the URL hash) brought back to the app. */
export type AuthCallback = { kind: 'session'; type: string } | { kind: 'error'; code: string };

const ERROR_KEYS = ['error', 'error_code', 'error_description'];

/** HashRouter routes (`#/analyse?x=1`) never match: their first key starts with a slash. */
export function readAuthCallback(href: string): AuthCallback | null {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const get = (k: string) => url.searchParams.get(k) ?? hash.get(k);
  if (ERROR_KEYS.some(get)) return { kind: 'error', code: get('error_code') ?? get('error') ?? 'unknown' };
  if (hash.get('access_token')) return { kind: 'session', type: hash.get('type') ?? '' };
  return null;
}

/** The URL without the error of a failed link, so that a reload does not report it again. */
export function withoutAuthError(href: string): string {
  const url = new URL(href);
  ERROR_KEYS.forEach((k) => url.searchParams.delete(k));
  const hash = new URLSearchParams(url.hash.slice(1));
  if (ERROR_KEYS.some((k) => hash.has(k))) url.hash = '';
  return url.href;
}

/**
 * To be called before the Supabase client is created (which reads the session from the same URL) and before the
 * router starts (which replaces the hash). The session of a valid link is left in the URL for the client.
 */
export function takeAuthCallback(): AuthCallback | null {
  const callback = readAuthCallback(window.location.href);
  if (callback?.kind === 'error') window.history.replaceState(window.history.state, '', withoutAuthError(window.location.href));
  return callback;
}

/**
 * Where e-mail links lead: the app itself, without hash (Supabase appends its own `#access_token=…`). Under
 * Electron (file://) there is no such URL: undefined = the Site URL of the Supabase project, in the browser.
 */
export const emailRedirectUrl = (loc: Pick<Location, 'protocol' | 'origin' | 'pathname'>): string | undefined =>
  /^https?:$/.test(loc.protocol) ? loc.origin + loc.pathname : undefined;

export const LINK_EXPIRED = 'Ce lien a expiré ou a déjà été utilisé. Demandez-en un nouveau avec « Mot de passe oublié ? ».';
export const LINK_UNVERIFIED = "Ce lien n'a pas pu être vérifié. Vérifiez votre connexion, puis demandez-en un nouveau avec « Mot de passe oublié ? ».";

/** French message for the Auth errors a user can meet; Supabase's own message otherwise. */
export function authErrorMessage(error: { code?: string; name?: string; message: string }): string {
  switch (error.code) {
    case 'same_password':
      return "Choisissez un mot de passe différent de l'ancien.";
    case 'weak_password':
      return 'Mot de passe trop faible : choisissez-en un plus long ou plus complexe.';
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Trop de demandes : réessayez dans quelques minutes.';
    case 'session_not_found':
    case 'session_expired':
      return LINK_EXPIRED;
  }
  if (error.name === 'AuthSessionMissingError') return LINK_EXPIRED;
  if (error.name === 'AuthRetryableFetchError') return 'Connexion impossible : vérifiez votre réseau et réessayez.';
  return error.message;
}
