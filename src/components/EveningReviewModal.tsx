import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  FileText,
  History,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { AiPlanDayResponse, requestAiDayPlan } from '../apiClient';
import {
  Category,
  EveningReviewDraft,
  EveningReviewSnapshot,
  ReviewTaskSnapshotItem,
  STATUS_LABELS,
  Task,
  addDaysStr,
  formatShortDdl,
} from '../types';
import { TaskDistributionChart } from './TaskDistributionChart';
import { CompletionHistoryPanel } from './CompletionHistoryPanel';

interface EveningReviewModalProps {
  initialDate: string;
  todayStr: string;
  tasks: Task[];
  categories: Category[];
  reviews: Record<string, EveningReviewSnapshot>;
  drafts: Record<string, EveningReviewDraft>;
  dailyFocusMetrics?: { date: string; sessions: number; minutes: number };
  onClose: () => void;
  onSaveDraft: (draft: EveningReviewDraft) => void;
  onSaveSnapshot: (snapshot: EveningReviewSnapshot) => void;
  onDeferTasks: (taskIds: string[], targetDate: string) => void;
  onToggleTaskComplete?: (taskId: string) => void;
  onToggleTaskPriorityForDate: (
    taskId: string,
    dateStr: string
  ) => { ok: boolean; reason?: string };
  onQuickAddTomorrowTask: (
    title: string,
    categoryId: string,
    tomorrowDate: string,
    asPriority: boolean
  ) => void;
  isDarkGlass?: boolean;
}

const REFLECTION_STARTERS: Record<
  'gains' | 'issues' | 'improvements',
  string[]
> = {
  gains: ['推进了最关键的一项任务', '保持了专注节奏，未被琐事打断'],
  issues: ['单任务耗时超出预估', '中途切换上下文导致精力分散'],
  improvements: ['早间先锁定 1 件最重要事项', '给排程预留 20% 机动缓冲'],
};

export const EveningReviewModal: React.FC<EveningReviewModalProps> = ({
  initialDate,
  todayStr,
  tasks,
  categories,
  reviews,
  drafts,
  dailyFocusMetrics,
  onClose,
  onSaveDraft,
  onSaveSnapshot,
  onDeferTasks,
  onToggleTaskComplete,
  onToggleTaskPriorityForDate,
  onQuickAddTomorrowTask,
  isDarkGlass = false,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate || todayStr
  );
  const [viewMode, setViewMode] = useState<'live' | 'snapshot'>('live');
  const [selectedDeferIds, setSelectedDeferIds] = useState<string[]>([]);
  const [deferOffsetMode, setDeferOffsetMode] = useState<
    'tomorrow' | 'plus2' | 'nextweek'
  >('tomorrow');
  const [deferredTrackIds, setDeferredTrackIds] = useState<string[]>([]);
  const [tomorrowNewTitle, setTomorrowNewTitle] = useState('');
  const [tomorrowNewCategory, setTomorrowNewCategory] = useState(
    categories[0]?.id || 'cat-work'
  );
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [isAiPlanning, setIsAiPlanning] = useState(false);
  const [aiPlanResult, setAiPlanResult] = useState<AiPlanDayResponse | null>(null);
  const [aiPlanError, setAiPlanError] = useState<string | null>(null);
  const historySectionRef = useRef<HTMLDivElement | null>(null);

  const existingSnapshot = reviews[selectedDate];
  const existingDraft = drafts[selectedDate];
  const nextDateStr = addDaysStr(selectedDate, 1);

  const deferTargetDate = useMemo(() => {
    if (deferOffsetMode === 'plus2') return addDaysStr(selectedDate, 2);
    if (deferOffsetMode === 'nextweek') return addDaysStr(selectedDate, 7);
    return nextDateStr;
  }, [deferOffsetMode, selectedDate, nextDateStr]);

  const [gains, setGains] = useState('');
  const [issues, setIssues] = useState('');
  const [improvements, setImprovements] = useState('');
  const [freeNotes, setFreeNotes] = useState('');

  useEffect(() => {
    const snap = reviews[selectedDate];
    const draft = drafts[selectedDate];
    if (draft) {
      setGains(draft.gains);
      setIssues(draft.issues);
      setImprovements(draft.improvements);
      setFreeNotes(draft.freeNotes);
    } else if (snap) {
      setGains(snap.gains);
      setIssues(snap.issues);
      setImprovements(snap.improvements);
      setFreeNotes(snap.freeNotes);
    } else {
      setGains('');
      setIssues('');
      setImprovements('');
      setFreeNotes('');
    }
    setSelectedDeferIds([]);
    setDeferredTrackIds(snap?.deferredTaskIds || []);
    setViewMode(snap ? 'snapshot' : 'live');
  }, [selectedDate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const updateDraftField = (
    field: 'gains' | 'issues' | 'improvements' | 'freeNotes',
    value: string
  ) => {
    const nextGains = field === 'gains' ? value : gains;
    const nextIssues = field === 'issues' ? value : issues;
    const nextImprovements = field === 'improvements' ? value : improvements;
    const nextFreeNotes = field === 'freeNotes' ? value : freeNotes;

    if (field === 'gains') setGains(value);
    if (field === 'issues') setIssues(value);
    if (field === 'improvements') setImprovements(value);
    if (field === 'freeNotes') setFreeNotes(value);

    onSaveDraft({
      date: selectedDate,
      gains: nextGains,
      issues: nextIssues,
      improvements: nextImprovements,
      freeNotes: nextFreeNotes,
      updatedAt: new Date().toISOString(),
    });
  };

  const appendReflectionStarter = (
    field: 'gains' | 'issues' | 'improvements',
    phrase: string
  ) => {
    const currentVal =
      field === 'gains' ? gains : field === 'issues' ? issues : improvements;
    if (currentVal.includes(phrase)) return;
    const nextVal = currentVal.trim()
      ? `${currentVal.trim()}\n- ${phrase}`
      : `- ${phrase}`;
    updateDraftField(field, nextVal);
  };

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const liveTasksForDate = useMemo(
    () => tasks.filter((t) => t.plannedDate === selectedDate && !t.isArchived),
    [tasks, selectedDate]
  );
  const liveCompletedTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.plannedDate === selectedDate && t.status === 'completed'
      ),
    [tasks, selectedDate]
  );
  const liveUncompletedTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.plannedDate === selectedDate &&
          (t.status === 'todo' || t.status === 'pending')
      ),
    [tasks, selectedDate]
  );
  const liveTomorrowTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.plannedDate === nextDateStr &&
          (t.status === 'todo' || t.status === 'pending')
      ),
    [tasks, nextDateStr]
  );
  const liveTomorrowPriorities = useMemo(
    () => liveTomorrowTasks.filter((t) => t.isPriority),
    [liveTomorrowTasks]
  );

  const activeCompletedCount =
    viewMode === 'snapshot' && existingSnapshot
      ? existingSnapshot.completedTasks.length
      : liveCompletedTasks.length;
  const activeUncompletedCount =
    viewMode === 'snapshot' && existingSnapshot
      ? existingSnapshot.uncompletedTasks.length
      : liveUncompletedTasks.length;
  const activeTotalCount = activeCompletedCount + activeUncompletedCount;
  const activeCompletionPct =
    activeTotalCount > 0
      ? Math.round((activeCompletedCount / activeTotalCount) * 100)
      : 0;
  const activeTopThreeCount =
    viewMode === 'snapshot' && existingSnapshot
      ? existingSnapshot.tomorrowTopThree.length
      : liveTomorrowPriorities.length;

  const focusForSelectedDate =
    dailyFocusMetrics && dailyFocusMetrics.date === selectedDate
      ? dailyFocusMetrics
      : null;

  const showNotice = (msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleToggleDeferSelect = (taskId: string) => {
    setSelectedDeferIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId]
    );
  };

  const handleConfirmDefer = () => {
    if (selectedDeferIds.length === 0) return;
    const count = selectedDeferIds.length;
    onDeferTasks(selectedDeferIds, deferTargetDate);
    setDeferredTrackIds((prev) =>
      Array.from(new Set([...prev, ...selectedDeferIds]))
    );
    setSelectedDeferIds([]);
    showNotice(
      `已将 ${count} 项任务顺延至 ${deferTargetDate}（原截止日期与暂缓状态保持不变）`
    );
  };

  const handleToggleTomorrowPriority = (taskId: string) => {
    const res = onToggleTaskPriorityForDate(taskId, nextDateStr);
    if (!res.ok && res.reason) {
      showNotice(res.reason);
    }
  };

  const handleAddTomorrowTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tomorrowNewTitle.trim();
    if (!trimmed) return;
    const canSetPriority = liveTomorrowPriorities.length < 3;
    onQuickAddTomorrowTask(
      trimmed,
      tomorrowNewCategory,
      nextDateStr,
      canSetPriority
    );
    setTomorrowNewTitle('');
    showNotice(
      canSetPriority
        ? `已添加至明天（${nextDateStr}）并设为重点事项`
        : `已添加至明天（${nextDateStr}），明日重点已满 3 项`
    );
  };

  const toSnapshotItem = (t: Task): ReviewTaskSnapshotItem => ({
    id: t.id,
    title: t.title,
    categoryName: categoryMap.get(t.categoryId) || 'other',
    status: t.status,
    plannedDate: t.plannedDate,
    dueDate: t.dueDate,
    startTime: t.startTime,
    endTime: t.endTime,
    isPriority: t.isPriority,
  });

  const handleSaveReviewSnapshot = () => {
    const snapshot: EveningReviewSnapshot = {
      date: selectedDate,
      savedAt: new Date().toISOString(),
      gains: gains.trim(),
      issues: issues.trim(),
      improvements: improvements.trim(),
      freeNotes: freeNotes.trim(),
      completedTasks: liveCompletedTasks.map(toSnapshotItem),
      uncompletedTasks: liveUncompletedTasks.map(toSnapshotItem),
      deferredTaskIds: deferredTrackIds,
      tomorrowTopThree: liveTomorrowPriorities.map(toSnapshotItem),
    };
    onSaveSnapshot(snapshot);
    setViewMode('snapshot');
    showNotice(
      `已保存 ${selectedDate} 的晚间总结快照（后续修改日常任务不会篡改此历史快照）`
    );
  };

  const buildReviewMarkdown = (): string => {
    const useSnap = viewMode === 'snapshot' && existingSnapshot;
    const completedList = useSnap
      ? existingSnapshot.completedTasks.map(
          (i) => `- [x] ${i.title} (${i.categoryName})`
        )
      : liveCompletedTasks.map(
          (t) => `- [x] ${t.title} (${categoryMap.get(t.categoryId) || '默认'})`
        );
    const uncompletedList = useSnap
      ? existingSnapshot.uncompletedTasks.map(
          (i) => `- [ ] ${i.title} (${STATUS_LABELS[i.status]})`
        )
      : liveUncompletedTasks.map(
          (t) => `- [ ] ${t.title} (${STATUS_LABELS[t.status]})`
        );
    const topThreeList = useSnap
      ? existingSnapshot.tomorrowTopThree.map(
          (i, idx) => `${idx + 1}. ★ ${i.title} (${i.categoryName})`
        )
      : liveTomorrowPriorities.map(
          (t, idx) =>
            `${idx + 1}. ★ ${t.title} (${categoryMap.get(t.categoryId) || '默认'})`
        );
    const rGains = (useSnap ? existingSnapshot.gains : gains).trim();
    const rIssues = (useSnap ? existingSnapshot.issues : issues).trim();
    const rImprove = (
      useSnap ? existingSnapshot.improvements : improvements
    ).trim();
    const rFree = (useSnap ? existingSnapshot.freeNotes : freeNotes).trim();

    return [
      `# 晚间复盘与次日计划 (${selectedDate})`,
      '',
      `- 任务达成：${activeCompletedCount}/${activeTotalCount} (${activeCompletionPct}%)`,
      ...(focusForSelectedDate
        ? [
            `- 深度专注：${focusForSelectedDate.minutes} 分钟（${focusForSelectedDate.sessions} 轮）`,
          ]
        : []),
      '',
      '## 1. 今日已完成',
      ...(completedList.length > 0 ? completedList : ['- 暂无记录']),
      '',
      '## 2. 未完成事项',
      ...(uncompletedList.length > 0 ? uncompletedList : ['- 今日计划已全部清零']),
      '',
      '## 3. 复盘思考',
      `- **收获与进展**：${rGains || '—'}`,
      `- **问题与卡点**：${rIssues || '—'}`,
      `- **明日改进**：${rImprove || '—'}`,
      ...(rFree ? [`- **补充备注**：${rFree}`] : []),
      '',
      `## 4. 次日 (${nextDateStr}) 重点 Top 3`,
      ...(topThreeList.length > 0 ? topThreeList : ['- 暂未设定']),
    ].join('\n');
  };

  const handleCopyMarkdown = async () => {
    try {
      await navigator.clipboard.writeText(buildReviewMarkdown());
      setCopiedReport(true);
      showNotice('已复制 Markdown 复盘全文到剪贴板');
      window.setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      showNotice('复制失败，请直接使用下载 .md 导出');
    }
  };

  const handleDownloadMarkdown = () => {
    const md = buildReviewMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quietdesk-review-${selectedDate}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice(`已导出复盘文件 quietdesk-review-${selectedDate}.md`);
  };

  const handleRunAiCoPilot = async () => {
    setIsAiPlanning(true);
    setAiPlanError(null);
    const toBrief = (t: Task) => ({
      id: t.id,
      title: t.title,
      category: categoryMap.get(t.categoryId) || '默认',
      isPriority: t.isPriority,
      dueDate: t.dueDate,
      postponeCount: t.postponeCount,
    });
    const overdueTasks = tasks.filter(
      (t) =>
        !t.isArchived &&
        t.status !== 'completed' &&
        t.status !== 'cancelled' &&
        ((t.dueDate && t.dueDate < selectedDate) || t.plannedDate < selectedDate)
    );
    const tomorrowTasks = tasks.filter(
      (t) =>
        !t.isArchived &&
        t.plannedDate === nextDateStr &&
        t.status !== 'completed' &&
        t.status !== 'cancelled'
    );
    const res = await requestAiDayPlan({
      dateStr: selectedDate,
      nextDateStr,
      focusMinutes: focusForSelectedDate?.minutes || 0,
      completedTasks: liveCompletedTasks.map(toBrief),
      uncompletedTasks: liveUncompletedTasks.map(toBrief),
      tomorrowTasks: tomorrowTasks.map(toBrief),
      overdueTasks: overdueTasks.map(toBrief),
    });
    setIsAiPlanning(false);
    if (!res.ok) {
      setAiPlanError(res.error || 'AI 复盘副驾暂时不可用');
      return;
    }
    setAiPlanResult(res);
    setViewMode('live');
  };

  const handleApplyAiReflection = () => {
    if (!aiPlanResult?.reflection) return;
    const r = aiPlanResult.reflection;
    setGains(r.gains);
    setIssues(r.issues);
    setImprovements(r.improvements);
    onSaveDraft({
      date: selectedDate,
      gains: r.gains,
      issues: r.issues,
      improvements: r.improvements,
      freeNotes,
      updatedAt: new Date().toISOString(),
    });
    showNotice('已将 AI 复盘草稿填入反思栏，可自由微调后保存');
  };

  const handleAdoptAiTopThree = () => {
    if (!aiPlanResult?.topThree || aiPlanResult.topThree.length === 0) return;
    const defaultCat = categories[0]?.id || 'cat-work';
    const existingIdsToDefer: string[] = [];
    aiPlanResult.topThree.slice(0, 3).forEach((item) => {
      if (item.taskId) {
        const found = tasks.find((t) => t.id === item.taskId);
        if (found) {
          if (found.plannedDate !== nextDateStr) {
            existingIdsToDefer.push(found.id);
          }
          if (!found.isPriority) {
            onToggleTaskPriorityForDate(found.id, nextDateStr);
          }
          return;
        }
      }
      onQuickAddTomorrowTask(
        item.suggestedSlot ? `${item.title} (${item.suggestedSlot})` : item.title,
        defaultCat,
        nextDateStr,
        true
      );
    });
    if (existingIdsToDefer.length > 0) {
      onDeferTasks(existingIdsToDefer, nextDateStr);
    }
    showNotice(`已一键采纳 AI 推荐的 ${nextDateStr} 重点 Top ${aiPlanResult.topThree.length}`);
  };

  const savedDates = Object.keys(reviews).sort((a, b) => (a > b ? -1 : 1));

  const cardSurface = isDarkGlass
    ? 'bg-white/[0.04] border-white/10'
    : 'bg-white/88 border-stone-200/80 shadow-2xs';
  const headingCls = isDarkGlass ? 'text-stone-100' : 'text-stone-800';
  const mutedCls = isDarkGlass ? 'text-stone-400' : 'text-stone-500';
  const inputCls = isDarkGlass
    ? 'bg-black/30 border-white/15 text-stone-100 placeholder:text-stone-500 focus:border-white/35 focus:bg-black/45'
    : 'bg-stone-100/80 border-stone-200/90 text-stone-800 placeholder:text-stone-400 focus:bg-white focus:border-stone-400';

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-md p-3 sm:p-4 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[780px] max-h-[90vh] flex flex-col rounded-[26px] border overflow-hidden animate-scaleIn ${
          isDarkGlass
            ? 'bg-[#15171F]/96 border-white/15 shadow-[0_28px_72px_rgba(0,0,0,0.65)] text-stone-100 dark-native-inputs'
            : 'bg-[#F7F6F2]/98 border-white/85 shadow-2xl text-stone-800'
        }`}
      >
        {/* 顶部栏：标题 + 前后日快捷切换 + 关闭 */}
        <div
          className={`flex items-center justify-between gap-3 px-6 py-3.5 border-b flex-wrap ${
            isDarkGlass
              ? 'border-white/10 bg-white/[0.02]'
              : 'border-stone-200/80'
          }`}
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2
              className={`text-[16px] font-semibold tracking-tight whitespace-nowrap ${
                isDarkGlass ? 'text-white' : 'text-stone-900'
              }`}
            >
              晚间总结与明日计划
            </h2>
            <span className={isDarkGlass ? 'text-stone-600' : 'text-stone-300'}>
              ·
            </span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedDate(addDaysStr(selectedDate, -1))}
                title="前一天"
                className={`p-1 rounded-lg border transition-colors cursor-pointer ${
                  isDarkGlass
                    ? 'bg-black/30 border-white/12 text-stone-300 hover:bg-white/10'
                    : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <label
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[12.5px] ${
                  isDarkGlass
                    ? 'bg-black/35 border-white/15 text-stone-100'
                    : 'bg-white/90 border-stone-200/90 text-stone-800'
                }`}
              >
                <Calendar
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                  }`}
                />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) =>
                    e.target.value && setSelectedDate(e.target.value)
                  }
                  className="bg-transparent font-mono-tabular text-[12px] focus:outline-none cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={() => setSelectedDate(addDaysStr(selectedDate, 1))}
                title="后一天"
                className={`p-1 rounded-lg border transition-colors cursor-pointer ${
                  isDarkGlass
                    ? 'bg-black/30 border-white/12 text-stone-300 hover:bg-white/10'
                    : 'bg-white border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              {selectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className={`px-2 py-0.5 rounded-lg border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                    isDarkGlass
                      ? 'bg-white/10 hover:bg-white/18 border-white/15 text-stone-200'
                      : 'bg-white hover:bg-stone-100 border-stone-200 text-stone-700'
                  }`}
                >
                  今天
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isAiPlanning}
              onClick={() => void handleRunAiCoPilot()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[12px] font-semibold transition-all cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                isDarkGlass
                  ? 'bg-indigo-500/22 hover:bg-indigo-500/32 border-indigo-400/40 text-indigo-100'
                  : 'bg-indigo-600 hover:bg-indigo-700 border-indigo-600 text-white shadow-2xs'
              }`}
              title="让 AI 分析今日完成/逾期任务与专注时长，自动生成复盘草稿与明日 Top 3 方案"
            >
              {isAiPlanning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{isAiPlanning ? 'AI 分析排程中...' : 'AI 复盘与排程副驾'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                isDarkGlass
                  ? 'text-stone-400 hover:text-white hover:bg-white/10'
                  : 'text-stone-500 hover:text-stone-800 hover:bg-stone-200/60'
              }`}
              title="关闭 (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* AI 复盘副驾结果卡片 */}
        {(aiPlanError || aiPlanResult) && (
          <div
            className={`px-6 py-3 border-b space-y-2.5 ${
              isDarkGlass
                ? 'border-white/10 bg-indigo-500/[0.09]'
                : 'border-indigo-200/80 bg-indigo-50/70'
            }`}
          >
            {aiPlanError ? (
              <div className="flex items-center justify-between gap-2 text-[12px] text-rose-400">
                <span>{aiPlanError}</span>
                <button
                  type="button"
                  onClick={() => setAiPlanError(null)}
                  className="text-[11px] underline cursor-pointer"
                >
                  关闭
                </button>
              </div>
            ) : aiPlanResult ? (
              <>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                    <span>AI 副驾建议 · {aiPlanResult.encouragement}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleApplyAiReflection}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                        isDarkGlass
                          ? 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
                          : 'bg-white hover:bg-indigo-100 border-indigo-200 text-indigo-900'
                      }`}
                    >
                      填入复盘草稿
                    </button>
                    {aiPlanResult.topThree && aiPlanResult.topThree.length > 0 && (
                      <button
                        type="button"
                        onClick={handleAdoptAiTopThree}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                          isDarkGlass
                            ? 'bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-100'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        一键采纳明日 Top 3
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAiPlanResult(null)}
                      className="p-1 rounded hover:bg-black/10 opacity-70 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {aiPlanResult.topThree && aiPlanResult.topThree.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {aiPlanResult.topThree.map((item, idx) => (
                      <div
                        key={`${item.title}-${idx}`}
                        className={`rounded-xl border p-2.5 text-[11.5px] space-y-1 ${
                          isDarkGlass
                            ? 'bg-black/25 border-white/12 text-stone-100'
                            : 'bg-white/90 border-indigo-200/80 text-stone-800'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-amber-500">★ Top {idx + 1}</span>
                          <span className="font-mono-tabular text-[10px] opacity-75">
                            {item.suggestedSlot}
                          </span>
                        </div>
                        <div className="font-medium leading-snug">{item.title}</div>
                        <div className={`text-[10.5px] ${mutedCls}`}>{item.reason}</div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : null}
          </div>
        )}

        {/* 3 栏日终核心脉冲带：完成率 · 专注时长 · 明日重点 */}
        <div
          className={`px-6 py-2.5 border-b grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x ${
            isDarkGlass
              ? 'border-white/10 bg-black/20 divide-white/10'
              : 'border-stone-200/80 bg-white/60 divide-stone-200/80'
          }`}
        >
          <div className="py-1 sm:pr-3">
            <div className={`text-[10.5px] font-medium ${mutedCls}`}>
              当日任务达成
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular">
              <span
                className={`text-[16px] font-bold ${
                  activeCompletionPct >= 80
                    ? isDarkGlass
                      ? 'text-emerald-400'
                      : 'text-emerald-700'
                    : headingCls
                }`}
              >
                {activeCompletionPct}%
              </span>
              <span className={`text-[11px] ${mutedCls}`}>
                {activeCompletedCount}/{activeTotalCount} 项
              </span>
            </div>
          </div>

          <div className="py-1 sm:px-3">
            <div className={`text-[10.5px] font-medium ${mutedCls}`}>
              专注计时投入
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular">
              <span className={`text-[16px] font-bold ${headingCls}`}>
                {focusForSelectedDate ? `${focusForSelectedDate.minutes}m` : '—'}
              </span>
              <span className={`text-[11px] ${mutedCls}`}>
                {focusForSelectedDate
                  ? `${focusForSelectedDate.sessions} 轮完成`
                  : selectedDate === todayStr
                  ? '0 轮'
                  : '仅计今日'}
              </span>
            </div>
          </div>

          <div className="py-1 sm:pl-3">
            <div className={`text-[10.5px] font-medium ${mutedCls}`}>
              次日重点就绪
            </div>
            <div className="mt-0.5 flex items-baseline gap-1.5 font-mono-tabular">
              <span
                className={`text-[16px] font-bold ${
                  activeTopThreeCount > 0 ? 'text-amber-500' : headingCls
                }`}
              >
                {activeTopThreeCount}/3
              </span>
              <span className={`text-[11px] ${mutedCls}`}>★ 核心优先</span>
            </div>
          </div>
        </div>

        {/* 历史记录快捷切换与状态说明条 */}
        <div
          className={`px-6 py-2 border-b flex flex-wrap items-center justify-between gap-2 text-[12px] ${
            isDarkGlass
              ? 'bg-black/25 border-white/10 text-stone-300'
              : 'bg-stone-200/45 border-stone-200/70 text-stone-600'
          }`}
        >
          <div className="flex items-center gap-2">
            {viewMode === 'snapshot' && existingSnapshot ? (
              <span>
                当前显示：<strong>已保存的历史快照</strong>（保存于{' '}
                <span className="font-mono-tabular">
                  {new Date(existingSnapshot.savedAt).toLocaleString('zh-CN', {
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                ，不受后续任务删改影响）
              </span>
            ) : (
              <span>
                当前显示：<strong>实时任务状态</strong>（总结内容输入后自动保存草稿）
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                historySectionRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }
              className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isDarkGlass
                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/25'
                  : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
              }`}
              title="滚动查看过去 7 天已完成任务清单与完成时间"
            >
              <CheckCircle2 className="w-3 h-3 shrink-0" />
              <span>7 日完成历史</span>
            </button>
            {existingSnapshot && (
              <div
                className={`flex items-center gap-1 p-0.5 rounded-lg ${
                  isDarkGlass
                    ? 'bg-black/40 border border-white/10'
                    : 'bg-stone-200/70'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setViewMode('snapshot')}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === 'snapshot'
                      ? isDarkGlass
                        ? 'bg-white/20 text-white shadow-2xs'
                        : 'bg-white text-stone-900 shadow-2xs'
                      : isDarkGlass
                      ? 'text-stone-400 hover:text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  历史快照
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('live')}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    viewMode === 'live'
                      ? isDarkGlass
                        ? 'bg-white/20 text-white shadow-2xs'
                        : 'bg-white text-stone-900 shadow-2xs'
                      : isDarkGlass
                      ? 'text-stone-400 hover:text-white'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  实时编辑
                </button>
              </div>
            )}
          </div>
        </div>

        {/* 历史已保存日期导航 */}
        {savedDates.length > 0 && (
          <div
            className={`px-6 py-2 border-b flex items-center gap-2 overflow-x-auto text-[11.5px] ${
              isDarkGlass
                ? 'bg-white/[0.02] border-white/10'
                : 'bg-white/50 border-stone-200/60'
            }`}
          >
            <span className={`flex items-center gap-1 shrink-0 ${mutedCls}`}>
              <History className="w-3.5 h-3.5" /> 已保存总结：
            </span>
            {savedDates.map((dt) => (
              <button
                key={dt}
                type="button"
                onClick={() => {
                  setSelectedDate(dt);
                  setViewMode('snapshot');
                }}
                className={`px-2 py-0.5 rounded-md font-mono-tabular whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  dt === selectedDate && viewMode === 'snapshot'
                    ? isDarkGlass
                      ? 'bg-amber-500 text-stone-950 font-semibold'
                      : 'bg-stone-800 text-white'
                    : isDarkGlass
                    ? 'bg-white/10 text-stone-300 hover:bg-white/20'
                    : 'bg-stone-200/60 text-stone-700 hover:bg-stone-300/60'
                }`}
              >
                {dt}
              </button>
            ))}
          </div>
        )}

        {/* 反馈提示条 */}
        {feedbackMsg && (
          <div
            className={`px-6 py-2 text-[12px] flex items-center justify-between ${
              isDarkGlass
                ? 'bg-amber-500/20 text-amber-200 border-b border-amber-400/20'
                : 'bg-stone-800 text-stone-50'
            }`}
          >
            <span>{feedbackMsg}</span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="opacity-75 hover:opacity-100 text-[11px] cursor-pointer whitespace-nowrap"
            >
              知道了
            </button>
          </div>
        )}

        {/* 主体内容区 */}
        <div
          className={`flex-1 overflow-y-auto p-6 space-y-5 ${
            isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
          }`}
        >
          {viewMode === 'snapshot' && existingSnapshot ? (
            /* 历史快照只读视图 */
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className={`p-4 rounded-2xl border space-y-2 ${cardSurface}`}>
                  <h3
                    className={`text-[13px] font-semibold flex items-center justify-between ${headingCls}`}
                  >
                    <span>当日已完成事项（快照）</span>
                    <span className={`font-mono-tabular ${mutedCls}`}>
                      {existingSnapshot.completedTasks.length}
                    </span>
                  </h3>
                  {existingSnapshot.completedTasks.length === 0 ? (
                    <p className={`text-[12px] ${mutedCls}`}>
                      快照记录中无已完成事项
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-[13px]">
                      {existingSnapshot.completedTasks.map((item) => (
                        <li
                          key={item.id}
                          className={`flex items-baseline gap-2 ${
                            isDarkGlass ? 'text-stone-200' : 'text-stone-700'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 translate-y-[2px]" />
                          <span className="flex-1">{item.title}</span>
                          <span className={`text-[11px] ${mutedCls}`}>
                            {item.categoryName}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className={`p-4 rounded-2xl border space-y-2 ${cardSurface}`}>
                  <h3
                    className={`text-[13px] font-semibold flex items-center justify-between ${headingCls}`}
                  >
                    <span>当日未完成事项（快照）</span>
                    <span className={`font-mono-tabular ${mutedCls}`}>
                      {existingSnapshot.uncompletedTasks.length}
                    </span>
                  </h3>
                  {existingSnapshot.uncompletedTasks.length === 0 ? (
                    <p className={`text-[12px] ${mutedCls}`}>全部事项均已完成</p>
                  ) : (
                    <ul className="space-y-1.5 text-[13px]">
                      {existingSnapshot.uncompletedTasks.map((item) => (
                        <li
                          key={item.id}
                          className={`flex items-baseline gap-2 ${
                            isDarkGlass ? 'text-stone-200' : 'text-stone-700'
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0 translate-y-[2px]" />
                          <span className="flex-1">
                            {item.title}
                            {item.dueDate && (
                              <span
                                className={`ml-1.5 text-[11px] font-mono-tabular ${mutedCls}`}
                              >
                                截止 {formatShortDdl(item.dueDate)}
                              </span>
                            )}
                          </span>
                          <span className={`text-[11px] ${mutedCls}`}>
                            {STATUS_LABELS[item.status]}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className={`p-4 rounded-2xl border space-y-2 ${cardSurface}`}>
                <h3 className={`text-[13px] font-semibold ${headingCls}`}>
                  次日（{nextDateStr}）最重要的三件事（快照）
                </h3>
                {existingSnapshot.tomorrowTopThree.length === 0 ? (
                  <p className={`text-[12px] ${mutedCls}`}>
                    保存时未指定次日三件重点
                  </p>
                ) : (
                  <ol className="space-y-1.5 text-[13px]">
                    {existingSnapshot.tomorrowTopThree.map((item, idx) => (
                      <li
                        key={item.id}
                        className={`flex items-center gap-2 ${
                          isDarkGlass ? 'text-stone-100' : 'text-stone-800'
                        }`}
                      >
                        <span className="font-mono-tabular text-[12px] text-amber-500 font-semibold">
                          0{idx + 1}.
                        </span>
                        <span>★ {item.title}</span>
                        <span className={`text-[11px] ${mutedCls}`}>
                          · {item.categoryName}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div
                className={`p-4 rounded-2xl border space-y-3 text-[13px] ${cardSurface}`}
              >
                <h3
                  className={`font-semibold flex items-center gap-1.5 ${headingCls}`}
                >
                  <FileText className="w-3.5 h-3.5" /> 复盘笔记（快照）
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <div className={`text-[11.5px] mb-1 ${mutedCls}`}>
                      今日收获与进展
                    </div>
                    <p className={`whitespace-pre-wrap ${headingCls}`}>
                      {existingSnapshot.gains || '—'}
                    </p>
                  </div>
                  <div>
                    <div className={`text-[11.5px] mb-1 ${mutedCls}`}>
                      问题与卡点
                    </div>
                    <p className={`whitespace-pre-wrap ${headingCls}`}>
                      {existingSnapshot.issues || '—'}
                    </p>
                  </div>
                  <div>
                    <div className={`text-[11.5px] mb-1 ${mutedCls}`}>
                      明日改进方向
                    </div>
                    <p className={`whitespace-pre-wrap ${headingCls}`}>
                      {existingSnapshot.improvements || '—'}
                    </p>
                  </div>
                </div>
                {existingSnapshot.freeNotes && (
                  <div
                    className={`pt-2 border-t ${
                      isDarkGlass ? 'border-white/10' : 'border-stone-200/70'
                    }`}
                  >
                    <div className={`text-[11.5px] mb-1 ${mutedCls}`}>补充总结</div>
                    <p className={`whitespace-pre-wrap ${headingCls}`}>
                      {existingSnapshot.freeNotes}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* 实时复盘与操作视图 */
            <>
              {/* 原生支持暗色与浅色主题的完成状态分布环形图与效率趋势折线 */}
              <div className={`p-3 rounded-2xl border ${cardSurface}`}>
                <TaskDistributionChart
                  tasks={liveTasksForDate}
                  allTasks={tasks}
                  categories={categories}
                  activeDateStr={selectedDate}
                  selectedStatus="completed"
                  onFilterStatus={() => {}}
                  selectedCategoryFilter="all"
                  onFilterCategory={() => {}}
                  isDarkGlass={isDarkGlass}
                  defaultOpen={true}
                />
              </div>

              {/* 1 & 2. 今日完成 vs 未完成与顺延 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 今日已完成 */}
                <div
                  className={`p-4 rounded-2xl border space-y-2.5 ${cardSurface}`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className={`text-[13px] font-semibold ${headingCls}`}>
                      1. 今天完成了什么
                    </h3>
                    <span className={`text-[12px] font-mono-tabular ${mutedCls}`}>
                      {liveCompletedTasks.length} 项
                    </span>
                  </div>
                  {liveCompletedTasks.length === 0 ? (
                    <p className={`text-[12px] py-2 ${mutedCls}`}>
                      当前日期暂无勾选完成的事项；右侧已完成项可直接点「补勾」。
                    </p>
                  ) : (
                    <ul
                      className={`space-y-1.5 text-[13px] max-h-44 overflow-y-auto pr-1 ${
                        isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
                      }`}
                    >
                      {liveCompletedTasks.map((t) => (
                        <li
                          key={t.id}
                          className={`flex items-baseline gap-2 ${
                            isDarkGlass ? 'text-stone-200' : 'text-stone-700'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 translate-y-[2px]" />
                          <span className="flex-1 break-words">{t.title}</span>
                          <span className={`text-[11px] shrink-0 ${mutedCls}`}>
                            {categoryMap.get(t.categoryId)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* 今日未完成 + 原位补勾完成 + 灵活顺延 */}
                <div
                  className={`p-4 rounded-2xl border space-y-2.5 ${cardSurface}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={`text-[13px] font-semibold ${headingCls}`}>
                      2. 未完成与顺延安排
                    </h3>
                    <span className={`text-[12px] font-mono-tabular ${mutedCls}`}>
                      {liveUncompletedTasks.length} 项未完
                    </span>
                  </div>

                  {liveUncompletedTasks.length === 0 ? (
                    <p className={`text-[12px] py-2 ${mutedCls}`}>
                      太棒了！当前日期计划内的事项已全部清零。
                    </p>
                  ) : (
                    <>
                      <p className={`text-[11.5px] ${mutedCls}`}>
                        已做完可点右侧「补勾」归入完成；勾选未完事项可批量顺延（保留原截止日期不变）。
                      </p>
                      <ul
                        className={`space-y-1.5 text-[13px] max-h-40 overflow-y-auto pr-1 ${
                          isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
                        }`}
                      >
                        {liveUncompletedTasks.map((t) => {
                          const checked = selectedDeferIds.includes(t.id);
                          return (
                            <li
                              key={t.id}
                              onClick={() => handleToggleDeferSelect(t.id)}
                              className={`flex items-start justify-between gap-2 p-1.5 rounded-lg cursor-pointer transition-colors ${
                                isDarkGlass
                                  ? 'hover:bg-white/[0.06]'
                                  : 'hover:bg-stone-100'
                              }`}
                            >
                              <div className="flex items-start gap-2 min-w-0 flex-1">
                                <span
                                  className={`mt-1 w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors ${
                                    checked
                                      ? 'bg-amber-500 border-amber-500 text-stone-950'
                                      : isDarkGlass
                                      ? 'border-stone-500 bg-black/25'
                                      : 'border-stone-300 bg-white'
                                  }`}
                                >
                                  {checked && (
                                    <CheckCircle2 className="w-3 h-3 stroke-[2.5]" />
                                  )}
                                </span>
                                <div className="flex-1 min-w-0">
                                  <span className={`${headingCls} break-words`}>
                                    {t.title}
                                  </span>
                                  <div
                                    className={`text-[11px] flex items-center gap-1.5 font-mono-tabular ${mutedCls}`}
                                  >
                                    <span>{STATUS_LABELS[t.status]}</span>
                                    <span>·</span>
                                    <span>{categoryMap.get(t.categoryId)}</span>
                                    {t.dueDate && (
                                      <>
                                        <span>·</span>
                                        <span>截止 {formatShortDdl(t.dueDate)}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {onToggleTaskComplete && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleTaskComplete(t.id);
                                    setSelectedDeferIds((prev) =>
                                      prev.filter((id) => id !== t.id)
                                    );
                                    showNotice(`已将「${t.title.slice(0, 14)}」标记为完成`);
                                  }}
                                  title="实际已完成，直接补勾"
                                  className={`px-2 py-0.5 rounded-md border text-[10.5px] font-medium inline-flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer ${
                                    isDarkGlass
                                      ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-300 hover:bg-emerald-500/22'
                                      : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  }`}
                                >
                                  <Check className="w-3 h-3" />
                                  <span>补勾</span>
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>

                      <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedDeferIds(
                                selectedDeferIds.length ===
                                  liveUncompletedTasks.length
                                  ? []
                                  : liveUncompletedTasks.map((t) => t.id)
                              )
                            }
                            className={`text-[11.5px] whitespace-nowrap cursor-pointer ${
                              isDarkGlass
                                ? 'text-stone-400 hover:text-white'
                                : 'text-stone-500 hover:text-stone-800'
                            }`}
                          >
                            {selectedDeferIds.length ===
                            liveUncompletedTasks.length
                              ? '取消全选'
                              : '全选'}
                          </button>

                          <select
                            value={deferOffsetMode}
                            onChange={(e) =>
                              setDeferOffsetMode(
                                e.target.value as
                                  | 'tomorrow'
                                  | 'plus2'
                                  | 'nextweek'
                              )
                            }
                            aria-label="选择顺延目标日期"
                            className={`px-2 py-0.5 rounded-lg border text-[11px] font-mono-tabular focus:outline-none ${inputCls}`}
                          >
                            <option value="tomorrow">明天 ({nextDateStr.slice(5)})</option>
                            <option value="plus2">
                              后天 ({addDaysStr(selectedDate, 2).slice(5)})
                            </option>
                            <option value="nextweek">
                              +7天 ({addDaysStr(selectedDate, 7).slice(5)})
                            </option>
                          </select>
                        </div>

                        <button
                          type="button"
                          disabled={selectedDeferIds.length === 0}
                          onClick={handleConfirmDefer}
                          className={`px-3 py-1 rounded-lg text-[11.5px] font-medium disabled:opacity-35 flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            isDarkGlass
                              ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                              : 'bg-stone-800 text-white hover:bg-stone-700'
                          }`}
                        >
                          <span>顺延 ({selectedDeferIds.length})</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* 3. 今日收获、问题与改进方向（带一键引导短语） */}
              <div className={`p-4 rounded-2xl border space-y-3 ${cardSurface}`}>
                <div className="flex items-center justify-between">
                  <h3 className={`text-[13px] font-semibold ${headingCls}`}>
                    3. 今日复盘：收获、问题与改进
                  </h3>
                  {existingDraft && (
                    <span className={`text-[11px] ${mutedCls}`}>
                      草稿已自动暂存
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[12.5px]">
                  <div className="flex flex-col gap-1.5">
                    <span
                      className={`font-medium ${
                        isDarkGlass ? 'text-stone-300' : 'text-stone-600'
                      }`}
                    >
                      今天的收获 / 进展
                    </span>
                    <textarea
                      rows={3}
                      value={gains}
                      onChange={(e) => updateDraftField('gains', e.target.value)}
                      placeholder="记录今天做成的事或新体会..."
                      className={`p-2 rounded-xl border focus:outline-none resize-none transition-colors ${inputCls}`}
                    />
                    <div className="flex flex-wrap gap-1">
                      {REFLECTION_STARTERS.gains.map((hint) => (
                        <button
                          key={hint}
                          type="button"
                          onClick={() => appendReflectionStarter('gains', hint)}
                          className={`text-[10.5px] px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                            isDarkGlass
                              ? 'border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-stone-400'
                              : 'border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600'
                          }`}
                        >
                          + {hint}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span
                      className={`font-medium ${
                        isDarkGlass ? 'text-stone-300' : 'text-stone-600'
                      }`}
                    >
                      遇到的问题 / 阻碍
                    </span>
                    <textarea
                      rows={3}
                      value={issues}
                      onChange={(e) =>
                        updateDraftField('issues', e.target.value)
                      }
                      placeholder="哪些事情卡住了？原因是什么？"
                      className={`p-2 rounded-xl border focus:outline-none resize-none transition-colors ${inputCls}`}
                    />
                    <div className="flex flex-wrap gap-1">
                      {REFLECTION_STARTERS.issues.map((hint) => (
                        <button
                          key={hint}
                          type="button"
                          onClick={() => appendReflectionStarter('issues', hint)}
                          className={`text-[10.5px] px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                            isDarkGlass
                              ? 'border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-stone-400'
                              : 'border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600'
                          }`}
                        >
                          + {hint}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <span
                      className={`font-medium ${
                        isDarkGlass ? 'text-stone-300' : 'text-stone-600'
                      }`}
                    >
                      明日改进与注意
                    </span>
                    <textarea
                      rows={3}
                      value={improvements}
                      onChange={(e) =>
                        updateDraftField('improvements', e.target.value)
                      }
                      placeholder="明天可以怎样调整节奏？"
                      className={`p-2 rounded-xl border focus:outline-none resize-none transition-colors ${inputCls}`}
                    />
                    <div className="flex flex-wrap gap-1">
                      {REFLECTION_STARTERS.improvements.map((hint) => (
                        <button
                          key={hint}
                          type="button"
                          onClick={() =>
                            appendReflectionStarter('improvements', hint)
                          }
                          className={`text-[10.5px] px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                            isDarkGlass
                              ? 'border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-stone-400'
                              : 'border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-600'
                          }`}
                        >
                          + {hint}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="flex flex-col gap-1 text-[12.5px]">
                  <span
                    className={`font-medium ${
                      isDarkGlass ? 'text-stone-300' : 'text-stone-600'
                    }`}
                  >
                    自由总结备注（可选）
                  </span>
                  <textarea
                    rows={2}
                    value={freeNotes}
                    onChange={(e) =>
                      updateDraftField('freeNotes', e.target.value)
                    }
                    placeholder="其他想记下来的想法..."
                    className={`p-2 rounded-xl border focus:outline-none resize-none transition-colors ${inputCls}`}
                  />
                </label>
              </div>

              {/* 4. 明天最重要的三件事 */}
              <div className={`p-4 rounded-2xl border space-y-3 ${cardSurface}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className={`text-[13px] font-semibold ${headingCls}`}>
                      4. 明天（{nextDateStr}）最重要的三件事
                    </h3>
                    <p className={`text-[11.5px] ${mutedCls}`}>
                      点击星标 ★ 设定明天优先推进的重点任务（最多 3 件，当前已选{' '}
                      <span className="font-mono-tabular font-semibold text-amber-500">
                        {liveTomorrowPriorities.length}/3
                      </span>
                      ）
                    </p>
                  </div>
                </div>

                {liveTomorrowTasks.length === 0 ? (
                  <p className={`text-[12px] ${mutedCls}`}>
                    明天暂未安排任务，可从上方顺延未完成任务，或在下方直接添加明日任务。
                  </p>
                ) : (
                  <ul
                    className={`space-y-1.5 text-[13px] max-h-40 overflow-y-auto pr-1 ${
                      isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
                    }`}
                  >
                    {liveTomorrowTasks.map((t) => (
                      <li
                        key={t.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl transition-colors ${
                          isDarkGlass
                            ? 'bg-black/25 hover:bg-white/[0.08]'
                            : 'bg-stone-100/70 hover:bg-stone-200/50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleTomorrowPriority(t.id)}
                            className={`p-1 rounded-md transition-colors cursor-pointer ${
                              t.isPriority
                                ? isDarkGlass
                                  ? 'text-amber-400 bg-amber-500/20'
                                  : 'text-amber-600 bg-amber-50'
                                : isDarkGlass
                                ? 'text-stone-400 hover:text-white'
                                : 'text-stone-400 hover:text-stone-700'
                            }`}
                            title={
                              t.isPriority
                                ? '取消明日重点'
                                : '设为明日重点（最多3件）'
                            }
                          >
                            <Star
                              className={`w-4 h-4 ${
                                t.isPriority ? 'fill-amber-500' : ''
                              }`}
                            />
                          </button>
                          <span className={`${headingCls} truncate`}>
                            {t.title}
                          </span>
                          {t.dueDate && (
                            <span
                              className={`text-[11px] font-mono-tabular shrink-0 ${mutedCls}`}
                            >
                              截止 {formatShortDdl(t.dueDate)}
                            </span>
                          )}
                        </div>
                        <span className={`text-[11px] shrink-0 ${mutedCls}`}>
                          {categoryMap.get(t.categoryId)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                <form
                  onSubmit={handleAddTomorrowTask}
                  className="flex items-center gap-2 pt-1 flex-wrap sm:flex-nowrap"
                >
                  <select
                    value={tomorrowNewCategory}
                    onChange={(e) => setTomorrowNewCategory(e.target.value)}
                    className={`px-2 py-1.5 rounded-xl border text-[12px] focus:outline-none ${inputCls}`}
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={tomorrowNewTitle}
                    onChange={(e) => setTomorrowNewTitle(e.target.value)}
                    placeholder={`直接添加明天 (${nextDateStr}) 的重点任务...`}
                    className={`flex-1 min-w-0 px-3 py-1.5 rounded-xl border text-[12.5px] focus:outline-none ${inputCls}`}
                  />
                  <button
                    type="submit"
                    className={`px-3 py-1.5 rounded-xl text-[12px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      isDarkGlass
                        ? 'bg-white/15 hover:bg-white/25 text-white'
                        : 'bg-stone-200/80 hover:bg-stone-300/80 text-stone-800'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" /> 添加到明天
                  </button>
                </form>
              </div>
            </>
          )}

          {/* 过去 7 天已完成任务详细清单与完成时间 */}
          <div ref={historySectionRef}>
            <CompletionHistoryPanel
              tasks={tasks}
              categories={categories}
              todayStr={todayStr}
              selectedReviewDate={selectedDate}
              onSelectReviewDate={(dateStr) => setSelectedDate(dateStr)}
              isDarkGlass={isDarkGlass}
            />
          </div>
        </div>

        {/* 底部操作栏：Markdown 复制/导出 + 保存快照 */}
        <div
          className={`px-6 py-3.5 border-t flex items-center justify-between gap-3 flex-wrap ${
            isDarkGlass
              ? 'border-white/10 bg-black/30'
              : 'border-stone-200/80 bg-white/60'
          }`}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              title="复制 Markdown 复盘总结"
              className={`px-2.5 py-1.5 rounded-xl border text-[12px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isDarkGlass
                  ? 'border-white/12 bg-white/[0.04] hover:bg-white/[0.1] text-stone-200'
                  : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-700'
              }`}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedReport ? '已复制' : '复制复盘'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              title="下载 .md 复盘文件"
              className={`px-2.5 py-1.5 rounded-xl border text-[12px] font-mono-tabular font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isDarkGlass
                  ? 'border-white/12 bg-white/[0.04] hover:bg-white/[0.1] text-stone-200'
                  : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-700'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>.md</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className={`px-3.5 py-1.5 rounded-xl text-[12.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isDarkGlass
                  ? 'text-stone-300 hover:bg-white/10'
                  : 'text-stone-600 hover:bg-stone-200/70'
              }`}
            >
              返回待办
            </button>
            {viewMode === 'live' && (
              <button
                type="button"
                onClick={handleSaveReviewSnapshot}
                className={`px-4 py-1.5 rounded-xl text-[12.5px] font-medium flex items-center gap-1.5 shadow-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isDarkGlass
                    ? 'bg-amber-500 text-stone-950 hover:bg-amber-400 font-semibold'
                    : 'bg-stone-900 text-white hover:bg-stone-800'
                }`}
              >
                <Save className="w-3.5 h-3.5" /> 保存总结快照
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
