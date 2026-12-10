/**
 * Photo storage with two backends.
 *
 *  - Netlify Blobs when running on Netlify (the deployed site)
 *  - the local filesystem otherwise, so `npm run local` works with no cloud
 *
 * The rest of the API never knows which one is in use.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { getStore } from '@netlify/blobs';

const STORE_NAME = 'item-photos';
const KEY_PATTERN = /^[a-f0-9-]{36}\.(webp|jpg|jpeg|png)$/;

const ON_NETLIFY = Boolean(process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY);
const LOCAL_DIR = resolve(process.cwd(), '.uploads');

export function isStorageKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}

export function storageMode(): 'netlify-blobs' | 'filesystem' {
  return ON_NETLIFY ? 'netlify-blobs' : 'filesystem';
}

function store() {
  return getStore({ name: STORE_NAME, consistency: 'strong' });
}

export async function putImage(key: string, data: Buffer, contentType: string): Promise<void> {
  if (ON_NETLIFY) {
    const arrayBuffer = data.buffer.slice(
      data.byteOffset,
      data.byteOffset + data.byteLength,
    ) as ArrayBuffer;
    await store().set(key, arrayBuffer, { metadata: { contentType } });
    return;
  }

  const target = join(LOCAL_DIR, key);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
  await writeFile(`${target}.type`, contentType, 'utf8');
}

export async function getImage(
  key: string,
): Promise<{ data: ArrayBuffer; contentType: string } | null> {
  if (ON_NETLIFY) {
    const result = await store().getWithMetadata(key, { type: 'arrayBuffer' });
    if (!result) return null;
    const contentType = (result.metadata?.contentType as string) || 'application/octet-stream';
    return { data: result.data as ArrayBuffer, contentType };
  }

  try {
    const buffer = await readFile(join(LOCAL_DIR, key));
    let contentType = 'image/webp';
    try {
      contentType = (await readFile(join(LOCAL_DIR, `${key}.type`), 'utf8')).trim();
    } catch {
      /* fall back to the default */
    }
    const data = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    ) as ArrayBuffer;
    return { data, contentType };
  } catch {
    return null;
  }
}
