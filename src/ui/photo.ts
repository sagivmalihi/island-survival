/**
 * Turns a camera frame or a picked image into the selfie: a centred square, 256x256, as a
 * JPEG data URL. Everything happens in this tab; nothing is uploaded.
 *
 * The maths (crop and downscale steps) is pure and unit-tested; the canvas work below it is
 * checked by the e2e test.
 */

/** Side of the stored selfie, in pixels. */
export const SELFIE_SIZE = 256;
const JPEG_QUALITY = 0.85;

export type SquareCrop = { sx: number; sy: number; size: number };

/** The largest square in the middle of a `width` x `height` image. */
export function centreSquareCrop(width: number, height: number): SquareCrop {
  const w = Math.max(0, Math.floor(width));
  const h = Math.max(0, Math.floor(height));
  const size = Math.min(w, h);
  return { sx: Math.floor((w - size) / 2), sy: Math.floor((h - size) / 2), size };
}

/**
 * Sizes to draw through when shrinking a square of side `from` to `to`. Halving at each step
 * keeps a 4000 px photo from turning into jagged noise (one big drawImage skips pixels).
 * Always ends with `to`; a source smaller than `to` is drawn once, straight to `to`.
 */
export function downscaleSteps(from: number, to: number): number[] {
  const steps: number[] = [];
  let size = Math.floor(from);
  while (size / 2 >= to) {
    size = Math.floor(size / 2);
    if (size > to) steps.push(size);
  }
  steps.push(to);
  return steps;
}

function newCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error('2D canvas is not available');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

/**
 * Crops the middle square of `source` (`width` x `height` pixels), shrinks it to
 * SELFIE_SIZE and encodes it as JPEG. `mirror` flips it left-right, so a camera shot looks
 * exactly like the mirrored live preview the child saw.
 */
export function squareJpeg(
  source: CanvasImageSource,
  width: number,
  height: number,
  mirror: boolean,
): string {
  const crop = centreSquareCrop(width, height);
  if (crop.size === 0) throw new Error('The image is empty');
  const steps = downscaleSteps(crop.size, SELFIE_SIZE);
  const first = steps[0] ?? SELFIE_SIZE;

  let current = newCanvas(first);
  // JPEG has no transparency: a transparent PNG would turn black without this.
  current.ctx.fillStyle = '#ffffff';
  current.ctx.fillRect(0, 0, first, first);
  if (mirror) {
    current.ctx.translate(first, 0);
    current.ctx.scale(-1, 1);
  }
  current.ctx.drawImage(source, crop.sx, crop.sy, crop.size, crop.size, 0, 0, first, first);

  for (const size of steps.slice(1)) {
    const next = newCanvas(size);
    next.ctx.drawImage(current.canvas, 0, 0, current.canvas.width, current.canvas.height, 0, 0, size, size);
    current = next;
  }
  return current.canvas.toDataURL('image/jpeg', JPEG_QUALITY);
}

/** The current frame of a playing camera video, mirrored like the preview. */
export function photoFromVideo(video: HTMLVideoElement): string {
  return squareJpeg(video, video.videoWidth, video.videoHeight, true);
}

/**
 * Decodes a picked image file, upright (photos from phones and iPads carry their rotation in
 * EXIF), and makes the selfie from it. Throws if the file is not an image the browser can
 * read.
 */
export async function photoFromFile(file: Blob): Promise<string> {
  // Older Safari: no createImageBitmap(Blob) or no imageOrientation option. Then an <img>
  // is used, which applies the EXIF rotation itself (image-orientation: from-image).
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (bitmap !== null) {
    try {
      return squareJpeg(bitmap, bitmap.width, bitmap.height, false);
    } finally {
      bitmap.close();
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return squareJpeg(img, img.naturalWidth, img.naturalHeight, false);
  } finally {
    URL.revokeObjectURL(url);
  }
}
