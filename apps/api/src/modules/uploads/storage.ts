/**
 * Photo storage.
 *
 * Uses Netlify Blobs, which is included in the Netlify plan — no extra account
 * and no token to manage. Keys are flat (`<uuid>.webp`) so they survive being
 * used as a URL path segment.
 */
import { getStore } from '@netlify/blobs';

const STORE_NAME = 'item-photos';
const KEY_PATTERN = /^[a-f0-9-]{36}\.(webp|jpg|jpeg|png)$/;

export function isStorageKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}

function store() {
  return getStore({ name: STORE_NAME, consistency: 'strong' });
}

export async function putImage(
  key: string,
  data: Buffer,
  contentType: string,
): Promise<void> {
  // Netlify wants an ArrayBuffer, not a Node Buffer view.
  const arrayBuffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  await store().set(key, arrayBuffer, { metadata: { contentType } });
}

export async function getImage(
  key: string,
): Promise<{ data: ArrayBuffer; contentType: string } | null> {
  const result = await store().getWithMetadata(key, { type: 'arrayBuffer' });
  if (!result) return null;
  const contentType = (result.metadata?.contentType as string) || 'application/octet-stream';
  return { data: result.data as ArrayBuffer, contentType };
}
