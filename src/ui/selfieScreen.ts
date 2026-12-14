/**
 * Selfie + name. The child takes a photo with the front camera (or picks one, or plays
 * without), and types a name.
 *
 * Privacy: the camera opens only after a tap, its tracks stop as soon as the shot is taken or
 * the screen is left, and the photo goes only to `onSelfie` (local storage, in src/app).
 */
import { DEFAULT_FACE_URL, ICONS } from './art';
import { canUseCamera, openFrontCamera, stopStream } from './camera';
import type { CameraFailure } from './camera';
import { art, backButton, faceImage, h, iconButton, listeners, nextButton, setupHeader } from './dom';
import type { Screen } from './dom';
import { MAX_NAME_LENGTH } from './homeScreen';
import { photoFromFile, photoFromVideo } from './photo';
import { STRINGS } from './strings';

export type SelfieScreenOptions = {
  initialName: string;
  initialSelfie: string | null;
  /** navigator.mediaDevices (undefined on an insecure page or an old browser). */
  mediaDevices: MediaDevices | undefined;
  /**
   * A new photo was taken (a data URL), or the photo was deleted (null). Store or forget it;
   * return false if it could not be stored (the child can still play with it this time).
   */
  onSelfie: (selfie: string | null) => boolean;
  onBack: () => void;
  /** Continue. `name` is never empty (a default replaces an empty field). */
  onNext: (name: string, selfie: string | null) => void;
};

type Mode = 'idle' | 'opening' | 'live';

const FAILURE_TEXT: Record<CameraFailure, string> = {
  unsupported: STRINGS.selfie.cameraFailed,
  denied: STRINGS.selfie.cameraDenied,
  notFound: STRINGS.selfie.cameraMissing,
  failed: STRINGS.selfie.cameraFailed,
};

let fileInputCount = 0;

export function createSelfieScreen(options: SelfieScreenOptions): Screen {
  const on = listeners();
  const cameraAvailable = canUseCamera(options.mediaDevices);

  let photo = options.initialSelfie;
  let mode: Mode = 'idle';
  let stream: MediaStream | null = null;
  /** Bumped whenever a camera request becomes stale (cancel, dispose), so a late answer is dropped. */
  let request = 0;
  let disposed = false;
  /** A friendly message under the photo (one entry per line), or null. */
  let notice: string[] | null = null;
  /** Show the "pick a photo" button: no camera API, or the camera failed. */
  let offerPick = !cameraAvailable;
  /** Refused or missing: asking again on this visit would only fail again. */
  let cameraBlocked = false;

  // ---------- Elements ----------

  const img = faceImage(photo ?? DEFAULT_FACE_URL, 'photo-img', STRINGS.selfie.photoAlt);
  img.dataset.testid = 'selfie-photo';
  const video = h('video', { className: 'photo-video', testId: 'camera-video' });
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;
  // iOS Safari needs the attributes themselves to play inline without going full screen.
  video.setAttribute('playsinline', '');
  video.setAttribute('muted', '');
  const busy = h('div', { className: 'photo-busy', text: STRINGS.selfie.opening });
  const circle = h('div', { className: 'photo-circle', testId: 'photo-circle' }, img, video, busy);

  const takeButton = iconButton('pill-button primary', 'take-photo', ICONS.camera, STRINGS.selfie.takePhoto);
  const shutter = h(
    'button',
    {
      className: 'shutter-button',
      testId: 'shutter',
      attrs: { type: 'button', 'aria-label': STRINGS.selfie.shutter },
    },
    h('span', { className: 'shutter-inner' }),
  );
  const cancelButton = h('button', {
    className: 'pill-button quiet',
    testId: 'camera-cancel',
    text: STRINGS.selfie.cancel,
    attrs: { type: 'button' },
  });
  const retakeButton = iconButton('pill-button', 'retake-photo', ICONS.retake, STRINGS.selfie.retake);
  const deleteButton = iconButton('pill-button quiet', 'delete-photo', ICONS.trash, STRINGS.selfie.remove);

  fileInputCount += 1;
  const fileId = `photo-file-${String(fileInputCount)}`;
  const fileInput = h('input', {
    className: 'visually-hidden',
    testId: 'photo-file',
    attrs: { id: fileId, type: 'file', accept: 'image/*', tabindex: '-1' },
  });
  // A <label> opens the file picker natively on every browser, iOS included.
  const pickButton = h(
    'label',
    { className: 'pill-button', testId: 'pick-photo', attrs: { for: fileId } },
    art(ICONS.image),
    h('span', { className: 'button-label', text: STRINGS.selfie.pickPhoto }),
  );

  const actions = h(
    'div',
    { className: 'photo-actions' },
    takeButton,
    shutter,
    retakeButton,
    pickButton,
    deleteButton,
    cancelButton,
    fileInput,
  );
  const noticeLine = h('p', { className: 'photo-notice', testId: 'photo-notice', attrs: { role: 'status' } });
  const hint = h('p', { className: 'photo-hint', text: STRINGS.selfie.noPhotoHint });
  const privacy = h(
    'p',
    { className: 'privacy-note' },
    art(ICONS.shield),
    h('span', { text: STRINGS.selfie.privacy }),
  );
  const photoCard = h('div', { className: 'card photo-card' }, circle, actions, noticeLine, hint, privacy);

  const input = h('input', {
    className: 'name-input',
    testId: 'name-input',
    attrs: {
      id: 'player-name',
      type: 'text',
      maxlength: String(MAX_NAME_LENGTH),
      autocomplete: 'off',
      autocapitalize: 'words',
      spellcheck: 'false',
      enterkeyhint: 'next',
      placeholder: STRINGS.selfie.namePlaceholder,
    },
  });
  input.value = options.initialName;
  const next = nextButton('submit');
  const form = h(
    'form',
    { className: 'card name-card', attrs: { autocomplete: 'off', novalidate: '' } },
    h('label', { className: 'name-label', text: STRINGS.selfie.nameLabel, attrs: { for: 'player-name' } }),
    input,
    next,
  );

  const back = backButton();
  const element = h(
    'section',
    { className: 'screen setup-screen selfie-screen', attrs: { 'data-screen': 'selfie' } },
    setupHeader(STRINGS.selfie.title, back),
    h('div', { className: 'setup-body selfie-body' }, photoCard, form),
  );

  // ---------- State -> DOM ----------

  const render = (): void => {
    const hasPhoto = photo !== null;
    const idle = mode === 'idle';
    const cameraOffered = cameraAvailable && !cameraBlocked;
    circle.dataset.state = idle ? (hasPhoto ? 'photo' : 'empty') : mode;
    img.src = photo ?? DEFAULT_FACE_URL;
    takeButton.hidden = !(idle && cameraOffered && !hasPhoto);
    retakeButton.hidden = !(idle && cameraOffered && hasPhoto);
    deleteButton.hidden = !(idle && hasPhoto);
    pickButton.hidden = !(idle && offerPick);
    // With no camera to offer, picking a photo is the main way to get one.
    pickButton.classList.toggle('primary', !cameraOffered && !hasPhoto);
    shutter.hidden = mode !== 'live';
    shutter.disabled = mode !== 'live' || video.videoWidth === 0;
    cancelButton.hidden = idle;
    noticeLine.hidden = notice === null || !idle;
    noticeLine.replaceChildren(...(notice ?? []).map((line) => h('span', { text: line })));
    hint.hidden = hasPhoto || !idle || notice !== null;
  };

  const closeCamera = (): void => {
    request += 1;
    stopStream(stream);
    stream = null;
    video.srcObject = null;
    mode = 'idle';
  };

  const usePhoto = (url: string): void => {
    photo = url;
    const saved = options.onSelfie(url);
    notice = saved ? null : [STRINGS.selfie.notSaved];
  };

  const failCamera = (failure: CameraFailure): void => {
    closeCamera();
    offerPick = true;
    if (failure === 'denied' || failure === 'notFound') cameraBlocked = true;
    notice = [FAILURE_TEXT[failure], STRINGS.selfie.fallbackHint];
    render();
  };

  const openCamera = async (): Promise<void> => {
    if (mode !== 'idle') return;
    request += 1;
    const mine = request;
    mode = 'opening';
    notice = null;
    render();
    const result = await openFrontCamera(options.mediaDevices);
    if (disposed || mine !== request) {
      // The child left or cancelled while the permission prompt was up.
      if (result.ok) stopStream(result.stream);
      return;
    }
    if (!result.ok) {
      failCamera(result.failure);
      return;
    }
    stream = result.stream;
    for (const track of stream.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (mine === request && mode === 'live') failCamera('failed');
      });
    }
    video.srcObject = stream;
    mode = 'live';
    render();
    try {
      await video.play();
    } catch {
      // Autoplay of a muted inline video is allowed everywhere we care about; if it still
      // fails, the 'playing' event never comes and the shutter stays disabled.
    }
  };

  // ---------- Events ----------

  on.on(takeButton, 'click', () => {
    void openCamera();
  });
  on.on(retakeButton, 'click', () => {
    void openCamera();
  });
  on.on(cancelButton, 'click', () => {
    closeCamera();
    render();
  });
  on.on(video, 'playing', render);
  on.on(video, 'loadeddata', render);
  on.on(shutter, 'click', () => {
    if (mode !== 'live' || video.videoWidth === 0) return;
    let url: string;
    try {
      url = photoFromVideo(video);
    } catch {
      failCamera('failed');
      return;
    }
    closeCamera();
    usePhoto(url);
    render();
  });
  on.on(deleteButton, 'click', () => {
    photo = null;
    notice = null;
    options.onSelfie(null);
    render();
  });
  on.on(fileInput, 'change', () => {
    const file = fileInput.files?.[0];
    // Reset, so picking the same file again still fires 'change'.
    fileInput.value = '';
    if (file === undefined) return;
    void photoFromFile(file).then(
      (url) => {
        if (disposed) return;
        usePhoto(url);
        render();
      },
      () => {
        if (disposed) return;
        notice = [STRINGS.selfie.photoFailed];
        render();
      },
    );
  });
  on.on(form, 'submit', (e) => {
    e.preventDefault();
    closeCamera();
    input.blur();
    const name = input.value.trim();
    options.onNext(name === '' ? STRINGS.selfie.defaultName : name, photo);
  });
  on.on(back, 'click', () => {
    closeCamera();
    options.onBack();
  });

  render();

  return {
    element,
    dispose() {
      disposed = true;
      closeCamera();
      on.removeAll();
      element.remove();
    },
  };
}
