/**
 * One-off demo seed.
 *
 * Runs during the Netlify build but exits immediately if any item already
 * exists, so it populates an empty database exactly once and never touches
 * real data afterwards.
 */
import { getPool, closePool } from './client.js';

// bcrypt hash of a random string nobody holds, so this account cannot be used.
const DESK_PASSWORD_HASH = '$2a$10$DauJi8J5.jzfvUT17TSVvODdhjAGt17taDGOikGrtNF0D/bhY7GQa';
const DESK_EMAIL = 'desk@campus.local';

interface SeedItem {
  type: 'Lost' | 'Found';
  category: string;
  title: string;
  description: string;
  block: string;
  location: string;
  daysAgo: number;
  urgent: boolean;
  phone: string;
}

const ITEMS: SeedItem[] = [
  { type: 'Found', category: 'Electronics', title: 'Apple AirPods Pro in white case', description: 'Found a white AirPods Pro case on a study desk. There is a small blue sticker on the lid and a scratch near the bottom edge.', block: 'Library', location: 'Central Library, 2nd floor study desk', daysAgo: 2, urgent: false, phone: '9876543210' },
  { type: 'Lost', category: 'ID/Cards', title: 'College ID card and exam hall ticket', description: 'Lost my college ID card along with the semester exam hall ticket somewhere between the IT Block and the canteen.', block: 'IT', location: 'IT Block corridor / canteen path', daysAgo: 1, urgent: true, phone: '9876543211' },
  { type: 'Found', category: 'Keys', title: 'Set of bike keys with blue keychain', description: 'Found a set of three keys near the canteen entrance. One ignition key, one locker key, and a small blue keychain.', block: 'Canteen', location: 'Main Canteen, near the entrance', daysAgo: 3, urgent: true, phone: '9876543212' },
  { type: 'Found', category: 'Bags', title: 'Navy blue Wildcraft backpack', description: 'A navy blue backpack was left in the workshop hall after the afternoon session. Contains drawing instruments.', block: 'Mechanical', location: 'Mechanical Block, Workshop Hall 2', daysAgo: 4, urgent: false, phone: '9876543213' },
  { type: 'Lost', category: 'Books', title: 'Calculus and Structural Analysis textbook', description: 'Hardcover textbook with handwritten sticky notes on chapter four and a few bookmarks inside. Lost in the Civil Block.', block: 'Civil', location: 'Civil Block, Room 102', daysAgo: 5, urgent: false, phone: '9876543214' },
  { type: 'Found', category: 'Electronics', title: 'Casio fx-991CW scientific calculator', description: 'Black scientific calculator left on a workstation after the afternoon lab session.', block: 'New IT', location: 'New IT Block, Software Lab 3', daysAgo: 6, urgent: false, phone: '9876543215' },
  { type: 'Found', category: 'Accessories', title: 'Casio vintage digital watch, silver', description: 'Stainless steel digital watch found on a spectator bench near the basketball court.', block: 'Sports', location: 'Sports Ground, spectator bench', daysAgo: 7, urgent: false, phone: '9876543216' },
  { type: 'Found', category: 'Other', title: 'Steel water bottle and black umbrella', description: 'Grey insulated bottle and a black foldable umbrella left near the staircase of the PU College Block.', block: 'PU College', location: 'PU College Block, ground floor lobby', daysAgo: 8, urgent: false, phone: '9876543217' },
  { type: 'Lost', category: 'Accessories', title: 'Brown leather cardholder with metro pass', description: 'Brown leather cardholder containing a bus pass and a smart card, lost while visiting the accounts section.', block: 'Admin', location: 'Admin Block, main reception', daysAgo: 9, urgent: true, phone: '9876543218' },
  { type: 'Found', category: 'Books', title: 'Principles of Marketing textbook', description: 'Management textbook left on a front row chair after the guest lecture in the MBA Block seminar hall.', block: 'MBA', location: 'MBA Block, Seminar Hall A', daysAgo: 10, urgent: false, phone: '9876543219' },
];

async function main(): Promise<void> {
  const pool = getPool();

  const { rows: countRows } = await pool.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM items',
  );
  if ((countRows[0]?.count ?? 0) > 0) {
    console.log('seed: items already present, nothing to do');
    await closePool();
    return;
  }

  await pool.query(
    `INSERT INTO users (name, email, password_hash, role, dept)
     VALUES ($1, $2, $3, 'user', 'Admin Block')
     ON CONFLICT (email) DO NOTHING`,
    ['Campus Lost & Found Desk', DESK_EMAIL, DESK_PASSWORD_HASH],
  );

  const { rows: userRows } = await pool.query<{ id: string }>(
    'SELECT id FROM users WHERE email = $1',
    [DESK_EMAIL],
  );
  const reportedBy = userRows[0]?.id;
  if (!reportedBy) throw new Error('seed: could not create the desk account');

  for (const item of ITEMS) {
    await pool.query(
      `INSERT INTO items
         (type, status, category, title, description, block, location,
          occurred_on, contact_email, contact_phone, is_urgent, reported_by)
       VALUES ($1, 'Open', $2, $3, $4, $5, $6,
               CURRENT_DATE - $7::int, $8, $9, $10, $11)`,
      [
        item.type, item.category, item.title, item.description, item.block,
        item.location, item.daysAgo, DESK_EMAIL, item.phone, item.urgent, reportedBy,
      ],
    );
  }

  console.log(`seed: inserted ${ITEMS.length} demo items`);
  await closePool();
}

main().catch(async (err) => {
  console.error('seed failed:', err instanceof Error ? err.message : err);
  await closePool().catch(() => undefined);
  // Never fail the build because seeding did not work.
  process.exit(0);
});
