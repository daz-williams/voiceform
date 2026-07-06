# Voiceform Roadmap 

Voiceform's north star is the **WordPress model**: a beautiful public frontend (the
form) driven entirely by a self-hosted admin backend, made extensible enough that a
community can build the rest. This document is the map from where we are to that model.

**The WordPress analogy, made concrete:**

| WordPress          | Voiceform                                              | Status |
| ------------------ | ------------------------------------------------------ | ------ |
| Posts & pages      | Forms                                                  | ✅ shipped |
| Themes             | Form themes — reusable, separate from forms            | 🗺 M1–M2 |
| The Customizer     | Advanced theme builder with live preview               | 🗺 M2 |
| Gutenberg editor   | Advanced form builder                                  | 🗺 M3 |
| Plugins            | Hooks (actions/filters) + plugin loader                | ✅ core shipped, 🗺 M5 ecosystem |
| Plugin directory   | Marketplaces: LLM / STT / TTS / integrations / themes  | ✅ LLM+speech, 🗺 M4–M5 |
| wp-admin           | Admin app at `/admin`                                  | ✅ shipped |
| Users & roles      | Admin auth, roles                                      | ✅ shipped |

Legend: ✅ shipped · 🔨 in progress · 🗺 planned. Items marked **(good first issue)**
are deliberately scoped for new contributors.

---

## Where we are today (v0.x)

Shipped and working:

- **Forms**: create/edit/delete, 9 field types (text, email, phone, number, date,
  textarea, select, radio, checkbox), required flags, placeholders, per-field AI hints
- **Per-form appearance**: colors, font, radius, logo URL, theme presets
- **Conversation settings**: input mode (voice/chat/both), welcome & completion
  messages, browser-TTS rate/pitch/voice
- **AI marketplace**: Claude, GPT, Gemini, and any OpenAI-compatible endpoint
  (llama.cpp, Ollama, vLLM…) with connection testing and thinking-token control;
  keyless scripted fallback
- **Speech marketplace**: browser STT/TTS, self-hosted Whisper (GPU), Deepgram,
  OpenAI, ElevenLabs — with STT context biasing and fuzzy option matching
- **Destinations**: SQLite database (always), email (via plugin hook), webhook URL
- **Extensibility**: WordPress-style actions & filters (`submission.created`,
  `ai.provider`, `llm.providers`, `speech.providers`, `email.send`…), plugin loader
  (`plugins/*.mjs`)
- **Embed**: single 52 KB script tag, works on any site

The gap to the WordPress model: themes are trapped inside forms, the form builder and
theme settings share one editor, the AI panel isn't customizable, there's no way to
install anything with one click, and there's no auth. The milestones below close those
gaps in order. 

---

## M1 — Themes become first-class (decouple themes from forms)

Right now a theme is a JSON blob embedded in each form. WordPress got this right:
**one theme, many posts**. You should be able to finish your brand's theme once and
reuse it across every form you build.

- [x] `Theme` entity in core + database: `{ id, name, tokens, layout, aiPanel }` with
      its own CRUD API (`/api/themes`)
- [x] Forms reference a theme by id (`form.themeId`), with optional per-form
      overrides; keep the embedded-theme path working for backwards compatibility
- [x] **Themes** section in the admin sidebar: list, create, duplicate, delete,
      set instance default
- [x] Theme export/import as a single JSON file — the "theme zip" of Voiceform
      **(good first issue)**
- [x] 5–6 polished starter themes shipped in core (light, dark, glassmorphic,
      brutalist, corporate, playful) **(good first issue)**
- [x] `themes.registry` filter so plugins can register themes

## M2 — The Customizer (advanced theme builder)

A WordPress-Customizer-style editor: controls on the left, **live preview of a real
form on the right**, every change reflected instantly, nothing saved until "Publish".

- [x] Customizer shell: control sidebar + live preview iframe of the widget,
      draft/publish flow, undo
- [ ] **Layout control** — how form and AI panel share the screen:
  - [x] 50/50 horizontal (current default)
  - [x] 50/50 vertical (form above, AI below)
  - [x] 75/25 form-dominant and 25/75 AI-dominant
  - [x] 100% form with the AI as a floating chatbox (Intercom-style bubble)
  - [x] Fullscreen conversational mode (Typeform-style, one question at a time)
  - [x] Mobile behaviour per layout (stack or floating bubble)
- [x] **Typography**: font family picker + custom stack, base size slider
- [ ] Typography extras: bundled open-source fonts, type scale, heading/label weights
- [x] **Colors**: full token palette (primary, backgrounds, surfaces, text, muted,
      error, success), light/dark variants, contrast warnings
- [x] **Sizes & shape**: border radius, spacing density, input size, shadow depth
- [x] **Logo & branding**: logo URL, position, size, "Powered by Voiceform" toggle
- [x] Logo file upload (not just URL)
- [ ] **AI panel section** (mechanic #3 lives here):
  - [x] Orb on/off
  - [x] Orb style gallery: pulse, ring, wave, minimal (custom styles via theme CSS)
  - [ ] Pluggable orb styles via an `orb.styles` filter **(good first issue)**
  - [x] Orb size and idle/listening/speaking animations
  - [x] Session chat history on/off (transcript visible vs. voice-only)
  - [x] Assistant name
  - [ ] Assistant avatar image
  - [x] Caption mode (show spoken replies as text for accessibility)
- [x] Custom CSS escape hatch (the `style.css` of a Voiceform theme)
- [x] Every control writes to the same theme JSON — hand-editable, diffable,
      version-controllable

## M3 — Advanced form builder (separate from the theme builder)

Once your theme is done you shouldn't wade through appearance settings to add a
field. The form builder handles **structure and behaviour only**; it renders in
whatever theme the form points at.

- [x] Split the current editor: Appearance tab moves out (→ Customizer), form editor
      keeps fields, conversation, destinations, share
- [x] Drag-and-drop field reordering **(good first issue)**
- [x] New field types: rating/scale, yes/no, URL, hidden (prefilled via
      `?vf_<id>=` or `data-values`), section break, statement — with a
      `fields.types` filter and grouped type picker
- [ ] More field types: file upload, address, computed fields
- [x] Conditional logic: show/skip fields based on earlier answers — and teach the
      LLM prompt the rules so the *conversation* branches too
- [x] Section breaks + a live progress bar on longer forms
- [x] True multi-page forms (one section per page, Next/Back with per-page validation, step indicator; conditional pages skip themselves)
- [x] Validation rules per field (regex, min/max, custom message) enforced by both
      UI and AI
- [x] Form templates gallery: contact, lead-gen, survey, job application, booking,
      feedback **(good first issue)**
- [x] Duplicate form, archive form
- [x] Per-form conversation persona: tone (professional/friendly/playful), language,
      custom system-prompt additions
- [x] Live test panel: talk to your draft form without leaving the builder

## M4 — Destinations & integrations marketplace

The same marketplace pattern as LLM/STT/TTS, applied to *where submissions go*.
Enter a key or URL, flip it on, done.

- [x] Rebuild Destinations as marketplace cards driven by a `destinations.providers`
      filter — every destination below is "just a provider", installable by plugins
- [x] Built-in email delivery (SMTP + Resend/Postmark cards) with a templated,
      brandable notification email
- [x] Webhook v2: HMAC signing, retries with backoff, delivery log, test-fire button
- [x] Google Sheets via a documented Apps-Script webhook recipe
- [ ] Native Google Sheets destination (OAuth)
- [x] Slack / Discord notifications **(good first issue)**
- [x] Zapier / Make / n8n triggers (webhook-based, documented recipes)
- [x] Airtable destination card
- [x] More CRM cards: HubSpot, Pipedrive, Notion
- [x] CSV / JSON export of submissions **(good first issue)**
- [x] Per-destination field mapping (form field → destination column/property)

## M5 — The plugin ecosystem (one-click everything)

The hooks exist; now make installing things a click instead of an `scp`.

- [x] Plugin manifest format: `voiceform.plugin.json` (name, version, hooks used,
      settings schema, admin pages)
- [x] **Plugins** page in admin: installed list, enable/disable without restart,
      settings forms generated from the manifest's schema
- [x] Install from URL (raw .mjs / GitHub raw link) — the "upload plugin zip" moment
- [ ] Install from npm package name
- [ ] Community directory: a simple registry site + `voiceform.dev` listing themes
      and plugins (starts as a curated JSON file in a public repo)
- [ ] One-click provider installs: a marketplace card that isn't built-in prompts
      "Install plugin?" and pulls it in
- [x] Developer experience: docs/PLUGINS.md with full hook reference, example
      manifest plugin (starter-theme-pack), destination plugin recipe
- [x] Repo-local scaffolder: `npm run create:plugin -- <name> <kind>` generates a
      working manifest plugin (destination/theme/llm/template/action)
- [ ] Publish it as a standalone `npm create voiceform-plugin` package
- [ ] Semver-checked plugin/core compatibility

## M6 — Platform hardening (before "install it for your client")

Everything WordPress needed to be trusted with production sites.

- [x] **Admin authentication** — first-run setup creates an owner account; sessions;
      this unblocks putting `/admin` on the public internet *(highest priority in
      this milestone — currently recommended mitigation is Cloudflare Access)*
- [x] Roles: owner / editor / viewer — Users admin page, per-role API enforcement, session revocation on role/password change
- [x] Spam & abuse protection: per-IP rate limiting on all public endpoints,
      submission honeypot
- [ ] Optional Turnstile / hCaptcha card
- [x] Analytics dashboard: starts, submissions, completion rate, 14-day chart
- [ ] Deeper analytics: drop-off field, voice-vs-chat ratio, average duration
- [ ] i18n: translated admin + widget strings, per-form conversation language,
      RTL layouts
- [ ] Accessibility audit: keyboard-only completion, screen-reader announcements,
      reduced-motion orb, captions (ties into M2 caption mode)
- [x] Versioned REST API alias (`/api/v1`)
- [x] OpenAPI spec (docs/openapi.yaml, served at /api/v1/openapi.yaml)
- [ ] `npx create-voiceform` installer and `@voiceform/server` as an embeddable npm
      package for existing Node apps
- [x] One-click deploy configs: Docker compose, Render blueprint (render.yaml), Fly.io (fly.toml)
- [ ] Postgres/MySQL storage adapters behind the existing `Store` interface
- [x] Unit test suite (node:test) for fields/conditions/validation, scripted
      conversation flows, and the hook registry — wired into CI
- [ ] E2E test suite (Playwright) covering voice mock, chat, builder, customizer

## M7 — Voice Visuals (the animated AI voice orb, as a plugin standard)

*Why:* the voice orb is the app's signature moment. Today it's four CSS styles
(`pulse/ring/wave/minimal`). A design pass produced 8 canvas visuals (Ember,
Halo, Ribbon, Spectra, Aurora, Mesh, Orbit, Bloom) **and** a plugin spec (VVP,
`docs/` companion) so third parties can author their own to one contract. We
adopt the contract but bind it to Voiceform's existing extension model rather
than standing up a parallel one. First cut is **first-party bundled** — no
dynamic third-party code in the public widget; the open marketplace is a later,
opt-in phase.

Contract decisions locked at v1 (resolving the spec's §12 open questions):
- `ctx` bound once in `init`, **not** carried on the frame.
- `manifest.clear: 'host' | 'self'` (self-clear enables trail effects).
- `onSettingsChange(values)` in the contract — live Customizer sliders, not re-`init`.
- `reducedMotion: boolean` on `VVPFrame` — visuals self-simplify instead of the host freezing.
- `bands`: fixed length 32, optional, graceful fallback to `level`.
- `renderer: '2d'` only for v1; field reserved for `'webgl'`.

- [x] **Phase 0 — Freeze contract in core.** `packages/core/src/visuals.ts`: VVP
      types (`VVPManifest/Plugin/Frame/Theme`, settings schema), `syntheticLevel()`
      driver (ported `speech()`/`idle()` + `thinking`/`listening` envelopes),
      `BUILTIN_VISUAL_META` catalog + `visuals.registry` filter (mirrors
      `themes.registry`). `AiPanelSettings` gains `visualId` + `visualSettings`;
      the four CSS orbs become built-in visual IDs (back-compat + reduced-motion
      fallback).
- [x] **Phase 1 — Host runtime + port all 8.** `VisualRunner` in the widget owns
      the `<canvas>`, DPR, one rAF loop, dt-clamp, builds the `VVPFrame` from the
      widget `Status`, honors `prefers-reduced-motion`, and isolates a throwing
      visual. Ember, Halo, Ribbon, Spectra, Aurora, Mesh, Orbit, Bloom ported to
      conforming modules (Halo/Ribbon/Spectra retinted to the theme).
- [x] **Phase 2 — Customizer integration.** `VisualPicker` gallery in the AI-panel
      section (painted per-visual previews + CSS-orb emblems), each visual's
      settings schema rendered to controls, live preview over the existing
      `voiceform:preview` channel; persists `visualId`/`visualSettings` in
      `theme.aiPanel`.
- [x] **Phase 3 — Real audio signal.** `live-signal` bus fed by `AnalyserNode` on
      the server-TTS element (speaking) and the mic stream (listening); the runner
      prefers it and falls back to synthetic (browser `speechSynthesis` /
      `SpeechRecognition` expose no audio).
- [x] **Phase 4a — Author SDK.** `docs/VOICE_VISUALS.md` authoring guide,
      `validateVisualManifest()` + `isVisualApiCompatible()` in core, hello-world
      boilerplate, screenshot/dev harness pattern.
- [ ] **Phase 4b (parked) — Open ecosystem.** Dynamic-URL registry entries into
      the **public** widget + Tier-2 sandbox (iframe/Worker + OffscreenCanvas,
      frame-budget watchdog) for untrusted visuals, admin "install visual from
      URL". *Trigger: third-party visual authors appear (pairs with the M5
      ecosystem trigger).*

---

## Prioritized backlog (agreed 2026-07-05)

M1–M6 shipped. The remaining unchecked items above were triaged and ordered by
value-per-effort; this list is the working queue — items get checked here *and*
in their milestone section as they land.

- [x] **P1 — Logo file upload** (M2): upload from the Customizer instead of pasting a URL
- [x] **P2 — User roles** (M6): owner / editor / viewer accounts and a Users admin page
- [x] **P3 — CRM cards + deploy buttons** (M4/M6): HubSpot, Pipedrive, Notion destinations; Render/Fly deploy configs
- [x] **P4 — True multi-page forms** (M3): one section per page with step navigation
- [x] **P5 — OpenAPI spec** (M6): machine-readable description of the frozen /api/v1 surface

Consciously parked until there's demand (revisit when the trigger fires):

- Ecosystem pair — npm-package plugin install → community directory (the local
  scaffolder shipped; publishing it to npm comes with these).
  *Trigger: third-party plugin authors appear.*
- i18n (admin + widget strings, RTL). *Trigger: non-English-speaking users/contributors.*
- Postgres/MySQL adapter. *Trigger: multi-node deployment or managed-DB requirement.*
- Native Google Sheets OAuth destination (Apps-Script recipe covers it meanwhile).
- Playwright e2e suite; Turnstile/hCaptcha; deeper analytics; assistant avatar;
  `orb.styles` filter; typography extras; file-upload/address/computed field types.

## Continuous tracks (no milestone, always open)

- Streaming STT + barge-in (interrupt the assistant mid-sentence) for lower latency
- New STT/TTS/LLM marketplace cards as vendors appear
- New theme presets, orb styles, field types, translations — the evergreen
  **(good first issue)** pool
- Docs: every milestone lands with docs in `docs/`

## How this list changes

This roadmap is a living document — propose changes in a PR or open a discussion.
Each unchecked box should eventually become a GitHub issue labelled with its
milestone (`M1`…`M6`); grab one, comment that you're on it, and read
[`CONTRIBUTING.md`](CONTRIBUTING.md) for the dev setup.
