import { afterEach, expect, it } from 'vitest';
import { defineToggle, TorreoToggle } from '../src/toggle.js';
import { mockSystem, resetDocument } from './helpers.js';

// Its own file, so no other test has set the shared controller first.

afterEach(() => {
  document.body.innerHTML = '';
});

it('creates a controller when none is given', () => {
  resetDocument();
  mockSystem(false);
  localStorage.setItem('theme', 'dark');
  const theme = defineToggle();
  expect(theme.mode).toBe('dark');
  expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  document.body.innerHTML = '<torreo-toggle></torreo-toggle>';
  const el = document.querySelector('torreo-toggle') as TorreoToggle;
  expect(el.theme).toBe(theme);
  expect(defineToggle()).toBe(theme);
  theme.destroy();
});

it('upgrades toggles already on the page', () => {
  document.body.innerHTML = '<torreo-pending></torreo-pending>';
  const el = document.querySelector('torreo-pending')!;
  expect(el.shadowRoot).toBeNull();
  defineToggle({ name: 'torreo-pending' });
  expect(el.shadowRoot!.querySelectorAll('button')).toHaveLength(3);
});
