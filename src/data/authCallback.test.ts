import { authErrorMessage, emailRedirectUrl, LINK_EXPIRED, readAuthCallback, takeAuthCallback, withoutAuthError } from './authCallback';

const APP = 'https://thibaud.github.io/app/';

describe('e-mail link callback', () => {
  it('recognises the session of a link and its type', () => {
    expect(readAuthCallback(`${APP}#access_token=t&refresh_token=r&type=recovery`)).toEqual({ kind: 'session', type: 'recovery' });
    expect(readAuthCallback(`${APP}#access_token=t&type=signup`)).toEqual({ kind: 'session', type: 'signup' });
  });

  it('recognises a failed link, in the hash or the query', () => {
    expect(readAuthCallback(`${APP}#error=access_denied&error_code=otp_expired&error_description=x`)).toEqual({ kind: 'error', code: 'otp_expired' });
    expect(readAuthCallback(`${APP}?error=access_denied#/connexion`)).toEqual({ kind: 'error', code: 'access_denied' });
  });

  it('ignores the routes of the app', () => {
    for (const href of [APP, `${APP}#/`, `${APP}#/analyse?ligne=l2`, `${APP}#/importer?source=raccourci`]) expect(readAuthCallback(href)).toBeNull();
  });

  it('removes only the error from the URL', () => {
    expect(withoutAuthError(`${APP}?x=1&error=a&error_code=b#error=a&error_code=b`)).toBe(`${APP}?x=1`);
    expect(withoutAuthError(`${APP}?error=a#/connexion`)).toBe(`${APP}#/connexion`);
  });

  it('cleans the address bar after an error, leaves a session to the client', () => {
    window.history.replaceState(null, '', '/#error=access_denied&error_code=otp_expired');
    expect(takeAuthCallback()).toEqual({ kind: 'error', code: 'otp_expired' });
    expect(window.location.hash).toBe('');
    window.history.replaceState(null, '', '/#access_token=t&type=recovery');
    expect(takeAuthCallback()).toEqual({ kind: 'session', type: 'recovery' });
    expect(window.location.hash).toContain('access_token');
    window.history.replaceState(null, '', '/');
  });

  it('sends e-mail links to the app, or to the Site URL from the desktop app', () => {
    expect(emailRedirectUrl(new URL(`${APP}#/connexion`))).toBe(APP);
    expect(emailRedirectUrl(new URL('file:///C:/app/dist/index.html'))).toBeUndefined();
  });

  it('translates the errors of Supabase Auth', () => {
    expect(authErrorMessage({ code: 'same_password', message: 'x' })).toContain("différent de l'ancien");
    expect(authErrorMessage({ code: 'weak_password', message: 'x' })).toContain('trop faible');
    expect(authErrorMessage({ code: 'over_email_send_rate_limit', message: 'x' })).toContain('Trop de demandes');
    expect(authErrorMessage({ name: 'AuthSessionMissingError', message: 'x' })).toBe(LINK_EXPIRED);
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', message: 'x' })).toContain('réseau');
    expect(authErrorMessage({ message: 'other' })).toBe('other');
  });
});
