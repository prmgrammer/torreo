import type { Theme } from './shared.js';

export interface TransitionContext {
  /** The theme on the page before the switch. For `animate()`, the current theme. */
  from: Theme;
  /** The theme after the switch. For `animate()`, the current theme. */
  to: Theme;
  /**
   * True when `to` is the darker theme (see the controller's `darker` option),
   * or, for `animate()`, the `darker` it was given.
   */
  darker: boolean;
  /** Centre of the element that triggered the switch, in viewport pixels, or null. */
  origin: { x: number; y: number } | null;
  /**
   * Resolves when the snapshots exist and can be animated. Never rejects: if the
   * transition ends or is skipped first, it never settles.
   */
  ready: Promise<void>;
  /**
   * Aborted when this transition finishes or is skipped, before the browser
   * removes the snapshots. Cancel your animations when it fires.
   */
  signal: AbortSignal;
  /** The underlying view transition. */
  viewTransition: ViewTransition;
  /** Add CSS for this transition only. It is removed when the transition finishes or is skipped. */
  addStyles(css: string): void;
}

/**
 * A custom transition. It is called right after the view transition starts, so
 * styles added with `addStyles` are in place before the snapshots render.
 */
export type TransitionFunction = (context: TransitionContext) => void;

export type TransitionName = 'pour' | 'fade' | 'none';

// Pour geometry, in percent of the viewport.
const AMPLITUDE = 1.4;
const WAVES = 2.5;
const STREAM_WIDTH = 1.4;
const STEP = 2.5;
/** How far the stream reaches below the surface, so there's never a gap. */
const OVERLAP = 0.5;
const OUTSIDE_LEFT = -1;
const OUTSIDE_RIGHT = 101;
const OUTSIDE_TOP = -1;
const OUTSIDE_BOTTOM = 110;
const SAMPLES = 40;
const EASING = 'cubic-bezier(.42,0,.25,1)';

/** [offset, level, wave phase, stream width, stream bottom] */
type Key = readonly [number, number, number, number, number];

const POUR_KEYS: readonly Key[] = [
  [0, 106, 0, 1.4, 0],
  [0.2, 104, 0.8, 1.4, 104],
  [0.85, 6, 3.4, 1.1, 104],
  [1, -6, 4.2, 0, 104],
];

const DRAIN_KEYS: readonly Key[] = [
  [0, -6, 0, 0, 0],
  [1, 106, 3.6, 0, 0],
];

const POUR_MS = 1200;
const DRAIN_MS = 950;

const SNAPSHOTS = '::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}';
const OLD_ON_TOP = '::view-transition-old(root){z-index:1}';

function at(keys: readonly Key[], t: number): Key {
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!;
    const b = keys[i]!;
    if (t <= b[0]) {
      const k = (t - a[0]) / (b[0] - a[0]);
      return a.map((v, j) => v + (b[j]! - v) * k) as unknown as Key;
    }
  }
  return keys[keys.length - 1]!;
}

const pct = (n: number) => `${n.toFixed(2)}%`;

/**
 * The liquid as a clip-path polygon: everything below a wavy surface at `level`,
 * plus a stream `width` wide centred on `x`, falling from the top to `bottom`.
 *
 * A polygon is one outline, so the stream has to be joined to the liquid. The
 * join runs just outside the box (along its left and top edges), and the stream
 * stops just below the surface instead of running through the liquid. That keeps
 * every doubled-back or zero-width edge out of sight: browsers can draw those as
 * hairline seams.
 *
 * The point count is fixed, so the browser can interpolate between any frames.
 */
export function liquid(level: number, phase: number, x: number, width: number, bottom: number): string {
  const y = (px: number) => level + AMPLITUDE * Math.sin((px / 100) * WAVES * 2 * Math.PI + phase);
  const left = x - width / 2;
  const right = x + width / 2;
  const streamBottom = Math.min(bottom, Math.max(y(left), y(right)) + OVERLAP);
  // Both loops run clockwise, so where the stream meets the liquid they merge.
  const points: [number, number][] = [
    [OUTSIDE_LEFT, OUTSIDE_BOTTOM],
    [OUTSIDE_LEFT, OUTSIDE_TOP],
    [right, OUTSIDE_TOP],
    [right, streamBottom],
    [left, streamBottom],
    [left, OUTSIDE_TOP],
    [OUTSIDE_LEFT, OUTSIDE_TOP],
    [OUTSIDE_LEFT, y(0)],
  ];
  for (let px = 0; px <= 100; px += STEP) points.push([px, y(px)]);
  points.push([OUTSIDE_RIGHT, y(100)], [OUTSIDE_RIGHT, OUTSIDE_BOTTOM]);
  return `polygon(${points.map(([a, b]) => `${pct(a)} ${pct(b)}`).join(', ')})`;
}

function frames(keys: readonly Key[], x: number): Keyframe[] {
  const result: Keyframe[] = [];
  for (let i = 0; i <= SAMPLES; i++) {
    const offset = i / SAMPLES;
    const [, level, phase, width, bottom] = at(keys, offset);
    result.push({ offset, clipPath: liquid(level, phase, x, width, bottom) });
  }
  return result;
}

/**
 * Pour (to the darker theme): a stream falls from the trigger, then the new theme
 * rises from the bottom behind a wavy surface. Drain (to the lighter theme): the
 * old theme's surface falls to the bottom, uncovering the new one.
 */
export const pour: TransitionFunction = (context) => {
  const filling = context.darker;
  context.addStyles(filling ? SNAPSHOTS : SNAPSHOTS + OLD_ON_TOP);
  const width = window.innerWidth || 1;
  const x = filling && context.origin ? (context.origin.x / width) * 100 : 50;
  const stream = Math.min(Math.max(x, STREAM_WIDTH), 100 - STREAM_WIDTH);
  void context.ready.then(() => {
    if (context.signal.aborted) return;
    const animation = document.documentElement.animate(frames(filling ? POUR_KEYS : DRAIN_KEYS, stream), {
      duration: filling ? POUR_MS : DRAIN_MS,
      easing: EASING,
      fill: 'both',
      pseudoElement: filling ? '::view-transition-new(root)' : '::view-transition-old(root)',
    });
    context.signal.addEventListener('abort', () => animation.cancel(), { once: true });
  });
};

/** A plain cross-fade between the themes. */
export const fade: TransitionFunction = (context) => {
  context.addStyles(
    '::view-transition-old(root),::view-transition-new(root){animation-duration:300ms}',
  );
};
