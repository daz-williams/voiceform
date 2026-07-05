# Voiceform architecture

This document explains how Voiceform is put together and, more importantly, *why*.

## The WordPress model, updated

WordPress won by being trivial to install, easy to theme, and endlessly extensible in
the most popular language of its era. Voiceform makes the same bets with today's stack:

| WordPress (2003)            | Voiceform (2026)                                  |
| --------------------------- | ------------------------------------------------- |
| PHP — everyone wrote it     | TypeScript — everyone writes it                   |
| MySQL, set up by hand       | `node:sqlite`, zero setup, no native modules      |
| 5-minute install            | `git clone && npm run setup && npm start`         |
| Themes                      | Theme presets + full CSS-variable theming         |
| Actions & filters           | The same actions & filters, async-first           |
| Plugin folder               | `plugins/*.mjs`, loaded at boot                   |
| Hello Dolly                 | `example-logger.mjs` + seeded demo form           |
| Shortcodes/embeds           | One-script-tag widget that runs on any site       |

## Package layout

```
packages/core     Pure TypeScript, zero runtime dependencies.
                  Types (VoiceForm, FormField, Submission…), the HookRegistry,
                  and the AIProvider interface with two implementations:
                  ScriptedProvider (keyless) and AnthropicProvider (LLM).

packages/widget   React, compiled to ONE self-contained IIFE (voiceform.js).
                  Renders the split-screen experience. Talks to the server
                  only via the public REST API, so it works cross-origin.

apps/server      Express + node:sqlite. REST API, plugin loader, static
                  hosting for the admin and widget, and the /f/:id form pages.
                  The only process you deploy.

apps/admin       React SPA (Vite). Pure API client — has no privileged
                  access; anything the admin can do, the API can do.
```

Dependency direction is strict: `core ← widget`, `core ← server`, `core ← admin`.
Core imports nothing from anywhere.

## The conversation loop

The single most important flow in the system:

```
widget                        server                      AI provider
  │  POST /forms/:id/converse   │                             │
  │  { messages, values } ────▶ │  resolveProvider()          │
  │                             │  (settings → env → scripted)│
  │                             │ ──── converse(form, ...) ──▶│
  │                             │ ◀─ { reply, fieldUpdates,   │
  │                             │      done } ────────────────│
  │ ◀── ConverseResult ──────── │                             │
  │                             │                             │
  │  apply fieldUpdates to form (glow animation)              │
  │  speak reply (browser TTS) → listen (browser STT)         │
  │  …repeat until done → POST /forms/:id/submissions         │
```

Key decisions:

- **The server is stateless per turn.** The widget sends the full transcript and current
  values each time. No sessions to store, trivial to scale, easy to reason about.
- **The AI never writes to the database.** It returns proposed `fieldUpdates`; the widget
  applies them to visible, editable fields. The visitor always sees and can correct
  what will be submitted. Submission is an explicit separate call.
- **Providers are swappable.** `AIProvider` is one method. The `ai.provider` filter lets
  a plugin substitute any implementation without touching core. If an LLM call fails,
  the server degrades gracefully to the scripted provider rather than breaking the form.
- **Voice lives in the browser.** Web Speech API costs nothing, needs no keys, and has no
  latency budget on the server. Cloud STT/TTS belongs in plugins as a premium upgrade.

## Storage

`node:sqlite` (built into Node 22.5+) with three tables — `forms`, `submissions`,
`settings`. Forms and submissions are stored as JSON documents: the schema never blocks
a data-model change, exports are trivial, and the whole database is one copyable file
(`data/voiceform.sqlite`). The `Store` class is the seam for adding Postgres/MySQL
drivers later.

## The hook system

`HookRegistry` in core implements WordPress's two primitives, async-first:

- **Actions** — fire-and-forget events: `doAction('submission.created', submission, form)`
- **Filters** — value pipelines: `values = await applyFilters('submission.beforeSave', values, form)`

The built-in webhook and email destinations are implemented *through this same system*
(see `apps/server/src/plugins.ts`) — deliberately, so the plugin API can never rot: if
built-ins work, plugins work.

### Current hook points

| Hook                    | Kind   | Signature                          |
| ----------------------- | ------ | ---------------------------------- |
| `server.started`        | action | `({ port })`                       |
| `submission.beforeSave` | filter | `(values, form) → values`          |
| `submission.created`    | action | `(submission, form)`               |
| `email.send`            | action | `({ to, subject, text, … })`       |
| `ai.provider`           | filter | `(provider, store) → provider`     |
| `converse.result`       | filter | `(result, form) → result`          |
| `speech.providers`      | filter | `(providers[]) → providers[]`      |
| `llm.providers`         | filter | `(providers[]) → providers[]`      |

## Speech providers (STT / TTS)

Speech is a marketplace, not a setting. Each provider ships a descriptor (rendered as a
card in *Admin → Speech to text / Text to speech*) plus, for server-side providers, an
implementation (`apps/server/src/speech/registry.ts`). Built-ins: browser speech
(client-side, zero config), self-hosted whisper.cpp, Deepgram, OpenAI, ElevenLabs.
Plugins append vendors via the `speech.providers` filter and appear in the admin
automatically.

Server-side STT flow: the widget records one utterance with `MediaRecorder` (end of
speech detected via audio levels), POSTs it to `/api/stt`, and the active provider
transcribes it. This also makes voice work in Firefox/Safari, which lack the Web
Speech API. Server-side TTS mirrors it: `/api/tts` returns synthesized audio. The
widget learns which paths are active from `GET /api/speech/config` (never secrets);
API keys stay in the server's settings store and are never echoed back to the admin UI.

## The widget as an embeddable guest

The widget compiles to a single IIFE with React inlined (~51 kB gzip). It:

- injects one `<style>` tag with every rule prefixed `vf-` — no collisions;
- reads its API origin from its own `<script src>`, so the declarative embed needs
  zero configuration;
- themes itself entirely from CSS variables set by the form's stored theme;
- auto-mounts on any `[data-voiceform]` element, or via `Voiceform.mount()`.

The same bundle powers the hosted `/f/:id` pages, so the embed and the hosted page can
never drift apart.

## Security notes (v0.1)

- The Anthropic key is stored server-side (database or env var) and never sent to the
  browser; the widget talks only to the Voiceform server.
- The admin currently has **no authentication** — v0.1 is built for local/trusted
  deployment. Auth is the first thing to add before exposing an instance publicly
  (tracked on the roadmap; contributions welcome).
- CORS is open on the API by design: the widget must run on third-party origins. Forms
  and conversation are public by nature; the admin API needs auth before public hosting.
