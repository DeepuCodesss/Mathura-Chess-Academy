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
- Set `ORGANISER_PASSWORD` in the server environment. It is not bundled into frontend assets. The organiser session cookie is HTTP-only and expires after eight hours.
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
npm run build:public
npm audit
```

Tests create temporary databases and synthetic tournament data. They do not submit external forms, send messages, or make payments. Node may print an experimental warning for `node:sqlite`.

## Owner details still needed for the current January event

The seeded `january-practice` record retains its existing slug, ₹100 player fee, date, categories and enquiry registration mode. Add verified venue/directions, category age boundaries, eligibility cutoff, registration deadline, confirmed rules/prizes/time control, authorised registration method and organiser contact details when known. Its existing registration mode is not changed automatically. The ₹2,500 monthly coaching tuition remains separate.

Live access to the external provider sites was not validated during implementation. The importer has URL safety checks, documented provider adapters, synthetic HTML/CSV/XLSX parsing tests, and an offline spreadsheet flow; organisers should validate a permitted own-event source from the panel before relying on automatic refresh.
