export interface TransformState {
  x: number;
  y: number;
  rot: number;
  scale?: number;
  opacity?: number;
}

export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass?: number;
  durationMs?: number;
  samples?: number;
}

export interface CompositorAnimHandle {
  finished: Promise<void>;
  stop(): void;
}

const DEFAULT_SAMPLES = 16;
const MIN_SPRING_DURATION_MS = 280;
const MAX_SPRING_DURATION_MS = 750;

/**
 * Formats a transform state with a consistent 3-function list
 * (`translate3d`, `rotate`, `scale`) so Chromium & Gecko interpolate
 * every WAAPI keyframe on the GPU compositor without matrix fallback.
 */
export function formatTransform(state: TransformState): string {
  const scale = state.scale ?? 1;
  return `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0) rotate(${state.rot.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
}

/**
 * Estimates a natural settling duration (ms) for a damped harmonic spring
 * so the analytic envelope decays below ~0.5% before the final keyframe.
 */
export function estimateSpringDurationMs(config: SpringConfig): number {
  if (config.durationMs && Number.isFinite(config.durationMs) && config.durationMs > 0) {
    return config.durationMs;
  }
  const mass = config.mass && config.mass > 0 ? config.mass : 1;
  const stiffness = config.stiffness > 0 ? config.stiffness : 240;
  const damping = config.damping > 0 ? config.damping : 26;

  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  // Effective exponential decay rate (slow root when overdamped, envelope rate otherwise).
  const decayRate = zeta > 1 ? omega0 * (zeta - Math.sqrt(zeta * zeta - 1)) : zeta * omega0;
  if (decayRate <= 0.001) return MAX_SPRING_DURATION_MS;

  const rawMs = Math.round((5.3 / decayRate) * 1000);
  return Math.max(MIN_SPRING_DURATION_MS, Math.min(MAX_SPRING_DURATION_MS, rawMs));
}

/**
 * Analytically evaluates unit-step spring progress p(t) in [0 -> ~1] for a
 * damped harmonic oscillator with u(0) = 1, u'(0) = 0 settling toward 0.
 */
function evaluateSpringProgress(
  tSec: number,
  stiffness: number,
  damping: number,
  mass: number,
): number {
  if (tSec <= 0) return 0;

  const omega0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));

  let displacement: number;
  if (zeta < 1 - 1e-6) {
    // Underdamped: smooth damped oscillation
    const omegaD = omega0 * Math.sqrt(1 - zeta * zeta);
    const decay = Math.exp(-zeta * omega0 * tSec);
    displacement =
      decay * (Math.cos(omegaD * tSec) + ((zeta * omega0) / omegaD) * Math.sin(omegaD * tSec));
  } else if (Math.abs(zeta - 1) <= 1e-6) {
    // Critically damped
    displacement = Math.exp(-omega0 * tSec) * (1 + omega0 * tSec);
  } else {
    // Overdamped
    const root = Math.sqrt(zeta * zeta - 1);
    const r1 = -omega0 * (zeta - root);
    const r2 = -omega0 * (zeta + root);
    displacement = (r2 * Math.exp(r1 * tSec) - r1 * Math.exp(r2 * tSec)) / (r2 - r1);
  }

  return 1 - displacement;
}

/**
 * Analytically integrates a damped harmonic oscillator into static WAAPI keyframes
 * so spring animations execute 100% on the browser GPU compositor thread with zero
 * main-thread per-frame JS work.
 */
export function buildSpringKeyframes(
  from: TransformState,
  to: TransformState,
  config: SpringConfig,
): Keyframe[] {
  const samples = Math.max(2, Math.round(config.samples ?? DEFAULT_SAMPLES));
  const mass = config.mass && config.mass > 0 ? config.mass : 1;
  const stiffness = config.stiffness > 0 ? config.stiffness : 240;
  const damping = config.damping > 0 ? config.damping : 26;
  const durationSec = estimateSpringDurationMs(config) / 1000;

  const fromScale = from.scale ?? 1;
  const toScale = to.scale ?? 1;
  const hasOpacity = from.opacity !== undefined || to.opacity !== undefined;
  const fromOpacity = from.opacity ?? 1;
  const toOpacity = to.opacity ?? 1;

  const keyframes: Keyframe[] = new Array<Keyframe>(samples);

  for (let i = 0; i < samples; i++) {
    let p: number;
    if (i === 0) {
      p = 0;
    } else if (i === samples - 1) {
      p = 1;
    } else {
      const tSec = (i / (samples - 1)) * durationSec;
      p = evaluateSpringProgress(tSec, stiffness, damping, mass);
    }

    const state: TransformState = {
      x: i === 0 ? from.x : i === samples - 1 ? to.x : from.x + (to.x - from.x) * p,
      y: i === 0 ? from.y : i === samples - 1 ? to.y : from.y + (to.y - from.y) * p,
      rot: i === 0 ? from.rot : i === samples - 1 ? to.rot : from.rot + (to.rot - from.rot) * p,
      scale:
        i === 0
          ? fromScale
          : i === samples - 1
            ? toScale
            : fromScale + (toScale - fromScale) * p,
    };

    const frame: Keyframe = { transform: formatTransform(state) };
    if (hasOpacity) {
      const linearT = i / (samples - 1);
      const rawOpacity =
        i === 0
          ? fromOpacity
          : i === samples - 1
            ? toOpacity
            : fromOpacity + (toOpacity - fromOpacity) * Math.min(1, linearT * 1.4);
      frame.opacity = Number(Math.max(0, Math.min(1, rawOpacity)).toFixed(3));
    }

    keyframes[i] = frame;
  }

  return keyframes;
}

/**
 * Runs a single browser-native WAAPI compositor animation on `el` with safe
 * fallback when `Element.prototype.animate` is absent (jsdom/node) and
 * AbortError-safe settlement.
 */
export function runWaapi(
  el: HTMLElement,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): CompositorAnimHandle {
  if (typeof el.animate !== 'function') {
    const last = keyframes[keyframes.length - 1];
    if (options.fill === 'forwards' && last) {
      if (typeof last.transform === 'string') el.style.transform = last.transform;
      if (last.opacity !== undefined) el.style.opacity = String(last.opacity);
    }
    return {
      finished: Promise.resolve(),
      stop() {
        // No-op in environments without WAAPI.
      },
    };
  }

  const anim = el.animate(keyframes, options);
  const finished = anim.finished.then(
    () => undefined,
    () => undefined,
  );

  return {
    finished,
    stop() {
      try {
        anim.cancel();
      } catch {
        // Ignore if already cancelled or detached.
      }
    },
  };
}

/**
 * Runs a single analytically sampled spring animation on `el` via WAAPI.
 * Optionally cancels a previous handle (`options.cancel`) before starting.
 */
export function runSpring(
  el: HTMLElement,
  from: TransformState,
  to: TransformState,
  config: SpringConfig,
  options?: { easing?: string; fill?: FillMode; cancel?: CompositorAnimHandle | null },
): CompositorAnimHandle {
  options?.cancel?.stop();
  const keyframes = buildSpringKeyframes(from, to, config);
  const duration = estimateSpringDurationMs(config);
  return runWaapi(el, keyframes, {
    duration,
    easing: options?.easing ?? 'linear',
    fill: options?.fill ?? 'forwards',
  });
}

/** Runs a single-layer opacity fade on `el` via WAAPI. */
export function runFade(
  el: HTMLElement,
  fromOpacity: number,
  toOpacity: number,
  durationMs = 180,
  easing = 'ease-out',
): CompositorAnimHandle {
  return runWaapi(
    el,
    [{ opacity: fromOpacity }, { opacity: toOpacity }],
    { duration: durationMs, easing, fill: 'forwards' },
  );
}

/** Combines multiple concurrent WAAPI handles into one unified handle. */
export function combineHandles(handles: readonly CompositorAnimHandle[]): CompositorAnimHandle {
  return {
    finished: Promise.all(handles.map((h) => h.finished)).then(() => undefined),
    stop() {
      for (const h of handles) {
        h.stop();
      }
    },
  };
}
