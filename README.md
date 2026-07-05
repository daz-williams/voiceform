<div align="center">

# 🟣 Voiceform

**The open-source AI voice form platform.**
Forms that talk, listen, and fill themselves in.

*Self-hosted · One-command install · Embeds anywhere · MIT licensed*

</div>

---

Every website has forms, and almost all of them are the same: silent boxes waiting to be
typed into. Government services, job applications, returns pages, sign-ups, tax returns.

Voiceform replaces the typing with a conversation. The visitor sees the real form on the
left; on the right, an AI assistant asks simple questions — out loud, with a live animated
voice orb — and fills the form in as they answer. Prefer not to talk? One tap switches to
a familiar chat, bubbles and all. Either way, the visitor never fills in a box by hand
(though every field stays editable, because they're always in control).

## Five-minute install

Requires [Node.js 22.5+](https://nodejs.org). That's the whole list — the database is
built in, and voice uses the browser's own speech engine.

```bash
git clone https://github.com/voiceform/voiceform.git
cd voiceform
npm run setup      # installs and builds everything
npm start
```

Then open:

- **Admin** → http://localhost:4000/admin/ — create and manage forms
- **Demo form** → http://localhost:4000/f/demo-contact — try the voice experience

No API key is needed to start: the built-in *scripted* assistant asks each question in
order and validates the answers (it even understands emails spoken as
"jane at example dot com"). Add an **Anthropic API key** in *Admin → Settings* and the
conversation becomes fully natural — visitors can answer several questions at once, in
any order, and Claude extracts and normalises everything.

## Prefer Docker?

Everything runs in a container too — no Node.js on the host required.

```bash
docker compose up          # dev: hot reload for the server and the widget
```

This mounts your working tree and runs the watchers, so edits to any TypeScript or CSS
are picked up on a refresh. For a production image (built once, no source mount):

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

Deployment-specific bits — a reverse proxy, TLS, a Cloudflare tunnel — belong in your
own overlay file layered on with a second `-f`, not in the committed compose files.
Optional self-hosted Whisper STT (needs an NVIDIA GPU) is a profile: `docker compose
--profile whisper up`.

## Deploy to a cloud

The repo ships ready-made configs for one-command cloud deploys (both give the
SQLite database + uploads a persistent disk at `/data`):

- **Render** — [`render.yaml`](render.yaml) blueprint: point
  [render.com/deploy](https://render.com/deploy) at your fork, or push and click
  "New → Blueprint".
- **Fly.io** — [`fly.toml`](fly.toml): `fly volumes create voiceform_data --size 1`,
  then `fly launch --copy-config && fly deploy`.

First visit to `/admin` runs the owner-account setup, so a fresh deploy is safe to
expose immediately.

## Embed it in any website

Voiceform isn't just a hosted page — it's a widget you can drop into anything (plain
HTML, WordPress, Webflow, React, your own product):

```html
<script src="https://your-voiceform-server.com/widget/voiceform.js" defer></script>
<div data-voiceform="your-form-id" style="height: 640px;"></div>
```

Or programmatically:

```js
Voiceform.mount(document.getElementById('slot'), {
  formId: 'your-form-id',
  apiBase: 'https://your-voiceform-server.com',
});
```

See [`examples/embed.html`](examples/embed.html) for a working host page.

## The admin controls everything

On first visit, the admin asks you to create the owner account — that single step
locks down the admin and API while your published forms stay public. Sign in from
any browser afterwards.

Like the WordPress dashboard, the admin at `/admin` controls every part of the visitor
experience with no code:

- **Fields** — add, reorder, and type your questions (text, email, phone, number, date,
  textarea, select, radio, checkbox), with optional hints that steer the AI.
- **Appearance** — theme presets, colors, logo, font, corner radius.
- **Conversation** — voice, chat, or both; welcome and completion messages; speaking
  rate and pitch.
- **Destinations** — submissions always land in the local database; add a webhook URL
  (Zapier, n8n, Make, your API) or an email notification.
- **AI Model → LLM Settings** — connect the brain of your choice: Claude, GPT, Gemini,
  or **any self-hosted OpenAI-compatible endpoint** (llama.cpp, Ollama, vLLM, LM Studio)
  so conversations run on your own hardware. The keyless scripted assistant remains the
  zero-config default.
- **Speech to text / Text to speech** — a provider marketplace: browser speech (free,
  zero setup), self-hosted Whisper on your own GPU, Deepgram, OpenAI, ElevenLabs — pick
  a vendor, paste a key if it needs one, click activate. Plugins can register new
  vendors via the `speech.providers` filter.
- **Submissions** — browse results with full conversation transcripts, export CSV.
- **Share & Embed** — copy the public link, script embed, or iframe.

## Extend it like WordPress

Voiceform is built around **actions and filters** — if you've written a WordPress
plugin, you already know how this works. The fastest start is the scaffolder:

```bash
npm run create:plugin -- my-plugin destination
```

That generates `plugins/my-plugin/` with a manifest and a `register()` that
**already works** — a live destination card in the admin — so you edit a working
plugin instead of staring at a blank file. Kinds: `destination`, `theme`, `llm`,
`template`, or plain `action`. (A standalone `npm create voiceform-plugin`
package wrapping the same generator is on the roadmap.)

Or write one by hand — a plugin is just a `register()` export:

```js
// plugins/slack-notify.mjs
export default {
  name: 'slack-notify',
  register({ hooks, settings, log }) {
    hooks.addAction('submission.created', async (submission, form) => {
      await fetch(settings.webhookUrl, {
        method: 'POST',
        body: JSON.stringify({ text: `New "${form.name}" submission!` }),
      });
    });
  },
};
```

Manage everything from **Admin → System → Plugins**: activate and deactivate
instantly (hook registrations are owner-tagged, so no restart), edit settings
declared in a plugin's `voiceform.plugin.json` manifest (saving hot-reloads the
plugin), or install a plugin straight from a URL.

Almost every marketplace in the admin is a filter away: `destinations.providers`,
`llm.providers`, `speech.providers`, `themes.registry`, `forms.templates`, and
`fields.types` add cards to Destinations, AI models, speech vendors, starter
themes, form templates, and field types. Event/data hooks: `server.started`,
`submission.beforeSave`, `submission.created`, `email.send`, `ai.provider`, and
`converse.result`. The full reference with examples is in
[`docs/PLUGINS.md`](docs/PLUGINS.md); working examples ship in
[`plugins/`](plugins/).

## Architecture

```
voiceform/
├── packages/
│   ├── core/      @voiceform/core   — schema, conversation engine, hooks, AI providers (zero deps)
│   └── widget/    @voiceform/widget — the embeddable split-screen experience (one JS file)
├── apps/
│   ├── server/    @voiceform/server — REST API, SQLite storage, plugin loader
│   └── admin/     @voiceform/admin  — the dashboard SPA
├── plugins/       drop-in plugins, loaded at boot
└── examples/      embedding examples
```

Design principles (the details are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)):

1. **TypeScript end to end** — one language for the server, the admin, the widget, and
   every plugin, because it's the language most developers already write.
2. **Zero-config by default** — built-in SQLite (`node:sqlite`), browser speech APIs,
   a keyless scripted AI fallback. `git clone && npm run setup && npm start` must always work.
3. **Everything is a document** — forms are plain JSON; easy to store, export,
   version-control, and hand to a model as context.
4. **Everything is a hook** — even the built-in destinations use the same action/filter
   system plugins do. If core can do it, a plugin can too.
5. **The widget is a guest** — one self-contained script, prefixed styles, themed by
   CSS variables. It can't fight the host page.

## Roadmap

Voiceform is heading for the full WordPress model: first-class reusable **themes** with
a live-preview Customizer, an advanced **form builder** separate from theming, a
customizable **AI panel** (orb styles, layouts, floating chat), marketplace-style
**destinations & integrations**, and a **one-click plugin ecosystem**.

The full milestone plan — with what's shipped, what's next, and good first issues —
lives in [`ROADMAP.md`](ROADMAP.md).

## Contributing

Voiceform wants to be for conversational forms what WordPress was for publishing — and
that only happens with a community. Read [`CONTRIBUTING.md`](CONTRIBUTING.md) to get
started; good first contributions include new theme presets, new field types, plugins,
and translations.

## License

[MIT](LICENSE) — use it, fork it, build a business on it.
