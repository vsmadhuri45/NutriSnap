import { Platform } from 'react-native';

/**
 * Web only: browsers hand over the original file (often 3-10 MB, sometimes
 * PNG or HEIC), and the picker's quality option is ignored. Redraw it as a
 * JPEG no wider or taller than 1568 px, the size the vision model uses
 * anyway, so uploads are small and always JPEG.
 * Returns null on phones (the native picker already compresses) or if the
 * browser can't decode the image.
 */
export async function webJpeg(uri: string): Promise<{ base64: string; mediaType: 'image/jpeg' } | null> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  try {
    const img = new Image();
    img.src = uri;
    await img.decode();
    const scale = Math.min(1, 1568 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    return { base64: dataUrl.slice(dataUrl.indexOf(',') + 1), mediaType: 'image/jpeg' };
  } catch {
    return null;
  }
}
