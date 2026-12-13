import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CalendarCheck2, ChevronDown, Clock3 } from 'lucide-react';
import type { Task } from '../types';
import { buildDayQueue, type DayQueueReason } from '../dayQueue';

const reasonText: Record<DayQueueReason, string> = {
  overdue: '已逾期', 'due-today': '今天截止', scheduled: '今天安排', carryover: '之前未完成',
};

interface Props {
  tasks: Task[];
  today: string;
  activeDate: string;
  dark: boolean;
  onToday: () => void;
  onOpenTask: (id: string) => void;
}

export function DayQueuePanel({ tasks, today, activeDate, dark, onToday, onOpenTask }: Props) {
  const { entries, counts } = useMemo(() => buildDayQueue(tasks, today), [tasks, today]);
  const [showAll, setShowAll] = useState(false);
  const urgentCount = counts.overdue + counts['due-today'];
  const rows = showAll ? entries : entries.slice(0, 3);
  const text = dark ? 'text-stone-100' : 'text-stone-900';
  const muted = dark ? 'text-stone-300' : 'text-stone-600';
  const line = dark ? 'border-white/15' : 'border-stone-200';
  return (
    <section aria-label="今日重点" className={`min-w-0 rounded-2xl border p-3 sm:p-4 ${line} ${dark ? 'bg-stone-900/50' : 'bg-white/80'} ${text}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <CalendarCheck2 aria-hidden className={`h-4 w-4 shrink-0 ${dark ? 'text-teal-300' : 'text-teal-700'}`} /> 今日重点
        </h2>
        {activeDate !== today ? (
          <button type="button" onClick={onToday} className="min-h-11 rounded-xl px-2 text-xs font-semibold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">回到今天</button>
        ) : <span className={`text-xs ${muted}`}>{entries.length ? `${entries.length} 项待处理` : '轻松一点'}</span>}
      </div>
      {rows.length ? (
        <>
          <p className={`mt-1 text-xs ${muted}`}>
            {urgentCount ? `${counts.overdue} 项逾期 · ${counts['due-today']} 项今天截止` : '按截止、今日安排和之前未完成排列'}
          </p>
          <ul className="mt-2 space-y-0.5">
            {rows.map(({ task, reason, date }) => (
              <li key={task.id}>
                <button type="button" onClick={() => onOpenTask(task.id)}
                  className={`group flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 ${dark ? 'hover:bg-white/10' : 'hover:bg-stone-100'}`}>
                  <Clock3 aria-hidden className={`h-3.5 w-3.5 shrink-0 ${reason === 'overdue' ? (dark ? 'text-amber-200' : 'text-amber-800') : muted}`} />
                  <span className="min-w-0 flex-1 break-words text-[13px] font-medium">{task.title}</span>
                  <span className={`shrink-0 text-right text-[11px] ${muted}`}>{reasonText[reason]}{date !== today && <span className="block">{date.slice(5)}</span>}</span>
                  <ArrowUpRight aria-hidden className={`h-3 w-3 shrink-0 ${muted}`} />
                </button>
              </li>
            ))}
          </ul>
          {entries.length > 3 && <button type="button" aria-expanded={showAll} onClick={() => setShowAll(v => !v)} className={`flex min-h-11 items-center gap-1 px-2 text-xs font-semibold ${muted} focus-visible:outline-2 focus-visible:outline-offset-2`}><ChevronDown aria-hidden className={`h-3.5 w-3.5 ${showAll ? 'rotate-180' : ''}`} />{showAll ? '收起' : `查看另外 ${entries.length - 3} 项`}</button>}
        </>
      ) : (
        <p className={`mt-2 text-xs leading-relaxed ${muted}`}>没有逾期或今天要做的事。想到一件，就先记下来。</p>
      )}
    </section>
  );
}
