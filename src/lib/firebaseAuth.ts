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

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Remember only the non-secret Google email address as a login_hint so returning users
// do not get forced through the account chooser again.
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

// Flag to avoid race condition with onAuthStateChanged while signInWithPopup runs
let isSigningIn = false;
// Access token is cached strictly in memory (never localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;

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

export const initAuth = (
  onAuthSuccess?: (user: User, token: string, emailHint: string | null) => void,
  onAuthFailure?: (knownEmailHint: string | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    const hint = user?.email || getRememberedGoogleHint();

    if (user?.email) {
      saveRememberedGoogleHint(user.email);
    }

    if (user) {
      if (isCachedTokenFresh() && cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken, user.email || hint);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        cachedTokenExpiresAt = 0;
        onAuthFailure?.(hint);
      }
    } else {
      cachedAccessToken = null;
      cachedTokenExpiresAt = 0;
      onAuthFailure?.(hint);
    }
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
  if (options?.forgetGoogleAccount) {
    clearAccessToken();
    clearRememberedGoogleHint();
    await auth.signOut();
  }
};
