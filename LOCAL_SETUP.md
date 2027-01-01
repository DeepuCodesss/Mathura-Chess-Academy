# Mathura Chess Academy local tournament setup

## Requirements

- Node.js 24 or newer, which provides the built-in SQLite module used here
- npm

## Local development

Port 8443 is reserved for the unrelated Algros server. Start this app on 8444:

```powershell
$env:PORT = '8444'
$env:ORGANISER_PASSWORD = Read-Host 'Choose a local organiser password'
npm run dev -- --host 127.0.0.1 --port 8444 --strictPort
```

Open `http://127.0.0.1:8444`. The public tournament list is at `/tournaments`; the authenticated local organiser panel is at `/organiser`.

## Compiled local server

Build and run the compiled frontend with the same persistent API and database, without Vite middleware:

```powershell
npm run build
$env:PORT = '8445'
$env:ORGANISER_PASSWORD = Read-Host 'Choose a local organiser password'
npm start
```

Open `http://127.0.0.1:8445`. The server binds to `127.0.0.1` by default. Set `MATHURA_HOST` only if the machine needs a different local interface. No production service is configured or deployed.

## Data, files, backup and restore

- SQLite database: `.local/tournaments.sqlite` (WAL mode, foreign keys enabled)
- Uploaded brochures, payment QR images and private proof screenshots: `.local/uploads/`
- Set `MATHURA_DB_PATH` to choose another local SQLite file.
- Set `MATHURA_UPLOAD_DIR` to choose another private upload directory.
- Set `ORGANISER_PASSWORD` in the server environment to a unique password of at least 24 characters. It is not bundled into frontend assets. The organiser session cookie is HTTP-only and expires after eight hours; sign-in is throttled after repeated failures.
- Migrations under `server/migrations/` run once and do not overwrite existing event records. Starter data comes from `src/events.json` only for a slug that has not already been created.

Create a consistent local backup with the app stopped or running:

```powershell
npm run backup
```

The backup is written to `.local/backups/`. To restore, stop the server, copy the chosen backup over `.local/tournaments.sqlite`, remove any stale `tournaments.sqlite-wal` and `tournaments.sqlite-shm` files only after the server has stopped, then restart. Back up `.local/uploads/` alongside the database so stored file records continue to resolve.

## Tournament operations

The organiser panel can create and manage event drafts, upload a PDF brochure and a PNG/JPEG UPI QR, configure native/external/enquiry/closed registration, review entries and receipts, add offline entries, and inspect audit history. Paid native entries stay closed until the configured payee, UPI ID and decoded QR agree. Imported rosters stay in review until the organiser approves them. Payment references and proof screenshots never confirm a payment automatically.

Only import tournament data the organiser may republish. Chess-Results permits the organiser to publish their own tournament information and provides iframe/source options for other events; use a source link or permitted embed for unrelated events. Chess.com imports use its documented read-only Published-Data API. Spreadsheet imports can be done offline with organiser-provided CSV or XLSX files.

## Checks

```powershell
npm run typecheck
npm test
npm run build
$env:PUBLIC_SITE_URL = 'https://mathurachessacademy.onrender.com'
npm run build:public
Remove-Item Env:PUBLIC_SITE_URL
npm audit
```

`npm run build` and local preview builds are noindex by default. `build:public` emits the public sitemap and robots file only when `PUBLIC_SITE_URL` is an HTTPS origin. The generated page enables indexing only when opened on that exact origin, so a local Vite preview remains noindex.

Tests create temporary databases and synthetic tournament data. They do not submit external forms, send messages, or make payments. Node may print an experimental warning for `node:sqlite`.

## Owner details still needed for the current January event

The seeded `january-practice` record retains its existing slug, ₹100 player fee, 3 January 2027 date and age categories. The linked Chess-Results data reports 15+5, while the saved event has 10+0; confirm the official time control in the organiser panel before saving. Also confirm the full venue and directions, category age boundaries, eligibility cutoff, registration deadline, rules and prizes, registration cap, and organiser contact details. Source differences are surfaced for review and do not silently overwrite the event. The ₹2,500 monthly coaching tuition remains separate.

Live access to external provider sites is not part of the automated local test suite. The importer has URL safety checks, provider adapters, synthetic HTML/CSV/XLSX parsing tests, and an offline spreadsheet flow; organisers should validate a permitted own-event source from the panel before relying on automatic refresh.

## Render Free with Supabase

The server uses SQLite locally when `DATABASE_URL` is unset. When `DATABASE_URL` is set, it runs the server-side Postgres adapter and applies `server/migrations/` at startup. Keep the database URL and Supabase secret key in Render environment variables; never place them in `VITE_*` variables or frontend files.

Render Web Service settings:

- Build command: `npm ci && npm run build`
- Start command: `npm start`
- Set `MATHURA_HOST=0.0.0.0` (Render assigns `PORT` automatically).
- Set `DATABASE_URL` to the Supabase **Session pooler** connection string for this long-running Node service.
- Set `SUPABASE_URL` to the Supabase Project URL.
- Set `SUPABASE_SERVICE_ROLE_KEY` to the server-only service role/secret key.
- Set `SUPABASE_STORAGE_BUCKET=mathura-uploads`.
- Set `ORGANISER_PASSWORD` to a unique organiser-only password of at least 24 characters.
- Set `PUBLIC_SITE_URL=https://mathurachessacademy.onrender.com` and use `npm ci && npm run build:public` as the Render build command to emit the public sitemap and robots policy. Keep local and preview builds on `npm run build` so they remain noindex.
- Set Render health check path to `/api/health`; a healthy Postgres deployment returns `database: postgres`.

Create a **private** Supabase Storage bucket named `mathura-uploads`. Uploaded brochures, payment QR images and private payment proofs are stored there; proof downloads remain behind the organiser session. The bucket must stay private because the server uses the secret key to proxy files.

After deploying, verify `/api/health` reports `ok: true`, `database: postgres`, and `uploads: supabase`. Then create and edit a draft tournament, reload it, and test a registration. Test file uploads only after the private bucket and storage environment variables are configured. Render Free services sleep after inactivity and their local files are temporary, so persistent records and uploads must remain in Supabase. This free setup is suitable for preview/testing; Render documents free instances as unsuitable for production use.
