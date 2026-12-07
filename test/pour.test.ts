import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTheme, type ThemeController } from '../src/controller.js';
import { liquid } from '../src/transitions.js';
import {
  buttonAt,
  flush,
  mockAnimate,
  mockSystem,
  mockViewTransitions,
  removeViewTransitions,
  resetDocument,
} from './helpers.js';

const html = document.documentElement;
let theme: ThemeController | undefined;

function points(clipPath: string): Point[] {
  const inner = /^polygon\((.*)\)$/.exec(clipPath)![1]!;
  return inner.split(', ').map((pair) => pair.split(' ').map(parseFloat) as Point);
}

type Point = [number, number];

/** The stream's left and right edges, from its corners above the box. */
function streamEdges(p: Point[]): [number, number] {
  return [p[5]![0], p[2]![0]];
}

const streamBottom = (p: Point[]) => p[3]![1];

/** The sampled surface, left to right across the box. */
const surfaceOf = (p: Point[]) => p.slice(8, -2);

const inBox = ([x, y]: Point) => x > 0 && x < 100 && y > 0 && y < 100;

/** Nonzero winding number of `polygon` around `point`. */
function winding(polygon: Point[], [px, py]: Point): number {
  let w = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i]!;
    const [x2, y2] = polygon[(i + 1) % polygon.length]!;
    if (y1 <= py && y2 > py && (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1) > 0) w++;
    else if (y1 > py && y2 <= py && (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1) < 0) w--;
  }
  return w;
}

/** Surface height at x, interpolated between the sampled points. */
function surfaceAt(p: Point[], x: number): number {
  const s = surfaceOf(p);
  for (let i = 1; i < s.length; i++) {
    const [x1, y1] = s[i - 1]!;
    const [x2, y2] = s[i]!;
    if (x <= x2) return y1 + ((y2 - y1) * (x - x1)) / (x2 - x1);
  }
  return s.at(-1)![1];
}

/** Every grid point in the box is filled exactly when it's under the surface or in the stream. */
function expectFillsCorrectly(p: Point[]) {
  const [left, right] = streamEdges(p);
  const bottom = streamBottom(p);
  for (let gx = 0.37; gx < 100; gx += 1.3) {
    for (let gy = 0.29; gy < 100; gy += 1.7) {
      const inStream = gx > left && gx < right && gy < bottom;
      const expected = gy > surfaceAt(p, gx) || inStream;
      expect(winding(p, [gx, gy]) !== 0, `at ${gx.toFixed(2)}, ${gy.toFixed(2)}`).toBe(expected);
    }
  }
}

/** No edge inside the box doubles back on itself or lies on another edge. */
function expectNoSeamsInBox(p: Point[]) {
  const key = ([a, b]: Point, [c, d]: Point) => {
    const [m, n] = [`${a},${b}`, `${c},${d}`].sort();
    return `${m}|${n}`;
  };
  const seen = new Map<string, number>();
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    if (a[0] === b[0] && a[1] === b[1]) continue;
    const k = key(a, b);
    seen.set(k, (seen.get(k) ?? 0) + 1);
    // An edge from a point back to the previous one's line is a zero-width spike.
    const c = p[(i + 2) % p.length]!;
    const doublesBack =
      (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) === 0 &&
      (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0;
    if (doublesBack) {
      const visible = [a, b, c].some(inBox);
      expect(visible, `spike at ${a} → ${b} → ${c}`).toBe(false);
    }
  }
  for (const [k, n] of seen) {
    if (n < 2) continue;
    const ends = k.split('|').map((s) => s.split(',').map(Number) as Point);
    expect(ends.some(inBox), `edge ${k} drawn ${n} times`).toBe(false);
  }
}

/** Start a switch and let the fake browser reach `ready`. Returns the animate call. */
async function animateSwitch(to: 'light' | 'dark', trigger: Element | null = null) {
  const { animate } = mockAnimate();
  const replaceSync = vi.spyOn(CSSStyleSheet.prototype, 'replaceSync');
  const vt = mockViewTransitions();
  theme!.set(to, trigger);
  vt.last!.update();
  await flush();
  expect(animate).toHaveBeenCalledTimes(1);
  const [keyframes, options] = animate.mock.calls[0]!;
  const css = replaceSync.mock.calls.map(([text]) => text).join('\n');
  return { keyframes: keyframes as Keyframe[], options: options as KeyframeAnimationOptions, css };
}

beforeEach(() => {
  resetDocument();
  vi.stubGlobal('innerWidth', 1000);
});
afterEach(() => {
  theme?.destroy();
  theme = undefined;
  removeViewTransitions();
});

describe('liquid', () => {
  it('has the same number of points for every level and stream position', () => {
    const counts = new Set(
      [106, 50, 0, -6].flatMap((level) =>
        [2, 30, 98].map((x) => points(liquid(level, level / 10, x, 1.4, 104)).length),
      ),
    );
    expect(counts.size).toBe(1);
  });

  it('fills everything below a wavy surface', () => {
    const p = points(liquid(50, 0, 50, 0, 0));
    const surface = surfaceOf(p);
    expect(surface[0]![0]).toBe(0);
    expect(surface.at(-1)![0]).toBe(100);
    for (const [, y] of surface) {
      expect(y).toBeGreaterThanOrEqual(50 - 1.41);
      expect(y).toBeLessThanOrEqual(50 + 1.41);
    }
    const ys = surface.map(([, y]) => y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(2);
    expectFillsCorrectly(p);
  });

  it('draws the stream from above the box down to its bottom, centred on x', () => {
    const p = points(liquid(106, 0, 30, 1.4, 40));
    expect(streamEdges(p)).toEqual([29.3, 30.7]);
    expect(streamBottom(p)).toBe(40);
    expect(p[2]![1]).toBeLessThan(0);
    expectFillsCorrectly(p);
  });

  it('stops the stream just below the surface instead of running through the liquid', () => {
    const p = points(liquid(50, 1, 30, 1.4, 104));
    expect(streamBottom(p)).toBeGreaterThan(Math.max(surfaceAt(p, 29.3), surfaceAt(p, 30.7)));
    expect(streamBottom(p)).toBeLessThan(52.5);
    expectFillsCorrectly(p);
  });

  it('keeps seams out of the box at every stage', () => {
    for (const [level, width, bottom] of [
      [106, 1.4, 0],
      [104, 1.4, 60],
      [50, 1.4, 104],
      [6, 1.1, 104],
      [1, 0.2, 104],
      [-6, 0, 104],
      [50, 0, 0],
    ] as const) {
      const p = points(liquid(level, 1.3, 42, width, bottom));
      expectNoSeamsInBox(p);
      expectFillsCorrectly(p);
    }
  });
});

describe('pour', () => {
  beforeEach(() => {
    mockSystem(false);
    theme = createTheme();
  });

  it('fills the new snapshot from the bottom when switching to dark', async () => {
    const { keyframes, options, css } = await animateSwitch('dark', buttonAt(250, 30));
    expect(options).toMatchObject({
      duration: 1200,
      easing: 'cubic-bezier(.42,0,.25,1)',
      fill: 'both',
      pseudoElement: '::view-transition-new(root)',
    });
    expect(css).toContain('animation:none');
    expect(css).not.toContain('z-index');

    const first = points(keyframes[0]!.clipPath as string);
    const last = points(keyframes.at(-1)!.clipPath as string);
    // Starts below the bottom edge and ends above the top.
    expect(Math.min(...surfaceOf(first).map(([, y]) => y))).toBeGreaterThan(100);
    expect(Math.max(...surfaceOf(last).map(([, y]) => y))).toBeLessThan(0);
    // The stream falls from the button's centre: 250px of 1000px.
    const stream = points(keyframes[Math.round(keyframes.length * 0.2)]!.clipPath as string);
    expect(streamEdges(stream)).toEqual([24.3, 25.7]);
  });

  it('fills correctly and keeps seams out of the box in every frame', async () => {
    const pour = await animateSwitch('dark', buttonAt(731, 30));
    for (const k of pour.keyframes) {
      const p = points(k.clipPath as string);
      expectNoSeamsInBox(p);
      expectFillsCorrectly(p);
    }
  });

  it('uses keyframes with matching point counts and evenly spread offsets', async () => {
    const { keyframes } = await animateSwitch('dark');
    const counts = new Set(keyframes.map((k) => points(k.clipPath as string).length));
    expect(counts.size).toBe(1);
    expect(keyframes[0]!.offset).toBe(0);
    expect(keyframes.at(-1)!.offset).toBe(1);
  });

  it('thins the stream to nothing by the end', async () => {
    const { keyframes } = await animateSwitch('dark', buttonAt(500, 30));
    const last = points(keyframes.at(-1)!.clipPath as string);
    const [left, right] = streamEdges(last);
    expect(left).toBe(right);
  });

  it('centres the stream when there is no trigger', async () => {
    const { keyframes } = await animateSwitch('dark');
    const stream = points(keyframes[Math.round(keyframes.length * 0.5)]!.clipPath as string);
    const [left, right] = streamEdges(stream);
    expect((left + right) / 2).toBeCloseTo(50, 1);
  });

  it('drains the old snapshot, on top, when switching to light', async () => {
    theme!.destroy();
    localStorage.setItem('theme', 'dark');
    theme = createTheme();
    const { keyframes, options, css } = await animateSwitch('light', buttonAt(250, 30));
    expect(options).toMatchObject({ duration: 950, pseudoElement: '::view-transition-old(root)' });
    expect(css).toContain('::view-transition-old(root){z-index:1}');
    const first = points(keyframes[0]!.clipPath as string);
    const last = points(keyframes.at(-1)!.clipPath as string);
    expect(Math.max(...surfaceOf(first).map(([, y]) => y))).toBeLessThan(0);
    expect(Math.min(...surfaceOf(last).map(([, y]) => y))).toBeGreaterThan(100);
    // No stream: it has no width.
    const [left, right] = streamEdges(first);
    expect(left).toBe(right);
    for (const k of keyframes) {
      const p = points(k.clipPath as string);
      expectNoSeamsInBox(p);
      expectFillsCorrectly(p);
    }
  });

  it('does not animate a skipped transition', async () => {
    const { animate } = mockAnimate();
    const vt = mockViewTransitions();
    theme!.set('dark');
    theme!.set('light');
    vt.last!.update();
    await flush();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0]![1]).toMatchObject({ pseudoElement: '::view-transition-old(root)' });
  });
});

describe('cancelling', () => {
  beforeEach(() => {
    mockSystem(false);
    theme = createTheme();
  });

  it('cancels its animation before the browser skips the transition', async () => {
    const { animations } = mockAnimate();
    const vt = mockViewTransitions();
    theme!.set('dark');
    const first = vt.last!;
    first.update();
    await flush();
    expect(animations).toHaveLength(1);
    first.skipTransition.mockImplementation(() => {
      expect(animations[0]!.cancel).toHaveBeenCalled();
    });
    theme!.set('light');
    expect(first.skipTransition).toHaveBeenCalled();
    expect(animations[0]!.cancel).toHaveBeenCalledTimes(1);
  });

  it('cancels its animation when it finishes', async () => {
    const { animations } = mockAnimate();
    const vt = mockViewTransitions();
    theme!.set('dark');
    vt.last!.update();
    await flush();
    expect(animations[0]!.cancel).not.toHaveBeenCalled();
    vt.last!.finish();
    await flush();
    expect(animations[0]!.cancel).toHaveBeenCalledTimes(1);
  });

  it('never animates once skipped, even if ready had already resolved', async () => {
    const { animate } = mockAnimate();
    const vt = mockViewTransitions();
    theme!.set('dark');
    vt.last!.update();
    // ready has resolved, but the animation callback hasn't run yet.
    theme!.set('auto');
    vt.last!.update();
    await flush();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0]![1]).toMatchObject({ pseudoElement: '::view-transition-old(root)' });
  });
});

describe('fade', () => {
  it('only sets the cross-fade duration', async () => {
    mockSystem(false);
    theme = createTheme({ transition: 'fade' });
    const animate = vi.spyOn(html, 'animate');
    const replaceSync = vi.spyOn(CSSStyleSheet.prototype, 'replaceSync');
    const vt = mockViewTransitions();
    theme.set('dark');
    vt.last!.update();
    await flush();
    expect(animate).not.toHaveBeenCalled();
    expect(replaceSync.mock.calls[0]![0]).toContain('animation-duration:300ms');
  });
});
