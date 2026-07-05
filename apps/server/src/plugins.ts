import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { hooks, type HookRegistry } from '@voiceform/core';
import type { Store } from './db.js';

export interface PluginContext {
  hooks: HookRegistry;
  log: (...args: unknown[]) => void;
  /** Values for the settings declared in the plugin's manifest. */
  settings: Record<string, string>;
}

export interface PluginSettingField {
  key: string;
  label: string;
  type?: 'text' | 'password' | 'url' | 'checkbox';
  placeholder?: string;
  hint?: string;
}

/** voiceform.plugin.json — optional; single-file plugins get defaults. */
export interface PluginManifest {
  name: string;
  version?: string;
  description?: string;
  homepage?: string;
  entry?: string;
  settings?: PluginSettingField[];
}

export interface InstalledPlugin {
  name: string;
  version: string;
  description: string;
  homepage?: string;
  file: string;
  enabled: boolean;
  loaded: boolean;
  error?: string;
  settingsSchema: PluginSettingField[];
}

/**
 * The plugin system, WordPress edition. A plugin is either:
 *   - a single `plugins/<name>.mjs` file exporting { name, register(ctx) }, or
 *   - a directory `plugins/<name>/` with a `voiceform.plugin.json` manifest
 *     (name, version, description, settings schema) and an entry module.
 *
 * Hook registrations are owner-tagged, so plugins can be enabled and disabled
 * at runtime — no server restart. Re-enabling re-imports the module with a
 * cache-busting query so edited plugin code is picked up too.
 */
export class PluginManager {
  private plugins = new Map<string, InstalledPlugin>();

  constructor(
    private pluginsDir: string,
    private store: Store
  ) {}

  list(): InstalledPlugin[] {
    return [...this.plugins.values()];
  }

  private disabledSet(): Set<string> {
    try {
      return new Set(JSON.parse(this.store.getSetting('plugins.disabled') ?? '[]'));
    } catch {
      return new Set();
    }
  }

  private setDisabled(name: string, disabled: boolean): void {
    const set = this.disabledSet();
    if (disabled) set.add(name);
    else set.delete(name);
    this.store.setSetting('plugins.disabled', JSON.stringify([...set]));
  }

  getSettings(name: string): Record<string, string> {
    try {
      return JSON.parse(this.store.getSetting(`plugin.${name}.settings`) ?? '{}');
    } catch {
      return {};
    }
  }

  saveSettings(name: string, settings: Record<string, string>): void {
    this.store.setSetting(`plugin.${name}.settings`, JSON.stringify(settings));
  }

  /** Discover every plugin on disk and load the enabled ones. */
  async loadAll(): Promise<string[]> {
    if (!existsSync(this.pluginsDir)) return [];
    const disabled = this.disabledSet();

    for (const entry of readdirSync(this.pluginsDir)) {
      const full = path.join(this.pluginsDir, entry);
      let manifest: PluginManifest | undefined;
      let file: string | undefined;

      if (statSync(full).isDirectory()) {
        const manifestPath = path.join(full, 'voiceform.plugin.json');
        if (!existsSync(manifestPath)) continue;
        try {
          manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
        } catch (err) {
          console.error(`  Plugin ${entry}: invalid manifest —`, err);
          continue;
        }
        file = path.join(full, manifest!.entry ?? 'index.mjs');
      } else if (entry.endsWith('.mjs') || entry.endsWith('.js')) {
        file = full;
      } else {
        continue;
      }

      const record: InstalledPlugin = {
        name: manifest?.name ?? entry.replace(/\.(mjs|js)$/, ''),
        version: manifest?.version ?? '0.0.0',
        description: manifest?.description ?? '',
        homepage: manifest?.homepage,
        file: file!,
        enabled: false,
        loaded: false,
        settingsSchema: manifest?.settings ?? [],
      };
      this.plugins.set(record.name, record);
      if (!disabled.has(record.name)) {
        const key = record.name;
        const activated = await this.activate(key);
        if (activated.name !== key) {
          // register() exported a different name — re-key under it.
          this.plugins.delete(key);
          this.plugins.set(activated.name, activated);
        }
      }
    }
    return this.list()
      .filter((p) => p.loaded)
      .map((p) => p.name);
  }

  /** Import + register a plugin, tagging its hooks so it can be unloaded. */
  async activate(name: string): Promise<InstalledPlugin> {
    const plugin = this.plugins.get(name);
    if (!plugin) throw new Error(`Unknown plugin "${name}"`);
    try {
      // Cache-bust so re-enabling picks up edited code.
      const mod = await import(`${pathToFileURL(plugin.file).href}?t=${Date.now()}`);
      const def = mod.default ?? mod;
      const register = def.register ?? mod.register;
      if (typeof register !== 'function') throw new Error('no register() function exported');
      if (def.name) plugin.name = def.name;
      if (!plugin.description && def.description) plugin.description = def.description;

      await register({
        hooks: hooks.scopedTo(plugin.name),
        log: (...args: unknown[]) => console.log(`  [${plugin.name}]`, ...args),
        settings: this.getSettings(plugin.name),
      } satisfies PluginContext);

      plugin.enabled = true;
      plugin.loaded = true;
      plugin.error = undefined;
      this.setDisabled(plugin.name, false);
    } catch (err) {
      plugin.error = String((err as Error).message ?? err);
      plugin.loaded = false;
      console.error(`  Failed to load plugin ${name}:`, plugin.error);
    }
    return plugin;
  }

  deactivate(name: string): InstalledPlugin {
    const plugin = this.plugins.get(name);
    if (!plugin) throw new Error(`Unknown plugin "${name}"`);
    hooks.removeOwner(name);
    plugin.enabled = false;
    plugin.loaded = false;
    this.setDisabled(name, true);
    return plugin;
  }

  /** Re-register with fresh settings (deactivate + activate). */
  async reload(name: string): Promise<InstalledPlugin> {
    hooks.removeOwner(name);
    return this.activate(name);
  }

  /**
   * Install a single-file plugin from a URL (raw .mjs — e.g. a GitHub raw
   * link or gist). The file is saved into plugins/ and activated immediately.
   */
  async installFromUrl(url: string): Promise<InstalledPlugin> {
    const res = await fetch(url, { redirect: 'follow' });
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    const source = await res.text();
    if (!/register\s*[(:]|export\s+default/.test(source)) {
      throw new Error('That file does not look like a Voiceform plugin (no register() export).');
    }
    const base = (new URL(url).pathname.split('/').pop() || 'plugin.mjs')
      .replace(/\.(js|mjs)$/, '')
      .replace(/[^a-z0-9-_]/gi, '-')
      .slice(0, 48);
    mkdirSync(this.pluginsDir, { recursive: true });
    let filename = `${base}.mjs`;
    let counter = 1;
    while (existsSync(path.join(this.pluginsDir, filename))) {
      filename = `${base}-${counter++}.mjs`;
    }
    const file = path.join(this.pluginsDir, filename);
    writeFileSync(file, source, 'utf8');

    const record: InstalledPlugin = {
      name: base,
      version: '0.0.0',
      description: `Installed from ${url}`,
      file,
      enabled: false,
      loaded: false,
      settingsSchema: [],
    };
    this.plugins.set(record.name, record);
    const activated = await this.activate(record.name);
    // register() may have renamed it via its exported name.
    if (activated.name !== record.name) {
      this.plugins.delete(record.name);
      this.plugins.set(activated.name, activated);
    }
    return activated;
  }
}
