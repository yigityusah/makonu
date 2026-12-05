/** Görseli canvas üzerinden küçültüp WebP (desteklenmezse JPEG) olarak sıkıştırır. */
export const MAX_SIDE = 1400;
export const QUALITY = 0.78;

export function loadImage(src: Blob | string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = typeof src === 'string' ? src : URL.createObjectURL(src);
    img.onload = () => resolve(img);
    img.onerror = () => {
      if (typeof src !== 'string') URL.revokeObjectURL(url);
      reject(new Error('Görsel açılamadı'));
    };
    img.src = url;
  });
}

export function canvasToBlob(canvas: HTMLCanvasElement, quality = QUALITY): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b && b.type === 'image/webp') return resolve(b);
        // WebP desteklenmiyorsa JPEG
        canvas.toBlob((j) => (j ? resolve(j) : reject(new Error('Görsel kaydedilemedi'))), 'image/jpeg', quality);
      },
      'image/webp',
      quality,
    );
  });
}

export function scaleCanvas(source: HTMLCanvasElement | HTMLImageElement, maxSide = MAX_SIDE) {
  const w = 'naturalWidth' in source ? source.naturalWidth : source.width;
  const h = 'naturalHeight' in source ? source.naturalHeight : source.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff'; // şeffaf PNG ekran görüntüleri için beyaz zemin
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

export async function compressCanvas(canvas: HTMLCanvasElement) {
  return canvasToBlob(scaleCanvas(canvas));
}

export async function compressBlob(blob: Blob) {
  const img = await loadImage(blob);
  try {
    return await canvasToBlob(scaleCanvas(img));
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export function extFor(blob: Blob) {
  return blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
}
