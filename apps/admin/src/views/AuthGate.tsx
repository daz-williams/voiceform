import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../api.js';
import logo from '../assets/images/logo-3.svg';
import * as ui from '../ui.js';

export type CurrentUser = { email?: string; role: 'owner' | 'editor' | 'viewer' };

const AuthContext = createContext<CurrentUser>({ role: 'owner' });

/** The signed-in user's email and role, for role-aware UI. */
export function useAuth(): CurrentUser {
  return useContext(AuthContext);
}

/**
 * Wraps the whole admin. First run shows the owner-setup screen (the
 * "famous five-minute install"); afterwards a login screen guards everything.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'loading' | 'setup' | 'login' | 'in'>('loading');
  const [user, setUser] = useState<CurrentUser>({ role: 'owner' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .authStatus()
      .then((s) => {
        setUser({ email: s.email, role: (s.role as CurrentUser['role']) ?? 'owner' });
        setState(s.needsSetup ? 'setup' : s.authenticated ? 'in' : 'login');
      })
      .catch(() => setState('in')); // pre-auth servers (old API) just work
  }, []);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      if (state === 'setup') await api.authSetup(email, password);
      else await api.authLogin(email, password);
      const s = await api.authStatus();
      setUser({ email: s.email, role: (s.role as CurrentUser['role']) ?? 'owner' });
      setState('in');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (state === 'loading') return null;
  if (state === 'in') return <AuthContext.Provider value={user}>{children}</AuthContext.Provider>;

  return (
    <div className="flex h-full items-center justify-center bg-app p-4">
      <div className="w-full max-w-[400px] rounded-xl border border-line bg-surface p-7 shadow-[var(--shadow-card)]">
        <div className="mb-5 flex items-center gap-2.5">
          {/* The logo asset is white; mask it so on the light card it takes
              the sidebar's canvas color, and white in dark mode. */}
          <span
            aria-hidden="true"
            className="size-8 bg-app dark:bg-white"
            style={{
              WebkitMaskImage: `url(${logo})`,
              maskImage: `url(${logo})`,
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
              WebkitMaskSize: 'contain',
              maskSize: 'contain',
              WebkitMaskPosition: 'center',
              maskPosition: 'center',
            }}
          />
          <span className="flex text-lg tracking-wide text-body">
            <span className="font-bold">VOICE</span><span className="font-normal">FORM</span>
          </span>
        </div>
        {state === 'setup' ? (
          <>
            <h1 className="mb-1 text-[18px] font-bold">Welcome — let's set you up</h1>
            <p className={ui.cx(ui.muted, 'mb-5 text-[13px]')}>
              Create the owner account for this Voiceform install. This protects the admin
              and the API; your public forms stay public.
            </p>
          </>
        ) : (
          <h1 className="mb-5 text-[18px] font-bold">Sign in</h1>
        )}
        <div className="flex flex-col gap-3">
          <input
            className={ui.cx(ui.field, 'w-full')}
            type="email"
            placeholder="Email"
            value={email}
            autoFocus
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
          <input
            className={ui.cx(ui.field, 'w-full')}
            type="password"
            placeholder={state === 'setup' ? 'Password (8+ characters)' : 'Password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
          <button className={ui.cx(ui.btn, ui.btnPrimary, 'w-full py-2.5')} disabled={busy} onClick={submit}>
            {busy ? '…' : state === 'setup' ? 'Create owner account' : 'Sign in'}
          </button>
          {error && <p className={ui.errorText}>{error}</p>}
        </div>
      </div>
    </div>
  );
}
