import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { Router, json, type NextFunction, type Request, type Response } from 'express';
import type { Store, UserRow } from './db.js';

/**
 * Authentication & roles.
 *
 * Accounts live in the `users` table. First run: the setup screen creates the
 * owner. Owners can invite editors and viewers from Admin → Users:
 *   - owner:  everything, including plugins, settings, and user management
 *   - editor: forms, themes, destinations, submissions — no plugins/settings/users
 *   - viewer: read-only
 *
 * Sessions are cookies whose tokens are stored hashed server-side along with
 * the user they belong to; deleting or demoting a user revokes their sessions.
 */

export type Role = 'owner' | 'editor' | 'viewer';
const ROLES: Role[] = ['owner', 'editor', 'viewer'];

const SESSION_COOKIE = 'vf_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const SESSION_PREFIX = 'auth.session.';

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString('hex');
}

function checkPassword(user: UserRow, password: string): boolean {
  const expected = Buffer.from(user.hash, 'hex');
  const actual = Buffer.from(hashPassword(password, user.salt), 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Pre-users-table installs kept the owner in a settings key — migrate once. */
function migrateLegacyOwner(store: Store): void {
  if (store.countUsers() > 0) return;
  const raw = store.getSetting('auth.owner');
  if (!raw) return;
  try {
    const legacy = JSON.parse(raw) as { email: string; salt: string; hash: string };
    store.createUser({ email: legacy.email, role: 'owner', salt: legacy.salt, hash: legacy.hash });
    store.setSetting('auth.owner', '');
    console.log(`  Migrated owner account ${legacy.email} into the users table`);
  } catch {
    /* unreadable legacy record — setup will run again */
  }
}

function hasOwner(store: Store): boolean {
  migrateLegacyOwner(store);
  return store.countUsers() > 0;
}

/** Session tokens are stored hashed — a database leak can't be replayed. */
function tokenKey(token: string): string {
  return `${SESSION_PREFIX}${createHash('sha256').update(token).digest('hex')}`;
}

function createSession(store: Store, user: UserRow): string {
  const token = randomBytes(32).toString('hex');
  store.setSetting(
    tokenKey(token),
    JSON.stringify({ expires: Date.now() + SESSION_TTL_MS, userId: user.id, email: user.email, role: user.role })
  );
  return token;
}

/** Kill every session belonging to a user (delete, demote, password change). */
function revokeSessionsFor(store: Store, userId: string): void {
  for (const [key, value] of Object.entries(store.allSettings())) {
    if (!key.startsWith(SESSION_PREFIX) || !value) continue;
    try {
      if ((JSON.parse(value) as { userId?: string }).userId === userId) store.setSetting(key, '');
    } catch {
      store.setSetting(key, '');
    }
  }
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

interface SessionUser {
  userId: string;
  email: string;
  role: Role;
}

function sessionUser(store: Store, req: Request): SessionUser | undefined {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return undefined;
  const raw = store.getSetting(tokenKey(token));
  if (!raw) return undefined;
  try {
    const session = JSON.parse(raw) as { expires: number } & SessionUser;
    if (session.expires < Date.now()) {
      store.setSetting(tokenKey(token), '');
      return undefined;
    }
    return { userId: session.userId, email: session.email, role: session.role };
  } catch {
    return undefined;
  }
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}${secure ? '; Secure' : ''}`
  );
}

// Public surface: exactly what the embedded widget and visitors need.
const PUBLIC_PATTERNS: Array<{ method: string; pattern: RegExp }> = [
  { method: 'GET', pattern: /^\/health$/ },
  { method: 'GET', pattern: /^\/forms\/[^/]+$/ },
  { method: 'POST', pattern: /^\/forms\/[^/]+\/converse$/ },
  { method: 'POST', pattern: /^\/forms\/[^/]+\/submissions$/ },
  { method: 'GET', pattern: /^\/speech\/config$/ },
  { method: 'POST', pattern: /^\/stt$/ },
  { method: 'POST', pattern: /^\/tts$/ },
];

/** What each role may do, beyond "viewer reads, owner does everything". */
function roleAllows(user: SessionUser, req: Request): boolean {
  if (user.role === 'owner') return true;
  if (req.path.startsWith('/users')) return false; // owner-only
  if (user.role === 'viewer') return req.method === 'GET';
  // editor: everything except plugin management and instance settings
  if (req.method !== 'GET' && (req.path.startsWith('/plugins') || req.path === '/settings')) {
    return false;
  }
  return true;
}

export function createAuthMiddleware(store: Store) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/auth/')) return next();
    const isPublic = PUBLIC_PATTERNS.some(
      (p) => p.method === req.method && p.pattern.test(req.path)
    );
    if (isPublic) return next();
    // Until the owner account exists, leave the API open so setup (and first
    // exploration) works — matching WordPress's pre-install behaviour.
    if (!hasOwner(store)) return next();
    const user = sessionUser(store, req);
    if (!user) return res.status(401).json({ error: 'Authentication required' });
    if (!roleAllows(user, req)) {
      return res.status(403).json({ error: `Your role (${user.role}) cannot do that` });
    }
    (req as any).user = user;
    next();
  };
}

export function createAuthApi(store: Store): Router {
  const router = Router();
  router.use(json({ limit: '64kb' }));

  router.get('/auth/status', (req, res) => {
    const needsSetup = !hasOwner(store);
    const user = needsSetup ? undefined : sessionUser(store, req);
    res.json({
      needsSetup,
      authenticated: needsSetup ? true : Boolean(user),
      email: user?.email,
      role: needsSetup ? 'owner' : user?.role,
    });
  });

  router.post('/auth/setup', (req, res) => {
    if (hasOwner(store)) return res.status(409).json({ error: 'Owner account already exists' });
    const parsed = parseCredentials(req.body);
    if ('error' in parsed) return res.status(400).json({ error: parsed.error });
    const salt = randomBytes(16).toString('hex');
    const user = store.createUser({
      email: parsed.email,
      role: 'owner',
      salt,
      hash: hashPassword(parsed.password, salt),
    });
    setSessionCookie(req, res, createSession(store, user));
    res.status(201).json({ ok: true, email: user.email, role: user.role });
  });

  router.post('/auth/login', (req, res) => {
    if (!hasOwner(store)) return res.status(400).json({ error: 'No account yet — set one up first' });
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const user = store.getUserByEmail(email);
    if (!user || !checkPassword(user, password)) {
      return res.status(401).json({ error: 'Wrong email or password' });
    }
    setSessionCookie(req, res, createSession(store, user));
    res.json({ ok: true, email: user.email, role: user.role });
  });

  router.post('/auth/logout', (req, res) => {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) store.setSetting(tokenKey(token), '');
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0`);
    res.json({ ok: true });
  });

  return router;
}

/**
 * User management. Mounted AFTER the auth middleware (which restricts /users
 * to owners) — never on the pre-auth router.
 */
export function createUsersApi(store: Store): Router {
  const router = Router();
  router.use(json({ limit: '64kb' }));

  router.get('/users', (_req, res) => {
    res.json(store.listUsers().map(({ salt, hash, ...safe }) => safe));
  });

  router.post('/users', (req, res) => {
    const parsed = parseCredentials(req.body);
    if ('error' in parsed) return res.status(400).json({ error: parsed.error });
    const role = String(req.body?.role ?? 'editor') as Role;
    if (!ROLES.includes(role)) return res.status(400).json({ error: 'Role must be owner, editor, or viewer' });
    if (store.getUserByEmail(parsed.email)) return res.status(409).json({ error: 'That email already has an account' });
    const salt = randomBytes(16).toString('hex');
    const user = store.createUser({
      email: parsed.email,
      role,
      salt,
      hash: hashPassword(parsed.password, salt),
    });
    const { salt: _s, hash: _h, ...safe } = user;
    res.status(201).json(safe);
  });

  router.put('/users/:id', (req, res) => {
    const user = store.getUser(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    const patch: { role?: Role; salt?: string; hash?: string } = {};
    if (req.body?.role) {
      const role = String(req.body.role) as Role;
      if (!ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role' });
      if (user.role === 'owner' && role !== 'owner' && countOwners(store) === 1) {
        return res.status(400).json({ error: 'Cannot demote the last owner' });
      }
      patch.role = role;
    }
    if (req.body?.password) {
      const password = String(req.body.password);
      if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
      patch.salt = randomBytes(16).toString('hex');
      patch.hash = hashPassword(password, patch.salt);
    }
    store.updateUser(user.id, patch);
    if (patch.role || patch.hash) revokeSessionsFor(store, user.id);
    const updated = store.getUser(user.id)!;
    const { salt, hash, ...safe } = updated;
    res.json(safe);
  });

  router.delete('/users/:id', (req, res) => {
    const user = store.getUser(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.role === 'owner' && countOwners(store) === 1) {
      return res.status(400).json({ error: 'Cannot delete the last owner' });
    }
    if ((req as any).user?.userId === user.id) {
      return res.status(400).json({ error: 'You cannot delete your own account while signed in' });
    }
    store.deleteUser(user.id);
    revokeSessionsFor(store, user.id);
    res.status(204).end();
  });

  return router;
}

function countOwners(store: Store): number {
  return store.listUsers().filter((u) => u.role === 'owner').length;
}

function parseCredentials(body: any): { email: string; password: string } | { error: string } {
  const email = String(body?.email ?? '').trim().toLowerCase();
  const password = String(body?.password ?? '');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'Enter a valid email address' };
  if (password.length < 8) return { error: 'Password must be at least 8 characters' };
  return { email, password };
}
