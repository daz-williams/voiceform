import { Router, json } from 'express';
import type { PluginManager } from './plugins.js';

/**
 * Plugins API: list, enable/disable (hot — no restart), per-plugin settings,
 * and install-from-URL. Password-type settings are masked on read; an empty
 * submitted password keeps the saved value.
 */
export function createPluginsApi(manager: PluginManager): Router {
  const router = Router();
  router.use(json({ limit: '1mb' }));

  router.get('/plugins', (_req, res) => {
    res.json(
      manager.list().map((p) => {
        const saved = manager.getSettings(p.name);
        const settings: Record<string, string> = {};
        for (const field of p.settingsSchema) {
          settings[field.key] = field.type === 'password' ? '' : saved[field.key] ?? '';
        }
        return {
          ...p,
          file: undefined, // paths are server business
          settings,
          hasSecrets: p.settingsSchema.some((f) => f.type === 'password' && saved[f.key]),
        };
      })
    );
  });

  router.put('/plugins/:name', async (req, res) => {
    const name = req.params.name;
    try {
      if (req.body?.settings && typeof req.body.settings === 'object') {
        const saved = manager.getSettings(name);
        const plugin = manager.list().find((p) => p.name === name);
        const next: Record<string, string> = { ...saved };
        for (const field of plugin?.settingsSchema ?? []) {
          const value = req.body.settings[field.key];
          if (field.type === 'password' && !value) continue; // keep saved
          if (typeof value === 'string') next[field.key] = value;
        }
        manager.saveSettings(name, next);
      }
      const plugin =
        req.body?.enabled === false
          ? manager.deactivate(name)
          : await manager.reload(name);
      res.json({ ...plugin, file: undefined });
    } catch (err) {
      res.status(400).json({ error: String((err as Error).message ?? err) });
    }
  });

  router.post('/plugins/install', async (req, res) => {
    const url = String(req.body?.url ?? '').trim();
    if (!/^https?:\/\//.test(url)) return res.status(400).json({ error: 'Enter an https:// URL to a plugin .mjs file' });
    try {
      const plugin = await manager.installFromUrl(url);
      res.status(201).json({ ...plugin, file: undefined });
    } catch (err) {
      res.status(400).json({ error: String((err as Error).message ?? err) });
    }
  });

  return router;
}
