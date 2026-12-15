# Padly

[![License: MIT](https://img.shields.io/badge/license-MIT-18181b?style=flat-square)](#license)
[![Node.js 20.19+](https://img.shields.io/badge/node-%E2%89%A520.19-3c873a?style=flat-square)](https://nodejs.org/)
[![Offline PWA](https://img.shields.io/badge/PWA-offline-3b82f6?style=flat-square)](#offline-and-pwa)

A minimalist, local-first writing space for the browser. Open a tab, start typing, and know your words are saved on your device. No account, server, or setup required. Optionally connect the included Cloudflare Pages backend for GitHub sign-in, multi-device sync, and public share links.

![Padly in light mode with the pages sidebar open](docs/screenshot-light.png)

## Contents

- [Highlights](#highlights)
- [Quick start](#quick-start)
- [Features](#features)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Scripts](#scripts)
- [Optional cloud sync and sharing](#optional-cloud-sync-and-sharing)
- [Data and privacy](#data-and-privacy)
- [Testing](#testing)
- [FAQ and troubleshooting](#faq-and-troubleshooting)
- [License](#license)

## Highlights

- **Local-first by default.** Pages, preferences, and version snapshots live in IndexedDB. Nothing leaves the browser unless you sign in to the optional cloud backend.
- **One document, two editors.** Rich text and Markdown source mode edit the same note, with a read-only preview (`Ctrl+P`) rendered through `marked` and sanitized with DOMPurify.
- **Keyboard-first.** A command palette (`Ctrl+K`), clickable shortcut reference (`Ctrl+Shift+K`), slash commands (`/`), and Markdown input rules keep your hands on the keys.
- **Images built in.** Paste or drop images, align and resize them, drag them between margins or lines, and edit them in place with crops, filters, and adjustments.
- **Works offline.** The production build is an installable PWA whose service worker caches the shell, fonts, and lazy chunks, so writing continues without a network.
- **Optional sync and sharing.** Deploy the included Cloudflare Pages project to sign in with GitHub, sync across devices with per-page merge, and publish read-only links.

## Quick start

Requires **Node.js 20.19+**.

```bash
git clone https://github.com/LucasInstra/blank-editor.git
cd blank-editor
npm install
npm run dev
```

Open `http://localhost:5173`. No configuration is needed: without the Pages API running, Padly works fully in local-first mode and Account shows cloud sync as unavailable.

To try the production build (including the offline service worker):

```bash
npm run build
npm run preview
```

## Features

### Writing and formatting

- **First-run welcome panel** over the right side of the editor with About, Updates, and Terms dialogs. **Start writing** closes it, focuses the editor, and is remembered after reload.
- **Distraction-free editor** with rich-text and Markdown source modes sharing one document, plus a read-only Markdown preview (`Ctrl+P`).
- **Formatting toolbar** at the bottom: bold, italic, underline, strikethrough, inline code, link, H1-H3, numbered list, bulleted list, and quote.
- **Slash command menu** (`/`) for headings, bulleted/numbered lists, checklist, quote, divider, code block, and table.
- **Emoji picker** (`:`) with recent emoji and keyboard navigation.
- **Markdown input rules** for headings (`#`), lists (`-`, `1.`), checklists (`[]`), quotes (`>`), dividers, and code blocks, including typing markers inside an existing list.
- **Link dialog**, **paste without formatting** (`Ctrl+Shift+V`), and raw Markdown preservation when pasting into Markdown mode.
- **Automatic titles** from the first line: headings keep their text, plain lines keep the first four words.
- **Dynamic tab identity**: the tab title and favicon follow the open note; an untitled page uses a blank document icon and a titled note shows written lines.

### Pages, search, and command palette

- **Pages sidebar** with create, rename, delete, pin/unpin, drag a page onto Pinned to pin it, drag pinned pages to reorder, arrow-key navigation, and `Delete` to remove the open page. Blank untitled drafts stay hidden until you type or rename them.
- **Page menu** from the header title or a sidebar row (`…`): Pin, Rename, Duplicate, History, Download (Markdown, HTML, plain text, JPG, PDF), and Delete.
- **Duplicate page** copies the content, goal, and title as `Title copy`, `Title copy 2`, and so on, and opens the copy.
- **Command palette and search** (`Ctrl+K` or the sidebar search icon):
  - Empty query shows recent pages and quick actions.
  - Typing searches page titles and content, grouped into **This page** and **Other pages** (or **Pages**), with highlighted snippets.
  - Prefix a query with `>` to run actions such as New page, Duplicate current page, Toggle theme, Toggle Markdown mode, Focus mode, Version history, Download as Markdown, and Settings.
  - Full keyboard navigation with `↑`, `↓`, `Enter`, and `Esc`.

### Images

- **Paste or drop images** into the editor. Files are compressed and embedded in the page.
- **Floating image toolbar** opens above or below the image based on where you click, stays on that side while editing, flips only when viewport space requires it, and follows the image while dragging.
- **Layout controls**: Edit, left/center/right alignment, width controls (`-`, pixel input, `+`, reset), and corner drag handles. A right-aligned image grows while keeping its right edge anchored.
- **Move images freely**: drag horizontally to place an image between margins, or drag vertically to move it to another line or block with a blue drop indicator. Dragging works with mouse and touch.
- **Image editor** (double-click or **Edit**): live preview, crop handles, rotate, flip, aspect-locked resize, seven presets (Original, Vivid, Warm, Cool, Mono, Sepia, Fade), and brightness, contrast, saturation, warmth, and fade adjustments.
- **Markdown storage**: sized or positioned images are stored as `<img>` with width/height plus `data-align` or `data-offset`, so the editor, previews, public pages, and image/PDF exports keep the layout. Markdown mode shows an **Images** thumbnail strip; edits replace the image in place and save a snapshot.

### History and auto-save

- **Auto-save** to IndexedDB with debounced writes and `BroadcastChannel` sync across open tabs.
- **Per-page undo and redo** history that survives switching pages and editor modes.
- **Version history panel** (`Ctrl+Shift+H`): automatic snapshots after idle periods and large edits, grouped by day with word-count changes; manual **Save current version**; preview any snapshot on the page and restore it (restoring saves a "Before restore" snapshot first).

### Export and import

- **Import**: drag and drop `.md`, `.markdown`, `.txt`, or `.text` files to create pages.
- **Share menu** (`Ctrl+Shift+S`): Copy as Markdown, download Markdown/plain text/HTML, and public link controls when the backend is configured.
- **Page menu**: download Markdown, HTML, plain text, JPG, or PDF for any page.
- **Export all pages** from the sidebar account menu or Account modal as a Markdown `.zip` archive.

### Appearance and focus

- **Themes**: System, Light, and Dark, matching blank.page's zinc palette. The saved theme is applied before first paint, so dark mode never flashes light.
- **Typography**: Sans (IBM Plex Sans), Serif (Lora), and Mono (Cousine), with Small, Regular, and Large text sizes.
- **Page width**: Standard, Wide, or Full width from Settings.
- **Focus mode** (`Ctrl+.`) hides the shell and header, and **full screen** (`Ctrl+Shift+F`) uses the browser fullscreen API. On screens 1280px or wider the header recedes quietly while you type and returns when you approach the top edge or focus a header control.
- **Word counter** (`Ctrl+Shift+Y`) with selection count, Words/Characters switch, reading time, and per-page word or character goals with a progress bar and confetti.
- **Local account and profile**: sidebar account menu (Account, Export pages), Account modal (cloud account, storage, page count, Edit profile, Export pages, Delete all pages), and Profile modal with a local avatar and name.

![Padly in dark mode with the command palette open](docs/screenshot-dark.png)

### Offline and PWA

- **Installable PWA** with `site.webmanifest`, app icons, and standalone display mode.
- **Service worker** (`public/sw.js`, registered in production builds only) caches the app shell, loaded lazy chunks, and Google Fonts so Padly opens, edits, and saves without a network connection.
- **Fresh deploys**: each production build stamps a new cache id into `sw.js`, installs a clean cache, and removes the previous release's assets. Navigations use network-first with cache fallback; API requests are never cached.

### Optional cloud sync and public sharing

- **GitHub sign-in** with an HttpOnly session cookie and hashed session tokens.
- **Automatic sync** when signed in: pushes the local library, merges per page using newest `modifiedAt`/`updatedAt`, keeps newer local pages, and propagates deletions with tombstones. Manual sync is available from Account, and failed syncs retry automatically while you keep working offline.
- **Public share links**: publish the open page from the Share menu, copy or open `/s/:slug`, update the published copy, or unpublish it. Deleting a page unpublishes its link.
- Local-only mode remains the default if the backend is not configured or unreachable.

## Keyboard shortcuts

`Ctrl` is `Cmd` on macOS.

### Pages and navigation

| Action | Shortcut |
| --- | --- |
| New page | `Ctrl+Shift+O` or `Ctrl+O` |
| Command palette and search | `Ctrl+K` |
| Toggle sidebar | `Ctrl+S` |
| Preview | `Ctrl+P` |
| Share menu | `Ctrl+Shift+S` |
| Version history | `Ctrl+Shift+H` |
| Settings | `Ctrl+Shift+,` |
| Keyboard shortcuts | `Ctrl+Shift+K` |

### View and modes

| Action | Shortcut |
| --- | --- |
| Focus mode | `Ctrl+.` |
| Full screen | `Ctrl+Shift+F` |
| Toggle theme | `Ctrl+Shift+E` |
| Markdown mode | `Ctrl+Shift+M` |
| Word counter | `Ctrl+Shift+Y` |
| Formatting toolbar | `Ctrl+Shift+L` |

### Editing and formatting

| Action | Shortcut |
| --- | --- |
| Bold | `Ctrl+B` |
| Italic | `Ctrl+I` |
| Underline | `Ctrl+U` |
| Strikethrough | `Ctrl+Shift+X` |
| Inline code | `Ctrl+E` |
| Link | `Ctrl+Shift+U` |
| Heading 1 / 2 / 3 | `Ctrl+Alt+1` / `2` / `3` |
| Numbered list | `Ctrl+Shift+7` |
| Bulleted list | `Ctrl+Shift+8` |
| Quote | `Ctrl+Shift+9` |
| Paste without formatting | `Ctrl+Shift+V` |
| Undo / Redo | `Ctrl+Z` / `Ctrl+Shift+Z` or `Ctrl+Y` |

In the editor, type `/` for slash commands, `:` for emoji, or Markdown markers at the start of a line (`# `, `- `, `1. `, `[] `, `> `). In Markdown mode, `Tab` indents and `Esc` then `Tab` moves focus out of the textarea.

## Tech stack

- **React 19 + Vite 7** single-page app with a lazy-loaded editor and on-demand export chunks.
- **Tailwind CSS v4** for styling, with a zinc palette and custom prose styles for the editor.
- **Zustand 5** with `persist` middleware, validated by Zod schemas on rehydration.
- **IndexedDB** via `idb` for pages, snapshots, and preferences, with debounced writes, legacy `localStorage` migration, unload fallback, and `BroadcastChannel` multi-tab sync.
- **TipTap 3** (ProseMirror) for rich-text editing, tables, task lists, code blocks, images, and Markdown serialization.
- **marked + DOMPurify** for sanitized Markdown previews and HTML exports; **Turndown + GFM plugin** for pasted HTML.
- **html-to-image + jsPDF** for JPG/PDF exports, **JSZip** for full-library export, and **canvas-confetti** for goal celebrations.
- **Lucide** icons and Google Fonts (IBM Plex Sans, Lora, Cousine).
- **Optional backend**: Cloudflare Pages + Pages Functions (`functions/api/[[path]].js`) + D1 (SQLite), GitHub OAuth, same-origin API and static asset hosting.
- **Offline**: a service worker (`public/sw.js`) with a Vite build plugin that versions the cache per deploy.
- **Tests**: Vitest with jsdom, fake-indexeddb, and an in-memory D1 adapter backed by `node:sqlite` for API routes.

See [`docs/stack-comparison.md`](docs/stack-comparison.md) for the stack decisions taken from the blank.page study.

## Project structure

```text
.
├─ docs/                        # screenshots and stack notes
├─ functions/api/[[path]].js    # Cloudflare Pages Function catch-all for /api/*
├─ public/                      # icons, web manifest, _redirects, sw.js
├─ shared/libraryMerge.js       # per-page merge shared by client and worker
├─ src/
│  ├─ components/               # shell, sidebar, dialogs, panels, account
│  │  └─ editor/                # TipTap/Markdown editors, toolbars, extensions, dialogs
│  ├─ lib/                      # storage, markdown, images, sync, search, commands, history
│  ├─ store/useStore.js         # Zustand store, Zod validation, persistence config
│  ├─ App.jsx / main.jsx        # app entry, lazy editor boundary, service worker registration
│  └─ index.css                 # Tailwind v4 and editor/prose styles
├─ worker/                      # API handler, D1 migrations, worker tests
├─ index.html
├─ vite.config.js
├─ wrangler.toml
└─ package.json
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite dev server at `http://localhost:5173` (proxies `/api` to port `8787`). |
| `npm run build` | Build the production app to `dist/` and stamp a fresh service worker cache id. |
| `npm run preview` | Serve the production build locally (the offline service worker is active). |
| `npm run lint` | Run ESLint over the repository. |
| `npm test` | Run the Vitest suite once. |
| `npm run pages:dev` | Serve `dist/` with Wrangler Pages Dev (Functions + local D1) on port `8787`. |
| `npm run pages:db:local` | Apply D1 migrations to the local Wrangler database. |
| `npm run pages:deploy:db` | Apply D1 migrations to the remote database. |
| `npm run pages:deploy` | Build and deploy `dist/` to the Cloudflare Pages project `padly`. |

## Optional cloud sync and sharing

The backend lives in `worker/` (shared fetch handler) and `functions/api/[[path]].js` (Pages Function catch-all). It uses Cloudflare's free Pages + Functions + D1 plan and needs no separate server or e-mail service.

- **Cloudflare Pages** hosts `dist/` at `https://padly.pages.dev` and rewrites `/s/*` to the SPA shell via `public/_redirects`.
- **Pages Functions** route all `/api/*` requests to the same handler tested in `worker/test/`.
- **D1** stores users, sessions, pages/tombstones, and public shares.
- **GitHub OAuth** provides sign-in.

Pages stay in IndexedDB. When signed in, the app pushes its library and merges the server response per page: newest `modifiedAt`/`updatedAt` wins, deletions use tombstones, and pages newer locally are kept. Images remain embedded in page content (no R2 bucket is required), so very large image-heavy libraries may hit the sync limits: 16 MB per request, 4M characters per page content, 500 title characters, 5,000 pages, and 20,000 tombstones.

### Deploy your own

1. Create a GitHub OAuth App with homepage `https://padly.pages.dev` and authorization callback URL `https://padly.pages.dev/api/auth/github/callback` (replace with your custom domain if you use one).
2. Create the D1 database and copy the returned `database_id` into `wrangler.toml`:

   ```bash
   npx wrangler d1 create blank-editor
   ```

3. Apply the migration to the remote database:

   ```bash
   npm run pages:deploy:db
   ```

4. Create the Cloudflare Pages project (once). The project name `padly` produces the `https://padly.pages.dev` address:

   ```bash
   npx wrangler pages project create padly --production-branch main
   ```

5. Store the GitHub OAuth credentials as Pages secrets before the first deploy:

   ```bash
   npx wrangler pages secret put GITHUB_CLIENT_ID --project-name padly
   npx wrangler pages secret put GITHUB_CLIENT_SECRET --project-name padly
   ```

6. Build and deploy:

   ```bash
   npm run pages:deploy
   ```

7. Open `https://padly.pages.dev`, go to **Account**, and sign in with GitHub.

If you are migrating from the earlier `workers.dev` deployment, the D1 database (`blank-editor`) stays the same and keeps its data. Update the GitHub OAuth callback URL to the Pages domain and optionally delete the old Worker with `npx wrangler delete blank-editor`. Local browser data is tied to the origin, so sync or export notes from the old URL first.

Optional variables in `wrangler.toml`: `APP_URL` (canonical origin for OAuth redirects behind a custom domain), `OAUTH_REDIRECT_URI`, `ALLOWED_ORIGINS`, and `COOKIE_SECURE` (`auto` by default).

### Local development with the API

1. Copy `.dev.vars.example` to `.dev.vars` and fill in your GitHub OAuth credentials. For local sign-in, add `http://localhost:8787/api/auth/github/callback` (Pages dev) and/or `http://localhost:5173/api/auth/github/callback` (Vite dev proxying `/api`) to the OAuth App.
2. Apply the local D1 migration:

   ```bash
   npm run pages:db:local
   ```

3. Build and start Pages dev on port `8787`:

   ```bash
   npm run build
   npm run pages:dev
   ```

   Open `http://localhost:8787` to use the built app with the API. Alternatively, run `npm run dev` in another terminal and open `http://localhost:5173` (Vite proxies `/api` to port `8787`).

### API surface

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Health check. |
| `GET /api/me` | Current cloud session and account user. |
| `GET /api/auth/github` | Start GitHub OAuth sign-in. |
| `GET /api/auth/github/callback` | GitHub OAuth callback. |
| `POST /api/auth/logout` | Clear the session. |
| `POST /api/sync` | Push the local library and merge the server response. |
| `GET/POST/DELETE /api/shares/:pageId` | Read, publish or update, or unpublish a page share. |
| `GET /api/share/:slug` | Public read-only share payload. |

## Data and privacy

- Pages, preferences, and version snapshots are stored locally in the browser (IndexedDB database `blank-editor`, with `localStorage` as a fallback). Existing `localStorage` data migrates automatically on first load.
- No app data leaves your device unless you deploy and sign in to the optional cloud backend. Then your pages and tombstones are stored in your own Cloudflare D1 database, and published pages are readable by anyone with the link until you unpublish them or delete the page.
- Images are embedded in page content and stay part of the page data; nothing is uploaded to an image host.
- Google Fonts are the only third-party request made by the app shell; the service worker caches them for offline use.
- Use **Account → Export pages** to download all pages as a Markdown `.zip` archive for backup or migration.

## Testing

```bash
npm test
npm run lint
npm run build
```

The Vitest suite covers the Zustand store and page actions, IndexedDB persistence and `localStorage` fallback, markdown rendering/sanitization, page history and per-page undo, image offsets/toolbar/editor math, page search, slash commands, command palette filtering, editor preferences, cloud sync merges, and the worker API routes (including OAuth callback, sync merge/tombstones, user isolation, and public share CRUD against SQLite via `node:sqlite`).

## FAQ and troubleshooting

**Does Padly work offline?** Yes. After the first online load of a production build, the service worker serves the cached app shell and assets offline. The Vite dev server does not register the service worker; use `npm run build && npm run preview` (or the deployed site) to test offline behavior.

**Where are my pages stored?** In IndexedDB on this device/browser. Clearing site data removes them, so export pages from Account before clearing browser storage or switching origins.

**Why does Account say cloud sync is unavailable?** The Pages API is not running or not configured. Padly stays fully usable in local-first mode; start `npm run pages:dev` or deploy the backend to enable sync and share links.

**GitHub sign-in redirects with an error locally.** Make sure the callback URL registered in the GitHub OAuth App exactly matches the origin you are using (`http://localhost:8787/api/auth/github/callback` for Pages dev, or `http://localhost:5173/api/auth/github/callback` for Vite dev).

**Why does sync fail for a large library?** Images are embedded in page content. The API accepts up to 16 MB per request and 4M characters per page; trim very large image-heavy notes or split them into smaller pages.

**Can I host the app without Cloudflare?** Yes. `dist/` is a static site and can be served by any static host. Cloud sync and public share links require the Pages Functions + D1 backend (or an adaptation of the `worker/` handler).

**What happens if two tabs are open?** Changes are persisted with debounced writes and broadcast to other open tabs, which merge pages per id using the newest `updatedAt`/`modifiedAt`. Signed-in tabs also sync through the cloud backend.

**Dark mode flashes light on an old browser profile.** The saved theme is applied by an inline script in `index.html` before the app mounts; the very first visit on a fresh profile uses the system preference.

## License

MIT
