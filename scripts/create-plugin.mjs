#!/usr/bin/env node
/**
 * Plugin scaffolder — generates a working manifest-based plugin in plugins/.
 *
 *   npm run create:plugin -- my-plugin [destination|theme|llm|template|action]
 *
 * Each kind produces a register() that already works, so the edit-run loop
 * starts from something alive instead of a blank file. (The standalone
 * `npm create voiceform-plugin` package will wrap this same generator.)
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const rawName = process.argv[2];
const kind = process.argv[3] ?? 'action';

if (!rawName) {
  console.log('Usage: npm run create:plugin -- <plugin-name> [destination|theme|llm|template|action]');
  process.exit(1);
}

const name = rawName.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
const dir = path.join(repoRoot, 'plugins', name);
if (existsSync(dir)) {
  console.error(`plugins/${name} already exists.`);
  process.exit(1);
}

const BODIES = {
  action: `    hooks.addAction('submission.created', async (submission, form) => {
      log(\`New "\${form.name}" submission: \${JSON.stringify(submission.values)}\`);
    });`,
  destination: `    hooks.addFilter('destinations.providers', (providers) => [
      ...providers,
      {
        info: {
          id: '${name}',
          name: '${title(name)}',
          vendor: 'You',
          description: 'Describe where submissions go.',
          badges: ['API key'],
          configFields: [
            { key: 'apiKey', label: 'API key', type: 'password', required: true },
          ],
        },
        async deliver({ form, submission, config }) {
          // Throw on failure — Voiceform retries with backoff and logs it.
          log(\`would deliver \${submission.id} from "\${form.name}"\`);
        },
      },
    ]);`,
  theme: `    hooks.addFilter('themes.registry', (starters) => [
      ...starters,
      {
        id: 'starter-${name}',
        name: '${title(name)}',
        description: 'Describe the look.',
        tokens: {
          primaryColor: settings.accent || '#6C5CE7',
          backgroundColor: '#0F1117',
          surfaceColor: '#1A1D27',
          textColor: '#F2F3F7',
          fontFamily: "'Inter', system-ui, sans-serif",
          borderRadius: '14px',
        },
        layout: { mode: 'split-horizontal', mobile: 'stack' },
        aiPanel: { orb: true, orbStyle: 'pulse', orbSize: 180, showTranscript: false, captions: true },
      },
    ]);`,
  llm: `    hooks.addFilter('llm.providers', (providers) => [
      ...providers,
      {
        info: {
          id: '${name}',
          name: '${title(name)}',
          vendor: 'You',
          description: 'Describe the model connection.',
          badges: ['Cloud', 'API key'],
          configFields: [
            { key: 'apiKey', label: 'API key', type: 'password', required: true },
            { key: 'model', label: 'Model', type: 'text' },
          ],
        },
        create(config) {
          // Return an AIProvider: { name, converse(form, messages, values) }.
          throw new Error('implement create() for ${name}');
        },
      },
    ]);`,
  template: `    hooks.addFilter('forms.templates', (templates) => [
      ...templates,
      {
        id: '${name}',
        name: '${title(name)}',
        description: 'Describe what this form is for.',
        fields: [
          { id: 'full_name', label: 'Your name', type: 'text', required: true },
          { id: 'email', label: 'Email address', type: 'email', required: true },
        ],
      },
    ]);`,
};

const body = BODIES[kind];
if (!body) {
  console.error(`Unknown kind "${kind}". Use one of: ${Object.keys(BODIES).join(', ')}`);
  process.exit(1);
}

function title(slug) {
  return slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

mkdirSync(dir, { recursive: true });

writeFileSync(
  path.join(dir, 'voiceform.plugin.json'),
  JSON.stringify(
    {
      name,
      version: '0.1.0',
      description: `TODO: what ${title(name)} does (shown in Admin → Plugins).`,
      entry: 'index.mjs',
      settings:
        kind === 'theme'
          ? [{ key: 'accent', label: 'Accent color', type: 'text', placeholder: '#6C5CE7' }]
          : [],
    },
    null,
    2
  ) + '\n'
);

writeFileSync(
  path.join(dir, 'index.mjs'),
  `/**
 * ${title(name)} — a Voiceform ${kind} plugin.
 * Hooks reference: docs/PLUGINS.md
 */
export default {
  name: '${name}',
  register({ hooks, log, settings }) {
${body}
    log('registered');
  },
};
`
);

writeFileSync(
  path.join(dir, 'README.md'),
  `# ${title(name)}

A Voiceform ${kind} plugin.

## Install

Copy this folder into the \`plugins/\` directory of a Voiceform install (or use
Admin → System → Plugins). Activate/deactivate and edit settings from the
Plugins page — changes apply instantly, no restart.
`
);

console.log(`Created plugins/${name}/ (${kind})`);
console.log('  voiceform.plugin.json  manifest + settings schema');
console.log('  index.mjs              working register() to edit');
console.log('Activate it in Admin → System → Plugins (or restart the server).');
