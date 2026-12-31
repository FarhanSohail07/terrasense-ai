import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

interface GoogleGsiApi {
  accounts?: {
    id?: {
      initialize: (cfg: {
        client_id: string;
        callback: (response: { credential?: string }) => void;
        auto_select?: boolean;
      }) => void;
      renderButton: (
        parent: HTMLElement,
        options: {
          theme?: 'outline' | 'filled_blue' | 'filled_black';
          size?: 'large' | 'medium' | 'small';
          shape?: 'pill' | 'rectangular' | 'circle' | 'square';
          width?: number;
          text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
        }
      ) => void;
    };
  };
}

export const GoogleSignInGate: React.FC = () => {
  const { clientId, authError, signInWithCredential, saveClientId, clearAuthError } = useAuth();
  const buttonContainerRef = useRef<HTMLDivElement | null>(null);

  const [showSetup, setShowSetup] = useState<boolean>(() => !clientId);
  const [clientIdInput, setClientIdInput] = useState<string>(clientId);
  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [gsiReady, setGsiReady] = useState<boolean>(false);
  const [gsiLoadError, setGsiLoadError] = useState<boolean>(false);
  const [copiedOrigin, setCopiedOrigin] = useState<string | null>(null);

  useEffect(() => {
    setClientIdInput(clientId);
    if (!clientId) setShowSetup(true);
  }, [clientId]);

  useEffect(() => {
    if (!clientId) return;
    let cancelled = false;
    let attempts = 0;

    const tryInitGoogleButton = () => {
      if (cancelled) return;
      const google = (window as unknown as { google?: GoogleGsiApi }).google;
      if (google?.accounts?.id && buttonContainerRef.current) {
        setGsiReady(true);
        setGsiLoadError(false);
        buttonContainerRef.current.innerHTML = '';
        google.accounts.id.initialize({
          client_id: clientId,
          auto_select: false,
          callback: async (response) => {
            if (!response.credential) return;
            setSigningIn(true);
            try {
              await signInWithCredential(response.credential, clientId);
            } catch {
              // authError is set inside AuthContext
            } finally {
              if (!cancelled) setSigningIn(false);
            }
          },
        });
        google.accounts.id.renderButton(buttonContainerRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          width: 300,
          text: 'signin_with',
        });
        return;
      }

      attempts += 1;
      if (attempts < 40) {
        window.setTimeout(tryInitGoogleButton, 150);
      } else if (!cancelled) {
        setGsiLoadError(true);
      }
    };

    tryInitGoogleButton();
    return () => {
      cancelled = true;
    };
  }, [clientId, signInWithCredential]);

  const handleSaveClientId = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveClientId(clientIdInput);
    if (clientIdInput.trim()) {
      setShowSetup(false);
    }
  };

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOrigin(text);
      setTimeout(() => setCopiedOrigin(null), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#F4FBF4] text-[#161D19] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-3xl border border-[#BBCABF] bg-white shadow-xl p-6 sm:p-8 space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <img
            src={`${import.meta.env.BASE_URL}icon-192.png`}
            alt="TerraSense AI"
            className="h-16 w-16 rounded-2xl shadow-md border border-[#D7E6DB]"
          />
          <div>
            <h1 className="font-headline text-2xl font-bold tracking-tight text-[#161D19]">
              TerraSense <span className="text-[#006C49]">AI</span>
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#3C4A42]">
              Satellite-Based Environmental Monitoring &amp; Fire Intelligence
            </p>
          </div>
        </div>

        {/* Access Gate Notice */}
        <div className="rounded-2xl border border-[#D7E6DB] bg-[#EEF6EE]/80 p-4 flex items-start gap-3">
          <div className="rounded-xl bg-white border border-[#D7E6DB] p-2 text-[#006C49] shrink-0">
            <Lock className="h-4 w-4" />
          </div>
          <div className="text-xs text-[#3C4A42] leading-relaxed">
            <span className="font-semibold text-[#161D19] block">Google Sign-In Required</span>
            Sign in with your Google account to unlock the geospatial fire map, live analytics, and
            dataset tools.
          </div>
        </div>

        {authError && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="flex-1">{authError}</div>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-red-700 underline text-[11px] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Official Google Sign-In Button */}
        {clientId ? (
          <div className="flex flex-col items-center space-y-3">
            <div
              ref={buttonContainerRef}
              className="min-h-[44px] flex items-center justify-center"
            />
            {!gsiReady && !gsiLoadError && (
              <p className="text-xs text-[#6C7A71]">Loading Google Sign-In...</p>
            )}
            {signingIn && (
              <p className="text-xs font-medium text-[#006C49]">Verifying Google account...</p>
            )}
            {gsiLoadError && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
                Could not load Google Sign-In script (`accounts.google.com/gsi/client`). Check your
                internet connection or browser tracker blocker and refresh.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowSetup((s) => !s)}
              className="text-xs text-[#3C4A42] hover:text-[#006C49] underline cursor-pointer"
            >
              {showSetup ? 'Hide OAuth Client ID settings' : 'Change Google OAuth Client ID'}
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900">
            Google OAuth Client ID is not configured yet. Paste your free Google Web Client ID
            below to enable Google Sign-In.
          </div>
        )}

        {/* Inline OAuth Client ID Setup Panel */}
        {showSetup && (
          <form
            onSubmit={handleSaveClientId}
            className="rounded-2xl border border-[#D7E6DB] bg-[#F4FBF4] p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[#161D19]">
              <KeyRound className="h-4 w-4 text-[#006C49]" />
              <span>Google OAuth 2.0 Web Client ID</span>
            </div>

            <input
              type="text"
              value={clientIdInput}
              onChange={(e) => setClientIdInput(e.target.value)}
              placeholder="xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
              className="w-full rounded-xl border border-[#BBCABF] bg-white px-3 py-2 text-xs font-mono text-[#161D19] focus:border-[#006C49] focus:outline-none"
            />

            <button
              type="submit"
              disabled={!clientIdInput.trim()}
              className="w-full rounded-full bg-[#006C49] hover:bg-[#005538] disabled:opacity-40 text-white py-2 text-xs font-semibold transition-colors cursor-pointer"
            >
              Save &amp; Enable Google Sign-In
            </button>

            <div className="pt-1 space-y-1.5 text-[11px] text-[#3C4A42]">
              <p className="font-medium text-[#161D19]">Quick setup (Google Cloud Console):</p>
              <ol className="list-decimal list-inside space-y-1">
                <li>
                  Open Google Cloud Console → <strong>APIs &amp; Services → Credentials</strong> →{' '}
                  <strong>Create OAuth client ID (Web application)</strong>.
                </li>
                <li>Add Authorized JavaScript origins:</li>
              </ol>
              <div className="space-y-1 pl-2">
                {[currentOrigin, 'http://localhost:5173', 'https://farhansohail07.github.io']
                  .filter((v, idx, arr) => arr.indexOf(v) === idx)
                  .map((origin) => (
                    <div
                      key={origin}
                      className="flex items-center justify-between gap-2 bg-white border border-[#D7E6DB] rounded-lg px-2 py-1"
                    >
                      <code className="font-mono text-[10px] text-[#161D19] truncate">
                        {origin}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(origin)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#006C49] shrink-0 cursor-pointer"
                      >
                        {copiedOrigin === origin ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedOrigin === origin ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          </form>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#6C7A71]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#006C49]" />
          <span>Protected by Google Identity Services</span>
        </div>
      </div>
    </div>
  );
};
