# Blank Page

A minimalist, distraction-free writing app for the browser. No accounts, no servers, no setup: just open the site and write. Everything is saved locally in your browser.

## Features

- **Distraction-free editor** with rich-text and Markdown source modes sharing one document, plus a read-only Markdown preview (`Ctrl+P`)
- **Pages sidebar** with create, rename, delete, pin/unpin, drag to pin or reorder, optional date grouping (Today, Past week, Past month, Older), arrow-key navigation, and `Delete` to remove the open page
- **Page menu** (title or row "…") with Pin, Rename, History, Download (Markdown, HTML, plain text, JPG, PDF) and Delete
- **Automatic titles** derived from the first line (headings keep their text, plain lines keep the first four words)
- **Page search** with `Ctrl+K` (or `Cmd+K`): recent pages, instant content matches grouped into "This page" / "Other pages", highlighted snippets, and keyboard navigation
- **Auto-save** to browser local storage, with manual (`Ctrl+Shift+S`) and automatic version snapshots
- **Version history panel** (`Ctrl+Shift+H`): versions grouped by day with word-count changes, on-page preview, restore, and keep
- **Appearance settings**: System, Light, and Dark themes; Sans, Serif, and Mono typefaces; Small, Regular, and Large text sizes
- **Formatting toolbar** at the bottom, a selection bubble toolbar, slash commands (`/`) with grouped results and shortcut hints, emoji picker (`:`), Markdown input rules, a link dialog, and paste without formatting
- **Word counter** with selection count, Words/Characters switch, reading time, and per-page word or character goals with a progress bar and confetti
- **Focus mode** (`Ctrl+.`) and full screen (`Ctrl+Shift+F`); the header fades while you type and returns when you reach the top edge
- **Page width control**: Default, Wide, and Full
- **Import and export**: import or drag-and-drop `.md`/`.txt`, export Markdown, HTML, plain text, JPG, PDF, and export all pages as a Markdown `.zip`
- **Keyboard shortcuts panel** (`Ctrl+Shift+K`) with clickable actions
- **First-visit welcome card**

## Keyboard shortcuts

`Ctrl` is `Cmd` on macOS.

| Action | Shortcut |
| --- | --- |
| New page | `Ctrl+Shift+O` or `Ctrl+O` |
| Toggle sidebar | `Ctrl+S` |
| Preview | `Ctrl+P` |
| Save version | `Ctrl+Shift+S` |
| Version history | `Ctrl+Shift+H` |
| Search pages | `Ctrl+K` |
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
- Vitest for unit tests

See [`docs/stack-comparison.md`](docs/stack-comparison.md) for the stack decisions
taken from the blank.page study.

## Getting started

Requires Node.js 20.19+.

```bash
npm install
npm run dev
```

Open the URL printed by Vite (default `http://localhost:5173`).

### Build

```bash
npm run build
npm run preview
```

The production site is generated in `dist/` and can be served by any static host.

### Checks

```bash
npm test
npm run lint
```

## Data and privacy

Pages, preferences, and version snapshots are stored only in the browser (IndexedDB `blank-editor`, with `localStorage` as fallback). Existing `localStorage` data migrates automatically on first load. Nothing is sent to a server.

## License

MIT
