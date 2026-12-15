# Padly

A minimalist, local-first writing app for the browser. Open a tab, start writing, and your words stay on your device. No account or server required. Optionally connect the included Cloudflare backend for sync and share links.

![Padly](docs/screenshot-light.png)

## What it does

- Rich text and Markdown editing of the same note, with a clean preview (`Ctrl+P`)
- Pages sidebar, pinning, search, and a command palette (`Ctrl+K`; type `>` for actions)
- Formatting toolbar, slash commands (`/`), emoji picker (`:`), and Markdown input rules
- Image paste and drop, resizing, alignment, dragging, and an in-editor image editor
- Auto-save to IndexedDB, version history, per-page undo, and offline PWA support
- Export to Markdown, text, HTML, JPG, PDF, or a zip of every page
- Optional GitHub sign-in, multi-device sync, and public `/s/:slug` share links

Press `Ctrl+Shift+K` inside the app for every shortcut.

## Quick start

Requires Node.js 20.19+.

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Without a configured backend, Padly runs fully local-first.

```bash
npm run build    # production build, including the offline service worker
npm run preview  # serve the production build
npm test         # Vitest
npm run lint     # ESLint
```

## Cloud sync (optional)

The repo includes a Cloudflare Pages + Pages Functions + D1 backend for GitHub sign-in, per-page last-write-wins sync with deletion tombstones, and public share links. It stays off unless configured, and local-only mode remains the default.

See [docs/cloud-setup.md](docs/cloud-setup.md) for deploying or running it locally.

## Data and privacy

Pages, preferences, and version history live in your browser's IndexedDB, with `localStorage` as a fallback. Nothing is sent anywhere unless you sign in to the cloud backend. Published pages are readable only through their link until you unpublish them or delete the page. Google Fonts is the only third-party request made by the app shell.

## Stack

React 19 + Vite, TipTap 3, Zustand + Zod, Tailwind CSS v4, IndexedDB via `idb`, marked + DOMPurify, and Vitest. See [docs/stack-comparison.md](docs/stack-comparison.md) for the reasoning behind the stack.

## License

MIT
