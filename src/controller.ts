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
import {
  fade,
  pour,
  type TransitionContext,
  type TransitionFunction,
  type TransitionName,
} from './transitions.js';

export interface ThemeOptions extends BaseOptions {
  /** Element that gets the theme attribute and `color-scheme`. Default `<html>`. */
  root?: HTMLElement;
  /** How `set()` animates a change of theme. Default `"pour"`. */
  transition?: TransitionName | TransitionFunction;
  /** Which theme the pour fills with. Switching to the other one drains. Default `"dark"`. */
  darker?: Theme;
}

export interface ThemeState {
  /** What the reader picked. */
  mode: Mode;
  /** The theme on the page: `mode`, or the system theme when `mode` is `auto`. */
  effective: Theme;
}

export type ThemeListener = (state: ThemeState) => void;

export interface AnimateOptions {
  /** The element that was clicked, passed to the transition as its `origin`. */
  trigger?: Element | null;
  /** The transition for this change. Default: the controller's `transition`. */
  transition?: TransitionName | TransitionFunction;
  /** Passed to the transition as `darker`: true when the page gets darker. Default `false`. */
  darker?: boolean;
}

export interface ThemeController {
  readonly mode: Mode;
  readonly effective: Theme;
  /**
   * Switch mode. `auto` clears the saved choice; `light` and `dark` are saved.
   * State updates immediately; the page updates through the transition. Pass the
   * element that was clicked so the pour starts from it.
   */
  set(mode: Mode, trigger?: Element | null): void;
  /**
   * Run another change to the page, such as a palette or accent color, through
   * the same transitions as a theme switch: one at a time, and instant with
   * reduced motion or without the View Transitions API. `change` updates the
   * page. It runs once, and may run late if the transition is skipped, so it
   * should apply the latest state rather than one captured earlier.
   */
  animate(change: () => void, options?: AnimateOptions): void;
  /** Call `listener` after every change to `mode` or `effective`. Returns an unsubscribe function. */
  subscribe(listener: ThemeListener): () => void;
  /** Remove all listeners and skip any running transition. The page keeps its current theme. */
  destroy(): void;
}

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

const NAMED: Record<Exclude<TransitionName, 'none'>, TransitionFunction> = { pour, fade };

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function query(media: string): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(media) : null;
}

const never = () => new Promise<void>(() => {});

function resolveTransition(option: TransitionName | TransitionFunction): TransitionFunction | null {
  if (typeof option === 'function') return option;
  if (option === 'none') return null;
  if (option === 'pour' || option === 'fade') return NAMED[option];
  throw new TypeError(`torreo: unknown transition ${JSON.stringify(option)}`);
}

function report(error: unknown): void {
  if (typeof reportError === 'function') reportError(error);
  else console.error(error);
}

/**
 * Create a theme controller. It reads the saved choice, applies the theme to the
 * root element, follows the system theme live in `auto` mode, stays in sync with
 * other tabs through the `storage` event, and animates switches made with `set()`.
 */
export function createTheme(options: ThemeOptions = {}): ThemeController {
  const key = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const attribute = options.attribute ?? DEFAULT_ATTRIBUTE;
  const root = options.root ?? document.documentElement;
  const darker = options.darker ?? 'dark';
  const animation = resolveTransition(options.transition ?? 'pour');

  const storage = getStorage();
  const media = query(DARK_QUERY);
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

  // Always applies the current state, never a captured one, so a late callback
  // from a skipped transition can't bring back an old theme.
  function apply(): void {
    root.setAttribute(attribute, effective);
    root.style.colorScheme = effective;
  }

  let mode = read();
  let effective = resolve(mode);
  apply();

  // The one running transition. Each transition cleans up only what it created,
  // and only clears this slot if it still holds that transition.
  let running: { skip(): void } | null = null;

  function skipRunning(): void {
    const current = running;
    running = null;
    current?.skip();
  }

  function canAnimate(): boolean {
    return typeof document.startViewTransition === 'function' && !query(REDUCED_MOTION)?.matches;
  }

  interface Switch {
    from: Theme;
    to: Theme;
    darker: boolean;
    trigger: Element | null;
  }

  /** Run `change` inside a view transition animated by `fn`. */
  function transition(fn: TransitionFunction, change: () => void, { from, to, darker, trigger }: Switch) {
    let origin: TransitionContext['origin'] = null;
    if (trigger) {
      const rect = trigger.getBoundingClientRect();
      origin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }

    let viewTransition: ViewTransition;
    try {
      viewTransition = document.startViewTransition(change);
    } catch {
      change();
      return;
    }

    const sheets: CSSStyleSheet[] = [];
    const abort = new AbortController();
    let ended = false;
    const self = {
      skip() {
        // Clean up first, so no animation still targets the snapshots while the
        // browser tears them down.
        cleanup();
        viewTransition.skipTransition();
      },
    };
    function cleanup() {
      if (ended) return;
      ended = true;
      abort.abort();
      if (sheets.length) {
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => !sheets.includes(s));
      }
      if (running === self) running = null;
    }
    running = self;
    viewTransition.finished.then(cleanup, cleanup);
    viewTransition.updateCallbackDone.catch(() => {});

    const context: TransitionContext = {
      from,
      to,
      darker,
      origin,
      ready: viewTransition.ready.then(
        () => (ended ? never() : undefined),
        never,
      ),
      signal: abort.signal,
      viewTransition,
      addStyles(css) {
        if (ended) return;
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        sheets.push(sheet);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
      },
    };

    try {
      fn(context);
    } catch (error) {
      self.skip();
      report(error);
    }
  }

  // State changes before anything is told about it, so a listener (or the next
  // click) always sees the current mode.
  function update(next: Mode, animate = false, trigger: Element | null = null): void {
    const nextEffective = resolve(next);
    if (next === mode && nextEffective === effective) return;
    const from = effective;
    mode = next;
    effective = nextEffective;
    if (nextEffective !== from) {
      skipRunning();
      if (animate && animation && canAnimate()) {
        transition(animation, apply, { from, to: nextEffective, darker: nextEffective === darker, trigger });
      } else {
        apply();
      }
    }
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
    set(next, trigger = null) {
      if (!isMode(next)) {
        throw new TypeError(`torreo: unknown mode ${JSON.stringify(next)}`);
      }
      if (destroyed) return;
      write(next);
      update(next, true, trigger);
    },
    animate(change, { trigger = null, transition: option, darker: getsDarker = false } = {}) {
      if (typeof change !== 'function') throw new TypeError('torreo: animate() needs a function');
      const fn = option === undefined ? animation : resolveTransition(option);
      skipRunning();
      if (destroyed || !fn || !canAnimate()) {
        change();
        return;
      }
      // An error in `change` would otherwise vanish into the transition's promises.
      const run = () => {
        try {
          change();
        } catch (error) {
          report(error);
        }
      };
      transition(fn, run, { from: effective, to: effective, darker: getsDarker, trigger });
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
      skipRunning();
      media?.removeEventListener('change', onSystemChange);
      window.removeEventListener('storage', onStorage);
      listeners.clear();
    },
  };
}
