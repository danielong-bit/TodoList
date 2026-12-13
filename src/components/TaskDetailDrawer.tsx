import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  motion,
  AnimatePresence,
  useReducedMotion,
  useMotionValue,
  animate,
  type PanInfo,
} from 'framer-motion';
import {
  Check,
  Star,
  X,
  Plus,
  ListTodo,
  Tag,
  Timer,
  Sparkles,
  Loader2,
  CalendarClock,
  ArrowUp,
  ArrowDown,
  XCircle,
  Trash2,
  Download,
  ArchiveRestore,
  StickyNote,
  MoreHorizontal,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Category,
  SubtaskItem,
  Task,
  TaskStatus,
  STATUS_LABELS,
  addDaysStr,
  exportCategoriesConfig,
  resolveCategoryColor,
} from '../types';
import { playSubtaskCheckSound } from '../sound';
import { QuickDateTimePicker } from './QuickDateTimePicker';
import {
  FLUID_SPRING_CRITICAL,
  FLUID_SPRING_SHEET,
  FLUID_SPRING_SNAPPY,
} from '../utils/fluidSpring';

interface TaskDetailDrawerProps {
  isOpen: boolean;
  task: Task;
  categories: Category[];
  todayStr: string;
  categoryColor: string;
  isDarkGlass: boolean;
  isFirst: boolean;
  isLast: boolean;
  isFocusing: boolean;
  isArchived: boolean;
  isAiDecomposing: boolean;
  soundEnabled: boolean;
  allAvailableTags: string[];
  createdInfoText: string;
  onClose: () => void;
  onToggleComplete: () => void;
  onTogglePriority: () => void;
  onSave: (
    updates: Partial<
      Pick<
        Task,
        | 'title'
        | 'note'
        | 'subtasks'
        | 'categoryId'
        | 'status'
        | 'plannedDate'
        | 'dueDate'
        | 'startTime'
        | 'endTime'
        | 'isPriority'
        | 'tags'
      >
    >
  ) => void;
  onMoveOrder: (direction: 'up' | 'down') => void;
  onDeleteTask: () => void;
  onStartFocus?: () => void;
  onAiDecompose?: () => void;
  onUnarchiveTask?: () => void;
}

export const TaskDetailDrawer: React.FC<TaskDetailDrawerProps> = ({
  isOpen,
  task,
  categories,
  todayStr,
  categoryColor,
  isDarkGlass,
  isFirst,
  isLast,
  isFocusing,
  isArchived,
  isAiDecomposing,
  soundEnabled,
  allAvailableTags,
  createdInfoText,
  onClose,
  onToggleComplete,
  onTogglePriority,
  onSave,
  onMoveOrder,
  onDeleteTask,
  onStartFocus,
  onAiDecompose,
  onUnarchiveTask,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const [editTitle, setEditTitle] = useState(task.title);
  const [editNote, setEditNote] = useState(task.note || '');
  const [editSubtasks, setEditSubtasks] = useState<SubtaskItem[]>(task.subtasks || []);
  const [editSubtaskInput, setEditSubtaskInput] = useState('');
  const [editCategoryId, setEditCategoryId] = useState(task.categoryId);
  const [editStatus, setEditStatus] = useState<TaskStatus>(task.status);
  const [editPlannedDate, setEditPlannedDate] = useState(task.plannedDate);
  const [editDueDate, setEditDueDate] = useState(task.dueDate || '');
  const [editStartTime, setEditStartTime] = useState(task.startTime || '');
  const [editEndTime, setEditEndTime] = useState(task.endTime || '');
  const [editTags, setEditTags] = useState<string[]>(task.tags || []);
  const [editTagInput, setEditTagInput] = useState('');
  const [showMoreActions, setShowMoreActions] = useState(false);

  // 打开抽屉时重置本地草稿状态
  useEffect(() => {
    if (!isOpen) return;
    setEditTitle(task.title);
    setEditNote(task.note || '');
    setEditSubtasks(task.subtasks || []);
    setEditSubtaskInput('');
    setEditCategoryId(task.categoryId);
    setEditStatus(task.status);
    setEditPlannedDate(task.plannedDate);
    setEditDueDate(task.dueDate || '');
    setEditStartTime(task.startTime || '');
    setEditEndTime(task.endTime || '');
    setEditTags(task.tags || []);
    setEditTagInput('');
    setShowMoreActions(false);
  }, [isOpen, task.id]);

  // 当抽屉打开期间外部（例如 AI 拆解）新增子步骤或切换状态时同步显示
  const prevExternalSubtasksLenRef = useRef(task.subtasks?.length || 0);
  useEffect(() => {
    const extLen = task.subtasks?.length || 0;
    if (isOpen && extLen > prevExternalSubtasksLenRef.current) {
      setEditSubtasks(task.subtasks || []);
    }
    prevExternalSubtasksLenRef.current = extLen;
  }, [isOpen, task.subtasks]);

  useEffect(() => {
    if (isOpen) {
      setEditStatus(task.status);
    }
  }, [isOpen, task.status]);

  // 全局 Esc 关闭与 Cmd/Ctrl+Enter 快速保存
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        submitChanges();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  });

  const parseAndAppendTags = (raw: string, baseTags: string[]): string[] => {
    const tokens = raw
      .split(/[,，\s]+/)
      .map((s) => s.trim().replace(/^#+/, ''))
      .filter(Boolean);
    if (tokens.length === 0) return baseTags;
    const next = [...baseTags];
    for (const token of tokens) {
      if (!next.includes(token)) {
        next.push(token);
      }
    }
    return next;
  };

  const handleAddSubtask = () => {
    const clean = editSubtaskInput.trim();
    if (!clean) return;
    setEditSubtasks((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: clean,
        done: false,
      },
    ]);
    setEditSubtaskInput('');
  };

  const handleToggleSubtask = (subId: string) => {
    playSubtaskCheckSound(soundEnabled);
    setEditSubtasks((prev) =>
      prev.map((item) => (item.id === subId ? { ...item, done: !item.done } : item))
    );
  };

  const handleAddTag = (raw?: string) => {
    const source = raw ?? editTagInput;
    const next = parseAndAppendTags(source, editTags);
    setEditTags(next);
    if (raw === undefined) {
      setEditTagInput('');
    }
  };

  const submitChanges = () => {
    const trimmed = editTitle.trim();
    if (!trimmed) {
      titleInputRef.current?.focus();
      return;
    }
    const finalTags = editTagInput.trim()
      ? parseAndAppendTags(editTagInput, editTags)
      : editTags;
    const finalSubtasks = editSubtaskInput.trim()
      ? [
          ...editSubtasks,
          {
            id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            title: editSubtaskInput.trim(),
            done: false,
          },
        ]
      : editSubtasks;

    onSave({
      title: trimmed,
      note: editNote.trim() ? editNote.trim() : undefined,
      subtasks: finalSubtasks.length > 0 ? finalSubtasks : undefined,
      categoryId: editCategoryId,
      status: editStatus,
      plannedDate: editPlannedDate || todayStr,
      dueDate: editDueDate ? editDueDate : undefined,
      startTime: editStartTime ? editStartTime : undefined,
      endTime: editEndTime ? editEndTime : undefined,
      tags: finalTags.length > 0 ? finalTags : undefined,
    });
    onClose();
  };

  const completedSubtaskCount = editSubtasks.filter((s) => s.done).length;
  const totalSubtaskCount = editSubtasks.length;
  const subtaskProgressPct =
    totalSubtaskCount > 0
      ? Math.round((completedSubtaskCount / totalSubtaskCount) * 100)
      : 0;

  const selectedCategory = categories.find((c) => c.id === editCategoryId);
  const activeAccentColor = resolveCategoryColor(
    selectedCategory?.color || categoryColor || '#4A6B82',
    isDarkGlass,
    '#262B35'
  );

  const tagSuggestions = Array.from(
    new Set([...allAvailableTags, '高频', '加急', '深度专注', '灵感', '跟进'])
  )
    .filter((t) => !editTags.includes(t))
    .slice(0, 8);

  const isDone = editStatus === 'completed';
  const drawerX = useMotionValue(0);

  useEffect(() => {
    if (isOpen) {
      drawerX.set(0);
    }
  }, [isOpen, task.id, drawerX]);

  const handleDrawerDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    const velocityX = info.velocity.x;
    const offsetX = info.offset.x;
    // 向右拖过 96px 或以较快速度右甩 (>480px/s) 即携带松手速度关闭；否则带松手速度弹性回弹归位
    if (offsetX > 96 || (velocityX > 480 && offsetX > 24)) {
      onClose();
    } else {
      animate(drawerX, 0, {
        ...FLUID_SPRING_SHEET,
        velocity: velocityX,
      });
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[120] flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`编辑任务：${task.title}`}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* 柔和背景遮罩：降低列表视觉干扰，聚焦当前任务详情 */}
          <motion.div
            key="task-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.1 : 0.2 }}
            onClick={onClose}
            className={`absolute inset-0 ${
              isDarkGlass
                ? 'bg-[#12141A]/56 backdrop-blur-[2px]'
                : 'bg-stone-900/22 backdrop-blur-[2px]'
            }`}
          />

          {/* 右侧滑出专注任务编辑面板：ζ=1 临界阻尼滑入 + 支持向右拖拽/轻甩关闭与左边界橡皮筋回弹 */}
          <motion.aside
            key={`task-drawer-sheet-${task.id}`}
            style={prefersReducedMotion ? undefined : { x: drawerX }}
            drag={prefersReducedMotion ? false : 'x'}
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={{ left: 0.14, right: 0.55 }}
            dragMomentum={false}
            onDragEnd={handleDrawerDragEnd}
            initial={prefersReducedMotion ? { opacity: 0 } : { x: '100%', opacity: 0.94 }}
            animate={{ x: 0, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { x: '100%', opacity: 0.94 }}
            transition={
              prefersReducedMotion ? { duration: 0.14 } : FLUID_SPRING_CRITICAL
            }
            className={`relative z-10 h-full w-full max-w-[430px] flex flex-col rounded-l-2xl border-l overflow-hidden ${
              isDarkGlass
                ? 'qd-dark-theme bg-[#262B35] border-white/14 text-stone-100 shadow-[-12px_0_36px_rgba(0,0,0,0.38)]'
                : 'bg-[#FAF9F6] border-stone-200/90 text-[#1F1E1B] shadow-[-12px_0_32px_rgba(24,24,22,0.10)]'
            }`}
          >
            {/* 顶部精简工具栏 */}
            <div
              className={`flex items-center justify-between gap-2 px-5 py-3.5 border-b shrink-0 ${
                isDarkGlass ? 'border-white/10' : 'border-stone-200/80'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    const nextStatus: TaskStatus = isDone ? 'todo' : 'completed';
                    setEditStatus(nextStatus);
                    onToggleComplete();
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                    isDone
                      ? isDarkGlass
                        ? 'bg-[#2DD4BF]/20 text-[#5EEAD4] border border-[#2DD4BF]/35'
                        : 'bg-[#0F766E]/10 text-[#0F766E] border border-[#0F766E]/25'
                      : isDarkGlass
                      ? 'bg-[#2D3340] hover:bg-[#343B4A] text-stone-200 border border-white/12'
                      : 'bg-white hover:bg-stone-100 text-stone-700 border border-stone-200/90'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center ${
                      isDone
                        ? isDarkGlass
                          ? 'bg-[#2DD4BF] border-[#2DD4BF] text-stone-950'
                          : 'bg-[#0F766E] border-[#0F766E] text-white'
                        : 'border-stone-400'
                    }`}
                  >
                    {isDone && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </span>
                  <span>{isDone ? '已完成' : '标记完成'}</span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePriority}
                  title={task.isPriority ? '取消今日重点' : '设为今日重点'}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                    task.isPriority
                      ? isDarkGlass
                        ? 'bg-white/14 text-white border border-white/20'
                        : 'bg-stone-900 text-white border border-stone-900'
                      : isDarkGlass
                      ? 'text-stone-400 hover:text-stone-100 hover:bg-white/[0.08]'
                      : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${task.isPriority ? 'fill-current' : ''}`} />
                  <span>{task.isPriority ? '重点' : '设重点'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMoreActions((v) => !v)}
                  title="更多任务操作"
                  aria-label="更多任务操作"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    showMoreActions
                      ? isDarkGlass
                        ? 'bg-white/16 text-white'
                        : 'bg-stone-200/90 text-stone-900'
                      : isDarkGlass
                      ? 'text-stone-400 hover:text-white hover:bg-white/10'
                      : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
                  }`}
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  title="关闭详情 (Esc)"
                  aria-label="关闭详情"
                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                    isDarkGlass
                      ? 'text-stone-400 hover:text-white hover:bg-white/10'
                      : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
                  }`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 顶部按需展开的快捷更多操作条 */}
            <AnimatePresence initial={false}>
              {showMoreActions && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={FLUID_SPRING_SNAPPY}
                  className={`overflow-hidden border-b shrink-0 ${
                    isDarkGlass
                      ? 'bg-[#2D3340]/90 border-white/12'
                      : 'bg-stone-100/75 border-stone-200/80'
                  }`}
                >
                  <div className="px-5 py-2.5 flex flex-wrap items-center gap-1.5 text-[12px]">
                    <button
                      type="button"
                      disabled={isFirst}
                      onClick={() => onMoveOrder('up')}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer disabled:opacity-35 ${
                        isDarkGlass
                          ? 'text-stone-300 hover:bg-white/10'
                          : 'text-stone-700 hover:bg-black/[0.06]'
                      }`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      <span>上移</span>
                    </button>
                    <button
                      type="button"
                      disabled={isLast}
                      onClick={() => onMoveOrder('down')}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer disabled:opacity-35 ${
                        isDarkGlass
                          ? 'text-stone-300 hover:bg-white/10'
                          : 'text-stone-700 hover:bg-black/[0.06]'
                      }`}
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                      <span>下移</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => exportCategoriesConfig(categories)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                        isDarkGlass
                          ? 'text-stone-300 hover:bg-white/10'
                          : 'text-stone-700 hover:bg-black/[0.06]'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>导出分类</span>
                    </button>
                    {isArchived && onUnarchiveTask && (
                      <button
                        type="button"
                        onClick={() => {
                          onUnarchiveTask();
                          onClose();
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          isDarkGlass
                            ? 'text-stone-300 hover:bg-white/10'
                            : 'text-stone-700 hover:bg-black/[0.06]'
                        }`}
                      >
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        <span>取消归档</span>
                      </button>
                    )}
                    {task.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => {
                          onSave({ status: 'cancelled' });
                          onClose();
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          isDarkGlass
                            ? 'text-stone-300 hover:bg-white/10'
                            : 'text-stone-700 hover:bg-black/[0.06]'
                        }`}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>取消任务</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onDeleteTask();
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md transition-colors cursor-pointer ${
                        isDarkGlass
                          ? 'text-rose-300 hover:bg-rose-500/20'
                          : 'text-rose-700 hover:bg-rose-100/80'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>永久删除</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 专注任务主体滚动区 */}
            <form
              id={`task-detail-form-${task.id}`}
              onSubmit={(e) => {
                e.preventDefault();
                submitChanges();
              }}
              className="flex-1 overflow-y-auto px-5 py-5 space-y-6"
            >
              {/* 1. 核心标题与专注附注区 */}
              <section className="space-y-3">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: activeAccentColor }}
                    className="w-1 self-stretch min-h-[28px] rounded-full shrink-0 mt-1"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <input
                      ref={titleInputRef}
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="输入任务标题..."
                      autoFocus
                      className={`w-full bg-transparent text-[20px] font-semibold tracking-tight leading-snug focus:outline-none ${
                        isDone ? 'line-through opacity-65' : ''
                      } ${
                        isDarkGlass
                          ? 'text-white placeholder:text-stone-400'
                          : 'text-[#1B1A18] placeholder:text-stone-400'
                      }`}
                    />
                    <div className="text-[12px] text-stone-400">
                      {createdInfoText}
                    </div>
                  </div>
                </div>

                <div className="pl-4">
                  <div
                    className={`flex items-center gap-1.5 text-[12px] font-medium mb-1.5 ${
                      isDarkGlass ? 'text-stone-300' : 'text-stone-500'
                    }`}
                  >
                    <StickyNote className="w-3.5 h-3.5 opacity-75" />
                    <span>详细备忘与上下文</span>
                  </div>
                  <textarea
                    rows={3}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="记录关键要点、参考链接或执行思路..."
                    className={`w-full px-3 py-2 rounded-xl text-[14px] leading-relaxed resize-none focus:outline-none transition-colors border ${
                      isDarkGlass
                        ? 'bg-[#2D3340] border-white/12 text-stone-100 placeholder:text-stone-400 focus:bg-[#343B4A] focus:border-white/25'
                        : 'bg-white border-stone-200/90 text-stone-800 placeholder:text-stone-400 focus:border-stone-400'
                    }`}
                  />
                </div>
              </section>

              {/* 2. 快捷操作条：统一暖灰次级按键，不与底部主保存按钮争抢焦点 */}
              {!isDone && editStatus !== 'cancelled' && (
                <section className="flex flex-wrap items-center gap-2">
                  {onStartFocus && (
                    <button
                      type="button"
                      onClick={() => {
                        onStartFocus();
                        onClose();
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer border ${
                        isFocusing
                          ? isDarkGlass
                            ? 'bg-[#2DD4BF]/20 text-[#5EEAD4] border-[#2DD4BF]/35'
                            : 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/25'
                          : isDarkGlass
                          ? 'bg-[#2D3340] hover:bg-[#343B4A] text-stone-200 border-white/12'
                          : 'bg-white hover:bg-stone-100 text-stone-700 border-stone-200/90'
                      }`}
                    >
                      <Timer className="w-3.5 h-3.5 opacity-80" />
                      <span>{isFocusing ? '正在专注中' : '开启 25 分钟专注'}</span>
                    </button>
                  )}

                  {onAiDecompose && (
                    <button
                      type="button"
                      disabled={isAiDecomposing}
                      onClick={onAiDecompose}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-60 border ${
                        isDarkGlass
                          ? 'bg-[#2D3340] hover:bg-[#343B4A] text-stone-200 border-white/12'
                          : 'bg-white hover:bg-stone-100 text-stone-700 border-stone-200/90'
                      }`}
                    >
                      {isAiDecomposing ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5 opacity-80" />
                      )}
                      <span>{isAiDecomposing ? 'AI 拆解中...' : 'AI 拆解步骤'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setEditPlannedDate((d) => addDaysStr(d || todayStr, 1))}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer border ${
                      isDarkGlass
                        ? 'bg-[#2D3340] hover:bg-[#343B4A] text-stone-200 border-white/12'
                        : 'bg-white hover:bg-stone-100 text-stone-700 border-stone-200/90'
                    }`}
                  >
                    <CalendarClock className="w-3.5 h-3.5 opacity-80" />
                    <span>顺延 +1 天</span>
                  </button>
                </section>
              )}

              {/* 3. 任务子步骤进度展示与编辑 */}
              <section
                className={`pt-4 border-t space-y-3 ${
                  isDarkGlass ? 'border-white/10' : 'border-stone-200/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[14px] font-semibold">
                    <ListTodo className="w-4 h-4 opacity-70" />
                    <span>子步骤进度</span>
                  </div>
                  <div className="flex items-center gap-2 text-[12px]">
                    {totalSubtaskCount > 0 ? (
                      <>
                        <span
                          className={`font-mono-tabular ${
                            subtaskProgressPct === 100
                              ? isDarkGlass
                                ? 'text-[#5EEAD4] font-semibold'
                                : 'text-[#0F766E] font-semibold'
                              : isDarkGlass
                              ? 'text-stone-300'
                              : 'text-stone-600'
                          }`}
                        >
                          {completedSubtaskCount}/{totalSubtaskCount}
                        </span>
                        <span
                          className={`font-mono-tabular ${
                            subtaskProgressPct === 100
                              ? isDarkGlass
                                ? 'text-[#5EEAD4]'
                                : 'text-[#0F766E]'
                              : isDarkGlass
                              ? 'text-stone-400'
                              : 'text-stone-500'
                          }`}
                        >
                          {subtaskProgressPct}%
                        </span>
                      </>
                    ) : (
                      <span className="text-stone-400">
                        尚未拆解步骤
                      </span>
                    )}
                  </div>
                </div>

                {/* 单一强调色进度条 */}
                <div
                  className={`h-1.5 w-full rounded-full overflow-hidden ${
                    isDarkGlass ? 'bg-[#343B4A]' : 'bg-stone-200/80'
                  }`}
                >
                  <motion.div
                    initial={false}
                    animate={{ width: `${subtaskProgressPct}%` }}
                    transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                    className="h-full rounded-full"
                    style={{
                      backgroundColor: isDarkGlass ? '#2DD4BF' : '#0F766E',
                    }}
                  />
                </div>

                {/* 拆掉子步骤外层嵌套边框，使用干净分隔线排布 */}
                {editSubtasks.length > 0 && (
                  <ul
                    className={`divide-y ${
                      isDarkGlass ? 'divide-white/[0.07]' : 'divide-stone-200/70'
                    }`}
                  >
                    {editSubtasks.map((sub, index) => (
                      <li
                        key={sub.id}
                        className={`group/sub flex items-center gap-2.5 py-2 px-1 rounded-lg text-[14px] transition-colors ${
                          isDarkGlass
                            ? 'hover:bg-white/[0.04]'
                            : 'hover:bg-stone-100/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleSubtask(sub.id)}
                          aria-label={sub.done ? '取消完成该步骤' : '标记步骤完成'}
                          className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            sub.done
                              ? isDarkGlass
                                ? 'bg-[#14B8A6] border-[#14B8A6] text-stone-950'
                                : 'bg-[#0F766E] border-[#0F766E] text-white'
                              : isDarkGlass
                              ? 'border-white/30 hover:border-white'
                              : 'border-stone-300 hover:border-stone-600 bg-white'
                          }`}
                        >
                          {sub.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </button>
                        <span className="text-[12px] font-mono-tabular shrink-0 text-stone-400">
                          {index + 1}.
                        </span>
                        <input
                          type="text"
                          value={sub.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEditSubtasks((prev) =>
                              prev.map((item) =>
                                item.id === sub.id ? { ...item, title: val } : item
                              )
                            );
                          }}
                          className={`flex-1 min-w-0 bg-transparent text-[14px] focus:outline-none ${
                            sub.done
                              ? 'line-through opacity-55'
                              : isDarkGlass
                              ? 'text-stone-100'
                              : 'text-stone-800'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditSubtasks((prev) => prev.filter((item) => item.id !== sub.id))
                          }
                          title="移除此步骤"
                          className={`opacity-0 group-hover/sub:opacity-80 hover:!opacity-100 p-0.5 rounded transition-opacity cursor-pointer ${
                            isDarkGlass
                              ? 'text-stone-300 hover:text-rose-300'
                              : 'text-stone-400 hover:text-rose-600'
                          }`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={editSubtaskInput}
                    onChange={(e) => setEditSubtaskInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="添加新的可执行步骤，按 Enter 确认..."
                    className={`flex-1 min-w-0 px-3 py-1.5 rounded-lg text-[14px] focus:outline-none transition-colors border ${
                      isDarkGlass
                        ? 'bg-[#2D3340] border-white/14 text-stone-100 placeholder:text-stone-400 focus:bg-[#343B4A] focus:border-white/30'
                        : 'bg-white border-stone-200 text-stone-800 placeholder:text-stone-400 focus:border-stone-400'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 transition-colors cursor-pointer border ${
                      isDarkGlass
                        ? 'bg-[#2D3340] hover:bg-[#343B4A] text-stone-100 border-white/14'
                        : 'bg-stone-100 hover:bg-stone-200 text-stone-800 border-stone-200'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>添加</span>
                  </button>
                </div>
              </section>

              {/* 4. 标签管理区（统一暖灰，零彩色胶囊干扰） */}
              <section
                className={`pt-4 border-t space-y-2.5 ${
                  isDarkGlass ? 'border-white/10' : 'border-stone-200/80'
                }`}
              >
                <div className="flex items-center justify-between text-[14px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Tag className="w-3.5 h-3.5 opacity-70" />
                    <span>标签管理</span>
                  </span>
                  {editTags.length > 0 && (
                    <div className="flex items-center gap-2 text-[12px]">
                      <span className={isDarkGlass ? 'text-stone-400' : 'text-stone-500'}>
                        已选 <span className="font-mono-tabular">{editTags.length}</span> 个
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditTags([])}
                        className={`cursor-pointer transition-colors ${
                          isDarkGlass
                            ? 'text-stone-400 hover:text-stone-100'
                            : 'text-stone-500 hover:text-stone-900'
                        }`}
                      >
                        清空
                      </button>
                    </div>
                  )}
                </div>

                {editTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {editTags.map((tag) => (
                      <span
                        key={tag}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] font-medium border ${
                          isDarkGlass
                            ? 'bg-[#2D3340] text-stone-200 border-white/12'
                            : 'bg-stone-100 text-stone-700 border-stone-200/80'
                        }`}
                      >
                        <span>#{tag}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditTags((prev) => prev.filter((item) => item !== tag))
                          }
                          title={`移除标签 #${tag}`}
                          className="rounded hover:bg-black/10 p-0.5 cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={editTagInput}
                    onChange={(e) => setEditTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleAddTag();
                      }
                    }}
                    placeholder="输入标签名按 Enter 添加（支持逗号分隔）"
                    className={`flex-1 min-w-0 px-3 py-1.5 rounded-lg text-[14px] focus:outline-none transition-colors border ${
                      isDarkGlass
                        ? 'bg-[#2D3340] border-white/14 text-stone-100 placeholder:text-stone-400 focus:bg-[#343B4A] focus:border-white/30'
                        : 'bg-white border-stone-200 text-stone-800 placeholder:text-stone-400 focus:border-stone-400'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => handleAddTag()}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-medium shrink-0 transition-colors cursor-pointer border ${
                      isDarkGlass
                        ? 'bg-[#2D3340] hover:bg-[#343B4A] text-stone-100 border-white/14'
                        : 'bg-stone-100 hover:bg-stone-200 text-stone-800 border-stone-200'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>添加</span>
                  </button>
                </div>

                {tagSuggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[12px] text-stone-400">快速选用:</span>
                    {tagSuggestions.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleAddTag(tag)}
                        className={`text-[12px] px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                          isDarkGlass
                            ? 'text-stone-400 hover:text-stone-100 hover:bg-white/[0.08]'
                            : 'text-stone-500 hover:text-stone-900 hover:bg-stone-100'
                        }`}
                      >
                        +#{tag}
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* 5. 分类、状态与日期时间规划 */}
              <section
                className={`pt-4 border-t space-y-3 ${
                  isDarkGlass ? 'border-white/10' : 'border-stone-200/80'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[14px] font-semibold">
                  <SlidersHorizontal className="w-3.5 h-3.5 opacity-70" />
                  <span>属性与日程安排</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-[12px]">
                  <label
                    className={`flex flex-col gap-1 min-w-0 ${
                      isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                    }`}
                  >
                    <span>所属分类</span>
                    <select
                      value={editCategoryId}
                      onChange={(e) => setEditCategoryId(e.target.value)}
                      className={`w-full min-w-0 px-2.5 py-1.5 rounded-lg text-[14px] focus:outline-none transition-colors border ${
                        isDarkGlass
                          ? 'bg-[#2D3340] border-white/14 text-stone-100 focus:border-white/30'
                          : 'bg-white border-stone-200 text-stone-800 focus:border-stone-400'
                      }`}
                    >
                      {categories.map((c) => (
                        <option
                          key={c.id}
                          value={c.id}
                          className={isDarkGlass ? 'bg-[#262B35] text-stone-100' : ''}
                        >
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label
                    className={`flex flex-col gap-1 min-w-0 ${
                      isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                    }`}
                  >
                    <span>当前状态</span>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as TaskStatus)}
                      className={`w-full min-w-0 px-2.5 py-1.5 rounded-lg text-[14px] focus:outline-none transition-colors border ${
                        isDarkGlass
                          ? 'bg-[#2D3340] border-white/14 text-stone-100 focus:border-white/30'
                          : 'bg-white border-stone-200 text-stone-800 focus:border-stone-400'
                      }`}
                    >
                      {(['todo', 'pending', 'completed', 'cancelled'] as TaskStatus[]).map((st) => (
                        <option
                          key={st}
                          value={st}
                          className={isDarkGlass ? 'bg-[#262B35] text-stone-100' : ''}
                        >
                          {STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <QuickDateTimePicker
                  todayStr={todayStr}
                  activeDateStr={editPlannedDate || todayStr}
                  plannedDate={editPlannedDate}
                  onChangePlannedDate={(next) => setEditPlannedDate(next)}
                  dueDate={editDueDate}
                  onChangeDueDate={(next) => setEditDueDate(next)}
                  startTime={editStartTime}
                  endTime={editEndTime}
                  onChangeTimeSlot={(nextStart, nextEnd) => {
                    setEditStartTime(nextStart);
                    setEditEndTime(nextEnd);
                  }}
                  isDarkGlass={isDarkGlass}
                />
              </section>
            </form>

            {/* 底部固定操作栏：全页唯一强调色留给主保存按钮 */}
            <div
              className={`px-5 py-3 border-t flex items-center justify-between gap-3 shrink-0 ${
                isDarkGlass
                  ? 'border-white/12 bg-[#222730]'
                  : 'border-stone-200/80 bg-white'
              }`}
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onDeleteTask();
                  }}
                  title="永久删除此任务"
                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12px] transition-colors cursor-pointer ${
                    isDarkGlass
                      ? 'text-rose-300/90 hover:text-rose-200 hover:bg-rose-500/15'
                      : 'text-rose-600/85 hover:text-rose-700 hover:bg-rose-50'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>删除</span>
                </button>
                <span className="hidden sm:inline text-[12px] text-stone-400">
                  ⌘Enter 保存
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className={`px-3 py-1.5 rounded-lg text-[14px] font-medium transition-colors cursor-pointer ${
                    isDarkGlass
                      ? 'text-stone-300 hover:bg-white/10'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  取消
                </button>
                <button
                  type="submit"
                  form={`task-detail-form-${task.id}`}
                  className={`px-4 py-1.5 rounded-lg text-[14px] font-semibold transition-colors cursor-pointer ${
                    isDarkGlass
                      ? 'bg-[#14B8A6] text-stone-950 hover:bg-[#2DD4BF]'
                      : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                  }`}
                >
                  保存修改
                </button>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
