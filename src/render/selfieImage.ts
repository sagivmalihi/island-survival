/**
 * Loads the player's selfie (a data: or blob: URL) as an image for their badge. Nothing is
 * fetched from the network: the URL is the picture itself.
 */
export type SelfieImage = {
  /** The image once it has loaded, else null (not given, still loading, or broken). */
  get(): HTMLImageElement | null;
  /** Resolves when the image has loaded or failed (at once if there is none). */
  readonly settled: Promise<void>;
  dispose(): void;
};

export function loadSelfie(url: string | null | undefined): SelfieImage {
  if (typeof url !== 'string' || url === '') {
    return { get: () => null, settled: Promise.resolve(), dispose: () => undefined };
  }
  let image: HTMLImageElement | null = null;
  let done: () => void = () => undefined;
  const img = new Image();
  img.decoding = 'async';
  const settled = new Promise<void>((resolve) => {
    done = resolve;
    img.onload = () => {
      image = img;
      resolve();
    };
    img.onerror = () => {
      image = null;
      resolve();
    };
  });
  img.src = url;
  return {
    get: () => image,
    settled,
    dispose() {
      img.onload = null;
      img.onerror = null;
      image = null;
      done();
    },
  };
}
