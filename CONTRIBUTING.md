# Developing Padly

Padly is a local-first React app with an optional Cloudflare backend. This guide covers local setup, architecture, backend development, and conventions.

## Requirements

- Node.js 22+ and npm
- A modern browser (Chrome, Brave, Edge, Firefox, or Safari)
- Optional: a Cloudflare account and `wrangler` for the Pages Functions + D1 backend

## Getting started

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. The Vite dev server proxies `/api` to `http://127.0.0.1:8787`; if the backend is not running, API requests fail harmlessly and the app stays local-first.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server on `http://localhost:5173`. |
| `npm run build` | Production build to `dist/`; stamps a new cache id into the service worker. |
| `npm run preview` | Serve the production build locally. The offline service worker is active here. |
| `npm run lint` | ESLint over the repository. |
| `npm test` | Vitest suite once. |
| `npm run pages:dev` | Serve `dist/` with Wrangler Pages Dev (Functions + local D1) on port `8787`. |
| `npm run pages:db:local` | Apply D1 migrations to the local Wrangler database. |
| `npm run pages:deploy:db` | Apply D1 migrations to the remote database. |
| `npm run pages:deploy` | Build and deploy to Cloudflare Pages project `padly`. |

## Architecture

### Local-first state

- `src/store/useStore.js` is the Zustand store. Persisted pages are validated with Zod on rehydration.
- `src/lib/persistStorage.js` backs `persist` with IndexedDB (`blank-editor` database): debounced writes, legacy `localStorage` migration, unload fallback, and `BroadcastChannel` cross-tab sync.
- Pages live in the store as Markdown strings; editor modes, panels, settings, and snapshots are also stored there.

### Editor

- `src/components/editor/RichTextEditor.jsx` uses TipTap 3; `MarkdownEditor.jsx` is a source-mode textarea with syntax highlighting. Both edit the same `page.content` Markdown, so switching modes preserves the document.
- `src/components/editor/extensions.js` holds the TipTap extensions: Markdown serialization, link/emoji/slash menus, tables, task lists, code blocks, custom list input rules, and the resizable/draggable image node view.
- `src/components/editor/ImageEditorDialog.jsx` and the helpers in `src/lib/` implement image cropping, transforms, presets, compression, positioning, and contextual toolbar placement.
- Undo/redo history is kept per page in `src/lib/pageUndoHistory.js`; version snapshots live in `src/lib/pageHistory.js`.

### Shell and UI

- `src/components/Layout.jsx` owns the header, menus, panels, modals, focus/full-screen modes, keyboard shortcuts, and imports the lazy-loaded editor.
- `src/lib/commandPalette.js` defines searchable actions shown in the `Ctrl+K` palette; `src/components/SearchDialog.jsx` renders pages, recent pages, quick actions, and `>` command mode.
- Theme, typeface, text size, and page width preferences are in `src/lib/editorPreferences.js`; the pre-paint theme guard is the inline script in `index.html`.

### Offline PWA

- `public/sw.js` caches the app shell, loaded assets, and fonts. Navigations are network-first with cache fallback; API requests are never cached.
- `src/main.jsx` registers the worker in production builds only and reports loaded lazy chunks/fonts to it.
- `vite.config.js` injects a unique build id into the cache name on every production build so old caches are replaced and removed.

### Optional cloud backend

- `worker/src/index.js` is the shared fetch handler used by the Cloudflare Worker and by `functions/api/[[path]].js` (Pages Functions catch-all).
- `worker/src/accounts.js` provides sessions, cookies, and authenticated identity linking. Provider handlers live in `github.js`, `google.js`, `microsoft.js`, and `emailAuth.js`.
- OAuth providers and email sign-in are enabled per deployment by environment variables (`authMethods(env)`), and `/api/me` reports the available methods to the Account modal.
- `shared/libraryMerge.js` implements per-page last-write-wins merge with deletion tombstones and is shared by the client sync code and worker tests.
- D1 schema and migrations are in `worker/migrations/`. `wrangler.toml` binds the `DB` database used by Pages Functions.

## Project layout

```text
.
├─ docs/                        # cloud setup, stack comparison, screenshots
├─ functions/api/[[path]].js    # Pages Function catch-all for /api/*
├─ public/                      # icons, manifest, _redirects, sw.js
├─ shared/libraryMerge.js       # per-page merge shared by client and worker
├─ src/
│  ├─ components/               # shell, sidebar, dialogs, panels, account
│  │  └─ editor/                # rich-text and Markdown editors, toolbars, extensions
│  ├─ lib/                      # storage, markdown, images, sync, search, commands, history
│  ├─ store/useStore.js         # Zustand store, Zod validation, persistence
│  ├─ App.jsx / main.jsx        # entry, lazy editor boundary, service worker registration
│  └─ index.css                 # Tailwind v4 and editor/prose styles
├─ worker/                      # API handler, D1 migrations, worker tests
├─ CONTRIBUTING.md
├─ LICENSE
├─ vite.config.js
└─ wrangler.toml
```

## Running the backend locally

1. Copy `.dev.vars.example` to `.dev.vars` (never commit `.dev.vars`) and fill in the providers you want to test. Any subset works; leave the others commented out.

   | Provider | Variables | Local callback URL |
   | --- | --- | --- |
   | GitHub | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | `http://localhost:8787/api/auth/github/callback` or `http://localhost:5173/api/auth/github/callback` |
   | Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | `http://localhost:8787/api/auth/google/callback` or `http://localhost:5173/api/auth/google/callback` |
   | Microsoft | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT` (default `common`) | `http://localhost:8787/api/auth/microsoft/callback` or `http://localhost:5173/api/auth/microsoft/callback` |
   | Email code | `EMAIL_FROM`, optional `EMAIL_FROM_NAME`, plus `RESEND_API_KEY` **or** `BREVO_API_KEY` | none |

   `GOOGLE_REDIRECT_URI` and `MICROSOFT_REDIRECT_URI` can override the redirect URI; `APP_URL` sets the canonical app origin. Email sign-in sends a 6-digit code that expires in 10 minutes. For local testing, codes are delivered through the configured provider, so check its limits or use a test sender.

2. Apply the local D1 migrations (they include the base schema and the auth identities/email-code tables):

   ```bash
   npm run pages:db:local
   ```

3. Build and start Pages dev on port `8787`:

   ```bash
   npm run build
   npm run pages:dev
   ```

   Open `http://localhost:8787` to use the built app with the API, or run `npm run dev` and open `http://localhost:5173` (Vite proxies `/api` to port `8787`).

For production deployment, provider console setup, API routes, and limits, see [docs/cloud-setup.md](docs/cloud-setup.md).

## Testing

```bash
npm test
npm run lint
npm run build
```

- Vitest tests live next to the code as `*.test.js`. They cover the store and page actions, IndexedDB/localStorage persistence, markdown rendering and sanitization, search, slash commands, command palette actions, editor preferences, image helpers, page history/undo, and cloud sync merges.
- `worker/test/worker.test.js` tests API routes against an in-memory D1 adapter backed by Node's `node:sqlite`.
- Use `npm run build && npm run preview` when verifying offline behavior, PWA caching, or service worker updates; the dev server does not register the service worker.

## Conventions

- ES modules and React 19 function components; styling stays in Tailwind utility classes and the shared classes in `src/index.css`.
- Keep local-first behavior the default: the app must remain fully usable without a backend or account, and API failures should degrade gracefully.
- Auth providers are optional and independent; add schema/API/UI changes without requiring every provider to be configured.
- Avoid adding dependencies unless they clearly earn their place; heavy export/editor code stays behind dynamic imports.
- Commit messages are short and factual in English, following the existing prefixes: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`.
- Before opening a pull request, run `npm run lint`, `npm test`, and `npm run build`, and describe any behavior that needs manual browser verification.
