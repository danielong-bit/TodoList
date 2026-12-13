import React from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Minimize2,
  Pause,
  Play,
  Sun,
  Moon,
  Sunset,
  Sunrise,
} from 'lucide-react';
import { Task } from '../types';
import { FLUID_SPRING_CRITICAL } from '../utils/fluidSpring';

export interface CircadianPhaseInfo {
  id: 'morning' | 'afternoon' | 'dusk' | 'midnight';
  label: string;
  gradientOverlay: string;
  isDarkRecommended: boolean;
}

export function getCircadianPhase(hour: number): CircadianPhaseInfo {
  if (hour >= 6 && hour < 12) {
    return {
      id: 'morning',
      label: '晨雾清朗',
      gradientOverlay:
        'radial-gradient(ellipse at top left, rgba(251, 191, 36, 0.14), rgba(56, 189, 248, 0.08) 55%, transparent 80%)',
      isDarkRecommended: false,
    };
  }
  if (hour >= 12 && hour < 18) {
    return {
      id: 'afternoon',
      label: '午后专注',
      gradientOverlay:
        'radial-gradient(ellipse at top right, rgba(52, 211, 153, 0.10), rgba(148, 163, 184, 0.06) 55%, transparent 80%)',
      isDarkRecommended: false,
    };
  }
  if (hour >= 18 && hour < 21) {
    return {
      id: 'dusk',
      label: '暮色微暖',
      gradientOverlay:
        'radial-gradient(ellipse at top, rgba(249, 115, 22, 0.16), rgba(99, 102, 241, 0.14) 60%, rgba(15, 23, 42, 0.22))',
      isDarkRecommended: true,
    };
  }
  return {
    id: 'midnight',
    label: '深夜静谧',
    gradientOverlay:
      'radial-gradient(ellipse at bottom right, rgba(99, 102, 241, 0.14), rgba(15, 23, 42, 0.28) 65%, rgba(2, 6, 23, 0.35))',
    isDarkRecommended: true,
  };
}

interface MonkModeBarProps {
  isDarkGlass: boolean;
  activeTask: Task | null;
  queueIndex: number;
  queueLength: number;
  isFocusRunning: boolean;
  focusFormattedClock: string;
  circadianEnabled: boolean;
  circadianPhase: CircadianPhaseInfo;
  onPrevTask: () => void;
  onNextTask: () => void;
  onToggleFocus: () => void;
  onCompleteActiveTask: () => void;
  onToggleCircadian: () => void;
  onExitMonkMode: () => void;
}

export const MonkModeBar: React.FC<MonkModeBarProps> = ({
  isDarkGlass,
  activeTask,
  queueIndex,
  queueLength,
  isFocusRunning,
  focusFormattedClock,
  circadianEnabled,
  circadianPhase,
  onPrevTask,
  onNextTask,
  onToggleFocus,
  onCompleteActiveTask,
  onToggleCircadian,
  onExitMonkMode,
}) => {
  const PhaseIcon =
    circadianPhase.id === 'morning'
      ? Sunrise
      : circadianPhase.id === 'afternoon'
      ? Sun
      : circadianPhase.id === 'dusk'
      ? Sunset
      : Moon;

  return (
    <motion.div
      initial={{ opacity: 0, y: -16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.96 }}
      transition={FLUID_SPRING_CRITICAL}
      onMouseDown={(e) => e.stopPropagation()}
      className={`fixed top-5 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-24px)] rounded-2xl border px-3.5 py-2 flex items-center gap-2.5 transition-colors ${
        isDarkGlass
          ? 'bg-[#262B35] border-white/14 text-stone-100 shadow-[0_12px_32px_rgba(0,0,0,0.34)]'
          : 'bg-white border-stone-200/90 text-stone-900 shadow-[0_8px_24px_rgba(20,20,19,0.09)]'
      }`}
    >
      {/* 隐修模式标识图标 */}
      <EyeOff
        className={`w-3.5 h-3.5 shrink-0 ${
          isDarkGlass ? 'text-stone-400' : 'text-stone-500'
        }`}
        aria-hidden="true"
      />

      {/* 当前唯一焦点任务 + 轻量切换 */}
      <div className="flex items-center gap-1 min-w-0 max-w-[260px] sm:max-w-[360px]">
        {queueLength > 1 && (
          <button
            type="button"
            onClick={onPrevTask}
            title="上一项待办"
            aria-label="切换到上一项待办"
            className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
              isDarkGlass
                ? 'text-stone-400 hover:text-white hover:bg-white/10'
                : 'text-stone-400 hover:text-stone-900 hover:bg-black/5'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        )}

        <div className="min-w-0 flex items-center gap-1.5">
          {activeTask?.isPriority && (
            <span
              className={`text-[12px] shrink-0 ${
                isDarkGlass ? 'text-stone-300' : 'text-stone-500'
              }`}
            >
              ★
            </span>
          )}
          <span className="text-[14px] font-medium truncate">
            {activeTask ? activeTask.title : '今日待办已全部清零'}
          </span>
          {queueLength > 1 && (
            <span
              className={`text-[12px] font-mono-tabular shrink-0 ${
                isDarkGlass ? 'text-stone-400' : 'text-stone-500'
              }`}
            >
              {queueIndex + 1}/{queueLength}
            </span>
          )}
        </div>

        {queueLength > 1 && (
          <button
            type="button"
            onClick={onNextTask}
            title="下一项待办"
            aria-label="切换到下一项待办"
            className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
              isDarkGlass
                ? 'text-stone-400 hover:text-white hover:bg-white/10'
                : 'text-stone-400 hover:text-stone-900 hover:bg-black/5'
            }`}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <span
        aria-hidden="true"
        className={`w-[1px] h-4 shrink-0 ${
          isDarkGlass ? 'bg-white/14' : 'bg-stone-200'
        }`}
      />

      {/* 专注计时器 */}
      <button
        type="button"
        onClick={onToggleFocus}
        title={isFocusRunning ? '暂停专注计时' : '开始或继续专注计时'}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[12px] font-mono-tabular font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
          isFocusRunning
            ? isDarkGlass
              ? 'bg-[#2DD4BF]/18 text-[#5EEAD4]'
              : 'bg-[#0F766E]/10 text-[#0F766E]'
            : isDarkGlass
            ? 'bg-[#2D3340] hover:bg-[#343B4A] text-stone-100'
            : 'bg-stone-100 hover:bg-stone-200 text-stone-800'
        }`}
      >
        {isFocusRunning ? (
          <Pause className="w-3 h-3 shrink-0" />
        ) : (
          <Play className="w-3 h-3 shrink-0" />
        )}
        <span>{focusFormattedClock}</span>
      </button>

      {/* 唯一主强调色 CTA：完成当前任务 */}
      {activeTask && (
        <button
          type="button"
          onClick={onCompleteActiveTask}
          title="完成当前任务并切至下一件"
          className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-[12px] font-semibold transition-all cursor-pointer shrink-0 whitespace-nowrap active:scale-95 ${
            isDarkGlass
              ? 'bg-[#14B8A6] text-stone-950 hover:bg-[#2DD4BF]'
              : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
          }`}
        >
          <Check className="w-3.5 h-3.5 stroke-[2.6]" />
          <span>完成</span>
        </button>
      )}

      {/* 昼夜氛围切换（暖灰克制） */}
      <button
        type="button"
        onClick={onToggleCircadian}
        title={`昼夜氛围（${circadianPhase.label}）· 点击${
          circadianEnabled ? '关闭' : '开启'
        }`}
        aria-label="切换昼夜氛围联动"
        className={`p-1.5 rounded-xl transition-colors cursor-pointer shrink-0 ${
          circadianEnabled
            ? isDarkGlass
              ? 'bg-white/14 text-white'
              : 'bg-stone-200/90 text-stone-900'
            : isDarkGlass
            ? 'text-stone-400 hover:text-white hover:bg-white/10'
            : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
        }`}
      >
        <PhaseIcon className="w-3.5 h-3.5 shrink-0" />
      </button>

      {/* 退出隐修模式 */}
      <button
        type="button"
        onClick={onExitMonkMode}
        title="退出隐修模式 (M / Esc)"
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[12px] font-medium transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
          isDarkGlass
            ? 'text-stone-300 hover:text-white hover:bg-white/10'
            : 'text-stone-600 hover:text-stone-950 hover:bg-black/[0.05]'
        }`}
      >
        <Minimize2 className="w-3 h-3" />
        <span className="hidden sm:inline">退出</span>
      </button>
    </motion.div>
  );
};
