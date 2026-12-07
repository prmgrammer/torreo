import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTheme, type ThemeController, type ThemeOptions } from '../src/controller.js';
import type { TransitionContext } from '../src/transitions.js';
import {
  buttonAt,
  flush,
  mockAnimate,
  mockSystem,
  mockViewTransitions,
  otherTabWrites,
  removeViewTransitions,
  resetDocument,
} from './helpers.js';

const html = document.documentElement;
let theme: ThemeController | undefined;

function create(options: ThemeOptions = {}) {
  theme = createTheme(options);
  return theme;
}

/** A custom transition that records its context and adds one stylesheet. */
function recorder() {
  const contexts: TransitionContext[] = [];
  const fn = vi.fn((context: TransitionContext) => {
    contexts.push(context);
    context.addStyles(`/* ${contexts.length} */`);
  });
  return { fn, contexts };
}

beforeEach(() => {
  resetDocument();
  mockAnimate();
});
afterEach(() => {
  theme?.destroy();
  theme = undefined;
  removeViewTransitions();
});

describe('starting a transition', () => {
  it('updates state at once and the page inside the transition', () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const t = create();
    const fn = vi.fn();
    t.subscribe(fn);

    t.set('dark');
    expect(vt.start).toHaveBeenCalledTimes(1);
    expect(t.mode).toBe('dark');
    expect(t.effective).toBe('dark');
    expect(fn).toHaveBeenCalledWith({ mode: 'dark', effective: 'dark' });
    expect(html.getAttribute('data-theme')).toBe('light');

    vt.last!.update();
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(html.style.colorScheme).toBe('dark');
  });

  it('passes the switch, direction and trigger position to the transition', () => {
    mockSystem(false);
    mockViewTransitions();
    const { fn, contexts } = recorder();
    const t = create({ transition: fn });
    t.set('dark', buttonAt(300, 40));
    expect(contexts[0]).toMatchObject({
      from: 'light',
      to: 'dark',
      darker: true,
      origin: { x: 300, y: 40 },
    });
    t.set('light');
    expect(contexts[1]).toMatchObject({ from: 'dark', to: 'light', darker: false, origin: null });
  });

  it('lets light count as the darker theme', () => {
    mockSystem(false);
    mockViewTransitions();
    const { fn, contexts } = recorder();
    const t = create({ transition: fn, darker: 'light' });
    t.set('dark');
    expect(contexts[0]!.darker).toBe(false);
  });

  it('resolves ready once the snapshots exist', async () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const { fn, contexts } = recorder();
    const t = create({ transition: fn });
    t.set('dark');
    const ready = vi.fn();
    void contexts[0]!.ready.then(ready);
    await flush();
    expect(ready).not.toHaveBeenCalled();
    vt.last!.update();
    await flush();
    expect(ready).toHaveBeenCalled();
  });

  it('aborts the signal when the transition finishes', async () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const { fn, contexts } = recorder();
    const t = create({ transition: fn });
    t.set('dark');
    expect(contexts[0]!.signal.aborted).toBe(false);
    vt.last!.finish();
    await flush();
    expect(contexts[0]!.signal.aborted).toBe(true);
  });

  it('aborts the signal before skipping', () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const { fn, contexts } = recorder();
    const t = create({ transition: fn });
    t.set('dark');
    const first = vt.last!;
    const abortedAtSkip: boolean[] = [];
    first.skipTransition.mockImplementation(() => {
      abortedAtSkip.push(contexts[0]!.signal.aborted);
    });
    t.set('light');
    expect(abortedAtSkip[0]).toBe(true);
  });

  it('rejects an unknown transition name', () => {
    expect(() => createTheme({ transition: 'spin' as never })).toThrow(TypeError);
  });
});

describe('instant switches', () => {
  it('does not animate when the theme on the page stays the same', () => {
    mockSystem(true);
    const vt = mockViewTransitions();
    const t = create();
    t.set('dark');
    t.set('auto');
    expect(vt.start).not.toHaveBeenCalled();
  });

  it('does not animate with reduced motion', () => {
    mockSystem(false, { reducedMotion: true });
    const vt = mockViewTransitions();
    const t = create();
    t.set('dark');
    expect(vt.start).not.toHaveBeenCalled();
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('does not animate without the View Transitions API', () => {
    mockSystem(false);
    const t = create();
    expect('startViewTransition' in document).toBe(false);
    t.set('dark');
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('does not animate with transition none', () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const t = create({ transition: 'none' });
    t.set('dark');
    expect(vt.start).not.toHaveBeenCalled();
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('switches instantly if startViewTransition throws', () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    vt.start.mockImplementation(() => {
      throw new DOMException('hidden', 'InvalidStateError');
    });
    const t = create();
    t.set('dark');
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('does not animate system changes, and skips a running transition for them', () => {
    const system = mockSystem(false);
    const vt = mockViewTransitions();
    const t = create();
    system.setDark(true);
    expect(vt.start).not.toHaveBeenCalled();
    expect(html.getAttribute('data-theme')).toBe('dark');

    t.set('light');
    const running = vt.last!;
    t.set('auto');
    const toAuto = vt.last!;
    expect(running.skipped).toBe(true);
    system.setDark(false);
    expect(toAuto.skipped).toBe(true);
    expect(vt.start).toHaveBeenCalledTimes(2);
    expect(html.getAttribute('data-theme')).toBe('light');
  });

  it('does not animate changes from other tabs, and skips a running transition for them', () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const t = create();
    t.set('dark');
    const running = vt.last!;
    otherTabWrites('theme', 'light');
    expect(running.skipTransition).toHaveBeenCalled();
    expect(vt.start).toHaveBeenCalledTimes(1);
    expect(t.effective).toBe('light');
    expect(html.getAttribute('data-theme')).toBe('light');
  });
});

describe('rapid toggling', () => {
  it('skips the running transition before starting the next', () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const t = create();
    t.set('dark');
    const first = vt.last!;
    const startsBeforeSkip: number[] = [];
    first.skipTransition.mockImplementation(() => {
      startsBeforeSkip.push(vt.start.mock.calls.length);
    });
    t.set('light');
    // The controller skipped it before starting the next one.
    expect(startsBeforeSkip[0]).toBe(1);
    expect(vt.start).toHaveBeenCalledTimes(2);
  });

  it('ends on the last choice, with only the last transition still running', async () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const t = create();
    const clicks = ['dark', 'light', 'dark', 'auto', 'dark', 'light', 'dark'] as const;
    for (const mode of clicks) t.set(mode);
    await flush();

    expect(t.mode).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    const running = vt.started.filter((v) => !v.ended);
    expect(running).toEqual([vt.last]);
    for (const v of vt.started.slice(0, -1)) expect(v.skipped).toBe(true);

    vt.last!.update();
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  it('keeps the new transition styles when a skipped one cleans up late', async () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const { fn, contexts } = recorder();
    const pageSheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [pageSheet];
    const t = create({ transition: fn });

    t.set('dark');
    vt.last!.update();
    const [, firstSheet] = document.adoptedStyleSheets;
    expect(firstSheet).toBeDefined();

    t.set('light');
    const [, secondSheet] = document.adoptedStyleSheets;
    // The first transition's finished promise settles after the second has
    // started. Its cleanup must not touch the second one's styles.
    await flush();
    expect(document.adoptedStyleSheets).toEqual([pageSheet, secondSheet]);
    expect(secondSheet).not.toBe(firstSheet);

    // A stale context can no longer add styles.
    contexts[0]!.addStyles('/* late */');
    expect(document.adoptedStyleSheets).toEqual([pageSheet, secondSheet]);

    vt.last!.finish();
    await flush();
    expect(document.adoptedStyleSheets).toEqual([pageSheet]);
  });

  it('applies the latest theme even when a skipped update runs late', () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const t = create();
    t.set('dark');
    const first = vt.last!;
    t.set('light');
    // The skipped transition's update ran when it was skipped, and it applied
    // the current state, not the one it was started for.
    expect(first.updated).toBe(true);
    expect(html.getAttribute('data-theme')).toBe('light');
    vt.last!.update();
    expect(html.getAttribute('data-theme')).toBe('light');
  });

  it('keeps working after many quick switches', async () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const t = create();
    for (let i = 0; i < 50; i++) {
      t.set(i % 2 ? 'light' : 'dark');
      if (i % 3 === 0) vt.last!.update();
      if (i % 7 === 0) await flush();
    }
    vt.last!.finish();
    await flush();
    expect(t.mode).toBe('light');
    expect(html.getAttribute('data-theme')).toBe('light');
    expect(document.adoptedStyleSheets).toHaveLength(0);
    expect(vt.started.every((v) => v.ended)).toBe(true);
  });
});

describe('cleanup', () => {
  it('removes its styles when it finishes', async () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const t = create();
    t.set('dark');
    expect(document.adoptedStyleSheets.length).toBeGreaterThan(0);
    vt.last!.finish();
    await flush();
    expect(document.adoptedStyleSheets).toHaveLength(0);
  });

  it('skips the transition and still switches if a custom transition throws', () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const error = new Error('broken');
    const reported = vi.fn();
    vi.stubGlobal('reportError', reported);
    const t = create({
      transition: (context) => {
        context.addStyles('/* broken */');
        throw error;
      },
    });
    expect(() => t.set('dark')).not.toThrow();
    expect(reported).toHaveBeenCalledWith(error);
    expect(vt.last!.skipped).toBe(true);
    expect(html.getAttribute('data-theme')).toBe('dark');
    expect(document.adoptedStyleSheets).toHaveLength(0);
  });

  it('skips a running transition on destroy', async () => {
    mockSystem(false);
    const vt = mockViewTransitions();
    const t = create();
    t.set('dark');
    t.destroy();
    expect(vt.last!.skipped).toBe(true);
    expect(html.getAttribute('data-theme')).toBe('dark');
    await flush();
    expect(document.adoptedStyleSheets).toHaveLength(0);
  });
});
