import React, { useEffect, useRef, useState } from 'react';

export type CapsuleMeterVariant = 'neutral' | 'onAccent' | 'onDark' | 'calm';

export interface SegmentedCapsuleMeterProps {
  /** Current metric value */
  value: number;
  /** Maximum / target metric value */
  max: number;
  /** Number of vertical capsule slots (default: 9) */
  slots?: number;
  /** Surface contrast variant — all colors remain bound to CSS custom properties */
  variant?: CapsuleMeterVariant;
  /** Optional accessible label */
  label?: string;
  /** Capsule vertical height in px (default: 34) */
  height?: number;
  /** Optional extra className */
  className?: string;
}

/**
 * Decoupled 9-Slot Segmented Capsule Meter (999px full-capsule geometry).
 * Formula: filled = Math.round(Math.min(Math.max(value / max, 0), 1) * slots)
 * Filled slots render solid semantic ink vertical capsules; empty slots render
 * transparent capsules with 2px dashed theme-aware strokes.
 */
export const SegmentedCapsuleMeter: React.FC<SegmentedCapsuleMeterProps> = ({
  value,
  max,
  slots = 9,
  variant = 'neutral',
  label,
  height = 34,
  className = '',
}) => {
  const safeSlots = Math.max(1, Math.round(slots));
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  const filled = Math.round(ratio * safeSlots);

  const prevFilledRef = useRef<number>(filled);
  const [newlyLitStart, setNewlyLitStart] = useState<number | null>(null);

  useEffect(() => {
    if (filled > prevFilledRef.current) {
      setNewlyLitStart(prevFilledRef.current);
      const timer = window.setTimeout(() => setNewlyLitStart(null), 460);
      prevFilledRef.current = filled;
      return () => window.clearTimeout(timer);
    }
    prevFilledRef.current = filled;
  }, [filled]);

  const fillBg =
    variant === 'onAccent'
      ? 'var(--accent)'
      : variant === 'calm'
      ? 'var(--calm)'
      : variant === 'onDark'
      ? 'var(--accent)'
      : 'var(--ink)';

  const emptyStroke =
    variant === 'onAccent'
      ? 'var(--dashed-on-accent)'
      : variant === 'onDark'
      ? 'var(--dashed-on-dark)'
      : 'var(--dashed-stroke)';

  return (
    <div
      role="meter"
      aria-label={label || '进度指示'}
      aria-valuemin={0}
      aria-valuemax={Math.max(max, 1)}
      aria-valuenow={Math.min(Math.max(value, 0), Math.max(max, 1))}
      className={`flex items-center w-full ${className}`}
      style={{ gap: '8px', height: `${height}px` }}
    >
      {Array.from({ length: safeSlots }).map((_, idx) => {
        const isFilled = idx < filled;
        const isNewlyLit =
          isFilled && newlyLitStart !== null && idx >= newlyLitStart;

        return (
          <div
            key={idx}
            data-corner-shape="round"
            style={{
              height: '100%',
              borderRadius: '999px',
              backgroundColor: isFilled ? fillBg : 'transparent',
              border: isFilled ? '2px solid transparent' : `2px dashed ${emptyStroke}`,
              transition:
                'background-color 240ms cubic-bezier(0.16, 1, 0.3, 1), border-color 240ms ease, transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
              transitionDelay: isNewlyLit ? `${(idx - newlyLitStart) * 35}ms` : '0ms',
            }}
            className={`flex-1 min-w-0 ${isNewlyLit ? 'finesse-slot-active' : ''}`}
          />
        );
      })}
    </div>
  );
};

export interface AnimatedCounterProps {
  value: number;
  /** Optional suffix such as '%' or 'm' */
  suffix?: string;
  /** Optional prefix such as '$' */
  prefix?: string;
  /** Show a brief floating +/- delta badge whenever value changes in place */
  showDelta?: boolean;
  /** Format number with locale grouping */
  formatLocale?: boolean;
  /** Contrast surface for the delta badge */
  variant?: CapsuleMeterVariant;
  className?: string;
}

/**
 * Smooth coordinate-preserving numeric interpolator with automatic brief delta badge.
 * Used for In-Place Triple Write-Back (a): count-up/down with zero layout shift.
 */
export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  suffix = '',
  prefix = '',
  showDelta = true,
  formatLocale = false,
  variant = 'neutral',
  className = '',
}) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const [deltaState, setDeltaState] = useState<{ amount: number; key: number } | null>(
    null
  );
  const currentRef = useRef<number>(value);
  const prevTargetRef = useRef<number>(value);
  const rafRef = useRef<number | null>(null);
  const deltaTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const prevTarget = prevTargetRef.current;
    if (prevTarget === value) return;

    const delta = Math.round((value - prevTarget) * 10) / 10;
    prevTargetRef.current = value;

    if (showDelta && delta !== 0) {
      setDeltaState({ amount: delta, key: Date.now() });
      if (deltaTimerRef.current !== null) {
        window.clearTimeout(deltaTimerRef.current);
      }
      deltaTimerRef.current = window.setTimeout(() => {
        setDeltaState(null);
        deltaTimerRef.current = null;
      }, 1900);
    }

    const from = currentRef.current;
    const to = value;
    const duration = 380;
    const start = performance.now();

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Cubic ease-out settling curve
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (to - from) * eased;
      currentRef.current = next;
      setDisplayValue(t >= 1 ? to : Math.round(next));

      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [value, showDelta]);

  useEffect(() => {
    return () => {
      if (deltaTimerRef.current !== null) {
        window.clearTimeout(deltaTimerRef.current);
      }
    };
  }, []);

  const formatted = formatLocale
    ? Math.round(displayValue).toLocaleString()
    : String(Math.round(displayValue));

  const badgeStyle: React.CSSProperties =
    variant === 'calm'
      ? {
          backgroundColor: 'var(--calm)',
          color: 'var(--ink-on-accent)',
        }
      : {
          backgroundColor: 'var(--accent)',
          color: 'var(--ink-on-accent)',
        };

  return (
    <span className={`relative inline-flex items-baseline font-mono-tabular ${className}`}>
      <span>
        {prefix}
        {formatted}
        {suffix}
      </span>
      {deltaState && (
        <span
          key={deltaState.key}
          data-corner-shape="round"
          style={badgeStyle}
          className="finesse-delta-badge ml-2 px-2 py-0.5 rounded-full text-[11px] font-bold leading-none align-middle shrink-0"
        >
          {deltaState.amount > 0 ? `+${deltaState.amount}` : deltaState.amount}
          {suffix}
        </span>
      )}
    </span>
  );
};

export interface CapsuleProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  variant?: CapsuleMeterVariant;
  className?: string;
}

/**
 * Coordinate-preserving circular progress ring with rounded capsule caps.
 * Smoothly morphs stroke-dashoffset in place whenever percentage changes.
 */
export const CapsuleProgressRing: React.FC<CapsuleProgressRingProps> = ({
  percent,
  size = 44,
  strokeWidth = 4.5,
  variant = 'neutral',
  className = '',
}) => {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - clamped / 100);

  const trackColor =
    variant === 'onAccent'
      ? 'var(--accent-border)'
      : variant === 'onDark'
      ? 'rgba(244, 239, 230, 0.16)'
      : 'var(--track-bg)';

  const arcColor =
    variant === 'onAccent'
      ? 'var(--accent)'
      : variant === 'calm'
      ? 'var(--calm)'
      : variant === 'onDark'
      ? 'var(--accent)'
      : 'var(--ink)';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
          strokeDasharray="3 3"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={arcColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: 'stroke-dashoffset 460ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        />
      </svg>
      <span
        className="absolute text-[10.5px] font-bold font-mono-tabular leading-none"
        style={{
          color:
            variant === 'onDark' ? 'var(--ink-on-dark)' : 'var(--ink)',
        }}
      >
        {clamped}%
      </span>
    </div>
  );
};
