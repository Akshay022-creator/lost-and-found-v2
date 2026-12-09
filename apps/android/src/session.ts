import type { PublicUser } from './shared';

let current: PublicUser | null = null;

export function getSessionUser(): PublicUser | null {
  return current;
}

export function setSessionUser(user: PublicUser | null): void {
  current = user;
}
