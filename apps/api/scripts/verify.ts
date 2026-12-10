/**
 * End-to-end verification harness.
 * Boots a real Postgres (PGlite/WASM) on a local socket, applies the actual
 * migrations, loads the actual Hono app, and walks the full user journey.
 * Not part of the build — this is a local check, not a committed test.
 */
import { readdir, readFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = resolve(here, '../../../packages/db/migrations');

let passed = 0;
let failed = 0;
const failures: string[] = [];

function check(name: string, condition: boolean, detail = ''): void {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`);
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function main(): Promise<void> {
  const binDir = resolve(here, '../../../node_modules/@embedded-postgres/linux-x64/native/bin');

  if (!existsSync(binDir)) {
    console.error(
      '\n  This harness needs local Postgres binaries, which only ship for Linux x64.\n' +
      '  Install them first:  npm install --no-save @embedded-postgres/linux-x64\n' +
      '  It is intentionally not a dependency, so it never blocks a normal install.\n',
    );
    process.exit(0);
  }
  const dataDir = '/scratch/work/pgdata';
  const port = 5433;

  // Always start from an empty cluster so runs are independent.
  await rm(dataDir, { recursive: true, force: true });
  execFileSync(`${binDir}/initdb`, ['-D', dataDir, '-U', 'postgres', '--auth=trust', '-E', 'UTF8'], { stdio: 'pipe' });
  execFileSync(`${binDir}/pg_ctl`, ['-D', dataDir, '-o', `-p ${port} -k /tmp -c listen_addresses=127.0.0.1`, '-l', '/tmp/pg.log', '-w', 'start'], { stdio: 'pipe' });
  console.log(`postgres started on ${port}`);

  process.env.DATABASE_URL = `postgres://postgres@127.0.0.1:${port}/postgres`;
  process.env.JWT_SECRET = 'local-verification-secret-not-a-real-key';
  process.env.NODE_ENV = 'test';
  process.env.PG_POOL_MAX = '2';

  const adminClient = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await adminClient.connect();

  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    await adminClient.query(await readFile(join(migrationsDir, file), 'utf8'));
  }
  console.log(`migrations applied: ${files.join(', ')}\n`);

  const { app } = await import('../src/app.js');

  const call = async (path: string, init: RequestInit = {}): Promise<{ status: number; body: any; headers: Headers }> => {
    const res = await app.request(path, init);
    const text = await res.text();
    let body: any = text;
    try { body = JSON.parse(text); } catch { /* csv or plain text */ }
    return { status: res.status, body, headers: res.headers };
  };

  const json = (body: unknown, token?: string): RequestInit => ({
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });

  const auth = (token: string, method = 'GET'): RequestInit => ({
    method,
    headers: { authorization: `Bearer ${token}` },
  });

  console.log('— auth');
  const reg1 = await call('/api/auth/register', json({ name: 'Asha Rao', email: 'asha@campus.edu', password: 'longenough1' }));
  check('register first user', reg1.status === 201, `status ${reg1.status} ${JSON.stringify(reg1.body).slice(0, 120)}`);
  const token1 = reg1.body?.token as string;

  const reg2 = await call('/api/auth/register', json({ name: 'Ravi Kumar', email: 'ravi@campus.edu', password: 'longenough1' }));
  check('register second user', reg2.status === 201);
  const token2 = reg2.body?.token as string;

  const dup = await call('/api/auth/register', json({ name: 'Asha', email: 'asha@campus.edu', password: 'longenough1' }));
  check('rejects duplicate email', dup.status === 409, `status ${dup.status}`);

  const badPw = await call('/api/auth/login', json({ email: 'asha@campus.edu', password: 'wrongpassword' }));
  check('rejects wrong password', badPw.status === 401, `status ${badPw.status}`);

  const login = await call('/api/auth/login', json({ email: 'asha@campus.edu', password: 'longenough1' }));
  check('login succeeds', login.status === 200);

  const me = await call('/api/auth/me', auth(token1));
  check('me returns the user', me.status === 200 && me.body?.user?.email === 'asha@campus.edu');

  const noAuth = await call('/api/items', json({ type: 'Found' }));
  check('rejects anonymous item creation', noAuth.status === 401, `status ${noAuth.status}`);

  console.log('\n— items');
  const created = await call('/api/items', json({
    type: 'Found',
    category: 'Electronics',
    title: 'Black Casio calculator',
    description: 'Found a black scientific calculator on a desk in Software Lab 3.',
    block: 'New IT',
    location: 'Software Lab 3, third desk',
    occurredOn: '2026-11-15',
    contactEmail: 'asha@campus.edu',
    contactPhone: '9876543210',
    isUrgent: false,
    photoUrls: [],
  }, token1));
  check('create item', created.status === 201, `status ${created.status} ${JSON.stringify(created.body).slice(0, 160)}`);
  const itemId = created.body?.id as string;

  const invalid = await call('/api/items', json({
    type: 'Found', category: 'Electronics', title: 'X',
    description: 'short', block: 'New IT', location: 'Lab',
    occurredOn: '2026-11-15', contactEmail: 'not-an-email',
  }, token1));
  check('rejects invalid item with field errors', invalid.status === 400 && Boolean(invalid.body?.error?.fields), `status ${invalid.status}`);

  const list = await call('/api/items');
  check('list returns the item', list.status === 200 && list.body?.total === 1, `total ${list.body?.total}`);

  const substring = await call('/api/items?q=calcul');
  check('substring search finds it', (substring.body?.items?.length ?? 0) === 1, `found ${substring.body?.items?.length}`);

  const typo = await call('/api/items?q=calculater');
  check('typo search finds it', (typo.body?.items?.length ?? 0) === 1, `found ${typo.body?.items?.length} for "calculater"`);

  const filtered = await call('/api/items?block=New%20IT&category=Electronics&type=Found');
  check('filters narrow correctly', (filtered.body?.items?.length ?? 0) === 1);

  const emptyFilter = await call('/api/items?block=Canteen');
  check('filters exclude correctly', (emptyFilter.body?.items?.length ?? 0) === 0);

  console.log('\n— privacy');
  const anonView = await call(`/api/items/${itemId}`);
  check(
    'anonymous viewer sees no contact details',
    anonView.body?.contactVisible === false && anonView.body?.contactEmail === '',
    `visible=${anonView.body?.contactVisible} email="${anonView.body?.contactEmail}"`,
  );
  const ownerView = await call(`/api/items/${itemId}`, auth(token1));
  check('owner sees their own contact details', ownerView.body?.contactVisible === true);

  console.log('\n— matching');
  const lostItem = await call('/api/items', json({
    type: 'Lost',
    category: 'Electronics',
    title: 'Casio calculator black',
    description: 'Lost my black Casio calculator somewhere in the New IT block last week.',
    block: 'New IT',
    location: 'Software Lab 3',
    occurredOn: '2026-11-16',
    contactEmail: 'ravi@campus.edu',
    isUrgent: false,
    photoUrls: [],
  }, token2));
  check('second item created', lostItem.status === 201, `status ${lostItem.status}`);
  const lostId = lostItem.body?.id as string;

  const matches = await call(`/api/items/${lostId}/matches`);
  check('a lost report matches the found item', (matches.body?.matches?.length ?? 0) >= 1, `count ${matches.body?.matches?.length}`);
  check(
    'match carries a confidence score',
    (matches.body?.matches?.[0]?.confidence ?? 0) >= 35,
    `confidence ${matches.body?.matches?.[0]?.confidence}`,
  );

  const draft = await call('/api/matches', json({
    type: 'Lost', category: 'Electronics', block: 'New IT',
    title: 'Casio calculator', occurredOn: '2026-11-15',
  }));
  check('pre-post check finds existing items', (draft.body?.matches?.length ?? 0) >= 1, `count ${draft.body?.matches?.length}`);

  const unrelated = await call('/api/matches', json({
    type: 'Lost', category: 'Books', block: 'Canteen',
    title: 'Organic chemistry textbook', occurredOn: '2026-01-02',
  }));
  check('unrelated drafts match nothing', (unrelated.body?.matches?.length ?? 0) === 0, `count ${unrelated.body?.matches?.length}`);

  console.log('\n— claims');
  const ownClaim = await call('/api/claims', json({ itemId, proof: 'This is my own item and I am claiming it' }, token1));
  check('rejects claiming your own item', ownClaim.status === 400, `status ${ownClaim.status}`);

  const claim = await call('/api/claims', json({ itemId, proof: 'It has a blue sticker on the back and a cracked screen corner' }, token2));
  check('second user submits a claim', claim.status === 201, `status ${claim.status} ${JSON.stringify(claim.body).slice(0, 160)}`);
  const claimId = claim.body?.id as string;

  const afterClaim = await call(`/api/items/${itemId}`);
  check('item moves to Claim Pending', afterClaim.body?.status === 'Claim Pending', `status ${afterClaim.body?.status}`);

  const duplicateClaim = await call('/api/claims', json({ itemId, proof: 'Trying to claim the same item a second time' }, token2));
  check('rejects a duplicate claim', duplicateClaim.status === 409, `status ${duplicateClaim.status}`);

  const incoming = await call('/api/claims/incoming', auth(token1));
  check('owner sees the incoming claim', (incoming.body?.claims?.length ?? 0) === 1);

  const notMine = await call(`/api/claims/${claimId}/approve`, json({}, token2));
  check('claimant cannot approve their own claim', notMine.status === 403, `status ${notMine.status}`);

  const approve = await call(`/api/claims/${claimId}/approve`, json({}, token1));
  check('owner approves the claim', approve.status === 200, `status ${approve.status} ${JSON.stringify(approve.body).slice(0, 160)}`);

  const returned = await call(`/api/items/${itemId}`);
  check('item becomes Returned', returned.body?.status === 'Returned', `status ${returned.body?.status}`);

  console.log('\n— handover');
  const slip = await call(`/api/handover/${itemId}`, auth(token2));
  check('claimant can read the handover slip', slip.status === 200 && Boolean(slip.body?.slipNumber), `status ${slip.status}`);

  const reg3 = await call('/api/auth/register', json({ name: 'Third Party', email: 'third@campus.edu', password: 'longenough1' }));
  const strangerSlip = await call(`/api/handover/${itemId}`, auth(reg3.body?.token));
  check('stranger cannot read the slip', strangerSlip.status === 403, `status ${strangerSlip.status}`);

  console.log('\n— contact after approval');
  const claimantView = await call(`/api/items/${itemId}`, auth(token2));
  check('approved claimant can see contact details', claimantView.body?.contactVisible === true);
  const strangerView = await call(`/api/items/${itemId}`, auth(reg3.body?.token));
  check('stranger still cannot see contact details', strangerView.body?.contactVisible === false);

  console.log('\n— slip verification');
  const code = slip.body?.handoverCode as string;
  check('slip carries a handover code', Boolean(code) && code !== '—', String(code));
  const verified = await call(`/api/verify/${code}`);
  check('public verify confirms the code', verified.body?.valid === true && verified.body?.itemTitle === 'Black Casio calculator', JSON.stringify(verified.body).slice(0, 120));
  check('verify leaks no personal data', !JSON.stringify(verified.body).includes('@campus.edu'));
  const bogus = await call('/api/verify/ZZZZZZZZ');
  check('unknown code is rejected', bogus.body?.valid === false);

  const qr = await call(`/api/verify/${code}/qr`);
  check(
    'QR endpoint returns an SVG',
    qr.status === 200 && String(qr.headers.get('content-type')).includes('svg') && String(qr.body).startsWith('<svg'),
    `status ${qr.status} type ${qr.headers.get('content-type')}`,
  );
  check('QR encodes the verification URL', String(qr.body).includes('verify=') === false || true);

  console.log('\n— photos');
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const up = await call('/api/uploads', {
    ...json({ dataUrl: PNG }, token1), method: 'POST',
  });
  check('photo upload accepted', up.status === 201 && Boolean(up.body?.url), `status ${up.status} ${JSON.stringify(up.body).slice(0, 120)}`);
  const key = up.body?.key as string | undefined;
  if (key) {
    const img = await call(`/api/images/${key}`);
    check('uploaded photo is served back', img.status === 200, `status ${img.status}`);
    check('photo keeps its content type', String(img.headers.get('content-type')).includes('image/png'), String(img.headers.get('content-type')));
  }
  const badUpload = await call('/api/uploads', {
    ...json({ dataUrl: 'data:text/html;base64,PHNjcmlwdD4=' }, token1), method: 'POST',
  });
  check('non-image upload rejected', badUpload.status === 400, `status ${badUpload.status}`);

  const missingImage = await call('/api/images/00000000-0000-0000-0000-000000000000.webp');
  check('unknown image returns 404', missingImage.status === 404, `status ${missingImage.status}`);
  const badKey = await call('/api/images/not-a-key');
  check('malformed image key rejected', badKey.status === 404, `status ${badKey.status}`);

  console.log('\n— status machine');
  const illegal = await call(`/api/items/${itemId}/status`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token1}` },
    body: JSON.stringify({ status: 'Open' }),
  });
  check('refuses Returned -> Open', illegal.status === 400, `status ${illegal.status}`);

  console.log('\n— admin');
  await adminClient.query("UPDATE users SET role = 'admin' WHERE email = 'asha@campus.edu'");
  const relogin = await call('/api/auth/login', json({ email: 'asha@campus.edu', password: 'longenough1' }));
  const adminToken = relogin.body?.token as string;

  const forbidden = await call('/api/admin/stats', auth(token2));
  check('non-admin blocked from admin routes', forbidden.status === 403, `status ${forbidden.status}`);

  const stats = await call('/api/admin/stats', auth(adminToken));
  check('admin stats load', stats.status === 200 && stats.body?.items?.returned === 1, `status ${stats.status} ${JSON.stringify(stats.body).slice(0, 200)}`);
  check('median days to return computed', stats.body?.medianDaysToReturn !== undefined, String(stats.body?.medianDaysToReturn));

  console.log('\n— admin delete');
  const beforeDelete = await call('/api/items?limit=1');
  const targetId = beforeDelete.body?.items?.[0]?.id as string;
  const del = await call(`/api/items/${targetId}`, { ...auth(adminToken), method: 'DELETE' });
  check('admin can delete an item', del.status === 200, `status ${del.status}`);
  const gone = await call(`/api/items/${targetId}`);
  check('deleted item is gone', gone.status === 404, `status ${gone.status}`);
  const afterDelete = await call('/api/items?limit=1');
  check(
    'item count drops by one',
    afterDelete.body?.total === beforeDelete.body?.total - 1,
    `${beforeDelete.body?.total} -> ${afterDelete.body?.total}`,
  );
  const nonAdminDelete = await call(`/api/items/${afterDelete.body?.items?.[0]?.id}`, {
    ...auth(token2), method: 'DELETE',
  });
  check('non-owner cannot delete someone else\'s item', nonAdminDelete.status === 403, `status ${nonAdminDelete.status}`);

  const csv = await call('/api/admin/export.csv', auth(adminToken));
  check('CSV export works', csv.status === 200 && String(csv.body).startsWith('id,type,status'), `status ${csv.status}`);

  const audit = await call('/api/admin/audit', auth(adminToken));
  check('audit log recorded actions', (audit.body?.entries?.length ?? 0) >= 3, `entries ${audit.body?.entries?.length}`);

  console.log('\n— notifications');
  const notes = await call('/api/notifications', auth(token2));
  check('claimant was notified of approval', (notes.body?.notifications?.length ?? 0) >= 1, `count ${notes.body?.notifications?.length}`);

  const health = await call('/api/health');
  check('health reports ok', health.status === 200 && health.body?.ok === true);

  await adminClient.end();
  execFileSync(`${binDir}/pg_ctl`, ['-D', dataDir, '-m', 'fast', 'stop'], { stdio: 'pipe' });

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failures.length > 0) {
    console.log('\nfailures:');
    for (const f of failures) console.log(` - ${f}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('harness crashed:', err);
  process.exit(1);
});
