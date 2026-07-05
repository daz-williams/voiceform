import { readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { hooks, type HookRegistry } from '@voiceform/core';

export interface PluginContext {
  hooks: HookRegistry;
  log: (...args: unknown[]) => void;
}

/**
 * Loads every .mjs/.js file from the plugins/ directory at the repo root.
 * A plugin default-exports (or named-exports) a register(ctx) function:
 *
 *   export default {
 *     name: 'my-plugin',
 *     register({ hooks, log }) {
 *       hooks.addAction('submission.created', (submission, form) => { ... })
 *     }
 *   }
 */
export async function loadPlugins(pluginsDir: string): Promise<string[]> {
  const loaded: string[] = [];
  if (!existsSync(pluginsDir)) return loaded;

  const files = readdirSync(pluginsDir).filter((f) => f.endsWith('.mjs') || f.endsWith('.js'));
  for (const file of files) {
    try {
      const mod = await import(pathToFileURL(path.join(pluginsDir, file)).href);
      const plugin = mod.default ?? mod;
      const name = plugin.name ?? file;
      const register = plugin.register ?? mod.register;
      if (typeof register !== 'function') {
        console.warn(`  Plugin ${file} has no register() function, skipping`);
        continue;
      }
      await register({ hooks, log: (...args: unknown[]) => console.log(`  [${name}]`, ...args) });
      loaded.push(name);
    } catch (err) {
      console.error(`  Failed to load plugin ${file}:`, err);
    }
  }
  return loaded;
}

// The legacy webhook/email hook-based destinations moved into the destination
// marketplace (see destinations/registry.ts). Legacy per-form settings are
// migrated automatically by destinations/engine.ts#effectiveDestinations.
