import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTheme, type ThemeController } from '../src/controller.js';
import { defineToggle, TorreoToggle } from '../src/toggle.js';
import { mockSystem, otherTabWrites, resetDocument } from './helpers.js';

let theme: ThemeController;
let extra: ThemeController[] = [];

function mount(html = '<torreo-toggle></torreo-toggle>') {
  document.body.innerHTML = html;
  return document.body.querySelector('torreo-toggle') as TorreoToggle;
}

function buttons(el: Element) {
  return [...el.shadowRoot!.querySelectorAll('button')];
}

function pressed(el: Element) {
  return buttons(el)
    .filter((b) => b.getAttribute('aria-pressed') === 'true')
    .map((b) => b.dataset.mode);
}

/** The text a button shows: slotted content if any, otherwise the slot's fallback. */
function label(button: HTMLButtonElement) {
  const slot = button.querySelector('slot')!;
  const assigned = slot.assignedNodes();
  return (assigned.length ? assigned : [...slot.childNodes]).map((n) => n.textContent).join('').trim();
}

beforeEach(() => {
  resetDocument();
  mockSystem(false);
  theme = createTheme({ transition: 'none' });
  defineToggle({ theme });
});

afterEach(() => {
  document.body.innerHTML = '';
  theme.destroy();
  for (const t of extra) t.destroy();
  extra = [];
});

describe('defineToggle', () => {
  it('registers the element and returns the controller', () => {
    expect(customElements.get('torreo-toggle')).toBeDefined();
    expect(defineToggle({ theme })).toBe(theme);
    expect(mount()).toBeInstanceOf(TorreoToggle);
  });

  it('is safe to call again', () => {
    expect(() => defineToggle()).not.toThrow();
    expect(defineToggle()).toBe(theme);
  });

  it('registers under another name', () => {
    defineToggle({ theme, name: 'theme-switch' });
    document.body.innerHTML = '<theme-switch></theme-switch>';
    const el = document.querySelector('theme-switch')!;
    expect(el).toBeInstanceOf(TorreoToggle);
    expect(buttons(el)).toHaveLength(3);
  });

  it('refuses a name taken by another element', () => {
    customElements.define('not-a-toggle', class extends HTMLElement {});
    expect(() => defineToggle({ theme, name: 'not-a-toggle' })).toThrow(/already defined/);
  });

  it('moves toggles on the page to a new controller', () => {
    const el = mount();
    const next = createTheme({ transition: 'none' });
    extra.push(next);
    defineToggle({ theme: next });
    expect(el.theme).toBe(next);
    buttons(el)[2]!.click();
    expect(next.mode).toBe('dark');
    defineToggle({ theme });
  });
});

describe('markup', () => {
  it('renders three real buttons in a labelled group', () => {
    const el = mount();
    const group = el.shadowRoot!.querySelector('[role="group"]')!;
    expect(group.getAttribute('aria-label')).toBe('Theme');
    const all = buttons(el);
    expect(all.map((b) => b.type)).toEqual(['button', 'button', 'button']);
    expect(all.map(label)).toEqual(['Auto', 'Light', 'Dark']);
    expect(all.map((b) => b.getAttribute('part'))).toEqual([
      'button auto selected',
      'button light',
      'button dark',
    ]);
  });

  it('takes labels from attributes, and follows changes to them', () => {
    const el = mount(
      '<torreo-toggle label="Color theme" label-auto="System" label-light="Light roast" label-dark="Dark roast"></torreo-toggle>',
    );
    expect(el.shadowRoot!.querySelector('[role="group"]')!.getAttribute('aria-label')).toBe('Color theme');
    expect(buttons(el).map(label)).toEqual(['System', 'Light roast', 'Dark roast']);
    el.setAttribute('label-dark', 'Espresso');
    expect(label(buttons(el)[2]!)).toBe('Espresso');
    el.removeAttribute('label-auto');
    expect(label(buttons(el)[0]!)).toBe('Auto');
  });

  it('lets slotted content replace a label', () => {
    const el = mount('<torreo-toggle><span slot="dark">🌙 Night</span></torreo-toggle>');
    expect(label(buttons(el)[2]!)).toBe('🌙 Night');
    expect(label(buttons(el)[0]!)).toBe('Auto');
  });

  it('draws an icon for each button, hidden from screen readers', () => {
    const el = mount();
    const icons = buttons(el).map((b) => b.querySelector('svg'));
    expect(icons.every((svg) => svg?.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(icons.every((svg) => svg?.getAttribute('part') === 'icon')).toBe(true);
    expect(icons.every((svg) => svg!.children.length > 0)).toBe(true);
  });

  it('goes compact with the attribute or the property, keeping the labels', () => {
    const el = mount('<torreo-toggle compact label-dark="Night"></torreo-toggle>');
    expect(el.compact).toBe(true);
    // The labels stay in the buttons, so they keep their names; a tooltip shows them.
    expect(buttons(el).map(label)).toEqual(['Auto', 'Light', 'Night']);
    expect(buttons(el).map((b) => b.title)).toEqual(['Auto', 'Light', 'Night']);
    el.setAttribute('label-auto', 'System');
    expect(buttons(el)[0]!.title).toBe('System');

    el.compact = false;
    expect(el.hasAttribute('compact')).toBe(false);
    expect(buttons(el).every((b) => !b.hasAttribute('title'))).toBe(true);
    el.compact = true;
    expect(el.hasAttribute('compact')).toBe(true);
    expect(buttons(el)[2]!.title).toBe('Night');
  });

  it('keeps clicks working while compact', () => {
    const el = mount('<torreo-toggle compact></torreo-toggle>');
    buttons(el)[2]!.click();
    expect(theme.mode).toBe('dark');
    expect(pressed(el)).toEqual(['dark']);
  });

  it('styles itself through custom properties', () => {
    const el = mount();
    const css = [
      ...el.shadowRoot!.adoptedStyleSheets.flatMap((s) => [...s.cssRules].map((r) => r.cssText)),
      ...[...el.shadowRoot!.querySelectorAll('style')].map((s) => s.textContent),
    ].join('\n');
    for (const property of [
      '--torreo-toggle-selected-background',
      '--torreo-toggle-selected-color',
      '--torreo-toggle-height',
      '--torreo-toggle-focus-color',
      '--torreo-toggle-compact-height',
      '--torreo-toggle-icon-size',
    ]) {
      expect(css).toContain(property);
    }
  });

  it('shares one stylesheet between toggles', () => {
    document.body.innerHTML = '<torreo-toggle></torreo-toggle><torreo-toggle></torreo-toggle>';
    const [a, b] = [...document.querySelectorAll('torreo-toggle')];
    const sheet = a!.shadowRoot!.adoptedStyleSheets[0];
    expect(sheet).toBeInstanceOf(CSSStyleSheet);
    expect(b!.shadowRoot!.adoptedStyleSheets).toEqual([sheet]);
    expect(a!.shadowRoot!.querySelector('style')).toBeNull();
  });
});

describe('behaviour', () => {
  it('shows the current mode as pressed', () => {
    theme.set('dark');
    expect(pressed(mount())).toEqual(['dark']);
  });

  it('sets the mode on click, passing the button as the trigger', () => {
    const el = mount();
    const set = vi.spyOn(theme, 'set');
    const dark = buttons(el)[2]!;
    dark.click();
    expect(set).toHaveBeenCalledWith('dark', dark);
    expect(theme.mode).toBe('dark');
    expect(pressed(el)).toEqual(['dark']);
    expect(dark.getAttribute('part')).toBe('button dark selected');
    expect(localStorage.getItem('theme')).toBe('dark');
  });

  it('follows changes made elsewhere', () => {
    const el = mount();
    theme.set('light');
    expect(pressed(el)).toEqual(['light']);
    otherTabWrites('theme', 'dark');
    expect(pressed(el)).toEqual(['dark']);
  });

  it('keeps several toggles in step', () => {
    document.body.innerHTML = '<torreo-toggle></torreo-toggle><torreo-toggle></torreo-toggle>';
    const [header, footer] = [...document.querySelectorAll('torreo-toggle')];
    buttons(header!)[1]!.click();
    expect(pressed(footer!)).toEqual(['light']);
  });

  it('can use its own controller', () => {
    const own = createTheme({ transition: 'none', storageKey: 'other' });
    extra.push(own);
    const el = mount();
    el.theme = own;
    buttons(el)[2]!.click();
    expect(own.mode).toBe('dark');
    expect(theme.mode).toBe('auto');
    theme.set('light');
    expect(pressed(el)).toEqual(['dark']);
  });

  it('stops listening when removed and picks up again when re-added', () => {
    const el = mount();
    el.remove();
    const subscribe = vi.spyOn(theme, 'subscribe');
    theme.set('dark');
    expect(pressed(el)).toEqual(['auto']);
    document.body.append(el);
    expect(pressed(el)).toEqual(['dark']);
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(buttons(el)).toHaveLength(3);
  });

  it('does not leak subscriptions', () => {
    const el = mount();
    const unsubscribes: ReturnType<typeof vi.fn>[] = [];
    const subscribe = theme.subscribe.bind(theme);
    vi.spyOn(theme, 'subscribe').mockImplementation((fn) => {
      const off = vi.fn(subscribe(fn));
      unsubscribes.push(off);
      return off;
    });
    for (let i = 0; i < 5; i++) {
      el.remove();
      document.body.append(el);
    }
    el.remove();
    expect(unsubscribes).toHaveLength(5);
    for (const off of unsubscribes) expect(off).toHaveBeenCalledTimes(1);
  });
});

describe('clicks during a view transition', () => {
  // Lay the buttons out side by side: Auto at x 0-99, Light at 100-199, Dark at 200-299.
  function layOut(el: Element) {
    buttons(el).forEach((button, i) => {
      button.getBoundingClientRect = () =>
        ({ left: i * 100, right: i * 100 + 100, top: 0, bottom: 40, width: 100, height: 40, x: i * 100, y: 0 }) as DOMRect;
    });
  }

  /** A click that the transition's snapshot sent to <html>, at x on the buttons' row. */
  function clickPage(x: number, y = 20) {
    document.documentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y }));
  }

  function useSystem(dark: boolean) {
    theme.destroy();
    mockSystem(dark);
    theme = createTheme({ transition: 'none' });
    defineToggle({ theme });
  }

  it('passes a click on Auto or Dark through when the theme stays dark', () => {
    useSystem(true);
    const el = mount();
    layOut(el);
    theme.set('dark');
    clickPage(50);
    expect(theme.mode).toBe('auto');
    expect(pressed(el)).toEqual(['auto']);
    clickPage(250);
    expect(theme.mode).toBe('dark');
    expect(pressed(el)).toEqual(['dark']);
  });

  it('passes a click on Auto or Light through when the theme stays light', () => {
    useSystem(false);
    const el = mount();
    layOut(el);
    theme.set('light');
    clickPage(50);
    expect(theme.mode).toBe('auto');
    clickPage(150);
    expect(theme.mode).toBe('light');
  });

  it('leaves a switch of theme until the transition is over', () => {
    useSystem(true);
    const el = mount();
    layOut(el);
    theme.set('auto');
    const set = vi.spyOn(theme, 'set');
    clickPage(150);
    expect(set).not.toHaveBeenCalled();
    expect(theme.mode).toBe('auto');
    expect(theme.effective).toBe('dark');
  });

  it('ignores clicks on the page away from the buttons', () => {
    useSystem(true);
    const el = mount();
    layOut(el);
    theme.set('dark');
    const set = vi.spyOn(theme, 'set');
    clickPage(50, 200);
    clickPage(400);
    expect(set).not.toHaveBeenCalled();
  });

  it('handles an ordinary click on a button once', () => {
    useSystem(true);
    const el = mount();
    layOut(el);
    theme.set('dark');
    const set = vi.spyOn(theme, 'set');
    buttons(el)[0]!.click();
    expect(set).toHaveBeenCalledTimes(1);
    expect(theme.mode).toBe('auto');
  });

  it('stops listening to the page when removed', () => {
    useSystem(true);
    const el = mount();
    layOut(el);
    theme.set('dark');
    el.remove();
    clickPage(50);
    expect(theme.mode).toBe('dark');
  });
});
