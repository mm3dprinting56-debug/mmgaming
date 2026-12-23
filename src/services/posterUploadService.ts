/**
 * Validates and optimizes Admin-uploaded poster images into compact, persistent
 * Data URLs so uploaded posters survive page refreshes, work across tabs,
 * and never rely on temporary blob: preview URLs.
 */

export const ALLOWED_POSTER_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;

export const MAX_POSTER_FILE_BYTES = 10 * 1024 * 1024; // 10 MB upload limit
const MAX_OUTPUT_WIDTH = 1280;
const MAX_OUTPUT_HEIGHT = 720;
const TARGET_DATA_URL_MAX_CHARS = 320_000; // ~240 KB binary equivalent

export interface PosterFileValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePosterFileMeta(file: {
  name: string;
  type: string;
  size: number;
}): PosterFileValidationResult {
  const mime = (file.type || '').toLowerCase();
  const hasAllowedMime = (ALLOWED_POSTER_MIME_TYPES as readonly string[]).includes(mime);
  const hasAllowedExt = /\.(jpe?g|png|webp|avif)$/i.test(file.name || '');

  if (!hasAllowedMime && !hasAllowedExt) {
    return {
      valid: false,
      error: 'Unsupported image format. Please upload a JPG, PNG, WebP, or AVIF image.',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: 'The selected image file is empty. Please choose a valid image.',
    };
  }

  if (file.size > MAX_POSTER_FILE_BYTES) {
    return {
      valid: false,
      error: 'Image file is too large (max 10 MB). Please choose a smaller image.',
    };
  }

  return { valid: true };
}

export function isPersistablePosterPath(path: string): boolean {
  const trimmed = (path || '').trim();
  if (!trimmed) return false;
  // Never allow temporary object URLs or broken javascript: URLs
  if (trimmed.startsWith('blob:') || trimmed.startsWith('javascript:')) {
    return false;
  }
  return (
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

export type ProcessPosterResult =
  | { ok: true; dataUrl: string; width: number; height: number; byteEstimate: number }
  | { ok: false; error: string };

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file as a valid image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        reject(new Error('The uploaded file is not a valid displayable image.'));
      }
    };
    img.onerror = () =>
      reject(new Error('Could not decode the uploaded image. It may be corrupted or unsupported.'));
    img.src = src;
  });
}

/**
 * Validates, decodes, resizes (preserving aspect ratio), and compresses an uploaded
 * poster File into a compact persistent Data URL ready for storage.
 */
export async function processUploadedPosterFile(file: File): Promise<ProcessPosterResult> {
  const metaCheck = validatePosterFileMeta({
    name: file.name,
    type: file.type,
    size: file.size,
  });
  if (!metaCheck.valid) {
    return { ok: false, error: metaCheck.error || 'Invalid image file.' };
  }

  try {
    const rawDataUrl = await readFileAsDataUrl(file);
    const img = await loadImageElement(rawDataUrl);

    // Calculate target dimensions preserving native aspect ratio (never upscale)
    const scale = Math.min(
      1,
      MAX_OUTPUT_WIDTH / img.naturalWidth,
      MAX_OUTPUT_HEIGHT / img.naturalHeight
    );
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    // Fast path: already small & within dimensions -> keep original quality directly
    if (scale === 1 && rawDataUrl.length <= TARGET_DATA_URL_MAX_CHARS) {
      return {
        ok: true,
        dataUrl: rawDataUrl,
        width: img.naturalWidth,
        height: img.naturalHeight,
        byteEstimate: Math.round((rawDataUrl.length * 3) / 4),
      };
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, error: 'Browser canvas is unavailable for image optimization.' };
    }

    // Fill dark backdrop before drawing in case PNG has transparent pixels
    ctx.fillStyle = '#120822';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Encode compactly as JPEG, stepping down quality gently only if still large
    let quality = 0.85;
    let output = canvas.toDataURL('image/jpeg', quality);
    while (output.length > TARGET_DATA_URL_MAX_CHARS && quality > 0.55) {
      quality = Number((quality - 0.1).toFixed(2));
      output = canvas.toDataURL('image/jpeg', quality);
    }

    if (!isPersistablePosterPath(output)) {
      return { ok: false, error: 'Image encoding failed. Please try another file.' };
    }

    return {
      ok: true,
      dataUrl: output,
      width: targetW,
      height: targetH,
      byteEstimate: Math.round((output.length * 3) / 4),
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Failed to process the uploaded poster image.',
    };
  }
}
