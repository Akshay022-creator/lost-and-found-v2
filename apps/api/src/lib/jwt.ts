import { SignJWT, jwtVerify } from 'jose';
import { env } from '../env.js';

export interface SessionUser {
  id: string;
  email: string;
  role: 'user' | 'admin';
  name: string;
  dept: string;
}

const ALG = 'HS256';

function secretKey(): Uint8Array {
  return new TextEncoder().encode(env.jwtSecret);
}

export async function signSession(user: SessionUser): Promise<string> {
  return new SignJWT({ ...user })
    .setProtectedHeader({ alg: ALG })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secretKey());
}

export async function verifySession(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    const { email, role, name, dept } = payload as Record<string, unknown>;
    const id = payload.sub;
    if (typeof id !== 'string' || typeof email !== 'string' || typeof name !== 'string') {
      return null;
    }
    return {
      id,
      email,
      name,
      dept: typeof dept === 'string' ? dept : 'Campus Member',
      role: role === 'admin' ? 'admin' : 'user',
    };
  } catch {
    return null;
  }
}
