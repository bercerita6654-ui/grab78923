import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.readonly',
] as const;

export const SHEETS_SCOPES = GOOGLE_SCOPES;

const GOOGLE_HINT_STORAGE_KEY = 'harga_outlet_google_hint_v1';
const TOKEN_REFRESH_BUFFER_MS = 60_000;
const SILENT_TOKEN_TIMEOUT_MS = 4_500;

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: {
    prompt?: string;
    hint?: string;
  }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            hint?: string;
            prompt?: string;
            callback: (response: GisTokenResponse) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => GisTokenClient;
        };
      };
    };
  }
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

function buildGoogleProvider(options?: {
  forceAccountSelect?: boolean;
  loginHint?: string | null;
}): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  GOOGLE_SCOPES.forEach((scope) => provider.addScope(scope));

  const params: Record<string, string> = {};
  if (options?.forceAccountSelect) {
    params.prompt = 'select_account';
  } else if (options?.loginHint) {
    params.login_hint = options.loginHint;
  } else if (!getRememberedGoogleHint()) {
    params.prompt = 'select_account';
  }

  if (Object.keys(params).length > 0) {
    provider.setCustomParameters(params);
  }
  return provider;
}

// Remember only the non-secret Google email address as a login_hint so returning users
// can reconnect silently without re-showing the Google account picker popup.
// Access tokens are NEVER written to localStorage or sessionStorage.
export function getRememberedGoogleHint(): string | null {
  try {
    const val = localStorage.getItem(GOOGLE_HINT_STORAGE_KEY);
    return val && val.includes('@') ? val.trim() : null;
  } catch {
    return null;
  }
}

function saveRememberedGoogleHint(email: string | null | undefined): void {
  if (!email || !email.includes('@')) return;
  try {
    localStorage.setItem(GOOGLE_HINT_STORAGE_KEY, email.trim());
  } catch {
    // Ignore storage quota errors
  }
}

function clearRememberedGoogleHint(): void {
  try {
    localStorage.removeItem(GOOGLE_HINT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

// Flag to avoid race condition with onAuthStateChanged while signInWithPopup runs
let isSigningIn = false;
// Access token is cached strictly in memory (never localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;

let gsiScriptPromise: Promise<boolean> | null = null;
let activeSilentAttempt: Promise<string | null> | null = null;

function setInMemoryToken(token: string, expiresInSec = 3600): void {
  cachedAccessToken = token;
  cachedTokenExpiresAt = Date.now() + Math.max(60, expiresInSec) * 1000;
}

function isCachedTokenFresh(): boolean {
  return Boolean(
    cachedAccessToken &&
      (cachedTokenExpiresAt === 0 ||
        Date.now() < cachedTokenExpiresAt - TOKEN_REFRESH_BUFFER_MS)
  );
}

function loadGsiScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve(true);
  }
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src^="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () =>
        resolve(Boolean(window.google?.accounts?.oauth2?.initTokenClient))
      );
      existing.addEventListener('error', () => resolve(false));
      window.setTimeout(() => resolve(false), 3000);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () =>
      resolve(Boolean(window.google?.accounts?.oauth2?.initTokenClient));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

export async function trySilentGoogleAccessToken(
  emailHint?: string | null
): Promise<string | null> {
  if (isCachedTokenFresh() && cachedAccessToken) {
    return cachedAccessToken;
  }
  if (activeSilentAttempt) {
    return activeSilentAttempt;
  }

  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  const resolvedHint =
    emailHint || auth.currentUser?.email || getRememberedGoogleHint();

  if (!clientId || !resolvedHint) {
    return null;
  }

  activeSilentAttempt = (async () => {
    const loaded = await loadGsiScript();
    const initTokenClient = window.google?.accounts?.oauth2?.initTokenClient;
    if (!loaded || !initTokenClient) {
      return null;
    }

    return new Promise<string | null>((resolve) => {
      let settled = false;
      const finish = (token: string | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(token);
      };

      const timer = window.setTimeout(() => finish(null), SILENT_TOKEN_TIMEOUT_MS);

      try {
        const tokenClient = initTokenClient({
          client_id: clientId,
          scope: GOOGLE_SCOPES.join(' '),
          hint: resolvedHint,
          prompt: '',
          callback: (resp) => {
            if (resp.error || !resp.access_token) {
              finish(null);
              return;
            }
            const expiresIn =
              typeof resp.expires_in === 'number'
                ? resp.expires_in
                : parseInt(String(resp.expires_in || '3600'), 10) || 3600;
            setInMemoryToken(resp.access_token, expiresIn);
            saveRememberedGoogleHint(resolvedHint);
            finish(resp.access_token);
          },
          error_callback: () => finish(null),
        });

        tokenClient.requestAccessToken({ prompt: '', hint: resolvedHint });
      } catch {
        finish(null);
      }
    });
  })().finally(() => {
    activeSilentAttempt = null;
  });

  return activeSilentAttempt;
}

export function getSilentAttemptPromise(): Promise<string | null> | null {
  return activeSilentAttempt;
}

export const initAuth = (
  onAuthSuccess?: (user: User | null, token: string, emailHint: string | null) => void,
  onAuthFailure?: (knownEmailHint: string | null) => void
) => {
  // Preload GIS script immediately so silent refresh is fast when needed
  void loadGsiScript();

  let seq = 0;
  return onAuthStateChanged(auth, (user: User | null) => {
    const currentSeq = ++seq;
    const hint = user?.email || getRememberedGoogleHint();

    if (user?.email) {
      saveRememberedGoogleHint(user.email);
    }

    if (user && isCachedTokenFresh() && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken, user.email || hint);
      return;
    }

    if (isSigningIn) {
      return;
    }

    // If the user previously logged into Google on this browser (either persisted by
    // Firebase Auth or remembered via email hint), attempt a zero-popup silent token refresh.
    if (user || hint) {
      void trySilentGoogleAccessToken(hint).then((silentToken) => {
        if (currentSeq !== seq) return;
        if (silentToken) {
          onAuthSuccess?.(auth.currentUser ?? user, silentToken, hint);
        } else {
          cachedAccessToken = null;
          cachedTokenExpiresAt = 0;
          onAuthFailure?.(hint);
        }
      });
      return;
    }

    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
    onAuthFailure?.(null);
  });
};

export const googleSignIn = async (options?: {
  forceAccountSelect?: boolean;
}): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const loginHint = options?.forceAccountSelect
      ? null
      : auth.currentUser?.email || getRememberedGoogleHint();
    const provider = buildGoogleProvider({
      forceAccountSelect: options?.forceAccountSelect,
      loginHint,
    });

    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Tidak dapat memperoleh akses token dari Google. Silakan coba lagi.');
    }

    setInMemoryToken(credential.accessToken, 3600);
    saveRememberedGoogleHint(result.user.email);
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => {
  return isCachedTokenFresh() ? cachedAccessToken : null;
};

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
  cachedTokenExpiresAt = 0;
};

export const logout = async (options?: { forgetGoogleAccount?: boolean }): Promise<void> => {
  clearAccessToken();
  if (options?.forgetGoogleAccount) {
    clearRememberedGoogleHint();
    await auth.signOut();
  }
};
