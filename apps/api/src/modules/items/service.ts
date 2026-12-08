import type { Item, ItemInput, ItemList, ItemQuery, ItemStatus, Match } from '@lf/shared';
import { getDb } from '@lf/db';
import type { SessionUser } from '../../lib/jwt.js';
import { canTransition } from '../../lib/status-machine.js';
import { maskContact } from '../../lib/mappers.js';
import { writeAudit } from '../../lib/audit.js';
import { fail } from '../../middleware/errors.js';
import {
  deleteItem, findItemRow, findMatches, getItemById, hasApprovedClaim,
  insertItem, listItems, setItemStatus, type MatchInput,
} from './repo.js';

export async function browseItems(query: ItemQuery, viewer: SessionUser | null): Promise<ItemList> {
  const result = await listItems(query);
  return {
    ...result,
    items: result.items.map((item) =>
      viewer && viewer.id === item.reportedBy ? item : maskContact(item),
    ),
  };
}

export async function readItem(id: string, viewer: SessionUser | null): Promise<Item> {
  const item = await getItemById(id);
  if (!item) throw fail.notFound('That item no longer exists');

  if (!viewer) return maskContact(item);
  if (viewer.id === item.reportedBy || viewer.role === 'admin') return item;

  // A verified claimant may see how to reach the finder.
  const entitled = await hasApprovedClaim(item.id, viewer.id);
  return entitled ? item : maskContact(item);
}

export async function reportItem(user: SessionUser, input: ItemInput): Promise<Item> {
  const item = await insertItem(user.id, input);
  await writeAudit(getDb(), {
    actorId: user.id,
    action: 'item.created',
    entityType: 'item',
    entityId: item.id,
    detail: { type: item.type, block: item.block },
  });
  return item;
}

export async function changeStatus(
  user: SessionUser,
  id: string,
  next: ItemStatus,
): Promise<Item> {
  const row = await findItemRow(id);
  if (!row) throw fail.notFound('That item no longer exists');

  const isOwner = row.reportedBy === user.id;
  if (!isOwner && user.role !== 'admin') throw fail.forbidden();

  const from = row.status as ItemStatus;
  if (!canTransition(from, next)) {
    // A client asking for an impossible transition is a 400, not a server fault.
    throw fail.validation({ status: [`An item cannot move from ${from} to ${next}`] });
  }

  const updated = await setItemStatus(id, next);
  if (!updated) throw fail.notFound('That item no longer exists');

  await writeAudit(getDb(), {
    actorId: user.id,
    action: 'item.status_changed',
    entityType: 'item',
    entityId: id,
    detail: { from: row.status, to: next },
  });
  return updated;
}

export async function removeItem(user: SessionUser, id: string): Promise<void> {
  const row = await findItemRow(id);
  if (!row) throw fail.notFound('That item no longer exists');
  if (row.reportedBy !== user.id && user.role !== 'admin') throw fail.forbidden();

  await deleteItem(id);
  await writeAudit(getDb(), {
    actorId: user.id,
    action: 'item.deleted',
    entityType: 'item',
    entityId: id,
  });
}

export async function matchesForItem(id: string): Promise<Match[]> {
  const item = await getItemById(id);
  if (!item) throw fail.notFound('That item no longer exists');
  return findMatches({
    type: item.type,
    category: item.category,
    block: item.block,
    title: item.title,
    occurredOn: item.occurredOn,
    excludeId: item.id,
  });
}

export function matchesForDraft(input: MatchInput): Promise<Match[]> {
  return findMatches(input);
}
