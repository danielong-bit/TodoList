import { useEffect, useRef } from 'react';
import type { Transition } from 'framer-motion';

/**
 * Apple WWDC 2018 "Designing Fluid Interfaces" Spring Physics Engine
 *
 * Governed by the 2nd-order damped harmonic oscillator:
 *   m * x'' + c * x' + k * x = 0
 * where damping coefficient c = 2 * zeta * sqrt(k * m).
 *
 * - zeta = 1.0 (critically damped): default for UI transitions — stops cleanly with zero wobble
 *   at rest, yet naturally overshoots and rebounds when injected with high release velocity.
 * - zeta = 0.80–0.86 (lightly underdamped): subtle tactile squeeze & rebound at boundaries or
 *   sheet dismissals (Apple Music sheet feel).
 */

export interface SpringSpec {
  stiffness: number;
  damping: number;
  mass: number;
  dampingRatio: number;
}

/** Compute exact physical damping c = 2 * zeta * sqrt(k * m). */
export function createSpringSpec(
  stiffness: number,
  dampingRatio = 1.0,
  mass = 1.0
): SpringSpec {
  const damping = Number((2 * dampingRatio * Math.sqrt(stiffness * mass)).toFixed(2));
  return { stiffness, damping, mass, dampingRatio };
}

/** Build a Framer Motion spring Transition from stiffness, damping ratio (zeta), and mass. */
export function createFramerSpring(
  stiffness: number,
  dampingRatio = 1.0,
  mass = 1.0,
  extra?: Partial<Transition>
): Transition {
  const { damping } = createSpringSpec(stiffness, dampingRatio, mass);
  return {
    type: 'spring',
    stiffness,
    damping,
    mass,
    restDelta: 0.001,
    restSpeed: 0.01,
    ...extra,
  };
}

/** Default critically damped spring (zeta = 1.0): drawers, modals, cards, fluid state transitions. */
export const FLUID_SPRING_CRITICAL: Transition = createFramerSpring(360, 1.0, 1.0);

/** Snappy critically damped spring (zeta = 1.0): popovers, dock menus, segmented tabs, dropdowns. */
export const FLUID_SPRING_SNAPPY: Transition = createFramerSpring(500, 1.0, 1.0);

/** List & layout critically damped spring (zeta = 1.0): task items, reordering, list reveals. */
export const FLUID_SPRING_LIST: Transition = createFramerSpring(420, 1.0, 0.85);

/** Lightly underdamped tactile spring (zeta = 0.84): boundary snap-back, sheet dismiss rebound. */
export const FLUID_SPRING_SHEET: Transition = createFramerSpring(360, 0.84, 1.0);

/** Raw physical specs for the frame-rate-independent rAF spring integrator. */
export const WIDGET_FREE_SPRING = createSpringSpec(240, 1.0, 1.0);
export const WIDGET_BOUNDARY_SPRING = createSpringSpec(310, 0.82, 1.0);
export const OVERSCROLL_SPRING = createSpringSpec(320, 1.0, 1.0);

/**
 * Apple UIScrollView asymptotic rubber-band resistance:
 *   f(x, d, c) = (c * d * x) / (d + c * x)
 * Gives tactile elastic stretch beyond boundaries instead of a hard brick-wall clamp.
 */
export function rubberBandOffset(
  overshoot: number,
  dimension = 220,
  coefficient = 0.55
): number {
  const abs = Math.abs(overshoot);
  if (abs === 0) return 0;
  const sign = overshoot < 0 ? -1 : 1;
  const clamped = (coefficient * dimension * abs) / (dimension + coefficient * abs);
  return sign * clamped;
}

/** Clamp a scalar value inside [min, max], applying rubber-band resistance when outside bounds. */
export function rubberBandClamp(
  value: number,
  min: number,
  max: number,
  dimension = 220,
  coefficient = 0.55
): number {
  if (value < min) {
    return min + rubberBandOffset(value - min, dimension, coefficient);
  }
  if (value > max) {
    return max + rubberBandOffset(value - max, dimension, coefficient);
  }
  return value;
}

/**
 * Apple WWDC 2018 UIScrollView deceleration projection:
 * Predicts where an object with initial velocity (px/s) would naturally come to rest.
 *   decelerationRate = 0.996 (normal UIScrollView feel) or 0.990 (faster desktop settle).
 */
export function projectMomentum(
  velocityPxPerSec: number,
  decelerationRate = 0.993
): number {
  return (velocityPxPerSec / 1000) * decelerationRate / (1 - decelerationRate);
}

/**
 * Frame-rate-independent sub-stepped spring integration for m * x'' + c * x' + k * x = 0.
 * Preserves exact release velocity (px/s) and behaves identically on 60Hz, 120Hz, and 240Hz displays.
 */
export function integrateSpring1D(
  position: number,
  velocity: number,
  target: number,
  spec: SpringSpec,
  dtSec: number
): { position: number; velocity: number } {
  const clampedDt = Math.min(Math.max(dtSec, 0.001), 0.032);
  // Sub-step into <= 4ms slices for unconditional numerical stability at high stiffness
  const steps = Math.max(1, Math.ceil(clampedDt / 0.004));
  const h = clampedDt / steps;
  let x = position;
  let v = velocity;
  const { stiffness: k, damping: c, mass: m } = spec;

  for (let i = 0; i < steps; i++) {
    // Semi-implicit / RK2 midpoint step
    const a1 = (-k * (x - target) - c * v) / m;
    const xMid = x + v * (h * 0.5);
    const vMid = v + a1 * (h * 0.5);
    const a2 = (-k * (xMid - target) - c * vMid) / m;
    x += vMid * h;
    v += a2 * h;
  }

  return { position: x, velocity: v };
}

/**
 * Bas Ording-style boundary rubber-band overscroll hook for scrollable lists.
 * When the user scrolls past the top or bottom boundary via mouse wheel / trackpad / touch,
 * the inner content stretches smoothly with rubber-band resistance and returns via a
 * critically damped spring (zeta = 1.0) carrying release momentum — never feeling frozen.
 */
export function useOverscrollRubberBand(
  scrollContainerRef: React.RefObject<HTMLElement | null>,
  contentRef: React.RefObject<HTMLElement | null>,
  enabled = true
) {
  const stateRef = useRef({
    offset: 0,
    velocity: 0,
    rafId: null as number | null,
    wheelEndTimer: null as number | null,
    lastTime: 0,
    touchStartY: 0,
    lastTouchY: 0,
    lastTouchTime: 0,
    touchVelocity: 0,
    isTouchingEdge: false,
  });

  useEffect(() => {
    if (!enabled) return;
    const container = scrollContainerRef.current;
    const content = contentRef.current;
    if (!container || !content) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const s = stateRef.current;
    const MAX_RUBBER_PX = 42;

    const applyTransform = (val: number) => {
      const targetEl = contentRef.current;
      if (!targetEl) return;
      if (Math.abs(val) < 0.08) {
        targetEl.style.transform = '';
        targetEl.style.willChange = '';
      } else {
        targetEl.style.willChange = 'transform';
        targetEl.style.transform = `translate3d(0, ${val.toFixed(2)}px, 0)`;
      }
    };

    const stopSpring = () => {
      if (s.rafId !== null) {
        window.cancelAnimationFrame(s.rafId);
        s.rafId = null;
      }
    };

    const startReboundSpring = (initialVelocity = 0) => {
      stopSpring();
      s.velocity = initialVelocity;
      s.lastTime = performance.now();

      const tick = (now: number) => {
        const dt = (now - s.lastTime) / 1000;
        s.lastTime = now;

        const next = integrateSpring1D(
          s.offset,
          s.velocity,
          0,
          OVERSCROLL_SPRING,
          dt
        );
        s.offset = next.position;
        s.velocity = next.velocity;
        applyTransform(s.offset);

        if (Math.abs(s.offset) > 0.12 || Math.abs(s.velocity) > 2.5) {
          s.rafId = window.requestAnimationFrame(tick);
        } else {
          s.offset = 0;
          s.velocity = 0;
          s.rafId = null;
          applyTransform(0);
        }
      };

      s.rafId = window.requestAnimationFrame(tick);
    };

    const handleWheel = (e: WheelEvent) => {
      const el = scrollContainerRef.current;
      if (!el || Math.abs(e.deltaY) < 0.5) return;

      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const atTop = el.scrollTop <= 0.5;
      const atBottom = maxScroll <= 0.5 || el.scrollTop >= maxScroll - 0.5;
      const pushingTop = atTop && e.deltaY < 0;
      const pushingBottom = atBottom && e.deltaY > 0;

      if (!pushingTop && !pushingBottom) {
        // If user scrolls back away from boundary while stretched, let spring pull back immediately
        if (Math.abs(s.offset) > 0.5 && s.rafId === null) {
          startReboundSpring(0);
        }
        return;
      }

      stopSpring();
      if (s.wheelEndTimer !== null) {
        window.clearTimeout(s.wheelEndTimer);
      }

      // Accumulate raw virtual pull and map through rubber-band formula
      const deltaPull = -e.deltaY * 0.42;
      const nextRaw = s.offset + deltaPull;
      s.offset = Math.max(
        -MAX_RUBBER_PX,
        Math.min(MAX_RUBBER_PX, rubberBandOffset(nextRaw, 96, 0.55))
      );
      applyTransform(s.offset);

      // Hand instantaneous wheel impulse velocity to critically damped spring once wheel pauses
      const releaseVel = Math.max(-420, Math.min(420, deltaPull * 18));
      s.wheelEndTimer = window.setTimeout(() => {
        s.wheelEndTimer = null;
        startReboundSpring(releaseVel * 0.25);
      }, 65);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      stopSpring();
      s.touchStartY = e.touches[0].clientY;
      s.lastTouchY = s.touchStartY;
      s.lastTouchTime = performance.now();
      s.touchVelocity = 0;
      s.isTouchingEdge = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      const el = scrollContainerRef.current;
      if (!el || e.touches.length !== 1) return;
      const currentY = e.touches[0].clientY;
      const now = performance.now();
      const dy = currentY - s.lastTouchY;
      const dt = Math.max(4, now - s.lastTouchTime);
      s.touchVelocity = (dy / dt) * 1000;
      s.lastTouchY = currentY;
      s.lastTouchTime = now;

      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      const atTop = el.scrollTop <= 0.5;
      const atBottom = maxScroll <= 0.5 || el.scrollTop >= maxScroll - 0.5;
      const totalPull = currentY - s.touchStartY;

      if ((atTop && totalPull > 0) || (atBottom && totalPull < 0)) {
        s.isTouchingEdge = true;
        s.offset = Math.max(
          -MAX_RUBBER_PX,
          Math.min(MAX_RUBBER_PX, rubberBandOffset(totalPull, 120, 0.55))
        );
        applyTransform(s.offset);
      } else if (s.isTouchingEdge) {
        s.isTouchingEdge = false;
        startReboundSpring(s.touchVelocity * 0.35);
      }
    };

    const handleTouchEnd = () => {
      if (Math.abs(s.offset) > 0.2) {
        startReboundSpring(Math.max(-900, Math.min(900, s.touchVelocity * 0.45)));
      }
      s.isTouchingEdge = false;
    };

    container.addEventListener('wheel', handleWheel, { passive: true });
    container.addEventListener('touchstart', handleTouchStart, { passive: true });
    container.addEventListener('touchmove', handleTouchMove, { passive: true });
    container.addEventListener('touchend', handleTouchEnd, { passive: true });
    container.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      stopSpring();
      if (s.wheelEndTimer !== null) {
        window.clearTimeout(s.wheelEndTimer);
        s.wheelEndTimer = null;
      }
      container.removeEventListener('wheel', handleWheel);
      container.removeEventListener('touchstart', handleTouchStart);
      container.removeEventListener('touchmove', handleTouchMove);
      container.removeEventListener('touchend', handleTouchEnd);
      container.removeEventListener('touchcancel', handleTouchEnd);
      applyTransform(0);
    };
  }, [scrollContainerRef, contentRef, enabled]);
}
