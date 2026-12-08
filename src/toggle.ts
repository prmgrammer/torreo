import { createTheme, type ThemeController } from './controller.js';
import { DARK_QUERY, MODES, type Mode, type Theme } from './shared.js';

const DEFAULT_LABELS: Record<Mode, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };
const DEFAULT_GROUP_LABEL = 'Theme';

const CSS = `
:host {
  display: inline-block;
}
:host([hidden]) {
  display: none;
}
[role='group'] {
  display: flex;
  gap: var(--torreo-toggle-gap, 0);
  padding: var(--torreo-toggle-padding, 3px);
  border: var(--torreo-toggle-border-width, 1px) solid
    var(--torreo-toggle-border-color, color-mix(in srgb, currentColor 30%, transparent));
  border-radius: var(--torreo-toggle-radius, 999px);
  background: var(--torreo-toggle-background, transparent);
}
button {
  min-height: var(--torreo-toggle-height, 44px);
  min-width: var(--torreo-toggle-height, 44px);
  margin: 0;
  padding: var(--torreo-toggle-button-padding, 0 1em);
  border: 0;
  border-radius: var(--torreo-toggle-radius, 999px);
  background: transparent;
  color: var(--torreo-toggle-color, inherit);
  font: inherit;
  font-weight: var(--torreo-toggle-font-weight, inherit);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4em;
}
button[aria-pressed='true'] {
  background: var(--torreo-toggle-selected-background, CanvasText);
  color: var(--torreo-toggle-selected-color, Canvas);
  font-weight: var(--torreo-toggle-selected-font-weight, inherit);
}
button:focus-visible {
  outline: var(--torreo-toggle-focus-width, 2px) solid var(--torreo-toggle-focus-color, CanvasText);
  outline-offset: var(--torreo-toggle-focus-offset, 2px);
}
@media (forced-colors: active) {
  button[aria-pressed='true'] {
    background: SelectedItem;
    color: SelectedItemText;
  }
}
`;

let sheet: CSSStyleSheet | null = null;

// A constructable stylesheet, shared by every toggle and allowed under a strict
// Content Security Policy. Falls back to a <style> element.
function styles(root: ShadowRoot): void {
  try {
    if (!sheet) {
      const created = new CSSStyleSheet();
      created.replaceSync(CSS);
      sheet = created;
    }
    root.adoptedStyleSheets = [sheet];
  } catch {
    const style = document.createElement('style');
    style.textContent = CSS;
    root.append(style);
  }
}

/** The theme `mode` shows right now. */
function resolve(mode: Mode): Theme {
  if (mode !== 'auto') return mode;
  return typeof matchMedia === 'function' && matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

let defaultTheme: ThemeController | null = null;

/** Reconnect functions of toggles on the page, run when the default controller changes. */
const connected = new Set<() => void>();

// Importing this module on a server (where HTMLElement doesn't exist) must not throw.
const Base: typeof HTMLElement =
  typeof HTMLElement === 'undefined' ? (class {} as unknown as typeof HTMLElement) : HTMLElement;

/**
 * `<torreo-toggle>`: three buttons for Auto, Light and Dark, each with
 * `aria-pressed`. Register it with `defineToggle()`.
 *
 * Attributes: `label` (the group's accessible name), `label-auto`, `label-light`
 * and `label-dark`. Slots named `auto`, `light` and `dark` replace a button's
 * content, for icons.
 */
export class TorreoToggle extends Base {
  static readonly observedAttributes = ['label', 'label-auto', 'label-light', 'label-dark'];

  #theme: ThemeController | null = null;
  #unsubscribe: (() => void) | null = null;
  #group: HTMLElement | null = null;
  #buttons = new Map<Mode, HTMLButtonElement>();
  #fallbacks = new Map<Mode, HTMLSlotElement>();
  #reconnect = () => this.#connect();
  #onPageClick = (event: MouseEvent) => this.#pageClick(event);

  /** The controller this toggle uses. Defaults to the one given to `defineToggle()`. */
  get theme(): ThemeController | null {
    return this.#theme ?? defaultTheme;
  }

  set theme(theme: ThemeController | null) {
    this.#theme = theme;
    if (this.isConnected) this.#connect();
  }

  connectedCallback(): void {
    this.#build();
    connected.add(this.#reconnect);
    this.#connect();
    this.ownerDocument.addEventListener('click', this.#onPageClick);
  }

  disconnectedCallback(): void {
    connected.delete(this.#reconnect);
    this.ownerDocument.removeEventListener('click', this.#onPageClick);
    this.#unsubscribe?.();
    this.#unsubscribe = null;
  }

  attributeChangedCallback(): void {
    this.#labels();
  }

  #build(): void {
    if (this.shadowRoot) return;
    const root = this.attachShadow({ mode: 'open' });
    styles(root);
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    group.setAttribute('part', 'group');
    for (const mode of MODES) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.mode = mode;
      button.setAttribute('part', `button ${mode}`);
      button.setAttribute('aria-pressed', 'false');
      const slot = document.createElement('slot');
      slot.name = mode;
      button.append(slot);
      button.addEventListener('click', () => this.theme?.set(mode, button));
      group.append(button);
      this.#buttons.set(mode, button);
      this.#fallbacks.set(mode, slot);
    }
    root.append(group);
    this.#group = group;
    this.#labels();
  }

  /**
   * While a view transition runs, the page is a snapshot that the browser skips
   * when it works out what a click hit, so a click on a button lands on <html>
   * instead. Pass it on to the button under the pointer, but only when it
   * changes the mode and not the theme on the page (Dark and Auto on a dark
   * system): a switch of theme waits for the running one to finish.
   */
  #pageClick(event: MouseEvent): void {
    if (event.target !== this.ownerDocument.documentElement) return;
    const theme = this.theme;
    if (!theme) return;
    for (const [mode, button] of this.#buttons) {
      const box = button.getBoundingClientRect();
      const inside =
        event.clientX >= box.left && event.clientX < box.right && event.clientY >= box.top && event.clientY < box.bottom;
      if (!inside) continue;
      if (mode !== theme.mode && resolve(mode) === theme.effective) theme.set(mode, button);
      return;
    }
  }

  #labels(): void {
    if (!this.#group) return;
    this.#group.setAttribute('aria-label', this.getAttribute('label') ?? DEFAULT_GROUP_LABEL);
    for (const mode of MODES) {
      const slot = this.#fallbacks.get(mode)!;
      slot.textContent = this.getAttribute(`label-${mode}`) ?? DEFAULT_LABELS[mode];
    }
  }

  #connect(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    const theme = this.theme;
    if (!theme) return;
    this.#render(theme.mode);
    this.#unsubscribe = theme.subscribe(({ mode }) => this.#render(mode));
  }

  #render(current: Mode): void {
    for (const [mode, button] of this.#buttons) {
      const pressed = mode === current;
      button.setAttribute('aria-pressed', String(pressed));
      button.setAttribute('part', pressed ? `button ${mode} selected` : `button ${mode}`);
    }
  }
}

export interface DefineToggleOptions {
  /** The controller every toggle uses unless given its own. Default: `createTheme()`. */
  theme?: ThemeController;
  /** The element name. Default `"torreo-toggle"`. */
  name?: string;
}

/**
 * Register `<torreo-toggle>` and set the controller toggles use. Returns that
 * controller, creating one with the default options if none was given. Safe to
 * call more than once.
 */
export function defineToggle(options: DefineToggleOptions = {}): ThemeController {
  const name = options.name ?? 'torreo-toggle';
  const previous = defaultTheme;
  if (options.theme) defaultTheme = options.theme;
  defaultTheme ??= createTheme();
  const registered = customElements.get(name);
  if (!registered) {
    // A subclass per name, since one class can only be registered once.
    customElements.define(name, class extends TorreoToggle {});
  } else if (!(registered.prototype instanceof TorreoToggle)) {
    throw new Error(`torreo: <${name}> is already defined by something else`);
  }
  // Toggles already on the page pick up a newly given controller.
  if (previous && previous !== defaultTheme) for (const reconnect of [...connected]) reconnect();
  return defaultTheme;
}
