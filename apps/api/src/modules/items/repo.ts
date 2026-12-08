import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { getDb, itemPhotos, items, users } from '@lf/db';
import type { Item, ItemInput, ItemList, ItemQuery, ItemStatus } from '@lf/shared';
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
