import { vi } from 'vitest';

type Change = (event: { matches: boolean }) => void;

/** Replace `matchMedia` with a fake whose dark-mode preference the test controls. */
export function mockSystem(dark: boolean) {
  const listeners = new Set<Change>();
  const query = {
    get matches() {
      return dark;
    },
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_type: string, fn: Change) => listeners.add(fn),
    removeEventListener: (_type: string, fn: Change) => listeners.delete(fn),
  };
  vi.stubGlobal('matchMedia', vi.fn(() => query));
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
}
