import type { ItemStatus } from '@lf/shared';

/**
 * The single place item lifecycle is defined. Nothing else may change a status.
 * Open -> Claim Pending -> Returned is the happy path; Withdrawn is the exit.
 */
const ALLOWED: Record<ItemStatus, readonly ItemStatus[]> = {
  Open: ['Claim Pending', 'Withdrawn'],
  'Claim Pending': ['Returned', 'Open', 'Withdrawn'],
  Returned: [],
  Withdrawn: ['Open'],
};

export function canTransition(from: ItemStatus, to: ItemStatus): boolean {
  return ALLOWED[from].includes(to);
}

export function assertTransition(from: ItemStatus, to: ItemStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal status transition: ${from} -> ${to}`);
  }
}

export function isTerminal(status: ItemStatus): boolean {
  return status === 'Returned';
}
