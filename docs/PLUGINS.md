# Writing Voiceform plugins

Plugins are how Voiceform stays small while doing everything — the WordPress model.
A plugin registers handlers on **actions** (react to events) and **filters**
(transform data), the same mechanism core itself uses.

## Scaffolding

The quickest start:

```bash
npm run create:plugin -- my-plugin destination   # or: theme, llm, template, action
```

This generates `plugins/my-plugin/` (manifest + a working `register()`) that you
can activate immediately from Admin → System → Plugins and then edit.

## Anatomy

**Single file** — drop `plugins/my-plugin.mjs` into the plugins directory:

```js
export default {
  name: 'my-plugin',
  register({ hooks, log, settings }) {
    hooks.addAction('submission.created', (submission, form) => {
      log(`New ${form.name} submission!`);
    });
  },
};
```

**With a manifest** — a directory `plugins/my-plugin/` containing
`voiceform.plugin.json` gets versioning and a settings UI in the admin:

```json
{
  "name": "my-plugin",
  "version": "1.0.0",
  "description": "What it does, shown in Admin → Plugins.",
  "entry": "index.mjs",
  "settings": [
    { "key": "apiKey", "label": "API key", "type": "password" },
    { "key": "channel", "label": "Channel", "type": "text", "hint": "Where to post." }
  ]
}
```

Settings values arrive in `register({ settings })`. Saving settings in the admin
re-registers the plugin with fresh values — no restart. Activate/deactivate is also
instant: every hook a plugin registers is tagged with its name and removed on
deactivation.

See `plugins/starter-theme-pack/` in this repo for a working example.

## Hook reference

| Hook | Kind | Signature | Use it to |
| --- | --- | --- | --- |
| `server.started` | action | `({ port })` | run startup tasks |
| `submission.beforeSave` | filter | `(values, form) → values` | normalise/enrich values |
| `submission.created` | action | `(submission, form)` | react to submissions |
| `email.send` | action | `({ to, subject, text, submission, form })` | deliver mail for the email-plugin destination |
| `destinations.providers` | filter | `(entries) → entries` | add destination cards |
| `llm.providers` | filter | `(entries) → entries` | add LLM vendor cards |
| `speech.providers` | filter | `(entries) → entries` | add STT/TTS cards |
| `themes.registry` | filter | `(starters) → starters` | add starter themes |
| `forms.templates` | filter | `(templates) → templates` | add form templates |
| `fields.types` | filter | `(types) → types` | add field-type descriptors |
| `ai.provider` | filter | `(provider, form) → provider` | swap the AI per request |
| `converse.result` | filter | `(result, form) → result` | post-process AI replies |

`addAction(name, fn, priority = 10)` — lower priority runs first. Handlers may be
async; they're awaited.

## Installing

- **Files**: drop into `plugins/` and restart, or
- **Admin → System → Plugins → Install from URL**: paste a raw `.mjs` link; it's
  saved into `plugins/` and activated immediately.

> ⚠ Plugins run with full server access. Install only code you trust — exactly like
> WordPress plugins.

## Marketplace entries

Everything with a card in the admin — destinations, LLM vendors, speech vendors,
themes, templates, field types — is a filter away. Example destination:

```js
hooks.addFilter('destinations.providers', (providers) => [
  ...providers,
  {
    info: {
      id: 'my-crm',
      name: 'My CRM',
      vendor: 'You',
      description: 'Pushes submissions into My CRM.',
      badges: ['API key'],
      configFields: [{ key: 'apiKey', label: 'API key', type: 'password', required: true }],
    },
    async deliver({ form, submission, config }) {
      const res = await fetch('https://api.mycrm.com/leads', {
        method: 'POST',
        headers: { authorization: `Bearer ${config.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify(submission.values),
      });
      if (!res.ok) throw new Error(`MyCRM responded ${res.status}`); // engine retries + logs
    },
  },
]);
```
