import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  Check,
  Star,
  MoreHorizontal,
  Timer,
  GripVertical,
  Archive,
  ArchiveRestore,
  StickyNote,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Loader2,
} from 'lucide-react';
import {
  Category,
  Task,
  TaskStatus,
  formatShortDdl,
  getCategoryAccentStyle,
  isTaskOverdue,
  isCompletedTaskOlderThan7Days,
} from '../types';
import { playSubtaskCheckSound, playTaskCompleteSound } from '../sound';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import {
  FLUID_SPRING_LIST,
  FLUID_SPRING_SNAPPY,
  createFramerSpring,
} from '../utils/fluidSpring';

function formatTaskCreationInfo(createdAt?: string): string {
  if (!createdAt) return '创建时间未记录';
  try {
    const d = new Date(createdAt);
    if (isNaN(d.getTime())) {
      return `创建于 ${createdAt.slice(0, 10)}`;
    }
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `创建于 ${year}-${month}-${day} ${hours}:${mins}`;
  } catch {
    return `创建于 ${createdAt.slice(0, 10)}`;
  }
}

interface TaskItemProps {
  task: Task;
  categories: Category[];
  todayStr: string;
  isFirst: boolean;
  isLast: boolean;
  onToggleComplete: (taskId: string, options?: { skipSound?: boolean }) => void;
  onTogglePriority: (taskId: string) => void;
  onUpdateTask: (
    taskId: string,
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
  onMoveOrder: (taskId: string, direction: 'up' | 'down') => void;
  onDeleteTask: (taskId: string) => void;
  onEditingStateChange: (isEditing: boolean) => void;
  isBatchMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (taskId: string) => void;
  isFocusing?: boolean;
  onStartFocus?: (task: Task) => void;
  searchQuery?: string;
  allAvailableTags?: string[];
  activeTagFilter?: string | null;
  onTagClick?: (tag: string) => void;
  isDragging?: boolean;
  dragOverPosition?: 'before' | 'after' | null;
  onDragStartItem?: (e: React.DragEvent<HTMLDivElement>, taskId: string) => void;
  onDragOverItem?: (e: React.DragEvent<HTMLDivElement>, taskId: string) => void;
  onDragLeaveItem?: (e: React.DragEvent<HTMLDivElement>, taskId: string) => void;
  onDropItem?: (e: React.DragEvent<HTMLDivElement>, taskId: string) => void;
  onDragEndItem?: (e: React.DragEvent<HTMLDivElement>) => void;
  onUnarchiveTask?: (taskId: string) => void;
  isDarkGlass?: boolean;
  isJustDropped?: boolean;
  currencySymbol?: string;
  soundEnabled?: boolean;
  isKeyboardFocused?: boolean;
  externalEditNonce?: number;
  onAiDecompose?: (task: Task) => void;
  isAiDecomposing?: boolean;
  entranceDelay?: number;
}

export const TaskItem: React.FC<TaskItemProps> = ({
  task,
  categories,
  todayStr,
  isFirst,
  isLast,
  onToggleComplete,
  onTogglePriority,
  onUpdateTask,
  onMoveOrder,
  onDeleteTask,
  onEditingStateChange,
  isBatchMode = false,
  isSelected = false,
  onToggleSelect,
  isFocusing = false,
  onStartFocus,
  searchQuery = '',
  allAvailableTags = [],
  activeTagFilter = null,
  onTagClick,
  isDragging = false,
  dragOverPosition = null,
  onDragStartItem,
  onDragOverItem,
  onDragLeaveItem,
  onDropItem,
  onDragEndItem,
  onUnarchiveTask,
  isDarkGlass = false,
  isJustDropped = false,
  currencySymbol = '$',
  soundEnabled = true,
  isKeyboardFocused = false,
  externalEditNonce = 0,
  onAiDecompose,
  isAiDecomposing = false,
  entranceDelay = 0,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const hasEnteredRef = useRef(false);
  const initialDelayRef = useRef(entranceDelay);
  useEffect(() => {
    hasEnteredRef.current = true;
  }, []);

  const [isEditing, setIsEditing] = useState(false);
  const [isSubtasksExpanded, setIsSubtasksExpanded] = useState(false);
  const isEditingRef = useRef(false);
  isEditingRef.current = isEditing;

  useEffect(() => {
    return () => {
      if (isEditingRef.current) {
        onEditingStateChange(false);
      }
    };
  }, []);

  // 勾选完成时的缩放回弹与 Framer Motion 旋转微粒子飞溅状态
  interface CompletionParticle {
    id: number;
    kind: 'spark' | 'star4' | 'diamond' | 'streak' | 'ringlet' | 'shard';
    dx: number;
    dy: number;
    angleDeg: number;
    distance: number;
    color: string;
    size: number;
    delay: number;
    duration: number;
    rotateTo: number;
  }

  interface PerimeterSparkle {
    id: number;
    leftPct: number;
    topPct: number;
    dx: number;
    dy: number;
    size: number;
    color: string;
    delay: number;
    duration: number;
    shape: 'dot' | 'star4' | 'diamond';
  }

  const categoryObj = categories.find((c) => c.id === task.categoryId);
  const catAccent = getCategoryAccentStyle(
    task.categoryId,
    categoryObj?.name,
    categoryObj?.color,
    isDarkGlass
  );
  const categoryColor = catAccent.dotColor;

  const generateCompletionParticles = (accentColor: string, darkGlass: boolean): CompletionParticle[] => {
    const palette = darkGlass
      ? [accentColor, '#34D399', '#FBBF24', '#6EE7B7', '#FDE68A', '#38BDF8', '#FB7185']
      : [accentColor, '#10B981', '#F59E0B', '#059669', '#D97706', '#0284C7', '#E11D48'];

    const particles: CompletionParticle[] = [];

    // 第一层：8 道鲜明放射流光尾迹
    const streakCount = 8;
    for (let i = 0; i < streakCount; i++) {
      const baseDeg = i * (360 / streakCount) + ((i % 2) * 10 - 5);
      const rad = (baseDeg * Math.PI) / 180;
      const dist = i % 2 === 0 ? 31 : 23;
      particles.push({
        id: i,
        kind: 'streak',
        dx: Math.round(Math.cos(rad) * dist * 10) / 10,
        dy: Math.round(Math.sin(rad) * dist * 10) / 10,
        angleDeg: baseDeg,
        distance: dist,
        color: palette[i % palette.length],
        size: i % 2 === 0 ? 7.2 : 5.4,
        delay: (i % 3) * 0.012,
        duration: 0.44 + (i % 2) * 0.05,
        rotateTo: baseDeg,
      });
    }

    // 第二层：14 枚大振幅旋转飞溅碎片、四角星芒、菱晶、微环与光点
    const burstCount = 14;
    for (let j = 0; j < burstCount; j++) {
      const baseAngle = ((j + 0.35) / burstCount) * 2 * Math.PI;
      const jitter = (((j * 17) % 9) - 4) * 0.04;
      const angle = baseAngle + jitter;
      const tier = j % 3;
      const distance = tier === 0 ? 22 : tier === 1 ? 33 : 42;
      const dx = Math.round(Math.cos(angle) * distance * 10) / 10;
      const dy = Math.round(Math.sin(angle) * distance * 10) / 10;
      const color = palette[(j + 1) % palette.length];
      const kind: CompletionParticle['kind'] =
        j % 5 === 0
          ? 'shard'
          : j % 5 === 1
          ? 'star4'
          : j % 5 === 2
          ? 'diamond'
          : j % 5 === 3
          ? 'shard'
          : j % 2 === 0
          ? 'ringlet'
          : 'spark';
      const size =
        kind === 'shard'
          ? 6.6
          : kind === 'star4'
          ? 5.8
          : kind === 'diamond'
          ? 4.8
          : kind === 'ringlet'
          ? 4.4
          : 3.6;

      particles.push({
        id: streakCount + j,
        kind,
        dx,
        dy,
        angleDeg: Math.round((angle * 180) / Math.PI),
        distance,
        color,
        size,
        delay: 0.01 + (j % 4) * 0.016,
        duration: 0.48 + (j % 3) * 0.055,
        rotateTo: (j % 2 === 0 ? 1 : -1) * (210 + (j % 4) * 55),
      });
    }

    return particles;
  };

  const generatePerimeterSparkles = (accentColor: string, darkGlass: boolean): PerimeterSparkle[] => {
    const palette = darkGlass
      ? ['#34D399', accentColor, '#FBBF24', '#A7F3D0', '#FDE68A']
      : ['#10B981', accentColor, '#F59E0B', '#34D399', '#D97706'];

    const anchors: Array<{
      leftPct: number;
      topPct: number;
      dx: number;
      dy: number;
      shape: PerimeterSparkle['shape'];
      size: number;
      delay: number;
    }> = [
      { leftPct: 16, topPct: 8, dx: -6, dy: -13, shape: 'star4', size: 6, delay: 0.02 },
      { leftPct: 34, topPct: 4, dx: 4, dy: -15, shape: 'dot', size: 4, delay: 0.05 },
      { leftPct: 58, topPct: 6, dx: 7, dy: -12, shape: 'diamond', size: 5.2, delay: 0.08 },
      { leftPct: 84, topPct: 10, dx: 11, dy: -11, shape: 'star4', size: 5.5, delay: 0.11 },
      { leftPct: 95, topPct: 52, dx: 14, dy: -2, shape: 'dot', size: 4, delay: 0.09 },
      { leftPct: 74, topPct: 92, dx: 8, dy: 12, shape: 'dot', size: 3.8, delay: 0.07 },
      { leftPct: 44, topPct: 95, dx: -3, dy: 13, shape: 'diamond', size: 4.8, delay: 0.04 },
      { leftPct: 22, topPct: 90, dx: -9, dy: 11, shape: 'dot', size: 3.8, delay: 0.03 },
    ];

    return anchors.map((item, idx) => ({
      id: idx,
      ...item,
      color: palette[idx % palette.length],
      duration: 0.46 + (idx % 3) * 0.05,
    }));
  };

  const [isPulsing, setIsPulsing] = useState(false);
  const [showParticles, setShowParticles] = useState(false);
  const [completionBurstId, setCompletionBurstId] = useState(0);
  const [fireworkParticles, setFireworkParticles] = useState<CompletionParticle[]>([]);
  const [perimeterSparkles, setPerimeterSparkles] = useState<PerimeterSparkle[]>([]);
  const [optimisticCompleted, setOptimisticCompleted] = useState(false);
  const [isCompletingAnim, setIsCompletingAnim] = useState(false);
  const completeTimerRef = useRef<number | null>(null);
  const burstCleanupTimerRef = useRef<number | null>(null);
  const prevStatusRef = useRef<TaskStatus>(task.status);

  useEffect(() => {
    const prevStatus = prevStatusRef.current;
    prevStatusRef.current = task.status;

    // 若通过快捷键等外部操作将可见任务切换为已完成，同样触发一次柔和的缩放与微粒子反馈
    if (prevStatus !== 'completed' && task.status === 'completed' && !optimisticCompleted) {
      setIsPulsing(true);
      setIsCompletingAnim(true);
      if (!prefersReducedMotion) {
        setFireworkParticles(generateCompletionParticles(categoryColor, isDarkGlass));
        setPerimeterSparkles(generatePerimeterSparkles(categoryColor, isDarkGlass));
        setCompletionBurstId((n) => n + 1);
        setShowParticles(true);
      }
      if (burstCleanupTimerRef.current !== null) {
        window.clearTimeout(burstCleanupTimerRef.current);
      }
      burstCleanupTimerRef.current = window.setTimeout(() => {
        setShowParticles(false);
        setIsCompletingAnim(false);
        setIsPulsing(false);
        burstCleanupTimerRef.current = null;
      }, 560);
      return;
    }

    setOptimisticCompleted(false);
    setShowParticles(false);
    setIsCompletingAnim(false);
  }, [task.status, task.id]);

  useEffect(() => {
    return () => {
      if (completeTimerRef.current !== null) {
        window.clearTimeout(completeTimerRef.current);
      }
      if (burstCleanupTimerRef.current !== null) {
        window.clearTimeout(burstCleanupTimerRef.current);
      }
    };
  }, []);

  const rowRef = useRef<HTMLDivElement | null>(null);
  const lastEditNonceRef = useRef<number>(externalEditNonce);
  const prevSubtaskCountRef = useRef<number>(task.subtasks?.length || 0);

  useEffect(() => {
    if (isKeyboardFocused && rowRef.current) {
      rowRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [isKeyboardFocused]);

  useEffect(() => {
    const nextCount = task.subtasks?.length || 0;
    if (nextCount > prevSubtaskCountRef.current && nextCount > 0) {
      setIsSubtasksExpanded(true);
    }
    prevSubtaskCountRef.current = nextCount;
  }, [task.subtasks?.length]);

  useEffect(() => {
    if (externalEditNonce > 0 && externalEditNonce !== lastEditNonceRef.current) {
      lastEditNonceRef.current = externalEditNonce;
      if (!isEditing) {
        openEditor();
      }
    }
  }, [externalEditNonce]);

  const [dragPointerOffset, setDragPointerOffset] = useState<{ x: number; y: number } | null>(null);

  const overdue = isTaskOverdue(task, todayStr);
  const isCompleted = task.status === 'completed' || optimisticCompleted;
  const isCancelled = task.status === 'cancelled' && !optimisticCompleted;
  const isArchived = task.status === 'completed' && isCompletedTaskOlderThan7Days(task);

  const handleCheckboxClick = () => {
    if (completeTimerRef.current !== null) {
      window.clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
    if (burstCleanupTimerRef.current !== null) {
      window.clearTimeout(burstCleanupTimerRef.current);
      burstCleanupTimerRef.current = null;
    }

    setIsPulsing(false);
    setShowParticles(false);

    if (task.status !== 'completed') {
      // 与 playTaskCompleteSound 同一事件帧同步触发缩放、旋转粒子飞溅与标题淡出位移
      playTaskCompleteSound(soundEnabled);
      setOptimisticCompleted(true);
      setIsCompletingAnim(true);
      setIsPulsing(true);
      if (!prefersReducedMotion) {
        setFireworkParticles(generateCompletionParticles(categoryColor, isDarkGlass));
        setPerimeterSparkles(generatePerimeterSparkles(categoryColor, isDarkGlass));
        setCompletionBurstId((n) => n + 1);
        setShowParticles(true);
      }

      // 完整呈现复选框缩放弹跳、旋转粒子飞溅与标题淡出位移后，再切入已完成状态
      completeTimerRef.current = window.setTimeout(() => {
        setShowParticles(false);
        setIsCompletingAnim(false);
        setIsPulsing(false);
        onToggleComplete(task.id, { skipSound: true });
        completeTimerRef.current = null;
      }, prefersReducedMotion ? 180 : 560);
    } else {
      window.requestAnimationFrame(() => {
        setIsPulsing(true);
      });
      onToggleComplete(task.id);
    }
  };

  const openEditor = () => {
    if (isEditingRef.current) return;
    setIsEditing(true);
    onEditingStateChange(true);
  };

  const closeEditor = () => {
    if (!isEditingRef.current) return;
    setIsEditing(false);
    onEditingStateChange(false);
  };

  const handleToggleInlineSubtask = (subId: string) => {
    const current = task.subtasks || [];
    const next = current.map((s) =>
      s.id === subId ? { ...s, done: !s.done } : s
    );
    playSubtaskCheckSound(soundEnabled);
    onUpdateTask(task.id, { subtasks: next });
  };

  const renderTitleWithHighlight = (title: string, query: string) => {
    const q = query.trim();
    if (!q) return <span>{title}</span>;
    const idx = title.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return <span>{title}</span>;
    const before = title.slice(0, idx);
    const match = title.slice(idx, idx + q.length);
    const after = title.slice(idx + q.length);
    return (
      <span>
        {before}
        <mark className="bg-amber-200/80 text-[#1E1E1C] rounded-[3px] px-0.5 font-medium">
          {match}
        </mark>
        {after}
      </span>
    );
  };

  const isRowSelected = (isBatchMode && isSelected) || isKeyboardFocused || isEditing;

  const dynamicDropShadow = dragOverPosition
    ? dragPointerOffset
      ? `${-dragPointerOffset.x * 8}px ${14 + dragPointerOffset.y * 8}px 32px rgba(0,0,0,${isDarkGlass ? 0.68 : 0.25})`
      : isDarkGlass
      ? '0 16px 34px rgba(0,0,0,0.60)'
      : '0 14px 28px rgba(0,0,0,0.20)'
    : isDragging
    ? isDarkGlass
      ? '0 24px 48px rgba(0,0,0,0.72), 0 8px 20px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.28)'
      : '0 22px 42px rgba(24,24,22,0.24), 0 8px 18px rgba(245,158,11,0.18), 0 0 0 1px rgba(245,158,11,0.5)'
    : isCompletingAnim
    ? isDarkGlass
      ? '0 0 0 1px rgba(52,211,153,0.34), 0 6px 20px rgba(16,185,129,0.22)'
      : '0 0 0 1px rgba(16,185,129,0.28), 0 4px 14px rgba(16,185,129,0.14)'
    : isJustDropped
    ? isDarkGlass
      ? '0 10px 26px rgba(16,185,129,0.34)'
      : '0 10px 24px rgba(16,185,129,0.26)'
    : isRowSelected
    ? isDarkGlass
      ? '0 0 0 1px rgba(255,255,255,0.14), 0 4px 12px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.22)'
      : '0 1px 4px rgba(24,24,22,0.06)'
    : isFocusing
    ? isDarkGlass
      ? '0 0 0 1px rgba(52,211,153,0.16), 0 2px 10px rgba(16,185,129,0.16), inset 0 1px 0 rgba(167,243,208,0.16)'
      : '0 0px 0px rgba(0,0,0,0)'
    : '0 0px 0px rgba(0,0,0,0)';

  const targetScale = isDragging
    ? 1.036
    : dragOverPosition
    ? 1.014
    : isJustDropped
    ? 0.986
    : 1;

  const targetY = isDragging
    ? -4
    : dragOverPosition === 'before'
    ? 4
    : dragOverPosition === 'after'
    ? -4
    : 0;

  const targetRotate = isDragging
    ? -0.8
    : dragOverPosition && dragPointerOffset
    ? dragPointerOffset.x * 0.35
    : 0;

  return (
    <motion.div
      ref={rowRef}
      layout="position"
      layoutId={`task-row-${task.id}`}
      id={`quietdesk-task-${task.id}`}
      tabIndex={-1}

      initial={
        hasEnteredRef.current
          ? false
          : {
              opacity: 0,
              y: prefersReducedMotion ? 0 : -12,
            }
      }
      animate={{
        opacity: 1,
        y: 0,
      }}
      exit={{
        opacity: 0,
        y: prefersReducedMotion ? 0 : -6,
        transition: {
          duration: 0.16,
          ease: [0.4, 0, 1, 1],
        },
      }}
      transition={{
        opacity: {
          duration: prefersReducedMotion ? 0.12 : 0.22,
          delay: hasEnteredRef.current ? 0 : initialDelayRef.current,
        },
        y: prefersReducedMotion
          ? { duration: 0.01 }
          : {
              ...FLUID_SPRING_LIST,
              delay: hasEnteredRef.current ? 0 : initialDelayRef.current,
            },
        layout: FLUID_SPRING_LIST,
      }}
      className={`relative group/drag ${
        isDragging
          ? 'z-30'
          : isCompletingAnim || showParticles
          ? 'z-30'
          : dragOverPosition
          ? 'z-20'
          : isJustDropped
          ? 'z-20'
          : 'z-0'
      }`}
    >
      {/* 拖拽放置指示条（释放至上方插入）：使用绝对定位 + pointer-events-none，绝不引起 DOM 高度突变和剧烈闪烁 */}
      <AnimatePresence>
        {dragOverPosition === 'before' && (
          <motion.div
            key="drop-before"
            initial={{ opacity: 0, scaleX: 0.55 }}
            animate={{ opacity: 1, scaleX: 1 }}
            exit={{ opacity: 0, scaleX: 0.55 }}
            transition={FLUID_SPRING_SNAPPY}
            aria-hidden="true"
            className="pointer-events-none absolute -top-[3px] left-0 right-0 h-[2.5px] bg-amber-500 rounded-full z-30 shadow-xs flex items-center justify-between origin-center"
          >
            <span className="w-2 h-2 -ml-1 rounded-full bg-amber-600 ring-2 ring-white shadow-xs" />
            <span className="w-2 h-2 -mr-1 rounded-full bg-amber-600 ring-2 ring-white shadow-xs" />
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
            initial={false}
            animate={
              isCompletingAnim && !prefersReducedMotion
                ? {
                    scale: [1, 1.024, 0.992, 1],
                    y: [0, -1.5, 0],
                    rotate: 0,
                    boxShadow: dynamicDropShadow,
                  }
                : {
                    scale: targetScale,
                    y: targetY,
                    rotate: targetRotate,
                    boxShadow: dynamicDropShadow,
                  }
            }
            transition={
              isCompletingAnim && !prefersReducedMotion
                ? {
                    scale: {
                      duration: 0.44,
                      times: [0, 0.3, 0.72, 1],
                      ease: [0.22, 1, 0.36, 1],
                    },
                    y: {
                      duration: 0.42,
                      times: [0, 0.32, 1],
                      ease: [0.22, 1, 0.36, 1],
                    },
                    boxShadow: { duration: 0.28, ease: 'easeOut' },
                  }
                : createFramerSpring(isDragging ? 460 : 420, isDragging ? 0.88 : 1.0, 0.7)
            }
            draggable={!isBatchMode && !isEditing}
            onDragStart={(e) =>
              onDragStartItem?.(e as unknown as React.DragEvent<HTMLDivElement>, task.id)
            }
            onDragOver={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / (rect.width || 1)) * 2 - 1));
              const relY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / (rect.height || 1)) * 2 - 1));
              setDragPointerOffset({ x: relX, y: relY });
              onDragOverItem?.(e, task.id);
            }}
            onDragLeave={(e) => {
              setDragPointerOffset(null);
              onDragLeaveItem?.(e, task.id);
            }}
            onDrop={(e) => {
              setDragPointerOffset(null);
              onDropItem?.(e, task.id);
            }}
            onDragEnd={(e) => {
              setDragPointerOffset(null);
              onDragEndItem?.(e as unknown as React.DragEvent<HTMLDivElement>);
            }}
            className={`group relative flex items-start gap-1.5 py-[5px] px-2 -mx-1.5 rounded-lg border transition-colors duration-150 ${
              isDragging
                ? isDarkGlass
                  ? 'opacity-95 bg-[#252933] ring-2 ring-white/65 border-white/30 z-30 cursor-grabbing'
                  : 'opacity-95 bg-white ring-2 ring-amber-500/85 border-amber-300 z-30 cursor-grabbing'
                : dragOverPosition
                ? isDarkGlass
                  ? 'bg-white/15 ring-2 ring-white/60 border-white/25 z-20'
                  : 'bg-amber-100/85 ring-2 ring-amber-400/90 border-amber-300 z-20'
                : isCompletingAnim
                ? isDarkGlass
                  ? 'bg-emerald-500/[0.12] border-emerald-400/35 z-30'
                  : 'bg-emerald-50/70 border-emerald-400/45 z-30'
                : isJustDropped
                ? isDarkGlass
                  ? 'bg-emerald-500/20 ring-2 ring-emerald-400/70 border-emerald-400/45 z-20'
                  : 'bg-emerald-100/85 ring-2 ring-emerald-500/70 border-emerald-400/60 z-20'
                : isRowSelected
                ? isDarkGlass
                  ? 'bg-[#2D3340]/92 border-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                  : 'bg-stone-800/[0.06] border-stone-300/80'
                : isFocusing
                ? isDarkGlass
                  ? 'bg-emerald-500/18 border-emerald-400/40'
                  : 'bg-[#3C493F]/[0.07] border-[#3C493F]/25'
                : isDarkGlass
                ? 'border-transparent hover:bg-[#2A303C]/82 hover:border-white/[0.12]'
                : 'border-transparent hover:bg-black/[0.03]'
            } ${!isBatchMode && !isEditing ? 'cursor-grab active:cursor-grabbing' : ''}`}
          >
            {/* 任务完成时的柔光掠影扫光与外围微粒子爆裂 */}
            <AnimatePresence>
              {isCompletingAnim && !prefersReducedMotion && (
                <div
                  key={`completion-sheen-${completionBurstId}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-lg overflow-hidden z-20"
                >
                  <motion.div
                    initial={{ x: '-45%', opacity: 0 }}
                    animate={{ x: '135%', opacity: [0, 0.9, 0] }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-y-0 w-1/2 -skew-x-12"
                    style={{
                      background: isDarkGlass
                        ? 'linear-gradient(90deg, transparent, rgba(52,211,153,0.22), rgba(255,255,255,0.24), transparent)'
                        : 'linear-gradient(90deg, transparent, rgba(16,185,129,0.16), rgba(255,255,255,0.65), transparent)',
                    }}
                  />
                </div>
              )}
            </AnimatePresence>

            <AnimatePresence>
              {showParticles && !prefersReducedMotion && (
                <div
                  key={`perimeter-burst-${completionBurstId}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-visible z-40 select-none"
                >
                  {perimeterSparkles.map((sp) => (
                    <motion.span
                      key={sp.id}
                      initial={{ opacity: 0, x: 0, y: 0, scale: 0.25, rotate: 0 }}
                      animate={{
                        opacity: [0, 0.92, 0.72, 0],
                        x: [0, sp.dx * 0.78, sp.dx],
                        y: [0, sp.dy * 0.82, sp.dy],
                        scale: [0.25, 1.08, 0.15],
                        rotate: sp.shape === 'dot' ? 0 : [0, 75, 145],
                      }}
                      exit={{ opacity: 0 }}
                      transition={{
                        duration: sp.duration,
                        delay: sp.delay,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      style={{
                        left: `${sp.leftPct}%`,
                        top: `${sp.topPct}%`,
                        width: sp.size,
                        height: sp.size,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
                    >
                      {sp.shape === 'star4' ? (
                        <svg viewBox="-6 -6 12 12" className="w-full h-full overflow-visible">
                          <path
                            d="M 0,-5.5 Q 1.3,-1.3 5.5,0 Q 1.3,1.3 0,5.5 Q -1.3,1.3 -5.5,0 Q -1.3,-1.3 0,-5.5 Z"
                            fill={sp.color}
                          />
                        </svg>
                      ) : sp.shape === 'diamond' ? (
                        <svg viewBox="-5 -5 10 10" className="w-full h-full overflow-visible">
                          <polygon points="0,-4.5 3.3,0 0,4.5 -3.3,0" fill={sp.color} />
                        </svg>
                      ) : (
                        <span
                          className="block rounded-full"
                          style={{
                            width: sp.size,
                            height: sp.size,
                            backgroundColor: sp.color,
                          }}
                        />
                      )}
                    </motion.span>
                  ))}
                </div>
              )}
            </AnimatePresence>
            {/* 任务拖放就位确认：framer-motion 微缩回弹 + 半透明高光遮罩与「已就位」确认徽章 */}
            <AnimatePresence>
              {isJustDropped && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.22 }}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 rounded-lg flex items-center justify-end pr-2.5 z-30 ${
                    isDarkGlass
                      ? 'bg-[#2D3340]/90'
                      : 'bg-stone-100/90'
                  }`}
                >
                  <motion.span
                    initial={{ scale: 0.8, y: 2 }}
                    animate={{ scale: 1, y: 0 }}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[12px] font-medium ${
                      isDarkGlass
                        ? 'bg-[#14B8A6] text-stone-950'
                        : 'bg-[#0F766E] text-white'
                    }`}
                  >
                    <Check className="w-3 h-3 stroke-[2.8]" />
                    <span>已就位</span>
                  </motion.span>
                </motion.div>
              )}
            </AnimatePresence>
            {/* 任务项左侧的分类微色条视觉标识 */}
            <div
              aria-hidden="true"
              style={{
                backgroundColor: isCompleted || isCancelled ? '#A8A29E' : categoryColor,
                opacity: isCompleted ? 0.35 : isRowSelected && isDarkGlass ? 1 : 0.85,
              }}
              className="w-[2.5px] self-stretch min-h-[16px] my-[2px] rounded-full shrink-0 transition-colors"
              title={`分类: ${categoryObj?.name || '默认'}`}
            />

            {/* 极简拖拽手柄：鼠标悬停或拖拽提起时柔和显现 */}
            {!isBatchMode && !isEditing && (
              <div
                title="按住拖拽调整任务排序"
                className={`transition-all mt-1 -ml-1 shrink-0 select-none ${
                  isDragging
                    ? isDarkGlass
                      ? 'opacity-100 scale-110 text-white'
                      : 'opacity-100 scale-110 text-amber-600'
                    : 'opacity-0 [@media(hover:none)]:opacity-35 group-hover:opacity-40 hover:opacity-100 text-stone-400'
                }`}
              >
                <GripVertical className="w-3 h-3" />
              </div>
            )}
      {isBatchMode ? (
        /* 批量选择模式下的多选复选框 */
        <button
          type="button"
          onClick={() => onToggleSelect?.(task.id)}
          aria-label={isSelected ? '取消选中该任务' : '选中该任务以批量操作'}
          title={isSelected ? '点击取消选中' : '点击选中（用于批量完成/移动/删除）'}
          className={`relative mt-[2.5px] w-[16px] h-[16px] rounded-[5px] border-[1.4px] flex items-center justify-center shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-stone-500 ${
            isSelected
              ? isDarkGlass
                ? 'bg-[#14B8A6] border-[#14B8A6] text-stone-950 scale-105'
                : 'bg-[#0F766E] border-[#0F766E] text-white scale-105'
              : isDarkGlass
              ? 'border-stone-400/80 bg-white/[0.06] hover:border-white hover:bg-white/12'
              : 'border-[#787771] bg-white/80 hover:border-[#2C2C29]'
          }`}
        >
          {isSelected && <Check className="w-2.5 h-2.5 stroke-[2.8]" />}
        </button>
      ) : (
        /* 复选框独立锚点容器：Framer Motion 鲜明缩放弹跳 + 旋转粒子飞溅特效 */
        <div className="relative mt-[2.5px] w-[16px] h-[16px] flex items-center justify-center shrink-0">
          <AnimatePresence>
            {showParticles && !prefersReducedMotion && (
              <span
                key={`checkbox-burst-${completionBurstId}`}
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 flex items-center justify-center overflow-visible z-50 select-none"
              >
                {/* Framer Motion 中心柔光与旋转放射光环 */}
                <motion.span
                  initial={{ scale: 0.3, opacity: 0.85 }}
                  animate={{ scale: 2.55, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute w-4 h-4 rounded-full"
                  style={{
                    background: `radial-gradient(circle, ${categoryColor}88 0%, rgba(16,185,129,0.34) 55%, transparent 100%)`,
                  }}
                />
                <motion.span
                  initial={{ scale: 0.45, opacity: 0.9, rotate: 0 }}
                  animate={{ scale: 2.85, opacity: 0, rotate: 95 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute w-4 h-4 rounded-full border-[1.75px] border-dashed"
                  style={{ borderColor: categoryColor }}
                />
                <motion.span
                  initial={{ scale: 0.4, opacity: 0.8, rotate: 0 }}
                  animate={{ scale: 3.35, opacity: 0, rotate: -70 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.52, delay: 0.045, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute w-4 h-4 rounded-full border-[1.4px] border-emerald-400/90"
                />

                {/* Framer Motion 物理驱动的多层次旋转飞溅粒子群 */}
                <svg
                  viewBox="-54 -54 108 108"
                  className="w-28 h-28 overflow-visible"
                >
                  {fireworkParticles.map((p) => {
                    if (p.kind === 'streak') {
                      const rad = (p.angleDeg * Math.PI) / 180;
                      const startDist = 5;
                      const endDist = p.distance;
                      const x1 = Math.cos(rad) * startDist;
                      const y1 = Math.sin(rad) * startDist;
                      const tx = Math.cos(rad) * (endDist - startDist);
                      const ty = Math.sin(rad) * (endDist - startDist);
                      const x2 = x1 + Math.cos(rad) * p.size;
                      const y2 = y1 + Math.sin(rad) * p.size;
                      return (
                        <motion.line
                          key={p.id}
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={p.color}
                          strokeWidth="1.65"
                          strokeLinecap="round"
                          initial={{ x: 0, y: 0, opacity: 0, scale: 0.45 }}
                          animate={{
                            x: [0, tx * 0.72, tx],
                            y: [0, ty * 0.72, ty],
                            opacity: [0, 1, 0],
                            scale: [0.45, 1.2, 0.15],
                          }}
                          transition={{
                            duration: p.duration,
                            delay: p.delay,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                        />
                      );
                    }

                    if (p.kind === 'shard') {
                      return (
                        <motion.rect
                          key={p.id}
                          x={-p.size * 0.5}
                          y={-1.35}
                          width={p.size}
                          height={2.7}
                          rx={1.35}
                          fill={p.color}
                          initial={{ x: 0, y: 0, scale: 0.25, opacity: 0, rotate: p.angleDeg }}
                          animate={{
                            x: [0, p.dx * 0.72, p.dx],
                            y: [0, p.dy * 0.68 - 4, p.dy + 7],
                            scale: [0.25, 1.32, 0.85, 0],
                            opacity: [0, 1, 0.92, 0],
                            rotate: [p.angleDeg, p.angleDeg + p.rotateTo * 0.55, p.angleDeg + p.rotateTo],
                          }}
                          transition={{
                            duration: p.duration,
                            delay: p.delay,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                        />
                      );
                    }

                    if (p.kind === 'star4') {
                      const s = p.size;
                      const c = s * 0.25;
                      return (
                        <motion.path
                          key={p.id}
                          d={`M 0,${-s} Q ${c},${-c} ${s},0 Q ${c},${c} 0,${s} Q ${-c},${c} ${-s},0 Q ${-c},${-c} 0,${-s} Z`}
                          fill={p.color}
                          initial={{ x: 0, y: 0, scale: 0.2, opacity: 0, rotate: 0 }}
                          animate={{
                            x: [0, p.dx * 0.76, p.dx],
                            y: [0, p.dy * 0.72 - 3, p.dy + 5.5],
                            scale: [0.2, 1.35, 0.9, 0],
                            opacity: [0, 1, 0.9, 0],
                            rotate: [0, p.rotateTo * 0.58, p.rotateTo],
                          }}
                          transition={{
                            duration: p.duration,
                            delay: p.delay,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                        />
                      );
                    }

                    if (p.kind === 'diamond') {
                      return (
                        <motion.polygon
                          key={p.id}
                          points={`0,${-p.size} ${p.size * 0.72},0 0,${p.size} ${-p.size * 0.72},0`}
                          fill={p.color}
                          initial={{ x: 0, y: 0, scale: 0.2, opacity: 0, rotate: 0 }}
                          animate={{
                            x: [0, p.dx * 0.76, p.dx],
                            y: [0, p.dy * 0.72 - 3, p.dy + 5.5],
                            scale: [0.2, 1.28, 0.85, 0],
                            opacity: [0, 1, 0.88, 0],
                            rotate: [0, p.rotateTo * 0.6, p.rotateTo],
                          }}
                          transition={{
                            duration: p.duration,
                            delay: p.delay,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                        />
                      );
                    }

                    if (p.kind === 'ringlet') {
                      return (
                        <motion.circle
                          key={p.id}
                          cx="0"
                          cy="0"
                          r={p.size * 0.58}
                          fill="none"
                          stroke={p.color}
                          strokeWidth="1.45"
                          initial={{ x: 0, y: 0, scale: 0.3, opacity: 0 }}
                          animate={{
                            x: [0, p.dx * 0.78, p.dx],
                            y: [0, p.dy * 0.74 - 2, p.dy + 4.5],
                            scale: [0.3, 1.3, 0.25],
                            opacity: [0, 0.95, 0],
                          }}
                          transition={{
                            duration: p.duration,
                            delay: p.delay,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                        />
                      );
                    }

                    return (
                      <motion.circle
                        key={p.id}
                        cx="0"
                        cy="0"
                        r={p.size / 2}
                        fill={p.color}
                        initial={{ x: 0, y: 0, scale: 0.25, opacity: 0 }}
                        animate={{
                          x: [0, p.dx * 0.78, p.dx],
                          y: [0, p.dy * 0.74 - 2.5, p.dy + 6],
                          scale: [0.25, 1.3, 0.15],
                          opacity: [0, 1, 0.9, 0],
                        }}
                        transition={{
                          duration: p.duration,
                          delay: p.delay,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                      />
                    );
                  })}
                </svg>
              </span>
            )}
          </AnimatePresence>

          <motion.button
            type="button"
            onClick={handleCheckboxClick}
            onAnimationEnd={() => setIsPulsing(false)}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.8 }}
            animate={
              isCompletingAnim && !prefersReducedMotion
                ? {
                    scale: [1, 0.78, 1.42, 0.92, 1.08, 1],
                    rotate: [0, -16, 14, -6, 0],
                    boxShadow: [
                      '0 0 0 0px rgba(16,185,129,0.52)',
                      '0 0 0 7px rgba(16,185,129,0.22)',
                      '0 0 0 12px rgba(16,185,129,0)',
                    ],
                  }
                : { scale: 1, rotate: 0, boxShadow: '0 0 0 0px rgba(16,185,129,0)' }
            }
            transition={
              isCompletingAnim && !prefersReducedMotion
                ? {
                    scale: {
                      duration: 0.48,
                      times: [0, 0.14, 0.42, 0.7, 0.86, 1],
                      ease: [0.22, 1, 0.36, 1],
                    },
                    rotate: {
                      duration: 0.46,
                      times: [0, 0.16, 0.46, 0.76, 1],
                      ease: [0.22, 1, 0.36, 1],
                    },
                    boxShadow: { duration: 0.46, ease: 'easeOut' },
                  }
                : { type: 'spring', stiffness: 520, damping: 28 }
            }
            aria-label={isCompleted ? '恢复为未完成' : '勾选完成'}
            title={isCompleted ? '点击恢复为待办' : '点击完成任务'}
            className={`relative w-[16px] h-[16px] rounded-[5px] border-[1.4px] flex items-center justify-center shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-stone-600 ${
              isPulsing && !isCompletingAnim ? 'task-checkbox-pulse' : ''
            } ${
              isCompleted
                ? isDarkGlass ? 'bg-white/90 border-white text-stone-900' : 'bg-[#2C2C29] border-[#2C2C29] text-white'
                : isCancelled
                ? isDarkGlass ? 'border-stone-600 bg-stone-800/50 text-stone-500' : 'border-stone-400 bg-stone-200/70 text-stone-500'
                : isDarkGlass ? 'border-stone-400/80 bg-white/[0.04] hover:border-white' : 'border-[#4A4944] bg-white/75 hover:border-[#141413] shadow-2xs'
            }`}
          >
            <AnimatePresence mode="wait" initial={false}>
              {isCompleted && (
                <motion.span
                  key="check-mark"
                  initial={prefersReducedMotion ? { opacity: 0 } : { scale: 0.2, opacity: 0, rotate: -42 }}
                  animate={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { scale: [0.2, 1.32, 1], opacity: 1, rotate: [-42, 12, 0] }
                  }
                  exit={{ scale: 0.4, opacity: 0 }}
                  transition={{ duration: 0.34, times: [0, 0.55, 1], ease: [0.22, 1, 0.36, 1] }}
                  className="flex items-center justify-center"
                >
                  <Check className="w-2.5 h-2.5 stroke-[2.9]" />
                </motion.span>
              )}
            </AnimatePresence>
            {isCancelled && <span className="w-2 h-[1.5px] bg-stone-400 rounded-full" />}
          </motion.button>
        </div>
      )}

      {/* 单行清晰排布：标题优先，完成瞬间呈现淡出与轻微位移 */}
      <motion.div
        onClick={() => (isBatchMode ? onToggleSelect?.(task.id) : openEditor())}
        animate={
          isCompletingAnim && !prefersReducedMotion
            ? {
                opacity: [1, 0.72, 0.34],
                x: [0, 5, 10],
                y: [0, 0.5, 1.5],
                scale: [1, 0.988, 0.975],
              }
            : { opacity: 1, x: 0, y: 0, scale: 1 }
        }
        transition={
          isCompletingAnim && !prefersReducedMotion
            ? {
                duration: 0.48,
                times: [0, 0.42, 1],
                ease: [0.22, 1, 0.36, 1],
              }
            : { duration: 0.2, ease: 'easeOut' }
        }
        className="relative flex-1 min-w-0 cursor-pointer text-[14px] leading-[1.46] select-text origin-left"
      >
        {(() => {
          return (
            <span
              className={`break-words transition-colors duration-150 ${
                isCompleted
                  ? isDarkGlass
                    ? 'line-through text-stone-400 decoration-stone-500 font-normal'
                    : 'line-through text-[#8A8882] font-normal decoration-[#ABA8A0]'
                  : isCancelled
                  ? isDarkGlass
                    ? 'line-through text-stone-400 decoration-stone-500 font-normal'
                    : 'line-through text-[#9A9892] font-normal decoration-[#B5B2AA]'
                  : isDarkGlass
                  ? isRowSelected
                    ? 'text-white font-medium'
                    : 'text-stone-100 font-medium'
                  : 'text-[#1F1E1B] font-medium'
              }`}
            >
              {(task.startTime || task.endTime) && (
                <span
                  className={`mr-1.5 font-mono-tabular text-[12px] font-normal ${
                    isCompleted || isCancelled
                      ? isDarkGlass
                        ? 'text-stone-400/80'
                        : 'text-[#8A8882]'
                      : isDarkGlass
                      ? 'text-stone-400'
                      : 'text-stone-500'
                  }`}
                >
                  {task.startTime || '--:--'}
                  {task.endTime ? `–${task.endTime}` : ''}
                </span>
              )}

              {task.isPriority && (
                <span
                  title="今日重点"
                  className={`mr-1 text-[12px] align-baseline ${
                    isDarkGlass ? 'text-stone-300' : 'text-stone-600'
                  }`}
                >
                  ★
                </span>
              )}

              {/* 仅在跨分类搜索时显示轻量分类名 */}
              {categoryObj && searchQuery.trim().length > 0 && (
                <span
                  title={`分类：${categoryObj.name} · ${formatTaskCreationInfo(task.createdAt)}`}
                  className={`mr-1.5 text-[12px] font-normal align-baseline whitespace-nowrap ${
                    isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  [{categoryObj.name}]
                </span>
              )}

              {/* 任务标题 */}
              {renderTitleWithHighlight(task.title, searchQuery)}

              {/* 每日打卡 / 每日必做 / 周账单：统一暖灰纯文本，等宽字体仅留给数字 */}
              {(task.isDailyCheckin || task.title.includes('今日桌面整理')) && (
                <span
                  title="每日打卡任务：每天上午 9 点自动生成"
                  className={`ml-1.5 text-[12px] font-normal align-baseline whitespace-nowrap ${
                    isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  · 打卡 <span className="font-mono-tabular">09:00</span>
                </span>
              )}

              {task.isDailyMustDo && !task.isDailyCheckin && (
                <span
                  title="每日必做：每天自动出现在今日待办中"
                  className={`ml-1.5 text-[12px] font-normal align-baseline whitespace-nowrap ${
                    isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  · 每日
                </span>
              )}


              {/* 子任务进度与附注可展开开关 */}
              {((task.subtasks && task.subtasks.length > 0) || Boolean(task.note)) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsSubtasksExpanded((v) => !v);
                  }}
                  title={
                    isSubtasksExpanded
                      ? '收起子步骤与附注详情'
                      : '点击展开并勾选子步骤清单 / 查看附注'
                  }
                  className={`ml-1.5 inline-flex items-center gap-0.5 text-[12px] font-normal align-baseline whitespace-nowrap cursor-pointer transition-colors ${
                    isDarkGlass
                      ? 'text-stone-400 hover:text-stone-200'
                      : 'text-stone-500 hover:text-stone-900'
                  }`}
                >
                  <span aria-hidden="true" className="opacity-60 mr-0.5">·</span>
                  {task.subtasks && task.subtasks.length > 0 && (
                    <span>
                      <span className="font-mono-tabular">
                        {task.subtasks.filter((s) => s.done).length}/{task.subtasks.length}
                      </span>
                      步
                    </span>
                  )}
                  {task.note && (
                    <StickyNote className="w-3 h-3 ml-0.5 opacity-75 inline" />
                  )}
                  {isSubtasksExpanded ? (
                    <ChevronDown className="w-3 h-3 opacity-70 inline" />
                  ) : (
                    <ChevronRight className="w-3 h-3 opacity-70 inline" />
                  )}
                </button>
              )}

              {/* 零胶囊标签筛选项：暖灰纯文本，仅激活态使用单一强调色 */}
              {task.tags && task.tags.length > 0 && (
                <span className="ml-1.5 inline-flex items-center gap-1.5 flex-wrap align-baseline">
                  {task.tags.map((tag) => {
                    const isTagActive = activeTagFilter === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTagClick?.(tag);
                        }}
                        title={
                          isTagActive
                            ? `取消按「#${tag}」筛选`
                            : `点击按「#${tag}」跨分类筛选`
                        }
                        className={`text-[12px] font-normal transition-colors whitespace-nowrap cursor-pointer ${
                          isTagActive
                            ? isDarkGlass
                              ? 'text-[#5EEAD4] underline underline-offset-2 font-medium'
                              : 'text-[#0F766E] underline underline-offset-2 font-medium'
                            : isDarkGlass
                            ? 'text-stone-400 hover:text-stone-200'
                            : 'text-stone-500 hover:text-stone-800'
                        }`}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </span>
              )}

              {task.dueDate && (
                <span
                  className={`ml-1.5 text-[12px] whitespace-nowrap ${
                    overdue
                      ? isDarkGlass
                        ? 'text-rose-300 font-medium'
                        : 'text-[#B93829] font-medium'
                      : isDarkGlass
                      ? 'text-stone-400 font-normal'
                      : 'text-stone-500 font-normal'
                  }`}
                  title={`截止日期: ${task.dueDate}（计划日期: ${task.plannedDate}）`}
                >
                  {overdue ? '· 逾期 ' : '· '}
                  <span className="font-mono-tabular">{formatShortDdl(task.dueDate)}</span>
                </span>
              )}

              {isArchived && (
                <span
                  title="该任务已完成超 7 天并移入归档"
                  className="ml-1.5 inline-flex items-center gap-0.5 text-[12px] font-normal align-baseline whitespace-nowrap text-stone-400"
                >
                  <span aria-hidden="true">·</span>
                  <Archive className="w-3 h-3 inline" />
                  <span>归档</span>
                </span>
              )}
            </span>
          );
        })()}
      </motion.div>

      {/* 右侧紧凑图标操作区：悬停或键盘聚焦时轻盈浮现，绝不挤压标题空间 */}
      <div
        className={`flex items-center gap-0.5 transition-opacity duration-150 shrink-0 ${
          isFocusing || isAiDecomposing || isKeyboardFocused
            ? 'opacity-100'
            : 'opacity-0 [@media(hover:none)]:opacity-85 group-hover:opacity-100 focus-within:opacity-100'
        }`}
      >
        {isArchived && onUnarchiveTask && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUnarchiveTask(task.id);
            }}
            title="取消归档"
            aria-label="取消归档"
            className={`p-1 rounded-md transition-colors cursor-pointer ${
              isDarkGlass
                ? 'text-stone-400 hover:text-white hover:bg-white/12'
                : 'text-stone-500 hover:text-black hover:bg-black/[0.06]'
            }`}
          >
            <ArchiveRestore className="w-3.5 h-3.5" />
          </button>
        )}

        {!isCompleted && !isCancelled && onAiDecompose && (
          <button
            type="button"
            disabled={isAiDecomposing}
            onClick={(e) => {
              e.stopPropagation();
              onAiDecompose(task);
            }}
            title="AI 拆解为 3~5 个可执行子步骤 (快捷键 A)"
            aria-label="AI 拆解子步骤"
            className={`p-1 rounded-md transition-colors cursor-pointer shrink-0 disabled:opacity-60 ${
              isAiDecomposing
                ? isDarkGlass
                  ? 'bg-[#2DD4BF]/20 text-[#5EEAD4]'
                  : 'bg-[#0F766E] text-white'
                : isDarkGlass
                ? 'text-stone-400 hover:text-white hover:bg-white/10'
                : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.06]'
            }`}
          >
            {isAiDecomposing ? (
              <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>
        )}

        {!isCompleted && !isCancelled && onStartFocus && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStartFocus(task);
            }}
            title={
              isFocusing
                ? '正在针对该任务进行专注倒计时'
                : '开启 25 分钟深度专注 (快捷键 F)'
            }
            aria-label="专注此任务"
            className={`inline-flex items-center gap-1 rounded-md transition-colors cursor-pointer shrink-0 ${
              isFocusing
                ? isDarkGlass
                  ? 'px-2 py-0.5 text-[12px] font-medium bg-[#14B8A6] text-stone-950'
                  : 'px-2 py-0.5 text-[12px] font-medium bg-[#0F766E] text-white'
                : isDarkGlass
                ? 'p-1 text-stone-400 hover:text-white hover:bg-white/10'
                : 'p-1 text-stone-500 hover:text-stone-900 hover:bg-black/[0.06]'
            }`}
          >
            <Timer className="w-3.5 h-3.5 shrink-0" />
            {isFocusing && <span>专注中</span>}
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTogglePriority(task.id);
          }}
          title={task.isPriority ? '取消重点标记 (P)' : '设为重点任务 (P)'}
          aria-label={task.isPriority ? '取消重点标记' : '设为重点任务'}
          className={`p-1 rounded-md transition-colors cursor-pointer ${
            task.isPriority
              ? isDarkGlass
                ? 'text-stone-200 hover:bg-white/10'
                : 'text-stone-800 hover:bg-black/[0.05]'
              : isDarkGlass
              ? 'text-stone-400 hover:text-stone-100 hover:bg-white/10'
              : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
          }`}
        >
          <Star className={`w-3.5 h-3.5 ${task.isPriority ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openEditor();
          }}
          title="编辑任务详情 (E)"
          aria-label="编辑任务详情"
          className={`p-1 rounded-md transition-colors cursor-pointer ${
            isDarkGlass
              ? 'text-stone-400 hover:text-stone-100 hover:bg-white/10'
              : 'text-stone-500 hover:text-stone-900 hover:bg-black/[0.05]'
          }`}
        >
          <MoreHorizontal className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.div>

      {/* 行内可展开的子任务步骤清单与附注抽屉 */}
      <AnimatePresence>
        {isSubtasksExpanded &&
          ((task.subtasks && task.subtasks.length > 0) || Boolean(task.note)) && (
            <motion.div
              key="subtasks-drawer"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              onMouseDown={(e) => e.stopPropagation()}
              className="overflow-hidden pl-7 pr-2 pb-1.5 pt-0.5 space-y-1"
            >
              {task.note && (
                <p
                  className={`text-[12px] leading-relaxed whitespace-pre-wrap pb-0.5 ${
                    isDarkGlass ? 'text-stone-300/85' : 'text-stone-600'
                  }`}
                >
                  {task.note}
                </p>
              )}
              {task.subtasks && task.subtasks.length > 0 && (
                <ul className="space-y-0.5">
                  {task.subtasks.map((sub) => (
                    <li key={sub.id}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleInlineSubtask(sub.id);
                        }}
                        className={`w-full text-left py-0.5 px-1.5 -mx-1.5 rounded-md flex items-center gap-2 text-[12px] transition-colors cursor-pointer ${
                          isDarkGlass
                            ? 'hover:bg-white/[0.06] text-stone-200'
                            : 'hover:bg-black/[0.03] text-stone-700'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                            sub.done
                              ? isDarkGlass
                                ? 'bg-emerald-400 border-emerald-400 text-stone-950'
                                : 'bg-[#2C2C29] border-[#2C2C29] text-white'
                              : isDarkGlass
                              ? 'border-stone-400/70 bg-white/[0.03]'
                              : 'border-stone-400 bg-white/80'
                          }`}
                        >
                          {sub.done && <Check className="w-2.5 h-2.5 stroke-[2.8]" />}
                        </span>
                        <span
                          className={`truncate ${
                            sub.done
                              ? isDarkGlass
                                ? 'line-through text-stone-400'
                                : 'line-through text-stone-400'
                              : ''
                          }`}
                        >
                          {sub.title}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          )}
      </AnimatePresence>

      {/* 拖拽放置指示条（释放至下方插入）：使用绝对定位 + pointer-events-none，防止高度跳动引起高频闪烁 */}
      <AnimatePresence>
        {dragOverPosition === 'after' && (
          <motion.div
            key="drop-after"
            initial={{ opacity: 0, scaleX: 0.55 }}
            animate={{ opacity: 1, scaleX: 1 }}
            exit={{ opacity: 0, scaleX: 0.55 }}
            transition={{ type: 'spring', stiffness: 540, damping: 32 }}
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[3px] left-0 right-0 h-[2.5px] bg-amber-500 rounded-full z-30 shadow-xs flex items-center justify-between origin-center"
          >
            <span className="w-2 h-2 -ml-1 rounded-full bg-amber-600 ring-2 ring-white shadow-xs" />
            <span className="w-2 h-2 -mr-1 rounded-full bg-amber-600 ring-2 ring-white shadow-xs" />
          </motion.div>
        )}
      </AnimatePresence>
      {/* 右侧侧拉专注任务详情编辑抽屉 */}
      <TaskDetailDrawer
        isOpen={isEditing}
        task={task}
        categories={categories}
        todayStr={todayStr}
        categoryColor={categoryColor}
        isDarkGlass={isDarkGlass}
        isFirst={isFirst}
        isLast={isLast}
        isFocusing={isFocusing}
        isArchived={isArchived}
        isAiDecomposing={isAiDecomposing}
        soundEnabled={soundEnabled}
        allAvailableTags={allAvailableTags}
        createdInfoText={formatTaskCreationInfo(task.createdAt)}
        onClose={closeEditor}
        onToggleComplete={() => onToggleComplete(task.id)}
        onTogglePriority={() => onTogglePriority(task.id)}
        onSave={(updates) => onUpdateTask(task.id, updates)}
        onMoveOrder={(direction) => onMoveOrder(task.id, direction)}
        onDeleteTask={() => onDeleteTask(task.id)}
        onStartFocus={onStartFocus ? () => onStartFocus(task) : undefined}
        onAiDecompose={onAiDecompose ? () => onAiDecompose(task) : undefined}
        onUnarchiveTask={onUnarchiveTask ? () => onUnarchiveTask(task.id) : undefined}
      />
    </motion.div>
  );
};
