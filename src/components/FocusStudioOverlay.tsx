import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  CloudRain,
  Coffee,
  Flame,
  Headphones,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
  Trees,
  Volume2,
  Wind,
  X,
} from 'lucide-react';
import {
  AMBIENT_SOUND_OPTIONS,
  AmbientSoundType,
  Category,
  Task,
  WidgetSettings,
  resolveCategoryColor,
} from '../types';
import { BuoyMascotAvatar } from './BuoyMascot';
import { playSubtaskCheckSound, setAmbientAudioVolume } from '../sound';

export interface DailyFocusMetrics {
  date: string;
  sessions: number;
  minutes: number;
}

interface FocusStudioOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkGlass: boolean;
  settings: WidgetSettings;
  todayStr: string;
  activeDateStr: string;
  tasks: Task[];
  categories: Category[];
  focusTaskId: string | null;
  focusRemainingSec: number;
  focusDurationSec: number;
  isFocusRunning: boolean;
  focusFinished: boolean;
  dailyFocusMetrics: DailyFocusMetrics;
  onSelectFocusTask: (taskId: string | null) => void;
  onSetFocusDurationSec: (seconds: number, autoStart?: boolean) => void;
  onToggleFocusRunning: () => void;
  onResetFocus: () => void;
  onExtendFocusFiveMin: () => void;
  onToggleTaskComplete: (taskId: string) => void;
  onCaptureDistraction: (title: string, categoryId: string) => void;
  onUpdateAmbientSound: (sound: AmbientSoundType) => void;
  onUpdateAmbientVolume: (vol: number) => void;
  onOpenMascotCustomize: () => void;
  onTriggerCelebration: () => void;
  onUpdateTask?: (taskId: string, updates: Partial<Task>) => void;
}

const DURATION_PRESETS: Array<{
  label: string;
  minutes: number;
  kind: 'focus' | 'break';
}> = [
  { label: '15m 冲刺', minutes: 15, kind: 'focus' },
  { label: '25m 番茄', minutes: 25, kind: 'focus' },
  { label: '45m 深度', minutes: 45, kind: 'focus' },
  { label: '60m 心流', minutes: 60, kind: 'focus' },
  { label: '5m 小憩', minutes: 5, kind: 'break' },
];

const RAIN_STREAKS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  leftPct: ((i * 19 + 7) % 94) + 3,
  durationSec: 1.5 + ((i * 7) % 9) * 0.16,
  delaySec: ((i * 11) % 13) * 0.18,
  heightPx: 38 + ((i * 13) % 36),
}));

function formatClockMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const FocusStudioOverlay: React.FC<FocusStudioOverlayProps> = ({
  isOpen,
  onClose,
  isDarkGlass,
  settings,
  activeDateStr,
  tasks,
  categories,
  focusTaskId,
  focusRemainingSec,
  focusDurationSec,
  isFocusRunning,
  focusFinished,
  dailyFocusMetrics,
  onSelectFocusTask,
  onSetFocusDurationSec,
  onToggleFocusRunning,
  onResetFocus,
  onExtendFocusFiveMin,
  onToggleTaskComplete,
  onCaptureDistraction,
  onUpdateAmbientSound,
  onUpdateAmbientVolume,
  onOpenMascotCustomize,
  onTriggerCelebration,
  onUpdateTask,
}) => {
  const [thoughtInput, setThoughtInput] = useState('');
  const [capturedList, setCapturedList] = useState<string[]>([]);
  const [companionNote, setCompanionNote] = useState<string | null>(null);
  const [customMinInput, setCustomMinInput] = useState<string>('');
  const [subtaskInput, setSubtaskInput] = useState<string>('');
  const [breathingActive, setBreathingActive] = useState<boolean>(false);
  const [breathTickSec, setBreathTickSec] = useState<number>(0);
  const thoughtInputRef = useRef<HTMLInputElement>(null);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const activeDatePendingTasks = useMemo(() => {
    return tasks
      .filter(
        (t) =>
          t.plannedDate === activeDateStr &&
          !t.isArchived &&
          (t.status === 'todo' || t.status === 'pending')
      )
      .sort((a, b) => {
        if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
        return (a.order ?? 0) - (b.order ?? 0);
      });
  }, [tasks, activeDateStr]);

  const completedTodayCount = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.plannedDate === activeDateStr &&
          !t.isArchived &&
          t.status === 'completed'
      ).length,
    [tasks, activeDateStr]
  );

  const currentTask = useMemo(() => {
    if (focusTaskId) {
      const found = tasks.find((t) => t.id === focusTaskId);
      if (found) return found;
    }
    return activeDatePendingTasks[0] || null;
  }, [focusTaskId, tasks, activeDatePendingTasks]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (
        e.key === ' ' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        onToggleFocusRunning();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, onToggleFocusRunning]);

  useEffect(() => {
    if (!isOpen) {
      setCapturedList([]);
      setCompanionNote(null);
      setBreathingActive(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !breathingActive) {
      setBreathTickSec(0);
      return;
    }
    const timer = window.setInterval(() => {
      setBreathTickSec((prev) => (prev + 1) % 19);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, breathingActive]);

  if (!isOpen) return null;

  const totalSec = Math.max(60, focusDurationSec);
  const progressRatio = Math.min(1, Math.max(0, 1 - focusRemainingSec / totalSec));
  const dialRadius = 112;
  const dialCircumference = 2 * Math.PI * dialRadius;
  const strokeDashoffset = dialCircumference * (1 - progressRatio);
  const activeAmbient = settings.ambientSound ?? 'off';
  const isBreakMode = totalSec <= 5 * 60;

  const isMascotCustom = (settings.buoyAvatarMode ?? 'default') !== 'default';
  const mascotHint = (() => {
    if (companionNote) return companionNote;
    if (focusFinished) return '本轮专注已达成！喝口水休息一下吧';
    if (isBreakMode && isFocusRunning) return '小憩充能中，放松肩膀与眼睛';
    if (isFocusRunning) {
      return currentTask
        ? `陪你专注「${currentTask.title.slice(0, 14)}${
            currentTask.title.length > 14 ? '…' : ''
          }」`
        : '心流开启中，屏蔽一切杂念';
    }
    if (activeDatePendingTasks.length === 0) return '今日任务已清零，开启自由心流';
    return '选好时长与环境音，点击开始计时';
  })();

  const handleCaptureSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = thoughtInput.trim();
    if (!clean) return;
    const defaultCat =
      currentTask?.categoryId ||
      categories[1]?.id ||
      categories[0]?.id ||
      'cat-life';
    onCaptureDistraction(clean, defaultCat);
    setCapturedList((prev) => [clean, ...prev].slice(0, 4));
    setThoughtInput('');
    setCompanionNote('已收入今日待办，继续保持专注');
    window.setTimeout(() => setCompanionNote(null), 2400);
  };

  const handleCompleteCurrent = () => {
    if (!currentTask) return;
    const currentIdx = activeDatePendingTasks.findIndex(
      (t) => t.id === currentTask.id
    );
    const nextCandidate =
      activeDatePendingTasks.find(
        (t, idx) => t.id !== currentTask.id && idx >= currentIdx
      ) || activeDatePendingTasks.find((t) => t.id !== currentTask.id);

    onToggleTaskComplete(currentTask.id);
    onTriggerCelebration();
    setCompanionNote('漂亮！完成一件大事 ✨');
    window.setTimeout(() => setCompanionNote(null), 2600);

    if (nextCandidate) {
      onSelectFocusTask(nextCandidate.id);
    } else {
      onSelectFocusTask(null);
    }
  };

  const handleApplyCustomMinutes = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Math.round(Number(customMinInput));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 180) return;
    onSetFocusDurationSec(parsed * 60, false);
    setCustomMinInput('');
    setCompanionNote(`已设定自定义时长 ${parsed} 分钟`);
    window.setTimeout(() => setCompanionNote(null), 2000);
  };

  const handleAddSubtaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentTask || !onUpdateTask) return;
    const trimmed = subtaskInput.trim();
    if (!trimmed) return;
    const nextSubs = [
      ...(currentTask.subtasks || []),
      {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: trimmed,
        done: false,
      },
    ];
    onUpdateTask(currentTask.id, { subtasks: nextSubs });
    setSubtaskInput('');
  };

  const breathPhase = (() => {
    if (breathTickSec < 4) {
      return {
        label: '鼻吸气',
        remain: 4 - breathTickSec,
        hint: '腹部轻柔鼓起，充盈氧气',
      };
    }
    if (breathTickSec < 11) {
      return {
        label: '屏息保持',
        remain: 11 - breathTickSec,
        hint: '放松双肩与下颌，平稳心率',
      };
    }
    return {
      label: '缓慢呼气',
      remain: 19 - breathTickSec,
      hint: '唇齿轻吐，释放紧绷杂念',
    };
  })();

  // Surface tokens aligned with progressive charcoal elevation (never pure black)
  const backdropBg = isDarkGlass
    ? 'qd-dark-theme bg-[#1F232B] text-stone-100'
    : 'bg-[#F4F3EF] text-stone-900';
  const panelSurface = isDarkGlass
    ? 'bg-[#262B35] border-white/12'
    : 'bg-white border-stone-200/90';
  const hairline = isDarkGlass ? 'border-white/10' : 'border-stone-200/80';
  const mutedText = isDarkGlass ? 'text-stone-300' : 'text-stone-500';
  const headingText = isDarkGlass ? 'text-stone-50' : 'text-stone-900';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Zen Focus Studio"
      onMouseDown={(e) => e.stopPropagation()}
      className={`fixed inset-0 z-50 flex flex-col overflow-hidden animate-fadeIn ${backdropBg}`}
    >
      {/* 仅雨声模式保留极克制的细雨线条，去掉装饰性光晕色团 */}
      {activeAmbient === 'rain' && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden opacity-35">
          {RAIN_STREAKS.map((r) => (
            <span
              key={r.id}
              style={{
                left: `${r.leftPct}%`,
                height: `${r.heightPx}px`,
                animationDuration: `${r.durationSec}s`,
                animationDelay: `${r.delaySec}s`,
              }}
              className={`qd-rain-streak absolute top-0 w-[1px] rounded-full ${
                isDarkGlass
                  ? 'bg-gradient-to-b from-transparent via-stone-300/30 to-transparent'
                  : 'bg-gradient-to-b from-transparent via-stone-500/20 to-transparent'
              }`}
            />
          ))}
        </div>
      )}

      {/* 顶部极简导航条（标题 · 今日专注量化指标 · 关闭） */}
      <header
        className={`relative z-10 px-6 py-4 border-b flex items-center justify-between gap-4 shrink-0 ${hairline}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className={`text-[20px] font-semibold tracking-tight whitespace-nowrap ${headingText}`}>
            Zen Focus Studio
          </span>
          <span className={`text-[12px] hidden sm:inline ${mutedText}`}>
            沉浸专注与杂念捕捉空间
          </span>
        </div>

        <div className="flex items-center gap-5">
          <div className={`hidden md:flex items-center gap-4 text-[12px] ${mutedText}`}>
            <span>
              今日专注{' '}
              <strong className={`font-mono-tabular ${headingText}`}>
                {dailyFocusMetrics.sessions}
              </strong>{' '}
              轮
            </span>
            <span aria-hidden="true">·</span>
            <span>
              累计时长{' '}
              <strong className={`font-mono-tabular ${headingText}`}>
                {dailyFocusMetrics.minutes}
              </strong>{' '}
              分钟
            </span>
            <span aria-hidden="true">·</span>
            <span>
              今日完成{' '}
              <strong className={`font-mono-tabular ${isDarkGlass ? 'text-[#5EEAD4]' : 'text-[#0F766E]'}`}>
                {completedTodayCount}
              </strong>{' '}
              / <span className="font-mono-tabular">{completedTodayCount + activeDatePendingTasks.length}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="退出专注空间 (Esc)"
            className={`px-3 py-1.5 rounded-xl border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              isDarkGlass
                ? 'border-white/14 bg-white/[0.06] hover:bg-white/[0.12] text-stone-200'
                : 'border-stone-300 bg-white hover:bg-stone-100 text-stone-700'
            }`}
          >
            <X className="w-3.5 h-3.5" />
            <span>退出空间</span>
          </button>
        </div>
      </header>

      {/* 主体两栏工作区：左侧硬件感计时表盘与声景控制 · 右侧伴随宠物、当前任务、杂念暂存与队列 */}
      <main className="relative z-10 flex-1 overflow-y-auto px-6 py-6">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* 左侧：核心仪表盘区域 (7 cols) */}
          <section
            className={`lg:col-span-7 rounded-3xl border p-6 sm:p-8 flex flex-col items-center justify-between gap-6 ${panelSurface}`}
          >
            {/* 时长档位切换 + 自定义分钟 */}
            <div className="flex items-center gap-2 flex-wrap justify-center">
              <div
                className={`inline-flex items-center gap-1 p-1 rounded-xl border flex-wrap justify-center ${
                  isDarkGlass
                    ? 'bg-[#2D3340] border-white/12'
                    : 'bg-stone-100/90 border-stone-200/80'
                }`}
              >
                {DURATION_PRESETS.map((preset) => {
                  const targetSec = preset.minutes * 60;
                  const isSelected = totalSec === targetSec;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onSetFocusDurationSec(targetSec, false)}
                      className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                        isSelected
                          ? isDarkGlass
                            ? 'bg-white/18 text-white font-semibold'
                            : 'bg-stone-900 text-white'
                          : isDarkGlass
                          ? 'text-stone-300 hover:text-white'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={handleApplyCustomMinutes}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl border ${
                  isDarkGlass
                    ? 'bg-[#2D3340] border-white/12'
                    : 'bg-stone-100/90 border-stone-200/80'
                }`}
              >
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMinInput}
                  onChange={(e) => setCustomMinInput(e.target.value)}
                  placeholder="自定义m"
                  aria-label="自定义专注分钟数 (1-180)"
                  className={`w-16 px-1.5 py-0.5 text-[12px] font-mono-tabular bg-transparent outline-none ${
                    isDarkGlass
                      ? 'text-stone-100 placeholder:text-stone-400'
                      : 'text-stone-900 placeholder:text-stone-400'
                  }`}
                />
                <button
                  type="submit"
                  disabled={!customMinInput.trim()}
                  className={`px-2 py-0.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                    isDarkGlass
                      ? 'bg-white/10 hover:bg-white/20 text-stone-200'
                      : 'bg-white hover:bg-stone-50 text-stone-800 border border-stone-200/80'
                  }`}
                >
                  设定
                </button>
              </form>
            </div>

            {/* 精密轨道环形计时器 (Hardware Instrument Chrono Dial — 去除多余模糊光晕) */}
            <div className="relative flex items-center justify-center my-1">
              <svg
                width="268"
                height="268"
                viewBox="0 0 268 268"
                className="relative z-10 -rotate-90"
              >
                {/* 外圈 60 刻度 */}
                {Array.from({ length: 60 }, (_, idx) => {
                  const angleRad = (idx * 6 * Math.PI) / 180;
                  const isMajor = idx % 5 === 0;
                  const rOuter = 128;
                  const rInner = isMajor ? 121 : 124;
                  const x1 = 134 + Math.cos(angleRad) * rInner;
                  const y1 = 134 + Math.sin(angleRad) * rInner;
                  const x2 = 134 + Math.cos(angleRad) * rOuter;
                  const y2 = 134 + Math.sin(angleRad) * rOuter;
                  return (
                    <line
                      key={idx}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={
                        isDarkGlass
                          ? isMajor
                            ? 'rgba(255,255,255,0.28)'
                            : 'rgba(255,255,255,0.10)'
                          : isMajor
                          ? 'rgba(28,25,23,0.26)'
                          : 'rgba(28,25,23,0.10)'
                      }
                      strokeWidth={isMajor ? 1.6 : 1}
                      strokeLinecap="round"
                    />
                  );
                })}

                {/* 轨道底环 */}
                <circle
                  cx="134"
                  cy="134"
                  r={dialRadius}
                  fill="none"
                  stroke={
                    isDarkGlass ? 'rgba(255,255,255,0.08)' : 'rgba(28,25,23,0.08)'
                  }
                  strokeWidth="7"
                />

                {/* 进度弧线（单一强调色：深青绿） */}
                <circle
                  cx="134"
                  cy="134"
                  r={dialRadius}
                  fill="none"
                  stroke={isDarkGlass ? '#2DD4BF' : '#0F766E'}
                  strokeWidth="7"
                  strokeDasharray={dialCircumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  className="transition-[stroke-dashoffset] duration-500 ease-out"
                />
              </svg>

              {/* 表盘中心数字读数 */}
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-6">
                <span className={`text-[12px] font-medium ${mutedText}`}>
                  {focusFinished
                    ? '本轮完成'
                    : isBreakMode
                    ? '短暂休息'
                    : isFocusRunning
                    ? '专注计时中'
                    : '准备就绪'}
                </span>
                <div
                  className={`mt-1 text-[48px] leading-none font-mono-tabular font-semibold tracking-tight ${headingText}`}
                >
                  {formatClockMMSS(focusRemainingSec)}
                </div>
                <span className={`mt-2 text-[12px] ${mutedText}`}>
                  空格暂停 · <span className="font-mono-tabular">{Math.round(progressRatio * 100)}%</span>
                </span>
              </div>
            </div>

            {/* 主控制按键区：唯一强调色用于主 CTA */}
            <div className="flex items-center gap-2.5 flex-wrap justify-center">
              <button
                type="button"
                onClick={onToggleFocusRunning}
                className={`px-6 py-2.5 rounded-2xl text-[14px] font-semibold inline-flex items-center gap-2 transition-all cursor-pointer active:scale-95 ${
                  isDarkGlass
                    ? 'bg-[#14B8A6] hover:bg-[#2DD4BF] text-stone-950'
                    : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                }`}
              >
                {isFocusRunning ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>暂停专注</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>{focusFinished ? '再来一轮' : '开始专注'}</span>
                  </>
                )}
              </button>

              {currentTask && currentTask.status !== 'completed' && (
                <button
                  type="button"
                  onClick={handleCompleteCurrent}
                  className={`px-4 py-2.5 rounded-2xl border text-[14px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isDarkGlass
                      ? 'border-white/15 bg-white/[0.06] hover:bg-white/[0.12] text-stone-100'
                      : 'border-stone-300 bg-white hover:bg-stone-100 text-stone-800'
                  }`}
                >
                  <Check className="w-4 h-4 stroke-[2.4]" />
                  <span>完成当前任务</span>
                </button>
              )}

              <button
                type="button"
                onClick={onExtendFocusFiveMin}
                title="延长 5 分钟"
                className={`px-3 py-2.5 rounded-2xl border text-[12px] font-mono-tabular font-medium transition-colors cursor-pointer ${
                  isDarkGlass
                    ? 'border-white/14 bg-white/[0.05] hover:bg-white/[0.12] text-stone-200'
                    : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-700'
                }`}
              >
                +5m
              </button>

              <button
                type="button"
                onClick={onResetFocus}
                title="重置计时器"
                className={`p-2.5 rounded-2xl border transition-colors cursor-pointer ${
                  isDarkGlass
                    ? 'border-white/14 bg-white/[0.05] hover:bg-white/[0.12] text-stone-300'
                    : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-600'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setBreathingActive((prev) => !prev)}
                aria-pressed={breathingActive}
                title="开启或关闭 4-7-8 放松呼吸节律引导"
                className={`px-3.5 py-2.5 rounded-2xl border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  breathingActive
                    ? isDarkGlass
                      ? 'bg-white/16 border-white/25 text-white'
                      : 'bg-stone-900 border-stone-900 text-white'
                    : isDarkGlass
                    ? 'border-white/14 bg-white/[0.05] hover:bg-white/[0.12] text-stone-200'
                    : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-700'
                }`}
              >
                <Wind className="w-3.5 h-3.5 shrink-0" />
                <span>4-7-8 呼吸</span>
              </button>
            </div>

            {breathingActive && (
              <div
                className={`w-full rounded-2xl border px-4 py-2.5 flex items-center justify-between gap-3 text-[12px] ${
                  isDarkGlass
                    ? 'bg-[#2D3340] border-white/14 text-stone-100'
                    : 'bg-stone-100 border-stone-200 text-stone-800'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold whitespace-nowrap">
                    {breathPhase.label}
                  </span>
                  <span aria-hidden="true" className={mutedText}>
                    ·
                  </span>
                  <span className={`truncate ${mutedText}`}>{breathPhase.hint}</span>
                </div>
                <span className="font-mono-tabular font-semibold whitespace-nowrap shrink-0">
                  {breathPhase.remain}s / 4-7-8
                </span>
              </div>
            )}

            {/* 底部声景切换与音量调节条 */}
            <div className={`w-full pt-4 border-t flex flex-col sm:flex-row items-center justify-between gap-3 ${hairline}`}>
              <div className="flex items-center gap-1.5 flex-wrap justify-center">
                {AMBIENT_SOUND_OPTIONS.map((opt) => {
                  const active = activeAmbient === opt.key;
                  const icon =
                    opt.key === 'rain' ? (
                      <CloudRain className="w-3.5 h-3.5" />
                    ) : opt.key === 'whitenoise' ? (
                      <Wind className="w-3.5 h-3.5" />
                    ) : opt.key === 'cafe' ? (
                      <Coffee className="w-3.5 h-3.5" />
                    ) : opt.key === 'forest' ? (
                      <Trees className="w-3.5 h-3.5" />
                    ) : opt.key === 'fireplace' ? (
                      <Flame className="w-3.5 h-3.5" />
                    ) : (
                      <Headphones className="w-3.5 h-3.5" />
                    );
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onUpdateAmbientSound(opt.key)}
                      className={`px-2.5 py-1.5 rounded-xl border text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? isDarkGlass
                            ? 'bg-white/16 border-white/25 text-white'
                            : 'bg-stone-900 border-stone-900 text-white'
                          : isDarkGlass
                          ? 'bg-white/[0.04] border-white/10 text-stone-300 hover:bg-white/[0.09]'
                          : 'bg-stone-100/75 border-stone-200 text-stone-600 hover:bg-stone-200/70'
                      }`}
                    >
                      {icon}
                      <span>{opt.key === 'off' ? '静音' : opt.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 w-44 shrink-0">
                <Volume2 className={`w-3.5 h-3.5 shrink-0 ${mutedText}`} />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  aria-label="专注声景音量"
                  value={settings.ambientVolume ?? 0.55}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onUpdateAmbientVolume(val);
                    setAmbientAudioVolume(val);
                  }}
                  className="qd-slider flex-1"
                />
                <span className={`text-[12px] font-mono-tabular w-9 text-right ${mutedText}`}>
                  {Math.round((settings.ambientVolume ?? 0.55) * 100)}%
                </span>
              </div>
            </div>
          </section>

          {/* 右侧：合并为单张整洁面板 + 细线分隔，避免卡片套卡片嵌套 */}
          <aside
            className={`lg:col-span-5 rounded-3xl border p-5 divide-y ${panelSurface} ${
              isDarkGlass ? 'divide-white/10' : 'divide-stone-200/80'
            }`}
          >
            {/* 1. 桌面伙伴陪跑 */}
            <div className="pb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setCompanionNote('加油！我们一起把这一轮稳稳拿下');
                    window.setTimeout(() => setCompanionNote(null), 2200);
                  }}
                  title="点击与你的陪学伙伴互动"
                  className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 transition-transform hover:scale-105 cursor-pointer ${
                    isDarkGlass
                      ? 'bg-[#2D3340] border-white/14'
                      : 'bg-stone-100 border-stone-200'
                  }`}
                >
                  <BuoyMascotAvatar
                    settings={
                      isMascotCustom
                        ? settings
                        : { ...settings, buoyAvatarMode: 'preset', buoyPresetId: 'cockroach' }
                    }
                    uncompletedCount={activeDatePendingTasks.length}
                    isDarkGlass={isDarkGlass}
                    sizeOverride={30}
                  />
                </button>
                <div className="min-w-0">
                  <div className={`text-[14px] font-semibold truncate ${headingText}`}>
                    专注陪跑伙伴
                  </div>
                  <p className={`text-[12px] truncate mt-0.5 ${mutedText}`}>
                    {mascotHint}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onOpenMascotCustomize}
                className={`px-2.5 py-1 rounded-xl border text-[12px] font-medium shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                  isDarkGlass
                    ? 'border-white/12 bg-white/[0.06] hover:bg-white/[0.12] text-stone-200'
                    : 'border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700'
                }`}
              >
                换伙伴
              </button>
            </div>

            {/* 2. 当前聚焦目标 & 杂念纸条 */}
            <div className="py-4 space-y-3.5">
              <div className="space-y-1">
                <div className={`text-[12px] font-medium ${mutedText}`}>
                  当前聚焦任务
                </div>
                {currentTask ? (
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 w-full">
                      <div className="flex items-center gap-1.5">
                        {currentTask.isPriority && (
                          <Star className={`w-3.5 h-3.5 fill-current shrink-0 ${isDarkGlass ? 'text-stone-300' : 'text-stone-700'}`} />
                        )}
                        <h3 className={`text-[14px] font-semibold leading-snug break-words ${headingText}`}>
                          {currentTask.title}
                        </h3>
                      </div>
                      <div className={`mt-1 flex items-center gap-2 text-[12px] ${mutedText}`}>
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{
                              backgroundColor: resolveCategoryColor(
                                categoryMap.get(currentTask.categoryId)?.color || '#4A6B82',
                                isDarkGlass,
                                '#262B35'
                              ),
                            }}
                          />
                          <span>
                            {categoryMap.get(currentTask.categoryId)?.name || '其他'}
                          </span>
                        </span>
                        {(currentTask.startTime || currentTask.endTime) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">
                              {currentTask.startTime || '--:--'}
                              {currentTask.endTime ? `–${currentTask.endTime}` : ''}
                            </span>
                          </>
                        )}
                      </div>
                      {currentTask.note && (
                        <p className={`mt-1.5 text-[12px] leading-relaxed ${mutedText}`}>
                          {currentTask.note}
                        </p>
                      )}
                      {currentTask.subtasks && currentTask.subtasks.length > 0 && (
                        <ul className="mt-2.5 space-y-1">
                          {currentTask.subtasks.map((sub) => (
                            <li key={sub.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!onUpdateTask) return;
                                  const nextSubs = (currentTask.subtasks || []).map((item) =>
                                    item.id === sub.id ? { ...item, done: !item.done } : item
                                  );
                                  playSubtaskCheckSound(settings.soundEnabled);
                                  onUpdateTask(currentTask.id, { subtasks: nextSubs });
                                }}
                                className={`w-full text-left py-1 px-2 -mx-2 rounded-lg flex items-center gap-2 text-[12px] transition-colors cursor-pointer ${
                                  isDarkGlass
                                    ? 'hover:bg-white/[0.06] text-stone-200'
                                    : 'hover:bg-stone-100 text-stone-700'
                                }`}
                              >
                                <span
                                  className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 ${
                                    sub.done
                                      ? isDarkGlass
                                        ? 'bg-[#14B8A6] border-[#14B8A6] text-stone-950'
                                        : 'bg-[#0F766E] border-[#0F766E] text-white'
                                      : isDarkGlass
                                      ? 'border-white/25'
                                      : 'border-stone-300 bg-white'
                                  }`}
                                >
                                  {sub.done && <Check className="w-2.5 h-2.5 stroke-[2.8]" />}
                                </span>
                                <span className={sub.done ? `line-through ${mutedText}` : ''}>
                                  {sub.title}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}

                      {onUpdateTask && currentTask.status !== 'completed' && (
                        <form
                          onSubmit={handleAddSubtaskSubmit}
                          className="mt-2.5 flex items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={subtaskInput}
                            onChange={(e) => setSubtaskInput(e.target.value)}
                            placeholder="拆解当前任务子步骤，回车添加..."
                            className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border text-[12px] focus:outline-none ${
                              isDarkGlass
                                ? 'bg-[#2D3340] border-white/14 text-stone-100 placeholder:text-stone-400 focus:border-[#2DD4BF]/60'
                                : 'bg-stone-50 border-stone-200 text-stone-800 placeholder:text-stone-400 focus:border-[#0F766E]/60'
                            }`}
                          />
                          <button
                            type="submit"
                            disabled={!subtaskInput.trim()}
                            className={`px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                              isDarkGlass
                                ? 'border-white/14 bg-[#2D3340] hover:bg-[#343B4A] text-stone-100'
                                : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-700'
                            }`}
                          >
                            + 子步骤
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className={`text-[14px] ${mutedText}`}>
                    当前无指定任务，处于自由心流专注模式
                  </p>
                )}
              </div>

              {/* 杂念/灵感快速暂存条 */}
              <div className={`pt-3.5 border-t space-y-2 ${hairline}`}>
                <div className="flex items-center justify-between text-[12px]">
                  <span className={`font-medium inline-flex items-center gap-1 ${headingText}`}>
                    <Sparkles className="w-3.5 h-3.5 opacity-70" />
                    <span>杂念捕捉器</span>
                  </span>
                  <span className={mutedText}>回车直接存入今日待办</span>
                </div>
                <form onSubmit={handleCaptureSubmit} className="flex items-center gap-1.5">
                  <input
                    ref={thoughtInputRef}
                    type="text"
                    value={thoughtInput}
                    onChange={(e) => setThoughtInput(e.target.value)}
                    placeholder="脑海闪过的灵感或琐事，记下就忘掉..."
                    className={`flex-1 min-w-0 px-3 py-1.5 rounded-xl border text-[12px] focus:outline-none ${
                      isDarkGlass
                        ? 'bg-[#2D3340] border-white/14 text-stone-100 placeholder:text-stone-400 focus:border-[#2DD4BF]/60'
                        : 'bg-stone-50 border-stone-200 text-stone-800 placeholder:text-stone-400 focus:border-[#0F766E]/60'
                    }`}
                  />
                  <button
                    type="submit"
                    aria-label="存入待办"
                    className={`px-2.5 py-1.5 rounded-xl text-[12px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                      isDarkGlass
                        ? 'bg-white/14 hover:bg-white/22 text-stone-100'
                        : 'bg-stone-900 hover:bg-stone-800 text-white'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>暂存</span>
                  </button>
                </form>

                {capturedList.length > 0 && (
                  <div className={`text-[12px] space-y-0.5 pt-0.5 ${mutedText}`}>
                    {capturedList.map((item, i) => (
                      <div key={i} className="flex items-center gap-1.5 truncate">
                        <Check className={`w-3.5 h-3.5 shrink-0 ${isDarkGlass ? 'text-[#5EEAD4]' : 'text-[#0F766E]'}`} />
                        <span className="truncate">已暂存至今日：{item}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 3. 待办队列快速切换 */}
            <div className="pt-4 space-y-2.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className={`font-semibold ${headingText}`}>
                  切换专注队列 (<span className="font-mono-tabular">{activeDatePendingTasks.length}</span>)
                </span>
                {currentTask && (
                  <button
                    type="button"
                    onClick={() => onSelectFocusTask(null)}
                    className={`text-[12px] hover:underline cursor-pointer ${mutedText}`}
                  >
                    切为自由心流
                  </button>
                )}
              </div>

              {activeDatePendingTasks.length === 0 ? (
                <div className={`py-4 text-center text-[12px] ${mutedText}`}>
                  今日待办已全部完成
                </div>
              ) : (
                <ul
                  className={`divide-y max-h-56 overflow-y-auto pr-1 ${
                    isDarkGlass
                      ? 'divide-white/[0.08] widget-scroll-dark'
                      : 'divide-stone-200/75 widget-scroll'
                  }`}
                >
                  {activeDatePendingTasks.map((task) => {
                    const isFocused = currentTask?.id === task.id;
                    const cat = categoryMap.get(task.categoryId);
                    return (
                      <li key={task.id} className="py-1">
                        <button
                          type="button"
                          onClick={() => onSelectFocusTask(task.id)}
                          className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isFocused
                              ? isDarkGlass
                                ? 'bg-white/12 text-white font-semibold'
                                : 'bg-stone-100 text-stone-950 font-semibold'
                              : isDarkGlass
                              ? 'hover:bg-white/[0.06] text-stone-200'
                              : 'hover:bg-stone-100/70 text-stone-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: cat?.color || '#6B7280' }}
                            />
                            {task.isPriority && (
                              <Star className={`w-3 h-3 fill-current shrink-0 ${isDarkGlass ? 'text-stone-300' : 'text-stone-600'}`} />
                            )}
                            <span className="text-[14px] truncate">
                              {task.title}
                            </span>
                          </div>
                          <ChevronRight
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isFocused
                                ? isDarkGlass
                                  ? 'text-[#5EEAD4]'
                                  : 'text-[#0F766E]'
                                : mutedText
                            }`}
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};
