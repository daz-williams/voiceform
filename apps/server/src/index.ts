import express from 'express';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { hooks } from '@voiceform/core';
import { Store } from './db.js';
import { createApi } from './api.js';
import { seedDefaultTheme, seedDemoForm } from './seed.js';
import { PluginManager } from './plugins.js';
import { createPluginsApi } from './pluginRoutes.js';
import { createAuthApi, createAuthMiddleware, createUsersApi } from './auth.js';
import { rateLimit } from './guard.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const PORT = Number(process.env.PORT || 4000);
const DATA_DIR = process.env.VOICEFORM_DATA_DIR || path.join(repoRoot, 'data');

const store = new Store(DATA_DIR);
seedDemoForm(store);
await seedDefaultTheme(store);

const app = express();

// Open CORS on the API so the widget can be embedded on any site.
app.use('/api', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

const pluginManager = new PluginManager(path.join(repoRoot, 'plugins'), store);

// The whole API, assembled once and mounted at /api plus the versioned alias.
const api = express.Router();
api.post('/auth/login', rateLimit({ windowMs: 15 * 60_000, max: 10, scope: 'login' }));
api.use(createAuthApi(store));
api.use(createAuthMiddleware(store));
api.use(createUsersApi(store)); // owner-only; must sit behind the middleware
api.post('/forms/:id/converse', rateLimit({ windowMs: 60_000, max: 30, scope: 'converse' }));
api.post('/forms/:id/submissions', rateLimit({ windowMs: 60_000, max: 10, scope: 'submit' }));
api.post('/stt', rateLimit({ windowMs: 60_000, max: 60, scope: 'stt' }));
api.post('/tts', rateLimit({ windowMs: 60_000, max: 60, scope: 'tts' }));
api.use(createPluginsApi(pluginManager));
api.use(createApi(store));

// Machine-readable API description (public, like the API docs themselves).
app.get(['/api/openapi.yaml', '/api/v1/openapi.yaml'], (_req, res) => {
  res.type('text/yaml').sendFile(path.join(repoRoot, 'docs/openapi.yaml'));
});

app.use('/api/v1', api); // stable, versioned surface
app.use('/api', api);

// Uploaded assets (theme logos). Immutable filenames -> cache hard. The CSP
// sandbox neuters scripts in a hostile SVG if one is ever opened directly.
app.use(
  '/uploads',
  express.static(path.join(DATA_DIR, 'uploads'), {
    maxAge: '30d',
    immutable: true,
    setHeaders: (res) => res.setHeader('Content-Security-Policy', 'sandbox'),
  })
);

// Built admin SPA and embeddable widget bundle.
const adminDist = path.join(repoRoot, 'apps/admin/dist');
const widgetDist = path.join(repoRoot, 'packages/widget/dist');

// In dev, tell the browser not to cache at all so an edited widget bundle
// always shows up on refresh; in prod, cache for 5m since express.static's
// ETag still catches real changes.
const isProd = app.get('env') === 'production';
if (existsSync(widgetDist)) {
  app.use(
    '/widget',
    express.static(widgetDist, {
      maxAge: isProd ? '5m' : 0,
      etag: isProd,
      lastModified: isProd,
      setHeaders: (res) => {
        if (!isProd) res.setHeader('Cache-Control', 'no-store');
      },
    }),
  );
}

// Registered unconditionally: in the dev container the dist can appear (or be
// mid-rebuild) after boot, and a missing index.html must degrade gracefully
// rather than crash the request with ENOENT.
app.use('/admin', express.static(adminDist));
app.get('/admin/*', (_req, res) => {
  res.sendFile(path.join(adminDist, 'index.html'), (err) => {
    if (err && !res.headersSent) {
      res
        .status(503)
        .setHeader('Retry-After', '2')
        .send('Admin is rebuilding — refresh in a moment.');
    }
  });
});

// Public form page: the split-screen voice experience for a single form.
app.get('/f/:id', (req, res) => {
  const form = store.getForm(req.params.id);
  if (!form) return res.status(404).send('Form not found');
  if (form.archived) return res.status(410).send('This form is no longer accepting responses.');
  res.type('html').send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(form.name)} — Voiceform</title>
  <style>html,body{margin:0;height:100%}#voiceform-root{height:100%}</style>
</head>
<body>
  <div id="voiceform-root" data-voiceform="${escapeHtml(form.id)}" data-api="" data-fullpage="true"></div>
  <script src="/widget/voiceform.js"></script>
</body>
</html>`);
});

app.get('/', (_req, res) => res.redirect('/admin/'));

app.listen(PORT, async () => {
  console.log('');
  console.log('  Voiceform 0.1.0');
  console.log('  ---------------');
  const plugins = await pluginManager.loadAll();
  console.log(`  Plugins loaded: ${plugins.length ? plugins.join(', ') : '(none)'}`);
  console.log(`  Admin:     http://localhost:${PORT}/admin/`);
  console.log(`  Demo form: http://localhost:${PORT}/f/demo-contact`);
  console.log('');
  await hooks.doAction('server.started', { port: PORT });
});

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
