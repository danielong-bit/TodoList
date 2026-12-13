import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Award,
  Calendar,
  CalendarClock,
  Check,
  Cloud,
  CornerDownLeft,
  Download,
  EyeOff,
  Headphones,
  Keyboard,
  Layers,
  Moon,
  Play,
  Plus,
  Search,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Category, Task } from '../types';
import { parseNaturalTaskInput } from '../nlpParser';
import { FLUID_SPRING_SNAPPY } from '../utils/fluidSpring';

export interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkGlass: boolean;
  todayStr: string;
  activeDateStr: string;
  tasks: Task[];
  categories: Category[];
  soundEnabled: boolean;
  ambientLabel: string;
  onCreateNaturalTask: (rawInput: string) => void;
  onJumpToDate: (dateStr: string) => void;
  onToggleTaskComplete: (taskId: string) => void;
  onStartFocusTask: (task: Task) => void;
  onOpenFocusStudio: () => void;
  onOpenCalendar: () => void;
  onOpenEveningReview: () => void;
  onOpenDriveSync: () => void;
  onOpenSettings: () => void;
  onToggleThemePolarity: () => void;
  onToggleSound: () => void;
  onCycleAmbientSound: () => void;
  onExportIcs?: () => void;
  isMonkMode?: boolean;
  onToggleMonkMode?: () => void;
  onOpenRoutinePacks?: () => void;
  onOpenWeeklyWrapped?: () => void;
  onOpenShortcuts?: () => void;
}

interface PaletteItem {
  id: string;
  group: 'create' | 'workspace' | 'tasks';
  title: string;
  subtitle?: string;
  shortcut?: string;
  icon: React.ReactNode;
  taskRef?: Task;
  onSelect: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  onClose,
  isDarkGlass,
  todayStr,
  activeDateStr,
  tasks,
  categories,
  soundEnabled,
  ambientLabel,
  onCreateNaturalTask,
  onJumpToDate,
  onToggleTaskComplete,
  onStartFocusTask,
  onOpenFocusStudio,
  onOpenCalendar,
  onOpenEveningReview,
  onOpenDriveSync,
  onOpenSettings,
  onToggleThemePolarity,
  onToggleSound,
  onCycleAmbientSound,
  onExportIcs,
  isMonkMode = false,
  onToggleMonkMode,
  onOpenRoutinePacks,
  onOpenWeeklyWrapped,
  onOpenShortcuts,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIndex(0);
      const id = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
      return () => window.clearTimeout(id);
    }
  }, [isOpen]);

  const trimmedQuery = query.trim();
  const isExplicitCreate =
    trimmedQuery.startsWith('+') || trimmedQuery.startsWith('>');
  const rawCreateText = isExplicitCreate
    ? trimmedQuery.slice(1).trim()
    : trimmedQuery;

  const parsedCreate = useMemo(() => {
    if (!rawCreateText) return null;
    return parseNaturalTaskInput(
      rawCreateText,
      todayStr,
      activeDateStr,
      categories
    );
  }, [rawCreateText, todayStr, activeDateStr, categories]);

  const items = useMemo<PaletteItem[]>(() => {
    const result: PaletteItem[] = [];
    const qLower = trimmedQuery.toLowerCase();

    // 1. Natural language quick-create item when user prefixes with +/> or types smart tokens
    if (
      parsedCreate &&
      rawCreateText.length > 0 &&
      (isExplicitCreate || parsedCreate.hasSmartTokens)
    ) {
      const meta =
        parsedCreate.summaryParts.length > 0
          ? parsedCreate.summaryParts.join(' · ')
          : `计划 ${activeDateStr === todayStr ? '今天' : activeDateStr.slice(5)}`;
      result.push({
        id: 'quick-create-top',
        group: 'create',
        title: `新建待办：「${parsedCreate.cleanTitle}」`,
        subtitle: `智能解析 · ${meta}`,
        shortcut: 'Enter',
        icon: <Plus className={`w-4 h-4 shrink-0 ${isDarkGlass ? 'text-[#5EEAD4]' : 'text-[#0F766E]'}`} />,
        onSelect: () => {
          onCreateNaturalTask(rawCreateText);
          onClose();
        },
      });
    }

    if (!isExplicitCreate) {
      // 2. Core Workspace Actions（统一暖中性图标色，避免彩虹色喧宾夺主）
      const iconCls = 'w-4 h-4 opacity-70 shrink-0';
      const workspaceCommands: Array<PaletteItem & { keywords: string }> = [
        {
          id: 'cmd-focus-studio',
          group: 'workspace',
          title: '进入 Zen Focus Studio 沉浸专注空间',
          subtitle: '精密刻度表盘 · 杂念捕捉器 · 专注环境音',
          shortcut: 'Alt+F',
          keywords: 'focus zen pomodoro timer 专注 番茄 计时 心流',
          icon: <Timer className={iconCls} />,
          onSelect: () => {
            onClose();
            onOpenFocusStudio();
          },
        },
        {
          id: 'cmd-calendar',
          group: 'workspace',
          title: '打开全月日历与日程规划视图',
          subtitle: '跨日拖拽改期 · 节假日高亮 · 完结热力概览',
          shortcut: 'Alt+C',
          keywords: 'calendar month schedule 日历 月视图 排期 节假日',
          icon: <Calendar className={iconCls} />,
          onSelect: () => {
            onClose();
            onOpenCalendar();
          },
        },
        {
          id: 'cmd-review',
          group: 'workspace',
          title: '开启晚间复盘与明日计划',
          subtitle: '回顾今日交付 · 一键顺延未完事项 · 规划明日重点',
          shortcut: 'Alt+R',
          keywords: 'evening review summary tomorrow 复盘 总结 晚间 明日',
          icon: <Sparkles className={iconCls} />,
          onSelect: () => {
            onClose();
            onOpenEveningReview();
          },
        },
        ...(onToggleMonkMode
          ? [
              {
                id: 'cmd-monk-mode',
                group: 'workspace' as const,
                title: isMonkMode ? '退出「隐修模式」恢复完整工作台' : '开启「隐修模式」极简专注浮条',
                subtitle: '隐藏所有干扰，只留当前 1 件任务 + 实时倒计时 + 完成键',
                shortcut: 'M',
                keywords: 'monk zen minimal focus bar 隐修 极简 浮条 沉浸',
                icon: <EyeOff className={iconCls} />,
                onSelect: () => {
                  onClose();
                  onToggleMonkMode();
                },
              },
            ]
          : []),
        ...(onOpenRoutinePacks
          ? [
              {
                id: 'cmd-routine-packs',
                group: 'workspace' as const,
                title: '打开「场景任务包」一键模板库',
                subtitle: '晨间启动 · 周日大扫除与复盘 · 出差打包清单',
                keywords: 'routine pack template checklist 模板 任务包 清单 晨间 出差',
                icon: <Layers className={iconCls} />,
                onSelect: () => {
                  onClose();
                  onOpenRoutinePacks();
                },
              },
            ]
          : []),
        ...(onOpenWeeklyWrapped
          ? [
              {
                id: 'cmd-weekly-wrapped',
                group: 'workspace' as const,
                title: '查看「每周回顾画报」与专注洞察',
                subtitle: '7 日交付节律 · 黄金高效窗口 · 导出 PNG',
                keywords: 'weekly wrapped report poster insights 画报 周报 总结 洞察 导出',
                icon: <Award className={iconCls} />,
                onSelect: () => {
                  onClose();
                  onOpenWeeklyWrapped();
                },
              },
            ]
          : []),
        ...(onOpenShortcuts
          ? [
              {
                id: 'cmd-shortcuts',
                group: 'workspace' as const,
                title: '查看全键盘快操快捷键速查表',
                subtitle: 'J/K 移动选中 · Space 完成 · F 专注 · T 顺延 · A 拆解',
                shortcut: '?',
                keywords: 'keyboard shortcuts hotkeys vim 快捷键 键盘 帮助',
                icon: <Keyboard className={iconCls} />,
                onSelect: () => {
                  onClose();
                  onOpenShortcuts();
                },
              },
            ]
          : []),
        {
          id: 'cmd-today',
          group: 'workspace',
          title: '跳转回「今天」待办列表',
          subtitle: `定位至今日 (${todayStr}) 并展开主窗口`,
          keywords: 'today jump 今天 今日 回到今天',
          icon: <CalendarClock className={iconCls} />,
          onSelect: () => {
            onJumpToDate(todayStr);
            onClose();
          },
        },
        {
          id: 'cmd-ambient',
          group: 'workspace',
          title: `切换专注声景（当前：${ambientLabel}）`,
          subtitle: '循环切换：雨声 · 白噪音 · 咖啡馆 · 林间溪流 · 壁炉篝火',
          keywords: 'ambient sound rain forest fireplace cafe 环境音 白噪音 雨声 溪流 篝火',
          icon: <Headphones className={iconCls} />,
          onSelect: () => {
            onCycleAmbientSound();
          },
        },
        {
          id: 'cmd-theme',
          group: 'workspace',
          title: isDarkGlass ? '切换为浅色半透明毛玻璃外观' : '切换为深色暗夜毛玻璃外观',
          subtitle: '即时切换窗口主题极性与对比度',
          keywords: 'theme dark light mode 深色 浅色 暗黑 外观 主题',
          icon: isDarkGlass ? (
            <Sun className={iconCls} />
          ) : (
            <Moon className={iconCls} />
          ),
          onSelect: () => {
            onToggleThemePolarity();
            onClose();
          },
        },
        {
          id: 'cmd-sound',
          group: 'workspace',
          title: soundEnabled ? '静音交互微音效' : '开启交互微音效',
          subtitle: '控制任务勾选木琴音与按钮轻触声',
          keywords: 'mute sound audio 静音 音效 声音',
          icon: soundEnabled ? (
            <Volume2 className={iconCls} />
          ) : (
            <VolumeX className={iconCls} />
          ),
          onSelect: () => {
            onToggleSound();
          },
        },
        {
          id: 'cmd-sync',
          group: 'workspace',
          title: '打开数据同步、服务端快照恢复与云备份中心',
          subtitle: '服务端实时持久化 · 历史时间点快照回滚 · Google Drive 云同步',
          keywords: 'sync cloud google drive backup snapshot 云同步 备份 快照 恢复',
          icon: <Cloud className={iconCls} />,
          onSelect: () => {
            onClose();
            onOpenDriveSync();
          },
        },
        ...(onExportIcs
          ? [
              {
                id: 'cmd-export-ics',
                group: 'workspace' as const,
                title: '导出标准 .ics 日历日程文件',
                subtitle: '兼容 Apple 日历 · Outlook · Google Calendar 导入',
                keywords: 'ics calendar export schedule 日历 导出 日程 订阅',
                icon: <Download className={iconCls} />,
                onSelect: () => {
                  onClose();
                  onExportIcs();
                },
              },
            ]
          : []),
        {
          id: 'cmd-settings',
          group: 'workspace',
          title: '打开偏好设置与窗口外观配置',
          subtitle: '壁纸 · 分类管理 · 每日必做规则 · 数据备份导出',
          keywords: 'settings preferences wallpaper 设置 壁纸 分类 导出',
          icon: <Sliders className={iconCls} />,
          onSelect: () => {
            onClose();
            onOpenSettings();
          },
        },
      ];

      for (const cmd of workspaceCommands) {
        if (
          !qLower ||
          cmd.title.toLowerCase().includes(qLower) ||
          (cmd.subtitle && cmd.subtitle.toLowerCase().includes(qLower)) ||
          cmd.keywords.toLowerCase().includes(qLower)
        ) {
          result.push(cmd);
        }
      }

      // 3. Matching Tasks (or top active tasks when query is empty)
      const matchingTasks = tasks
        .filter((t) => {
          if (t.isArchived && !qLower) return false;
          if (!qLower) {
            return (
              t.plannedDate === activeDateStr &&
              (t.status === 'todo' || t.status === 'pending')
            );
          }
          const catName = categoryMap.get(t.categoryId)?.name || '';
          const tagsText = (t.tags || []).join(' ');
          const subsText = (t.subtasks || []).map((s) => s.title).join(' ');
          const full = `${t.title} ${t.note || ''} ${catName} ${tagsText} ${subsText} ${t.plannedDate}`.toLowerCase();
          return full.includes(qLower);
        })
        .sort((a, b) => {
          if (a.status === 'completed' && b.status !== 'completed') return 1;
          if (a.status !== 'completed' && b.status === 'completed') return -1;
          if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
          return b.plannedDate.localeCompare(a.plannedDate);
        })
        .slice(0, qLower ? 12 : 5);

      for (const task of matchingTasks) {
        const cat = categoryMap.get(task.categoryId);
        const subCount = task.subtasks?.length || 0;
        const subDone = task.subtasks?.filter((s) => s.done).length || 0;
        const metaParts = [
          cat?.name || '默认',
          task.plannedDate === todayStr ? '今天' : task.plannedDate.slice(5),
        ];
        if (task.startTime) {
          metaParts.push(
            `${task.startTime}${task.endTime ? `–${task.endTime}` : ''}`
          );
        }
        if (subCount > 0) {
          metaParts.push(`${subDone}/${subCount} 步骤`);
        }
        if (task.status === 'completed') {
          metaParts.push('已完成');
        }

        result.push({
          id: `task-${task.id}`,
          group: 'tasks',
          title: task.title,
          subtitle: metaParts.join(' · '),
          taskRef: task,
          icon: task.isPriority ? (
            <Star className={`w-4 h-4 fill-current shrink-0 ${isDarkGlass ? 'text-stone-300' : 'text-stone-700'}`} />
          ) : (
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: cat?.color || '#6B7280' }}
            />
          ),
          onSelect: () => {
            onJumpToDate(task.plannedDate);
            onClose();
          },
        });
      }
    }

    // 5. Fallback quick-create row whenever query is non-empty and wasn't already added at top
    if (
      parsedCreate &&
      rawCreateText.length > 0 &&
      !result.some((r) => r.id === 'quick-create-top')
    ) {
      const meta =
        parsedCreate.summaryParts.length > 0
          ? parsedCreate.summaryParts.join(' · ')
          : `加入 ${activeDateStr === todayStr ? '今天' : activeDateStr.slice(5)} 待办`;
      result.push({
        id: 'quick-create-fallback',
        group: 'create',
        title: `直接新建待办：「${parsedCreate.cleanTitle}」`,
        subtitle: meta,
        shortcut: 'Enter',
        icon: <Plus className={`w-4 h-4 shrink-0 ${isDarkGlass ? 'text-[#5EEAD4]' : 'text-[#0F766E]'}`} />,
        onSelect: () => {
          onCreateNaturalTask(rawCreateText);
          onClose();
        },
      });
    }

    return result;
  }, [
    trimmedQuery,
    isExplicitCreate,
    rawCreateText,
    parsedCreate,
    activeDateStr,
    todayStr,
    ambientLabel,
    isDarkGlass,
    soundEnabled,
    tasks,
    categoryMap,
    onCreateNaturalTask,
    onClose,
    onOpenFocusStudio,
    onOpenCalendar,
    onOpenEveningReview,
    onJumpToDate,
    onCycleAmbientSound,
    onToggleThemePolarity,
    onToggleSound,
    onOpenDriveSync,
    onExportIcs,
    onOpenSettings,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-palette-idx="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length > 0) {
        setActiveIndex((prev) => (prev + 1) % items.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) {
        setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = items[activeIndex];
      if (target) {
        target.onSelect();
      } else if (rawCreateText) {
        onCreateNaturalTask(rawCreateText);
        onClose();
      }
    }
  };

  const groupLabels: Record<PaletteItem['group'], string> = {
    create: '自然语言速建待办',
    workspace: '快捷指令与工作台',
    tasks: trimmedQuery ? '匹配的任务记录' : '当前日期活跃待办',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="全局命令与智能搜索面板"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-[#12141A]/52 animate-fadeIn"
    >
      <motion.div
        initial={{ opacity: 0, y: -10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={FLUID_SPRING_SNAPPY}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className={`w-full max-w-[580px] rounded-2xl border overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.44)] transition-colors ${
          isDarkGlass
            ? 'qd-dark-theme bg-[#262B35] border-white/15 text-stone-100'
            : 'bg-[#FAF9F5] border-stone-300/90 text-stone-900'
        }`}
      >
        {/* 顶部搜索与自然语言命令输入框 */}
        <div
          className={`px-4 py-3.5 border-b flex items-center gap-3 ${
            isDarkGlass ? 'border-white/10' : 'border-stone-200/85'
          }`}
        >
          <Search
            className={`w-4 h-4 shrink-0 ${
              isDarkGlass ? 'text-stone-400' : 'text-stone-500'
            }`}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索任务、打开任意模块，或输入「+ 明天 14:00 评审设计稿 @work !」直接创建..."
            className={`flex-1 min-w-0 bg-transparent text-[14px] focus:outline-none ${
              isDarkGlass
                ? 'text-stone-100 placeholder:text-stone-500'
                : 'text-stone-900 placeholder:text-stone-400'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              title="清空输入"
              className={`p-1 rounded-lg cursor-pointer ${
                isDarkGlass
                  ? 'text-stone-400 hover:text-stone-200 hover:bg-white/10'
                  : 'text-stone-400 hover:text-stone-700 hover:bg-stone-200/60'
              }`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`px-2 py-0.5 rounded-md border text-[12px] shrink-0 cursor-pointer ${
              isDarkGlass
                ? 'border-white/15 bg-white/[0.05] text-stone-400 hover:text-stone-200'
                : 'border-stone-200 bg-stone-100 text-stone-500 hover:text-stone-800'
            }`}
          >
            Esc
          </button>
        </div>

        {/* 命令与结果列表 */}
        <div
          ref={listRef}
          className={`max-h-[390px] overflow-y-auto p-2 space-y-1 ${
            isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
          }`}
        >
          {items.length === 0 ? (
            <div
              className={`py-10 text-center text-[14px] ${
                isDarkGlass ? 'text-stone-400' : 'text-stone-500'
              }`}
            >
              未找到匹配项 · 输入「+ 任务内容」可立即创建新待办
            </div>
          ) : (
            items.map((item, idx) => {
              const prevGroup = idx > 0 ? items[idx - 1].group : null;
              const showGroupHeader = item.group !== prevGroup;
              const isActive = idx === activeIndex;
              const taskObj = item.taskRef;

              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div
                      className={`px-2.5 pt-2 pb-1 text-[12px] font-semibold select-none ${
                        isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                      }`}
                    >
                      {groupLabels[item.group]}
                    </div>
                  )}
                  <div
                    data-palette-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => item.onSelect()}
                    className={`group px-3 py-2 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      isActive
                        ? isDarkGlass
                          ? 'bg-white/[0.10] border-white/18 text-stone-50'
                          : 'bg-stone-900/[0.06] border-stone-300/80 text-stone-950'
                        : isDarkGlass
                        ? 'border-transparent text-stone-200 hover:bg-white/[0.05] hover:border-white/10'
                        : 'border-transparent text-stone-800 hover:bg-stone-100'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-5 h-5 flex items-center justify-center shrink-0">
                        {item.icon}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-[14px] font-medium truncate ${
                            taskObj?.status === 'completed'
                              ? 'line-through opacity-65'
                              : ''
                          }`}
                        >
                          {item.title}
                        </div>
                        {item.subtitle && (
                          <div
                            className={`text-[12px] truncate ${
                              isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                            }`}
                          >
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {taskObj && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleTaskComplete(taskObj.id);
                            }}
                            title={
                              taskObj.status === 'completed'
                                ? '恢复为未完成'
                                : '直接勾选完成'
                            }
                            className={`px-2 py-1 rounded-lg border text-[12px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                              isDarkGlass
                                ? 'border-white/15 bg-white/[0.06] hover:bg-white/[0.14] text-stone-200'
                                : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-700'
                            }`}
                          >
                            <Check className={`w-3 h-3 ${isDarkGlass ? 'text-[#5EEAD4]' : 'text-[#0F766E]'}`} />
                            <span>
                              {taskObj.status === 'completed' ? '还原' : '完成'}
                            </span>
                          </button>
                          {taskObj.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onStartFocusTask(taskObj);
                                onClose();
                              }}
                              title="对此任务开启专注计时"
                              className={`px-2 py-1 rounded-lg border text-[12px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                                isDarkGlass
                                  ? 'border-white/15 bg-white/[0.06] hover:bg-white/[0.14] text-stone-200'
                                  : 'border-stone-200 bg-white hover:bg-stone-100 text-stone-700'
                              }`}
                            >
                              <Play className="w-3 h-3 opacity-75" />
                              <span>专注</span>
                            </button>
                          )}
                        </>
                      )}

                      {item.shortcut && (
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[12px] whitespace-nowrap shrink-0 ${
                            isDarkGlass
                              ? 'border-white/15 bg-white/[0.05] text-stone-400'
                              : 'border-stone-200 bg-stone-100 text-stone-500'
                          }`}
                        >
                          {item.shortcut}
                        </span>
                      )}

                      {isActive && !item.shortcut && !taskObj && (
                        <CornerDownLeft
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isDarkGlass ? 'text-[#5EEAD4]' : 'text-[#0F766E]'
                          }`}
                        />
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* 底部快捷键提示条 */}
        <div
          className={`px-4 py-2 border-t flex items-center justify-between gap-3 text-[12px] ${
            isDarkGlass
              ? 'border-white/12 bg-[#222730] text-stone-300'
              : 'border-stone-200/80 bg-stone-100/70 text-stone-500'
          }`}
        >
          <span className="truncate">
            支持语法：明天 · 14:00-15:30 · ddl:11/25 · @work · #标签 · !重点
          </span>
          <span className="whitespace-nowrap shrink-0">
            ↑↓ 选择 · Enter 执行
          </span>
        </div>
      </motion.div>
    </div>
  );
};
