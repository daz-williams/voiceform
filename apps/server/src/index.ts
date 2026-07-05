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

app.use('/api', createPluginsApi(pluginManager));
app.use('/api', createApi(store));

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

if (existsSync(adminDist)) {
  app.use('/admin', express.static(adminDist));
  // SPA fallback so /admin/* routes resolve to the app shell.
  app.get('/admin/*', (_req, res) => res.sendFile(path.join(adminDist, 'index.html')));
}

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
