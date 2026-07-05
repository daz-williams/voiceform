import { readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { hooks, type HookRegistry, type Submission, type VoiceForm } from '@voiceform/core';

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

/**
 * Built-in destinations, implemented with the same hook system plugins use —
 * proof that the extension mechanism is first-class, not an afterthought.
 */
export function registerBuiltinDestinations(): void {
  // Webhook destination: POST the submission to a user-configured URL.
  hooks.addAction('submission.created', async (submission: Submission, form: VoiceForm) => {
    const url = form.settings.destinations.webhookUrl;
    if (!url) return;
    try {
      await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ event: 'submission.created', form: form.name, submission }),
      });
      console.log(`  [webhook] delivered submission ${submission.id} to ${url}`);
    } catch (err) {
      console.error(`  [webhook] delivery failed for ${url}:`, err);
    }
  });

  // Email destination: fires an 'email.send' action that a mail plugin
  // (SMTP, Resend, SES, ...) can pick up. Without one, it logs the intent.
  hooks.addAction('submission.created', async (submission: Submission, form: VoiceForm) => {
    const to = form.settings.destinations.email;
    if (!to) return;
    await hooks.doAction('email.send', {
      to,
      subject: `New submission: ${form.name}`,
      text: Object.entries(submission.values)
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
        .join('\n'),
      submission,
      form,
    });
    console.log(`  [email] 'email.send' action fired for ${to} (install a mail plugin to deliver)`);
  });
}
