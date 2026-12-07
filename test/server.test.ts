// @vitest-environment node
import { expect, it } from 'vitest';

it('can be imported where there is no DOM, as in server-side rendering', async () => {
  expect(typeof HTMLElement).toBe('undefined');
  const torreo = await import('../src/index.js');
  expect(typeof torreo.headScript).toBe('string');
  expect(typeof torreo.defineToggle).toBe('function');
  await expect(import('../src/toggle.js')).resolves.toBeDefined();
  await expect(import('../src/head.js')).resolves.toBeDefined();
});
