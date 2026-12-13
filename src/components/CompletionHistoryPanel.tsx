import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Calendar,
  Star,
  Filter,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Category, Task, addDaysStr } from '../types';

interface CompletionHistoryPanelProps {
  tasks: Task[];
  categories: Category[];
  todayStr: string;
  selectedReviewDate: string;
  onSelectReviewDate?: (dateStr: string) => void;
  isDarkGlass?: boolean;
}

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function toLocalDateStr(isoStr?: string): string | null {
  if (!isoStr) return null;
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateMeta(dateStr: string, todayStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekday = WEEKDAY_LABELS[dt.getDay()] || '';
  const shortDate = `${String(m || 1).padStart(2, '0')}/${String(d || 1).padStart(2, '0')}`;
  let relativeLabel = shortDate;
  if (dateStr === todayStr) relativeLabel = '今日';
  else if (dateStr === addDaysStr(todayStr, -1)) relativeLabel = '昨日';
  return {
    shortDate,
    weekday,
    relativeLabel,
    fullLabel:
      dateStr === todayStr
        ? `今日 (${shortDate} ${weekday})`
        : dateStr === addDaysStr(todayStr, -1)
        ? `昨日 (${shortDate} ${weekday})`
        : `${shortDate} ${weekday}`,
  };
}

function formatCompletionTimeLabel(
  completedAt: string | undefined,
  groupDateStr: string
): { display: string; fullTitle: string } {
  if (!completedAt) {
    return { display: '已完成', fullTitle: '未记录具体完成时刻' };
  }
  const d = new Date(completedAt);
  if (isNaN(d.getTime())) {
    return { display: '已完成', fullTitle: '未记录具体完成时刻' };
  }
  const hhmm = d.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const fullTitle = d.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const localCompletedDate = toLocalDateStr(completedAt);
  if (localCompletedDate && localCompletedDate !== groupDateStr) {
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return {
      display: `${mm}/${dd} ${hhmm}`,
      fullTitle: `完成于 ${fullTitle}（原计划日期 ${groupDateStr}）`,
    };
  }
  return {
    display: hhmm,
    fullTitle: `完成于 ${fullTitle}`,
  };
}

export const CompletionHistoryPanel: React.FC<CompletionHistoryPanelProps> = ({
  tasks,
  categories,
  todayStr,
  selectedReviewDate,
  onSelectReviewDate,
  isDarkGlass = false,
}) => {
  const [focusedDay, setFocusedDay] = useState<string | 'all'>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  // 构建过去 7 天（todayStr - 6 天至 todayStr）的日期范围与每日已完成任务分组
  const historySummary = useMemo(() => {
    const windowDates: string[] = [];
    for (let offset = -6; offset <= 0; offset += 1) {
      windowDates.push(addDaysStr(todayStr, offset));
    }
    const minDate = windowDates[0];
    const maxDate = windowDates[windowDates.length - 1];

    const grouped = new Map<string, Task[]>();
    for (const dt of windowDates) {
      grouped.set(dt, []);
    }

    for (const task of tasks) {
      if (task.status !== 'completed') continue;
      if (selectedCategoryId !== 'all' && task.categoryId !== selectedCategoryId) {
        continue;
      }

      const completedLocalDate = toLocalDateStr(task.completedAt);
      let bucketDate: string | null = null;

      if (task.plannedDate >= minDate && task.plannedDate <= maxDate) {
        bucketDate = task.plannedDate;
      } else if (
        completedLocalDate &&
        completedLocalDate >= minDate &&
        completedLocalDate <= maxDate
      ) {
        bucketDate = completedLocalDate;
      }

      if (bucketDate) {
        grouped.get(bucketDate)?.push(task);
      }
    }

    // 按时间顺序构建 7 日柱状条（从最早到今日），按倒序构建详细清单（今日优先）
    const dayBars = windowDates.map((dateStr) => {
      const list = (grouped.get(dateStr) || []).slice().sort((a, b) => {
        const ta = a.completedAt ? Date.parse(a.completedAt) : 0;
        const tb = b.completedAt ? Date.parse(b.completedAt) : 0;
        if (ta !== tb) return tb - ta;
        return (a.order ?? 0) - (b.order ?? 0);
      });
      return {
        dateStr,
        meta: parseDateMeta(dateStr, todayStr),
        tasks: list,
        count: list.length,
      };
    });

    const totalCompleted = dayBars.reduce((sum, d) => sum + d.count, 0);
    const activeDays = dayBars.filter((d) => d.count > 0).length;
    const peakCount = dayBars.reduce((max, d) => Math.max(max, d.count), 1);
    const avgPerDay = Math.round((totalCompleted / 7) * 10) / 10;

    return {
      dayBars,
      dayGroupsDesc: dayBars.slice().reverse(),
      totalCompleted,
      activeDays,
      peakCount,
      avgPerDay,
    };
  }, [tasks, todayStr, selectedCategoryId]);

  const visibleGroups = useMemo(() => {
    if (focusedDay === 'all') {
      return historySummary.dayGroupsDesc;
    }
    return historySummary.dayGroupsDesc.filter((g) => g.dateStr === focusedDay);
  }, [focusedDay, historySummary.dayGroupsDesc]);

  const visibleTaskTotal = visibleGroups.reduce((sum, g) => sum + g.count, 0);

  const cardSurface = isDarkGlass
    ? 'bg-white/[0.04] border-white/10'
    : 'bg-white/85 border-stone-200/80 shadow-2xs';
  const headingCls = isDarkGlass ? 'text-stone-100' : 'text-stone-800';
  const mutedCls = isDarkGlass ? 'text-stone-400' : 'text-stone-500';
  const hairlineCls = isDarkGlass ? 'border-white/10' : 'border-stone-200/75';

  return (
    <section
      aria-label="过去 7 天完成历史"
      className={`p-4 rounded-2xl border space-y-3.5 ${cardSurface}`}
    >
      {/* 标题与 7 日总产出指标 */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <h3 className={`text-[13.5px] font-semibold tracking-tight ${headingCls}`}>
              完成历史（过去 7 天）
            </h3>
            <button
              type="button"
              onClick={() => setIsCollapsed((v) => !v)}
              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                isDarkGlass
                  ? 'text-stone-400 hover:text-white hover:bg-white/10'
                  : 'text-stone-500 hover:text-stone-800 hover:bg-stone-100'
              }`}
              title={isCollapsed ? '展开 7 天完成历史清单' : '收起 7 天完成历史清单'}
              aria-expanded={!isCollapsed}
            >
              {isCollapsed ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <div className={`text-[11.5px] flex items-center gap-2 flex-wrap ${mutedCls}`}>
            <span>
              累计完成{' '}
              <strong
                className={`font-mono-tabular ${
                  isDarkGlass ? 'text-emerald-300' : 'text-emerald-700'
                }`}
              >
                {historySummary.totalCompleted}
              </strong>{' '}
              项
            </span>
            <span aria-hidden="true">·</span>
            <span>
              日均{' '}
              <strong className={`font-mono-tabular ${headingCls}`}>
                {historySummary.avgPerDay}
              </strong>{' '}
              项
            </span>
            <span aria-hidden="true">·</span>
            <span>
              活跃{' '}
              <strong className={`font-mono-tabular ${headingCls}`}>
                {historySummary.activeDays}
              </strong>
              /7 天
            </span>
          </div>
        </div>

        {/* 右侧：按分类筛选 + 全部 7 天重置按钮 */}
        <div className="flex items-center gap-2 shrink-0">
          {focusedDay !== 'all' && (
            <button
              type="button"
              onClick={() => setFocusedDay('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isDarkGlass
                  ? 'bg-white/10 hover:bg-white/20 text-stone-200'
                  : 'bg-stone-100 hover:bg-stone-200 text-stone-700'
              }`}
            >
              查看全部 7 天
            </button>
          )}
          <label className="inline-flex items-center gap-1.5 text-[11.5px]">
            <Filter className={`w-3 h-3 ${mutedCls}`} />
            <select
              aria-label="按分类筛选 7 天完成历史"
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className={`px-2 py-1 rounded-lg border text-[11.5px] focus:outline-none cursor-pointer ${
                isDarkGlass
                  ? 'bg-black/35 border-white/15 text-stone-100'
                  : 'bg-stone-100/80 border-stone-200/90 text-stone-800'
              }`}
            >
              <option value="all">全部分类</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* 7 日每日产出概览条（点击单日即可快速聚焦当天清单） */}
      <div className="grid grid-cols-7 gap-1.5">
        {historySummary.dayBars.map((day) => {
          const isSelectedDay = focusedDay === day.dateStr;
          const heightPct =
            day.count > 0
              ? Math.max(20, Math.round((day.count / historySummary.peakCount) * 100))
              : 0;
          return (
            <button
              key={day.dateStr}
              type="button"
              onClick={() =>
                setFocusedDay((prev) => (prev === day.dateStr ? 'all' : day.dateStr))
              }
              title={`${day.meta.fullLabel} · 完成 ${day.count} 项（点击仅看当天）`}
              className={`flex flex-col items-center p-2 rounded-xl border transition-all cursor-pointer ${
                isSelectedDay
                  ? isDarkGlass
                    ? 'bg-emerald-500/20 border-emerald-400/55 ring-1 ring-emerald-400/35'
                    : 'bg-emerald-50 border-emerald-500/60 ring-1 ring-emerald-500/30'
                  : isDarkGlass
                  ? 'bg-black/25 border-white/10 hover:border-white/25 hover:bg-white/[0.06]'
                  : 'bg-stone-100/65 border-stone-200/75 hover:bg-stone-100 hover:border-stone-300'
              }`}
            >
              <span
                className={`text-[10.5px] font-medium whitespace-nowrap ${
                  day.dateStr === todayStr
                    ? isDarkGlass
                      ? 'text-emerald-300 font-semibold'
                      : 'text-emerald-700 font-semibold'
                    : headingCls
                }`}
              >
                {day.meta.relativeLabel}
              </span>
              <span className={`text-[9.5px] ${mutedCls}`}>{day.meta.weekday}</span>

              {/* 迷你产出高度指示槽 */}
              <div
                className={`w-full h-7 mt-1.5 rounded-md flex items-end justify-center p-0.5 ${
                  isDarkGlass ? 'bg-white/[0.05]' : 'bg-stone-200/60'
                }`}
              >
                <div
                  style={{ height: `${heightPct}%` }}
                  className={`w-full rounded-[4px] transition-all duration-300 ${
                    day.count === 0
                      ? 'opacity-0'
                      : isSelectedDay
                      ? isDarkGlass
                        ? 'bg-emerald-400'
                        : 'bg-emerald-600'
                      : isDarkGlass
                      ? 'bg-emerald-400/70'
                      : 'bg-emerald-600/75'
                  }`}
                />
              </div>

              <span
                className={`mt-1 text-[11px] font-mono-tabular font-semibold ${
                  day.count > 0
                    ? isDarkGlass
                      ? 'text-emerald-300'
                      : 'text-emerald-700'
                    : mutedCls
                }`}
              >
                {day.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 过去 7 天逐日详细完成清单与完成时间 */}
      {!isCollapsed && (
        <div
          className={`pt-2 border-t ${hairlineCls} space-y-3 max-h-72 overflow-y-auto pr-1 ${
            isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
          }`}
        >
          {visibleTaskTotal === 0 ? (
            <div className={`py-6 text-center text-[12px] ${mutedCls}`}>
              {focusedDay === 'all'
                ? '过去 7 天内暂无已完成任务记录，完成任务后将在此按天汇总完成时刻。'
                : `${parseDateMeta(focusedDay, todayStr).fullLabel} 暂无已完成任务记录。`}
            </div>
          ) : (
            visibleGroups.map((group) => {
              if (focusedDay === 'all' && group.count === 0) {
                return null;
              }
              const isCurrentReviewDate = group.dateStr === selectedReviewDate;
              return (
                <div key={group.dateStr} className="space-y-1.5">
                  {/* 单日分组头 */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <Calendar className={`w-3.5 h-3.5 shrink-0 ${mutedCls}`} />
                      <span className={`text-[12px] font-semibold ${headingCls}`}>
                        {group.meta.fullLabel}
                      </span>
                      <span className={`text-[11px] font-mono-tabular ${mutedCls}`}>
                        · {group.count} 项完成
                      </span>
                    </div>

                    {onSelectReviewDate && !isCurrentReviewDate && (
                      <button
                        type="button"
                        onClick={() => onSelectReviewDate(group.dateStr)}
                        className={`inline-flex items-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          isDarkGlass
                            ? 'text-stone-400 hover:text-amber-300'
                            : 'text-stone-500 hover:text-stone-900'
                        }`}
                        title={`切换到 ${group.dateStr} 查看当天复盘与快照`}
                      >
                        <span>复盘该日</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {/* 当日完成任务清单 */}
                  {group.tasks.length === 0 ? (
                    <p className={`text-[11.5px] pl-5 ${mutedCls}`}>当日暂无已完成任务</p>
                  ) : (
                    <ul
                      className={`divide-y ${
                        isDarkGlass ? 'divide-white/[0.07]' : 'divide-stone-200/70'
                      }`}
                    >
                      {group.tasks.map((task) => {
                        const cat = categoryMap.get(task.categoryId);
                        const timeInfo = formatCompletionTimeLabel(
                          task.completedAt,
                          group.dateStr
                        );
                        return (
                          <li
                            key={task.id}
                            className="py-1.5 pl-1 flex items-start justify-between gap-3 text-[12.5px]"
                          >
                            <div className="flex items-start gap-2 min-w-0 flex-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-[3px]" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {task.isPriority && (
                                    <Star
                                      className="w-3 h-3 fill-amber-500 text-amber-500 shrink-0"
                                      aria-label="重点事项"
                                    />
                                  )}
                                  <span
                                    className={`break-words font-medium ${
                                      isDarkGlass ? 'text-stone-100' : 'text-stone-800'
                                    }`}
                                  >
                                    {task.title}
                                  </span>
                                </div>

                                <div
                                  className={`mt-0.5 flex items-center gap-1.5 text-[11px] flex-wrap ${mutedCls}`}
                                >
                                  <span className="inline-flex items-center gap-1">
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{
                                        backgroundColor: cat?.color || '#6B7280',
                                      }}
                                    />
                                    <span>{cat?.name || '其他'}</span>
                                  </span>
                                  {(task.startTime || task.endTime) && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono-tabular">
                                        时段 {task.startTime || '--:--'}
                                        {task.endTime ? `–${task.endTime}` : ''}
                                      </span>
                                    </>
                                  )}
                                  {task.note && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="truncate max-w-[220px]">
                                        {task.note}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* 右侧完成时间（等宽数字对齐） */}
                            <div
                              title={timeInfo.fullTitle}
                              className={`inline-flex items-center gap-1 font-mono-tabular text-[11px] whitespace-nowrap shrink-0 pt-0.5 ${
                                isDarkGlass ? 'text-emerald-300/90' : 'text-emerald-700'
                              }`}
                            >
                              <Clock className="w-3 h-3 opacity-75 shrink-0" />
                              <span>{timeInfo.display}</span>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
};
