# Cloud sync and sharing (optional)

Padly works completely without a backend. This guide covers the included Cloudflare Pages setup for GitHub sign-in, multi-device sync, and public share links.

The backend lives in `worker/` and `functions/api/[[path]].js`, using Cloudflare's free Pages + Functions + D1 plan:

- **Cloudflare Pages** hosts `dist/` at `https://padly.pages.dev` and rewrites `/s/*` to the SPA shell via `public/_redirects`.
- **Pages Functions** handle every `/api/*` request with the same fetch handler tested in `worker/test/`.
- **D1** stores users, sessions, pages/tombstones, and public shares.
- **GitHub OAuth** provides sign-in.

Pages stay in IndexedDB. When signed in, the app pushes its library and merges the server response per page: the newest `modifiedAt`/`updatedAt` wins, deletions use tombstones, and newer local pages are kept. Sync retries automatically after going offline. Images are embedded in page content, so the API limits are 16 MB per request, 4M characters per page, 500 title characters, 5,000 pages, and 20,000 tombstones.

## Deploy your own

1. Create a GitHub OAuth App with homepage `https://padly.pages.dev` and callback URL `https://padly.pages.dev/api/auth/github/callback` (adjust for a custom domain).
2. Create the D1 database and copy the returned `database_id` into `wrangler.toml`:

   ```bash
   npx wrangler d1 create blank-editor
   ```

3. Apply the migration to the remote database:

   ```bash
   npm run pages:deploy:db
   ```

4. Create the Pages project (the name `padly` gives `https://padly.pages.dev`):

   ```bash
   npx wrangler pages project create padly --production-branch main
   ```

5. Store the OAuth credentials as Pages secrets:

   ```bash
   npx wrangler pages secret put GITHUB_CLIENT_ID --project-name padly
   npx wrangler pages secret put GITHUB_CLIENT_SECRET --project-name padly
   ```

6. Build and deploy:

   ```bash
   npm run pages:deploy
   ```

7. Open the site, go to **Account**, and sign in with GitHub.

Optional variables in `wrangler.toml`: `APP_URL`, `OAUTH_REDIRECT_URI`, `ALLOWED_ORIGINS`, and `COOKIE_SECURE`.

If you are migrating from the earlier `workers.dev` deployment, the D1 database (`blank-editor`) keeps its data; update the GitHub callback URL to the Pages domain. Local browser data is tied to the origin, so export or sync notes from the old URL first.

## Local development

1. Copy `.dev.vars.example` to `.dev.vars` and fill in your GitHub OAuth credentials (`http://localhost:8787/api/auth/github/callback` for Pages dev, or `http://localhost:5173/api/auth/github/callback` for Vite dev).
2. Apply the local D1 migration:

   ```bash
   npm run pages:db:local
   ```

3. Build and start Pages dev on port `8787`:

   ```bash
   npm run build
   npm run pages:dev
   ```

Open `http://localhost:8787` to use the built app with the API. Or run `npm run dev` and open `http://localhost:5173`; Vite proxies `/api` to port `8787`.

## API surface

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

## Troubleshooting

- **Account says cloud sync is unavailable**: the Pages API is not running or configured; the app stays in local-first mode.
- **GitHub sign-in redirect error locally**: make sure the OAuth App callback URL exactly matches the origin and port you are using.
- **Sync fails for a large library**: images are embedded in pages; trim very large image-heavy notes or split them into smaller pages.
- **Testing offline**: the service worker registers only in production builds. Use `npm run build && npm run preview`, not the Vite dev server.
