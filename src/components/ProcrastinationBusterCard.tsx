import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Flame,
  Loader2,
  Sparkles,
  Timer,
  Wind,
  X,
} from 'lucide-react';
import { Task, addDaysStr } from '../types';

interface ProcrastinationBusterCardProps {
  tasks: Task[];
  todayStr: string;
  isDarkGlass: boolean;
  aiDecomposingTaskId: string | null;
  onShrinkToTwoMin: (task: Task) => void;
  onAiDecompose: (task: Task) => void;
  onGuiltFreeRelease: (task: Task) => void;
}

export function detectStaleTasks(tasks: Task[], todayStr: string): Task[] {
  const threeDaysAgo = addDaysStr(todayStr, -3);
  return tasks
    .filter((t) => {
      if (t.isArchived || t.status === 'completed' || t.status === 'cancelled') {
        return false;
      }
      const postponedEnough = (t.postponeCount || 0) >= 3;
      const lingeringOld = Boolean(t.plannedDate && t.plannedDate <= threeDaysAgo);
      return postponedEnough || lingeringOld;
    })
    .sort((a, b) => {
      const diffPostpone = (b.postponeCount || 0) - (a.postponeCount || 0);
      if (diffPostpone !== 0) return diffPostpone;
      return (a.plannedDate || '').localeCompare(b.plannedDate || '');
    });
}

export const ProcrastinationBusterCard: React.FC<ProcrastinationBusterCardProps> = ({
  tasks,
  todayStr,
  isDarkGlass,
  aiDecomposingTaskId,
  onShrinkToTwoMin,
  onAiDecompose,
  onGuiltFreeRelease,
}) => {
  const [isDismissed, setIsDismissed] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const staleTasks = detectStaleTasks(tasks, todayStr);

  if (isDismissed || staleTasks.length === 0) return null;

  const visibleItems = staleTasks.slice(0, 3);

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      className={`mb-2 rounded-xl border transition-colors ${
        isDarkGlass
          ? 'bg-[#2D3340]/85 border-white/10 text-stone-200'
          : 'bg-stone-100/80 border-stone-200/80 text-stone-800'
      }`}
    >
      {/* 默认收起为单行安静提示条，保持暖灰克制 */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => setIsExpanded((v) => !v)}
          className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer group"
        >
          <Flame
            className={`w-3.5 h-3.5 shrink-0 ${
              isDarkGlass ? 'text-stone-300' : 'text-stone-500'
            }`}
          />
          <span className="text-[12px] font-medium truncate">
            <span className="font-mono-tabular">{staleTasks.length}</span> 项停留较久 ·{' '}
            <span className={isDarkGlass ? 'text-stone-400' : 'text-stone-500'}>
              {isExpanded ? '收起破冰建议' : '点此破冰处理'}
            </span>
          </span>
          {isExpanded ? (
            <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-70" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setIsDismissed(true)}
          title="本次暂不提醒"
          aria-label="忽略拖延破冰提醒"
          className={`p-0.5 rounded-md transition-colors cursor-pointer shrink-0 ${
            isDarkGlass
              ? 'text-stone-400 hover:text-white hover:bg-white/10'
              : 'text-stone-400 hover:text-stone-900 hover:bg-black/[0.06]'
          }`}
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* 展开后采用细分隔线排布，不做卡片套卡片 */}
      {isExpanded && (
        <div
          className={`border-t divide-y px-2.5 ${
            isDarkGlass
              ? 'border-white/10 divide-white/8'
              : 'border-stone-200/80 divide-stone-200/70'
          }`}
        >
          {visibleItems.map((task) => {
            const isDecomposing = aiDecomposingTaskId === task.id;
            const metaText =
              (task.postponeCount || 0) >= 3
                ? `推迟 ${task.postponeCount} 次`
                : `自 ${task.plannedDate.slice(5)}`;
            return (
              <div key={task.id} className="py-2 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[14px]">
                  <span className="font-medium truncate">{task.title}</span>
                  <span
                    className={`text-[12px] whitespace-nowrap shrink-0 ${
                      isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                    }`}
                  >
                    {metaText}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => onShrinkToTwoMin(task)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isDarkGlass
                        ? 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                        : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                    }`}
                  >
                    <Timer className="w-3 h-3" />
                    <span>2 分钟起步</span>
                  </button>

                  <button
                    type="button"
                    disabled={isDecomposing}
                    onClick={() => onAiDecompose(task)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      isDarkGlass
                        ? 'bg-[#343B4A] hover:bg-white/15 text-stone-200'
                        : 'bg-white hover:bg-stone-100 text-stone-700 border border-stone-200'
                    }`}
                  >
                    {isDecomposing ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    <span>{isDecomposing ? '拆解中...' : 'AI 拆步骤'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onGuiltFreeRelease(task)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[12px] transition-colors cursor-pointer whitespace-nowrap ${
                      isDarkGlass
                        ? 'text-stone-400 hover:text-white hover:bg-white/[0.08]'
                        : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
                    }`}
                  >
                    <Wind className="w-3 h-3" />
                    <span>先暂缓</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
