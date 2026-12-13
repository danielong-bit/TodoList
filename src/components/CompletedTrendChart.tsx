import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Minus,
  Calendar,
} from 'lucide-react';
import { Task, addDaysStr, formatShortDdl } from '../types';

interface CompletedTrendChartProps {
  tasks: Task[];
  todayStr: string;
  activeDateStr: string;
}

interface DayStatItem {
  date: string;
  shortLabel: string;
  completedCount: number;
  isToday: boolean;
  isActiveDate: boolean;
}

export const CompletedTrendChart: React.FC<CompletedTrendChartProps> = ({
  tasks,
  todayStr,
  activeDateStr,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // 计算过去 7 天（从 -6 天至今日）的每日完成数据
  const trendData = useMemo(() => {
    const days: DayStatItem[] = [];

    for (let offset = -6; offset <= 0; offset++) {
      const dStr = addDaysStr(todayStr, offset);
      const isToday = offset === 0;
      const isActiveDate = dStr === activeDateStr;

      const count = tasks.filter((t) => {
        if (t.status !== 'completed') return false;
        if (t.plannedDate === dStr) return true;
        if (t.completedAt && t.completedAt.slice(0, 10) === dStr) return true;
        return false;
      }).length;

      let shortLabel = formatShortDdl(dStr);
      if (offset === -1) shortLabel = '昨日';
      else if (offset === 0) shortLabel = '今日';

      days.push({
        date: dStr,
        shortLabel,
        completedCount: count,
        isToday,
        isActiveDate,
      });
    }

    const totalCompleted = days.reduce((sum, d) => sum + d.completedCount, 0);
    const avgCompleted = Math.round((totalCompleted / 7) * 10) / 10;
    const todayCount = days[days.length - 1]?.completedCount ?? 0;
    const diffFromAvg = Math.round((todayCount - avgCompleted) * 10) / 10;
    const diffPct =
      avgCompleted > 0
        ? Math.round(((todayCount - avgCompleted) / avgCompleted) * 100)
        : todayCount > 0
        ? 100
        : 0;

    return {
      days,
      totalCompleted,
      avgCompleted,
      todayCount,
      diffFromAvg,
      diffPct,
    };
  }, [tasks, todayStr, activeDateStr]);

  const { days, totalCompleted, avgCompleted, diffFromAvg, diffPct } = trendData;
  const hoveredDay = hoveredIdx !== null ? days[hoveredIdx] ?? null : null;

  // 固定坐标系参数 — 永不卸载重建 SVG，平滑插值柱高
  const width = 324;
  const height = 108;
  const padLeft = 14;
  const padRight = 38;
  const padTop = 16;
  const padBottom = 22;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const maxVal = Math.max(
    ...days.map((d) => d.completedCount),
    Math.ceil(avgCompleted) + 1,
    4
  );
  const slotW = plotW / days.length;
  const pillW = Math.min(18, slotW * 0.48);
  const baselineY = padTop + plotH;
  const avgY = baselineY - (avgCompleted / maxVal) * plotH;

  return (
    <div
      className="mb-2.5 p-3 transition-colors"
      style={{
        backgroundColor: 'var(--card)',
        border: 'var(--border)',
        borderRadius: 'var(--r-inner)',
        color: 'var(--ink)',
      }}
    >
      {/* 标题栏与效率统计徽标 */}
      <div className="flex items-center justify-between gap-2 mb-2 px-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <CheckCircle2
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: 'var(--ink)' }}
          />
          <span
            className="text-[12px] font-semibold tracking-tight truncate"
            style={{ color: 'var(--ink)' }}
          >
            过去 7 天完成趋势
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-[10.5px] shrink-0">
          <span
            className="font-mono-tabular"
            style={{ color: 'var(--muted)' }}
          >
            累计{' '}
            <strong style={{ color: 'var(--ink)' }}>{totalCompleted}</strong> 件
          </span>
          <span style={{ color: 'var(--border-color)' }}>·</span>
          <span
            className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold font-mono-tabular inline-flex items-center gap-0.5"
            style={{
              backgroundColor:
                diffFromAvg >= 0 ? 'var(--accent)' : 'var(--card-elevated)',
              color:
                diffFromAvg >= 0 ? 'var(--ink-on-accent)' : 'var(--muted)',
              border: diffFromAvg < 0 ? 'var(--border)' : 'none',
            }}
          >
            {diffFromAvg > 0 ? (
              <TrendingUp className="w-2.5 h-2.5" />
            ) : diffFromAvg < 0 ? (
              <TrendingDown className="w-2.5 h-2.5" />
            ) : (
              <Minus className="w-2.5 h-2.5" />
            )}
            <span>
              {diffFromAvg > 0
                ? `+${diffPct}% vs 周均`
                : diffFromAvg < 0
                ? `差 ${Math.abs(diffFromAvg)} 件`
                : '持平周均'}
            </span>
          </span>
        </div>
      </div>

      {/* 持久化坐标全胶囊 SVG 容器 */}
      <div
        className="relative w-full flex items-center justify-center px-1 py-1.5"
        style={{
          backgroundColor: 'var(--surface)',
          border: 'var(--border)',
          borderRadius: '14px',
        }}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[108px] overflow-visible select-none"
          role="img"
          aria-label="过去 7 天任务完成胶囊柱状图"
        >
          {/* 7 日均值水平虚线 */}
          <line
            x1={padLeft - 2}
            x2={width - padRight + 2}
            y1={avgY}
            y2={avgY}
            stroke="var(--muted)"
            strokeWidth={1.2}
            strokeDasharray="3.5 3"
            opacity={0.55}
            style={{ transition: 'y1 380ms cubic-bezier(0.22,1,0.36,1), y2 380ms cubic-bezier(0.22,1,0.36,1)' }}
          />
          <text
            x={width - padRight + 5}
            y={avgY + 3}
            fontSize="8.5"
            fontWeight="600"
            fill="var(--muted)"
            fontFamily="ui-monospace, monospace"
          >
            均{avgCompleted}
          </text>

          {/* 7 个全胶囊列 */}
          {days.map((d, i) => {
            const cx = padLeft + i * slotW + slotW / 2;
            const isHovered = hoveredIdx === i;
            const hasVal = d.completedCount > 0;
            const barH = hasVal
              ? Math.max(pillW, (d.completedCount / maxVal) * plotH)
              : Math.max(18, plotH * 0.34);
            const barY = baselineY - barH;
            const barX = cx - pillW / 2;
            const radius = pillW / 2;
            const fillColor =
              d.isToday || isHovered ? 'var(--accent)' : 'var(--calm)';

            return (
              <g
                key={i}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
              >
                {/* 列悬停柔和暖陶光晕 */}
                <rect
                  x={cx - slotW * 0.42}
                  y={padTop - 4}
                  width={slotW * 0.84}
                  height={plotH + 8}
                  rx={10}
                  fill="var(--accent-wash)"
                  opacity={isHovered ? 1 : 0}
                  style={{ transition: 'opacity 180ms ease' }}
                />

                {hasVal ? (
                  <>
                    {/* 实心 999px 全胶囊柱 */}
                    <rect
                      x={barX}
                      y={barY}
                      width={pillW}
                      height={barH}
                      rx={radius}
                      ry={radius}
                      fill={fillColor}
                      opacity={hoveredIdx !== null && !isHovered ? 0.42 : 0.96}
                      style={{
                        transition:
                          'y 420ms cubic-bezier(0.22,1,0.36,1), height 420ms cubic-bezier(0.22,1,0.36,1), fill 200ms ease, opacity 200ms ease',
                      }}
                    />
                    {/* 顶端圆形端点指示点 */}
                    <circle
                      cx={cx}
                      cy={barY + radius * 0.68}
                      r={2.4}
                      fill="var(--ink-on-accent)"
                      style={{
                        transition:
                          'cy 420ms cubic-bezier(0.22,1,0.36,1), fill 200ms ease',
                      }}
                    />
                  </>
                ) : (
                  /* 零值周期虚线胶囊轮廓 */
                  <rect
                    x={barX}
                    y={barY}
                    width={pillW}
                    height={barH}
                    rx={radius}
                    ry={radius}
                    fill="transparent"
                    stroke="var(--dashed-stroke)"
                    strokeWidth={1.6}
                    strokeDasharray="3.5 3"
                    style={{
                      transition:
                        'y 420ms cubic-bezier(0.22,1,0.36,1), height 420ms cubic-bezier(0.22,1,0.36,1)',
                    }}
                  />
                )}

                {/* 顶部计数 */}
                <text
                  x={cx}
                  y={barY - 5}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight={d.isToday || isHovered ? '700' : '600'}
                  fontFamily="ui-monospace, monospace"
                  fill={hasVal ? 'var(--ink)' : 'var(--muted)'}
                  opacity={hasVal ? 0.92 : 0.55}
                  style={{ transition: 'y 420ms cubic-bezier(0.22,1,0.36,1)' }}
                >
                  {d.completedCount}
                </text>

                {/* X 轴日期标签 */}
                <text
                  x={cx}
                  y={height - 5}
                  textAnchor="middle"
                  fontSize={d.isToday ? '9.5' : '8.5'}
                  fontWeight={d.isToday || isHovered ? '700' : '500'}
                  fill={d.isToday || isHovered ? 'var(--ink)' : 'var(--muted)'}
                  fontFamily="ui-sans-serif, system-ui"
                >
                  {d.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>

        {/* 悬浮胶囊 Tooltip */}
        {hoveredDay && (
          <div
            className="pointer-events-none absolute top-1.5 right-2 px-3 py-1.5 rounded-full text-[10.5px] leading-tight shadow-lg z-30 font-mono-tabular flex items-center gap-2"
            style={{
              backgroundColor: 'var(--rail)',
              color: 'var(--ink-on-dark)',
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            <Calendar className="w-3 h-3 opacity-70" />
            <span>
              {hoveredDay.shortLabel} ·{' '}
              <strong style={{ color: 'var(--accent)' }}>
                {hoveredDay.completedCount}
              </strong>{' '}
              件
            </span>
            <span className="opacity-70 text-[9.5px]">
              ({hoveredDay.completedCount >= avgCompleted ? '+' : ''}
              {Math.round((hoveredDay.completedCount - avgCompleted) * 10) / 10} vs 均)
            </span>
          </div>
        )}
      </div>

      {/* 底部微注脚 */}
      <div
        className="mt-1.5 flex items-center justify-between text-[9.5px] px-0.5"
        style={{ color: 'var(--muted)' }}
      >
        <span>悬停胶囊列查看每日完成详情</span>
        <span className="font-mono-tabular">周均基准 {avgCompleted} 件/天</span>
      </div>
    </div>
  );
};
