# Contributing to Voiceform

Thanks for being here — Voiceform only becomes what it wants to be with a community
behind it. All skill levels welcome.

## Getting a dev environment running

```bash
git clone https://github.com/voiceform/voiceform.git
cd voiceform
npm install
npm run build        # build everything once
npm run dev          # server with hot reload on http://localhost:4000
```

For admin UI work, run the Vite dev server too (hot module reload, proxied API):

```bash
npm run dev -w @voiceform/admin    # http://localhost:5173
```

For widget work:

```bash
npm run dev -w @voiceform/widget   # rebuilds dist/voiceform.js on change
```

The server serves the *built* widget, so keep that watcher running and refresh
http://localhost:4000/f/demo-contact to see changes.

## Project map

- `packages/core` — types, hooks, AI providers. Zero dependencies; keep it that way.
- `packages/widget` — the visitor-facing experience (React → single IIFE).
- `apps/server` — Express API + SQLite + plugin loader.
- `apps/admin` — the dashboard SPA (React + Vite).
- `plugins/` — drop-in plugins loaded at boot.

Read `docs/ARCHITECTURE.md` before larger changes.

## Great first contributions

- **Theme presets** — add to `PRESETS` in `apps/admin/src/views/EditorTabs.tsx`.
- **Field types** — extend `FieldType` in core, the parser in `ScriptedProvider`,
  and `FieldInput` in the widget.
- **Plugins** — mail delivery (SMTP/Resend/SES), Slack/Discord notifications,
  Google Sheets export, spam filtering via `submission.beforeSave`.
- **AI providers** — implement `AIProvider` for OpenAI, Gemini, or local models
  (Ollama), registered through the `ai.provider` filter.
- **Accessibility & i18n** — the voice experience should be world-class here.

## Ground rules

- TypeScript, strict mode. No new runtime dependencies in `core` (server/admin/widget:
  justify each new dependency in the PR).
- Keep the five-minute install sacred: nothing may break
  `git clone && npm run setup && npm start` on a clean machine with only Node 22.5+.
- New extension points should be hooks (actions/filters), not config flags, wherever
  possible.
- Before opening a PR: `npm run build` must pass, and please describe how you tested
  the change (the demo form is your friend).

## Reporting bugs & proposing features

Open a GitHub issue. For features, describe the *visitor* or *admin* problem first,
the solution second. "WordPress model" is the tiebreaker for design debates: the
simple, extensible, community-friendly option wins.
