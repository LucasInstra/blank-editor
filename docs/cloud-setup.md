# Cloud sync and sharing (optional)

Padly works completely without a backend. This guide covers the included Cloudflare Pages setup for accounts, multi-device sync, and public share links.

The backend lives in `worker/` and `functions/api/[[path]].js`, using Cloudflare's free Pages + Functions + D1 plan. Sign-in methods are optional and enabled individually by their environment variables:

- **GitHub, Google, Microsoft OAuth** or a **one-time email code** (via Resend or Brevo)
- **Cloudflare Pages** hosts `dist/` at `https://padly.pages.dev` and rewrites `/s/*` to the SPA shell via `public/_redirects`
- **Pages Functions** handle every `/api/*` request with the same fetch handler tested in `worker/test/`
- **D1** stores users, auth identities, sessions, pages/tombstones, email login codes, and public shares

Pages stay in IndexedDB. When signed in, the app pushes its library and merges the server response per page: the newest `modifiedAt`/`updatedAt` wins, deletions use tombstones, and newer local pages are kept. Sync retries automatically after going offline. Identities that share a verified email resolve to the same Padly user, so GitHub, Google, Microsoft, and email sign-in keep using the same synced library. Images are embedded in page content, so the API limits are 16 MB per request, 4M characters per page, 500 title characters, 5,000 pages, and 20,000 tombstones.

## Deploy your own

1. Create D1 database (once) and copy the returned `database_id` into `wrangler.toml`:

   ```bash
   npx wrangler d1 create blank-editor
   ```

2. Create the Pages project (the name `padly` gives `https://padly.pages.dev`):

   ```bash
   npx wrangler pages project create padly --production-branch main
   ```

3. Configure one or more sign-in providers. Callback URLs use `https://padly.pages.dev` (adjust for a custom domain).

   | Provider | Where to create it | Callback URL / notes | Variables to set |
   | --- | --- | --- | --- |
   | GitHub | GitHub → Settings → Developer settings → OAuth Apps | `https://padly.pages.dev/api/auth/github/callback` | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
   | Google | Google Cloud Console → APIs & Services → Credentials → OAuth client (Web) | `https://padly.pages.dev/api/auth/google/callback` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, optional `GOOGLE_REDIRECT_URI` |
   | Microsoft | Microsoft Entra ID → App registrations; account type "Accounts in any organizational directory and personal Microsoft accounts" | `https://padly.pages.dev/api/auth/microsoft/callback` | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT` (default `common`), optional `MICROSOFT_REDIRECT_URI` |
   | Email code | Resend or Brevo account with a verified sender | No callback URL; `EMAIL_FROM` must be a verified sender | `EMAIL_FROM`, optional `EMAIL_FROM_NAME`, and `RESEND_API_KEY` or `BREVO_API_KEY` |

   Store OAuth credentials and API keys as Pages secrets before deploying, for example:

   ```bash
   npx wrangler pages secret put GITHUB_CLIENT_ID --project-name padly
   npx wrangler pages secret put GITHUB_CLIENT_SECRET --project-name padly
   npx wrangler pages secret put GOOGLE_CLIENT_ID --project-name padly
   npx wrangler pages secret put GOOGLE_CLIENT_SECRET --project-name padly
   npx wrangler pages secret put MICROSOFT_CLIENT_ID --project-name padly
   npx wrangler pages secret put MICROSOFT_CLIENT_SECRET --project-name padly
   npx wrangler pages secret put RESEND_API_KEY --project-name padly
   ```

   Secret values must be string values (the OAuth client secrets and API keys). Non-secret values such as `EMAIL_FROM`, `EMAIL_FROM_NAME`, and `MICROSOFT_TENANT` can be stored as secrets too or added under `[vars]` in `wrangler.toml`.

4. Apply the D1 migrations to the remote database:

   ```bash
   npm run pages:deploy:db
   ```

5. Build and deploy:

   ```bash
   npm run pages:deploy
   ```

6. Open the site, go to **Account**, and choose one of the enabled sign-in methods.

Optional variables in `wrangler.toml`: `APP_URL` (canonical origin for OAuth redirects behind a custom domain), `OAUTH_REDIRECT_URI`, `GOOGLE_REDIRECT_URI`, `MICROSOFT_REDIRECT_URI`, `ALLOWED_ORIGINS`, and `COOKIE_SECURE` (`auto` by default).

If you are migrating from the earlier `workers.dev` deployment, the D1 database (`blank-editor`) keeps its data; update the OAuth callback URLs to the Pages domain. Local browser data is tied to the origin, so export or sync notes from the old URL first.

## Local development

1. Copy `.dev.vars.example` to `.dev.vars` and fill in the providers you want to use. Local callback URLs are `http://localhost:8787/api/auth/<provider>/callback` (Pages dev) or `http://localhost:5173/api/auth/<provider>/callback` (Vite dev proxying `/api`). Email sign-in needs no callback URL, only a configured provider and verified `EMAIL_FROM` sender.
2. Apply the local D1 migrations:

   ```bash
   npm run pages:db:local
   ```

3. Build and start Pages dev on port `8787`:

   ```bash
   npm run build
   npm run pages:dev
   ```

Open `http://localhost:8787` to use the built app with the API. Or run `npm run dev` and open `http://localhost:5173`; Vite proxies `/api` to port `8787`.

Email login codes are 6 digits, expire after 10 minutes, allow 5 verification attempts, and are sent through Resend or Brevo; local testing uses the configured provider rather than a console fallback.

## API surface

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Health check. |
| `GET /api/me` | Current cloud session, account user, and enabled auth methods. |
| `GET /api/auth/github` | Start GitHub OAuth sign-in. |
| `GET /api/auth/github/callback` | GitHub OAuth callback. |
| `GET /api/auth/google` | Start Google OAuth sign-in. |
| `GET /api/auth/google/callback` | Google OAuth callback. |
| `GET /api/auth/microsoft` | Start Microsoft OAuth sign-in. |
| `GET /api/auth/microsoft/callback` | Microsoft OAuth callback. |
| `POST /api/auth/email/request` | Request a one-time email sign-in code. |
| `POST /api/auth/email/verify` | Verify the email code and create a session. |
| `POST /api/auth/logout` | Clear the session. |
| `POST /api/sync` | Push the local library and merge the server response. |
| `GET/POST/DELETE /api/shares/:pageId` | Read, publish or update, or unpublish a page share. |
| `GET /api/share/:slug` | Public read-only share payload. |

## Troubleshooting

- **Account says cloud sync is unavailable**: the Pages API is not running or configured; the app stays in local-first mode.
- **Some sign-in buttons are missing**: a provider only appears when its environment variables are configured. `/api/me` reports the enabled methods.
- **OAuth redirect error locally**: make sure the callback URL registered with the provider exactly matches the origin and port you are using.
- **Email code not arriving**: check that `EMAIL_FROM` is a verified sender for Resend/Brevo, the API key is stored as a Pages secret, and you are within the provider's rate limits.
- **Sync fails for a large library**: images are embedded in pages; trim very large image-heavy notes or split them into smaller pages.
- **Testing offline**: the service worker registers only in production builds. Use `npm run build && npm run preview`, not the Vite dev server.
