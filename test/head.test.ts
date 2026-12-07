import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTheme } from '../src/controller.js';
import { createHeadScript, headScript, headTag } from '../src/head.js';
import { mockSystem, resetDocument } from './helpers.js';

const html = document.documentElement;

function run(script: string) {
  new Function(script)();
}

beforeEach(resetDocument);

describe('head snippet', () => {
  it('stays under 600 bytes', () => {
    expect(new TextEncoder().encode(headScript).length).toBeLessThan(600);
  });

  it('uses the system theme when nothing is saved', () => {
    mockSystem(true);
    run(headScript);
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(html.style.colorScheme).toBe('dark');
  });

  it('uses a saved choice over the system', () => {
    mockSystem(true);
    localStorage.setItem('theme', 'light');
    run(headScript);
    expect(html.getAttribute('data-theme')).toBe('light');
    expect(html.style.colorScheme).toBe('light');
  });

  it('ignores an unknown saved value', () => {
    mockSystem(true);
    localStorage.setItem('theme', 'sepia');
    run(headScript);
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('falls back to the system when storage throws', () => {
    mockSystem(true);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(() => run(headScript)).not.toThrow();
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('defaults to light when matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined);
    run(headScript);
    expect(html.getAttribute('data-theme')).toBe('light');
  });

  it('honours storageKey and attribute', () => {
    mockSystem(false);
    localStorage.setItem('site-theme', 'dark');
    run(createHeadScript({ storageKey: 'site-theme', attribute: 'data-mode' }));
    expect(html.getAttribute('data-mode')).toBe('dark');
    expect(html.hasAttribute('data-theme')).toBe(false);
  });

  it('agrees with the controller', () => {
    for (const saved of [null, 'light', 'dark'] as const) {
      for (const dark of [false, true]) {
        resetDocument();
        mockSystem(dark);
        if (saved) localStorage.setItem('theme', saved);
        run(headScript);
        const fromSnippet = html.getAttribute('data-theme');
        const theme = createTheme();
        expect(theme.effective).toBe(fromSnippet);
        theme.destroy();
      }
    }
  });
});

describe('headTag', () => {
  it('wraps the script in a tag', () => {
    expect(headTag()).toBe(`<script>${headScript}</script>`);
  });

  it('cannot be closed early by an option value', () => {
    const tag = headTag({ storageKey: '</script><script>alert(1)//' });
    expect(tag.match(/<\/script>/g)).toHaveLength(1);
    mockSystem(false);
    localStorage.setItem('</script><script>alert(1)//', 'dark');
    run(createHeadScript({ storageKey: '</script><script>alert(1)//' }));
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('adds a sanitised nonce', () => {
    expect(headTag({ nonce: 'abc123+/=' })).toMatch(/^<script nonce="abc123\+\/=">/);
    expect(headTag({ nonce: 'a" onload="x' })).toMatch(/^<script nonce="aonload=x">/);
  });
});
