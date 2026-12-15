# Padly

Live at **[padly.pages.dev](https://padly.pages.dev)**.

A minimalist, local-first writing app for the browser. Write in rich text or Markdown, add images, and let everything save on your device. Sign in with GitHub, Google, Microsoft, or an email code to sync pages across devices and publish read-only share links.

![Padly in dark mode with the command palette open](docs/screenshot-dark.png)

## What it does

- Rich text and Markdown editing of the same note, with a clean preview (`Ctrl+P`)
- Pages sidebar, pinning, search, and a command palette (`Ctrl+K`; type `>` for actions)
- Formatting toolbar, slash commands (`/`), emoji picker (`:`), and Markdown input rules
- Image paste and drop, resizing, alignment, dragging, and an in-editor image editor
- Auto-save to IndexedDB, version history, per-page undo, and offline PWA support
- Export to Markdown, text, HTML, JPG, PDF, or a zip of every page
- Optional cloud sync and public `/s/:slug` links with GitHub, Google, Microsoft, or email-code sign-in

Press `Ctrl+Shift+K` inside the app for every shortcut.

## Quick start

Requires Node.js 22+.

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Without a configured backend, Padly runs fully local-first.

## Cloud sync and sharing

The included Cloudflare Pages + D1 backend adds accounts and sharing while keeping the app usable offline:

- Sign in with GitHub, Google, or Microsoft, or request a one-time email code
- Sync pages across devices with per-page last-write-wins merge and deletion tombstones
- Publish read-only pages at `/s/:slug`, then update or unpublish them at any time

Accounts that share a verified email use the same synced library. Sign-in providers are optional and enabled individually by their environment variables; local-only mode remains the default until you configure the backend and sign in.

See [docs/cloud-setup.md](docs/cloud-setup.md) to deploy or run the backend locally.

## Data and privacy

Pages, preferences, and version history live in your browser's IndexedDB, with `localStorage` as a fallback. Nothing leaves your device unless you sign in to the cloud backend. When you do, your account identity, pages, and deletion tombstones are stored in your own Cloudflare D1 database, and published pages are readable through their link until you unpublish them or delete the page. Google Fonts is the only third-party request made by the app shell.

## Development

```bash
npm run build    # production build, including the offline service worker
npm run preview  # serve the production build
npm test         # Vitest
npm run lint     # ESLint
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the developer guide: architecture, project layout, environment variables, backend setup, and conventions.

## Stack

React 19 + Vite, TipTap 3, Zustand + Zod, Tailwind CSS v4, IndexedDB via `idb`, marked + DOMPurify, and Vitest. See [docs/stack-comparison.md](docs/stack-comparison.md) for the reasoning behind the stack.

## License

[MIT](LICENSE)
