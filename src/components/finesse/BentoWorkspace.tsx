import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Cat,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Command,
  Flame,
  Grid2x2,
  Layers,
  LayoutDashboard,
  ListTodo,
  Monitor,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  Plus,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Timer,
  X,
  Zap,
} from 'lucide-react';
import {
  Category,
  DailyMustDoRule,
  Task,
  addDaysStr,
} from '../../types';
import { DailyFocusMetrics } from '../FocusStudioOverlay';
import {
  AnimatedCounter,
  CapsuleProgressRing,
  SegmentedCapsuleMeter,
} from './SegmentedCapsuleMeter';
import {
  AnalyticsTimeRange,
  CapsuleAnalyticsDeck,
} from './CapsuleAnalyticsDeck';
import { CategoryIcon } from '../CategoryIcon';
import { DayQueuePanel } from '../DayQueuePanel';

export type WorkspaceViewTab = 'list' | 'habits' | 'matrix';

export interface BentoWorkspaceProps {
  isDarkTheme: boolean;
  onToggleTheme: () => void;
  activeDateStr: string;
  todayStr: string;
  onSelectDate: (dateStr: string) => void;
  tasks: Task[];
  categories: Category[];
  dailyMustDos: DailyMustDoRule[];
  dailyFocusMetrics: DailyFocusMetrics;
  isFocusRunning: boolean;
  focusFormattedClock: string;
  focusTaskTitle: string | null;
  isKuroCatVisible: boolean;
  /** Shared category filter lifted to App so desktop & bento stay synced */
  selectedCategoryId: string;
  onSelectCategoryId: (catId: string) => void;
  /** Real App handlers — zero duplicated business logic */
  onCreateNaturalTask: (rawInput: string) => void;
  onToggleTaskComplete: (taskId: string) => void;
  onToggleHabitForDate: (ruleId: string, dateStr: string) => void;
  onStartFocusTask: (task: Task) => void;
  onStartTwoMinFocus: (task: Task) => void;
  onToggleFocusRunning: () => void;
  onOpenTaskDetail: (taskId: string) => void;
  onSwitchToDesktopMode: () => void;
  onOpenCommandPalette: () => void;
  onOpenFocusStudio: () => void;
  onOpenCalendar: () => void;
  onOpenEveningReview: () => void;
  onOpenRoutinePacks: () => void;
  onToggleKuroCat: () => void;
  onOpenSettings: () => void;
  onShowToast: (msg: string) => void;
}

const WEEKDAYS_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function formatHumanDate(dateStr: string, todayStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const wd = WEEKDAYS_ZH[dt.getDay()] || '';
  const rel =
    dateStr === todayStr
      ? '今日'
      : dateStr === addDaysStr(todayStr, -1)
      ? '昨日'
      : dateStr === addDaysStr(todayStr, 1)
      ? '明日'
      : `${y}年`;
  return `${rel} · ${m}月${d}日 ${wd}`;
}

export const BentoWorkspace: React.FC<BentoWorkspaceProps> = ({
  isDarkTheme,
  onToggleTheme,
  activeDateStr,
  todayStr,
  onSelectDate,
  tasks,
  categories,
  dailyMustDos,
  dailyFocusMetrics,
  isFocusRunning,
  focusFormattedClock,
  focusTaskTitle,
  isKuroCatVisible,
  selectedCategoryId,
  onSelectCategoryId,
  onCreateNaturalTask,
  onToggleTaskComplete,
  onToggleHabitForDate,
  onStartFocusTask,
  onStartTwoMinFocus,
  onToggleFocusRunning,
  onOpenTaskDetail,
  onSwitchToDesktopMode,
  onOpenCommandPalette,
  onOpenFocusStudio,
  onOpenCalendar,
  onOpenEveningReview,
  onOpenRoutinePacks,
  onToggleKuroCat,
  onOpenSettings,
  onShowToast,
}) => {
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);
  const [activeView, setActiveView] = useState<WorkspaceViewTab>('list');
  const [timeRange, setTimeRange] = useState<AnalyticsTimeRange>('7d');
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState(false);
  const [quickCategoryId, setQuickCategoryId] = useState<string>(
    selectedCategoryId !== 'all' ? selectedCategoryId : categories[0]?.id || ''
  );
  const quickInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isQuickCreateOpen) {
      setQuickCategoryId(
        selectedCategoryId !== 'all'
          ? selectedCategoryId
          : categories[0]?.id || ''
      );
      window.setTimeout(() => quickInputRef.current?.focus(), 30);
    }
  }, [isQuickCreateOpen, selectedCategoryId, categories]);

  const quickDialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isQuickCreateOpen) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsQuickCreateOpen(false);
      }
      if (e.key !== 'Tab') return;
      const controls = Array.from(quickDialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not(:disabled),input:not(:disabled),[href]'
      ) || []);
      if (!controls.length) return;
      const index = controls.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && index <= 0) { e.preventDefault(); controls.at(-1)?.focus(); }
      else if (!e.shiftKey && (index < 0 || index === controls.length - 1)) { e.preventDefault(); controls[0].focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [isQuickCreateOpen]);

  const dayTasksAll = useMemo(
    () =>
      tasks.filter(
        (t) =>
          !t.isArchived &&
          t.status !== 'cancelled' &&
          t.plannedDate === activeDateStr
      ),
    [tasks, activeDateStr]
  );

  const scopedDayTasks = useMemo(
    () =>
      selectedCategoryId === 'all'
        ? dayTasksAll
        : dayTasksAll.filter((t) => t.categoryId === selectedCategoryId),
    [dayTasksAll, selectedCategoryId]
  );

  const completedTasks = useMemo(
    () => scopedDayTasks.filter((t) => t.status === 'completed'),
    [scopedDayTasks]
  );

  const pendingTasks = useMemo(
    () =>
      scopedDayTasks
        .filter((t) => t.status === 'todo' || t.status === 'pending')
        .sort((a, b) => Number(b.isPriority) - Number(a.isPriority)),
    [scopedDayTasks]
  );

  const totalScopedCount = scopedDayTasks.length;
  const completedCount = completedTasks.length;
  const completionPct =
    totalScopedCount > 0
      ? Math.round((completedCount / totalScopedCount) * 100)
      : 0;

  // Focus metrics (9-slot daily focus goal = 90m)
  const focusGoalMin = 90;
  const focusMinutes = dailyFocusMetrics.minutes;
  const focusPct = Math.min(100, Math.round((focusMinutes / focusGoalMin) * 100));

  // Daily habits stats for activeDate
  const enabledHabits = useMemo(
    () => dailyMustDos.filter((r) => r.enabled),
    [dailyMustDos]
  );

  const last7Days = useMemo(() => {
    const arr: string[] = [];
    for (let i = 6; i >= 0; i--) {
      arr.push(addDaysStr(activeDateStr, -i));
    }
    return arr;
  }, [activeDateStr]);

  const isHabitDoneOn = (ruleId: string, dateStr: string) =>
    tasks.some(
      (x) =>
        (x.dailyMustDoId === ruleId || x.id === `daily-${ruleId}-${dateStr}`) &&
        x.plannedDate === dateStr &&
        x.status === 'completed'
    );

  const habitsStats = useMemo(() => {
    const done = enabledHabits.filter((r) =>
      isHabitDoneOn(r.id, activeDateStr)
    ).length;
    return { done, total: enabledHabits.length };
  }, [enabledHabits, tasks, activeDateStr]);

  // Eisenhower 4-quadrant split for active date
  const matrixBuckets = useMemo(() => {
    const q1: Task[] = []; // 重要且紧急 (重点 + 有时间节点/截止)
    const q2: Task[] = []; // 重要不紧急 (重点)
    const q3: Task[] = []; // 紧急不重要 (有时间节点/截止)
    const q4: Task[] = []; // 随时可做
    for (const t of scopedDayTasks) {
      const isUrgent = Boolean(t.startTime || t.dueDate);
      if (t.isPriority && isUrgent) q1.push(t);
      else if (t.isPriority) q2.push(t);
      else if (isUrgent) q3.push(t);
      else q4.push(t);
    }
    return [
      {
        id: 'q1',
        title: '重要且紧急',
        subtitle: '立刻推进 · 优先专注',
        accent: 'var(--accent)',
        items: q1,
      },
      {
        id: 'q2',
        title: '重要不紧急',
        subtitle: '排期深耕 · 创造价值',
        accent: 'var(--calm)',
        items: q2,
      },
      {
        id: 'q3',
        title: '紧急不重要',
        subtitle: '快速处理 · 定时收口',
        accent: 'var(--ink)',
        items: q3,
      },
      {
        id: 'q4',
        title: '随时可做',
        subtitle: '碎片清空 · 轻松完成',
        accent: 'var(--muted)',
        items: q4,
      },
    ];
  }, [scopedDayTasks]);

  const categoryCards = useMemo(() => {
    const sorted = categories.slice().sort((a, b) => a.order - b.order);
    return sorted.map((cat) => {
      const catDay = dayTasksAll.filter((t) => t.categoryId === cat.id);
      const done = catDay.filter((t) => t.status === 'completed').length;
      const pct = catDay.length > 0 ? Math.round((done / catDay.length) * 100) : 0;
      return {
        category: cat,
        total: catDay.length,
        done,
        pct,
      };
    });
  }, [categories, dayTasksAll]);

  const activeCategoryObj =
    selectedCategoryId === 'all'
      ? null
      : categories.find((c) => c.id === selectedCategoryId) || null;

  const handleSubmitQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    const cat = categories.find((c) => c.id === quickCategoryId);
    const hasAtCat = /@\S+/.test(trimmed);
    const composed = [
      trimmed,
      !hasAtCat && cat ? `@${cat.name}` : '',
      quickPriority && !trimmed.includes('!') ? '!' : '',
    ]
      .filter(Boolean)
      .join(' ');

    onCreateNaturalTask(composed);
    setQuickTitle('');
    setQuickPriority(false);
    setIsQuickCreateOpen(false);
  };

  // Clean 7-item Left Rail: 工作台 | 专注 | 日历 | 复盘 | 场景包 | (bottom: KuroCat | 设置)
  const navItems = [
    {
      id: 'bento',
      label: '工作台',
      icon: LayoutDashboard,
      active: true,
      onClick: () => {
        setActiveView('list');
        onSelectCategoryId('all');
      },
    },
    {
      id: 'focus',
      label: isFocusRunning ? `专注中 ${focusFormattedClock}` : '专注',
      icon: Timer,
      active: isFocusRunning,
      onClick: onOpenFocusStudio,
    },
    {
      id: 'calendar',
      label: '日历',
      icon: Calendar,
      active: false,
      onClick: onOpenCalendar,
    },
    {
      id: 'review',
      label: '复盘',
      icon: Sparkles,
      active: false,
      onClick: onOpenEveningReview,
    },
    {
      id: 'packs',
      label: '场景包',
      icon: Layers,
      active: false,
      onClick: onOpenRoutinePacks,
    },
  ];

  const nextPriorityTask = pendingTasks[0] || null;

  return (
    <div
      className="finesse-surface relative w-screen h-screen overflow-hidden flex flex-col lg:grid transition-colors duration-200"
      style={{
        gridTemplateColumns: isRightPanelOpen
          ? '88px minmax(0, 1fr) 292px'
          : '88px minmax(0, 1fr)',
      }}
    >
      {/* ====================================================================
          1. LEFT NAVIGATION RAIL (88px desktop — Clean 7-item Calm Rail)
         ==================================================================== */}
      <aside
        aria-label="主导航栏"
        style={{ backgroundColor: 'var(--rail)', color: 'var(--ink-on-dark)' }}
        className="shrink-0 flex lg:flex-col items-center justify-between px-3 py-2.5 lg:py-5 lg:px-0 border-b lg:border-b-0 lg:border-r border-white/10 z-20"
      >
        {/* Top brand mark */}
        <button
          type="button"
          onClick={() => {
            onSelectDate(todayStr);
            onSelectCategoryId('all');
            setActiveView('list');
          }}
          title="QuietDesk 工作台 · 回到今日"
          data-corner-shape="round"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--ink-on-accent)',
          }}
          className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-[15px] tracking-tight shrink-0 cursor-pointer transition-transform active:scale-95"
        >
          QD
        </button>

        {/* Center vertical navigation icons: 工作台 | 专注 | 日历 | 复盘 | 场景包 */}
        <nav className="flex lg:flex-col items-center gap-2 overflow-x-auto lg:overflow-visible max-w-[65vw] lg:max-w-none px-2 lg:px-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                title={item.label}
                aria-label={item.label}
                aria-current={item.active ? 'page' : undefined}
                data-corner-shape="round"
                style={
                  item.active
                    ? {
                        backgroundColor: 'var(--accent)',
                        color: 'var(--ink-on-accent)',
                      }
                    : { color: 'var(--muted-on-dark)' }
                }
                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer active:scale-95 ${
                  item.active ? 'shadow-md' : 'hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-[19px] h-[19px]" />
              </button>
            );
          })}
        </nav>

        {/* Bottom utility icons: KuroCat | Cmd+K | 设置 */}
        <div className="flex lg:flex-col items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleKuroCat}
            title={isKuroCatVisible ? '收起 KuroCat 桌宠' : '召唤 KuroCat 桌宠'}
            aria-label="KuroCat 桌宠"
            data-corner-shape="round"
            style={
              isKuroCatVisible
                ? {
                    backgroundColor: 'rgba(217, 107, 67, 0.22)',
                    color: 'var(--accent)',
                  }
                : { color: 'var(--muted-on-dark)' }
            }
            className="w-10 h-10 rounded-full flex items-center justify-center transition-colors hover:bg-white/10 cursor-pointer"
          >
            <Cat className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="全局命令面板 (Cmd+K)"
            aria-label="全局命令面板"
            data-corner-shape="round"
            style={{ color: 'var(--muted-on-dark)' }}
            className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Command className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="偏好设置"
            aria-label="偏好设置"
            data-corner-shape="round"
            style={{ color: 'var(--muted-on-dark)' }}
            className="w-10 h-10 rounded-full flex items-center justify-center transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Sliders className="w-[18px] h-[18px]" />
          </button>
        </div>
      </aside>

      {/* ====================================================================
          2. CENTER WORKSPACE (Header + Lightweight View Switcher + Bento Content)
         ==================================================================== */}
      <main
        className={`flex-1 min-w-0 h-full overflow-y-auto px-4 sm:px-6 lg:px-7 py-5 sm:py-6 ${
          isDarkTheme ? 'widget-scroll-dark' : 'widget-scroll'
        }`}
      >
        <div
          className="max-w-[1160px] mx-auto flex flex-col"
          style={{ gap: 'var(--gap)' }}
        >
          {/* HEADER: Clean Title + Lightweight View Switcher + Desktop Switch + Theme + Primary CTA */}
          <header className="flex flex-wrap items-center justify-between gap-4 pb-1">
            <div className="min-w-0">
              <div className="flex items-center gap-3.5 flex-wrap">
                <h1
                  className="text-[28px] sm:text-[32px] font-bold tracking-tight leading-none"
                  style={{ color: 'var(--ink)' }}
                >
                  今日工作台
                </h1>

                {/* Lightweight Task View Switcher: 清单 | 习惯打卡 | 四象限 */}
                <div
                  role="tablist"
                  aria-label="视图切换"
                  className="inline-flex items-center p-1 rounded-full"
                  style={{
                    backgroundColor: 'var(--card)',
                    border: 'var(--border)',
                  }}
                >
                  {(
                    [
                      { id: 'list', label: '清单', icon: ListTodo },
                      { id: 'habits', label: '习惯打卡', icon: Flame },
                      { id: 'matrix', label: '四象限', icon: Grid2x2 },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeView === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveView(tab.id)}
                        data-corner-shape="round"
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--rail)',
                                color: 'var(--ink-on-dark)',
                              }
                            : { color: 'var(--muted)' }
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quiet unboxed date stepper + metadata */}
              <div
                className="mt-2.5 flex items-center gap-2 text-[13px] font-medium"
                style={{ color: 'var(--muted)' }}
              >
                <button
                  type="button"
                  onClick={() => onSelectDate(addDaysStr(activeDateStr, -1))}
                  aria-label="前一天"
                  className="p-0.5 rounded-full hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono-tabular">
                  {formatHumanDate(activeDateStr, todayStr)}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectDate(addDaysStr(activeDateStr, 1))}
                  aria-label="后一天"
                  className="p-0.5 rounded-full hover:opacity-80 cursor-pointer"
                  style={{ color: 'var(--ink)' }}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                {activeDateStr !== todayStr && (
                  <button
                    type="button"
                    onClick={() => onSelectDate(todayStr)}
                    className="ml-1 underline underline-offset-2 text-[12px] cursor-pointer"
                    style={{ color: 'var(--ink)' }}
                  >
                    回到今日
                  </button>
                )}
                <span aria-hidden="true">·</span>
                <span>
                  {activeCategoryObj ? activeCategoryObj.name : '全部项目'}
                </span>
              </div>
            </div>

            {/* Right Header Controls: Classic Desktop Mode + Theme Switcher + Right Panel Toggle + Primary CTA */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onSwitchToDesktopMode}
                title="切换回经典桌面浮窗模式"
                data-corner-shape="round"
                style={{
                  backgroundColor: 'var(--card)',
                  color: 'var(--ink)',
                  border: 'var(--border)',
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 h-10 rounded-full text-[12.5px] font-semibold transition-opacity hover:opacity-85 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>桌面浮窗</span>
              </button>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDarkTheme ? '切换至浅色模式' : '切换至深色模式'}
                title={isDarkTheme ? '切换至浅色模式' : '切换至深色模式'}
                data-corner-shape="round"
                style={{
                  backgroundColor: 'var(--card)',
                  color: 'var(--ink)',
                  border: 'var(--border)',
                }}
                className="w-10 h-10 rounded-full inline-flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer shrink-0"
              >
                {isDarkTheme ? (
                  <Sun className="w-[17px] h-[17px]" />
                ) : (
                  <Moon className="w-[17px] h-[17px]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsRightPanelOpen((v) => !v)}
                aria-label={isRightPanelOpen ? '收起右侧项目面板' : '展开右侧项目面板'}
                title={isRightPanelOpen ? '收起右侧项目面板' : '展开右侧项目面板'}
                data-corner-shape="round"
                style={{
                  backgroundColor: 'var(--card)',
                  color: 'var(--ink)',
                  border: 'var(--border)',
                }}
                className="hidden lg:inline-flex w-10 h-10 rounded-full items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer shrink-0"
              >
                {isRightPanelOpen ? (
                  <PanelRightClose className="w-[17px] h-[17px]" />
                ) : (
                  <PanelRightOpen className="w-[17px] h-[17px]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsQuickCreateOpen(true)}
                data-corner-shape="round"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--ink-on-accent)',
                }}
                className="inline-flex items-center gap-1.5 px-4 h-10 rounded-full text-[13px] font-bold transition-transform hover:scale-[1.02] active:scale-95 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>新建任务</span>
              </button>
            </div>
          </header>

          {/* ================================================================
              VIEW 1: 清单 (Asymmetric Bento KPI Row + Capsule Analytics Deck)
             ================================================================ */}
          {activeView === 'list' && (
            <>
              <DayQueuePanel tasks={tasks} today={todayStr} activeDate={activeDateStr} dark={isDarkTheme} onToday={() => onSelectDate(todayStr)} onOpenTask={onOpenTaskDetail} />
              <div
                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.02fr] items-stretch"
                style={{ gap: 'var(--gap)' }}
              >
                {/* CARD 1: Neutral --card — Today's Task Completion + 9-Slot Capsule Meter */}
                <article className="finesse-card p-5 sm:p-6 flex flex-col justify-between min-h-[204px] transition-colors duration-200">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div
                        className="text-[12.5px] font-semibold"
                        style={{ color: 'var(--muted)' }}
                      >
                        当日任务达成
                      </div>
                      <div className="mt-2 flex items-baseline gap-1.5">
                        <AnimatedCounter
                          value={completedCount}
                          variant="calm"
                          className="text-[38px] font-bold leading-none tracking-tight"
                        />
                        <span
                          className="text-[15px] font-mono-tabular font-semibold"
                          style={{ color: 'var(--muted)' }}
                        >
                          / {totalScopedCount}
                        </span>
                      </div>
                    </div>

                    <CapsuleProgressRing
                      percent={completionPct}
                      size={48}
                      variant="calm"
                    />
                  </div>

                  <div className="mt-5 space-y-2.5">
                    <SegmentedCapsuleMeter
                      value={completedCount}
                      max={Math.max(1, totalScopedCount)}
                      slots={9}
                      variant="calm"
                      label="当日任务完成进度"
                      height={34}
                    />
                    <div
                      className="flex items-center justify-between text-[12px]"
                      style={{ color: 'var(--muted)' }}
                    >
                      <span>待推进 {pendingTasks.length} 项</span>
                      <span className="font-mono-tabular">
                        {Math.round(
                          (totalScopedCount > 0 ? completedCount / totalScopedCount : 0) * 9
                        )}
                        /9 格点亮
                      </span>
                    </div>
                  </div>
                </article>

                {/* CARD 2: Focal Hero --accent-soft — Unified Zen Focus */}
                <article className="finesse-card-accent p-5 sm:p-6 flex flex-col justify-between min-h-[204px]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div
                        className="text-[12.5px] font-semibold"
                        style={{ color: 'var(--accent)' }}
                      >
                        今日深度专注
                      </div>
                      <div className="mt-2 flex items-baseline gap-1.5">
                        <AnimatedCounter
                          value={focusMinutes}
                          suffix="m"
                          variant="onAccent"
                          className="text-[38px] font-bold leading-none tracking-tight"
                        />
                        <span
                          className="text-[14px] font-mono-tabular font-semibold"
                          style={{ color: 'var(--muted)' }}
                        >
                          / {focusGoalMin}m
                        </span>
                      </div>
                    </div>

                    <CapsuleProgressRing
                      percent={focusPct}
                      size={48}
                      variant="onAccent"
                    />
                  </div>

                  <div className="mt-5 space-y-2.5">
                    <SegmentedCapsuleMeter
                      value={focusMinutes}
                      max={focusGoalMin}
                      slots={9}
                      variant="onAccent"
                      label="今日深度专注进度"
                      height={34}
                    />
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span
                        className="font-medium truncate"
                        style={{ color: 'var(--muted)' }}
                      >
                        {isFocusRunning
                          ? `${focusFormattedClock} · ${focusTaskTitle || '专注中'}`
                          : `已完成 ${dailyFocusMetrics.sessions} 轮专注`}
                      </span>
                      <button
                        type="button"
                        onClick={
                          isFocusRunning ? onToggleFocusRunning : onOpenFocusStudio
                        }
                        data-corner-shape="round"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--ink-on-accent)',
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11.5px] font-bold cursor-pointer shrink-0 transition-transform active:scale-95"
                      >
                        {isFocusRunning ? (
                          <>
                            <Pause className="w-3 h-3" />
                            <span>暂停</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3" />
                            <span>进入专注</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>

                {/* CARD 3: High-Contrast Dark Espresso Summary / Next Action CTA Card */}
                <article className="finesse-card-dark p-5 sm:p-6 flex flex-col justify-between min-h-[204px] md:col-span-2 xl:col-span-1">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div
                        className="text-[12.5px] font-semibold"
                        style={{ color: 'var(--muted-on-dark)' }}
                      >
                        下一项优先行动
                      </div>
                      <div
                        className="mt-2 text-[18px] font-bold leading-snug line-clamp-2"
                        style={{ color: 'var(--ink-on-dark)' }}
                      >
                        {nextPriorityTask
                          ? nextPriorityTask.title
                          : '当前项目待办已全部清零'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onOpenFocusStudio}
                      title="打开 Zen 专注空间"
                      aria-label="打开 Zen 专注空间"
                      data-corner-shape="round"
                      className="w-9 h-9 rounded-full inline-flex items-center justify-center bg-white/10 hover:bg-white/18 transition-colors cursor-pointer shrink-0"
                      style={{ color: 'var(--accent)' }}
                    >
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-4 space-y-3">
                    <button
                      type="button"
                      onClick={() => setActiveView('habits')}
                      className="w-full text-left space-y-1.5 group cursor-pointer"
                    >
                      <div
                        className="flex items-center justify-between text-[11.5px]"
                        style={{ color: 'var(--muted-on-dark)' }}
                      >
                        <span className="group-hover:underline underline-offset-2">
                          每日必做习惯
                        </span>
                        <span
                          className="font-mono-tabular font-semibold"
                          style={{ color: 'var(--ink-on-dark)' }}
                        >
                          {habitsStats.done}/{habitsStats.total}
                        </span>
                      </div>
                      <SegmentedCapsuleMeter
                        value={habitsStats.done}
                        max={Math.max(1, habitsStats.total)}
                        slots={9}
                        variant="onDark"
                        label="每日习惯进度"
                        height={22}
                      />
                    </button>

                    <div className="flex items-center gap-2 pt-0.5">
                      {nextPriorityTask ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onStartFocusTask(nextPriorityTask)}
                            data-corner-shape="round"
                            style={{
                              backgroundColor: 'var(--accent)',
                              color: 'var(--ink-on-accent)',
                            }}
                            className="flex-1 py-2 px-3 rounded-full text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-transform hover:scale-[1.01] active:scale-95 cursor-pointer whitespace-nowrap"
                          >
                            <Timer className="w-3.5 h-3.5" />
                            <span>开始专注</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onStartTwoMinFocus(nextPriorityTask)}
                            data-corner-shape="round"
                            className="py-2 px-3 rounded-full text-[12px] font-semibold bg-white/10 hover:bg-white/16 transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                            style={{ color: 'var(--ink-on-dark)' }}
                          >
                            <Zap className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                            <span>2分钟起步</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsQuickCreateOpen(true)}
                          data-corner-shape="round"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--ink-on-accent)',
                          }}
                          className="flex-1 py-2 px-3.5 rounded-full text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-transform hover:scale-[1.01] active:scale-95 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[2.6]" />
                          <span>新建今日任务</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              </div>

              {/* BOTTOM ROW: FULL-WIDTH PRIMARY CAPSULE ANALYTICS DECK */}
              <CapsuleAnalyticsDeck
                tasks={tasks}
                categories={categories}
                todayStr={todayStr}
                activeDateStr={activeDateStr}
                selectedCategoryId={selectedCategoryId}
                onSelectCategoryId={onSelectCategoryId}
                timeRange={timeRange}
                onChangeTimeRange={setTimeRange}
              />
            </>
          )}

          {/* ================================================================
              VIEW 2: 习惯打卡 (Lightweight Everyday Must-Do Tracker)
             ================================================================ */}
          {activeView === 'habits' && (
            <section className="finesse-card p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2
                    className="text-[18px] font-bold tracking-tight"
                    style={{ color: 'var(--ink)' }}
                  >
                    每日必做习惯打卡
                  </h2>
                  <p
                    className="text-[12.5px] mt-0.5"
                    style={{ color: 'var(--muted)' }}
                  >
                    今日已完成 {habitsStats.done} / {habitsStats.total} 项 · 展示近 7 日连续打卡轨迹
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onOpenSettings}
                  data-corner-shape="round"
                  style={{
                    backgroundColor: 'var(--surface)',
                    color: 'var(--ink)',
                    border: 'var(--border)',
                  }}
                  className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer hover:opacity-85 transition-opacity"
                >
                  管理每日必做规则
                </button>
              </div>

              <SegmentedCapsuleMeter
                value={habitsStats.done}
                max={Math.max(1, habitsStats.total)}
                slots={9}
                variant="calm"
                label="习惯完成度"
                height={28}
              />

              {enabledHabits.length === 0 ? (
                <div
                  className="py-12 text-center space-y-2"
                  style={{ color: 'var(--muted)' }}
                >
                  <p className="text-[13px]">还没有开启的每日必做习惯</p>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    data-corner-shape="round"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--ink-on-accent)',
                    }}
                    className="px-4 py-1.5 rounded-full text-[12.5px] font-bold cursor-pointer"
                  >
                    去添加第一条习惯
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {enabledHabits.map((rule) => {
                    const doneToday = isHabitDoneOn(rule.id, activeDateStr);
                    const weekDoneCount = last7Days.filter((d) =>
                      isHabitDoneOn(rule.id, d)
                    ).length;
                    const cat = categories.find((c) => c.id === rule.categoryId);

                    return (
                      <div
                        key={rule.id}
                        style={{
                          backgroundColor: 'var(--card-elevated)',
                          border: doneToday
                            ? '1.5px solid var(--calm)'
                            : 'var(--border)',
                          borderRadius: 'var(--r-inner)',
                        }}
                        className="p-4 flex flex-col justify-between gap-3 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className="text-[14px] font-bold truncate"
                                style={{ color: 'var(--ink)' }}
                              >
                                {rule.title}
                              </span>
                              {cat && (
                                <span
                                  className="text-[10.5px] px-2 py-0.5 rounded-full font-medium shrink-0"
                                  style={{
                                    backgroundColor: 'var(--track-bg)',
                                    color: 'var(--muted)',
                                  }}
                                >
                                  {cat.name}
                                </span>
                              )}
                            </div>
                            <div
                              className="text-[11.5px] mt-1 font-mono-tabular"
                              style={{ color: 'var(--muted)' }}
                            >
                              近 7 天完成 {weekDoneCount}/7 次
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onToggleHabitForDate(rule.id, activeDateStr)
                            }
                            data-corner-shape="round"
                            style={
                              doneToday
                                ? {
                                    backgroundColor: 'var(--calm)',
                                    color: '#FFFFFF',
                                  }
                                : {
                                    backgroundColor: 'var(--surface)',
                                    color: 'var(--ink)',
                                    border: 'var(--border)',
                                  }
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-bold cursor-pointer shrink-0 transition-transform active:scale-95"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{doneToday ? '已打卡' : '打卡'}</span>
                          </button>
                        </div>

                        {/* 7-day capsule dots */}
                        <div className="flex items-center justify-between gap-1.5 pt-1">
                          {last7Days.map((d) => {
                            const ok = isHabitDoneOn(rule.id, d);
                            const isSelectedDay = d === activeDateStr;
                            const dayNum = Number(d.slice(8, 10));
                            return (
                              <button
                                key={d}
                                type="button"
                                onClick={() => onToggleHabitForDate(rule.id, d)}
                                title={`${d} · ${ok ? '已完成' : '未完成'}`}
                                className="flex-1 flex flex-col items-center gap-1 cursor-pointer group"
                              >
                                <span
                                  className="w-full h-2.5 rounded-full transition-all"
                                  style={{
                                    backgroundColor: ok
                                      ? 'var(--calm)'
                                      : 'var(--track-bg)',
                                    outline: isSelectedDay
                                      ? '1.5px solid var(--ink)'
                                      : 'none',
                                    outlineOffset: '1px',
                                  }}
                                />
                                <span
                                  className="text-[10px] font-mono-tabular"
                                  style={{
                                    color: isSelectedDay
                                      ? 'var(--ink)'
                                      : 'var(--muted)',
                                    fontWeight: isSelectedDay ? 700 : 500,
                                  }}
                                >
                                  {dayNum}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ================================================================
              VIEW 3: 四象限 (Lightweight Eisenhower Matrix)
             ================================================================ */}
          {activeView === 'matrix' && (
            <section
              className="grid grid-cols-1 md:grid-cols-2"
              style={{ gap: 'var(--gap)' }}
            >
              {matrixBuckets.map((bucket) => (
                <div
                  key={bucket.id}
                  className="finesse-card p-5 flex flex-col min-h-[248px]"
                >
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: bucket.accent }}
                      />
                      <h2
                        className="text-[14.5px] font-bold tracking-tight truncate"
                        style={{ color: 'var(--ink)' }}
                      >
                        {bucket.title}
                      </h2>
                      <span
                        className="text-[11.5px] truncate hidden sm:inline"
                        style={{ color: 'var(--muted)' }}
                      >
                        · {bucket.subtitle}
                      </span>
                    </div>
                    <span
                      className="text-[11.5px] font-mono-tabular font-bold px-2 py-0.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: 'var(--track-bg)',
                        color: 'var(--ink)',
                      }}
                    >
                      {bucket.items.length}
                    </span>
                  </div>

                  {bucket.items.length === 0 ? (
                    <div
                      className="flex-1 flex items-center justify-center text-[12px]"
                      style={{ color: 'var(--muted)' }}
                    >
                      该象限暂无任务
                    </div>
                  ) : (
                    <div className="space-y-2 flex-1 overflow-y-auto pr-0.5">
                      {bucket.items.map((task) => {
                        const isDone = task.status === 'completed';
                        return (
                          <div
                            key={task.id}
                            style={{
                              backgroundColor: isDone
                                ? 'transparent'
                                : 'var(--card-elevated)',
                              border: isDone
                                ? '1px dashed var(--dashed-stroke)'
                                : 'var(--border)',
                              borderRadius: '14px',
                            }}
                            className="px-3 py-2.5 flex items-center gap-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => onToggleTaskComplete(task.id)}
                              aria-label={isDone ? '取消完成' : '标记完成'}
                              data-corner-shape="round"
                              style={
                                isDone
                                  ? {
                                      backgroundColor: 'var(--calm)',
                                      color: '#FFFFFF',
                                    }
                                  : {
                                      border: '1.5px solid var(--dashed-stroke)',
                                    }
                              }
                              className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              {isDone && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </button>

                            <button
                              type="button"
                              onClick={() => onOpenTaskDetail(task.id)}
                              className="flex-1 min-w-0 text-left cursor-pointer"
                            >
                              <div
                                className={`text-[13px] truncate ${
                                  isDone ? 'line-through opacity-55' : 'font-medium'
                                }`}
                                style={{ color: 'var(--ink)' }}
                              >
                                {task.title}
                              </div>
                              {task.startTime && (
                                <div
                                  className="text-[11px] font-mono-tabular mt-0.5"
                                  style={{ color: 'var(--muted)' }}
                                >
                                  {task.startTime}
                                </div>
                              )}
                            </button>

                            {!isDone && (
                              <button
                                type="button"
                                onClick={() => onStartFocusTask(task)}
                                title="开始专注此任务"
                                data-corner-shape="round"
                                style={{
                                  backgroundColor: 'var(--track-bg)',
                                  color: 'var(--ink)',
                                }}
                                className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:opacity-80 cursor-pointer shrink-0"
                              >
                                <Play className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}
        </div>
      </main>

      {/* ====================================================================
          3. RIGHT AUXILIARY PANEL (292px desktop, collapsible)
             Stacked Interactive Project Cards + Live Shared-State Task Queue
         ==================================================================== */}
      {isRightPanelOpen && (
        <aside
          aria-label="项目筛选与任务队列"
          className={`hidden lg:flex flex-col h-full overflow-y-auto px-4 py-5 border-l transition-colors duration-200 ${
            isDarkTheme ? 'widget-scroll-dark' : 'widget-scroll'
          }`}
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border-color)',
            gap: 'var(--gap)',
          }}
        >
          {/* Stacked Interactive Category / Project Cards */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2
                className="text-[13px] font-bold tracking-tight"
                style={{ color: 'var(--ink)' }}
              >
                项目视图联动
              </h2>
              <span
                className="text-[11.5px] font-mono-tabular"
                style={{ color: 'var(--muted)' }}
              >
                {categories.length} 类
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {/* All Projects Card */}
              <button
                type="button"
                onClick={() => onSelectCategoryId('all')}
                style={
                  selectedCategoryId === 'all'
                    ? {
                        backgroundColor: 'var(--rail)',
                        color: 'var(--ink-on-dark)',
                        borderRadius: 'var(--r-inner)',
                      }
                    : {
                        backgroundColor: 'var(--card)',
                        color: 'var(--ink)',
                        border: 'var(--border)',
                        borderRadius: 'var(--r-inner)',
                      }
                }
                className="w-full px-3.5 py-3 text-left flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer active:scale-[0.99]"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-bold truncate">全部项目</div>
                  <div
                    className="text-[11.5px] font-mono-tabular mt-0.5"
                    style={{
                      color:
                        selectedCategoryId === 'all'
                          ? 'var(--muted-on-dark)'
                          : 'var(--muted)',
                    }}
                  >
                    已完成 {dayTasksAll.filter((t) => t.status === 'completed').length}/
                    {dayTasksAll.length}
                  </div>
                </div>
                <span
                  data-corner-shape="round"
                  style={
                    selectedCategoryId === 'all'
                      ? {
                          backgroundColor: 'var(--accent)',
                          color: 'var(--ink-on-accent)',
                        }
                      : {
                          backgroundColor: 'var(--track-bg)',
                          color: 'var(--ink)',
                        }
                  }
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold font-mono-tabular shrink-0"
                >
                  {dayTasksAll.length > 0
                    ? Math.round(
                        (dayTasksAll.filter((t) => t.status === 'completed').length /
                          dayTasksAll.length) *
                          100
                      )
                    : 0}
                  %
                </span>
              </button>

              {/* Stacked Category Cards */}
              {categoryCards.map(({ category, total, done, pct }) => {
                const isSelected = selectedCategoryId === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() =>
                      onSelectCategoryId(isSelected ? 'all' : category.id)
                    }
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--accent)',
                            color: 'var(--ink-on-accent)',
                            border: '1px solid rgba(28, 25, 23, 0.14)',
                            borderRadius: 'var(--r-inner)',
                          }
                        : {
                            backgroundColor: 'var(--card)',
                            color: 'var(--ink)',
                            border: 'var(--border)',
                            borderRadius: 'var(--r-inner)',
                          }
                    }
                    className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-all duration-150 cursor-pointer active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: isSelected
                            ? 'rgba(255, 253, 249, 0.22)'
                            : 'var(--track-bg)',
                          color: isSelected
                            ? 'var(--ink-on-accent)'
                            : category.color || 'var(--ink)',
                        }}
                      >
                        <CategoryIcon
                          icon={category.icon}
                          className="w-3.5 h-3.5"
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-semibold truncate">
                          {category.name}
                        </div>
                        <div
                          className="text-[11px] font-mono-tabular"
                          style={{
                            color: isSelected
                              ? 'rgba(255, 253, 249, 0.78)'
                              : 'var(--muted)',
                          }}
                        >
                          {done}/{total} 项
                        </div>
                      </div>
                    </div>

                    <span
                      className="text-[11.5px] font-mono-tabular font-bold shrink-0"
                      style={{
                        color: isSelected
                          ? 'var(--ink-on-accent)'
                          : 'var(--muted)',
                      }}
                    >
                      {pct}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Inline Task Queue */}
          <div className="finesse-card p-4 flex-1 flex flex-col min-h-[220px]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3
                className="text-[13px] font-bold tracking-tight truncate"
                style={{ color: 'var(--ink)' }}
              >
                {activeCategoryObj ? `${activeCategoryObj.name} · 清单` : '今日待办清单'}
              </h3>
              <button
                type="button"
                onClick={() => setIsQuickCreateOpen(true)}
                aria-label="添加任务"
                data-corner-shape="round"
                style={{
                  backgroundColor: 'var(--track-bg)',
                  color: 'var(--ink)',
                }}
                className="w-7 h-7 rounded-full inline-flex items-center justify-center hover:opacity-80 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {scopedDayTasks.length === 0 ? (
              <div
                className="flex-1 flex flex-col items-center justify-center text-center py-6 gap-2"
                style={{ color: 'var(--muted)' }}
              >
                <p className="text-[12.5px]">该视图下暂无任务</p>
                <button
                  type="button"
                  onClick={() => setIsQuickCreateOpen(true)}
                  data-corner-shape="round"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--ink-on-accent)',
                  }}
                  className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer"
                >
                  添加第一项
                </button>
              </div>
            ) : (
              <div className="space-y-1.5 overflow-y-auto flex-1 pr-0.5">
                {[...pendingTasks, ...completedTasks].map((task) => {
                  const isDone = task.status === 'completed';
                  return (
                    <div
                      key={task.id}
                      style={{
                        backgroundColor: isDone
                          ? 'transparent'
                          : 'var(--card-elevated)',
                        border: isDone
                          ? '1px dashed var(--dashed-stroke)'
                          : 'var(--border)',
                        borderRadius: '14px',
                      }}
                      className="px-2.5 py-2 flex items-start gap-2 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTaskComplete(task.id)}
                        aria-label={isDone ? '取消完成' : '标记完成'}
                        data-corner-shape="round"
                        style={
                          isDone
                            ? {
                                backgroundColor: 'var(--calm)',
                                color: '#FFFFFF',
                              }
                            : {
                                border: '1.5px solid var(--dashed-stroke)',
                              }
                        }
                        className="mt-0.5 w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-90"
                      >
                        {isDone && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenTaskDetail(task.id)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div
                          className={`text-[12.5px] leading-snug break-words ${
                            isDone ? 'line-through opacity-55' : 'font-medium'
                          }`}
                          style={{ color: 'var(--ink)' }}
                        >
                          {task.title}
                        </div>
                        {(task.startTime || task.isPriority) && (
                          <div
                            className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono-tabular"
                            style={{ color: 'var(--muted)' }}
                          >
                            {task.isPriority && (
                              <Star className="w-3 h-3 fill-current" />
                            )}
                            {task.startTime && <span>{task.startTime}</span>}
                          </div>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* ====================================================================
          PRIMARY ACTION MODAL: QUICK CREATE
         ==================================================================== */}
      {isQuickCreateOpen && (
        <div
          ref={quickDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="新建任务"
          onClick={() => setIsQuickCreateOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="finesse-card-elevated w-full max-w-md p-6 shadow-2xl animate-scaleIn"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2
                  className="text-[18px] font-bold tracking-tight"
                  style={{ color: 'var(--ink)' }}
                >
                  新建任务
                </h2>
                <p
                  className="text-[12.5px] mt-0.5"
                  style={{ color: 'var(--muted)' }}
                >
                  支持自然语言，如「明天 14:00 评审设计稿 #重点 !」
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickCreateOpen(false)}
                aria-label="关闭弹窗"
                data-corner-shape="round"
                style={{
                  backgroundColor: 'var(--track-bg)',
                  color: 'var(--ink)',
                }}
                className="w-8 h-8 rounded-full inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitQuickCreate} className="space-y-4">
              <div>
                <input
                  ref={quickInputRef}
                  aria-label="任务内容"
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="输入任务内容..."
                  style={{
                    backgroundColor: 'var(--card)',
                    color: 'var(--ink)',
                    border: 'var(--border)',
                    borderRadius: 'var(--r-inner)',
                  }}
                  className="w-full px-4 py-3 text-[14px] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {categories.map((cat) => {
                    const active = quickCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setQuickCategoryId(cat.id)}
                        data-corner-shape="round"
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--accent)',
                                color: 'var(--ink-on-accent)',
                              }
                            : {
                                backgroundColor: 'var(--card)',
                                color: 'var(--muted)',
                                border: 'var(--border)',
                              }
                        }
                        className="px-3 py-1 rounded-full text-[12px] font-semibold transition-colors cursor-pointer"
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setQuickPriority((p) => !p)}
                  data-corner-shape="round"
                  style={
                    quickPriority
                      ? {
                          backgroundColor: 'var(--rail)',
                          color: 'var(--ink-on-dark)',
                        }
                      : {
                          backgroundColor: 'var(--card)',
                          color: 'var(--muted)',
                          border: 'var(--border)',
                        }
                  }
                  className="px-3 py-1 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Star className="w-3 h-3" />
                  <span>重点</span>
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsQuickCreateOpen(false)}
                  data-corner-shape="round"
                  style={{
                    backgroundColor: 'var(--card)',
                    color: 'var(--ink)',
                  }}
                  className="px-4 py-2 rounded-full text-[13px] font-semibold cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={!quickTitle.trim()}
                  data-corner-shape="round"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--ink-on-accent)',
                  }}
                  className="px-5 py-2 rounded-full text-[13px] font-bold disabled:opacity-40 cursor-pointer"
                >
                  创建任务
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
