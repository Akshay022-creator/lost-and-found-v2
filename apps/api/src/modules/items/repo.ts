import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { claims, getDb, itemPhotos, items, users } from '@lf/db';
import type { Item, ItemInput, ItemList, ItemQuery, ItemStatus, Match } from '@lf/shared';
import { toItem } from '../../lib/mappers.js';

function buildWhere(query: ItemQuery) {
  const conditions = [];
  if (query.block) conditions.push(eq(items.block, query.block));
  if (query.category) conditions.push(eq(items.category, query.category));
  if (query.type) conditions.push(eq(items.type, query.type));
  if (query.status) conditions.push(eq(items.status, query.status));
  if (query.urgent) conditions.push(eq(items.isUrgent, true));

  if (query.q) {
    const like = `%${query.q}%`;
    conditions.push(
      or(
        ilike(items.title, like),
        ilike(items.description, like),
        sql`${items.title} % ${query.q}`,
        sql`${items.description} % ${query.q}`,
      )!,
    );
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

async function photosFor(itemIds: string[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (itemIds.length === 0) return map;
  const db = getDb();
  const rows = await db.select().from(itemPhotos).where(inArray(itemPhotos.itemId, itemIds));
  for (const row of rows) {
    const list = map.get(row.itemId) ?? [];
    list.push(row.url);
    map.set(row.itemId, list);
  }
  return map;
}

export async function listItems(query: ItemQuery): Promise<ItemList> {
  const db = getDb();
  const where = buildWhere(query);
  const offset = (query.page - 1) * query.limit;

  const orderBy =
    query.sort === 'oldest'
      ? asc(items.createdAt)
      : query.sort === 'urgent'
        ? desc(items.isUrgent)
        : desc(items.createdAt);

  const rows = await db
    .select({ item: items, reporterName: users.name })
    .from(items)
    .leftJoin(users, eq(items.reportedBy, users.id))
    .where(where)
    .orderBy(orderBy, desc(items.createdAt))
    .limit(query.limit)
    .offset(offset);

  const totalRows = await db
    .select({ value: sql<number>`count(*)::int` })
    .from(items)
    .where(where);
  const total = totalRows[0]?.value ?? 0;

  const photos = await photosFor(rows.map((r) => r.item.id));

  return {
    items: rows.map((r) => toItem(r.item, photos.get(r.item.id) ?? [], r.reporterName)),
    total,
    page: query.page,
    limit: query.limit,
    pages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

export async function getItemById(id: string): Promise<Item | null> {
  const db = getDb();
  const [row] = await db
    .select({ item: items, reporterName: users.name })
    .from(items)
    .leftJoin(users, eq(items.reportedBy, users.id))
    .where(eq(items.id, id));
  if (!row) return null;
  const photos = await photosFor([row.item.id]);
  return toItem(row.item, photos.get(row.item.id) ?? [], row.reporterName);
}

export async function insertItem(reportedBy: string, input: ItemInput): Promise<Item> {
  const db = getDb();
  const [row] = await db
    .insert(items)
    .values({
      type: input.type,
      category: input.category,
      title: input.title,
      description: input.description,
      block: input.block,
      location: input.location,
      occurredOn: input.occurredOn,
      contactEmail: input.contactEmail,
      contactPhone: input.contactPhone ?? null,
      isUrgent: input.isUrgent,
      reportedBy,
    })
    .returning();

  if (!row) throw new Error('Item insert returned no row');

  if (input.photoUrls.length > 0) {
    await db.insert(itemPhotos).values(input.photoUrls.map((url) => ({ itemId: row.id, url })));
  }

  const created = await getItemById(row.id);
  if (!created) throw new Error('Item vanished after insert');
  return created;
}

export async function setItemStatus(id: string, status: ItemStatus): Promise<Item | null> {
  const db = getDb();
  await db.update(items).set({ status, updatedAt: new Date() }).where(eq(items.id, id));
  return getItemById(id);
}

export async function deleteItem(id: string): Promise<void> {
  const db = getDb();
  await db.delete(items).where(eq(items.id, id));
}

export async function findItemRow(id: string) {
  const db = getDb();
  const [row] = await db.select().from(items).where(eq(items.id, id));
  return row ?? null;
}

export async function hasApprovedClaim(itemId: string, userId: string): Promise<boolean> {
  const db = getDb();
  const rows = await db
    .select({ id: claims.id })
    .from(claims)
    .where(and(eq(claims.itemId, itemId), eq(claims.userId, userId), eq(claims.status, 'Approved')));
  return rows.length > 0;
}

export interface MatchInput {
  type: string;
  category: string;
  block: string;
  title: string;
  occurredOn: string;
  excludeId?: string;
}

interface MatchRow extends Record<string, unknown> {
  id: string;
  title: string;
  category: string;
  block: string;
  type: string;
  status: string;
  occurred_on: string;
  description: string;
  photo_url: string | null;
  score: string;
}

/**
 * Weighted similarity: title text (45%), category (25%), block (20%),
 * date proximity within a 14-day window (10%). Pure SQL over pg_trgm.
 */
export async function findMatches(input: MatchInput): Promise<Match[]> {
  const db = getDb();
  const { rows } = await db.execute<MatchRow>(sql`
    SELECT
      i.id,
      i.title,
      i.category,
      i.block,
      i.type,
      i.status,
      to_char(i.occurred_on, 'YYYY-MM-DD') AS occurred_on,
      i.description,
      (SELECT p.url FROM item_photos p WHERE p.item_id = i.id ORDER BY p.created_at LIMIT 1) AS photo_url,
      ROUND((
        0.45 * similarity(i.title, ${input.title})
        + 0.25 * CASE WHEN i.category = ${input.category} THEN 1 ELSE 0 END
        + 0.20 * CASE WHEN i.block = ${input.block} THEN 1 ELSE 0 END
        + 0.10 * GREATEST(0, 1 - (ABS(i.occurred_on - ${input.occurredOn}::date) / 14.0))
      )::numeric, 3) AS score
    FROM items i
    WHERE i.type <> ${input.type}
      AND i.status <> 'Withdrawn'
      ${input.excludeId ? sql`AND i.id <> ${input.excludeId}` : sql``}
    ORDER BY score DESC, i.created_at DESC
    LIMIT 8
  `);

  return rows
    .map((row) => ({
      id: row.id,
      title: row.title,
      category: row.category,
      block: row.block,
      type: row.type as Match['type'],
      status: row.status as Match['status'],
      occurredOn: row.occurred_on,
      description: row.description,
      photoUrl: row.photo_url,
      score: Number(row.score),
      confidence: Math.round(Number(row.score) * 100),
    }))
    .filter((match) => match.score >= 0.35);
}
