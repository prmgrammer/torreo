import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTheme, type ThemeController } from '../src/controller.js';
import { mockSystem, otherTabWrites, resetDocument } from './helpers.js';

const html = document.documentElement;
let theme: ThemeController | undefined;

function create(...args: Parameters<typeof createTheme>) {
  theme = createTheme(...args);
  return theme;
}

beforeEach(resetDocument);
afterEach(() => {
  theme?.destroy();
  theme = undefined;
});

describe('startup', () => {
  it('follows the system when nothing is saved', () => {
    mockSystem(true);
    const t = create();
    expect(t.mode).toBe('auto');
    expect(t.effective).toBe('dark');
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(html.style.colorScheme).toBe('dark');
  });

  it('uses a saved choice over the system', () => {
    mockSystem(true);
    localStorage.setItem('theme', 'light');
    const t = create();
    expect(t.mode).toBe('light');
    expect(t.effective).toBe('light');
    expect(html.getAttribute('data-theme')).toBe('light');
  });

  it('treats an unknown saved value as auto', () => {
    mockSystem(false);
    localStorage.setItem('theme', 'sepia');
    const t = create();
    expect(t.mode).toBe('auto');
    expect(t.effective).toBe('light');
  });

  it('defaults to light when matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined);
    const t = create();
    expect(t.effective).toBe('light');
  });

  it('honours storageKey, attribute and root', () => {
    mockSystem(false);
    localStorage.setItem('site-theme', 'dark');
    const root = document.createElement('div');
    const t = create({ storageKey: 'site-theme', attribute: 'data-mode', root });
    expect(t.mode).toBe('dark');
    expect(root.getAttribute('data-mode')).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    expect(html.hasAttribute('data-theme')).toBe(false);
  });
});

describe('storage', () => {
  it('saves light and dark', () => {
    mockSystem(false);
    const t = create();
    t.set('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    t.set('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('stores nothing for auto', () => {
    mockSystem(false);
    localStorage.setItem('theme', 'dark');
    const t = create();
    t.set('auto');
    expect(localStorage.getItem('theme')).toBeNull();
    expect(t.effective).toBe('light');
  });

  it('still switches when storage throws', () => {
    mockSystem(false);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    const t = create();
    expect(t.mode).toBe('auto');
    expect(() => t.set('dark')).not.toThrow();
    expect(t.effective).toBe('dark');
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('rejects an unknown mode', () => {
    mockSystem(false);
    const t = create();
    expect(() => t.set('sepia' as never)).toThrow(TypeError);
    expect(t.mode).toBe('auto');
  });
});

describe('set and subscribe', () => {
  it('updates state immediately and notifies listeners', () => {
    mockSystem(false);
    const t = create();
    const seen: unknown[] = [];
    t.subscribe((state) => seen.push({ ...state, live: t.mode }));
    t.set('dark');
    expect(t.mode).toBe('dark');
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(seen).toEqual([{ mode: 'dark', effective: 'dark', live: 'dark' }]);
  });

  it('notifies on a mode change that keeps the same theme', () => {
    mockSystem(true);
    const t = create();
    const fn = vi.fn();
    t.subscribe(fn);
    t.set('dark');
    expect(fn).toHaveBeenCalledWith({ mode: 'dark', effective: 'dark' });
  });

  it('does not notify when nothing changes', () => {
    mockSystem(false);
    const t = create();
    t.set('dark');
    const fn = vi.fn();
    t.subscribe(fn);
    t.set('dark');
    expect(fn).not.toHaveBeenCalled();
  });

  it('stops notifying after unsubscribe', () => {
    mockSystem(false);
    const t = create();
    const fn = vi.fn();
    const off = t.subscribe(fn);
    off();
    t.set('dark');
    expect(fn).not.toHaveBeenCalled();
  });

  it('ends on the last choice after rapid switching', () => {
    mockSystem(false);
    const t = create();
    const fn = vi.fn();
    t.subscribe(fn);
    const clicks = ['dark', 'light', 'auto', 'dark', 'light', 'dark', 'auto', 'dark'] as const;
    for (const mode of clicks) t.set(mode);
    expect(t.mode).toBe('dark');
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(fn).toHaveBeenCalledTimes(clicks.length);
  });
});

describe('live auto mode', () => {
  it('follows system changes while in auto', () => {
    const system = mockSystem(false);
    const t = create();
    const fn = vi.fn();
    t.subscribe(fn);
    system.setDark(true);
    expect(t.effective).toBe('dark');
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(fn).toHaveBeenLastCalledWith({ mode: 'auto', effective: 'dark' });
    system.setDark(false);
    expect(t.effective).toBe('light');
  });

  it('ignores system changes while a theme is chosen', () => {
    const system = mockSystem(false);
    const t = create();
    t.set('light');
    const fn = vi.fn();
    t.subscribe(fn);
    system.setDark(true);
    expect(t.effective).toBe('light');
    expect(fn).not.toHaveBeenCalled();
  });

  it('picks up a system change made while a theme was chosen on returning to auto', () => {
    const system = mockSystem(false);
    const t = create();
    t.set('light');
    system.setDark(true);
    t.set('auto');
    expect(t.effective).toBe('dark');
  });
});

describe('cross-tab sync', () => {
  it('applies a choice made in another tab without writing it back', () => {
    mockSystem(false);
    const t = create();
    const fn = vi.fn();
    t.subscribe(fn);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    otherTabWrites('theme', 'dark');
    expect(t.mode).toBe('dark');
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(fn).toHaveBeenCalledWith({ mode: 'dark', effective: 'dark' });
    expect(setItem).not.toHaveBeenCalled();
  });

  it('returns to auto when another tab clears the choice', () => {
    mockSystem(true);
    localStorage.setItem('theme', 'light');
    const t = create();
    otherTabWrites('theme', null);
    expect(t.mode).toBe('auto');
    expect(t.effective).toBe('dark');
  });

  it('returns to auto when another tab clears all storage', () => {
    mockSystem(false);
    localStorage.setItem('theme', 'dark');
    const t = create();
    otherTabWrites(null, null);
    expect(t.mode).toBe('auto');
  });

  it('ignores other keys and sessionStorage', () => {
    mockSystem(false);
    const t = create();
    otherTabWrites('something-else', 'dark');
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'theme',
        newValue: 'dark',
        storageArea: window.sessionStorage,
      }),
    );
    expect(t.mode).toBe('auto');
  });
});

describe('destroy', () => {
  it('stops listening to the system, other tabs and set', () => {
    const system = mockSystem(false);
    const t = create();
    const fn = vi.fn();
    t.subscribe(fn);
    t.destroy();
    expect(system.listenerCount).toBe(0);
    system.setDark(true);
    otherTabWrites('theme', 'dark');
    t.set('dark');
    expect(fn).not.toHaveBeenCalled();
    expect(t.mode).toBe('auto');
    expect(html.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem('theme')).toBeNull();
  });
});
