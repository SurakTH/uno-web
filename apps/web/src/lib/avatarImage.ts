const DATA_URL_RE = /^data:image\/(webp|jpeg|png);base64,/;

export function isCustomAvatar(val?: string | null): boolean {
  return Boolean(val && DATA_URL_RE.test(val));
}

/**
 * Center-crops and resizes a user-selected image file to 192x192 WebP (fallback JPEG)
 * so it is safe, crisp, and lightweight (~10-30KB) for Redis & Socket.IO sync.
 */
export async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    throw new Error('AVATAR_INVALID');
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('AVATAR_INVALID'));
      el.src = url;
    });

    const size = 192;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('AVATAR_INVALID');

    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - minSide) / 2;
    const sy = ((img.naturalHeight || img.height) - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > 130_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    }
    if (dataUrl.length > 135_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.65);
    }
    if (dataUrl.length > 140_000) {
      throw new Error('AVATAR_TOO_LARGE');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(url);
  }
}
