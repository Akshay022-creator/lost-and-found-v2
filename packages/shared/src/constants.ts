export const BLOCKS = [
  'IT', 'New IT', 'Mechanical', 'Civil', 'Admin',
  'MBA', 'PU College', 'Library', 'Canteen', 'Sports',
] as const;

export const CATEGORIES = [
  'Electronics', 'Bags', 'ID/Cards', 'Keys', 'Clothing',
  'Books', 'Accessories', 'Sports', 'Other',
] as const;

export const ITEM_TYPES = ['Lost', 'Found'] as const;
export const ITEM_STATUSES = ['Open', 'Claim Pending', 'Returned', 'Withdrawn'] as const;
export const CLAIM_STATUSES = ['Pending', 'Approved', 'Rejected', 'Withdrawn'] as const;
export const ROLES = ['user', 'admin'] as const;
export const SORT_OPTIONS = ['newest', 'oldest', 'urgent'] as const;

export type Block = (typeof BLOCKS)[number];
export type Category = (typeof CATEGORIES)[number];
export type ItemType = (typeof ITEM_TYPES)[number];
export type ItemStatus = (typeof ITEM_STATUSES)[number];
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];
export type Role = (typeof ROLES)[number];
export type SortOption = (typeof SORT_OPTIONS)[number];

export const BLOCK_ICONS: Record<Block, string> = {
  IT: '💻', 'New IT': '🖥️', Mechanical: '⚙️', Civil: '🏗️', Admin: '🏛️',
  MBA: '📊', 'PU College': '🎓', Library: '📚', Canteen: '☕', Sports: '⚽',
};

export const CATEGORY_ICONS: Record<Category, string> = {
  Electronics: '📱', Bags: '🎒', 'ID/Cards': '🪪', Keys: '🔑', Clothing: '👕',
  Books: '📚', Accessories: '⌚', Sports: '⚽', Other: '📦',
};
