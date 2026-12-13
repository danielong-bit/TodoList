import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Activity,
  Calendar,
  ChevronDown,
  PieChart as PieChartIcon,
} from 'lucide-react';
import {
  Category,
  CategoryIconKey,
  Task,
  TaskStatus,
  addDaysStr,
  formatShortDdl,
} from '../types';
import { CategoryIcon } from './CategoryIcon';

export type ChartDisplayMode = 'status' | 'category' | 'efficiency';

interface SliceData {
  id: string;
  label: string;
  count: number;
  color: string;
  type: 'status' | 'category';
  icon?: CategoryIconKey;
}

interface TaskDistributionChartProps {
  tasks: Task[];
  allTasks?: Task[];
  categories: Category[];
  activeDateStr: string;
  onFilterStatus?: (status: TaskStatus) => void;
  selectedStatus?: TaskStatus | null;
  onFilterCategory?: (categoryId: string) => void;
  selectedCategoryFilter?: string;
  isDarkGlass?: boolean;
  defaultOpen?: boolean;
}

const STATUS_META: Record<
  TaskStatus,
  { label: string; colorLight: string; colorDark: string }
> = {
  completed: {
    label: '已完成',
    colorLight: '#568568',
    colorDark: '#6BA380',
  },
  todo: {
    label: '待办中',
    colorLight: '#4F6D7A',
    colorDark: '#38BDF8',
  },
  pending: {
    label: '待定/延期',
    colorLight: '#D97706',
    colorDark: '#FBBF24',
  },
  cancelled: {
    label: '已取消',
    colorLight: '#9CA3AF',
    colorDark: '#6B7280',
  },
};

const CATEGORY_FALLBACK_COLORS = [
  '#3C493F',
  '#A16207',
  '#4F6D7A',
  '#8C5E58',
  '#6B7A68',
  '#78716C',
  '#52525B',
];

interface TrendDayItem {
  date: string;
  shortLabel: string;
  completedCount: number;
  isToday: boolean;
}

export const TaskDistributionChart: React.FC<TaskDistributionChartProps> = ({
  tasks,
  allTasks = [],
  categories,
  activeDateStr,
  onFilterStatus,
  selectedStatus,
  onFilterCategory,
  selectedCategoryFilter = 'all',
  isDarkGlass = false,
  defaultOpen = false,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const [chartMode, setChartMode] = useState<ChartDisplayMode>('status');
  const [hoveredSlice, setHoveredSlice] = useState<SliceData | null>(null);
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  // 1. 状态分布数据
  const statusCounts: Record<TaskStatus, number> = {
    completed: tasks.filter((t) => t.status === 'completed').length,
    todo: tasks.filter((t) => t.status === 'todo').length,
    pending: tasks.filter((t) => t.status === 'pending').length,
    cancelled: tasks.filter((t) => t.status === 'cancelled').length,
  };

  const statusDataset: SliceData[] = (
    ['completed', 'todo', 'pending', 'cancelled'] as TaskStatus[]
  ).map((st) => ({
    id: st,
    label: STATUS_META[st].label,
    count: statusCounts[st],
    color: isDarkGlass
      ? STATUS_META[st].colorDark
      : STATUS_META[st].colorLight,
    type: 'status',
  }));

  // 2. 分类负载数据
  const categoryDataset: SliceData[] = categories.map((cat, idx) => ({
    id: cat.id,
    label: cat.name,
    count: tasks.filter((t) => t.categoryId === cat.id).length,
    color:
      cat.color ||
      CATEGORY_FALLBACK_COLORS[idx % CATEGORY_FALLBACK_COLORS.length],
    type: 'category',
    icon: cat.icon,
  }));

  const activeDataset = chartMode === 'status' ? statusDataset : categoryDataset;
  const totalCount = tasks.length;
  const completedCount = statusCounts.completed;
  const completionRate =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // 3. 过去一周完成趋势数据
  const pastWeekTrendData = useMemo(() => {
    const pool = allTasks && allTasks.length > 0 ? allTasks : tasks;
    const days: TrendDayItem[] = [];

    for (let offset = -6; offset <= 0; offset++) {
      const dStr = addDaysStr(activeDateStr, offset);
      const isToday = offset === 0;
      const count = pool.filter(
        (t) =>
          t.status === 'completed' &&
          (t.plannedDate === dStr ||
            (t.completedAt && t.completedAt.slice(0, 10) === dStr))
      ).length;

      let shortLabel = formatShortDdl(dStr);
      if (offset === -1) shortLabel = '昨日';
      else if (offset === 0) shortLabel = '今日';

      days.push({
        date: dStr,
        shortLabel,
        completedCount: count,
        isToday,
      });
    }

    const priorDays = days.slice(0, 6);
    const priorSum = priorDays.reduce((acc, d) => acc + d.completedCount, 0);
    const avgPastWeek =
      priorDays.length > 0
        ? Math.round((priorSum / priorDays.length) * 10) / 10
        : 0;

    const todayCount = days[days.length - 1]?.completedCount ?? 0;
    const diffFromAvg = Math.round((todayCount - avgPastWeek) * 10) / 10;
    const diffPct =
      avgPastWeek > 0
        ? Math.round(((todayCount - avgPastWeek) / avgPastWeek) * 100)
        : todayCount > 0
        ? 100
        : 0;

    return {
      days,
      avgPastWeek,
      todayCount,
      diffFromAvg,
      diffPct,
      totalPastWeekCompleted: priorSum + todayCount,
    };
  }, [allTasks, tasks, activeDateStr]);

  // 4. 坐标保持型胶囊环形图分段计算（平滑 stroke-dasharray / stroke-dashoffset 过渡）
  const donutSize = 104;
  const donutCenter = donutSize / 2;
  const donutR = 38;
  const donutStroke = 11;
  const circumference = 2 * Math.PI * donutR;

  const donutSegments = useMemo(() => {
    const positive = activeDataset.filter((d) => d.count > 0);
    if (positive.length === 0 || totalCount === 0) return [];
    const gapPx = positive.length > 1 ? 8 : 0;
    let cursor = 0;
    return positive.map((item) => {
      const rawLen = (item.count / totalCount) * circumference;
      const segLen = Math.max(4, rawLen - gapPx);
      const offset = -cursor;
      cursor += rawLen;
      return {
        ...item,
        segLen,
        offset,
      };
    });
  }, [activeDataset, totalCount, circumference]);

  // 5. 坐标保持型 7 日胶囊柱图几何计算
  const { days, todayCount, avgPastWeek, diffFromAvg, diffPct } =
    pastWeekTrendData;
  const hoveredTrendDay =
    hoveredDayIdx !== null ? days[hoveredDayIdx] ?? null : null;
  const barW = 310;
  const barH = 98;
  const padL = 14;
  const padR = 36;
  const padT = 15;
  const padB = 20;
  const plotW = barW - padL - padR;
  const plotH = barH - padT - padB;
  const maxVal = Math.max(
    ...days.map((d) => d.completedCount),
    Math.ceil(avgPastWeek) + 1,
    4
  );
  const slotW = plotW / days.length;
  const pillW = Math.min(16, slotW * 0.46);
  const baseY = padT + plotH;
  const avgY = baseY - (avgPastWeek / maxVal) * plotH;

  return (
    <div
      className="pt-2 pb-2 px-3 mt-1.5 transition-all duration-200"
      style={{
        backgroundColor: 'var(--card)',
        border: 'var(--border)',
        borderRadius: 'var(--r-inner)',
        color: 'var(--ink)',
      }}
    >
      {/* 顶部可点击展开/收起头部栏 + 三态切换器 */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        title={isOpen ? '点击收起图表分析面板' : '点击展开图表分析面板'}
        className={`flex items-center justify-between gap-1.5 cursor-pointer select-none ${
          isOpen ? 'mb-2 pb-1.5' : ''
        }`}
        style={{
          borderBottom: isOpen ? 'var(--border)' : 'none',
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <PieChartIcon
            className="w-3 h-3 shrink-0 opacity-80"
            style={{ color: 'var(--ink)' }}
          />
          <span
            className="text-[11.5px] font-semibold tracking-tight truncate"
            style={{ color: 'var(--ink)' }}
          >
            {chartMode === 'status'
              ? '完成状态分布'
              : chartMode === 'category'
              ? '各分类任务数占比'
              : '过去一周效率参考'}
          </span>
          {!isOpen && totalCount > 0 && (
            <span
              className="text-[10.5px] font-mono-tabular shrink-0"
              style={{ color: 'var(--muted)' }}
            >
              · {completionRate}% ({completedCount}/{totalCount})
            </span>
          )}
        </div>

        {/* 右侧：胶囊三态切换器 + 展开箭头 */}
        <div className="flex items-center gap-1 shrink-0">
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-0.5 p-[2px] rounded-full shrink-0"
            style={{
              backgroundColor: 'var(--surface)',
              border: 'var(--border)',
            }}
          >
            {(
              [
                { id: 'status', label: '状态', title: '查看任务完成/待办/延期/取消分布' },
                { id: 'category', label: '分类', title: '查看各分类的任务负载占比' },
                { id: 'efficiency', label: '效率', title: '查看今日与过去一周日均完成对比' },
              ] as const
            ).map((tab) => {
              const active = isOpen && chartMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (chartMode === tab.id && isOpen) {
                      setIsOpen(false);
                    } else {
                      setChartMode(tab.id);
                      setIsOpen(true);
                    }
                    setHoveredSlice(null);
                  }}
                  title={tab.title}
                  className="flex items-center gap-0.5 px-2 py-[2px] rounded-full text-[10px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'transparent',
                    color: active ? 'var(--ink-on-accent)' : 'var(--muted)',
                  }}
                >
                  {tab.id === 'efficiency' && (
                    <Activity className="w-2.5 h-2.5 shrink-0" />
                  )}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsOpen((prev) => !prev);
            }}
            aria-label={isOpen ? '收起图表' : '展开图表'}
            title={isOpen ? '收起图表' : '展开图表'}
            className="p-1 rounded-full transition-colors cursor-pointer"
            style={{ color: 'var(--muted)' }}
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                isOpen ? 'rotate-180' : ''
              }`}
              style={{ color: isOpen ? 'var(--ink)' : 'var(--muted)' }}
            />
          </button>
        </div>
      </div>

      {/* 下拉展开内容区 */}
      {isOpen && (
        <div className="pt-0.5 animate-in fade-in duration-150">
          {chartMode !== 'efficiency' ? (
            <>
              <div className="flex items-center justify-between gap-3">
                {/* 坐标保持型胶囊环形图 */}
                <div className="relative shrink-0 flex items-center justify-center">
                  <svg
                    width={donutSize}
                    height={donutSize}
                    viewBox={`0 0 ${donutSize} ${donutSize}`}
                    className="-rotate-90 overflow-visible"
                  >
                    {/* 虚线底环 */}
                    <circle
                      cx={donutCenter}
                      cy={donutCenter}
                      r={donutR}
                      fill="none"
                      stroke="var(--dashed-stroke)"
                      strokeWidth={donutStroke - 2}
                      strokeDasharray="4 4"
                    />
                    {donutSegments.map((seg) => {
                      const isHovered = hoveredSlice?.id === seg.id;
                      const isSelected =
                        seg.type === 'status'
                          ? selectedStatus === seg.id
                          : selectedCategoryFilter === seg.id;
                      return (
                        <circle
                          key={seg.id}
                          cx={donutCenter}
                          cy={donutCenter}
                          r={donutR}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={
                            isHovered || isSelected
                              ? donutStroke + 2
                              : donutStroke
                          }
                          strokeLinecap="round"
                          strokeDasharray={`${seg.segLen} ${circumference}`}
                          strokeDashoffset={seg.offset}
                          opacity={
                            hoveredSlice && !isHovered ? 0.36 : 1
                          }
                          className="cursor-pointer"
                          style={{
                            transition:
                              'stroke-dasharray 440ms cubic-bezier(0.22,1,0.36,1), stroke-dashoffset 440ms cubic-bezier(0.22,1,0.36,1), stroke-width 180ms ease, opacity 180ms ease',
                          }}
                          onMouseEnter={() => setHoveredSlice(seg)}
                          onMouseLeave={() => setHoveredSlice(null)}
                          onClick={() => {
                            if (seg.type === 'status' && onFilterStatus) {
                              onFilterStatus(seg.id as TaskStatus);
                            } else if (
                              seg.type === 'category' &&
                              onFilterCategory
                            ) {
                              onFilterCategory(
                                selectedCategoryFilter === seg.id
                                  ? 'all'
                                  : seg.id
                              );
                            }
                          }}
                        />
                      );
                    })}
                  </svg>

                  {/* 环心动态读数 */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    {hoveredSlice ? (
                      <>
                        <span
                          className="font-mono-tabular text-[13px] font-bold leading-none"
                          style={{ color: 'var(--ink)' }}
                        >
                          {hoveredSlice.count}
                        </span>
                        <span
                          className="text-[9.5px] font-medium"
                          style={{ color: 'var(--muted)' }}
                        >
                          {totalCount > 0
                            ? Math.round(
                                (hoveredSlice.count / totalCount) * 100
                              )
                            : 0}
                          %
                        </span>
                      </>
                    ) : totalCount === 0 ? (
                      <span
                        className="text-[9.5px]"
                        style={{ color: 'var(--muted)' }}
                      >
                        暂无事项
                      </span>
                    ) : chartMode === 'status' ? (
                      <>
                        <span
                          className="font-mono-tabular text-[13px] font-bold leading-none"
                          style={{ color: 'var(--ink)' }}
                        >
                          {completionRate}%
                        </span>
                        <span
                          className="text-[9px] font-mono-tabular"
                          style={{ color: 'var(--muted)' }}
                        >
                          {completedCount}/{totalCount}
                        </span>
                      </>
                    ) : (
                      <>
                        <span
                          className="font-mono-tabular text-[13px] font-bold leading-none"
                          style={{ color: 'var(--ink)' }}
                        >
                          {totalCount}
                        </span>
                        <span
                          className="text-[9px] font-mono-tabular"
                          style={{ color: 'var(--muted)' }}
                        >
                          共 {categories.length} 类
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* 右侧交互图例 */}
                <div className="flex-1 min-w-0 flex flex-col justify-center space-y-0.5">
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 max-h-[84px] overflow-y-auto widget-scroll">
                    {activeDataset.map((item) => {
                      const isHovered = hoveredSlice?.id === item.id;
                      const isSelected =
                        item.type === 'status'
                          ? selectedStatus === item.id
                          : selectedCategoryFilter === item.id;
                      const pct =
                        totalCount > 0
                          ? Math.round((item.count / totalCount) * 100)
                          : 0;

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setHoveredSlice(item)}
                          onMouseLeave={() => setHoveredSlice(null)}
                          onClick={() => {
                            if (item.type === 'status' && onFilterStatus) {
                              onFilterStatus(item.id as TaskStatus);
                            } else if (
                              item.type === 'category' &&
                              onFilterCategory
                            ) {
                              onFilterCategory(
                                selectedCategoryFilter === item.id
                                  ? 'all'
                                  : item.id
                              );
                            }
                          }}
                          className="flex items-center justify-between px-2 py-[3px] rounded-full text-left transition-all cursor-pointer"
                          style={{
                            backgroundColor:
                              isHovered || isSelected
                                ? 'var(--accent-wash)'
                                : 'transparent',
                            color:
                              isHovered || isSelected
                                ? 'var(--ink)'
                                : 'var(--muted)',
                          }}
                          title={
                            item.type === 'status'
                              ? `点击筛选查看「${item.label}」`
                              : `点击筛选分类「${item.label}」`
                          }
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              style={{ backgroundColor: item.color }}
                              className="w-2 h-2 rounded-full shrink-0"
                            />
                            {item.icon && item.icon !== 'none' && (
                              <CategoryIcon
                                icon={item.icon}
                                className="w-2.5 h-2.5 shrink-0 opacity-75"
                              />
                            )}
                            <span className="text-[10.5px] truncate font-medium">
                              {item.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0 font-mono-tabular text-[10px]">
                            <span
                              className="font-semibold"
                              style={{
                                color:
                                  item.count > 0
                                    ? 'var(--ink)'
                                    : 'var(--muted)',
                                opacity: item.count > 0 ? 1 : 0.45,
                              }}
                            >
                              {item.count}
                            </span>
                            {item.count > 0 && (
                              <span
                                className="text-[9px]"
                                style={{ color: 'var(--muted)' }}
                              >
                                ({pct}%)
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 底部极简效率对比快速提示条 */}
              <button
                type="button"
                onClick={() => setChartMode('efficiency')}
                className="w-full mt-2 pt-1.5 flex items-center justify-between text-[10.5px] transition-colors select-none cursor-pointer"
                style={{
                  borderTop: 'var(--border)',
                  color: 'var(--muted)',
                }}
                title="点击切换至 7 日效率胶囊柱图"
              >
                <span className="flex items-center gap-1.5">
                  <Activity
                    className="w-3 h-3 shrink-0"
                    style={{ color: 'var(--ink)' }}
                  />
                  <span>
                    已完成{' '}
                    <strong
                      className="font-mono-tabular"
                      style={{ color: 'var(--ink)' }}
                    >
                      {todayCount}
                    </strong>{' '}
                    件
                  </span>
                  <span className="text-[10px] font-mono-tabular opacity-75">
                    · 周均 {avgPastWeek} 件
                  </span>
                </span>

                <span className="flex items-center gap-1.5 shrink-0 font-mono-tabular text-[10px]">
                  <span
                    className="px-1.5 py-0.5 rounded-full font-semibold"
                    style={{
                      backgroundColor:
                        diffFromAvg >= 0 ? 'var(--accent)' : 'var(--surface)',
                      color:
                        diffFromAvg >= 0
                          ? 'var(--ink-on-accent)'
                          : 'var(--muted)',
                    }}
                  >
                    {diffFromAvg > 0
                      ? `+${diffPct}% vs 周均`
                      : diffFromAvg < 0
                      ? `差 ${Math.abs(diffFromAvg)} 件`
                      : '持平周均'}
                  </span>
                  <span>趋势 ›</span>
                </span>
              </button>
            </>
          ) : (
            /* 视图三：7 日全胶囊对比柱图（坐标保持、虚线零值胶囊、端点圆点） */
            <div className="space-y-1.5">
              <div
                className="flex items-center justify-between px-2.5 py-1.5 rounded-full"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: 'var(--border)',
                }}
              >
                <div className="flex items-center gap-2 text-[11px]">
                  <span
                    className="flex items-center gap-1"
                    style={{ color: 'var(--muted)' }}
                  >
                    <Calendar className="w-3 h-3" />
                    完成{' '}
                    <strong
                      className="font-mono-tabular"
                      style={{ color: 'var(--ink)' }}
                    >
                      {todayCount}
                    </strong>
                  </span>
                  <span style={{ color: 'var(--border-color)' }}>·</span>
                  <span
                    className="font-mono-tabular"
                    style={{ color: 'var(--muted)' }}
                  >
                    周均{' '}
                    <strong style={{ color: 'var(--ink)' }}>
                      {avgPastWeek}
                    </strong>
                  </span>
                </div>

                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold font-mono-tabular"
                  style={{
                    backgroundColor:
                      diffFromAvg >= 0 ? 'var(--accent)' : 'var(--card)',
                    color:
                      diffFromAvg >= 0
                        ? 'var(--ink-on-accent)'
                        : 'var(--muted)',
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
                      ? `+${diffPct}%`
                      : diffFromAvg < 0
                      ? `差 ${Math.abs(diffFromAvg)}`
                      : '持平'}
                  </span>
                </span>
              </div>

              <div
                className="relative w-full flex items-center justify-center px-1 py-1"
                style={{
                  backgroundColor: 'var(--surface)',
                  border: 'var(--border)',
                  borderRadius: '14px',
                }}
              >
                <svg
                  viewBox={`0 0 ${barW} ${barH}`}
                  className="w-full h-[98px] overflow-visible select-none"
                >
                  {/* 周均水平虚线 */}
                  <line
                    x1={padL - 2}
                    x2={barW - padR + 2}
                    y1={avgY}
                    y2={avgY}
                    stroke="var(--muted)"
                    strokeWidth={1.2}
                    strokeDasharray="3.5 3"
                    opacity={0.55}
                    style={{
                      transition:
                        'y1 380ms cubic-bezier(0.22,1,0.36,1), y2 380ms cubic-bezier(0.22,1,0.36,1)',
                    }}
                  />
                  <text
                    x={barW - padR + 4}
                    y={avgY + 3}
                    fontSize="8.5"
                    fontWeight="600"
                    fill="var(--muted)"
                    fontFamily="ui-monospace, monospace"
                  >
                    均{avgPastWeek}
                  </text>

                  {days.map((d, i) => {
                    const cx = padL + i * slotW + slotW / 2;
                    const isHovered = hoveredDayIdx === i;
                    const hasVal = d.completedCount > 0;
                    const h = hasVal
                      ? Math.max(pillW, (d.completedCount / maxVal) * plotH)
                      : Math.max(16, plotH * 0.34);
                    const y = baseY - h;
                    const x = cx - pillW / 2;
                    const r = pillW / 2;
                    const fill =
                      d.isToday || isHovered ? 'var(--accent)' : 'var(--calm)';

                    return (
                      <g
                        key={i}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredDayIdx(i)}
                        onMouseLeave={() => setHoveredDayIdx(null)}
                      >
                        <rect
                          x={cx - slotW * 0.42}
                          y={padT - 3}
                          width={slotW * 0.84}
                          height={plotH + 6}
                          rx={9}
                          fill="var(--accent-wash)"
                          opacity={isHovered ? 1 : 0}
                          style={{ transition: 'opacity 180ms ease' }}
                        />

                        {hasVal ? (
                          <>
                            <rect
                              x={x}
                              y={y}
                              width={pillW}
                              height={h}
                              rx={r}
                              ry={r}
                              fill={fill}
                              opacity={
                                hoveredDayIdx !== null && !isHovered ? 0.42 : 0.96
                              }
                              style={{
                                transition:
                                  'y 400ms cubic-bezier(0.22,1,0.36,1), height 400ms cubic-bezier(0.22,1,0.36,1), fill 180ms ease, opacity 180ms ease',
                              }}
                            />
                            <circle
                              cx={cx}
                              cy={y + r * 0.68}
                              r={2.2}
                              fill="var(--ink-on-accent)"
                              style={{
                                transition:
                                  'cy 400ms cubic-bezier(0.22,1,0.36,1)',
                              }}
                            />
                          </>
                        ) : (
                          <rect
                            x={x}
                            y={y}
                            width={pillW}
                            height={h}
                            rx={r}
                            ry={r}
                            fill="transparent"
                            stroke="var(--dashed-stroke)"
                            strokeWidth={1.5}
                            strokeDasharray="3.5 3"
                          />
                        )}

                        <text
                          x={cx}
                          y={y - 4.5}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight={d.isToday || isHovered ? '700' : '600'}
                          fontFamily="ui-monospace, monospace"
                          fill={hasVal ? 'var(--ink)' : 'var(--muted)'}
                          opacity={hasVal ? 0.9 : 0.5}
                        >
                          {d.completedCount}
                        </text>

                        <text
                          x={cx}
                          y={barH - 4}
                          textAnchor="middle"
                          fontSize={d.isToday ? '9' : '8.5'}
                          fontWeight={d.isToday || isHovered ? '700' : '500'}
                          fill={
                            d.isToday || isHovered
                              ? 'var(--ink)'
                              : 'var(--muted)'
                          }
                          fontFamily="ui-sans-serif, system-ui"
                        >
                          {d.shortLabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {hoveredTrendDay && (
                  <div
                    className="pointer-events-none absolute top-1 right-2 px-2.5 py-1 rounded-full text-[10px] leading-tight shadow-md z-30 font-mono-tabular"
                    style={{
                      backgroundColor: 'var(--rail)',
                      color: 'var(--ink-on-dark)',
                      border: '1px solid rgba(255,255,255,0.12)',
                    }}
                  >
                    <span className="font-semibold">
                      {hoveredTrendDay.shortLabel}
                    </span>{' '}
                    ·{' '}
                    <strong style={{ color: 'var(--accent)' }}>
                      {hoveredTrendDay.completedCount}
                    </strong>{' '}
                    件 (
                    {hoveredTrendDay.completedCount >= avgPastWeek ? '+' : ''}
                    {Math.round(
                      (hoveredTrendDay.completedCount - avgPastWeek) * 10
                    ) / 10}
                    )
                  </div>
                )}
              </div>

              <div
                className="flex items-center justify-between px-1 text-[9.5px]"
                style={{ color: 'var(--muted)' }}
              >
                <span>胶囊实柱 · 零值虚线轮廓</span>
                <span className="font-mono-tabular">
                  近 7 天累计 {pastWeekTrendData.totalPastWeekCompleted} 件
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
