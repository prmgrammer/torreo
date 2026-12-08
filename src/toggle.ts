import { createTheme, type ThemeController } from './controller.js';
import { DARK_QUERY, MODES, type Mode, type Theme } from './shared.js';

const DEFAULT_LABELS: Record<Mode, string> = { auto: 'Auto', light: 'Light', dark: 'Dark' };
const DEFAULT_GROUP_LABEL = 'Theme';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Icons for the compact toggle, on a 24-unit grid, drawn in the button's text
 * colour: a half-filled circle for Auto, a sun for Light, a moon for Dark.
 * Each entry is a list of [tag, attributes] pairs.
 */
const ICONS: Record<Mode, [string, Record<string, string>][]> = {
  auto: [
    ['circle', { cx: '12', cy: '12', r: '8' }],
    ['path', { d: 'M12 4a8 8 0 0 1 0 16z', fill: 'currentColor', stroke: 'none' }],
  ],
  light: [
    ['circle', { cx: '12', cy: '12', r: '4' }],
    [
      'path',
      {
        d: 'M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8',
      },
    ],
  ],
  dark: [['path', { d: 'M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z' }]],
};

function icon(mode: Mode): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('part', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const [tag, attributes] of ICONS[mode]) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attributes)) shape.setAttribute(name, value);
    svg.append(shape);
  }
  return svg;
}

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
  position: relative;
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
.icon {
  display: none;
  flex: none;
  width: var(--torreo-toggle-icon-size, 1.2em);
  height: var(--torreo-toggle-icon-size, 1.2em);
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
:host([compact]) button {
  min-height: var(--torreo-toggle-compact-height, 32px);
  min-width: var(--torreo-toggle-compact-height, 32px);
  padding: var(--torreo-toggle-compact-button-padding, 0);
}
:host([compact]) .icon {
  display: block;
}
/* Out of sight but still the button's name. */
:host([compact]) .label {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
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
 * and `label-dark`, and `compact`, which shows each button as an icon with its
 * label kept for screen readers and as a tooltip. Slots named `auto`, `light`
 * and `dark` replace a button's content, for your own icons.
 */
export class TorreoToggle extends Base {
  static readonly observedAttributes = ['label', 'label-auto', 'label-light', 'label-dark', 'compact'];

  #theme: ThemeController | null = null;
  #unsubscribe: (() => void) | null = null;
  #group: HTMLElement | null = null;
  #buttons = new Map<Mode, HTMLButtonElement>();
  #labelTexts = new Map<Mode, HTMLSpanElement>();
  #reconnect = () => this.#connect();
  #onPageClick = (event: MouseEvent) => this.#pageClick(event);

  /** Whether the buttons show as icons (the `compact` attribute). */
  get compact(): boolean {
    return this.hasAttribute('compact');
  }

  set compact(value: boolean) {
    this.toggleAttribute('compact', Boolean(value));
  }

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
      // The slot's fallback: an icon, shown when compact, and the label.
      const slot = document.createElement('slot');
      slot.name = mode;
      const text = document.createElement('span');
      text.className = 'label';
      slot.append(icon(mode), text);
      button.append(slot);
      button.addEventListener('click', () => this.theme?.set(mode, button));
      group.append(button);
      this.#buttons.set(mode, button);
      this.#labelTexts.set(mode, text);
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
    const compact = this.compact;
    for (const mode of MODES) {
      const text = this.getAttribute(`label-${mode}`) ?? DEFAULT_LABELS[mode];
      this.#labelTexts.get(mode)!.textContent = text;
      // A tooltip, since the compact toggle shows only icons.
      const button = this.#buttons.get(mode)!;
      if (compact) button.title = text;
      else button.removeAttribute('title');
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
