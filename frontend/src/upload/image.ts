/** Côté max des images envoyées (stockées telles quelles comme « small » côté serveur). */
export const RESIZE_MAX = 1000;

export async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  if (width > height && width > max) return { width: max, height: Math.round((max / width) * height) };
  if (height > max) return { width: Math.round((max / height) * width), height: max };
  return { width, height };
}

/**
 * Redimensionne à `max` px (même type MIME que l'original, qualité 0.9).
 * createImageBitmap + OffscreenCanvas si dispo, sinon <img> + <canvas>.
 */
export async function resizeImage(file: File, max = RESIZE_MAX): Promise<File> {
  const blob = typeof createImageBitmap === 'function' && typeof OffscreenCanvas !== 'undefined'
    ? await resizeWithBitmap(file, max).catch(() => resizeWithCanvas(file, max))
    : await resizeWithCanvas(file, max);
  return new File([blob], file.name, { type: file.type });
}

async function resizeWithBitmap(file: File, max: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('OffscreenCanvas 2d indisponible');
    ctx.drawImage(bitmap, 0, 0, width, height);
    return await canvas.convertToBlob({ type: file.type, quality: 0.9 });
  } finally {
    bitmap.close();
  }
}

function resizeWithCanvas(file: File, max: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, max);
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('canvas 2d indisponible'));
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas vide'))), file.type, 0.9);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image illisible')); };
    img.src = url;
  });
}
