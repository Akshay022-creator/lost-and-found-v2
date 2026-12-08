import type { Claim, Item, ItemStatus, PublicUser, Role } from '@lf/shared';
import type { claims, items, users } from '@lf/db';

type UserRow = typeof users.$inferSelect;
type ItemRow = typeof items.$inferSelect;
type ClaimRow = typeof claims.$inferSelect;

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role as Role,
    dept: row.dept,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toItem(
  row: ItemRow,
  photoUrls: string[],
  reporterName: string | null,
  contactVisible = true,
): Item {
  return {
    id: row.id,
    type: row.type as Item['type'],
    status: row.status as ItemStatus,
    category: row.category as Item['category'],
    title: row.title,
    description: row.description,
    block: row.block as Item['block'],
    location: row.location,
    occurredOn: row.occurredOn,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone ?? '',
    isUrgent: row.isUrgent,
    photoUrls,
    reportedBy: row.reportedBy,
    reportedByName: reporterName,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    contactVisible,
  };
}

/** Removes personal contact details for viewers who are not entitled to them. */
export function maskContact(item: Item): Item {
  return { ...item, contactEmail: '', contactPhone: '', contactVisible: false };
}

export function toClaim(row: ClaimRow, itemTitle?: string): Claim {
  return {
    id: row.id,
    itemId: row.itemId,
    userId: row.userId,
    userName: '',
    proof: row.proof,
    contactPhone: row.contactPhone ?? '',
    status: row.status as Claim['status'],
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    ...(itemTitle ? { itemTitle } : {}),
  };
}
