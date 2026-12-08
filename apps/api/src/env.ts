function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const env = {
  get databaseUrl(): string {
    return required('DATABASE_URL');
  },
  get jwtSecret(): string {
    return required('JWT_SECRET');
  },
  get blobToken(): string {
    return process.env.BLOB_READ_WRITE_TOKEN ?? '';
  },
  get appOrigin(): string {
    return process.env.APP_ORIGIN ?? 'http://localhost:5173';
  },
  get fcmKey(): string {
    return process.env.FCM_SERVER_KEY ?? '';
  },
  get isProduction(): boolean {
    return process.env.NODE_ENV === 'production';
  },
};

/** Called at cold start. Fails loudly rather than silently using a default secret. */
export function assertBootEnv(): void {
  const missing: string[] = [];
  if (!process.env.DATABASE_URL) missing.push('DATABASE_URL');
  if (!process.env.JWT_SECRET) missing.push('JWT_SECRET');
  if (missing.length > 0) {
    throw new Error(
      `Refusing to start: missing ${missing.join(', ')}. See .env.example.`,
    );
  }
}
