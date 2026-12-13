import React, { useMemo, useState } from 'react';
import { Calendar, Layers, TrendingUp } from 'lucide-react';
import { Category, Task, addDaysStr, formatShortDdl } from '../../types';
import { AnimatedCounter } from './SegmentedCapsuleMeter';

export type AnalyticsTimeRange = '7d' | '14d' | 'month' | 'year';

export interface CapsuleAnalyticsDeckProps {
  tasks: Task[];
  categories: Category[];
  todayStr: string;
  activeDateStr: string;
  /** Shared category/project filter state synchronized with KPI cards & right auxiliary panel */
  selectedCategoryId: string;
  onSelectCategoryId: (catId: string) => void;
  /** Optional controlled time range */
  timeRange: AnalyticsTimeRange;
  onChangeTimeRange: (range: AnalyticsTimeRange) => void;
}

interface BarBucket {
  id: string;
  label: string;
  subLabel: string;
  completed: number;
  total: number;
  isCurrent: boolean;
}

const TIME_RANGE_OPTIONS: { id: AnalyticsTimeRange; label: string }[] = [
  { id: '7d', label: '近 7 天' },
  { id: '14d', label: '近 14 天' },
  { id: 'month', label: '近 8 周' },
  { id: 'year', label: '今年月度' },
];

const FIXED_BAR_SLOTS = 12;

/**
 * Coordinate-Preserving Capsule Bar + Capsule Donut Analytics Deck.
 * - Never unmounts/remounts SVG nodes on filter/time-range change; morphs heights,
 *   endpoint dots, and donut stroke offsets smoothly in place.
 * - Uses full 999px capsule corners, dashed capsule outlines for zero/empty buckets,
 *   soft var(--accent-wash) column hover highlight, and floating pill tooltips.
 */
export const CapsuleAnalyticsDeck: React.FC<CapsuleAnalyticsDeckProps> = ({
  tasks,
  categories,
  todayStr,
  activeDateStr,
  selectedCategoryId,
  onSelectCategoryId,
  timeRange,
  onChangeTimeRange,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [hoveredSliceId, setHoveredSliceId] = useState<string | null>(null);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.isArchived) return false;
      if (selectedCategoryId !== 'all' && t.categoryId !== selectedCategoryId) {
        return false;
      }
      return true;
    });
  }, [tasks, selectedCategoryId]);

  const buckets = useMemo<BarBucket[]>(() => {
    const out: BarBucket[] = [];

    if (timeRange === '7d') {
      for (let offset = -6; offset <= 0; offset++) {
        const dStr = addDaysStr(activeDateStr, offset);
        const dayPool = filteredTasks.filter((t) => t.plannedDate === dStr && t.status !== 'cancelled');
        const completed = dayPool.filter((t) => t.status === 'completed').length;
        const label =
          dStr === todayStr
            ? '今日'
            : dStr === addDaysStr(todayStr, -1)
            ? '昨日'
            : formatShortDdl(dStr);
        out.push({
          id: `d-${offset}`,
          label,
          subLabel: dStr,
          completed,
          total: dayPool.length,
          isCurrent: dStr === activeDateStr,
        });
      }
      return out;
    }

    if (timeRange === '14d') {
      for (let offset = -11; offset <= 0; offset++) {
        const dStr = addDaysStr(activeDateStr, offset);
        const dayPool = filteredTasks.filter((t) => t.plannedDate === dStr && t.status !== 'cancelled');
        const completed = dayPool.filter((t) => t.status === 'completed').length;
        out.push({
          id: `d14-${offset}`,
          label: dStr === todayStr ? '今日' : dStr.slice(8),
          subLabel: dStr,
          completed,
          total: dayPool.length,
          isCurrent: dStr === activeDateStr,
        });
      }
      return out;
    }

    if (timeRange === 'month') {
      // 8 rolling weekly buckets ending at activeDateStr
      for (let w = -7; w <= 0; w++) {
        const endStr = addDaysStr(activeDateStr, w * 7);
        const startStr = addDaysStr(endStr, -6);
        const pool = filteredTasks.filter(
          (t) =>
            t.status !== 'cancelled' &&
            t.plannedDate >= startStr &&
            t.plannedDate <= endStr
        );
        const completed = pool.filter((t) => t.status === 'completed').length;
        out.push({
          id: `w-${w}`,
          label: w === 0 ? '本周' : `W${8 + w}`,
          subLabel: `${startStr.slice(5)} ~ ${endStr.slice(5)}`,
          completed,
          total: pool.length,
          isCurrent: w === 0,
        });
      }
      return out;
    }

    // 'year' -> 12 months of active year
    const yearPrefix = activeDateStr.slice(0, 4);
    const curMonth = Number(activeDateStr.slice(5, 7));
    for (let m = 1; m <= 12; m++) {
      const mStr = String(m).padStart(2, '0');
      const prefix = `${yearPrefix}-${mStr}`;
      const pool = filteredTasks.filter(
        (t) => t.status !== 'cancelled' && t.plannedDate.startsWith(prefix)
      );
      const completed = pool.filter((t) => t.status === 'completed').length;
      out.push({
        id: `m-${m}`,
        label: `${m}月`,
        subLabel: `${yearPrefix}年${m}月`,
        completed,
        total: pool.length,
        isCurrent: m === curMonth,
      });
    }
    return out;
  }, [filteredTasks, timeRange, activeDateStr, todayStr]);

  const maxBucketVal = useMemo(() => {
    return Math.max(4, ...buckets.map((b) => Math.max(b.completed, b.total)));
  }, [buckets]);

  const summary = useMemo(() => {
    const totalCompleted = buckets.reduce((acc, b) => acc + b.completed, 0);
    const totalPlanned = buckets.reduce((acc, b) => acc + b.total, 0);
    const rate = totalPlanned > 0 ? Math.round((totalCompleted / totalPlanned) * 100) : 0;
    return { totalCompleted, totalPlanned, rate };
  }, [buckets]);

  // Donut breakdown synced to the same timeRange window (shows category distribution across window)
  const donutSegments = useMemo(() => {
    const startStr =
      timeRange === '7d'
        ? addDaysStr(activeDateStr, -6)
        : timeRange === '14d'
        ? addDaysStr(activeDateStr, -11)
        : timeRange === 'month'
        ? addDaysStr(activeDateStr, -55)
        : `${activeDateStr.slice(0, 4)}-01-01`;
    const endStr =
      timeRange === 'year' ? `${activeDateStr.slice(0, 4)}-12-31` : activeDateStr;

    const windowTasks = tasks.filter(
      (t) =>
        !t.isArchived &&
        t.status !== 'cancelled' &&
        t.plannedDate >= startStr &&
        t.plannedDate <= endStr
    );

    const total = windowTasks.length;
    const palette = [
      '#568568',
      '#D96B43',
      '#4F6D7A',
      '#B59B6C',
      '#8C5E58',
      '#78716C',
    ];

    const list = categories
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((cat, idx) => {
        const catTasks = windowTasks.filter((t) => t.categoryId === cat.id);
        const done = catTasks.filter((t) => t.status === 'completed').length;
        return {
          id: cat.id,
          name: cat.name,
          count: catTasks.length,
          completed: done,
          ratio: total > 0 ? catTasks.length / total : 0,
          color: cat.color || palette[idx % palette.length],
        };
      });

    return { list, total };
  }, [tasks, categories, timeRange, activeDateStr]);

  // SVG Bar Chart coordinates (persistent geometry, never unmounted)
  const svgW = 640;
  const svgH = 212;
  const padL = 12;
  const padR = 12;
  const padT = 28;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const activeCount = buckets.length;
  const colW = plotW / Math.max(1, activeCount);
  const barW = Math.min(34, Math.max(18, colW * 0.44));

  // Donut SVG math (circumference-based smooth in-place arc morphing)
  const donutSize = 148;
  const donutStroke = 16;
  const donutR = (donutSize - donutStroke) / 2;
  const donutC = 2 * Math.PI * donutR;

  let cumulativeOffset = 0;
  const donutArcs = donutSegments.list.map((seg) => {
    const gapPx = seg.count > 0 ? 5 : 0;
    const rawLen = seg.ratio * donutC;
    const arcLen = Math.max(0, rawLen - gapPx);
    const offset = cumulativeOffset;
    cumulativeOffset += rawLen;
    return {
      ...seg,
      arcLen,
      dashOffset: -offset,
    };
  });

  const activeCategoryName =
    selectedCategoryId === 'all'
      ? '全部项目'
      : categories.find((c) => c.id === selectedCategoryId)?.name || '全部项目';

  const hoveredBucket =
    hoveredIdx !== null && buckets[hoveredIdx] ? buckets[hoveredIdx] : null;

  return (
    <section
      className="finesse-card p-5 sm:p-6 flex flex-col gap-5 transition-colors duration-200"
      aria-label="生产力胶囊趋势分析"
    >
      {/* Top Bar: Title + Shared Category Indicator + Time Range Segmented Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2
              className="text-[17px] font-bold tracking-tight"
              style={{ color: 'var(--ink)' }}
            >
              任务完成节奏与项目分布
            </h2>
            <span
              className="text-[12px] font-medium"
              style={{ color: 'var(--muted)' }}
            >
              · {activeCategoryName}
            </span>
          </div>
          <div
            className="mt-1 flex items-center gap-3 text-[12.5px]"
            style={{ color: 'var(--muted)' }}
          >
            <span className="inline-flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              周期已完成{' '}
              <strong style={{ color: 'var(--ink)' }}>
                <AnimatedCounter value={summary.totalCompleted} showDelta={false} />
              </strong>{' '}
              / {summary.totalPlanned} 项
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              达成率 <strong style={{ color: 'var(--ink)' }}>{summary.rate}%</strong>
            </span>
          </div>
        </div>

        {/* Time range segmented switcher (triggers smooth coordinate-preserving morph) */}
        <div
          role="tablist"
          aria-label="统计时间窗口"
          className="inline-flex items-center gap-1 p-1 rounded-full shrink-0"
          style={{
            backgroundColor: 'var(--track-bg)',
            border: 'var(--border)',
          }}
        >
          {TIME_RANGE_OPTIONS.map((opt) => {
            const active = timeRange === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-corner-shape="round"
                onClick={() => onChangeTimeRange(opt.id)}
                style={
                  active
                    ? {
                        backgroundColor: 'var(--rail)',
                        color: 'var(--accent)',
                      }
                    : { color: 'var(--muted)' }
                }
                className="px-3 py-1.5 rounded-full text-[12px] font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Analytics Split: Left Capsule Bar Chart + Right Synced Capsule Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
        {/* Capsule Bar Chart */}
        <div className="xl:col-span-8 relative">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full h-[212px] overflow-visible select-none"
            role="img"
            aria-label="任务完成胶囊柱状图"
          >
            {/* Subtle horizontal reference lines */}
            {[0.25, 0.5, 0.75, 1].map((frac) => {
              const y = padT + plotH * (1 - frac);
              return (
                <line
                  key={frac}
                  x1={padL}
                  x2={svgW - padR}
                  y1={y}
                  y2={y}
                  stroke="var(--border-color)"
                  strokeWidth={1}
                  strokeDasharray="3 4"
                />
              );
            })}

            {/* Fixed pool of 12 persistent slot nodes so bars morph in place without remounting */}
            {Array.from({ length: FIXED_BAR_SLOTS }).map((_, slotIdx) => {
              const bucket = buckets[slotIdx];
              const visible = Boolean(bucket);
              const safeIdx = Math.min(slotIdx, Math.max(0, activeCount - 1));
              const colX = padL + safeIdx * colW;
              const cx = colX + colW / 2;
              const x = cx - barW / 2;

              const completed = bucket?.completed ?? 0;
              const total = bucket?.total ?? 0;
              const isHovered = hoveredIdx === slotIdx && visible;
              const isCurrent = Boolean(bucket?.isCurrent);

              const totalRatio = total > 0 ? Math.min(1, total / maxBucketVal) : 0;
              const completedRatio =
                completed > 0 ? Math.min(1, completed / maxBucketVal) : 0;

              const minEmptyH = 26;
              const plannedH =
                total > 0 ? Math.max(24, totalRatio * plotH) : minEmptyH;
              const plannedY = padT + plotH - plannedH;

              const filledH =
                completed > 0
                  ? Math.max(barW, completedRatio * plotH)
                  : 0;
              const filledY = padT + plotH - filledH;

              const barFill = isCurrent
                ? 'var(--accent)'
                : isHovered
                ? 'var(--accent)'
                : 'var(--calm)';

              const dotFill = 'var(--ink-on-accent)';

              return (
                <g
                  key={slotIdx}
                  style={{
                    opacity: visible ? 1 : 0,
                    pointerEvents: visible ? 'auto' : 'none',
                    transition: 'opacity 260ms ease',
                  }}
                  onMouseEnter={() => visible && setHoveredIdx(slotIdx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className="cursor-pointer"
                >
                  {/* Soft accent column wash on hover */}
                  <rect
                    x={colX + 3}
                    y={padT - 8}
                    width={Math.max(0, colW - 6)}
                    height={plotH + 14}
                    rx={14}
                    ry={14}
                    fill={isHovered ? 'var(--accent-wash)' : 'transparent'}
                    style={{
                      transition:
                        'fill 180ms ease, x 360ms cubic-bezier(0.16, 1, 0.3, 1), width 360ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  />

                  {/* Planned / Empty capsule outline (dashed when zero/empty period) */}
                  <rect
                    x={x}
                    y={plannedY}
                    width={barW}
                    height={plannedH}
                    rx={barW / 2}
                    ry={barW / 2}
                    fill={total > 0 ? 'var(--track-bg)' : 'transparent'}
                    stroke={
                      completed === 0
                        ? 'var(--dashed-stroke)'
                        : 'var(--border-color)'
                    }
                    strokeWidth={completed === 0 ? 2 : 1}
                    strokeDasharray={completed === 0 ? '4 4' : undefined}
                    style={{
                      transition:
                        'x 380ms cubic-bezier(0.16, 1, 0.3, 1), y 420ms cubic-bezier(0.16, 1, 0.3, 1), height 420ms cubic-bezier(0.16, 1, 0.3, 1), width 380ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  />

                  {/* Active filled 999px full-capsule bar */}
                  <rect
                    x={x}
                    y={filledY}
                    width={barW}
                    height={filledH}
                    rx={barW / 2}
                    ry={barW / 2}
                    fill={barFill}
                    stroke={isCurrent || isHovered ? 'rgba(23, 24, 28, 0.16)' : 'none'}
                    strokeWidth={1}
                    style={{
                      transition:
                        'x 380ms cubic-bezier(0.16, 1, 0.3, 1), y 440ms cubic-bezier(0.16, 1, 0.3, 1), height 440ms cubic-bezier(0.16, 1, 0.3, 1), width 380ms cubic-bezier(0.16, 1, 0.3, 1), fill 180ms ease',
                    }}
                  />

                  {/* Circular endpoint indicator dot on active bars */}
                  <circle
                    cx={cx}
                    cy={filledY + barW * 0.45}
                    r={completed > 0 ? 3.5 : 0}
                    fill={dotFill}
                    style={{
                      opacity: completed > 0 ? 1 : 0,
                      transition:
                        'cx 380ms cubic-bezier(0.16, 1, 0.3, 1), cy 440ms cubic-bezier(0.16, 1, 0.3, 1), opacity 220ms ease, r 220ms ease',
                    }}
                  />

                  {/* Value above bar */}
                  <text
                    x={cx}
                    y={Math.min(plannedY, filledY) - 8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight={isCurrent || isHovered ? '700' : '500'}
                    fill={isCurrent || isHovered ? 'var(--ink)' : 'var(--muted)'}
                    className="font-mono-tabular"
                    style={{
                      transition:
                        'x 380ms cubic-bezier(0.16, 1, 0.3, 1), y 420ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    {visible ? completed : ''}
                  </text>

                  {/* X-axis label */}
                  <text
                    x={cx}
                    y={svgH - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight={isCurrent ? '700' : '500'}
                    fill={isCurrent ? 'var(--ink)' : 'var(--muted)'}
                    style={{
                      transition: 'x 380ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                  >
                    {bucket?.label ?? ''}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Floating pill tooltip on hover */}
          {hoveredBucket && hoveredIdx !== null && (
            <div
              data-corner-shape="round"
              style={{
                left: `${Math.min(
                  86,
                  Math.max(14, ((hoveredIdx + 0.5) / Math.max(1, activeCount)) * 100)
                )}%`,
                backgroundColor: 'var(--rail)',
                color: 'var(--ink-on-dark)',
              }}
              className="pointer-events-none absolute -top-2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full shadow-lg flex items-center gap-2 text-[11.5px] whitespace-nowrap transition-all duration-150"
            >
              <Calendar className="w-3 h-3 opacity-70 shrink-0" />
              <span className="font-medium">{hoveredBucket.subLabel}</span>
              <span className="opacity-40">·</span>
              <span className="font-mono-tabular font-bold" style={{ color: 'var(--accent)' }}>
                {hoveredBucket.completed}/{hoveredBucket.total} 完成
              </span>
            </div>
          )}
        </div>

        {/* Paired Coordinate-Preserving Capsule Donut (synced to shared category filter) */}
        <div
          className="xl:col-span-4 flex flex-col sm:flex-row xl:flex-col items-center justify-center gap-4 pt-4 xl:pt-0 xl:pl-5 border-t xl:border-t-0 xl:border-l"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="relative flex items-center justify-center shrink-0">
            <svg
              width={donutSize}
              height={donutSize}
              viewBox={`0 0 ${donutSize} ${donutSize}`}
              className="-rotate-90 overflow-visible"
              role="img"
              aria-label="项目分类环形分布图"
            >
              {/* Dashed empty ring baseline */}
              <circle
                cx={donutSize / 2}
                cy={donutSize / 2}
                r={donutR}
                fill="none"
                stroke="var(--dashed-stroke)"
                strokeWidth={donutStroke - 4}
                strokeDasharray="4 6"
              />

              {/* Persistent arcs morphing smoothly in place */}
              {donutArcs.map((arc) => {
                const isSelected = selectedCategoryId === arc.id;
                const isHovered = hoveredSliceId === arc.id;
                const dimmed =
                  (selectedCategoryId !== 'all' && !isSelected) ||
                  (hoveredSliceId !== null && !isHovered);

                return (
                  <circle
                    key={arc.id}
                    cx={donutSize / 2}
                    cy={donutSize / 2}
                    r={donutR}
                    fill="none"
                    stroke={isSelected ? 'var(--accent)' : arc.color}
                    strokeWidth={isSelected || isHovered ? donutStroke + 2 : donutStroke}
                    strokeLinecap="round"
                    strokeDasharray={`${arc.arcLen} ${donutC}`}
                    strokeDashoffset={arc.dashOffset}
                    opacity={arc.count === 0 ? 0 : dimmed ? 0.32 : 1}
                    onMouseEnter={() => setHoveredSliceId(arc.id)}
                    onMouseLeave={() => setHoveredSliceId(null)}
                    onClick={() =>
                      onSelectCategoryId(
                        selectedCategoryId === arc.id ? 'all' : arc.id
                      )
                    }
                    className="cursor-pointer"
                    style={{
                      transition:
                        'stroke-dasharray 460ms cubic-bezier(0.16, 1, 0.3, 1), stroke-dashoffset 460ms cubic-bezier(0.16, 1, 0.3, 1), stroke-width 180ms ease, opacity 180ms ease',
                    }}
                  />
                );
              })}
            </svg>

            {/* Center readout */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span
                className="text-[22px] font-bold font-mono-tabular leading-none"
                style={{ color: 'var(--ink)' }}
              >
                <AnimatedCounter
                  value={
                    selectedCategoryId === 'all'
                      ? donutSegments.total
                      : donutSegments.list.find((s) => s.id === selectedCategoryId)
                          ?.count ?? 0
                  }
                  showDelta={false}
                />
              </span>
              <span
                className="mt-1 text-[11px] font-medium max-w-[82px] truncate"
                style={{ color: 'var(--muted)' }}
              >
                {activeCategoryName}
              </span>
            </div>
          </div>

          {/* Interactive category legend rows (clean typography, click to sync all views) */}
          <div className="w-full space-y-1 max-w-[240px]">
            {donutSegments.list.slice(0, 4).map((seg) => {
              const isSelected = selectedCategoryId === seg.id;
              return (
                <button
                  key={seg.id}
                  type="button"
                  onMouseEnter={() => setHoveredSliceId(seg.id)}
                  onMouseLeave={() => setHoveredSliceId(null)}
                  onClick={() =>
                    onSelectCategoryId(isSelected ? 'all' : seg.id)
                  }
                  style={
                    isSelected
                      ? {
                          backgroundColor: 'var(--accent)',
                          color: 'var(--ink-on-accent)',
                        }
                      : { color: 'var(--ink)' }
                  }
                  className="w-full px-2.5 py-1.5 rounded-full flex items-center justify-between text-[12px] transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: isSelected
                          ? 'var(--ink-on-accent)'
                          : seg.color,
                      }}
                    />
                    <span className="truncate font-medium">{seg.name}</span>
                  </span>
                  <span
                    className="font-mono-tabular text-[11.5px] font-semibold shrink-0 ml-2"
                    style={{
                      color: isSelected ? 'var(--ink-on-accent)' : 'var(--muted)',
                    }}
                  >
                    {seg.completed}/{seg.count}
                  </span>
                </button>
              );
            })}
            {selectedCategoryId !== 'all' && (
              <button
                type="button"
                onClick={() => onSelectCategoryId('all')}
                className="w-full pt-1 text-[11.5px] font-medium inline-flex items-center justify-center gap-1 hover:underline cursor-pointer"
                style={{ color: 'var(--muted)' }}
              >
                <Layers className="w-3 h-3" />
                <span>重置为全部项目</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
