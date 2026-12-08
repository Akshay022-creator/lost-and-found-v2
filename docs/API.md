# API reference

Base path `/api`. JSON in, JSON out. Auth is an httpOnly cookie (`lf_session`)
or `Authorization: Bearer <token>`.

## Errors

Every failure returns the same shape:

```json
{ "error": { "code": "VALIDATION_FAILED", "message": "Please check the highlighted fields", "fields": { "title": ["Title is too short"] } } }
```

Codes: `VALIDATION_FAILED` 400 · `UNAUTHORIZED` 401 · `FORBIDDEN` 403 ·
`NOT_FOUND` 404 · `CONFLICT` 409 · `RATE_LIMITED` 429 · `UNAVAILABLE` 503 ·
`INTERNAL` 500. Database errors are never passed through.

## Auth

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` | `{ name, email, password, dept? }` → `{ user, token }`, sets cookie |
| POST | `/auth/login` | `{ email, password }` → `{ user, token }`. 5 failures per 15 min |
| POST | `/auth/logout` | clears the cookie |
| GET | `/auth/me` | `{ user }` or `{ user: null }` |

## Items

| Method | Path | Notes |
|---|---|---|
| GET | `/items` | `q, block, category, type, status, urgent, page, limit (max 50), sort` |
| GET | `/items/:id` | single item |
| POST | `/items` | auth. Full item body |
| PATCH | `/items/:id/status` | owner or admin. `{ status }` |
| DELETE | `/items/:id` | owner or admin |

Status transitions are enforced in one place:

```
Open ──▶ Claim Pending ──▶ Returned
 │            │
 └──▶ Withdrawn ◀──┘        Withdrawn ──▶ Open
```

Anything else is rejected with a 400.

## Claims

| Method | Path | Notes |
|---|---|---|
| POST | `/claims` | auth. `{ itemId, proof, contactPhone? }`. Found items only, not your own, one per user per item |
| GET | `/claims/mine` | claims you submitted |
| GET | `/claims/incoming` | claims on items you reported |
| POST | `/claims/:id/approve` | item owner or admin. Approves one, rejects the rest, marks the item Returned |
| POST | `/claims/:id/reject` | owner or admin. Reopens the item if nothing else is pending |

## Uploads

| Method | Path | Notes |
|---|---|---|
| POST | `/uploads/token` | auth. Vercel Blob client-upload token. Images only, max 5 MB. 503 when unconfigured |

## Handover

| Method | Path | Notes |
|---|---|---|
| GET | `/handover/:itemId` | auth. Only the claimant, the reporter or an admin. Item must be Returned |

## Notifications

| Method | Path | Notes |
|---|---|---|
| GET | `/notifications` | auth. Latest 30 |
| POST | `/notifications/read` | auth. Marks all read |

## Devices

| Method | Path | Notes |
|---|---|---|
| POST | `/devices` | auth. `{ token, platform }` — FCM registration from the app |
| DELETE | `/devices` | auth. Removes the token on sign-out |

## Admin

All require `role = 'admin'`.

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/stats` | counts, breakdowns, median days to return |
| GET | `/admin/items` | paginated |
| GET | `/admin/claims` | latest 200 |
| GET | `/admin/users` | latest 200 |
| GET | `/admin/audit` | latest 100 audit entries |
| GET | `/admin/export.csv` | all items, formula-injection escaped |

## Health

`GET /health` → `{ ok: true, database: 'postgresql' }`, or 503 when the database
is unreachable.
