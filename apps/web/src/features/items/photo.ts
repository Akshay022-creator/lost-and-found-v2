import { upload } from '@vercel/blob/client';

const MAX_INPUT_BYTES = 5 * 1024 * 1024;
const MAX_EDGE = 1600;

/**
 * Re-encodes through a canvas: shrinks the file and strips EXIF (including GPS)
 * as a side effect.
 */
export async function compressImage(file: File): Promise<File> {
  if (file.size > MAX_INPUT_BYTES) throw new Error('Photo must be under 5 MB.');

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process the image.');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.8));
  if (!blob) throw new Error('Could not compress the image.');

  const name = file.name.replace(/\.[^.]+$/, '') || 'photo';
  return new File([blob], `${name}.webp`, { type: 'image/webp' });
}

export async function uploadPhoto(file: File): Promise<string> {
  const compressed = await compressImage(file);
  const result = await upload(`items/${Date.now()}-${compressed.name}`, compressed, {
    access: 'public',
    handleUploadUrl: '/api/uploads/token',
  });
  return result.url;
}
