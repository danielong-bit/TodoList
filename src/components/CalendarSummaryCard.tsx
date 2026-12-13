import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronDown,
  Search,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Tag,
  X,
  CalendarDays,
  CalendarPlus,
  ExternalLink,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  Category,
  Task,
  addDaysStr,
} from '../types';
import {
  CalendarEventItem,
  HOLIDAY_REGION_OPTIONS,
  HolidayRegionKey,
  buildGoogleCalendarCreateUrl,
} from '../googleCalendar';

export interface TagCloudItem {
  tag: string;
  count: number;
}

interface CalendarSummaryCardProps {
  activeDateStr: string;
  todayStr: string;
  tasksForActiveDate: Task[];
  allTasks: Task[];
  categories: Category[];
  selectedCategoryFilter: string;
  onSelectCategoryFilter: (catId: string) => void;
  availableTags?: TagCloudItem[];
  selectedTagFilter?: string | null;
  onSelectTagFilter?: (tag: string | null) => void;
  onSelectDate: (dateStr: string) => void;
  showMiniStrip?: boolean;
  onToggleMiniStrip?: () => void;
  isSearchOpen?: boolean;
  onToggleSearch?: () => void;
  isBatchMode?: boolean;
  selectedCount?: number;
  visibleCount?: number;
  allVisibleSelected?: boolean;
  onToggleBatchMode?: () => void;
  onToggleSelectAllVisible?: () => void;
  isDarkGlass?: boolean;
  // Google Calendar (Holidays & Important Dates) integration
  calendarEventsByDate?: Record<string, CalendarEventItem[]>;
  upcomingCalendarEvents?: CalendarEventItem[];
  isGoogleConnected?: boolean;
  googleUserEmail?: string | null;
  isSigningInGoogle?: boolean;
  isLoadingCalendar?: boolean;
  needsCalendarAuth?: boolean;
  calendarError?: string | null;
  holidayRegion?: HolidayRegionKey;
  onChangeHolidayRegion?: (region: HolidayRegionKey) => void;
  onConnectGoogleCalendar?: () => void;
  onRefreshGoogleCalendar?: () => void;
  onOpenCalendarView?: () => void;
}

const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function parseDateParts(dateStr: string, todayStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  const weekday = WEEKDAY_ZH[dateObj.getDay()] || '';
  const dayNum = String(d || 1).padStart(2, '0');

  let relLabel = `${m}/${d} ${weekday}`;
  if (dateStr === todayStr) relLabel = `今日 · ${weekday}`;
  else if (dateStr === addDaysStr(todayStr, -1)) relLabel = `昨日 · ${weekday}`;
  else if (dateStr === addDaysStr(todayStr, 1)) relLabel = `明日 · ${weekday}`;

  return { month: m || 1, day: d || 1, dayNum, weekday, relLabel };
}

export const CalendarSummaryCard: React.FC<CalendarSummaryCardProps> = ({
  activeDateStr,
  todayStr,
  tasksForActiveDate,
  allTasks,
  categories,
  selectedCategoryFilter,
  onSelectCategoryFilter,
  availableTags,
  selectedTagFilter = null,
  onSelectTagFilter,
  onSelectDate,
  showMiniStrip = false,
  onToggleMiniStrip,
  isSearchOpen = false,
  onToggleSearch,
  isBatchMode = false,
  selectedCount = 0,
  visibleCount = 0,
  allVisibleSelected = false,
  onToggleBatchMode,
  onToggleSelectAllVisible,
  isDarkGlass = false,
  calendarEventsByDate = {},
  upcomingCalendarEvents = [],
  isGoogleConnected = false,
  googleUserEmail = null,
  isSigningInGoogle = false,
  isLoadingCalendar = false,
  needsCalendarAuth = false,
  calendarError = null,
  holidayRegion = 'auto',
  onChangeHolidayRegion,
  onConnectGoogleCalendar,
  onRefreshGoogleCalendar,
  onOpenCalendarView,
}) => {
  const { relLabel } = parseDateParts(activeDateStr, todayStr);

  // 统计当前选中日期的任务完成进度（排除已取消任务作为有效追踪基数）
  const activeTrackable = tasksForActiveDate.filter((t) => t.status !== 'cancelled');
  const totalCount = activeTrackable.length;
  const completedCount = activeTrackable.filter((t) => t.status === 'completed').length;
  const priorityCount = activeTrackable.filter(
    (t) => t.isPriority && t.status !== 'completed'
  ).length;

  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // 环形进度条几何参数与完成任务时的微小缩放反馈
  const ringRadius = 6.8;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressPct / 100);
  const [isRingPopping, setIsRingPopping] = useState(false);
  const prevCompletedRef = useRef<number>(completedCount);
  const prevDateRef = useRef<string>(activeDateStr);

  useEffect(() => {
    if (prevDateRef.current !== activeDateStr) {
      prevDateRef.current = activeDateStr;
      prevCompletedRef.current = completedCount;
      setIsRingPopping(false);
      return;
    }

    if (completedCount > prevCompletedRef.current) {
      setIsRingPopping(true);
      const timer = window.setTimeout(() => setIsRingPopping(false), 480);
      prevCompletedRef.current = completedCount;
      return () => window.clearTimeout(timer);
    }

    prevCompletedRef.current = completedCount;
  }, [completedCount, activeDateStr]);

  // 统计当前选中日期各分类分布情况
  const categoryBreakdown = categories
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((cat) => {
      const catTasks = activeTrackable.filter((t) => t.categoryId === cat.id);
      const catCompleted = catTasks.filter((t) => t.status === 'completed').length;
      const pctOfDay =
        totalCount > 0 ? Math.round((catTasks.length / totalCount) * 100) : 0;
      return {
        category: cat,
        total: catTasks.length,
        completed: catCompleted,
        pctOfDay,
        color: cat.color || '#4A6B82',
      };
    })
    .filter((item) => item.total > 0);

  // 标签云统计（支持由父组件传入，或按当日活跃任务自动聚合）
  const tagCloudList: TagCloudItem[] = useMemo(() => {
    if (availableTags) return availableTags;
    const counts = new Map<string, number>();
    for (const t of activeTrackable) {
      for (const rawTag of t.tags || []) {
        const clean = rawTag.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [availableTags, activeTrackable]);

  const maxTagCount = tagCloudList.reduce((max, item) => Math.max(max, item.count), 1);

  // 5日迷你日历横条数据 (-2 ~ +2)
  const miniStripDays = [-2, -1, 0, 1, 2].map((offset) => {
    const dStr = addDaysStr(activeDateStr, offset);
    const parts = parseDateParts(dStr, todayStr);
    const dayTasks = allTasks.filter(
      (t) => t.plannedDate === dStr && t.status !== 'cancelled'
    );
    const dayCompleted = dayTasks.filter((t) => t.status === 'completed').length;
    const events = calendarEventsByDate[dStr] || [];
    const holidays = events.filter((e) => e.kind === 'holiday');
    const importantEvents = events.filter((e) => e.kind === 'important');
    return {
      dateStr: dStr,
      dayNum: parts.dayNum,
      weekday: parts.weekday.replace('周', ''),
      isToday: dStr === todayStr,
      isSelected: dStr === activeDateStr,
      total: dayTasks.length,
      completed: dayCompleted,
      holidays,
      importantEvents,
    };
  });

  const activeDateEvents = calendarEventsByDate[activeDateStr] || [];
  const activeHolidays = activeDateEvents.filter((e) => e.kind === 'holiday');
  const activeImportantEvents = activeDateEvents.filter((e) => e.kind === 'important');

  const ringStrokeColor = isDarkGlass ? '#2DD4BF' : '#0F766E';

  // Pre-fill top active/priority task for quick Google Calendar link
  const featuredTaskForDate =
    activeTrackable.find((t) => t.isPriority && t.status !== 'completed') ||
    activeTrackable.find((t) => t.status !== 'completed') ||
    null;

  const quickGoogleCalendarCreateHref = buildGoogleCalendarCreateUrl({
    title: featuredTaskForDate?.title || '重要日程 / 备忘提醒',
    dateStr: activeDateStr,
    startTime: featuredTaskForDate?.startTime,
    endTime: featuredTaskForDate?.endTime,
    details: featuredTaskForDate
      ? `来自待办清单的重要事项 (${featuredTaskForDate.plannedDate})`
      : `重要日期标记 (${activeDateStr})`,
  });

  const showCalendarPanel = showMiniStrip;
  const [isFilterBarOpen, setIsFilterBarOpen] = useState(false);
  const hasActiveFilter = selectedCategoryFilter !== 'all' || Boolean(selectedTagFilter);
  const showFilters = isFilterBarOpen || hasActiveFilter;

  return (
    <div className="space-y-1.5 pt-0.5">
      {/* 单行清爽的日程进度与实用工具栏（零胶囊堆砌，筛选按需展开） */}
      <div className="flex items-center justify-between gap-2">
        {/* 左侧：环形进度 + 日期与计数（点击展开 5 日迷你日历） */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onToggleMiniStrip}
            title="展开或收起 5 日日程切换"
            className={`group/cal inline-flex items-center gap-1.5 py-0.5 px-1 -ml-1 rounded-lg text-[12px] transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
              isDarkGlass
                ? 'hover:bg-white/[0.08] text-stone-200'
                : 'hover:bg-black/[0.04] text-[#22211E]'
            }`}
          >
            <motion.div
              animate={
                isRingPopping
                  ? { scale: [1, 1.24, 0.95, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.36, ease: 'easeOut' }}
              className="relative w-[16px] h-[16px] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <svg
                viewBox="0 0 20 20"
                className="w-[16px] h-[16px] -rotate-90 overflow-visible"
              >
                <circle
                  cx="10"
                  cy="10"
                  r={ringRadius}
                  fill="none"
                  strokeWidth={2.2}
                  className={isDarkGlass ? 'stroke-white/18' : 'stroke-black/12'}
                />
                <motion.circle
                  cx="10"
                  cy="10"
                  r={ringRadius}
                  fill="none"
                  stroke={ringStrokeColor}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  initial={false}
                  animate={{ strokeDashoffset: ringDashOffset }}
                  transition={{
                    type: 'spring',
                    stiffness: 180,
                    damping: 22,
                    mass: 0.75,
                  }}
                />
              </svg>
            </motion.div>

            <span className="font-medium truncate">{relLabel}</span>
            <span className={isDarkGlass ? 'text-stone-400' : 'text-stone-400'} aria-hidden="true">·</span>
            <motion.span
              animate={isRingPopping ? { scale: [1, 1.1, 1] } : { scale: 1 }}
              transition={{ duration: 0.28 }}
              className={`font-mono-tabular text-[12px] ${isDarkGlass ? 'text-stone-300' : 'text-[#4A4943]'}`}
            >
              <strong className={`font-semibold ${isDarkGlass ? 'text-white' : 'text-[#141413]'}`}>{completedCount}</strong>/{totalCount}
            </motion.span>
            {priorityCount > 0 && (
              <span
                title={`今日待完成重点任务：${priorityCount} 件`}
                className={`text-[12px] font-medium ${isDarkGlass ? 'text-stone-300' : 'text-stone-600'}`}
              >
                ★<span className="font-mono-tabular">{priorityCount}</span>
              </span>
            )}
            <ChevronDown
              className={`w-3 h-3 transition-transform duration-150 shrink-0 ${
                isDarkGlass
                  ? 'text-stone-400 group-hover/cal:text-white'
                  : 'text-stone-400 group-hover/cal:text-stone-900'
              } ${showMiniStrip ? 'rotate-180' : ''}`}
            />
          </button>

          {activeDateStr !== todayStr && (
            <button
              type="button"
              onClick={() => onSelectDate(todayStr)}
              title="回到今日日程"
              className={`text-[12px] font-medium underline underline-offset-2 transition-colors shrink-0 cursor-pointer ${
                isDarkGlass
                  ? 'text-[#5EEAD4] hover:text-[#99F6E4]'
                  : 'text-[#0F766E] hover:text-[#115E59]'
              }`}
            >
              回今日
            </button>
          )}
        </div>

        {/* 右侧：仅保留 3 个安静实用工具（筛选 / 多选 / 搜索） */}
        <div className="flex items-center gap-0.5 shrink-0">
          {(categoryBreakdown.length > 1 || tagCloudList.length > 0 || hasActiveFilter) && (
            <button
              type="button"
              onClick={() => setIsFilterBarOpen((v) => !v)}
              aria-expanded={showFilters}
              title={showFilters ? '收起分类与标签筛选' : '按分类或标签筛选任务'}
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                hasActiveFilter
                  ? isDarkGlass
                    ? 'bg-white/16 text-white'
                    : 'bg-stone-900 text-white'
                  : showFilters
                  ? isDarkGlass
                    ? 'bg-white/10 text-stone-100'
                    : 'bg-black/[0.06] text-stone-900'
                  : isDarkGlass
                  ? 'text-stone-400 hover:text-stone-100 hover:bg-white/[0.08]'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
              }`}
            >
              <Tag className="w-3 h-3 shrink-0" />
              <span>{hasActiveFilter ? '已筛选' : '筛选'}</span>
            </button>
          )}

          {visibleCount > 0 && onToggleBatchMode && (
            <button
              type="button"
              onClick={() => {
                if (isBatchMode && onToggleSelectAllVisible) {
                  onToggleSelectAllVisible();
                } else {
                  onToggleBatchMode();
                }
              }}
              title={
                isBatchMode
                  ? allVisibleSelected
                    ? '取消全选'
                    : '全选当前列表任务'
                  : '开启批量选择'
              }
              className={`inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isDarkGlass
                  ? isBatchMode
                    ? 'bg-white/16 text-white font-semibold'
                    : 'text-stone-400 hover:text-stone-100 hover:bg-white/[0.08]'
                  : isBatchMode
                  ? 'bg-stone-900 text-white font-semibold'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
              }`}
            >
              <CheckSquare className="w-3 h-3 shrink-0" />
              <span>
                {isBatchMode
                  ? selectedCount > 0
                    ? `${selectedCount}/${visibleCount}`
                    : '全选'
                  : '多选'}
              </span>
            </button>
          )}

          {onToggleSearch && (
            <button
              type="button"
              onClick={onToggleSearch}
              title="搜索任务 (Ctrl+F)"
              aria-label="展开或收起搜索栏"
              className={`p-1 rounded-lg transition-colors cursor-pointer ${
                isDarkGlass
                  ? isSearchOpen
                    ? 'bg-white/16 text-white'
                    : 'text-stone-400 hover:text-stone-100 hover:bg-white/[0.08]'
                  : isSearchOpen
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 按需展开的干净分类 & 标签筛选条（暖灰为主，仅选中项强调） */}
      {showFilters && (
        <div
          className={`flex items-center gap-1.5 flex-wrap pt-0.5 text-[12px] ${
            isDarkGlass ? 'text-stone-300' : 'text-stone-600'
          }`}
        >
          {categoryBreakdown.map((item) => {
            const isSelected = selectedCategoryFilter === item.category.id;
            return (
              <button
                key={item.category.id}
                type="button"
                onClick={() =>
                  onSelectCategoryFilter(isSelected ? 'all' : item.category.id)
                }
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? isDarkGlass
                      ? 'bg-white/18 text-white font-medium'
                      : 'bg-stone-900 text-white font-medium'
                    : isDarkGlass
                    ? 'hover:bg-white/[0.08] text-stone-300'
                    : 'hover:bg-black/[0.05] text-stone-600'
                }`}
              >
                <span
                  style={{ backgroundColor: item.color }}
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                />
                <span className="truncate max-w-[60px]">{item.category.name}</span>
                <span className="font-mono-tabular text-[12px] opacity-75">
                  {item.completed}/{item.total}
                </span>
              </button>
            );
          })}

          {onSelectTagFilter && (tagCloudList.length > 0 || selectedTagFilter) && (
            <>
              <span
                aria-hidden="true"
                className={`w-[1px] h-3 ${isDarkGlass ? 'bg-white/15' : 'bg-black/15'}`}
              />
              {tagCloudList.slice(0, 6).map((item) => {
                const isSelected = selectedTagFilter === item.tag;
                const weightRatio = maxTagCount > 1 ? item.count / maxTagCount : 1;
                return (
                  <button
                    key={item.tag}
                    type="button"
                    onClick={() => onSelectTagFilter(isSelected ? null : item.tag)}
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      weightRatio >= 0.75 ? 'font-medium' : 'font-normal'
                    } ${
                      isSelected
                        ? isDarkGlass
                          ? 'bg-[#2DD4BF]/20 text-[#5EEAD4] font-semibold'
                          : 'bg-[#0F766E] text-white font-semibold'
                        : isDarkGlass
                        ? 'text-stone-300 hover:bg-white/[0.08]'
                        : 'text-stone-600 hover:bg-black/[0.05]'
                    }`}
                  >
                    <span>#{item.tag}</span>
                  </button>
                );
              })}
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategoryFilter('all');
                    onSelectTagFilter(null);
                  }}
                  className={`inline-flex items-center gap-0.5 text-[12px] underline underline-offset-2 ml-auto cursor-pointer ${
                    isDarkGlass ? 'text-stone-400 hover:text-white' : 'text-stone-500 hover:text-stone-900'
                  }`}
                >
                  <X className="w-3 h-3" />
                  <span>重置</span>
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* 当日公共假日或重要日程：无框暖灰纯文字轻提示 */}
      {(activeHolidays.length > 0 || activeImportantEvents.length > 0) && (
        <div
          className={`flex items-center gap-2 flex-wrap text-[12px] ${
            isDarkGlass ? 'text-stone-300' : 'text-stone-600'
          }`}
        >
          {activeHolidays.map((ev) => (
            <a
              key={ev.id}
              href={ev.htmlLink || 'https://calendar.google.com'}
              target="_blank"
              rel="noopener noreferrer"
              title={`公共假日：${ev.title}（${ev.calendarSummary}）`}
              className={`inline-flex items-center gap-1 hover:underline underline-offset-2 ${
                isDarkGlass ? 'text-stone-300 hover:text-white' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Sparkles className="w-3 h-3 shrink-0 opacity-70" />
              <span className="truncate max-w-[180px]">假日 · {ev.title}</span>
            </a>
          ))}
          {activeImportantEvents.map((ev) => (
            <a
              key={ev.id}
              href={ev.htmlLink || 'https://calendar.google.com'}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1 hover:underline underline-offset-2 ${
                isDarkGlass ? 'text-stone-300 hover:text-white' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <CalendarDays className="w-3 h-3 shrink-0 opacity-70" />
              <span className="truncate max-w-[180px]">
                {ev.startTime ? <span className="font-mono-tabular">{ev.startTime} </span> : ''}
                {ev.title}
              </span>
            </a>
          ))}
          {onOpenCalendarView && (
            <button
              type="button"
              onClick={onOpenCalendarView}
              className={`text-[12px] opacity-75 hover:opacity-100 underline underline-offset-2 cursor-pointer ${
                isDarkGlass ? 'text-stone-400' : 'text-stone-500'
              }`}
            >
              月历
            </button>
          )}
        </div>
      )}

      {/* 按需展开的 5 日迷你日历横条（紧贴 SAT OCT 31 下方，带左右日期翻页 + 节日/重要日程标记） */}
      {showMiniStrip && (
        <div className="flex items-center gap-1 pt-0.5">
          <button
            type="button"
            onClick={() => onSelectDate(addDaysStr(activeDateStr, -1))}
            title="前一天"
            className={`p-1 rounded-lg shrink-0 transition-colors ${
              isDarkGlass
                ? 'text-stone-400 hover:text-white hover:bg-white/10'
                : 'text-stone-400 hover:text-stone-700 hover:bg-black/[0.05]'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <div className="flex-1 grid grid-cols-5 gap-1">
            {miniStripDays.map((d) => {
              const pct = d.total > 0 ? Math.round((d.completed / d.total) * 100) : 0;
              const hasHoliday = d.holidays.length > 0;
              const hasImportant = d.importantEvents.length > 0;
              const dayTooltip = [
                `${d.dateStr} 周${d.weekday} · 完成 ${d.completed}/${d.total}`,
                ...d.holidays.map((h) => `🎉 假日: ${h.title}`),
                ...d.importantEvents.map((e) => `📅 ${e.startTime ? e.startTime + ' ' : ''}${e.title}`),
              ].join('\n');

              return (
                <button
                  key={d.dateStr}
                  type="button"
                  onClick={() => onSelectDate(d.dateStr)}
                  title={dayTooltip}
                  className={`relative flex flex-col items-center py-1 px-1 rounded-xl border transition-all ${
                    isDarkGlass
                      ? d.isSelected
                        ? 'bg-white/25 text-white border-white/30 shadow-2xs'
                        : hasHoliday
                        ? 'bg-rose-500/15 text-rose-100 border-rose-400/35 hover:bg-rose-500/22'
                        : d.isToday
                        ? 'bg-amber-400/20 text-white border-amber-400/35 hover:bg-amber-400/25'
                        : 'bg-white/[0.06] text-stone-300 border-white/5 hover:bg-white/[0.12]'
                      : d.isSelected
                      ? 'bg-[#2C2C29] text-white border-[#2C2C29] shadow-2xs'
                      : hasHoliday
                      ? 'bg-rose-500/10 text-rose-950 border-rose-400/40 hover:bg-rose-500/16'
                      : d.isToday
                      ? 'bg-amber-500/10 text-[#2C2C29] border-amber-500/30 hover:bg-amber-500/15'
                      : 'bg-white/55 text-[#575652] border-transparent hover:bg-white/85'
                  }`}
                >
                  {(hasHoliday || hasImportant) && (
                    <span className="absolute top-1 right-1 flex items-center gap-[2px]">
                      {hasHoliday && (
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                      )}
                      {hasImportant && (
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
                      )}
                    </span>
                  )}
                  <span
                    className={`text-[12px] font-medium ${
                      d.isSelected
                        ? isDarkGlass
                          ? 'text-stone-200'
                          : 'text-stone-300'
                        : isDarkGlass
                        ? 'text-stone-400'
                        : 'text-stone-500'
                    }`}
                  >
                    {d.weekday}
                  </span>
                  <span className="text-[12px] font-mono-tabular font-semibold leading-snug">
                    {d.dayNum}
                  </span>
                  <div
                    className={`w-5 h-[2px] rounded-full overflow-hidden mt-0.5 ${
                      d.isSelected
                        ? 'bg-white/30'
                        : isDarkGlass
                        ? 'bg-white/15'
                        : 'bg-black/[0.08]'
                    }`}
                  >
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full ${
                        d.isSelected
                          ? 'bg-[#5EEAD4]'
                          : pct === 100
                          ? isDarkGlass
                            ? 'bg-[#2DD4BF]'
                            : 'bg-[#0F766E]'
                          : isDarkGlass
                          ? 'bg-white/55'
                          : 'bg-stone-500'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onSelectDate(addDaysStr(activeDateStr, 1))}
            title="后一天"
            className={`p-1 rounded-lg shrink-0 transition-colors ${
              isDarkGlass
                ? 'text-stone-400 hover:text-white hover:bg-white/10'
                : 'text-stone-400 hover:text-stone-700 hover:bg-black/[0.05]'
            }`}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Google 日历公休假与重要日程联动条（拆掉嵌套卡片边框，改为干净细分隔线） */}
      {showCalendarPanel && (
        <div
          className={`pt-2 mt-1 border-t space-y-1.5 ${
            isDarkGlass
              ? 'border-white/10 text-stone-200'
              : 'border-stone-200/80 text-[#242320]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 min-w-0">
              <CalendarDays
                className={`w-3.5 h-3.5 shrink-0 ${
                  isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                }`}
              />
                <span className="text-[12px] font-medium truncate">
                  公共假日与日程联动
                </span>
                {isGoogleConnected && !needsCalendarAuth && googleUserEmail && (
                  <span
                    className={`text-[12px] truncate max-w-[115px] ${
                      isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                    }`}
                    title={googleUserEmail}
                  >
                    ({googleUserEmail})
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {onChangeHolidayRegion && (
                  <select
                    aria-label="选择公共假日地区"
                    value={holidayRegion}
                    onChange={(e) =>
                      onChangeHolidayRegion(e.target.value as HolidayRegionKey)
                    }
                    className={`text-[12px] rounded-md px-1.5 py-0.5 border outline-none cursor-pointer ${
                      isDarkGlass
                        ? 'bg-[#2D3340] text-stone-200 border-white/14'
                        : 'bg-white text-[#181816] border-stone-200'
                    }`}
                  >
                    {HOLIDAY_REGION_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                )}

                {isGoogleConnected && !needsCalendarAuth && onRefreshGoogleCalendar && (
                <button
                  type="button"
                  onClick={onRefreshGoogleCalendar}
                  disabled={isLoadingCalendar}
                  title="刷新 Google 日历假日与重要日程"
                  className={`p-1 rounded-md border transition-colors ${
                    isDarkGlass
                      ? 'bg-[#2D3340] hover:bg-[#343B4A] border-white/14 text-stone-200'
                      : 'bg-white hover:bg-stone-50 border-stone-200 text-[#242320]'
                  }`}
                >
                  <RefreshCw
                    className={`w-3 h-3 ${isLoadingCalendar ? 'animate-spin' : ''}`}
                  />
                </button>
              )}

              <a
                href={quickGoogleCalendarCreateHref}
                target="_blank"
                rel="noopener noreferrer"
                title={`将 ${activeDateStr} 的重要日程添加到 Google 日历`}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] font-medium border transition-colors ${
                  isDarkGlass
                    ? 'bg-[#2D3340] hover:bg-[#343B4A] text-stone-200 border-white/14'
                    : 'bg-white hover:bg-stone-100 text-stone-700 border-stone-200'
                }`}
              >
                <CalendarPlus className="w-3 h-3 shrink-0" />
                <span>加到日历</span>
              </a>
            </div>
          </div>

          {upcomingCalendarEvents.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              {upcomingCalendarEvents.slice(0, 6).map((ev) => {
                const parts = parseDateParts(ev.dateStr, todayStr);
                const isSameAsActive = ev.dateStr === activeDateStr;
                return (
                  <div
                    key={ev.id}
                    className={`inline-flex items-center gap-1 text-[12px] transition-colors ${
                      isSameAsActive
                        ? isDarkGlass
                          ? 'text-[#5EEAD4] font-medium'
                          : 'text-[#0F766E] font-medium'
                        : isDarkGlass
                        ? 'text-stone-300'
                        : 'text-stone-600'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectDate(ev.dateStr)}
                      title={`点击跳转至 ${ev.dateStr} (${ev.calendarSummary})`}
                      className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <span className="font-mono-tabular font-medium">
                        {parts.month}/{parts.day}
                      </span>
                      <span className="truncate max-w-[95px]">{ev.title}</span>
                    </button>
                    {ev.htmlLink && (
                      <a
                        href={ev.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="在 Google 日历中打开"
                        className="opacity-65 hover:opacity-100"
                      >
                        <ExternalLink className="w-2.5 h-2.5" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {(!isGoogleConnected || needsCalendarAuth) && (
            <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
              <span
                className={`text-[12px] leading-snug ${
                  isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                }`}
              >
                {calendarError ||
                  '内置公共假日已就绪 · 登录 Google 可同步个人日历'}
              </span>
              {onConnectGoogleCalendar && (
                <button
                  type="button"
                  onClick={onConnectGoogleCalendar}
                  disabled={isSigningInGoogle}
                  className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-white hover:bg-stone-50 text-[#1f1f1f] border border-stone-300 text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-3.5 h-3.5 shrink-0 block"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>
                    {isSigningInGoogle ? '授权连接中...' : 'Sign in with Google'}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* 极简单一强调色完成度细线（去除杂乱多色分段） */}
      <div
        role="progressbar"
        aria-valuenow={progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
        className={`w-full h-[3px] rounded-full overflow-hidden ${
          isDarkGlass ? 'bg-white/10' : 'bg-black/[0.06]'
        }`}
        title={`当前日期总体完成率 ${progressPct}% (${completedCount}/${totalCount})`}
      >
        <div
          style={{
            width: `${progressPct}%`,
            backgroundColor: ringStrokeColor,
          }}
          className="h-full rounded-full transition-all duration-400"
        />
      </div>
    </div>
  );
};
