/**
 * Bridge to the shared package.
 *
 * The rest of the monorepo uses ESM-style `.js` import specifiers, which
 * Metro does not resolve to `.ts` files. Types are erased at build time, so
 * they are re-exported as `import type` and never parsed by the bundler.
 * Runtime values come from constants.ts, which has no imports of its own and
 * therefore resolves cleanly.
 */
export type {
  AdminStats,
  Claim,
  Handover,
  Item,
  ItemInput,
  ItemType,
  PublicUser,
} from '../../../packages/shared/src/index';

export { BLOCKS, CATEGORIES, ITEM_STATUSES, ITEM_TYPES } from '../../../packages/shared/src/constants';
