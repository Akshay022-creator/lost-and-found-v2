import { z } from 'zod';
import {
  BLOCKS, CATEGORIES, CLAIM_STATUSES, ITEM_STATUSES, ITEM_TYPES,
  ROLES, SORT_OPTIONS,
} from './constants.js';

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const phoneSchema = z
  .string()
  .trim()
  .max(20)
  .refine((v) => v === '' || /^[0-9+\-\s()]{6,20}$/.test(v), 'Invalid phone number');

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(80),
  email: z.string().trim().toLowerCase().email('Invalid email'),
  password: z.string().min(8, 'Use at least 8 characters').max(72),
  dept: z.string().trim().min(2).max(60).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email'),
  password: z.string().min(1).max(72),
});

export const publicUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: z.enum(ROLES),
  dept: z.string(),
  createdAt: z.string(),
});

export const authResponseSchema = z.object({
  user: publicUserSchema,
  token: z.string(),
});

export const itemInputSchema = z.object({
  type: z.enum(ITEM_TYPES),
  category: z.enum(CATEGORIES),
  title: z.string().trim().min(3, 'Title is too short').max(120),
  description: z.string().trim().min(10, 'Describe it in a bit more detail').max(2000),
  block: z.enum(BLOCKS),
  location: z.string().trim().min(2).max(120),
  occurredOn: isoDateSchema,
  contactEmail: z.string().trim().toLowerCase().email('Invalid email'),
  contactPhone: phoneSchema.optional(),
  isUrgent: z.boolean().default(false),
  photoUrls: z
    .array(
      z
        .string()
        .url()
        // Only http(s): a data: or javascript: URI here would be stored and
        // rendered back to every visitor.
        .refine((u) => /^https?:\/\//i.test(u), 'Photo links must be http or https'),
    )
    .max(3)
    .default([]),
});

export const itemSchema = itemInputSchema.extend({
  id: z.string(),
  status: z.enum(ITEM_STATUSES),
  reportedBy: z.string(),
  reportedByName: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  /** False until the viewer is entitled to see contact details. */
  contactVisible: z.boolean().default(false),
});

export const itemQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(120).optional(),
  block: z.enum(BLOCKS).optional(),
  category: z.enum(CATEGORIES).optional(),
  type: z.enum(ITEM_TYPES).optional(),
  status: z.enum(ITEM_STATUSES).optional(),
  urgent: z.coerce.boolean().optional(),
  sort: z.enum(SORT_OPTIONS).default('newest'),
});

export const itemListSchema = z.object({
  items: z.array(itemSchema),
  total: z.number().int(),
  page: z.number().int(),
  limit: z.number().int(),
  pages: z.number().int(),
});

export const statusUpdateSchema = z.object({
  status: z.enum(ITEM_STATUSES),
});

export const claimInputSchema = z.object({
  itemId: z.string().min(1),
  proof: z.string().trim().min(15, 'Describe the proof in at least 15 characters').max(1000),
  contactPhone: phoneSchema.optional(),
});

export const claimSchema = z.object({
  id: z.string(),
  itemId: z.string(),
  userId: z.string(),
  userName: z.string(),
  proof: z.string(),
  contactPhone: z.string(),
  status: z.enum(CLAIM_STATUSES),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
  itemTitle: z.string().optional(),
});

export const claimListSchema = z.object({ claims: z.array(claimSchema) });

export const matchSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  block: z.string(),
  type: z.enum(ITEM_TYPES),
  status: z.enum(ITEM_STATUSES),
  occurredOn: z.string(),
  description: z.string(),
  /** 0..1 weighted score across title, category, block and date proximity. */
  score: z.number(),
  confidence: z.number().int(),
  photoUrl: z.string().nullable(),
});

export const matchListSchema = z.object({ matches: z.array(matchSchema) });

export const verifySchema = z.object({
  valid: z.boolean(),
  code: z.string().optional(),
  itemTitle: z.string().optional(),
  block: z.string().optional(),
  handedOverAt: z.string().optional(),
  slipNumber: z.string().optional(),
});

export const handoverSchema = z.object({
  slipNumber: z.string(),
  handoverCode: z.string(),
  item: itemSchema,
  claimant: z.object({ id: z.string(), name: z.string(), email: z.string() }),
  approvedBy: z.object({ id: z.string(), name: z.string() }).nullable(),
  approvedAt: z.string().nullable(),
});

export const uploadTokenRequestSchema = z.object({
  filename: z.string().min(1).max(200),
  size: z.number().int().min(1).max(5 * 1024 * 1024),
  contentType: z.string().regex(/^image\/(png|jpe?g|webp)$/, 'Images only'),
});

export const deviceTokenSchema = z.object({
  token: z.string().min(10).max(4096),
  platform: z.enum(['android', 'ios']).default('android'),
});

export const adminStatsSchema = z.object({
  items: z.object({
    total: z.number(), open: z.number(), claimPending: z.number(), returned: z.number(), withdrawn: z.number(),
  }),
  claims: z.object({ pending: z.number(), approved: z.number(), rejected: z.number() }),
  users: z.number(),
  byCategory: z.array(z.object({ category: z.string(), count: z.number() })),
  byBlock: z.array(z.object({ block: z.string(), count: z.number() })),
  medianDaysToReturn: z.number().nullable(),
});

export const notificationSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  body: z.string(),
  link: z.string().nullable(),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});

export type PublicUser = z.infer<typeof publicUserSchema>;
export type AuthResponse = z.infer<typeof authResponseSchema>;
export type ItemInput = z.infer<typeof itemInputSchema>;
export type Item = z.infer<typeof itemSchema>;
export type ItemQuery = z.infer<typeof itemQuerySchema>;
export type ItemList = z.infer<typeof itemListSchema>;
export type ClaimInput = z.infer<typeof claimInputSchema>;
export type Claim = z.infer<typeof claimSchema>;
export type Handover = z.infer<typeof handoverSchema>;
export type Match = z.infer<typeof matchSchema>;
export type MatchList = z.infer<typeof matchListSchema>;
export type VerifyResult = z.infer<typeof verifySchema>;
export type AdminStats = z.infer<typeof adminStatsSchema>;
export type Notification = z.infer<typeof notificationSchema>;
