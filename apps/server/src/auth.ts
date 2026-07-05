import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { Router, json, type NextFunction, type Request, type Response } from 'express';
import type { Store } from './db.js';

/**
 * Admin authentication — the "install screen" of the WordPress model.
 *
 * First run: no owner exists, the admin SPA shows a setup screen and POSTs
 * /api/auth/setup to create the owner account (scrypt-hashed, no deps).
 * After that: session cookie (HttpOnly, SameSite=Lax), sessions persisted in
 * the database so restarts don't log everyone out.
 *
 * The API middleware protects everything except what the public widget needs.
 */

const SESSION_COOKIE = 'vf_session';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

interface OwnerRecord {
  email: string;
  salt: string;
  hash: string;
  createdAt: string;
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString('hex');
}

function getOwner(store: Store): OwnerRecord | undefined {
  const raw = store.getSetting('auth.owner');
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as OwnerRecord;
  } catch {
    return undefined;
  }
}

/** Session tokens are stored hashed — a database leak can't be replayed. */
function tokenKey(token: string): string {
  return `auth.session.${createHash('sha256').update(token).digest('hex')}`;
}

function createSession(store: Store): string {
  const token = randomBytes(32).toString('hex');
  store.setSetting(tokenKey(token), JSON.stringify({ expires: Date.now() + SESSION_TTL_MS }));
  return token;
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

function isAuthenticated(store: Store, req: Request): boolean {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return false;
  const raw = store.getSetting(tokenKey(token));
  if (!raw) return false;
  try {
    const session = JSON.parse(raw) as { expires: number };
    if (session.expires < Date.now()) {
      store.setSetting(tokenKey(token), '');
      return false;
    }
    return true;
  } catch {
    return false;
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

export function createAuthMiddleware(store: Store) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/auth/')) return next();
    const isPublic = PUBLIC_PATTERNS.some(
      (p) => p.method === req.method && p.pattern.test(req.path)
    );
    if (isPublic) return next();
    // Until the owner account exists, leave the API open so setup (and first
    // exploration) works — matching WordPress's pre-install behaviour.
    if (!getOwner(store)) return next();
    if (isAuthenticated(store, req)) return next();
    res.status(401).json({ error: 'Authentication required' });
  };
}

export function createAuthApi(store: Store): Router {
  const router = Router();
  router.use(json({ limit: '64kb' }));

  router.get('/auth/status', (req, res) => {
    const owner = getOwner(store);
    res.json({
      needsSetup: !owner,
      authenticated: owner ? isAuthenticated(store, req) : true,
      email: owner?.email,
    });
  });

  router.post('/auth/setup', (req, res) => {
    if (getOwner(store)) return res.status(409).json({ error: 'Owner account already exists' });
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address' });
    if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
    const salt = randomBytes(16).toString('hex');
    const owner: OwnerRecord = {
      email,
      salt,
      hash: hashPassword(password, salt),
      createdAt: new Date().toISOString(),
    };
    store.setSetting('auth.owner', JSON.stringify(owner));
    setSessionCookie(req, res, createSession(store));
    res.status(201).json({ ok: true, email });
  });

  router.post('/auth/login', (req, res) => {
    const owner = getOwner(store);
    if (!owner) return res.status(400).json({ error: 'No account yet — set one up first' });
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    const expected = Buffer.from(owner.hash, 'hex');
    const actual = Buffer.from(hashPassword(password, owner.salt), 'hex');
    const valid = email === owner.email && expected.length === actual.length && timingSafeEqual(expected, actual);
    if (!valid) return res.status(401).json({ error: 'Wrong email or password' });
    setSessionCookie(req, res, createSession(store));
    res.json({ ok: true, email });
  });

  router.post('/auth/logout', (req, res) => {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) store.setSetting(tokenKey(token), '');
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; Max-Age=0`);
    res.json({ ok: true });
  });

  return router;
}
