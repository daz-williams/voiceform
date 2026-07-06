# Voiceform — working notes for Claude

npm-workspaces monorepo: `packages/core` (zero-dep types/engine/hooks),
`packages/widget` (React → one IIFE), `apps/server` (Express + `node:sqlite`),
`apps/admin` (React+Vite SPA at `/admin/`). Build everything: `npm run build`.
Tests: `npm test` (node:test over `packages/core/test/`).

## Hard rules

- **Never use native `confirm()` / `prompt()` / `alert()` in the admin.** Use the
  global modal: `const { confirmModal, promptModal } = useModal()` from
  `apps/admin/src/components/Modal.tsx` (provider is mounted in `main.tsx`).
  Destructive actions pass `danger: true`.
- **Secrets never go in form JSON** — `GET /api/forms/:id` is public (the widget
  reads it). Destination configs, API keys, etc. live in the settings store.
- The public API surface is the allowlist in `apps/server/src/auth.ts`
  (`PUBLIC_PATTERNS`); everything else requires a session. `/users` routes must
  stay mounted **after** the auth middleware.
- Admin styling is Tailwind v4 with shared class strings in
  `apps/admin/src/ui.ts` and theme tokens in `styles.css` (`@theme` +
  `:root`/`.dark` palettes). Match that idiom; don't add semantic CSS classes.
- Widget styles are prefixed `vf-` and themed by `--vf-*` CSS variables only.
- Everything extensible goes through `hooks` (actions/filters). Marketplace
  registries: `destinations.providers`, `llm.providers`, `speech.providers`,
  `themes.registry`, `forms.templates`, `fields.types`.

## UI conventions

- Light-mode accent = sidebar canvas `#233241`; dark mode keeps violet.
- Dark palette stays in the sidebar's navy family; the sidebar canvas is
  identical in both themes.
- Layered fills alternate: white panel → gray (`surface-2`) card → white input
  (`ui.fieldOnRaised`).

## Process

- ROADMAP.md tracks milestone/backlog state — tick items (in both the milestone
  section and the "Prioritized backlog") when work lands.
- Commit per feature with a body explaining what/why; verify against the running
  Docker container (`voiceform-app`, port 4000) before committing.
- The maintainer's live instance has a real owner account — never reset or
  modify its auth data; test auth flows on a throwaway instance
  (`VOICEFORM_DATA_DIR=<tmp> PORT=4999 node apps/server/dist/index.js`).
