import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  X,
  Star,
  Check,
  Plus,
  ExternalLink,
  ArrowUpRight,
  GripVertical,
  Sparkles,
  Download,
  Play,
  SlidersHorizontal,
  PanelRight,
  Clock,
  Inbox,
} from 'lucide-react';
import { Category, Task, addDaysStr, formatShortDdl, resolveCategoryColor } from '../types';
import { CalendarEventItem, buildGoogleCalendarCreateUrl } from '../googleCalendar';
import { formatBadgeCount } from './NotificationBadge';

interface CalendarViewOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  tasks: Task[];
  categories: Category[];
  todayStr: string;
  activeDateStr: string;
  isDarkGlass?: boolean;
  calendarEventsByDate?: Record<string, CalendarEventItem[]>;
  onRescheduleTask: (taskId: string, targetDateStr: string) => void;
  onToggleComplete: (taskId: string) => void;
  onTogglePriorityForDate: (taskId: string, dateStr: string) => void;
  onQuickAddTaskForDate: (
    title: string,
    categoryId: string,
    dateStr: string,
    asPriority: boolean
  ) => void;
  onJumpToDateInWidget: (dateStr: string) => void;
  onVisibleRangeChange?: (startDateStr: string, endDateStr: string) => void;
  onStartFocusTask?: (task: Task) => void;
  onExportIcs?: () => void;
}

type CalendarViewMode = 'month' | 'week' | 'agenda';
type SidePanelTab = 'day' | 'backlog';

// 周一起始，周末并排在右侧，更符合日常日程规划习惯
const WEEKDAY_HEADERS_MON = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const WEEKDAY_FROM_JS_DAY = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function toDateStr(year: number, monthIndex0: number, day: number): string {
  const dt = new Date(year, monthIndex0, day);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateParts(dateStr: string) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
  return {
    year: dt.getFullYear(),
    month: dt.getMonth() + 1,
    month0: dt.getMonth(),
    day: dt.getDate(),
    jsDay: dt.getDay(), // 0 = Sun ... 6 = Sat
    weekdayLabel: WEEKDAY_FROM_JS_DAY[dt.getDay()] || '',
    isWeekend: dt.getDay() === 0 || dt.getDay() === 6,
  };
}

function formatReadableDateZh(dateStr: string): string {
  const p = parseDateParts(dateStr);
  return `${p.year}年${p.month}月${p.day}日 · ${p.weekdayLabel}`;
}

function formatShortMonthDay(dateStr: string): string {
  const p = parseDateParts(dateStr);
  return `${p.month}月${p.day}日`;
}

// 动态计算 5 周或 6 周的月历格（周一起始），避免出现整行无意义的下月空白周
function getDynamicMonthCells(year: number, monthIndex0: number) {
  const firstDayOfMonth = new Date(year, monthIndex0, 1);
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  const monFirstOffset = (firstDayOfMonth.getDay() + 6) % 7; // Mon=0 ... Sun=6
  const totalWeeks = Math.ceil((monFirstOffset + daysInMonth) / 7);
  const totalCells = Math.max(35, totalWeeks * 7);

  const cells: Array<{
    dateStr: string;
    year: number;
    month: number;
    day: number;
    isCurrentMonth: boolean;
    isWeekend: boolean;
  }> = [];

  for (let i = 0; i < totalCells; i += 1) {
    const dayOffset = 1 - monFirstOffset + i;
    const dt = new Date(year, monthIndex0, dayOffset);
    const cellYear = dt.getFullYear();
    const cellMonth0 = dt.getMonth();
    const cellDay = dt.getDate();
    const wd = dt.getDay();
    cells.push({
      dateStr: toDateStr(cellYear, cellMonth0, cellDay),
      year: cellYear,
      month: cellMonth0 + 1,
      day: cellDay,
      isCurrentMonth: cellYear === year && cellMonth0 === monthIndex0,
      isWeekend: wd === 0 || wd === 6,
    });
  }

  return { cells, totalWeeks: totalCells / 7 };
}

function getWeekDaysMonFirst(anchorDateStr: string) {
  const p = parseDateParts(anchorDateStr);
  const monOffset = (p.jsDay + 6) % 7;
  const mondayStr = addDaysStr(anchorDateStr, -monOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const dateStr = addDaysStr(mondayStr, i);
    const info = parseDateParts(dateStr);
    return {
      dateStr,
      ...info,
    };
  });
}

export const CalendarViewOverlay: React.FC<CalendarViewOverlayProps> = ({
  isOpen,
  onClose,
  tasks,
  categories,
  todayStr,
  activeDateStr,
  isDarkGlass = false,
  calendarEventsByDate = {},
  onRescheduleTask,
  onToggleComplete,
  onTogglePriorityForDate,
  onQuickAddTaskForDate,
  onJumpToDateInWidget,
  onVisibleRangeChange,
  onStartFocusTask,
  onExportIcs,
}) => {
  const initialDate = activeDateStr || todayStr;
  const initParts = parseDateParts(initialDate);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [viewedYear, setViewedYear] = useState<number>(initParts.year);
  const [viewedMonth0, setViewedMonth0] = useState<number>(initParts.month0);
  const [selectedDateStr, setSelectedDateStr] = useState<string>(initialDate);
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'completed'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showFilterMenu, setShowFilterMenu] = useState<boolean>(false);
  const [showSidePanel, setShowSidePanel] = useState<boolean>(true);
  const [sideTab, setSideTab] = useState<SidePanelTab>('day');

  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [dragOverDateStr, setDragOverDateStr] = useState<string | null>(null);
  const [justMovedTaskId, setJustMovedTaskId] = useState<string | null>(null);

  const [quickTitle, setQuickTitle] = useState<string>('');
  const [quickCategoryId, setQuickCategoryId] = useState<string>(
    categories[0]?.id || 'cat-work'
  );
  const [quickPriority, setQuickPriority] = useState<boolean>(false);

  const filterPopoverRef = useRef<HTMLDivElement | null>(null);
  const quickAddInputRef = useRef<HTMLInputElement | null>(null);

  // 打开时与当前主界面活动日期同步
  useEffect(() => {
    if (!isOpen) return;
    const base = activeDateStr || todayStr;
    const p = parseDateParts(base);
    setViewedYear(p.year);
    setViewedMonth0(p.month0);
    setSelectedDateStr(base);
    setShowFilterMenu(false);
    if (!categories.some((c) => c.id === quickCategoryId) && categories[0]) {
      setQuickCategoryId(categories[0].id);
    }
  }, [isOpen, activeDateStr, todayStr, categories]);

  // 点击外部关闭筛选弹层
  useEffect(() => {
    if (!showFilterMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        filterPopoverRef.current &&
        !filterPopoverRef.current.contains(e.target as Node)
      ) {
        setShowFilterMenu(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [showFilterMenu]);

  // Esc 键先关闭筛选浮层，否则关闭日程视图
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (showFilterMenu) {
          setShowFilterMenu(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showFilterMenu, onClose]);

  const { cells: monthCells, totalWeeks } = useMemo(
    () => getDynamicMonthCells(viewedYear, viewedMonth0),
    [viewedYear, viewedMonth0]
  );

  const weekDays = useMemo(
    () => getWeekDaysMonFirst(selectedDateStr),
    [selectedDateStr]
  );

  // 通知上层加载可见时间范围内的节假日 / Google 日历事件
  useEffect(() => {
    if (!isOpen) return;
    if (viewMode === 'month' && monthCells.length > 0) {
      onVisibleRangeChange?.(
        monthCells[0].dateStr,
        monthCells[monthCells.length - 1].dateStr
      );
    } else if (viewMode === 'week' && weekDays.length === 7) {
      onVisibleRangeChange?.(weekDays[0].dateStr, weekDays[6].dateStr);
    } else if (viewMode === 'agenda') {
      const start = todayStr < selectedDateStr ? todayStr : selectedDateStr;
      onVisibleRangeChange?.(addDaysStr(start, -3), addDaysStr(start, 35));
    }
  }, [isOpen, viewMode, monthCells, weekDays, todayStr, selectedDateStr, onVisibleRangeChange]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, Category>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.status === 'cancelled') return false;
      if (statusFilter === 'active' && t.status === 'completed') return false;
      if (statusFilter === 'completed' && t.status !== 'completed') return false;
      if (categoryFilter !== 'all' && t.categoryId !== categoryFilter) return false;
      return true;
    });
  }, [tasks, statusFilter, categoryFilter]);

  const tasksByDate = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const t of filteredTasks) {
      if (!t.plannedDate) continue;
      if (!map[t.plannedDate]) map[t.plannedDate] = [];
      map[t.plannedDate].push(t);
    }
    for (const dateKey of Object.keys(map)) {
      map[dateKey].sort((a, b) => {
        if ((a.status === 'completed') !== (b.status === 'completed')) {
          return a.status === 'completed' ? 1 : -1;
        }
        if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
        if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime);
        if (a.startTime) return -1;
        if (b.startTime) return 1;
        return a.order - b.order;
      });
    }
    return map;
  }, [filteredTasks]);

  // 逾期未完成 / 待重新排期的任务托盘
  const backlogTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (t.status === 'completed' || t.status === 'cancelled' || t.isArchived) {
          return false;
        }
        if (categoryFilter !== 'all' && t.categoryId !== categoryFilter) return false;
        return !t.plannedDate || t.plannedDate < todayStr;
      })
      .sort((a, b) => {
        if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
        return (a.plannedDate || '').localeCompare(b.plannedDate || '');
      });
  }, [tasks, todayStr, categoryFilter]);

  const monthPrefix = `${viewedYear}-${String(viewedMonth0 + 1).padStart(2, '0')}`;
  const rangeStats = useMemo(() => {
    const inScopeTasks =
      viewMode === 'week'
        ? tasks.filter(
            (t) =>
              t.status !== 'cancelled' &&
              t.plannedDate >= weekDays[0].dateStr &&
              t.plannedDate <= weekDays[6].dateStr
          )
        : tasks.filter(
            (t) => t.plannedDate?.startsWith(monthPrefix) && t.status !== 'cancelled'
          );

    const activeCount = inScopeTasks.filter((t) => t.status !== 'completed').length;
    const completedCount = inScopeTasks.filter((t) => t.status === 'completed').length;
    const priorityCount = inScopeTasks.filter(
      (t) => t.isPriority && t.status !== 'completed'
    ).length;
    return { activeCount, completedCount, priorityCount };
  }, [tasks, monthPrefix, viewMode, weekDays]);

  // 日程流数据：始终包含今天和明天，加上当前范围及未来 45 天内所有含任务或日历事件的日期
  const agendaDateGroups = useMemo(() => {
    const dateSet = new Set<string>([todayStr, addDaysStr(todayStr, 1)]);
    const horizonEnd = addDaysStr(todayStr, 45);
    const horizonStart = addDaysStr(todayStr, -7);

    Object.keys(tasksByDate).forEach((d) => {
      if ((d >= horizonStart && d <= horizonEnd) || d.startsWith(monthPrefix)) {
        dateSet.add(d);
      }
    });
    Object.keys(calendarEventsByDate).forEach((d) => {
      if (d >= todayStr && d <= addDaysStr(todayStr, 30)) {
        if ((calendarEventsByDate[d] || []).length > 0) {
          dateSet.add(d);
        }
      }
    });

    return Array.from(dateSet)
      .sort((a, b) => a.localeCompare(b))
      .map((dateStr) => ({
        dateStr,
        info: parseDateParts(dateStr),
        dayTasks: tasksByDate[dateStr] || [],
        dayEvents: calendarEventsByDate[dateStr] || [],
      }));
  }, [tasksByDate, calendarEventsByDate, todayStr, monthPrefix]);

  // 切换日期/月份时自动保持右侧面板与当前视图月份同步，杜绝“左侧看 2027-03 右侧停在 2026-12”
  const selectDateAndSyncMonth = (dateStr: string, openInspector = false) => {
    setSelectedDateStr(dateStr);
    const p = parseDateParts(dateStr);
    setViewedYear(p.year);
    setViewedMonth0(p.month0);
    if (openInspector) {
      setShowSidePanel(true);
      setSideTab('day');
    }
  };

  const handleStepPrev = () => {
    if (viewMode === 'week') {
      selectDateAndSyncMonth(addDaysStr(selectedDateStr, -7));
      return;
    }
    const dt = new Date(viewedYear, viewedMonth0 - 1, 1);
    const ny = dt.getFullYear();
    const nm0 = dt.getMonth();
    setViewedYear(ny);
    setViewedMonth0(nm0);
    const prefix = `${ny}-${String(nm0 + 1).padStart(2, '0')}`;
    if (todayStr.startsWith(prefix)) {
      setSelectedDateStr(todayStr);
    } else if (!selectedDateStr.startsWith(prefix)) {
      setSelectedDateStr(toDateStr(ny, nm0, 1));
    }
  };

  const handleStepNext = () => {
    if (viewMode === 'week') {
      selectDateAndSyncMonth(addDaysStr(selectedDateStr, 7));
      return;
    }
    const dt = new Date(viewedYear, viewedMonth0 + 1, 1);
    const ny = dt.getFullYear();
    const nm0 = dt.getMonth();
    setViewedYear(ny);
    setViewedMonth0(nm0);
    const prefix = `${ny}-${String(nm0 + 1).padStart(2, '0')}`;
    if (todayStr.startsWith(prefix)) {
      setSelectedDateStr(todayStr);
    } else if (!selectedDateStr.startsWith(prefix)) {
      setSelectedDateStr(toDateStr(ny, nm0, 1));
    }
  };

  const handleGoToday = () => {
    selectDateAndSyncMonth(todayStr);
  };

  const handleStartQuickAddForDate = (dateStr: string) => {
    selectDateAndSyncMonth(dateStr, true);
    window.setTimeout(() => {
      quickAddInputRef.current?.focus();
    }, 60);
  };

  const handleTaskDragStart = (
    e: React.DragEvent<HTMLElement>,
    taskId: string
  ) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', taskId);
    } catch {}
    setDraggingTaskId(taskId);
  };

  const handleTaskDragEnd = () => {
    setDraggingTaskId(null);
    setDragOverDateStr(null);
  };

  const handleCellDragOver = (
    e: React.DragEvent<HTMLElement>,
    dateStr: string
  ) => {
    if (!draggingTaskId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverDateStr !== dateStr) {
      setDragOverDateStr(dateStr);
    }
  };

  const handleCellDragLeave = (
    e: React.DragEvent<HTMLElement>,
    dateStr: string
  ) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    if (dragOverDateStr === dateStr) {
      setDragOverDateStr(null);
    }
  };

  const handleCellDrop = (
    e: React.DragEvent<HTMLElement>,
    targetDateStr: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const taskId = draggingTaskId || e.dataTransfer.getData('text/plain');
    setDragOverDateStr(null);
    setDraggingTaskId(null);
    if (!taskId) return;

    const existing = tasks.find((t) => t.id === taskId);
    if (!existing) return;

    selectDateAndSyncMonth(targetDateStr);
    if (existing.plannedDate !== targetDateStr) {
      onRescheduleTask(taskId, targetDateStr);
      setJustMovedTaskId(taskId);
      window.setTimeout(() => {
        setJustMovedTaskId((prev) => (prev === taskId ? null : prev));
      }, 650);
    }
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    onQuickAddTaskForDate(trimmed, quickCategoryId, selectedDateStr, quickPriority);
    setQuickTitle('');
    setQuickPriority(false);
  };

  const selectedDayTasks = useMemo(() => {
    return tasks
      .filter((t) => t.plannedDate === selectedDateStr && t.status !== 'cancelled')
      .sort((a, b) => {
        if ((a.status === 'completed') !== (b.status === 'completed')) {
          return a.status === 'completed' ? 1 : -1;
        }
        if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
        if (a.startTime && b.startTime) return a.startTime.localeCompare(b.startTime);
        return a.order - b.order;
      });
  }, [tasks, selectedDateStr]);

  const selectedDayCalendarEvents = calendarEventsByDate[selectedDateStr] || [];
  const draggedTaskObj = draggingTaskId
    ? tasks.find((t) => t.id === draggingTaskId) || null
    : null;

  const hasActiveFilter = statusFilter !== 'all' || categoryFilter !== 'all';

  const headerTitle =
    viewMode === 'week'
      ? `${formatShortMonthDay(weekDays[0].dateStr)} – ${formatShortMonthDay(
          weekDays[6].dateStr
        )}`
      : viewMode === 'agenda'
      ? '近期日程流'
      : `${viewedYear}年 ${viewedMonth0 + 1}月`;

  const hairlineBorder = isDarkGlass ? 'border-white/[0.08]' : 'border-stone-200/90';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="calendar-view-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          role="dialog"
          aria-modal="true"
          aria-label="日程规划视图"
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#12141A]/56 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 lg:p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.975, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.975, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-[1220px] h-[90vh] max-h-[840px] rounded-2xl border flex flex-col overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.48)] ${
              isDarkGlass
                ? 'qd-dark-theme bg-[#1F232B]/98 border-white/14 text-stone-100 shadow-[0_28px_80px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'bg-[#FAF9F6]/98 border-stone-200/90 text-[#1B1A18]'
            }`}
          >
            {/* 极简清晰顶栏：大号日期主导 + 周/月/日程分段切换 + 折叠筛选菜单 */}
            <header
              className={`px-4 sm:px-5 py-3 border-b flex items-center justify-between gap-3 shrink-0 ${
                isDarkGlass
                  ? 'border-white/[0.10] bg-[#242933]'
                  : 'border-stone-200/90 bg-white/75'
              }`}
            >
              {/* 左侧：主导日期标题与紧凑翻页 */}
              <div className="flex items-center gap-3 min-w-0">
                <h2 className="text-[17px] sm:text-[18px] font-semibold tracking-tight whitespace-nowrap font-mono-tabular">
                  {headerTitle}
                </h2>

                {viewMode !== 'agenda' && (
                  <div
                    className={`inline-flex items-center rounded-lg border p-0.5 shrink-0 ${
                      isDarkGlass
                        ? 'border-white/10 bg-white/[0.04]'
                        : 'border-stone-200/90 bg-stone-100/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleStepPrev}
                      title={viewMode === 'week' ? '上一周' : '上个月'}
                      className={`p-1 rounded-md transition-colors cursor-pointer ${
                        isDarkGlass
                          ? 'text-stone-300 hover:bg-white/10 hover:text-white'
                          : 'text-stone-600 hover:bg-white hover:text-stone-950'
                      }`}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleGoToday}
                      className={`px-2 py-0.5 rounded-md text-[11.5px] font-medium transition-colors cursor-pointer ${
                        isDarkGlass
                          ? 'text-stone-200 hover:bg-white/10'
                          : 'text-stone-700 hover:bg-white'
                      }`}
                    >
                      今天
                    </button>
                    <button
                      type="button"
                      onClick={handleStepNext}
                      title={viewMode === 'week' ? '下一周' : '下个月'}
                      className={`p-1 rounded-md transition-colors cursor-pointer ${
                        isDarkGlass
                          ? 'text-stone-300 hover:bg-white/10 hover:text-white'
                          : 'text-stone-600 hover:bg-white hover:text-stone-950'
                      }`}
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div
                  className={`hidden xl:flex items-center gap-2 text-[11.5px] font-mono-tabular pl-1 ${
                    isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  <span>待办 {rangeStats.activeCount}</span>
                  <span aria-hidden="true">·</span>
                  <span>已完成 {rangeStats.completedCount}</span>
                  {rangeStats.priorityCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={isDarkGlass ? 'text-amber-300/90' : 'text-amber-700'}>
                        重点 ★{rangeStats.priorityCount}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* 中间：月 / 周 / 日程 三态分段切换器 */}
              <div
                className={`inline-flex items-center p-0.5 rounded-xl border shrink-0 ${
                  isDarkGlass
                    ? 'bg-[#1A1D24] border-white/10'
                    : 'bg-stone-200/70 border-stone-200/90'
                }`}
              >
                {(
                  [
                    { key: 'month', label: '月' },
                    { key: 'week', label: '周' },
                    { key: 'agenda', label: '日程' },
                  ] as const
                ).map((tab) => {
                  const active = viewMode === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setViewMode(tab.key)}
                      className={`relative px-3.5 py-1 rounded-[9px] text-[12px] font-medium transition-colors cursor-pointer ${
                        active
                          ? isDarkGlass
                            ? 'text-white'
                            : 'text-stone-950'
                          : isDarkGlass
                          ? 'text-stone-300 hover:text-white'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="cal-view-mode-pill"
                          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                          className={`absolute inset-0 rounded-[9px] shadow-2xs ${
                            isDarkGlass ? 'bg-[#343B4A] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]' : 'bg-white'
                          }`}
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* 右侧：收敛的筛选与更多菜单 + 右侧面板开关 + 关闭 */}
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="relative" ref={filterPopoverRef}>
                  <button
                    type="button"
                    onClick={() => setShowFilterMenu((v) => !v)}
                    className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                      showFilterMenu || hasActiveFilter
                        ? isDarkGlass
                          ? 'bg-[#343B4A] text-white'
                          : 'bg-stone-900 text-white'
                        : isDarkGlass
                        ? 'text-stone-300 hover:bg-white/[0.08] hover:text-white'
                        : 'text-stone-600 hover:bg-black/[0.05] hover:text-stone-950'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">筛选</span>
                    {hasActiveFilter && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    )}
                  </button>

                  <AnimatePresence>
                    {showFilterMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className={`absolute right-0 mt-2 w-64 rounded-xl border p-3 space-y-3 shadow-2xl z-40 ${
                          isDarkGlass
                            ? 'bg-[#323947]/98 border-white/16 text-stone-100 backdrop-blur-xl shadow-[0_18px_42px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.10)]'
                            : 'bg-white border-stone-200/95 text-stone-800'
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-medium text-stone-400">
                            <span>任务状态</span>
                            {hasActiveFilter && (
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusFilter('all');
                                  setCategoryFilter('all');
                                }}
                                className={`cursor-pointer hover:underline ${
                                  isDarkGlass ? 'text-emerald-300' : 'text-[#2D5037]'
                                }`}
                              >
                                重置筛选
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-1">
                            {(
                              [
                                { key: 'all', label: '全部' },
                                { key: 'active', label: '未完成' },
                                { key: 'completed', label: '已完成' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => setStatusFilter(opt.key)}
                                className={`py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                                  statusFilter === opt.key
                                    ? isDarkGlass
                                      ? 'bg-white/18 text-white'
                                      : 'bg-stone-900 text-white'
                                    : isDarkGlass
                                    ? 'bg-white/[0.04] text-stone-300 hover:bg-white/[0.1]'
                                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200/80'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div
                          className={`pt-2.5 border-t space-y-1.5 ${
                            isDarkGlass ? 'border-white/10' : 'border-stone-100'
                          }`}
                        >
                          <div className="text-[11px] font-medium text-stone-400">
                            按分类显示
                          </div>
                          <div className="max-h-40 overflow-y-auto space-y-0.5 pr-0.5">
                            <button
                              type="button"
                              onClick={() => setCategoryFilter('all')}
                              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
                                categoryFilter === 'all'
                                  ? isDarkGlass
                                    ? 'bg-white/14 text-white font-medium'
                                    : 'bg-stone-100 text-stone-950 font-medium'
                                  : isDarkGlass
                                  ? 'text-stone-300 hover:bg-white/[0.06]'
                                  : 'text-stone-600 hover:bg-stone-50'
                              }`}
                            >
                              <span>全部分类</span>
                              {categoryFilter === 'all' && <Check className="w-3.5 h-3.5" />}
                            </button>
                            {categories
                              .slice()
                              .sort((a, b) => a.order - b.order)
                              .map((cat) => (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => setCategoryFilter(cat.id)}
                                  className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
                                    categoryFilter === cat.id
                                      ? isDarkGlass
                                        ? 'bg-white/14 text-white font-medium'
                                        : 'bg-stone-100 text-stone-950 font-medium'
                                      : isDarkGlass
                                      ? 'text-stone-300 hover:bg-white/[0.06]'
                                      : 'text-stone-600 hover:bg-stone-50'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 truncate">
                                    <span
                                      style={{ backgroundColor: cat.color || '#4A6B82' }}
                                      className="w-2 h-2 rounded-full shrink-0"
                                    />
                                    <span className="truncate">{cat.name}</span>
                                  </span>
                                  {categoryFilter === cat.id && (
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                </button>
                              ))}
                          </div>
                        </div>

                        {onExportIcs && (
                          <div
                            className={`pt-2.5 border-t ${
                              isDarkGlass ? 'border-white/10' : 'border-stone-100'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onExportIcs();
                                setShowFilterMenu(false);
                              }}
                              className={`w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                                isDarkGlass
                                  ? 'bg-white/[0.07] hover:bg-white/[0.14] text-stone-100'
                                  : 'bg-stone-100 hover:bg-stone-200/80 text-stone-800'
                              }`}
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>导出日程 (.ics)</span>
                            </button>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <button
                  type="button"
                  onClick={() => setShowSidePanel((v) => !v)}
                  title={showSidePanel ? '收起右侧详情栏' : '展开右侧详情栏'}
                  aria-label={showSidePanel ? '收起右侧详情栏' : '展开右侧详情栏'}
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    showSidePanel
                      ? isDarkGlass
                        ? 'bg-white/12 text-white'
                        : 'bg-stone-200/80 text-stone-900'
                      : isDarkGlass
                      ? 'text-stone-400 hover:text-white hover:bg-white/10'
                      : 'text-stone-500 hover:text-stone-900 hover:bg-black/5'
                  }`}
                >
                  <PanelRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  title="关闭日程视图 (Esc)"
                  aria-label="关闭日程视图"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isDarkGlass
                      ? 'text-stone-400 hover:text-white hover:bg-white/10'
                      : 'text-stone-500 hover:text-stone-900 hover:bg-black/5'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* 主体工作区：左侧主视图（月/周/日程）+ 右侧可折叠详情与待排期抽屉 */}
            <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
              {/* 左侧主内容区 */}
              <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
                {viewMode === 'month' && (
                  /* === 视图 1：无冗余框线的苹果日历风格发丝网格月视图 === */
                  <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
                    <div
                      className={`grid grid-cols-7 border-b shrink-0 ${hairlineBorder} ${
                        isDarkGlass ? 'bg-white/[0.015]' : 'bg-stone-50/70'
                      }`}
                    >
                      {WEEKDAY_HEADERS_MON.map((wd, idx) => (
                        <div
                          key={wd}
                          className={`py-2 px-2.5 text-[11px] font-medium tracking-wide ${
                            idx >= 5
                              ? isDarkGlass
                                ? 'text-amber-300/75'
                                : 'text-amber-800/75'
                              : isDarkGlass
                              ? 'text-stone-400'
                              : 'text-stone-500'
                          }`}
                        >
                          {wd}
                        </div>
                      ))}
                    </div>

                    <LayoutGroup id="calendar-view-month-grid">
                      <div
                        className="grid grid-cols-7 flex-1 min-h-0"
                        style={{
                          gridTemplateRows: `repeat(${totalWeeks}, minmax(0, 1fr))`,
                        }}
                      >
                        {monthCells.map((cell, index) => {
                          const dayTasks = tasksByDate[cell.dateStr] || [];
                          const dayEvents = calendarEventsByDate[cell.dateStr] || [];
                          const holidays = dayEvents.filter((e) => e.kind === 'holiday');
                          const importantEvents = dayEvents.filter(
                            (e) => e.kind === 'important'
                          );
                          const isToday = cell.dateStr === todayStr;
                          const isSelected = cell.dateStr === selectedDateStr;
                          const isDragOver = dragOverDateStr === cell.dateStr;
                          const isLastCol = (index + 1) % 7 === 0;
                          const isLastRow = index >= monthCells.length - 7;
                          const maxVisibleTasks = totalWeeks <= 5 ? 4 : 3;

                          return (
                            <div
                              key={cell.dateStr}
                              onClick={() => selectDateAndSyncMonth(cell.dateStr)}
                              onDoubleClick={() => handleStartQuickAddForDate(cell.dateStr)}
                              onDragOver={(e) => handleCellDragOver(e, cell.dateStr)}
                              onDragLeave={(e) => handleCellDragLeave(e, cell.dateStr)}
                              onDrop={(e) => handleCellDrop(e, cell.dateStr)}
                              className={`group/cell relative px-2 py-1.5 flex flex-col min-h-0 overflow-hidden transition-colors cursor-pointer ${
                                !isLastCol ? `border-r ${hairlineBorder}` : ''
                              } ${!isLastRow ? `border-b ${hairlineBorder}` : ''} ${
                                isDragOver
                                  ? isDarkGlass
                                    ? 'bg-amber-500/18 ring-2 ring-inset ring-amber-400/80 z-20'
                                    : 'bg-amber-100/85 ring-2 ring-inset ring-amber-500/80 z-20'
                                  : isSelected
                                  ? isDarkGlass
                                    ? 'bg-[#262B35]'
                                    : 'bg-white'
                                  : !cell.isCurrentMonth
                                  ? isDarkGlass
                                    ? 'bg-[#1A1D24]/75 opacity-55 hover:opacity-85'
                                    : 'bg-stone-100/65 opacity-55 hover:opacity-85'
                                  : cell.isWeekend
                                  ? isDarkGlass
                                    ? 'bg-[#222630]/60 hover:bg-[#262B35]'
                                    : 'bg-stone-50/55 hover:bg-white/90'
                                  : isDarkGlass
                                  ? 'hover:bg-[#262B35]/80'
                                  : 'bg-white/50 hover:bg-white/95'
                              }`}
                            >
                              {/* 选中日期顶部极细高亮条 */}
                              {isSelected && !isDragOver && (
                                <span
                                  aria-hidden="true"
                                  className={`absolute inset-x-0 top-0 h-[2px] ${
                                    isDarkGlass ? 'bg-emerald-400' : 'bg-[#2D5037]'
                                  }`}
                                />
                              )}

                              {/* 日期数字行 */}
                              <div className="flex items-center justify-between gap-1 shrink-0 mb-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={`inline-flex items-center justify-center text-[11.5px] font-mono-tabular leading-none ${
                                      isToday
                                        ? isDarkGlass
                                          ? 'w-5 h-5 rounded-full bg-emerald-400 text-stone-950 font-bold'
                                          : 'w-5 h-5 rounded-full bg-[#2D5037] text-white font-bold'
                                        : cell.isCurrentMonth
                                        ? isDarkGlass
                                          ? 'text-stone-200 font-medium'
                                          : 'text-stone-800 font-medium'
                                        : 'text-stone-400 font-normal'
                                    }`}
                                  >
                                    {cell.day === 1 && !isToday
                                      ? `${cell.month}月1日`
                                      : cell.day}
                                  </span>

                                  {holidays.length > 0 && (
                                    <span
                                      title={holidays.map((h) => h.title).join(' / ')}
                                      className={`text-[10px] truncate ${
                                        isDarkGlass
                                          ? 'text-rose-300/90'
                                          : 'text-rose-700/90'
                                      }`}
                                    >
                                      {holidays[0].title}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {importantEvents.length > 0 && (
                                    <span
                                      title={importantEvents
                                        .map((ev) => ev.title)
                                        .join('\n')}
                                      className="w-1.5 h-1.5 rounded-full bg-sky-400"
                                    />
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleStartQuickAddForDate(cell.dateStr);
                                    }}
                                    title={`在 ${cell.month}/${cell.day} 新建任务`}
                                    className={`opacity-0 group-hover/cell:opacity-100 p-0.5 rounded transition-opacity cursor-pointer ${
                                      isDarkGlass
                                        ? 'text-stone-400 hover:text-white hover:bg-white/12'
                                        : 'text-stone-400 hover:text-stone-900 hover:bg-stone-200/70'
                                    }`}
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>

                              {/* 紧凑去框任务条（左侧分类色线） */}
                              <div
                                className={`flex-1 min-h-0 overflow-y-auto space-y-0.5 pr-0.5 ${
                                  isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
                                }`}
                              >
                                {dayTasks.slice(0, maxVisibleTasks).map((task) => {
                                  const cat = categoryMap.get(task.categoryId);
                                  const catColor = resolveCategoryColor(
                                    cat?.color || '#4A6B82',
                                    isDarkGlass,
                                    '#2D3340'
                                  );
                                  const isCompleted = task.status === 'completed';
                                  const isDraggingThis = draggingTaskId === task.id;
                                  const isJustMoved = justMovedTaskId === task.id;

                                  return (
                                    <motion.div
                                      key={task.id}
                                      layout="position"
                                      layoutId={`cal-task-${task.id}`}
                                      transition={{
                                        layout: {
                                          type: 'spring',
                                          stiffness: 420,
                                          damping: 32,
                                          mass: 0.7,
                                        },
                                      }}
                                      draggable
                                      onDragStart={(e) =>
                                        handleTaskDragStart(
                                          e as unknown as React.DragEvent<HTMLElement>,
                                          task.id
                                        )
                                      }
                                      onDragEnd={handleTaskDragEnd}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        selectDateAndSyncMonth(cell.dateStr, true);
                                      }}
                                      style={{
                                        borderLeftColor: isCompleted
                                          ? 'rgba(168,162,158,0.55)'
                                          : catColor,
                                      }}
                                      title={`${task.title}${
                                        task.startTime ? ` (${task.startTime})` : ''
                                      } — 拖拽至其他日期可改期`}
                                      className={`flex items-center gap-1 pl-1.5 pr-1 py-[3px] rounded-r-[5px] border-l-[2.5px] text-[11px] leading-tight select-none cursor-grab active:cursor-grabbing transition-colors ${
                                        isDraggingThis
                                          ? 'opacity-40 scale-95 bg-amber-500/20'
                                          : isJustMoved
                                          ? isDarkGlass
                                            ? 'bg-emerald-500/22 text-emerald-100'
                                            : 'bg-emerald-100/90 text-emerald-950'
                                          : isCompleted
                                          ? isDarkGlass
                                            ? 'bg-[#252A34] text-stone-400 line-through'
                                            : 'bg-stone-100/70 text-stone-400 line-through'
                                          : isDarkGlass
                                          ? 'bg-[#2D3340] hover:bg-[#343B4A] text-stone-100'
                                          : 'bg-stone-900/[0.045] hover:bg-stone-900/[0.085] text-stone-800'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onToggleComplete(task.id);
                                        }}
                                        aria-label={isCompleted ? '标为未完成' : '标为已完成'}
                                        className={`w-3 h-3 rounded-[3px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                          isCompleted
                                            ? 'bg-emerald-600 border-emerald-600 text-white'
                                            : isDarkGlass
                                            ? 'border-white/30 hover:border-white/70'
                                            : 'border-stone-400/90 hover:border-stone-800'
                                        }`}
                                      >
                                        {isCompleted && <Check className="w-2 h-2 stroke-[3]" />}
                                      </button>

                                      {task.isPriority && !isCompleted && (
                                        <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0" />
                                      )}

                                      <span className="truncate flex-1 min-w-0 font-medium">
                                        {task.startTime ? `${task.startTime} ` : ''}
                                        {task.title}
                                      </span>
                                    </motion.div>
                                  );
                                })}

                                {dayTasks.length > maxVisibleTasks && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      selectDateAndSyncMonth(cell.dateStr, true);
                                    }}
                                    className={`w-full text-left pl-1.5 text-[10px] font-medium hover:underline cursor-pointer ${
                                      isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                                    }`}
                                  >
                                    +{dayTasks.length - maxVisibleTasks} 项更多
                                  </button>
                                )}
                              </div>

                              {isDragOver && (
                                <div className="pointer-events-none absolute inset-x-1.5 bottom-1.5 rounded-md px-1.5 py-0.5 text-center text-[10px] font-semibold bg-amber-500 text-stone-950 shadow-xs">
                                  移至 {cell.month}/{cell.day}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </LayoutGroup>
                  </div>
                )}

                {viewMode === 'week' && (
                  /* === 视图 2：7 列高可读周计划看板（完整标题 + 跨列拖拽 + 每列快速新建） === */
                  <LayoutGroup id="calendar-view-week-grid">
                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-7 min-h-0 overflow-y-auto sm:overflow-hidden">
                      {weekDays.map((dayObj, idx) => {
                        const dayTasks = tasksByDate[dayObj.dateStr] || [];
                        const dayEvents = calendarEventsByDate[dayObj.dateStr] || [];
                        const isToday = dayObj.dateStr === todayStr;
                        const isSelected = dayObj.dateStr === selectedDateStr;
                        const isDragOver = dragOverDateStr === dayObj.dateStr;
                        const completedCount = dayTasks.filter(
                          (t) => t.status === 'completed'
                        ).length;

                        return (
                          <div
                            key={dayObj.dateStr}
                            onClick={() => selectDateAndSyncMonth(dayObj.dateStr)}
                            onDragOver={(e) => handleCellDragOver(e, dayObj.dateStr)}
                            onDragLeave={(e) => handleCellDragLeave(e, dayObj.dateStr)}
                            onDrop={(e) => handleCellDrop(e, dayObj.dateStr)}
                            className={`relative flex flex-col min-h-[160px] sm:min-h-0 transition-colors cursor-pointer ${
                              idx < 6 ? `sm:border-r ${hairlineBorder}` : ''
                            } border-b sm:border-b-0 ${hairlineBorder} ${
                              isDragOver
                                ? isDarkGlass
                                  ? 'bg-amber-500/16 ring-2 ring-inset ring-amber-400/80 z-20'
                                  : 'bg-amber-100/80 ring-2 ring-inset ring-amber-500/80 z-20'
                                : isSelected
                                ? isDarkGlass
                                  ? 'bg-white/[0.055]'
                                  : 'bg-white'
                                : dayObj.isWeekend
                                ? isDarkGlass
                                  ? 'bg-white/[0.015]'
                                  : 'bg-stone-50/60'
                                : isDarkGlass
                                ? 'bg-transparent'
                                : 'bg-[#FAF9F6]/60'
                            }`}
                          >
                            {/* 列头：大号日期 + 星期 + 进度计数 */}
                            <div
                              className={`px-3 py-2.5 border-b shrink-0 flex items-center justify-between gap-1 ${hairlineBorder}`}
                            >
                              <div className="flex items-baseline gap-1.5 min-w-0">
                                <span
                                  className={`text-[18px] font-semibold font-mono-tabular leading-none ${
                                    isToday
                                      ? isDarkGlass
                                        ? 'text-emerald-400'
                                        : 'text-[#2D5037]'
                                      : isDarkGlass
                                      ? 'text-stone-100'
                                      : 'text-stone-900'
                                  }`}
                                >
                                  {dayObj.day}
                                </span>
                                <span
                                  className={`text-[11px] font-medium ${
                                    isToday
                                      ? isDarkGlass
                                        ? 'text-emerald-300'
                                        : 'text-[#2D5037]'
                                      : dayObj.isWeekend
                                      ? isDarkGlass
                                        ? 'text-amber-300/75'
                                        : 'text-amber-800/75'
                                      : isDarkGlass
                                      ? 'text-stone-400'
                                      : 'text-stone-500'
                                  }`}
                                >
                                  {isToday ? '今天' : dayObj.weekdayLabel}
                                </span>
                              </div>

                              {dayTasks.length > 0 && (
                                <span
                                  className={`text-[10.5px] font-mono-tabular ${
                                    isDarkGlass ? 'text-stone-400' : 'text-stone-400'
                                  }`}
                                >
                                  {completedCount}/{dayTasks.length}
                                </span>
                              )}
                            </div>

                            {/* 当日日历事件/节日微提示 */}
                            {dayEvents.length > 0 && (
                              <div
                                className={`px-2.5 py-1.5 border-b space-y-0.5 shrink-0 ${hairlineBorder}`}
                              >
                                {dayEvents.slice(0, 2).map((ev) => (
                                  <div
                                    key={ev.id}
                                    className={`text-[10.5px] truncate font-medium ${
                                      ev.kind === 'holiday'
                                        ? isDarkGlass
                                          ? 'text-rose-300'
                                          : 'text-rose-700'
                                        : isDarkGlass
                                        ? 'text-sky-300'
                                        : 'text-sky-700'
                                    }`}
                                  >
                                    {ev.startTime ? `${ev.startTime} ` : ''}
                                    {ev.title}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* 当日任务卡片列 */}
                            <div
                              className={`flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5 ${
                                isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
                              }`}
                            >
                              {dayTasks.map((task) => {
                                const cat = categoryMap.get(task.categoryId);
                                const catColor = resolveCategoryColor(
                                  cat?.color || '#4A6B82',
                                  isDarkGlass,
                                  '#2D3340'
                                );
                                const isCompleted = task.status === 'completed';
                                const isDraggingThis = draggingTaskId === task.id;
                                const isJustMoved = justMovedTaskId === task.id;

                                return (
                                  <motion.div
                                    key={task.id}
                                    layout="position"
                                    layoutId={`week-task-${task.id}`}
                                    draggable
                                    onDragStart={(e) =>
                                      handleTaskDragStart(
                                        e as unknown as React.DragEvent<HTMLElement>,
                                        task.id
                                      )
                                    }
                                    onDragEnd={handleTaskDragEnd}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      selectDateAndSyncMonth(dayObj.dateStr, true);
                                    }}
                                    style={{
                                      borderLeftColor: isCompleted
                                        ? 'rgba(168,162,158,0.55)'
                                        : catColor,
                                    }}
                                    className={`group/wcard rounded-lg border-l-[3px] p-2 space-y-1 select-none cursor-grab active:cursor-grabbing transition-colors ${
                                      isDraggingThis
                                        ? 'opacity-40 scale-95 bg-amber-500/20'
                                        : isJustMoved
                                        ? isDarkGlass
                                          ? 'bg-emerald-500/22'
                                          : 'bg-emerald-100/80'
                                        : isCompleted
                                        ? isDarkGlass
                                          ? 'bg-[#252A34] opacity-70'
                                          : 'bg-stone-100/75 opacity-65'
                                        : isDarkGlass
                                        ? 'bg-[#2D3340] hover:bg-[#343B4A] border border-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                                        : 'bg-white hover:bg-stone-50 shadow-[0_1px_2px_rgba(24,24,22,0.06)] border border-stone-200/70'
                                    }`}
                                  >
                                    <div className="flex items-start gap-1.5">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onToggleComplete(task.id);
                                        }}
                                        aria-label={isCompleted ? '标为未完成' : '标为已完成'}
                                        className={`mt-0.5 w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                          isCompleted
                                            ? 'bg-emerald-600 border-emerald-600 text-white'
                                            : isDarkGlass
                                            ? 'border-white/35 hover:border-white'
                                            : 'border-stone-400 hover:border-stone-800'
                                        }`}
                                      >
                                        {isCompleted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                      </button>
                                      <p
                                        className={`text-[12px] font-medium leading-snug break-words flex-1 min-w-0 ${
                                          isCompleted ? 'line-through text-stone-400' : ''
                                        }`}
                                      >
                                        {task.isPriority && !isCompleted && (
                                          <span className="text-amber-500 mr-1">★</span>
                                        )}
                                        {task.title}
                                      </p>
                                    </div>

                                    {(task.startTime || cat) && (
                                      <div
                                        className={`pl-5 flex items-center justify-between gap-1 text-[10.5px] ${
                                          isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                                        }`}
                                      >
                                        <span className="truncate font-mono-tabular">
                                          {task.startTime
                                            ? `${task.startTime}${task.endTime ? `–${task.endTime}` : ''}`
                                            : cat?.name}
                                        </span>
                                        {!isCompleted && onStartFocusTask && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onStartFocusTask(task);
                                              onClose();
                                            }}
                                            title="专注此任务"
                                            className={`opacity-0 group-hover/wcard:opacity-100 p-0.5 rounded transition-opacity cursor-pointer ${
                                              isDarkGlass
                                                ? 'text-emerald-300 hover:bg-emerald-500/20'
                                                : 'text-[#2D5037] hover:bg-emerald-100'
                                            }`}
                                          >
                                            <Play className="w-2.5 h-2.5" />
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </motion.div>
                                );
                              })}

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStartQuickAddForDate(dayObj.dateStr);
                                }}
                                className={`w-full py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                                  isDarkGlass
                                    ? 'text-stone-400 hover:text-stone-100 hover:bg-[#2D3340]'
                                    : 'text-stone-400 hover:text-stone-800 hover:bg-black/[0.04]'
                                }`}
                              >
                                <Plus className="w-3 h-3" />
                                <span>添加</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </LayoutGroup>
                )}

                {viewMode === 'agenda' && (
                  /* === 视图 3：零空格干扰的时间轴日程流 === */
                  <div
                    className={`flex-1 min-h-0 overflow-y-auto px-5 sm:px-7 py-5 ${
                      isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
                    }`}
                  >
                    <div className="max-w-[740px] mx-auto divide-y divide-stone-200/70 dark:divide-white/10">
                      {agendaDateGroups.map(({ dateStr, info, dayTasks, dayEvents }) => {
                        const isToday = dateStr === todayStr;
                        const isTomorrow = dateStr === addDaysStr(todayStr, 1);
                        const isSelected = dateStr === selectedDateStr;
                        const isDragOver = dragOverDateStr === dateStr;

                        return (
                          <div
                            key={dateStr}
                            onClick={() => selectDateAndSyncMonth(dateStr)}
                            onDragOver={(e) => handleCellDragOver(e, dateStr)}
                            onDragLeave={(e) => handleCellDragLeave(e, dateStr)}
                            onDrop={(e) => handleCellDrop(e, dateStr)}
                            className={`py-4 first:pt-1 flex flex-col sm:flex-row gap-3 sm:gap-6 rounded-xl px-2 -mx-2 transition-colors ${
                              isDragOver
                                ? isDarkGlass
                                  ? 'bg-amber-500/15 ring-1 ring-amber-400/60'
                                  : 'bg-amber-100/70 ring-1 ring-amber-400'
                                : isSelected
                                ? isDarkGlass
                                  ? 'bg-white/[0.035]'
                                  : 'bg-white/80'
                                : ''
                            }`}
                          >
                            {/* 左侧编辑感日期栏 */}
                            <div className="sm:w-32 shrink-0 flex sm:flex-col items-baseline sm:items-start justify-between sm:justify-start gap-1">
                              <div className="flex items-baseline gap-2">
                                <span
                                  className={`text-[22px] font-semibold font-mono-tabular leading-none ${
                                    isToday
                                      ? isDarkGlass
                                        ? 'text-emerald-400'
                                        : 'text-[#2D5037]'
                                      : isDarkGlass
                                      ? 'text-stone-100'
                                      : 'text-stone-900'
                                  }`}
                                >
                                  {info.day}
                                </span>
                                <span
                                  className={`text-[12px] font-medium ${
                                    isToday
                                      ? isDarkGlass
                                        ? 'text-emerald-300'
                                        : 'text-[#2D5037]'
                                      : isDarkGlass
                                      ? 'text-stone-400'
                                      : 'text-stone-500'
                                  }`}
                                >
                                  {isToday
                                    ? '今天'
                                    : isTomorrow
                                    ? '明天'
                                    : info.weekdayLabel}
                                </span>
                              </div>
                              <div
                                className={`text-[11px] font-mono-tabular ${
                                  isDarkGlass ? 'text-stone-400' : 'text-stone-400'
                                }`}
                              >
                                {info.year}年{info.month}月 · {info.weekdayLabel}
                              </div>
                            </div>

                            {/* 右侧当日事项流 */}
                            <div className="flex-1 min-w-0 space-y-1.5">
                              {dayEvents.map((ev) => (
                                <div
                                  key={ev.id}
                                  className={`flex items-center justify-between gap-2 text-[12px] py-1 ${
                                    ev.kind === 'holiday'
                                      ? isDarkGlass
                                        ? 'text-rose-300'
                                        : 'text-rose-700'
                                      : isDarkGlass
                                      ? 'text-sky-300'
                                      : 'text-sky-700'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-1.5 truncate font-medium">
                                    <Sparkles className="w-3.5 h-3.5 shrink-0" />
                                    <span className="truncate">
                                      {ev.startTime ? `${ev.startTime} ` : ''}
                                      {ev.title}
                                    </span>
                                  </span>
                                  {ev.htmlLink && (
                                    <a
                                      href={ev.htmlLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="opacity-70 hover:opacity-100 shrink-0"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              ))}

                              {dayTasks.length === 0 ? (
                                <div className="flex items-center justify-between py-1">
                                  <span
                                    className={`text-[12.5px] ${
                                      isDarkGlass ? 'text-stone-400' : 'text-stone-400'
                                    }`}
                                  >
                                    暂无安排
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleStartQuickAddForDate(dateStr);
                                    }}
                                    className={`inline-flex items-center gap-1 text-[11.5px] font-medium px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                                      isDarkGlass
                                        ? 'text-stone-300 hover:bg-[#2D3340]'
                                        : 'text-stone-600 hover:bg-stone-200/70'
                                    }`}
                                  >
                                    <Plus className="w-3 h-3" />
                                    <span>添加任务</span>
                                  </button>
                                </div>
                              ) : (
                                dayTasks.map((task) => {
                                  const cat = categoryMap.get(task.categoryId);
                                  const isCompleted = task.status === 'completed';

                                  return (
                                    <div
                                      key={task.id}
                                      draggable
                                      onDragStart={(e) => handleTaskDragStart(e, task.id)}
                                      onDragEnd={handleTaskDragEnd}
                                      className={`group/ag flex items-center gap-2.5 px-2.5 py-2 rounded-lg transition-colors cursor-grab active:cursor-grabbing ${
                                        isDarkGlass
                                          ? 'bg-[#262B35]/75 hover:bg-[#2D3340]'
                                          : 'hover:bg-black/[0.035]'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onToggleComplete(task.id);
                                        }}
                                        className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                          isCompleted
                                            ? 'bg-emerald-600 border-emerald-600 text-white'
                                            : isDarkGlass
                                            ? 'border-white/35 hover:border-white'
                                            : 'border-stone-400 hover:border-stone-800'
                                        }`}
                                      >
                                        {isCompleted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                      </button>

                                      <span
                                        style={{
                                          backgroundColor: resolveCategoryColor(
                                            cat?.color || '#4A6B82',
                                            isDarkGlass,
                                            '#2D3340'
                                          ),
                                        }}
                                        className="w-2 h-2 rounded-full shrink-0"
                                      />

                                      <div className="flex-1 min-w-0">
                                        <span
                                          className={`text-[13.5px] font-medium ${
                                            isCompleted
                                              ? 'line-through text-stone-400 font-normal'
                                              : ''
                                          }`}
                                        >
                                          {task.isPriority && !isCompleted && (
                                            <span className="text-amber-500 mr-1">★</span>
                                          )}
                                          {task.title}
                                        </span>
                                        <span
                                          className={`ml-2 text-[11px] font-mono-tabular ${
                                            isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                                          }`}
                                        >
                                          {cat?.name}
                                          {task.startTime ? ` · ${task.startTime}` : ''}
                                          {task.dueDate
                                            ? ` · 截止 ${formatShortDdl(task.dueDate)}`
                                            : ''}
                                        </span>
                                      </div>

                                      {!isCompleted && (
                                        <div className="flex items-center gap-1 opacity-0 group-hover/ag:opacity-100 transition-opacity shrink-0">
                                          {onStartFocusTask && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onStartFocusTask(task);
                                                onClose();
                                              }}
                                              title="专注"
                                              className={`p-1 rounded-md cursor-pointer ${
                                                isDarkGlass
                                                  ? 'text-emerald-300 hover:bg-emerald-500/20'
                                                  : 'text-[#2D5037] hover:bg-emerald-100'
                                              }`}
                                            >
                                              <Play className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onRescheduleTask(
                                                task.id,
                                                addDaysStr(task.plannedDate, 1)
                                              );
                                            }}
                                            className={`px-1.5 py-0.5 rounded text-[11px] cursor-pointer ${
                                              isDarkGlass
                                                ? 'text-stone-300 hover:bg-white/10'
                                                : 'text-stone-600 hover:bg-stone-200/80'
                                            }`}
                                          >
                                            +1天
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 右侧可折叠详情 & 待排期托盘 */}
              <AnimatePresence initial={false}>
                {showSidePanel && (
                  <motion.aside
                    key="calendar-side-inspector"
                    initial={{ width: 0, opacity: 0 }}
                    animate={{ width: 'auto', opacity: 1 }}
                    exit={{ width: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className={`w-full lg:w-[310px] xl:w-[330px] shrink-0 border-t lg:border-t-0 lg:border-l flex flex-col min-h-0 max-h-[270px] lg:max-h-none overflow-hidden ${
                      isDarkGlass
                        ? 'border-white/[0.11] bg-[#262B35]'
                        : 'border-stone-200/90 bg-white/70'
                    }`}
                  >
                    {/* 侧栏双标签：当日详览 vs 待排期/逾期拖拽托盘 */}
                    <div
                      className={`px-4 pt-3 pb-2.5 border-b flex items-center justify-between gap-2 shrink-0 ${hairlineBorder}`}
                    >
                      <div className="flex items-center gap-3 text-[12px] font-medium">
                        <button
                          type="button"
                          onClick={() => setSideTab('day')}
                          className={`pb-1 border-b-2 transition-colors cursor-pointer ${
                            sideTab === 'day'
                              ? isDarkGlass
                                ? 'border-emerald-400 text-white'
                                : 'border-[#2D5037] text-stone-950'
                              : 'border-transparent text-stone-400 hover:text-stone-600'
                          }`}
                        >
                          当日详情
                        </button>
                        <button
                          type="button"
                          onClick={() => setSideTab('backlog')}
                          className={`pb-1 border-b-2 inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            sideTab === 'backlog'
                              ? isDarkGlass
                                ? 'border-amber-400 text-white'
                                : 'border-amber-700 text-stone-950'
                              : 'border-transparent text-stone-400 hover:text-stone-600'
                          }`}
                        >
                          <span>待排期</span>
                          {backlogTasks.length > 0 && (
                            <span
                              className={`text-[10.5px] font-mono-tabular ${
                                isDarkGlass ? 'text-amber-300' : 'text-amber-700'
                              }`}
                            >
                              {formatBadgeCount(backlogTasks.length)}
                            </span>
                          )}
                        </button>
                      </div>

                      {sideTab === 'day' && (
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToDateInWidget(selectedDateStr);
                            onClose();
                          }}
                          title="在主待办清单打开此日"
                          className={`inline-flex items-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            isDarkGlass
                              ? 'text-stone-300 hover:text-white'
                              : 'text-stone-600 hover:text-stone-950'
                          }`}
                        >
                          <span>定位此日</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {sideTab === 'day' ? (
                      <>
                        {/* 选中日期标题 */}
                        <div className={`px-4 py-2.5 border-b shrink-0 ${hairlineBorder}`}>
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-[14px] font-semibold tracking-tight truncate">
                              {formatReadableDateZh(selectedDateStr)}
                            </h3>
                            {selectedDateStr === todayStr && (
                              <span
                                className={`text-[10.5px] font-semibold ${
                                  isDarkGlass ? 'text-emerald-400' : 'text-[#2D5037]'
                                }`}
                              >
                                今天
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-[11px] font-mono-tabular mt-0.5 ${
                              isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                            }`}
                          >
                            共 {selectedDayTasks.length} 项 · 已完成{' '}
                            {selectedDayTasks.filter((t) => t.status === 'completed').length} 项
                          </p>
                        </div>

                        {/* 选中日期节假日与日历事件 */}
                        {selectedDayCalendarEvents.length > 0 && (
                          <div
                            className={`px-4 py-2 border-b space-y-1 shrink-0 ${hairlineBorder}`}
                          >
                            {selectedDayCalendarEvents.map((ev) => (
                              <div
                                key={ev.id}
                                className="flex items-center justify-between gap-2 text-[11.5px]"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {ev.kind === 'holiday' ? (
                                    <Sparkles
                                      className={`w-3 h-3 shrink-0 ${
                                        isDarkGlass ? 'text-rose-300' : 'text-rose-600'
                                      }`}
                                    />
                                  ) : (
                                    <CalendarDays
                                      className={`w-3 h-3 shrink-0 ${
                                        isDarkGlass ? 'text-sky-300' : 'text-sky-700'
                                      }`}
                                    />
                                  )}
                                  <span className="truncate font-medium">
                                    {ev.startTime ? `${ev.startTime} ` : ''}
                                    {ev.title}
                                  </span>
                                </div>
                                <a
                                  href={ev.htmlLink || 'https://calendar.google.com'}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title="在 Google 日历中打开"
                                  className={`shrink-0 opacity-65 hover:opacity-100 ${
                                    isDarkGlass ? 'text-stone-300' : 'text-stone-600'
                                  }`}
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* 选中日期任务列表 */}
                        <div
                          className={`flex-1 min-h-0 overflow-y-auto px-3 py-2.5 space-y-1.5 ${
                            isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
                          }`}
                        >
                          {selectedDayTasks.length === 0 ? (
                            <div
                              className={`h-full min-h-[110px] flex flex-col items-center justify-center text-center px-4 ${
                                isDarkGlass ? 'text-stone-400' : 'text-stone-400'
                              }`}
                            >
                              <CalendarDays className="w-5 h-5 mb-2 opacity-50" />
                              <p className="text-[12.5px] font-medium">这一天空闲清净</p>
                              <p className="text-[11px] mt-0.5 opacity-85">
                                可直接从左侧拖入任务，或在下方快速新建
                              </p>
                            </div>
                          ) : (
                            selectedDayTasks.map((task) => {
                              const cat = categoryMap.get(task.categoryId);
                              const isCompleted = task.status === 'completed';
                              return (
                                <div
                                  key={task.id}
                                  draggable
                                  onDragStart={(e) => handleTaskDragStart(e, task.id)}
                                  onDragEnd={handleTaskDragEnd}
                                  className={`group/side rounded-xl p-2.5 space-y-1.5 cursor-grab active:cursor-grabbing transition-colors border ${
                                    isCompleted
                                      ? isDarkGlass
                                        ? 'bg-[#2A2F3A]/75 border-white/[0.08] opacity-70'
                                        : 'bg-stone-100/60 border-stone-200/70 opacity-65'
                                      : isDarkGlass
                                      ? 'bg-[#2D3340] hover:bg-[#343B4A] border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                                      : 'bg-white hover:bg-stone-50/90 border-stone-200/80 shadow-[0_1px_2px_rgba(24,24,22,0.03)]'
                                  }`}
                                >
                                  <div className="flex items-start gap-2">
                                    <GripVertical
                                      className={`w-3.5 h-3.5 mt-0.5 shrink-0 opacity-45 group-hover/side:opacity-85 ${
                                        isDarkGlass ? 'text-stone-300' : 'text-stone-500'
                                      }`}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => onToggleComplete(task.id)}
                                      className={`mt-0.5 w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                        isCompleted
                                          ? 'bg-emerald-600 border-emerald-600 text-white'
                                          : isDarkGlass
                                          ? 'border-white/35 hover:border-white'
                                          : 'border-stone-400 hover:border-stone-800'
                                      }`}
                                    >
                                      {isCompleted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                                    </button>
                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={`text-[12.5px] font-medium leading-snug break-words ${
                                          isCompleted ? 'line-through' : ''
                                        }`}
                                      >
                                        {task.title}
                                      </p>
                                      <div
                                        className={`flex items-center gap-1.5 text-[10.5px] mt-0.5 flex-wrap ${
                                          isDarkGlass ? 'text-stone-300' : 'text-stone-500'
                                        }`}
                                      >
                                        <span
                                          style={{
                                            backgroundColor: resolveCategoryColor(
                                              cat?.color || '#4A6B82',
                                              isDarkGlass,
                                              '#2D3340'
                                            ),
                                          }}
                                          className="w-1.5 h-1.5 rounded-full shrink-0"
                                        />
                                        <span>{cat?.name || '默认'}</span>
                                        {task.startTime && (
                                          <>
                                            <span>·</span>
                                            <span className="font-mono-tabular">
                                              {task.startTime}
                                              {task.endTime ? `–${task.endTime}` : ''}
                                            </span>
                                          </>
                                        )}
                                        {task.dueDate && (
                                          <>
                                            <span>·</span>
                                            <span className="font-mono-tabular">
                                              截止 {formatShortDdl(task.dueDate)}
                                            </span>
                                          </>
                                        )}
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        onTogglePriorityForDate(task.id, task.plannedDate)
                                      }
                                      title={task.isPriority ? '取消重点' : '设为重点'}
                                      className="p-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
                                    >
                                      <Star
                                        className={`w-3.5 h-3.5 ${
                                          task.isPriority
                                            ? 'text-amber-400 fill-amber-400'
                                            : isDarkGlass
                                            ? 'text-stone-400 hover:text-stone-100'
                                            : 'text-stone-400 hover:text-stone-700'
                                        }`}
                                      />
                                    </button>
                                  </div>

                                  {!isCompleted && (
                                    <div
                                      className={`flex items-center justify-between gap-1 pt-1.5 border-t text-[10.5px] ${
                                        isDarkGlass ? 'border-white/[0.08]' : 'border-stone-100'
                                      }`}
                                    >
                                      <div className="flex items-center gap-1">
                                        {onStartFocusTask && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              onStartFocusTask(task);
                                              onClose();
                                            }}
                                            className={`px-1.5 py-0.5 rounded-md inline-flex items-center gap-0.5 font-medium transition-colors cursor-pointer ${
                                              isDarkGlass
                                                ? 'bg-emerald-500/18 hover:bg-emerald-500/28 text-emerald-300'
                                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                                            }`}
                                          >
                                            <Play className="w-2.5 h-2.5" />
                                            <span>专注</span>
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onRescheduleTask(
                                              task.id,
                                              addDaysStr(task.plannedDate, 1)
                                            )
                                          }
                                          className={`px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                                            isDarkGlass
                                              ? 'hover:bg-white/10 text-stone-300'
                                              : 'hover:bg-stone-100 text-stone-600'
                                          }`}
                                        >
                                          +1天
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onRescheduleTask(
                                              task.id,
                                              addDaysStr(task.plannedDate, 7)
                                            )
                                          }
                                          className={`px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                                            isDarkGlass
                                              ? 'hover:bg-white/10 text-stone-300'
                                              : 'hover:bg-stone-100 text-stone-600'
                                          }`}
                                        >
                                          +7天
                                        </button>
                                      </div>

                                      <a
                                        href={buildGoogleCalendarCreateUrl({
                                          title: task.title,
                                          dateStr: task.plannedDate,
                                          startTime: task.startTime,
                                          endTime: task.endTime,
                                        })}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="同步添加到 Google 日历"
                                        className={`inline-flex items-center gap-0.5 hover:underline ${
                                          isDarkGlass ? 'text-sky-300/90' : 'text-sky-700'
                                        }`}
                                      >
                                        <span>日历</span>
                                        <ExternalLink className="w-2.5 h-2.5" />
                                      </a>
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>

                        {/* 底部快速新建表单 */}
                        <form
                          onSubmit={handleQuickAddSubmit}
                          className={`p-3 border-t space-y-2 shrink-0 ${hairlineBorder} ${
                            isDarkGlass ? 'bg-[#222730]' : 'bg-stone-50/75'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <input
                              ref={quickAddInputRef}
                              type="text"
                              value={quickTitle}
                              onChange={(e) => setQuickTitle(e.target.value)}
                              placeholder={`添加任务到 ${formatShortMonthDay(selectedDateStr)}...`}
                              className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-[12px] outline-none transition-colors ${
                                isDarkGlass
                                  ? 'bg-[#2D3340] border-white/14 text-stone-100 placeholder:text-stone-400 focus:bg-[#343B4A] focus:border-white/30'
                                  : 'bg-white border-stone-200/95 text-stone-900 placeholder:text-stone-400 focus:border-stone-500'
                              }`}
                            />
                            <button
                              type="submit"
                              disabled={!quickTitle.trim()}
                              title="添加到当前选中日期"
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 disabled:opacity-35 ${
                                isDarkGlass
                                  ? 'bg-emerald-400 hover:bg-emerald-300 text-stone-950'
                                  : 'bg-[#2D5037] hover:bg-[#223E2A] text-white'
                              }`}
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <select
                              aria-label="选择新任务分类"
                              value={quickCategoryId}
                              onChange={(e) => setQuickCategoryId(e.target.value)}
                              className={`px-2 py-0.5 rounded-md border text-[11px] outline-none cursor-pointer ${
                                isDarkGlass
                                  ? 'bg-[#2D3340] border-white/14 text-stone-100'
                                  : 'bg-white border-stone-200 text-stone-700'
                              }`}
                            >
                              {categories
                                .slice()
                                .sort((a, b) => a.order - b.order)
                                .map((cat) => (
                                  <option
                                    key={cat.id}
                                    value={cat.id}
                                    className={isDarkGlass ? 'bg-[#262B35] text-stone-100' : ''}
                                  >
                                    {cat.name}
                                  </option>
                                ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => setQuickPriority((p) => !p)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                                quickPriority
                                  ? isDarkGlass
                                    ? 'bg-amber-400/20 text-amber-300'
                                    : 'bg-amber-100 text-amber-800'
                                  : isDarkGlass
                                  ? 'text-stone-300 hover:text-white'
                                  : 'text-stone-500 hover:text-stone-900'
                              }`}
                            >
                              <Star
                                className={`w-3 h-3 ${quickPriority ? 'fill-current' : ''}`}
                              />
                              <span>设为重点</span>
                            </button>
                          </div>
                        </form>
                      </>
                    ) : (
                      /* 待排期 / 逾期未完成托盘：支持直接拖拽到左侧日历任意格 */
                      <div
                        className={`flex-1 min-h-0 overflow-y-auto p-3 space-y-2 ${
                          isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
                        }`}
                      >
                        <p
                          className={`text-[11px] leading-relaxed px-1 ${
                            isDarkGlass ? 'text-stone-300' : 'text-stone-500'
                          }`}
                        >
                          可将逾期或未排期事项直接拖放到左侧任意日期格，或一键移至今天。
                        </p>

                        {backlogTasks.length === 0 ? (
                          <div
                            className={`py-14 flex flex-col items-center justify-center text-center ${
                              isDarkGlass ? 'text-stone-400' : 'text-stone-400'
                            }`}
                          >
                            <Inbox className="w-5 h-5 mb-2 opacity-50" />
                            <p className="text-[12.5px] font-medium">没有逾期或待排期任务</p>
                            <p className="text-[11px] mt-0.5 opacity-85">
                              所有计划都在节奏之中
                            </p>
                          </div>
                        ) : (
                          backlogTasks.map((task) => {
                            const cat = categoryMap.get(task.categoryId);
                            return (
                              <div
                                key={task.id}
                                draggable
                                onDragStart={(e) => handleTaskDragStart(e, task.id)}
                                onDragEnd={handleTaskDragEnd}
                                className={`group/bl rounded-xl p-2.5 border space-y-1.5 cursor-grab active:cursor-grabbing transition-colors ${
                                  isDarkGlass
                                    ? 'bg-[#2D3340] hover:bg-[#343B4A] border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                                    : 'bg-white hover:bg-stone-50 border-stone-200/85'
                                }`}
                              >
                                <div className="flex items-start gap-2">
                                  <GripVertical className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-45 group-hover/bl:opacity-85" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[12.5px] font-medium leading-snug break-words">
                                      {task.isPriority && (
                                        <span className="text-amber-400 mr-1">★</span>
                                      )}
                                      {task.title}
                                    </p>
                                    <div
                                      className={`flex items-center gap-1.5 text-[10.5px] mt-0.5 ${
                                        isDarkGlass ? 'text-stone-300' : 'text-stone-500'
                                      }`}
                                    >
                                      <span
                                        style={{
                                          backgroundColor: resolveCategoryColor(
                                            cat?.color || '#4A6B82',
                                            isDarkGlass,
                                            '#2D3340'
                                          ),
                                        }}
                                        className="w-1.5 h-1.5 rounded-full shrink-0"
                                      />
                                      <span>{cat?.name || '默认'}</span>
                                      {task.plannedDate && (
                                        <>
                                          <span>·</span>
                                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-300 font-mono-tabular">
                                            <Clock className="w-2.5 h-2.5" />
                                            原定 {task.plannedDate.slice(5)}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center justify-end gap-1.5 pl-5">
                                  <button
                                    type="button"
                                    onClick={() => onRescheduleTask(task.id, todayStr)}
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                                      isDarkGlass
                                        ? 'bg-emerald-500/18 hover:bg-emerald-500/30 text-emerald-200'
                                        : 'bg-[#2D5037]/10 hover:bg-[#2D5037]/18 text-[#2D5037]'
                                    }`}
                                  >
                                    移至今天
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRescheduleTask(task.id, selectedDateStr)}
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                                      isDarkGlass
                                        ? 'hover:bg-white/10 text-stone-300'
                                        : 'hover:bg-stone-100 text-stone-600'
                                    }`}
                                  >
                                    移至 {selectedDateStr.slice(5)}
                                  </button>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </motion.aside>
                )}
              </AnimatePresence>
            </div>

            {/* 仅在拖拽任务时浮现的轻量改期提示，平时完全隐藏不占空间 */}
            <AnimatePresence>
              {draggedTaskObj && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.16 }}
                  className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full text-[12px] font-medium bg-amber-500 text-stone-950 shadow-lg"
                >
                  正在移动「{draggedTaskObj.title}」— 拖放至任意日期即可改期
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
