import { vi } from 'vitest';

type Change = (event: { matches: boolean }) => void;

/**
 * Replace `matchMedia` with a fake. The test controls the dark-mode preference
 * and reduced motion; every other query is false.
 */
export function mockSystem(dark: boolean, { reducedMotion = false } = {}) {
  const listeners = new Set<Change>();
  const darkQuery = {
    get matches() {
      return dark;
    },
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_type: string, fn: Change) => listeners.add(fn),
    removeEventListener: (_type: string, fn: Change) => listeners.delete(fn),
  };
  const fixed = (media: string, matches: boolean) => ({
    matches,
    media,
    addEventListener() {},
    removeEventListener() {},
  });
  vi.stubGlobal(
    'matchMedia',
    vi.fn((media: string) => {
      if (media === darkQuery.media) return darkQuery;
      if (media === '(prefers-reduced-motion: reduce)') return fixed(media, reducedMotion);
      return fixed(media, false);
    }),
  );
  return {
    setDark(next: boolean) {
      dark = next;
      for (const fn of [...listeners]) fn({ matches: next });
    },
    get listenerCount() {
      return listeners.size;
    },
  };
}

/** Fire the `storage` event another tab would cause. */
export function otherTabWrites(key: string | null, newValue: string | null) {
  window.dispatchEvent(
    new StorageEvent('storage', { key, newValue, storageArea: window.localStorage }),
  );
}

export function resetDocument() {
  localStorage.clear();
  const html = document.documentElement;
  html.removeAttribute('data-theme');
  html.removeAttribute('data-mode');
  html.style.colorScheme = '';
  document.adoptedStyleSheets = [];
}

/** Let pending promise callbacks run. */
export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * A stand-in for a browser view transition. The test decides when the browser
 * runs the update (`update()`) and when the animation ends (`finish()`), and
 * skipping behaves as the spec says: the update still runs, `ready` rejects if
 * it hadn't resolved, and `finished` resolves.
 */
export class FakeViewTransition {
  readonly ready: Promise<void>;
  readonly finished: Promise<void>;
  readonly updateCallbackDone: Promise<void>;
  skipped = false;
  updated = false;
  ended = false;
  private readonly d = { ready: deferred(), finished: deferred(), update: deferred() };
  private readyDone = false;

  constructor(private readonly callback: (() => unknown) | undefined) {
    this.ready = this.d.ready.promise;
    this.finished = this.d.finished.promise;
    this.updateCallbackDone = this.d.update.promise;
  }

  /** The browser captured the old state: run the update callback. */
  update() {
    if (this.updated) return;
    this.updated = true;
    this.callback?.();
    this.d.update.resolve();
    if (!this.skipped) {
      this.readyDone = true;
      this.d.ready.resolve();
    }
  }

  /** The animation ended. */
  finish() {
    if (this.ended) return;
    this.update();
    this.ended = true;
    this.d.finished.resolve();
  }

  skipTransition = vi.fn(() => {
    if (this.ended) return;
    this.skipped = true;
    if (!this.readyDone) this.d.ready.reject(new DOMException('Skipped', 'AbortError'));
    this.finish();
  });
}

/** Install a fake `document.startViewTransition`. Returns the transitions it starts. */
export function mockViewTransitions() {
  const started: FakeViewTransition[] = [];
  const start = vi.fn((callback?: () => unknown) => {
    // Like a browser, starting a transition skips the one already running.
    const active = started.at(-1);
    if (active && !active.ended) active.skipTransition();
    const transition = new FakeViewTransition(callback);
    started.push(transition);
    return transition;
  });
  Object.defineProperty(document, 'startViewTransition', {
    value: start,
    configurable: true,
    writable: true,
  });
  return {
    start,
    started,
    get last() {
      return started.at(-1);
    },
  };
}

export function removeViewTransitions() {
  delete (document as { startViewTransition?: unknown }).startViewTransition;
}

/** A button whose centre is at (x, y) in the viewport. */
export function buttonAt(x: number, y: number) {
  const button = document.createElement('button');
  button.getBoundingClientRect = () =>
    ({ left: x - 20, top: y - 10, width: 40, height: 20, right: x + 20, bottom: y + 10, x: x - 20, y: y - 10 }) as DOMRect;
  return button;
}

/** Replace `<html>.animate` with a fake whose animations record `cancel()`. */
export function mockAnimate() {
  const animations: { cancel: ReturnType<typeof vi.fn> }[] = [];
  const animate = vi.spyOn(document.documentElement, 'animate').mockImplementation(() => {
    const animation = { cancel: vi.fn() };
    animations.push(animation);
    return animation as unknown as Animation;
  });
  return { animate, animations };
}
