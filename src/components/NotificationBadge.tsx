import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { FLUID_SPRING_SNAPPY } from '../utils/fluidSpring';

/**
 * Cap numeric notification badges at `99+` so counts never overflow or clip at container edges.
 */
export function formatBadgeCount(count: number, max = 99): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  return safe > max ? `${max}+` : String(safe);
}

export interface NotificationBadgeProps {
  /**
   * Strict two-tier badge discipline:
   * - `count`: Tier 1 — actionable items requiring user attention (numeric, capped at `99+`)
   * - `dot`: Tier 2 — passive new content / fresh updates (quiet dot only, disappears on open)
   * Promotional / decorative items intentionally receive no badge at all.
   */
  variant: 'count' | 'dot';
  count?: number;
  show?: boolean;
  showZero?: boolean;
  max?: number;
  tone?: 'alert' | 'neutral' | 'success';
  isDarkGlass?: boolean;
  /** Top offset in px relative to the positioned host element */
  topOffset?: number;
  /** Right-edge anchor in px (Δx = 0): badge stays pinned on the right and expands strictly leftward */
  rightOffset?: number;
  /** Optional cutout ring matching the host surface so the badge separates cleanly */
  ringClassName?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * Anchored Notification Badge (徽标) following strict UI engineering rules:
 * 1. Top-right edge locked (`right` fixed, `left: auto`, `origin-right`) so Δx = 0 on the right edge.
 * 2. Pill capsule expands strictly leftward as digits grow (`1` -> `27` -> `99` -> `99+`) — never clips right screen edge.
 * 3. Automatic `99+` cap for counts.
 * 4. Critically damped spring (ζ = 1) entrance and instant exit on dismissal.
 */
export const NotificationBadge: React.FC<NotificationBadgeProps> = ({
  variant,
  count = 0,
  show,
  showZero = false,
  max = 99,
  tone = 'alert',
  isDarkGlass = false,
  topOffset = -4,
  rightOffset = -4,
  ringClassName,
  ariaLabel,
  className = '',
}) => {
  const prefersReducedMotion = useReducedMotion();

  const isVisible =
    variant === 'dot'
      ? Boolean(show)
      : show !== undefined
      ? show && (showZero || count > 0)
      : showZero || count > 0;

  const formattedCount = formatBadgeCount(count, max);

  const toneClasses =
    tone === 'success'
      ? 'bg-emerald-600 text-white'
      : tone === 'neutral'
      ? isDarkGlass
        ? 'bg-[#181B22] text-stone-100'
        : 'bg-[#242320] text-white'
      : isDarkGlass
      ? 'bg-[#EF4444] text-white'
      : 'bg-[#DC2626] text-white';

  const defaultRing = isDarkGlass
    ? 'ring-[1.5px] ring-[#262B35]'
    : 'ring-[1.5px] ring-white';

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.span
          key={variant === 'dot' ? 'badge-dot' : 'badge-count'}
          data-corner-shape="round"
          aria-label={
            ariaLabel ??
            (variant === 'count' ? `${formattedCount} 项待处理` : '有新内容')
          }
          initial={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.45 }
          }
          animate={{ opacity: 1, scale: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: 0.4 }
          }
          transition={
            prefersReducedMotion ? { duration: 0.1 } : FLUID_SPRING_SNAPPY
          }
          style={{
            top: `${topOffset}px`,
            right: `${rightOffset}px`,
            left: 'auto',
            transformOrigin: 'right center',
          }}
          className={`pointer-events-none absolute z-20 inline-flex items-center justify-center rounded-full select-none whitespace-nowrap ${
            ringClassName ?? defaultRing
          } ${toneClasses} ${
            variant === 'dot'
              ? 'w-[7px] h-[7px]'
              : 'min-w-[18px] h-[18px] px-[5px] text-[10px] leading-none font-mono-tabular font-bold shadow-[0_1px_4px_rgba(0,0,0,0.24)]'
          } ${className}`}
        >
          {variant === 'count' ? formattedCount : null}
        </motion.span>
      )}
    </AnimatePresence>
  );
};
