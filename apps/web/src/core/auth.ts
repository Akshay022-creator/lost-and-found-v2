import type { PublicUser } from '@lf/shared';
import { api } from './api.js';

let currentUser: PublicUser | null = null;
const listeners = new Set<(user: PublicUser | null) => void>();

export function getUser(): PublicUser | null {
  return currentUser;
}

export function onAuthChange(fn: (user: PublicUser | null) => void): void {
  listeners.add(fn);
}

function setUser(user: PublicUser | null): void {
  currentUser = user;
  for (const fn of listeners) fn(user);
}

export async function loadSession(): Promise<PublicUser | null> {
  const { user } = await api.me();
  setUser(user);
  return user;
}

export async function login(email: string, password: string): Promise<PublicUser> {
  const { user } = await api.login({ email, password });
  setUser(user);
  return user;
}

export async function register(input: {
  name: string;
  email: string;
  password: string;
  dept?: string;
}): Promise<PublicUser> {
  const { user } = await api.register(input);
  setUser(user);
  return user;
}

export async function logout(): Promise<void> {
  await api.logout();
  setUser(null);
}
