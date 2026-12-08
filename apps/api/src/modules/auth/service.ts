import { eq } from 'drizzle-orm';
import { getDb, users } from '@lf/db';
import type { PublicUser } from '@lf/shared';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { signSession, type SessionUser } from '../../lib/jwt.js';
import { toPublicUser } from '../../lib/mappers.js';
import { fail } from '../../middleware/errors.js';
import { assertLoginAllowed, recordLoginAttempt } from '../../middleware/ratelimit.js';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  dept?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

function toSession(user: PublicUser): SessionUser {
  return { id: user.id, email: user.email, role: user.role, name: user.name, dept: user.dept };
}

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const db = getDb();
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
  if (existing.length > 0) throw fail.conflict('An account with this email already exists.');

  const passwordHash = await hashPassword(input.password);
  const [row] = await db
    .insert(users)
    .values({
      name: input.name,
      email: input.email,
      passwordHash,
      dept: input.dept ?? 'Campus Member',
    })
    .returning();

  if (!row) throw new Error('User insert returned no row');
  const user = toPublicUser(row);
  return { user, token: await signSession(toSession(user)) };
}

export async function loginUser(input: LoginInput, ip: string): Promise<AuthResult> {
  const db = getDb();
  await assertLoginAllowed(db, input.email);

  const [row] = await db.select().from(users).where(eq(users.email, input.email));
  if (!row) {
    await recordLoginAttempt(db, input.email, ip, false);
    throw fail.unauthorized('Invalid email or password.');
  }

  const valid = await verifyPassword(input.password, row.passwordHash);
  await recordLoginAttempt(db, input.email, ip, valid);
  if (!valid) throw fail.unauthorized('Invalid email or password.');

  const user = toPublicUser(row);
  return { user, token: await signSession(toSession(user)) };
}

export async function getUserById(id: string): Promise<PublicUser | null> {
  const db = getDb();
  const [row] = await db.select().from(users).where(eq(users.id, id));
  return row ? toPublicUser(row) : null;
}
