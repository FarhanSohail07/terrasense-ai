import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export interface GoogleUser {
  id?: number;
  google_sub: string;
  email: string;
  name: string;
  picture?: string | null;
}

interface StoredSession {
  token: string;
  expiresAt: number;
  user: GoogleUser;
}

interface AuthContextValue {
  user: GoogleUser | null;
  token: string | null;
  clientId: string;
  initializing: boolean;
  authError: string | null;
  signInWithCredential: (credential: string, activeClientId?: string) => Promise<void>;
  saveClientId: (nextClientId: string) => Promise<void>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const SESSION_STORAGE_KEY = 'terrasense_google_session_v1';
const CLIENT_ID_STORAGE_KEY = 'terrasense_google_client_id_v1';
const API_BASE = import.meta.env.VITE_API_BASE_URL || '';
const IS_GITHUB_PAGES =
  typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

const AuthContext = createContext<AuthContextValue | null>(null);

export function getStoredAuthToken(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.token || !parsed?.expiresAt || parsed.expiresAt <= Math.floor(Date.now() / 1000)) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed.token;
  } catch {
    return null;
  }
}

function readStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed?.user?.email || !parsed?.expiresAt) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    if (parsed.expiresAt <= Math.floor(Date.now() / 1000)) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<GoogleUser | null>(() => readStoredSession()?.user ?? null);
  const [token, setToken] = useState<string | null>(() => readStoredSession()?.token ?? null);
  const [clientId, setClientId] = useState<string>(() => {
    const fromStorage = localStorage.getItem(CLIENT_ID_STORAGE_KEY)?.trim() ?? '';
    const fromEnv = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
    return fromStorage || fromEnv;
  });
  const [initializing, setInitializing] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearSession = useCallback(() => {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setUser(null);
    setToken(null);
  }, []);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        if (!IS_GITHUB_PAGES || API_BASE) {
          // Check backend auth configuration and validate session if present
          const cfgRes = await fetch(`${API_BASE}/api/auth/config`);
          if (cfgRes.ok) {
            const cfg = (await cfgRes.json()) as { google_client_id?: string };
            const backendClientId = (cfg.google_client_id || '').trim();
            if (mounted && backendClientId && !localStorage.getItem(CLIENT_ID_STORAGE_KEY)) {
              setClientId(backendClientId);
            }
          }

          const existing = readStoredSession();
          if (existing?.token && existing.token !== 'static-google-session') {
            const meRes = await fetch(`${API_BASE}/api/auth/me`, {
              headers: { Authorization: `Bearer ${existing.token}` },
            });
            if (meRes.ok) {
              const meBody = (await meRes.json()) as { user: GoogleUser };
              if (mounted) {
                setUser(meBody.user);
                setToken(existing.token);
              }
            } else if (meRes.status === 401 && mounted) {
              clearSession();
            }
          }
        }
      } catch {
        // Offline or static mode; keep localStorage session if valid
      } finally {
        if (mounted) setInitializing(false);
      }
    };

    init();

    const onExpired = () => {
      clearSession();
      setAuthError('Your Google session expired. Please sign in again.');
    };
    window.addEventListener('terrasense:auth-expired', onExpired);
    return () => {
      mounted = false;
      window.removeEventListener('terrasense:auth-expired', onExpired);
    };
  }, [clearSession]);

  const signInWithCredential = useCallback(
    async (credential: string, activeClientId?: string) => {
      setAuthError(null);
      const effectiveClientId = (activeClientId ?? clientId).trim();

      // 1. Try backend verification & SQLite session creation when local FastAPI backend is reachable
      if (!IS_GITHUB_PAGES || API_BASE) {
        try {
          const res = await fetch(`${API_BASE}/api/auth/google`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              credential,
              client_id: effectiveClientId || undefined,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              token: string;
              expires_at: number;
              user: GoogleUser;
            };
            const stored: StoredSession = {
              token: data.token,
              expiresAt: data.expires_at,
              user: data.user,
            };
            localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stored));
            setToken(data.token);
            setUser(data.user);
            return;
          }
          if (res.status === 401) {
            const errBody = await res.json().catch(() => ({}));
            throw new Error(errBody.detail || 'Google sign-in verification failed.');
          }
        } catch (err) {
          if (err instanceof Error && !(err instanceof TypeError)) {
            setAuthError(err.message);
            throw err;
          }
        }
      }

      // 2. Static Web / GitHub Pages verification via Google's public tokeninfo endpoint
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      );
      if (!verifyRes.ok) {
        const msg = 'Unable to verify Google Sign-In token.';
        setAuthError(msg);
        throw new Error(msg);
      }
      const payload = (await verifyRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: string | boolean;
        name?: string;
        picture?: string;
        aud?: string;
        exp?: string | number;
      };

      if (effectiveClientId && payload.aud !== effectiveClientId) {
        const msg = 'Google token audience mismatch for this Client ID.';
        setAuthError(msg);
        throw new Error(msg);
      }

      const verified = String(payload.email_verified).toLowerCase() === 'true';
      if (!verified || !payload.sub || !payload.email) {
        const msg = 'A verified Google email account is required.';
        setAuthError(msg);
        throw new Error(msg);
      }

      const exp = Number(payload.exp || 0);
      const now = Math.floor(Date.now() / 1000);
      if (exp <= now) {
        const msg = 'Google Sign-In token has expired.';
        setAuthError(msg);
        throw new Error(msg);
      }

      const googleUser: GoogleUser = {
        google_sub: payload.sub,
        email: payload.email,
        name: payload.name || payload.email.split('@')[0],
        picture: payload.picture || null,
      };
      const stored: StoredSession = {
        token: credential,
        expiresAt: exp,
        user: googleUser,
      };
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stored));
      setToken(credential);
      setUser(googleUser);
    },
    [clientId]
  );

  const saveClientId = useCallback(async (nextClientId: string) => {
    const trimmed = nextClientId.trim();
    if (trimmed) {
      localStorage.setItem(CLIENT_ID_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
    }
    setClientId(trimmed);
    setAuthError(null);

    if (!IS_GITHUB_PAGES || API_BASE) {
      try {
        await fetch(`${API_BASE}/api/auth/config`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ google_client_id: trimmed }),
        });
      } catch {
        // ignore if backend offline
      }
    }
  }, []);

  const signOut = useCallback(async () => {
    const currentToken = token;
    clearSession();
    try {
      const g = (window as unknown as { google?: { accounts?: { id?: { disableAutoSelect?: () => void } } } })
        .google;
      g?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // ignore
    }

    if (currentToken && (!IS_GITHUB_PAGES || API_BASE)) {
      try {
        await fetch(`${API_BASE}/api/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentToken}` },
        });
      } catch {
        // ignore
      }
    }
  }, [clearSession, token]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        clientId,
        initializing,
        authError,
        signInWithCredential,
        saveClientId,
        signOut,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
