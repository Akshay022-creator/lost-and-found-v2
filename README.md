# Campus Lost & Found

Report lost items, claim found ones, verify ownership, and record the handover.
One TypeScript API, one web client, one Postgres database.

**Stack:** Neon Postgres · Hono on Netlify Functions (TypeScript) · Vanilla JS + Vite · Netlify Blobs

---

## Run it locally

Node 20+ is the only requirement — no Android SDK, no Docker, no local Postgres
needed if you point it at the same Neon database the deployed site uses.

```bash
git clone https://github.com/Akshay022-creator/lost-and-found-v2.git
cd lost-and-found-v2
npm install
cp .env.example .env      # then fill in DATABASE_URL and JWT_SECRET
npm run local
```

Open **http://localhost:3000**. That single command builds the web client and
starts the API, serving both from one port — so there is no proxy, no CORS and
no second terminal.

| What | Where |
|---|---|
| Web client | `apps/web/dist`, served by the API |
| API | same server, under `/api/*` |
| Photos | `apps/api/.uploads/`, served from `/api/images/<key>` |
| Database | whatever `DATABASE_URL` points at |

If the database is brand new, create the tables once:

```bash
npm run db:migrate
```

Port 3000 busy? `PORT=4000 npm run local`.

### Local vs Netlify

Both run the same Hono app; only the entry point differs.

| | Local | Netlify |
|---|---|---|
| Entry | `apps/api/src/dev.ts` | `netlify/functions/api.ts` |
| Client | served by the API | static CDN |
| Photos | local filesystem | Netlify Blobs |
| Database | `DATABASE_URL` from `.env` | `DATABASE_URL` from the dashboard |


---

## Repository layout

```
apps/
  api/        Hono API — one module per domain (route → service → repo)
  web/        The client — original design, vanilla JS + Vite
packages/
  shared/     zod schemas + types used by ALL clients and the server
  db/         Drizzle schema, connection pool, migrations
api/          Vercel function entry point
docs/         API reference, decision log
```

`packages/shared` is the contract. A field change there breaks compilation in the
API and the web client at once, instead of failing in production.

---

## Local setup

```bash
npm install
cp .env.example .env          # fill DATABASE_URL and JWT_SECRET

# generate a secret
openssl rand -base64 32

npm run db:migrate            # creates tables, indexes, pg_trgm
npm run dev:api               # API on :3000
npm run dev:web               # web on :5173 (proxies /api to :3000)
```

Open http://localhost:5173.

### First admin

There is no seeded admin — seeding a known password into a real database is how
projects get owned. Register normally, then promote yourself once:

```sql
UPDATE users SET role = 'admin' WHERE email = 'you@campus.edu';
```

---

## Scripts

| Command | Does |
|---|---|
| `npm run dev:api` | API with watch reload |
| `npm run dev:web` | Vite dev server |
| `npm run typecheck` | Builds shared + db, then typechecks API and web |
| `npm test` | Vitest — status machine, hashing, schemas |
| `npm run build` | Production build of shared, db and web |
| `npm run db:migrate` | Applies pending SQL migrations |
| `npm run verify:e2e` | Full stack against a real Postgres (see below) |

### End-to-end check

`npm run verify:e2e` boots a real Postgres 16 (binaries from the
`@embedded-postgres/linux-x64` npm package), applies the actual migrations,
loads the actual API and walks the whole journey: register, post, search, claim,
approve, handover, admin, export. 32 assertions.

```bash
npm i -D @embedded-postgres/linux-x64   # ~30 MB, only needed for this script
npm run verify:e2e
```

It caught a real bug on first run: an illegal status transition returned 500
instead of 400, because a domain error was escaping as an unhandled exception.

---

## Deploying

One Vercel project serves both the static client and the API from the same
origin, so sessions are httpOnly cookies with no CORS involved.

1. Push this repo to GitHub.
2. Import it into Vercel (framework preset: **Vite**, root directory: repo root).
3. Add environment variables:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string |
| `JWT_SECRET` | `openssl rand -base64 32` |
| *(nothing for photos)* | Netlify Blobs is used automatically inside Netlify Functions |
| `APP_ORIGIN` | your production URL |

4. Set the function region to the one nearest your Neon project (`sin1` if your
   database is in `ap-southeast-1`), or every query pays cross-region latency.
5. Run migrations once against the production database: `npm run db:migrate`
   locally with the production `DATABASE_URL`, or let the GitHub Action do it.

---

## Security notes

- Passwords: bcrypt, cost 10. Sessions: JWT in an httpOnly cookie (web) or a
  bearer token for API clients.
- `JWT_SECRET` is required — the API refuses to boot without it. There is no
  default fallback.
- Login is rate limited to 5 failures per email per 15 minutes, tracked in the
  database so it survives serverless cold starts.
- Every write is validated by a zod schema shared with the client.
- The web client builds DOM with `textContent` only; there is no `innerHTML`
  path, so stored data cannot become markup.
- Photos are compressed in the browser, which also strips EXIF and GPS.
- One approved claim per item is enforced by a partial unique index, not by
  application logic alone.

---

## Status

| Area | State |
|---|---|
| Shared schemas, DB schema, migrations | done |
| Auth (register, login, logout, rate limit) | done |
| Items (CRUD, filters, pagination, typo-tolerant search) | done |
| Claims (submit, competing claims, approve, reject) | done |
| Photos (compress in browser, Netlify Blobs) | done, no token needed |
| Contact masking until a claim is approved | done |
| Weighted match scoring + duplicate check | done (45/25/20/10 across title, category, block, date) |
| Handover code with public QR verification | done |
| Handover slip | done, print view |
| Demo seed (10 sample items, runs once on an empty database) | done |
| Admin dashboard, CSV export, audit log | done |
| Push notifications | registration stored; FCM delivery is a stub |
| In-app notification bell (web UI) | API done, bell not built |
| Admin role assignment | one SQL line, see below |
| Saved searches, QR entry, i18n | planned — see the ideas doc |

See `docs/DECISIONS.md` for where this build departs from the plan, and why.
