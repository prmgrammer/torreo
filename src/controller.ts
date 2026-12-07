import {
  DARK_QUERY,
  DEFAULT_ATTRIBUTE,
  DEFAULT_STORAGE_KEY,
  isMode,
  isTheme,
  type BaseOptions,
  type Mode,
  type Theme,
} from './shared.js';

export interface ThemeOptions extends BaseOptions {
  /** Element that gets the theme attribute and `color-scheme`. Default `<html>`. */
  root?: HTMLElement;
}

export interface ThemeState {
  /** What the reader picked. */
  mode: Mode;
  /** The theme on the page: `mode`, or the system theme when `mode` is `auto`. */
  effective: Theme;
}

export type ThemeListener = (state: ThemeState) => void;

export interface ThemeController {
  readonly mode: Mode;
  readonly effective: Theme;
  /** Switch mode. `auto` clears the saved choice; `light` and `dark` are saved. */
  set(mode: Mode): void;
  /** Call `listener` after every change to `mode` or `effective`. Returns an unsubscribe function. */
  subscribe(listener: ThemeListener): () => void;
  /** Remove all listeners. The page keeps its current theme. */
  destroy(): void;
}

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Create a theme controller. It reads the saved choice, applies the theme to the
 * root element, follows the system theme live in `auto` mode, and stays in sync
 * with other tabs through the `storage` event.
 */
export function createTheme(options: ThemeOptions = {}): ThemeController {
  const key = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const attribute = options.attribute ?? DEFAULT_ATTRIBUTE;
  const root = options.root ?? document.documentElement;
  const storage = getStorage();
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
  const listeners = new Set<ThemeListener>();
  let destroyed = false;

  function read(): Mode {
    try {
      const saved = storage?.getItem(key);
      return isTheme(saved) ? saved : 'auto';
    } catch {
      return 'auto';
    }
  }

  function write(next: Mode): void {
    try {
      if (next === 'auto') storage?.removeItem(key);
      else storage?.setItem(key, next);
    } catch {
      // Storage can be full or blocked. The choice still applies to this page.
    }
  }

  function resolve(next: Mode): Theme {
    if (next !== 'auto') return next;
    return media?.matches ? 'dark' : 'light';
  }

  function apply(): void {
    root.setAttribute(attribute, effective);
    root.style.colorScheme = effective;
  }

  let mode = read();
  let effective = resolve(mode);
  apply();

  // State changes before anything is told about it, so a listener (or the next
  // click) always sees the current mode.
  function update(next: Mode): void {
    const nextEffective = resolve(next);
    if (next === mode && nextEffective === effective) return;
    const themeChanged = nextEffective !== effective;
    mode = next;
    effective = nextEffective;
    if (themeChanged) apply();
    const state: ThemeState = { mode, effective };
    for (const listener of [...listeners]) listener(state);
  }

  function onSystemChange(): void {
    if (mode === 'auto') update('auto');
  }

  function onStorage(event: StorageEvent): void {
    // A null key means another tab cleared storage.
    if (event.key !== null && event.key !== key) return;
    if (event.storageArea && event.storageArea !== storage) return;
    update(isTheme(event.newValue) ? event.newValue : 'auto');
  }

  media?.addEventListener('change', onSystemChange);
  window.addEventListener('storage', onStorage);

  return {
    get mode() {
      return mode;
    },
    get effective() {
      return effective;
    },
    set(next) {
      if (!isMode(next)) {
        throw new TypeError(`torreo: unknown mode ${JSON.stringify(next)}`);
      }
      if (destroyed) return;
      write(next);
      update(next);
    },
    subscribe(listener) {
      if (destroyed) return () => {};
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      media?.removeEventListener('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
      listeners.clear();
    },
  };
}
