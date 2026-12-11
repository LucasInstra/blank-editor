# Blank Page

A minimalist, distraction-free writing app for the browser. No accounts, no servers, no setup: just open the site and write. Everything is saved locally in your browser.

## Features

- **Distraction-free editor** with rich-text and Markdown source modes sharing one document
- **Multiple pages** in a sidebar: create, rename, delete, and switch between documents
- **Page search** with `Ctrl+K` (or `Cmd+K`), including recent pages and quick "New page"
- **Auto-save** to browser local storage
- **Versions**: manual snapshots (`Ctrl+S`) and automatic saves you can restore
- **Appearance settings**: System, Light, and Dark themes; Sans, Mono, and Serif typefaces; Small, Regular, and Large text sizes
- **Formatting tools**: fixed and bubble toolbars, slash commands on empty lines, Markdown shortcuts, and paste without formatting
- **Focus mode** (`Ctrl+.`) and full screen (`Ctrl+Shift+F`)
- **Page width control**: Default, Wide, and Full
- **Word counter** with selection count, plus a spellcheck toggle
- **Import and export**: import `.md`/`.txt`, export Markdown, HTML, plain text, JPG, and PDF
- **Keyboard shortcuts** reference in Settings (`Ctrl+Shift+K`)

## Tech stack

- React 19 + Vite 7
- Tailwind CSS v4
- Zustand with persist middleware
- TipTap 3 (rich-text editing and Markdown serialization)
- Turndown + GFM plugin for pasted HTML
- html-to-image + jsPDF for image and PDF exports
- Lucide icons
- Vitest for unit tests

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

Pages, preferences, and version snapshots are stored only in the browser's local storage. Nothing is sent to a server.

## License

MIT
