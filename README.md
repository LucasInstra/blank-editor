# Padly

A minimalist, distraction-free writing app for the browser. No accounts or servers required: just open the site and write. Pages and preferences are saved locally in your browser. Optionally, you can deploy the included Cloudflare Pages project (`padly.pages.dev`) to add GitHub sign-in, multi-device sync and public share links on the free Pages + Functions + D1 plan.

## Features

- **First-run welcome panel**: a theme-aware Padly welcome panel overlaid on the right side of the editor on the first visit (editor stays visible behind it), with About/Updates/Terms dialogs and a **Start writing** button that closes the panel, focuses the editor and is remembered after reload
- **Distraction-free editor** with rich-text and Markdown source modes sharing one document, plus a read-only Markdown preview (`Ctrl+P`)
- **Dynamic tab identity**: the browser tab title and favicon follow the open note; an untitled page shows a blank white document icon and a titled note shows the same document with written lines
- **Pages sidebar** with create, rename, delete, pin/unpin, drag a page onto Pinned to pin it and drag pinned pages to reorder them, arrow-key navigation, and `Delete` to remove the open page
- **Page menu** (title or row "…") with Pin, Rename, Duplicate, History, Download (Markdown, HTML, plain text, JPG, PDF) and Delete
- **Share menu** in the header with Copy as Markdown, Markdown/plain text/HTML downloads, and public link controls when the optional cloud backend is connected
- **Optional cloud sync**: sign in with GitHub, sync pages automatically across devices with per-page last-write-wins merge and deletion tombstones, sync manually from Account, and keep working offline with automatic retry
- **Public share links**: publish the open page from the Share menu, copy or open `/s/:slug`, update the published copy, or unpublish it; deleting a page unpublishes its link
- **Automatic titles** derived from the first line (headings keep their text, plain lines keep the first four words)
- **Command palette and page search** with `Ctrl+K` (or `Cmd+K`) or the sidebar search icon: recent pages and quick actions when empty, instant content matches grouped into "This page" and "Other pages" (or "Pages" when the open page does not match), highlighted snippets, keyboard navigation, and `>` to run commands such as New page, Duplicate current page, Toggle theme or Markdown mode, Focus mode, Version history, Download as Markdown and Settings
- **Auto-save** to IndexedDB, with automatic and manual version snapshots
- **Offline app**: an installable PWA whose service worker caches the app shell, fonts and loaded chunks, so Padly opens, edits and saves without a network connection and still picks up new deploys when online
- **Version history panel** (`Ctrl+Shift+H`): versions grouped by day with word-count changes, on-page preview, restore, and "Save current version"
- **Appearance settings**: System, Light, and Dark themes matching blank.page's zinc palette (applied before first paint, so dark mode never flashes light); Sans, Serif, and Mono typography; Small, Regular, and Large text sizes; Standard, Wide and Full page width
- **Formatting toolbar** at the bottom (bold, italic, underline, strikethrough, inline code, link, H1-H3, numbered list, bulleted list, quote), slash commands (`/`) for headings, lists, checklist, quote, divider, code block and table, emoji picker (`:`), Markdown input rules, link dialog, and paste without formatting
- **Image editing, resizing, alignment and moving**: paste or drop images, click an image to open a floating toolbar above or below it (chosen from the click position and kept stable on that side while editing, flipping only when viewport space requires, and following the image while dragging) with Edit, left/center/right alignment, width controls (`-`, px input, `+`, reset) and drag handles on the image corners; drag the image horizontally to place it freely between the margins, or drag it up/down to move it to another line/block (with a blue drop indicator), or double-click for the editor with live preview, crop handles, rotate, flip, resize with aspect lock, seven presets (Original, Vivid, Warm, Cool, Mono, Sepia, Fade), and adjustments for brightness, contrast, saturation, warmth and fade. Resized or positioned images are stored in Markdown as `<img>` with width/height plus `data-align` or `data-offset`, so the editor, previews, public pages and image/PDF exports keep the layout. Edits replace the image in place as optimized WebP/JPEG, preserve alt text and save a version snapshot, with an option to remove the image; Markdown mode shows an Images thumbnail strip
- **Local account and profile**: sidebar account menu (Account, Export pages), Account modal (cloud account, storage, page count, Edit profile, Export pages, Delete all pages) and Profile modal (local avatar and name)
- **Word counter** with selection count, Words/Characters switch, reading time, and per-page word or character goals with a progress bar and confetti
- **Focus mode** (`Ctrl+.`) and full screen (`Ctrl+Shift+F`); on screens 1280px or wider the header fades while you type and returns when you reach the top edge or focus a header control
- **Import and export**: drag-and-drop `.md`/`.txt` files to import; Share menu exports Markdown, plain text and HTML; the page menu (title or sidebar row "…") adds JPG and PDF downloads; Account/Export pages downloads all pages as a Markdown `.zip`
- **Keyboard shortcuts panel** (`Ctrl+Shift+K`) with clickable actions

## Keyboard shortcuts

`Ctrl` is `Cmd` on macOS.

| Action | Shortcut |
| --- | --- |
| New page | `Ctrl+Shift+O` or `Ctrl+O` |
| Toggle sidebar | `Ctrl+S` |
| Preview | `Ctrl+P` |
| Share menu | `Ctrl+Shift+S` |
| Version history | `Ctrl+Shift+H` |
| Search pages and commands | `Ctrl+K` |
| Settings | `Ctrl+Shift+,` |
| Shortcuts | `Ctrl+Shift+K` |
| Focus mode | `Ctrl+.` |
| Full screen | `Ctrl+Shift+F` |
| Toggle theme | `Ctrl+Shift+E` |
| Markdown mode | `Ctrl+Shift+M` |
| Word counter | `Ctrl+Shift+Y` |
| Formatting toolbar | `Ctrl+Shift+L` |
| Strikethrough | `Ctrl+Shift+X` |
| Link | `Ctrl+Shift+U` |
| Quote | `Ctrl+Shift+9` |

## Tech stack

- React 19 + Vite 7 (lazy-loaded editor route and on-demand export chunks)
- Tailwind CSS v4
- Zustand with persist middleware, validated by Zod schemas on rehydrate
- IndexedDB via `idb` for pages, snapshots and preferences, with debounced writes, legacy `localStorage` migration and fallback; `BroadcastChannel` keeps open tabs in sync
- TipTap 3 (rich-text editing and Markdown serialization)
- marked + DOMPurify for sanitized Markdown previews and HTML exports
- Turndown + GFM plugin for pasted HTML
- html-to-image + jsPDF for image and PDF exports, JSZip for full-library export
- canvas-confetti for goal celebrations
- Lucide icons
- Optional backend: Cloudflare Pages + Pages Functions (`functions/api/[[path]].js`) + D1 (SQLite), GitHub OAuth, same-origin API and static asset hosting
- Service worker (`public/sw.js`) for offline shell, font and lazy-chunk caching
- Vitest for unit tests (API routes are tested with an in-memory D1 adapter backed by `node:sqlite`)

See [`docs/stack-comparison.md`](docs/stack-comparison.md) for the stack decisions
taken from the blank.page study.

## Getting started

Requires Node.js 20.19+.

```bash
npm install
npm run dev
```

Open the URL printed by Vite (default `http://localhost:5173`). Without the Pages API running, the app works fully offline in local-first mode and shows cloud sync as unavailable in Account.

### Build

```bash
npm run build
npm run preview
```

The production site is generated in `dist/` and can be served by any static host. The Cloudflare Pages project below also serves `dist/` itself.

### Checks

```bash
npm test
npm run lint
```

## Cloud sync (optional)

The backend lives in `worker/` (shared handler) and `functions/api/[[path]].js` (Pages Function catch-all), and uses only Cloudflare's free Pages + Functions + D1 plan (no credit card required):

- **Cloudflare Pages**: static hosting for `dist/` at `https://padly.pages.dev` and SPA fallback for `/s/*` via `public/_redirects`
- **Pages Functions**: all `/api/*` routes handled by the same fetch handler tested in `worker/test/`
- **D1**: SQLite database for users, sessions, pages/tombstones and public shares
- **GitHub OAuth**: sign-in (no e-mail service needed)

Pages stay in IndexedDB. When signed in, the app pushes its library and merges the server response per page: newest `modifiedAt`/`updatedAt` wins, deletions use tombstones, and pages newer locally are kept. Images are still embedded in the page content (no R2 bucket is required), so very large image-heavy libraries may exceed the 16 MB sync request limit. Local-only mode remains the default if the backend is not configured or is unreachable.

### Deploy to your Cloudflare account

1. Create a GitHub OAuth App with homepage `https://padly.pages.dev` and authorization callback URL `https://padly.pages.dev/api/auth/github/callback` (or your custom domain).
2. Create the D1 database (once) and copy the returned `database_id` into `wrangler.toml`:

   ```bash
   npx wrangler d1 create blank-editor
   ```

3. Apply the migration to the remote database:

   ```bash
   npm run pages:deploy:db
   ```

4. Create the Pages project (once). The project name `padly` gives the `https://padly.pages.dev` address:

   ```bash
   npx wrangler pages project create padly --production-branch main
   ```

5. Store the OAuth credentials as Pages secrets before deploying, so the first production deployment already has them:

   ```bash
   npx wrangler pages secret put GITHUB_CLIENT_ID --project-name padly
   npx wrangler pages secret put GITHUB_CLIENT_SECRET --project-name padly
   ```

6. Build and deploy:

   ```bash
   npm run pages:deploy
   ```

7. Open `https://padly.pages.dev`, go to Account and sign in with GitHub.

If you are migrating from the earlier `workers.dev` deployment, the D1 database (`blank-editor`) stays the same and keeps its data; update the GitHub OAuth callback URL to the Pages domain, and optionally delete the old Worker with `npx wrangler delete blank-editor`. Local browser data is tied to the origin, so sync/export notes from the old URL before switching.

Optional variables in `wrangler.toml`: `APP_URL` (canonical origin for OAuth redirects when behind a custom domain), `OAUTH_REDIRECT_URI`, `ALLOWED_ORIGINS` and `COOKIE_SECURE`.

### Local development

1. Copy `.dev.vars.example` to `.dev.vars` and fill in your GitHub OAuth credentials. For local sign-in, the GitHub OAuth App callback URL can be `http://localhost:5173/api/auth/github/callback` (Vite dev server proxying `/api`) or `http://localhost:8787/api/auth/github/callback` (Pages dev serving the built app).
2. Apply the local D1 migration:

   ```bash
   npm run pages:db:local
   ```

3. Start Pages dev on port `8787`:

   ```bash
   npm run build
   npm run pages:dev
   ```

   Open `http://localhost:8787` to use the built app with the API, or run `npm run dev` in another terminal and use `http://localhost:5173` (Vite proxies `/api` to port `8787`).

The API surface is small: `/api/me`, `/api/auth/github`, `/api/auth/github/callback`, `/api/auth/logout`, `/api/sync`, `/api/shares/:pageId` and the public `GET /api/share/:slug`.

## Data and privacy

Pages, preferences, and version snapshots are stored in the browser (IndexedDB `blank-editor`, with `localStorage` as fallback). Existing `localStorage` data migrates automatically on first load. No app data is sent anywhere unless you deploy and sign in to the optional cloud backend; then your pages and tombstones are stored in your own Cloudflare D1 database, and pages you publish are readable by anyone with the link until you unpublish them or delete the page. Google Fonts are the only third-party request from the app shell.

## License

MIT
