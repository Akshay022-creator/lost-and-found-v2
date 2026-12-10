# Decision log

Where the implementation departs from `Lost_and_Found_v2_Plan.md`, and why.

---

### 1. `pg` instead of `@neondatabase/serverless`

The plan specified Neon's serverless driver. The implementation uses
`node-postgres` (`pg`) with Neon's **pooled** connection string instead.

Reason: claim approval needs a real interactive transaction, and the Neon HTTP
driver has no transaction support. The WebSocket driver does, but needs a
WebSocket shim in Node and adds complexity for no benefit here. Vercel's Node
runtime runs `pg` fine, and the same code works on Render or Fly if the host ever
changes. The pool is created once at module scope with `max: 3`.

Trade-off: slightly heavier cold start. Acceptable.

### 2. One Vercel project, same origin

The plan had the client and API as separate deployments. They ship as one
project: `apps/web` builds to static output, `api/[...path].ts` is the catch-all
function.

Reason: same-origin removes CORS entirely, and httpOnly cookies work without
`credentials: 'include'` juggling. It also means one URL to share on demo day.

### 3. Migration SQL is authoritative, Drizzle is for typing

`packages/db/migrations/*.sql` holds every constraint, index and CHECK. The
Drizzle schema declares columns and foreign keys for typed queries only.

Reason: Drizzle's typed API for partial unique indexes and CHECK constraints
varies between versions; hand-written SQL is unambiguous and reviewable. The
migration runner (`src/migrate.ts`) is idempotent and records applied files in a
`_migrations` table.

Do not run `drizzle-kit generate` against this schema without diffing — it does
not know about the constraints written in SQL.

### 4. Dual auth: cookie for web, bearer token for API clients

The plan said httpOnly cookies, then a native client arrived. The API accepts either:

- `lf_session` httpOnly cookie (browser)
- `Authorization: Bearer <jwt>` (non-browser clients, stored in secure device storage)

Same token, same signing, same expiry. The route handler does not know which
client called it — that was the point of keeping the API client-agnostic.

### 5. Rate limiting in the database

Vercel functions are stateless, so an in-memory counter resets on every cold
start and is useless. Failed logins are written to `login_attempts` and counted
per email over a 15-minute window. No Redis, no extra service, no cost.

### 6. Push notifications are a deliberate stub

`POST /api/devices` stores FCM tokens and `notifyUser()` writes in-app rows and
then stops at a log line.

Reason: FCM HTTP v1 requires an OAuth2 access token from a service account, not
just a server key. Wiring it before a mobile client exists would be untested
code pretending to work. When the app ships, this is the one function to fill in.

### 7. The Android client was removed

An Expo app was built against the same API and released as an APK, then
removed at the team's request. The API keeps its bearer-token path and the
`/api/devices` endpoint, so a mobile client can be added back without
touching the server.


### 8. Photos never touch the database

The v1 app stored base64 images in Postgres, which is what blew the storage
budget. Images now go browser → Blob storage directly via a short-lived token
from `POST /api/uploads/token`. Postgres stores only the URL.

The token endpoint returns 503 with a clear message when
`BLOB_READ_WRITE_TOKEN` is unset, so local development works without a Blob
account — photos are simply unavailable.

### 9. No seeded users

v1 seeded `admin@campus.edu` / `admin123` into the database. This build seeds
nothing. Register, then promote with one `UPDATE`. A known admin password in a
real database is a vulnerability, not a demo feature.

### 10. Search combines trigram similarity with ILIKE

`pg_trgm` gives typo tolerance ("airpod" → "AirPods"), but the `%` operator only
matches above a similarity threshold, so short or partial terms can miss. The
query ORs in an `ILIKE` fallback. Cheap, and it covers both cases.

---

## Known gaps

- The web notification bell is not built; the API for it is.
- No integration tests against a real database. Unit tests cover the status
  machine, password hashing and every shared schema.

---

### 11. Contact details are masked at the API, not hidden in the UI

Item responses originally carried `contactEmail` and `contactPhone` for every
viewer, which leaked every reporter's details to anyone who opened devtools.
Masking now happens in the service layer and is signalled by
`contactVisible`, so a client cannot forget to apply it.

Visible to: the reporter, admins, and a claimant whose claim was approved.

### 12. Match scoring is SQL, not a model

The score is a weighted sum of `pg_trgm` title similarity (45%), category (25%),
block (20%) and date proximity (10%). No embeddings, no inference service.

Reason: free inference tiers are credit-based and expire, which breaks the
"free and permanent" constraint. Trigram similarity plus structured fields is
enough for a campus-sized corpus and stays explainable — you can show a user
exactly why two items were paired.

### 13. Handover codes are public but carry no personal data

`GET /api/verify/:code` is unauthenticated so anyone holding a printed slip can
check it. It returns the item title, block, handover date and slip number, and
nothing else. Codes use an alphabet without 0/O/1/I/L so a slip can be read
aloud over the phone.

---

### 14. The browser demo dataset was removed

The v1 client could run without a backend: it seeded fake items and a fake
`admin@campus.edu` account into localStorage, and every write had a
localStorage fallback. That produced a confusing failure — a deleted item
appeared to come back — because the page had been showing browser data and
then re-synced from the real database.

It was also a security hole: a known admin password in the bundle meant
anyone could open the admin UI locally.

Now every read comes from the API, every write refuses to run when the server
is unreachable, and the header shows "Server unreachable" instead of
pretending to have data.
