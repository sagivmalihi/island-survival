/**
 * The front camera, for the selfie. Opened only after the child taps a button (a user
 * gesture, which iOS requires anyway), and every track is stopped as soon as the photo is
 * taken or the screen is left. Frames never leave the page.
 */

export type CameraFailure = 'unsupported' | 'denied' | 'notFound' | 'failed';

export type CameraResult = { ok: true; stream: MediaStream } | { ok: false; failure: CameraFailure };

/** Maps a getUserMedia error name to what the child is told. Pure. */
export function cameraFailureKind(errorName: string): CameraFailure {
  switch (errorName) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
      return 'notFound';
    default:
      return 'failed';
  }
}

/** True if this browser can open a camera at all (secure page, API present). */
export function canUseCamera(mediaDevices: MediaDevices | undefined): mediaDevices is MediaDevices {
  return typeof mediaDevices?.getUserMedia === 'function';
}

/** Asks for the front camera, video only. Never throws. */
export async function openFrontCamera(mediaDevices: MediaDevices | undefined): Promise<CameraResult> {
  if (!canUseCamera(mediaDevices)) return { ok: false, failure: 'unsupported' };
  try {
    const stream = await mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
    return { ok: true, stream };
  } catch (err: unknown) {
    // A DOMException; not every browser makes those `instanceof Error`.
    const name = typeof err === 'object' && err !== null && 'name' in err ? String(err.name) : '';
    return { ok: false, failure: cameraFailureKind(name) };
  }
}

/** Stops every track, which turns the camera (and its light) off. Safe to call twice. */
export function stopStream(stream: MediaStream | null): void {
  if (stream === null) return;
  for (const track of stream.getTracks()) track.stop();
}
