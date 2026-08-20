# Case Registry — Law Enforcement System.

A full rebuild of the original JavaFX desktop lab project as a proper web application:
**React (Vite) frontend + Node.js/Express REST API + SQLite database.**

## What changed from the original project

The original was a single-user JavaFX desktop app that serialized Java objects to
hardcoded files on `C:\Users\Hp\Desktop\java\...`. It only ran on one machine, had no
real authentication, and had several logic bugs. This rebuild fixes those issues and
adds the features that were missing:

| Area | Original | Rebuilt |
|---|---|---|
| Storage | Java object serialization to a hardcoded Windows path | SQLite database (portable, works anywhere) |
| Passwords | Stored and compared in plain text | Hashed with bcrypt |
| Auth | Looped through every executive on every login attempt | JWT-based session auth with role checks |
| IDs (FIR/CRX/OFF/EXE) | Generated from `list.size() + 1` — **collides and reuses IDs after any deletion** | Persistent auto-incrementing counters that never repeat |
| Officers | `assignedCases` field existed but was **never used anywhere** | Officers can be assigned to cases, see their caseload, and update case status |
| Reports/FIR | No status, no officer, no way to search or track | Full case lifecycle: Pending → Under Investigation → Resolved → Closed, with a timeline of notes |
| Editing/Deleting | Not possible for any record | Full edit/delete for officers, criminals, and cases (executive-only) |
| Duplicate detection | Only checked in-memory equality right before writing | Enforced with unique constraints on CNIC at the database level |
| Citizen access | Report filing was just another screen inside the same desktop app | Public, no-login web pages to file a report and track its status by Case ID + CNIC |
| Client | JavaFX desktop UI, Windows-only | Responsive React web app, runs in any browser |

## Project structure

```
server/                Express + SQLite REST API (port 4000)
  services/             identityProvider.js — pluggable NADRA/local identity check
  routes/face.js         face descriptor storage + candidate matching
client/                 React + Vite single-page app (port 5173 in dev)
  src/services/           faceApi.js (browser face detection), imageEnhance.js
  public/models/          face-api.js model weights (~13MB, downloaded once, checked in)
```

## Running it locally

### 1. Backend

```bash
cd server
npm install
npm start
```

This starts the API on `http://localhost:4000` and creates `server/data/les.db`
automatically on first run, seeded with:
- A default executive login — **CNIC `00000-0000000-0`, password `Admin@123`**
- A starter catalog of common crime types

### 2. Frontend

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`. In development, Vite proxies `/api/*` requests to the
backend on port 4000 (see `client/vite.config.js`).

To build the frontend for production: `npm run build` (outputs to `client/dist`).
Serve those static files with any web server, and point `VITE`'s API base at your
deployed backend.

## Roles

- **Public (no login):** file a report (`/file-report`), track a case by Case ID +
  CNIC (`/track-case`).
- **Officer:** logs in, sees all cases (or filters to "My cases"), updates the status
  of cases assigned to them, adds progress notes.
- **Executive:** everything an officer can do, plus: add/edit/suspend/remove officers,
  add/edit/delete criminal records, assign officers to cases, manage other executive
  accounts, run AI face searches (`/ai-tools`), and review the system-wide
  Activity Log (`/audit-log`).

## API overview

All endpoints are under `/api`. Protected endpoints require `Authorization: Bearer <token>`.

- `POST /api/auth/login`, `GET /api/auth/me`
- `GET/POST/PUT/DELETE /api/officers`, `POST /api/officers/:id/photo`, `GET /api/officers/export/csv`
- `GET/POST/PUT/DELETE /api/criminals` (supports `?crime=` and `?q=` search), `POST /api/criminals/:id/photo`, `GET /api/criminals/export/csv`
- `GET/POST /api/reports`, `GET /api/reports/track` (public), `GET /api/reports/:id/pdf`,
  `GET /api/reports/track/pdf` (public), `PATCH /api/reports/:id/assign`,
  `PATCH /api/reports/:id/status`, `POST/DELETE /api/reports/:id/evidence`,
  `GET /api/reports/export/csv`, `DELETE /api/reports/:id`
- `GET/POST /api/crimes`
- `GET/POST/DELETE /api/executives`
- `GET /api/dashboard` (now includes a case-aging "needs attention" block)
- `GET /api/audit` (executive-only activity trail, paginated)
- `POST /api/face/criminals/:id/descriptor`, `DELETE /api/face/criminals/:id/descriptor`,
  `POST /api/face/search` — all executive-only, all audit-logged
- `POST /api/identity/verify`, `GET /api/identity/provider` — executive-only, see
  "Pluggable identity verification" below

All list endpoints (`officers`, `criminals`, `reports`, `audit`) return
`{ data: [...], meta: { page, pageSize, total, totalPages } }` and accept
`?page=` and `?pageSize=` query params.

## Hardening & polish included

- `helmet` for standard security headers, `morgan` for request logging.
- Foreign keys use `ON DELETE SET NULL` where appropriate, so removing an officer
  who only has resolved/closed case history doesn't fail — case history is kept,
  just with the officer reference cleared.
- Consistent, human-readable error messages from a centralized error handler
  (duplicate CNIC, invalid format, foreign-key conflicts, etc. all map to clear
  409/400 responses instead of raw stack traces).
- Crime-type fields use an autocomplete (datalist) against the existing crime
  catalog, so new entries don't fragment into near-duplicate crime names by typo.
- Fully responsive layout — tables collapse into stacked cards on mobile, the
  folder-tab navigation and header adapt to small screens.
- A dedicated 404 page, a React error boundary for unexpected UI errors, and
  automatic redirect-to-login when a session token expires.

## AI face matching — how it works, and its limits

This is the feature most likely to make or break a government sale, so it gets
its own section and it's written to be read *before* a demo, not after.

### What's actually implemented

- **Face detection & matching** (`/ai-tools`, executive-only): built on
  [`@vladmandic/face-api`](https://github.com/vladmandic/face-api) running
  entirely in the browser (SSD MobileNet detector → 68-point landmark
  alignment → 128-dimension face descriptor). No photo or video ever leaves
  the browser as raw pixels for this step — only the numeric descriptor is
  sent to the server.
- **Source input**: upload a still image, *or* upload a video and scrub to a
  frame in an in-browser `<video>` player and capture it — this covers the
  "CCTV footage" case without needing any server-side video processing.
- **Basic Enhancement**: a real, deterministic sharpen (unsharp mask) +
  contrast-stretch + smooth upscale, implemented with plain 2D canvas
  operations (`client/src/services/imageEnhance.js`). This can make a
  slightly soft or low-contrast still easier for the detector — and for a
  human reviewer — to work with.
- **Matching**: the query descriptor is compared against every criminal
  record that has a registered face (Euclidean distance in 128-d space), and
  the top candidates within a confidence threshold are returned, ranked.
  Registering a face happens automatically whenever an executive uploads a
  criminal's photo — no separate step needed.
- **Accountability**: every search and every face registration is written to
  the Activity Log with the searching officer/executive, a timestamp, and
  the result summary — this is the audit trail a real deployment would need
  to defend a match (or a non-match) later.

### What this is *not*, on purpose

- **"Basic Enhancement" is not AI deblurring.** A true deep-learning
  restoration model (GFPGAN, CodeFormer, and similar) can reconstruct detail
  that isn't visibly present in a badly blurred frame. That requires a
  GPU-backed model service, which isn't wired up here — see Roadmap below.
  The UI deliberately labels this feature "Basic Enhancement," not
  "AI Enhancement" or "Deblur," so nobody overestimates what it does.
- **Matches are candidates, never verdicts.** The UI and the API response
  both frame results as "candidates for human review," with a confidence
  score, never as a positive identification. This isn't just wording —
  it reflects the real, well-documented failure mode of face recognition:
  accuracy drops sharply on blurry, low-resolution, poorly lit, or
  off-angle source images, and false positives on real deployments have
  led to wrongful arrests elsewhere. Any product decision that turns a
  "candidate match" into an automatic action (arrest, detention, watchlist
  entry) without a human verifying additional evidence first is a serious
  misuse of this feature, not a configuration option.
- **No live/real-time CCTV stream ingestion.** Today it's upload-and-search,
  not a running camera feed with continuous matching. That's a materially
  bigger (and more surveillance-sensitive) feature — worth scoping
  deliberately with legal/policy input before building, not bolting on.

## Pluggable identity verification — the NADRA integration point

`server/services/identityProvider.js` is a small abstraction that the rest of
the app calls through (`getIdentityProvider().verifyIdentity(cnic)`) instead
of talking to any specific identity backend directly.

- **Today**, in `local` mode (the default), it only checks CNICs already
  present in this system's own database and returns a response explicitly
  labeled `mode: "local-demo"` with `verified: false` — it does not, and
  cannot, claim to verify anyone's real national identity.
- **Later**, once a government customer has a data-sharing agreement with
  NADRA (or any other national ID registry), a developer implements
  `NadraIdentityProvider.verifyIdentity()` in that same file against the
  real API contract from the agreement, and sets `IDENTITY_PROVIDER=nadra`
  plus the `NADRA_API_URL` / `NADRA_API_KEY` variables in `.env`. Nothing
  else in the codebase needs to change — every call site already goes
  through the abstraction.

This is intentionally a stub, not a fake integration — there's no way to
build a working NADRA client without their actual API spec and credentials,
and pretending otherwise would be dishonest. What's delivered is the correct
seam to drop that integration into later.

## Commercial-grade features

These were added specifically to move this from "lab project" to something a
department or agency could actually evaluate and pay for:

- **Official FIR PDF export** — every case can be downloaded as a formatted,
  letterhead-style PDF (`GET /api/reports/:id/pdf` for staff, or the public,
  CNIC-verified `GET /api/reports/track/pdf` for citizens). Real police
  paperwork workflows expect a printable, shareable document, not just a
  status label on a webpage.
- **Evidence & mugshot uploads** — criminal records support a photo, and cases
  support multiple evidence attachments (images or PDFs), each logged with who
  uploaded it and when. Handled with `multer`, served from `/uploads`, with
  file-type and size limits enforced server-side.
- **Audit trail** (`/audit-log`, executive-only) — every create, update,
  delete, assignment, status change, and file upload is recorded with actor,
  timestamp, and details. This is close to a hard requirement for any
  government/compliance buyer, and it's the kind of thing that's very
  expensive to retrofit later — worth having from day one.
- **Case aging / SLA alerts** — the dashboard surfaces any Pending or
  Under-Investigation case older than 3 days in its own "Needs Attention"
  panel, so a supervisor sees stalled cases without hunting for them.
- **CSV export** for officers, criminals, and cases — the standard "give me
  a spreadsheet" expectation for any records system being evaluated by
  non-technical stakeholders.
- **Pagination** on all list endpoints (officers, criminals, cases, audit log)
  — the original list endpoints returned every row in one response, which
  falls over once a department has thousands of records.

## Roadmap — further ideas to increase sellability

Not built in this pass, but worth planning for if you're taking this to market:

- **Multi-station / multi-tenant support.** Right now this is a single
  department. Selling to multiple police stations, or multiple agencies as a
  SaaS, needs an `organization`/`station` layer with data isolation, a
  station switcher for super-admins, and per-tenant billing.
- **Notifications.** Email or SMS when a case is assigned, when its status
  changes, or when it's been open past an SLA threshold. Needs a provider
  integration (e.g. Twilio, SendGrid) and API keys, which is why it's not
  wired in here.
- **Two-factor authentication** for executive accounts — a common ask for
  anything touching law-enforcement data.
- **Real deblurring model.** Swap "Basic Enhancement" for an actual
  GAN-based restoration model (GFPGAN/CodeFormer) behind a small Python
  microservice with GPU access, called from the face search flow before
  detection. Meaningfully improves candidate quality on genuinely blurry
  CCTV stills, at the cost of real infrastructure (GPU hosting).
- **Real NADRA integration.** The plug-in point exists
  (`server/services/identityProvider.js`); implementing it for real needs
  the actual API contract and credentials from a signed agreement with
  NADRA, which only the customer can obtain.
- **Live CCTV stream ingestion.** Today's face search is upload-and-search.
  Continuous matching against a live camera feed is a much bigger feature
  with real surveillance/legal implications and should be scoped with
  legal counsel before building, not treated as a simple extension.
- **Crime location mapping / heatmaps.** Reports already capture a free-text
  location; upgrading to lat/lng plus a map view (with a provider like
  Mapbox/Google Maps) would let executives visualize hotspots — a strong
  demo feature, but needs a mapping API key and quota to run.
- **Public transparency dashboard.** An anonymized, read-only public view of
  aggregate crime statistics (no personal data) is a differentiator some
  municipalities specifically request.
- **Subscription/licensing infrastructure** if this becomes multi-tenant SaaS
  — plans, seats, billing (e.g. Stripe), and usage limits.
- **Native mobile app** for officers in the field, built on the same API.
- **Multi-language UI.** All English right now; the app has no i18n layer
  yet. Worth adding (with RTL support for Urdu) once the feature set settles,
  so strings aren't being translated twice.

## Notes for a production deployment

- Set a strong, secret `JWT_SECRET` environment variable for the server (see `server/.env.example`).
- Put the API behind HTTPS and set proper CORS origins instead of the permissive
  default used for local development.
- Back up `server/data/les.db` and `server/uploads/` regularly, or migrate to a
  managed database (Postgres/MySQL) and object storage (S3-compatible) if you
  need concurrent multi-instance deployment.
- If you deploy the API and frontend on different origins/ports in production
  (not just in Vite's dev proxy), make sure your reverse proxy forwards both
  `/api/*` and `/uploads/*` to the backend. `/models/*` (the face-api.js
  weights) does *not* need this — it's a static asset bundled with the
  frontend build itself.
- The face recognition models live in `client/public/models/` and are
  checked into this repo (~13MB) so the app works offline out of the box.
  If you ever need to update them, re-download the matching set of files
  from the [vladmandic/face-api model directory](https://github.com/vladmandic/face-api/tree/master/model)
  — keep the detector , landmark, and recognition models on the same release
  to avoid a descriptor-dimension mismatch.

