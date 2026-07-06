import { useEffect, useState } from 'react';
import { api, type UserCard } from '../api.js';
import { useAuth } from './AuthGate.js';
import { useModal } from '../components/Modal.js';
import * as ui from '../ui.js';

const ROLE_HINTS: Record<string, string> = {
  owner: 'Everything, including plugins, settings, and users',
  editor: 'Forms, themes, destinations, submissions',
  viewer: 'Read-only',
};

/** System -> Users: invite teammates with owner/editor/viewer roles. */
export function Users() {
  const me = useAuth();
  const { confirmModal, promptModal } = useModal();
  const [users, setUsers] = useState<UserCard[] | null>(null);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('editor');
  const [busy, setBusy] = useState(false);

  function load() {
    api.listUsers().then(setUsers).catch((e) => setError((e as Error).message));
  }

  useEffect(load, []);

  async function invite() {
    setBusy(true);
    setError('');
    try {
      await api.createUser(email.trim(), password, role);
      setEmail('');
      setPassword('');
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function act(fn: () => Promise<unknown>) {
    setError('');
    try {
      await fn();
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!users) return <div className={ui.page}><p className={ui.muted}>Loading…</p></div>;

  return (
    <div className={ui.page}>
      <header className={ui.pageHeader}>
        <h1 className={ui.pageTitle}>Users</h1>
      </header>
      <p className={ui.cx(ui.muted, ui.marketplaceBlurb)}>
        Owners manage everything; editors build forms and themes but can't touch plugins,
        settings, or users; viewers can only read. Changing a role or password signs that
        person out everywhere.
      </p>
      {error && <p className={ui.errorText}>{error}</p>}

      <div className={ui.tableWrap}>
        <table className={ui.table}>
          <thead>
            <tr>
              <th className={ui.th}>Email</th>
              <th className={ui.th}>Role</th>
              <th className={ui.th}>Added</th>
              <th className={ui.th}></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className={ui.td}>
                  {u.email}
                  {u.email === me.email && <span className="ml-2 text-xs text-muted">(you)</span>}
                </td>
                <td className={ui.td}>
                  <select
                    className={ui.field}
                    value={u.role}
                    title={ROLE_HINTS[u.role]}
                    onChange={(e) => act(() => api.updateUser(u.id, { role: e.target.value }))}
                  >
                    {(['owner', 'editor', 'viewer'] as const).map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </td>
                <td className={ui.cx(ui.td, 'text-muted')}>{u.createdAt.slice(0, 10)}</td>
                <td className={ui.td}>
                  <div className="flex gap-2">
                    <button
                      className={ui.cx(ui.btn, ui.btnSmall)}
                      onClick={() => {
                        void promptModal({
                          title: 'Reset password',
                          message: `Set a new password for ${u.email}. They'll be signed out everywhere.`,
                          confirmLabel: 'Set password',
                          input: { placeholder: 'New password (8+ characters)' },
                        }).then((pw) => pw && act(() => api.updateUser(u.id, { password: pw })));
                      }}
                    >
                      Reset password
                    </button>
                    {u.email !== me.email && (
                      <button
                        className={ui.cx(ui.btn, ui.btnSmall, ui.btnDanger)}
                        onClick={() => {
                          void confirmModal({
                            title: 'Remove user',
                            message: `Remove ${u.email}? Their sessions end immediately.`,
                            confirmLabel: 'Remove',
                            danger: true,
                          }).then((ok) => ok && act(() => api.deleteUser(u.id)));
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={ui.cx(ui.card, 'mt-6')}>
        <h3 className={ui.cardTitle}>Add a user</h3>
        <div className={ui.fieldRow}>
          <input
            className={ui.cx(ui.field, ui.grow)}
            type="email"
            placeholder="teammate@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            className={ui.cx(ui.field, ui.grow)}
            type="password"
            placeholder="Temporary password (8+ chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <select className={ui.field} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="editor">editor</option>
            <option value="viewer">viewer</option>
            <option value="owner">owner</option>
          </select>
          <button className={ui.cx(ui.btn, ui.btnPrimary)} disabled={busy} onClick={invite}>
            {busy ? 'Adding…' : 'Add user'}
          </button>
        </div>
        <p className={ui.cx(ui.muted, 'mt-2 text-xs')}>{ROLE_HINTS[role]}. Share the password with them directly; they can't reset it themselves yet.</p>
      </div>
    </div>
  );
}
