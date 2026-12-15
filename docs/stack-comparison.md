# Stack comparison: blank.page vs Blank Editor

Study of blank.page's public bundles (build `7c0c86c`, Dec 2026) compared with the
local-first stack of Blank Editor (this repository). The goal was to port what is
better on their side, and adopt anything better than both where it fits a
no-backend app.

| Layer | Before (this repo) | blank.page | Decision |
| --- | --- | --- | --- |
| App framework | React 19 + Vite 7 SPA | Remix (SSR + route loaders/actions) + Vite | Keep SPA: the app has no server or SEO routes. Adopt route-style code splitting instead (lazy editor + on-demand exports). |
| Editor | TipTap 3 (ProseMirror) | Custom `CakeEditor` on `contenteditable` | Keep TipTap: more features, accessible extensions, ProseMirror history. |
| Global state | Zustand 5 + `persist` | TanStack Query + Zod + custom stores | Keep Zustand (no server cache). Port **Zod** to validate persisted pages/migrations. |
| Persistence | `localStorage` (entire library, snapshots and base64 images) | IndexedDB `EventSync` + lightweight `localStorage` prefs | Port **IndexedDB** with `idb`, coalesced writes, legacy migration and `localStorage` fallback. |
| Multi-tab sync | None | `BroadcastChannel` per user | Port **BroadcastChannel** tab sync with debounced writes and no write loops. |
| Markdown to HTML | Boot a hidden TipTap `Editor` per preview/HTML export | `marked` | Port **marked + DOMPurify** (faster, no editor boot, sanitized HTML). DOMPurify is an addition beyond both. |
| Sync backend | None | REST operations + SSE + IndexedDB | Added an optional local-first sync backend on **Cloudflare Pages + Pages Functions + D1** (free plan, no card): GitHub OAuth, per-page last-write-wins merge with `modifiedAt` and tombstones, debounced push/pull. Local-only remains the default. |
| Auth / billing / sharing | None | OTP e-mail, Stripe, public links, profiles | Added **GitHub OAuth** sessions (HttpOnly cookies, hashed tokens) and public read-only share links (`/s/:slug`) with update/unpublish; billing and e-mail OTP remain out of scope. |
| AI / dictation | None | OpenRouter/Claude, Deepgram | Out of scope (requires API keys and a server proxy). |
| Validation | Hand-written normalization | Zod schemas | Ported **Zod 4** (`PageSchema`) for persisted page validation. |
| Toasts/menus/dialogs | Custom components with a shared Escape stack and modal focus trap | Radix UI / Sonner style primitives | Deferred: Escape layering and modal focus/restore are handled by `escapeStack.js` and `useModalFocus.js`; revisit Radix if a full menu a11y audit requires it. |
| Bundle shape | One ~1.3 MB chunk | Split by route/feature | Lazy `Editor` route + dynamic imports for jsPDF, html-to-image, JSZip, canvas-confetti. Entry is ~485 kB (150 kB gzip), TipTap chunks load on demand. |

## Beyond both projects

- **DOMPurify** sanitizes rendered Markdown (raw HTML with event handlers is stripped).
- **`idb`** (typed Promise wrapper) instead of a hand-rolled IndexedDB helper.
- **Vite code splitting** with a lazy editor boundary and on-demand export libraries.
- **Write coalescing + flush on `pagehide`** in the IndexedDB adapter, with an automatic
  localStorage fallback when IndexedDB is unavailable.

## Verification

- Unit tests: `src/lib/persistStorage.test.js` (localStorage fallback),
  `src/lib/persistStorage.idb.test.js` (fake-indexeddb: legacy migration, write
  coalescing, fallback precedence, lifecycle copy, corrupt JSON, BroadcastChannel),
  `src/lib/markdown.test.js` (marked rendering + DOMPurify sanitization),
  `src/store/useStore.pages.test.js` (Zod normalization, merge preserving the tab's
  active page) and `worker/test/worker.test.js` (OAuth callback, sync merge and
  tombstones, user isolation, public share CRUD against SQLite via `node:sqlite`).
- Browser smoke checks (headless Chrome): IndexedDB payload, reload restore, legacy
  `localStorage` migration, two-tab BroadcastChannel sync, marked preview rendering,
  HTML sanitization, and bundle chunk sizes from `npm run build`.
