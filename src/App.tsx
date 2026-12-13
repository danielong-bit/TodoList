import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Star,
  Undo2,
  Check,
  Sparkles,
  Search,
  X,
  Play,
  Pause,
  RotateCcw,
  Timer,
  ArrowUpDown,
  Volume2,
  VolumeX,
  Repeat,
  FolderInput,
  CalendarClock,
  Mic,
  MicOff,
  Headphones,
  CloudRain,
  Wind,
  Coffee,
  Cloud,
  CloudOff,
  RefreshCw,
  AlertTriangle,
  Laptop,
  Smartphone,
  ArrowDownToLine,
  Archive,
  ArchiveRestore,
  Pin,
  ArrowRight,
  Sliders,
  Sun,
  Moon,
  Wallet,
  Tag,
  Palette,
  Maximize2,
  LayoutGrid,
  Trees,
  Flame,
  Command,
} from 'lucide-react';
import {
  playTaskCompleteSound,
  playTaskAddSound,
  playFocusTimerSound,
  playFocusFinishSound,
  playToggleSound,
  playCommandOpenSound,
  syncAmbientAudio,
  setAmbientAudioVolume,
} from './sound';
import {
  FLUID_SPRING_CRITICAL,
  FLUID_SPRING_LIST,
  FLUID_SPRING_SNAPPY,
  WIDGET_BOUNDARY_SPRING,
  WIDGET_FREE_SPRING,
  integrateSpring1D,
  projectMomentum,
  rubberBandClamp,
  useOverscrollRubberBand,
} from './utils/fluidSpring';
import {
  AMBIENT_SOUND_OPTIONS,
  AmbientSoundType,
  AppDataState,
  Category,
  CategoryIconKey,
  DailyMustDoRule,
  EveningReviewDraft,
  EveningReviewSnapshot,
  STATUS_LABELS,
  Task,
  TaskStatus,
  WALLPAPER_PRESET_ITEMS,
  WIDGET_WIDTH_MAP,
  WINDOW_BG_GRADIENT_PRESETS,
  WidgetSettings,
  addDaysStr,
  createInitialAppState,
  formatClockSubDate,
  formatHeaderDateEn,
  getLocalTodayStr,
  getWindowEffectiveIsDarkGlass,
  hexToRgba,
  resolveCategoryColor,
  CATEGORY_COLOR_PRESETS,
  isCompletedTaskOlderThan7Days,
  BUOY_SURPRISE_COMBOS,
  getBuoyMascotQuip,
  RoutinePackTemplate,
  createDefaultRoutinePacks,
} from './types';
import {
  getActiveClientProfile,
  loadAppState,
  saveAppState,
} from './storage';
import {
  deleteDriveSyncFileWithConfirmation,
  enqueuePendingChange,
  getAccessToken,
  googleSignIn,
  initAuth,
  loadClientSyncMeta,
  loadPendingQueue,
  logoutGoogle,
  performClientSync,
  saveClientSyncMeta,
  SyncStatusState,
} from './googleDriveSync';
import {
  CalendarEventItem,
  HolidayRegionKey,
  fetchGoogleCalendarHighlights,
  loadHolidayRegion,
  saveHolidayRegion,
} from './googleCalendar';
import { TaskItem } from './components/TaskItem';
import { EveningReviewModal } from './components/EveningReviewModal';
import { PreviewControls, SettingsTabKey } from './components/PreviewControls';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from './components/CategoryIcon';
import { CalendarSummaryCard } from './components/CalendarSummaryCard';
import { CalendarViewOverlay } from './components/CalendarViewOverlay';
import { QuickDateTimePicker } from './components/QuickDateTimePicker';
import { GoogleDriveSyncModal } from './components/GoogleDriveSyncModal';
import { DesktopConfettiBurst } from './components/BuoyMascot';
import {
  DailyFocusMetrics,
  FocusStudioOverlay,
} from './components/FocusStudioOverlay';
import { parseNaturalTaskInput } from './nlpParser';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { DesktopQuickDock } from './components/DesktopQuickDock';
import {
  type KuroCatPrefs,
  loadKuroCatPrefs,
  saveKuroCatPrefs,
} from './kurocat/preferences';
import { ShortcutCheatSheetModal } from './components/ShortcutCheatSheetModal';
import { ProcrastinationBusterCard } from './components/ProcrastinationBusterCard';
import { MonkModeBar, getCircadianPhase } from './components/MonkModeBar';
import { RoutinePacksModal } from './components/RoutinePacksModal';
import { WeeklyWrappedModal } from './components/WeeklyWrappedModal';
import {
  downloadIcsSchedule,
  fetchBuiltinHolidays,
  requestAiDecomposeTask,
} from './apiClient';
import { BentoWorkspace } from './components/finesse/BentoWorkspace';
import { DayQueuePanel } from './components/DayQueuePanel';

const KuroCatCompanion = React.lazy(() => import('./components/KuroCatCompanion').then(module => ({ default: module.KuroCatCompanion })));

export default function App() {
  const [activeClientProfile] = useState(() => getActiveClientProfile());
  const [initialLoad] = useState(() => loadAppState(getActiveClientProfile()));
  const [appState, setAppState] = useState<AppDataState>(initialLoad.state);
  const isDarkGlass = getWindowEffectiveIsDarkGlass(appState.settings);
  const [workspaceView, setWorkspaceView] = useState<'bento' | 'desktop'>(() => {
    try {
      const saved = window.localStorage.getItem('qd_workspace_view_v1');
      return saved === 'desktop' ? 'desktop' : 'bento';
    } catch {
      return 'bento';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('qd_workspace_view_v1', workspaceView);
    } catch {
      // ignore storage quota errors
    }
  }, [workspaceView]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', isDarkGlass ? 'dark' : 'light');
    root.classList.toggle('dark', isDarkGlass);
  }, [isDarkGlass]);

  const [storageAvailable] = useState<boolean>(initialLoad.storageAvailable);
  const [storageError, setStorageError] = useState<string | null>(
    initialLoad.errorMessage || null
  );

  // Google Drive (appDataFolder) & Server Persistence Sync State
  const [isDriveSyncModalOpen, setIsDriveSyncModalOpen] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatusState>(() =>
    !navigator.onLine ? 'offline' : 'synced'
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [googleUser, setGoogleUser] = useState<{
    email: string | null;
    displayName: string | null;
  } | null>(null);
  const [isSigningInGoogle, setIsSigningInGoogle] = useState<boolean>(false);
  const syncDebounceTimerRef = useRef<number | null>(null);
  const isApplyingSyncedStateRef = useRef<boolean>(false);
  const syncInFlightRef = useRef<Promise<void> | null>(null);

  const todayStr = getLocalTodayStr();
  const [activeDate, setActiveDate] = useState<string>(todayStr);
  const [activeTab, setActiveTab] = useState<TaskStatus>('todo');
  const [showHeaderMiniStrip, setShowHeaderMiniStrip] = useState<boolean>(false);
  const [isCalendarViewOpen, setIsCalendarViewOpen] = useState<boolean>(false);

  // Google Calendar (Holidays & Important Dates) State
  const [calendarEventsByDate, setCalendarEventsByDate] = useState<
    Record<string, CalendarEventItem[]>
  >({});
  const [allCalendarEvents, setAllCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [isLoadingCalendar, setIsLoadingCalendar] = useState<boolean>(false);
  const [needsCalendarAuth, setNeedsCalendarAuth] = useState<boolean>(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [hasCalendarToken, setHasCalendarToken] = useState<boolean>(false);
  const [holidayRegion, setHolidayRegion] = useState<HolidayRegionKey>(() =>
    loadHolidayRegion()
  );

  // 展开与收起状态（首次打开时不触发缩放进入动画，避免浏览器将 backdrop-blur 文本缓存为模糊纹理）
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [hasToggledExpand, setHasToggledExpand] = useState<boolean>(false);
  const hasPointerEnteredCardRef = useRef<boolean>(false);
  const [isPointerInsideCard, setIsPointerInsideCard] = useState<boolean>(false);
  const [editingTaskCount, setEditingTaskCount] = useState<number>(0);
  const [isQuickAddFocused, setIsQuickAddFocused] = useState<boolean>(false);
  const [showQuickAddOptions, setShowQuickAddOptions] = useState<boolean>(false);
  const [isReviewOpen, setIsReviewOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [smartParseEnabled, setSmartParseEnabled] = useState<boolean>(true);

  // 浮标互动惊喜状态：桌面自由巡逻朝向、趣味台词气泡、全清庆祝礼花与右键快捷菜单
  const [roamFacingDir, setRoamFacingDir] = useState<'left' | 'right'>('right');
  const [buoySpeechText, setBuoySpeechText] = useState<string | null>(null);
  const [showBuoyQuickMenu, setShowBuoyQuickMenu] = useState<boolean>(false);
  const [confettiState, setConfettiState] = useState<{
    key: number;
    x: number;
    y: number;
  }>({ key: 0, x: 240, y: 180 });
  const buoySpeechTimerRef = useRef<number | null>(null);
  const lastSurpriseComboIdxRef = useRef<number>(-1);

  const changeExpanded = (next: boolean) => {
    setHasToggledExpand(true);
    setShowBuoyQuickMenu(false);
    setIsExpanded(next);
  };

  // 快速添加表单与历史任务自动补全状态
  const quickAddInputRef = useRef<HTMLInputElement>(null);
  const [newTodoTitle, setNewTodoTitle] = useState<string>('');
  const [newTodoCategory, setNewTodoCategory] = useState<string>(
    appState.categories[1]?.id || appState.categories[0]?.id || 'cat-life'
  );
  const hasUserManuallyPickedCategoryRef = useRef<boolean>(false);
  const [newTodoDueDate, setNewTodoDueDate] = useState<string>('');
  const [newTodoStartTime, setNewTodoStartTime] = useState<string>('');
  const [newTodoEndTime, setNewTodoEndTime] = useState<string>('');
  const [newTodoPriority, setNewTodoPriority] = useState<boolean>(false);
  const [newTodoIsDailyMustDo, setNewTodoIsDailyMustDo] = useState<boolean>(false);
  const [newTodoTags, setNewTodoTags] = useState<string[]>([]);
  const [newTodoTagInput, setNewTodoTagInput] = useState<string>('');
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState<number>(-1);
  const [isAutocompleteDismissed, setIsAutocompleteDismissed] =
    useState<boolean>(false);

  // 麦克风语音转文字状态与引用（支持点击录音图标或长按快速添加输入框触发）
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [voiceWaveLevel, setVoiceWaveLevel] = useState<number>(0);
  const speechRecognitionRef = useRef<any>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const waveRafRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const preRecordTitleRef = useRef<string>('');
  const hasRecognizedTextRef = useRef<boolean>(false);

  // 紧急与优先关注词汇检测（如『紧急』、『立刻』、『加急』、『asap』）
  const URGENT_REGEX =
    /(紧急|立刻|马上|尽快|火急|加急|urgent|asap|priority|important|critical|立即)/i;

  // 轻量提示与删除撤销状态（支持单条或批量删除撤销）
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [deletedTasksBackup, setDeletedTasksBackup] = useState<Task[] | null>(
    null
  );

  // 批量选择模式与选中任务 ID 集合
  const [isBatchMode, setIsBatchMode] = useState<boolean>(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);

  // 纯键盘快操选中、隐修模式、场景任务包、每周画报、AI 拆解状态
  const [keyboardFocusedTaskId, setKeyboardFocusedTaskId] = useState<string | null>(null);
  const [externalEditTarget, setExternalEditTarget] = useState<{
    taskId: string;
    nonce: number;
  } | null>(null);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState<boolean>(false);
  const [isMonkMode, setIsMonkMode] = useState<boolean>(false);
  const [monkQueueIndex, setMonkQueueIndex] = useState<number>(0);
  const [isRoutinePacksOpen, setIsRoutinePacksOpen] = useState<boolean>(false);
  const [isWeeklyWrappedOpen, setIsWeeklyWrappedOpen] = useState<boolean>(false);
  const [aiDecomposingTaskId, setAiDecomposingTaskId] = useState<string | null>(null);
  const [currentHour, setCurrentHour] = useState<number>(() => new Date().getHours());

  // 克制红点「点进去即消失」状态：仅对被动新内容（晚间复盘 / 每周画报）生效，持久化避免反复打扰
  const [seenReviewBadgeDate, setSeenReviewBadgeDate] = useState<string>(() => {
    try {
      return localStorage.getItem('qd_badge_seen_review_date') || '';
    } catch {
      return '';
    }
  });
  const [seenWrappedBadgeWeek, setSeenWrappedBadgeWeek] = useState<string>(() => {
    try {
      return localStorage.getItem('qd_badge_seen_wrapped_week') || '';
    } catch {
      return '';
    }
  });
  const [kuroCatPrefs, setKuroCatPrefs] = useState<KuroCatPrefs>(() =>
    loadKuroCatPrefs()
  );

  useEffect(() => {
    saveKuroCatPrefs(kuroCatPrefs);
  }, [kuroCatPrefs]);

  // 规则：被动新内容的纯圆点，用户点进去即刻消失并持久化，绝不反复打扰
  useEffect(() => {
    if (!isReviewOpen || seenReviewBadgeDate === todayStr) return;
    setSeenReviewBadgeDate(todayStr);
    try {
      localStorage.setItem('qd_badge_seen_review_date', todayStr);
    } catch {
      // ignore storage quota errors
    }
  }, [isReviewOpen, seenReviewBadgeDate, todayStr]);

  useEffect(() => {
    if (!isWeeklyWrappedOpen) return;
    const weekStartStr = addDaysStr(
      todayStr,
      -((new Date(`${todayStr}T00:00:00`).getDay() + 6) % 7)
    );
    if (seenWrappedBadgeWeek === weekStartStr) return;
    setSeenWrappedBadgeWeek(weekStartStr);
    try {
      localStorage.setItem('qd_badge_seen_wrapped_week', weekStartStr);
    } catch {
      // ignore storage quota errors
    }
  }, [isWeeklyWrappedOpen, seenWrappedBadgeWeek, todayStr]);

  // 批量顺延任务状态与撤销快照（在状态栏自动提示「已顺延」）
  const [postponeNotice, setPostponeNotice] = useState<{
    count: number;
    targetDate: string;
  } | null>(null);
  const [postponedBackup, setPostponedBackup] = useState<{
    taskIds: string[];
    previousPlannedDates: Record<string, string>;
  } | null>(null);
  const postponeTimerRef = useRef<number | null>(null);

  // 极简搜索框 (Ctrl+F) 与当前选中分类过滤状态（支持 Pin Search 跨标签页持久保持）
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearchFocused, setIsSearchFocused] = useState<boolean>(false);
  const [isSearchBarOpen, setIsSearchBarOpen] = useState<boolean>(false);
  const [isSearchPinned, setIsSearchPinned] = useState<boolean>(() =>
    Boolean(appState.settings.pinSearch)
  );
  const [selectedCategoryFilter, setSelectedCategoryFilter] =
    useState<string>('all');
  const [selectedTagFilter, setSelectedTagFilter] = useState<string | null>(null);

  useEffect(() => {
    if (appState.settings.pinSearch !== undefined) {
      setIsSearchPinned(Boolean(appState.settings.pinSearch));
    }
  }, [appState.settings.pinSearch]);

  // 单项任务 / 自由心流深度专注倒计时、沉浸空间与今日量化专注指标
  const [focusDurationSec, setFocusDurationSec] = useState<number>(25 * 60);
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const [focusRemainingSec, setFocusRemainingSec] =
    useState<number>(25 * 60);
  const [isFocusRunning, setIsFocusRunning] = useState<boolean>(false);
  const [focusFinished, setFocusFinished] = useState<boolean>(false);
  const [showAmbientMenu, setShowAmbientMenu] = useState<boolean>(false);
  const [isFocusStudioOpen, setIsFocusStudioOpen] = useState<boolean>(false);
  const [dailyFocusMetrics, setDailyFocusMetrics] = useState<DailyFocusMetrics>(
    () => {
      try {
        const raw = localStorage.getItem('quietdesk_daily_focus_metrics_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as DailyFocusMetrics;
          if (parsed && parsed.date === todayStr) {
            return {
              date: todayStr,
              sessions: Number(parsed.sessions) || 0,
              minutes: Number(parsed.minutes) || 0,
            };
          }
        }
      } catch {
        // ignore storage read error
      }
      return { date: todayStr, sessions: 0, minutes: 0 };
    }
  );

  useEffect(() => {
    if (dailyFocusMetrics.date !== todayStr) {
      setDailyFocusMetrics({ date: todayStr, sessions: 0, minutes: 0 });
      return;
    }
    try {
      localStorage.setItem(
        'quietdesk_daily_focus_metrics_v1',
        JSON.stringify(dailyFocusMetrics)
      );
    } catch {
      // ignore storage write error
    }
  }, [dailyFocusMetrics, todayStr]);

  // 任务项拖拽重排序、分类移动以及拖拽至状态标签 (Pending/Completed/Cancelled) 目标状态
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<{
    taskId: string;
    position: 'before' | 'after';
  } | null>(null);
  const [dragOverCategoryId, setDragOverCategoryId] = useState<string | null>(null);
  const [dragOverTabStatus, setDragOverTabStatus] = useState<TaskStatus | null>(null);
  const [pendingCategoryMove, setPendingCategoryMove] = useState<{
    task: Task;
    sourceCategory: Category;
    targetCategory: Category;
  } | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabKey | undefined>(
    undefined
  );
  const [showWallpaperModal, setShowWallpaperModal] = useState<boolean>(false);

  const openSettingsAtTab = (tab: SettingsTabKey = 'appearance') => {
    setSettingsInitialTab(tab);
    setShowSettingsModal(true);
  };

  useEffect(() => {
    setSelectedTaskIds([]);
  }, [activeDate, activeTab]);

  // 实时时钟（支持 12/24 小时制切换及是否显示秒数）
  const formatLiveClock = React.useCallback(
    (now: Date) => {
      const is24h = appState.settings.clockFormat24h !== false;
      const showSec = Boolean(appState.settings.clockShowSeconds);
      let hours = now.getHours();
      let suffix = '';
      if (!is24h) {
        suffix = hours >= 12 ? ' PM' : ' AM';
        hours = hours % 12 || 12;
      }
      const hh = String(hours).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      return `${hh}:${mm}${showSec ? `:${ss}` : ''}${suffix}`;
    },
    [appState.settings.clockFormat24h, appState.settings.clockShowSeconds]
  );

  const [clockTimeStr, setClockTimeStr] = useState<string>(() =>
    formatLiveClock(new Date())
  );

  useEffect(() => {
    setClockTimeStr(formatLiveClock(new Date()));
    const intervalMs = appState.settings.clockShowSeconds ? 1000 : 10000;
    const intervalId = window.setInterval(() => {
      setClockTimeStr(formatLiveClock(new Date()));
    }, intervalMs);
    return () => window.clearInterval(intervalId);
  }, [formatLiveClock, appState.settings.clockShowSeconds]);

  const formatCustomSubDateStr = (dateStr: string): string => {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    const parts: string[] = [];
    if (appState.settings.clockShowYear) {
      parts.push(`${y}年`);
    }
    if (appState.settings.clockShowDate !== false) {
      parts.push(`${m}月${d}日`);
    }
    if (appState.settings.clockShowWeekday !== false) {
      parts.push(weekdays[dt.getDay()] || '');
    }
    if (parts.length === 0) return formatClockSubDate(dateStr);
    return parts.join(' ');
  };

  // 始终持有最新 appState 引用，避免 window focus / 定时同步闭包读取旧状态覆盖用户刚修改的设置
  const latestAppStateRef = useRef<AppDataState>(appState);
  latestAppStateRef.current = appState;

  // auto-theme 自动日夜主题与昼夜氛围联动：定时同步当前小时并在开启自动模式时切换日夜毛玻璃
  useEffect(() => {
    const syncHourAndTheme = () => {
      const hour = new Date().getHours();
      setCurrentHour(hour);
      const settings = latestAppStateRef.current.settings;
      if (!settings.autoTheme && !settings.circadianAtmosphere) return;
      const targetTheme = hour >= 18 || hour < 6 ? 'dark-glass' : 'light-glass';
      if (settings.themeStyle !== targetTheme) {
        setAppState((prev) => {
          if (
            (!prev.settings.autoTheme && !prev.settings.circadianAtmosphere) ||
            prev.settings.themeStyle === targetTheme
          ) {
            return prev;
          }
          const nextState: AppDataState = {
            ...prev,
            settings: {
              ...prev.settings,
              themeStyle: targetTheme,
            },
          };
          latestAppStateRef.current = nextState;
          saveAppState(nextState, activeClientProfile);
          return nextState;
        });
      }
    };
    syncHourAndTheme();
    const timerId = window.setInterval(syncHourAndTheme, 30000);
    return () => window.clearInterval(timerId);
  }, [
    appState.settings.autoTheme,
    appState.settings.circadianAtmosphere,
    activeClientProfile,
  ]);

  // 自动保存到当前活跃客户端的独立 localStorage 命名空间，并在本地修改后触发防抖同步 (1800ms)
  useEffect(() => {
    if (!storageAvailable) return;
    const res = saveAppState(appState, activeClientProfile);
    if (!res.ok && res.error) {
      setStorageError(res.error);
    }

    if (isApplyingSyncedStateRef.current) {
      isApplyingSyncedStateRef.current = false;
      return;
    }

    if (syncDebounceTimerRef.current !== null) {
      window.clearTimeout(syncDebounceTimerRef.current);
    }
    syncDebounceTimerRef.current = window.setTimeout(() => {
      void runSyncForActiveClient(latestAppStateRef.current, true);
    }, 1800);

    return () => {
      if (syncDebounceTimerRef.current !== null) {
        window.clearTimeout(syncDebounceTimerRef.current);
      }
    };
  }, [appState, storageAvailable, activeClientProfile]);

  const runSyncForActiveClient = async (
    stateOverride?: AppDataState,
    silent = false
  ) => {
    if (!storageAvailable) return;
    if (!navigator.onLine) {
      setSyncStatus('offline');
      if (!silent) showToast('当前处于离线模式，修改已安全存入本地待同步队列');
      return;
    }
    // Focus/visibility events and debounced saves can all ask for a sync.
    // A single flight prevents older requests from racing a newer write.
    if (syncInFlightRef.current) return syncInFlightRef.current;
    const snapshot = stateOverride === latestAppStateRef.current ? stateOverride : latestAppStateRef.current;
    const stillCurrent = () => latestAppStateRef.current === snapshot;

    const flight = (async () => {
      setSyncStatus('syncing');
      setSyncError(null);
      const res = await performClientSync(activeClientProfile, snapshot, { canCommitLocal: stillCurrent });
      if (!stillCurrent()) return;
      setSyncStatus(res.status);
      if (res.ok) {
        isApplyingSyncedStateRef.current = true;
        const mergedWithLatestSettings: AppDataState = {
          ...res.mergedState,
          settings: { ...res.mergedState.settings, ...latestAppStateRef.current.settings },
        };
        latestAppStateRef.current = mergedWithLatestSettings;
        saveAppState(mergedWithLatestSettings, activeClientProfile);
        setAppState(mergedWithLatestSettings);
        if (!silent) showToast(res.cloudSource === 'google-drive-appdata'
          ? '已同步至 Google Drive'
          : res.cloudSource === 'server-persistence' ? '已同步至服务端' : '已保存在本机');
      } else {
        setSyncError(res.errorMessage || null);
        if (!silent && res.errorMessage) showToast(res.errorMessage);
      }
    })();
    syncInFlightRef.current = flight;
    try {
      await flight;
    } finally {
      syncInFlightRef.current = null;
      // A later local edit will not be overwritten or dropped from the queue.
      // If its debounced attempt joined this flight, send it on the next pass.
      if (latestAppStateRef.current !== snapshot && !isApplyingSyncedStateRef.current && navigator.onLine) {
        window.setTimeout(() => { void runSyncForActiveClient(undefined, true); }, 0);
      }
    }
  };

  const loadGoogleCalendarData = React.useCallback(
    async (
      regionOverride?: HolidayRegionKey,
      tokenOverride?: string | null,
      rangeStartOverride?: string,
      rangeEndOverride?: string
    ) => {
      const targetRegion = regionOverride ?? holidayRegion;
      const startStr = rangeStartOverride ?? addDaysStr(todayStr, -35);
      const endStr = rangeEndOverride ?? addDaysStr(todayStr, 90);
      const token =
        tokenOverride !== undefined ? tokenOverride : await getAccessToken();

      setIsLoadingCalendar(true);
      setCalendarError(null);
      try {
        // 1. 零授权即用：始终从服务端内置多地区节假日引擎加载节假日
        const builtinEvents = await fetchBuiltinHolidays(
          startStr,
          endStr,
          targetRegion
        );
        const mergedList: CalendarEventItem[] = [...builtinEvents];
        const seenKeys = new Set(
          builtinEvents.map(
            (ev) => `${ev.dateStr}::${ev.kind}::${ev.title.trim().toLowerCase()}`
          )
        );

        // 2. 若已登录 Google 日历，则叠加个人重要日程与订阅节假日并去重
        if (token) {
          setHasCalendarToken(true);
          const res = await fetchGoogleCalendarHighlights(
            token,
            startStr,
            endStr,
            targetRegion
          );
          if (res.needsReauth) {
            setNeedsCalendarAuth(true);
            setCalendarError(res.errorMessage || '需要重新授权 Google 日历权限');
          } else {
            setNeedsCalendarAuth(false);
            for (const ev of res.allEvents) {
              const dedupeKey = `${ev.dateStr}::${ev.kind}::${ev.title
                .trim()
                .toLowerCase()}`;
              if (!seenKeys.has(dedupeKey)) {
                seenKeys.add(dedupeKey);
                mergedList.push(ev);
              }
            }
          }
        } else {
          setHasCalendarToken(false);
        }

        mergedList.sort((a, b) => {
          const dCmp = a.dateStr.localeCompare(b.dateStr);
          if (dCmp !== 0) return dCmp;
          if (a.kind !== b.kind) return a.kind === 'holiday' ? -1 : 1;
          return a.title.localeCompare(b.title);
        });

        const grouped: Record<string, CalendarEventItem[]> = {};
        for (const ev of mergedList) {
          if (!grouped[ev.dateStr]) grouped[ev.dateStr] = [];
          grouped[ev.dateStr].push(ev);
        }

        if (rangeStartOverride && rangeEndOverride) {
          setCalendarEventsByDate((prev) => ({
            ...prev,
            ...grouped,
          }));
        } else {
          setCalendarEventsByDate(grouped);
          setAllCalendarEvents(mergedList);
        }
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : '加载日历与节假日数据失败';
        setCalendarError(msg);
      } finally {
        setIsLoadingCalendar(false);
      }
    },
    [holidayRegion, todayStr]
  );

  const handleCalendarMonthRangeChange = React.useCallback(
    (startDateStr: string, endDateStr: string) => {
      void loadGoogleCalendarData(undefined, undefined, startDateStr, endDateStr);
    },
    [loadGoogleCalendarData]
  );

  const handleChangeHolidayRegion = (nextRegion: HolidayRegionKey) => {
    setHolidayRegion(nextRegion);
    saveHolidayRegion(nextRegion);
    void loadGoogleCalendarData(nextRegion);
  };

  const upcomingCalendarEvents = React.useMemo(() => {
    return allCalendarEvents.filter((ev) => ev.dateStr >= todayStr);
  }, [allCalendarEvents, todayStr]);

  // 标记首屏任务列表是否已完成首次挂载，用于区分首屏级联入场与后续新建任务即时入场
  const hasInitialListMountedRef = useRef(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      hasInitialListMountedRef.current = true;
    }, 450);
    return () => window.clearTimeout(timer);
  }, []);

  // 初始化内置节假日、Firebase / Google Auth 监听，并在应用启动、窗口唤醒 (resume/focus)、网络恢复 (online) 时自动同步
  useEffect(() => {
    // 立即加载内置多地区节假日（无需登录 Google 即可开箱展示）
    void loadGoogleCalendarData(undefined, null);

    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser({
          email: user.email,
          displayName: user.displayName,
        });
        if (token) {
          setHasCalendarToken(true);
          void loadGoogleCalendarData(undefined, token);
        }
      },
      () => {
        setHasCalendarToken(false);
      }
    );

    // Sync on launch
    void runSyncForActiveClient(undefined, true);

    const handleResumeOrOnline = () => {
      if (document.visibilityState === 'visible') {
        void runSyncForActiveClient(undefined, true);
      }
    };
    const handleOffline = () => {
      setSyncStatus('offline');
    };

    window.addEventListener('focus', handleResumeOrOnline);
    window.addEventListener('online', handleResumeOrOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleResumeOrOnline);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleResumeOrOnline);
      window.removeEventListener('online', handleResumeOrOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleResumeOrOnline);
    };
  }, [activeClientProfile]);

  const handleGoogleLogin = async () => {
    setIsSigningInGoogle(true);
    setSyncError(null);
    try {
      const res = await googleSignIn();
      if (res) {
        setGoogleUser({
          email: res.user.email,
          displayName: res.user.displayName,
        });
        showToast(
          `已连接 Google Drive 与日历：${
            res.user.email || res.user.displayName || '已授权'
          }`
        );
        setHasCalendarToken(true);
        setNeedsCalendarAuth(false);
        await Promise.all([
          runSyncForActiveClient(appState, false),
          loadGoogleCalendarData(undefined, res.accessToken),
        ]);
      }
    } catch (err: any) {
      const code = String(err?.code || '');
      const message = String(err?.message || '');
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        message.includes('auth/popup-closed-by-user') ||
        message.includes('auth/cancelled-popup-request')
      ) {
        return;
      }
      const msg =
        err instanceof Error ? err.message : 'Google 授权登录未完成，请重试';
      setSyncError(msg);
      showToast(msg);
    } finally {
      setIsSigningInGoogle(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logoutGoogle();
    setGoogleUser(null);
    setHasCalendarToken(false);
    setNeedsCalendarAuth(false);
    setCalendarError(null);
    void loadGoogleCalendarData(undefined, null);
    showToast('已退出 Google 账号并恢复内置节假日日历');
  };

  const handleDeleteCloudDataConfirmed = async () => {
    const token = await getAccessToken();
    const meta = loadClientSyncMeta(activeClientProfile);
    if (token && meta.driveFileId) {
      await deleteDriveSyncFileWithConfirmation(token, meta.driveFileId);
    }
    saveClientSyncMeta({
      ...meta,
      driveFileId: null,
      lastSyncedAt: null,
    });
    showToast('已安全清理云端 appDataFolder 同步文件，本地数据完好保留');
  };

  const showToast = (msg: string, withUndo = false) => {
    setToastMsg(msg);
    if (!withUndo) {
      setDeletedTasksBackup(null);
    }
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // 悬停 300ms 展开 / 移开 800ms 自动收起定时器
  const hoverExpandTimerRef = useRef<number | null>(null);
  const collapseTimerRef = useRef<number | null>(null);

  const clearHoverTimers = () => {
    if (hoverExpandTimerRef.current !== null) {
      window.clearTimeout(hoverExpandTimerRef.current);
      hoverExpandTimerRef.current = null;
    }
    if (collapseTimerRef.current !== null) {
      window.clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
  };

  const isCardDraggingRef = useRef<boolean>(false);
  const [isResizing, setIsResizing] = useState<boolean>(false);

  const isBusyEditing =
    isCardDraggingRef.current ||
    editingTaskCount > 0 ||
    isQuickAddFocused ||
    isSearchFocused ||
    searchQuery.trim().length > 0 ||
    showQuickAddOptions ||
    isReviewOpen ||
    isDriveSyncModalOpen ||
    isFocusStudioOpen ||
    isCommandPaletteOpen ||
    isCalendarViewOpen ||
    showSettingsModal ||
    showWallpaperModal ||
    isBatchMode ||
    selectedTaskIds.length > 0 ||
    draggedTaskId !== null ||
    dragOverCategoryId !== null ||
    pendingCategoryMove !== null ||
    isResizing;

  // 深度专注倒计时每秒跳动逻辑（支持任意时长及自由心流模式）
  useEffect(() => {
    if (!isFocusRunning) return;
    const timerId = window.setInterval(() => {
      setFocusRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [isFocusRunning]);

  // 专注计时自然归零时精确结算一次今日专注轮次与累计时长
  useEffect(() => {
    if (isFocusRunning && focusRemainingSec === 0) {
      setIsFocusRunning(false);
      setFocusFinished(true);
      playFocusFinishSound(appState.settings.soundEnabled);
      const addedMins = Math.max(1, Math.round(focusDurationSec / 60));
      setDailyFocusMetrics((prev) => ({
        date: todayStr,
        sessions: (prev.date === todayStr ? prev.sessions : 0) + 1,
        minutes: (prev.date === todayStr ? prev.minutes : 0) + addedMins,
      }));
      showToast(`🎉 完成一轮 ${addedMins} 分钟专注！`);
    }
  }, [
    isFocusRunning,
    focusRemainingSec,
    focusDurationSec,
    todayStr,
    appState.settings.soundEnabled,
  ]);

  const handleStartFocus = (task: Task) => {
    playFocusTimerSound(appState.settings.soundEnabled);
    if (focusTaskId === task.id) {
      if (focusFinished || focusRemainingSec === 0) {
        setFocusRemainingSec(focusDurationSec);
        setFocusFinished(false);
        setIsFocusRunning(true);
      } else if (!isFocusRunning) {
        setIsFocusRunning(true);
      }
      setIsFocusStudioOpen(true);
      return;
    }
    setFocusTaskId(task.id);
    setFocusRemainingSec(focusDurationSec);
    setFocusFinished(false);
    setIsFocusRunning(true);
    setIsFocusStudioOpen(true);
    showToast(
      `已开启「${task.title.slice(0, 14)}」${Math.round(focusDurationSec / 60)}分钟专注`
    );
  };

  const handleSetFocusDurationSec = (seconds: number, autoStart = false) => {
    setFocusDurationSec(seconds);
    setFocusRemainingSec(seconds);
    setFocusFinished(false);
    setIsFocusRunning(autoStart);
  };

  const handleToggleFocusRunning = () => {
    playFocusTimerSound(appState.settings.soundEnabled);
    if (focusFinished || focusRemainingSec === 0) {
      setFocusRemainingSec(focusDurationSec);
      setFocusFinished(false);
      setIsFocusRunning(true);
    } else {
      setIsFocusRunning((prev) => !prev);
    }
  };

  const handleResetFocus = () => {
    setFocusRemainingSec(focusDurationSec);
    setFocusFinished(false);
    setIsFocusRunning(false);
  };

  const handleExtendFocusFiveMin = () => {
    setFocusDurationSec((prev) => prev + 5 * 60);
    setFocusRemainingSec((prev) => prev + 5 * 60);
    setFocusFinished(false);
    showToast('已延长 5 分钟专注时间');
  };

  const handleCaptureDistraction = (title: string, categoryId: string) => {
    const nowIso = new Date().toISOString();
    const newTask: Task = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      categoryId,
      status: 'todo',
      plannedDate: activeDate,
      isPriority: false,
      isSample: false,
      order: appState.tasks.length,
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
      deviceId: activeClientProfile,
    };
    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: newTask.id,
      action: 'upsert',
      summary: `专注暂存待办「${title}」`,
    });
    setAppState((prev) => ({
      ...prev,
      tasks: [...prev.tasks, newTask],
    }));
    playTaskAddSound(appState.settings.soundEnabled);
  };

  const handleToggleHabitForDate = (rule: DailyMustDoRule, dateStr: string) => {
    const existing = appState.tasks.find(
      (t) =>
        (t.dailyMustDoId === rule.id || t.id === `daily-${rule.id}-${dateStr}`) &&
        t.plannedDate === dateStr
    );
    if (existing) {
      handleToggleComplete(existing.id);
      return;
    }
    const nowIso = new Date().toISOString();
    const newTaskId = `daily-${rule.id}-${dateStr}`;
    const createdTask: Task = {
      id: newTaskId,
      title: rule.title,
      categoryId: rule.categoryId || appState.categories[0]?.id || 'cat-life',
      status: 'completed',
      plannedDate: dateStr,
      startTime: rule.startTime,
      endTime: rule.endTime,
      isPriority: Boolean(rule.isPriority),
      isDailyMustDo: true,
      dailyMustDoId: rule.id,
      order: 0,
      createdAt: nowIso,
      completedAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
      deviceId: activeClientProfile,
    };
    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: newTaskId,
      action: 'upsert',
      summary: `习惯打卡「${rule.title}」(${dateStr})`,
    });
    setAppState((prev) => ({
      ...prev,
      tasks: [createdTask, ...prev.tasks],
    }));
    playTaskCompleteSound(appState.settings.soundEnabled);
  };

  const formatFocusClock = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // HTML5 Audio 环境音同步：专注倒计时运行期间自动循环播放所选环境音（雨声/白噪音/咖啡馆）
  useEffect(() => {
    const shouldPlayAmbient = Boolean(isFocusRunning && !focusFinished);
    syncAmbientAudio(
      appState.settings.ambientSound ?? 'off',
      appState.settings.ambientVolume ?? 0.55,
      shouldPlayAmbient
    );
  }, [
    isFocusRunning,
    focusFinished,
    appState.settings.ambientSound,
    appState.settings.ambientVolume,
  ]);

  useEffect(() => {
    return () => {
      syncAmbientAudio('off', 0, false);
    };
  }, []);

  const handleCycleAmbientSound = () => {
    const order: AmbientSoundType[] = [
      'off',
      'rain',
      'whitenoise',
      'cafe',
      'forest',
      'fireplace',
    ];
    const current = appState.settings.ambientSound ?? 'off';
    const nextIdx = (order.indexOf(current) + 1) % order.length;
    const nextType = order[nextIdx];
    updateSettings({ ambientSound: nextType });
    const opt = AMBIENT_SOUND_OPTIONS.find((o) => o.key === nextType);
    showToast(
      nextType === 'off'
        ? '已关闭专注环境音'
        : `环境音已切换为「${opt?.shortLabel || nextType}」`
    );
  };

  useEffect(() => {
    if (!isExpanded) return;
    // 仅当用户鼠标至少移入过卡片一次后，才允许触发移开自动收起，避免刚打开页面尚未触碰就自动收起变淡
    if (
      appState.settings.pinned ||
      !appState.settings.autoCollapse ||
      !hasPointerEnteredCardRef.current
    ) {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
        collapseTimerRef.current = null;
      }
      return;
    }

    if (!isPointerInsideCard && !isBusyEditing) {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
      collapseTimerRef.current = window.setTimeout(() => {
        changeExpanded(false);
        collapseTimerRef.current = null;
      }, 800);
    } else {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
        collapseTimerRef.current = null;
      }
    }

    return () => {
      if (collapseTimerRef.current !== null) {
        window.clearTimeout(collapseTimerRef.current);
      }
    };
  }, [
    isExpanded,
    isPointerInsideCard,
    isBusyEditing,
    appState.settings.pinned,
    appState.settings.autoCollapse,
  ]);

  // 全局键盘交互：Ctrl+F / Cmd+F 唤醒并聚焦极简搜索框，Esc 清空搜索或收起，按 '/' 或 'n' 快速新建待办
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => {
          const next = !prev;
          if (next) {
            playCommandOpenSound(appState.settings.soundEnabled);
          }
          return next;
        });
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (!isExpanded) {
          changeExpanded(true);
        }
        setIsSearchBarOpen(true);
        window.setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 25);
        return;
      }

      const activeEl = document.activeElement;
      const isInputActive =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT');

      if (e.key === 'Escape') {
        if (isShortcutsModalOpen) {
          setIsShortcutsModalOpen(false);
          return;
        }
        if (isRoutinePacksOpen) {
          setIsRoutinePacksOpen(false);
          return;
        }
        if (isWeeklyWrappedOpen) {
          setIsWeeklyWrappedOpen(false);
          return;
        }
        if (isMonkMode) {
          setIsMonkMode(false);
          return;
        }
        if (isCommandPaletteOpen) {
          setIsCommandPaletteOpen(false);
          return;
        }
        if (isCalendarViewOpen) {
          setIsCalendarViewOpen(false);
          return;
        }
        if (isFocusStudioOpen) {
          setIsFocusStudioOpen(false);
          return;
        }
        if (showAmbientMenu) {
          setShowAmbientMenu(false);
          return;
        }
        if (isReviewOpen) {
          setIsReviewOpen(false);
          return;
        }
        if (showQuickAddOptions) {
          setShowQuickAddOptions(false);
          return;
        }
        if (keyboardFocusedTaskId) {
          setKeyboardFocusedTaskId(null);
          return;
        }
        if (
          searchQuery.trim().length > 0 ||
          selectedCategoryFilter !== 'all' ||
          selectedTagFilter !== null ||
          isSearchBarOpen
        ) {
          setSearchQuery('');
          setSelectedCategoryFilter('all');
          setSelectedTagFilter(null);
          setIsSearchBarOpen(false);
          if (activeEl === searchInputRef.current) {
            searchInputRef.current?.blur();
          }
          return;
        }
        if (isInputActive && activeEl instanceof HTMLElement) {
          activeEl.blur();
          return;
        }
        if (isExpanded && editingTaskCount === 0) {
          changeExpanded(false);
        }
        return;
      }

      // 快捷键 Alt + F：一键开启/退出 Zen Focus Studio 沉浸专注空间
      if (e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setIsFocusStudioOpen((prev) => !prev);
        return;
      }

      // 快捷键 Alt + C：一键开启/关闭 全月日历排程视图
      if (e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setIsCalendarViewOpen((prev) => !prev);
        return;
      }

      // 快捷键 Alt + R：一键开启/关闭 晚间复盘与明日计划
      if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setIsReviewOpen((prev) => !prev);
        return;
      }

      // 快捷键 Alt + Space 或 Alt + B：从驻留浮标（Buoy）快速切换展开/收起主窗口
      if (e.altKey && (e.code === 'Space' || e.key.toLowerCase() === 'b')) {
        e.preventDefault();
        if (!isExpanded) {
          changeExpanded(true);
          playToggleSound(appState.settings.soundEnabled);
        } else {
          changeExpanded(false);
        }
        return;
      }

      if (
        !isInputActive &&
        !isCommandPaletteOpen &&
        !isCalendarViewOpen &&
        !isReviewOpen &&
        !isFocusStudioOpen &&
        (e.key === '/' || e.key === 'n')
      ) {
        e.preventDefault();
        if (!isExpanded) {
          changeExpanded(true);
        }
        window.setTimeout(() => {
          quickAddInputRef.current?.focus();
        }, 30);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isExpanded,
    appState.settings.soundEnabled,
    isShortcutsModalOpen,
    isRoutinePacksOpen,
    isWeeklyWrappedOpen,
    isMonkMode,
    keyboardFocusedTaskId,
    isCommandPaletteOpen,
    isCalendarViewOpen,
    isReviewOpen,
    isFocusStudioOpen,
    showQuickAddOptions,
    editingTaskCount,
    searchQuery,
    selectedCategoryFilter,
    selectedTagFilter,
  ]);

  // 拖动、基于释放速度的物理弹簧引擎（ζ=1 临界阻尼 + 边界橡皮筋回弹）以及列表边界回弹
  const desktopRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<HTMLDivElement>(null);
  const taskListScrollRef = useRef<HTMLDivElement>(null);
  const taskListContentRef = useRef<HTMLDivElement>(null);
  const buoySizeRef = useRef<{ w: number; h: number }>({ w: 124, h: 44 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isSnapped, setIsSnapped] = useState<boolean>(false);
  const isSnappedRef = useRef<boolean>(false);
  const [isRebounding, setIsRebounding] = useState<boolean>(false);
  const reboundTimerRef = useRef<number | null>(null);
  const inertiaRafRef = useRef<number | null>(null);

  // Bas Ording 风格列表边界橡皮筋回弹：滚到顶/底不再像卡死，而是弹性拉伸并按 ζ=1 弹簧归位
  useOverscrollRubberBand(taskListScrollRef, taskListContentRef, isExpanded);
  const livePosRef = useRef<{ x: number; y: number }>(appState.settings.position);
  const [renderPos, setRenderPos] = useState<{ x: number; y: number }>(() => ({
    x: Math.round(appState.settings.position.x),
    y: Math.round(appState.settings.position.y),
  }));
  const [liveResizeHud, setLiveResizeHud] = useState<{
    w: number;
    h: number;
  } | null>(null);
  const [isVerticalResizing, setIsVerticalResizing] = useState<boolean>(false);
  const resizeHudRef = useRef<HTMLDivElement>(null);
  const rafResizeRef = useRef<number | null>(null);
  const rafDragRef = useRef<number | null>(null);

  const velocitySamplesRef = useRef<
    Array<{ x: number; y: number; t: number }>
  >([]);

  const dragInfoRef = useRef<{
    isDragging: boolean;
    hasMoved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    isDragging: false,
    hasMoved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const getEffectiveCardWidth = (overrideW?: number) =>
    Math.round(
      overrideW ??
        appState.settings.customWidth ??
        WIDGET_WIDTH_MAP[appState.settings.size]
    );

  // 计算部件在当前展开/收起状态下的可见坐标；当靠近屏幕边界或在边界附近松开鼠标时，精准磁吸至 20px 间距
  const clampPosition = (
    x: number,
    y: number,
    expanded: boolean,
    applySnap = false,
    pointerX?: number,
    pointerY?: number,
    overrideW?: number,
    overrideH?: number
  ): { x: number; y: number; snapped: boolean; maxX: number; maxY: number } => {
    const containerW =
      desktopRef.current?.clientWidth ||
      document.documentElement.clientWidth ||
      window.innerWidth;
    const containerH =
      desktopRef.current?.clientHeight ||
      document.documentElement.clientHeight ||
      window.innerHeight;
    const cardW = expanded
      ? getEffectiveCardWidth(overrideW)
      : widgetRef.current?.offsetWidth || buoySizeRef.current.w;
    const cardH = expanded
      ? overrideH ??
        appState.settings.customHeight ??
        widgetRef.current?.offsetHeight ??
        Math.min(480, containerH - 40)
      : widgetRef.current?.offsetHeight || buoySizeRef.current.h;

    const minMargin = 20;
    const snapThreshold = 40;
    const maxX = Math.max(minMargin, containerW - cardW - minMargin);
    const maxY = Math.max(minMargin, containerH - cardH - minMargin);

    let nextX = Math.min(maxX, Math.max(minMargin, x));
    let nextY = Math.min(maxY, Math.max(minMargin, y));
    let snapped = false;

    if (applySnap) {
      const pointerNearLeft =
        pointerX !== undefined && pointerX <= snapThreshold;
      const pointerNearRight =
        pointerX !== undefined && pointerX >= containerW - snapThreshold;
      const pointerNearTop =
        pointerY !== undefined && pointerY <= snapThreshold;
      const pointerNearBottom =
        pointerY !== undefined && pointerY >= containerH - snapThreshold;

      // 左右边界精准 20px 磁吸
      if (nextX - minMargin <= snapThreshold || pointerNearLeft) {
        nextX = minMargin;
        snapped = true;
      } else if (maxX - nextX <= snapThreshold || pointerNearRight) {
        nextX = maxX;
        snapped = true;
      }

      // 上下边界精准 20px 磁吸
      if (nextY - minMargin <= snapThreshold || pointerNearTop) {
        nextY = minMargin;
        snapped = true;
      } else if (maxY - nextY <= snapThreshold || pointerNearBottom) {
        nextY = maxY;
        snapped = true;
      }
    }

    return {
      x: Math.round(nextX),
      y: Math.round(nextY),
      snapped,
      maxX: Math.round(maxX),
      maxY: Math.round(maxY),
    };
  };

  // 保存最终静止位置（若在展开卡片状态下贴靠到了右侧或底部 20px 边界，保存边角锚点坐标，使收起为浮标时同样固定在该角落）
  const commitSettledPosition = (
    finalX: number,
    finalY: number,
    maxX: number,
    maxY: number
  ) => {
    const roundedX = Math.round(finalX);
    const roundedY = Math.round(finalY);
    livePosRef.current = { x: roundedX, y: roundedY };
    if (widgetRef.current) {
      widgetRef.current.style.left = `${roundedX}px`;
      widgetRef.current.style.top = `${roundedY}px`;
    }
    setRenderPos({ x: roundedX, y: roundedY });

    const containerW =
      desktopRef.current?.clientWidth ||
      document.documentElement.clientWidth ||
      window.innerWidth;
    const containerH =
      desktopRef.current?.clientHeight ||
      document.documentElement.clientHeight ||
      window.innerHeight;
    const maxBuoyX = Math.max(20, containerW - buoySizeRef.current.w - 20);
    const maxBuoyY = Math.max(20, containerH - buoySizeRef.current.h - 20);

    const anchorX =
      isExpanded && roundedX >= maxX - 2 ? Math.round(maxBuoyX) : roundedX;
    const anchorY =
      isExpanded && roundedY >= maxY - 2 ? Math.round(maxBuoyY) : roundedY;

    setAppState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        position: { x: anchorX, y: anchorY },
      },
    }));
  };

  useEffect(() => {
    return () => {
      if (inertiaRafRef.current !== null) {
        window.cancelAnimationFrame(inertiaRafRef.current);
      }
    };
  }, []);

  // 使用 useLayoutEffect 在 DOM 挂载和展开/收起切换瞬间同步计算视觉坐标，但不覆盖用户保存在边角的锚点 position
  useLayoutEffect(() => {
    if (!isExpanded && widgetRef.current) {
      buoySizeRef.current = {
        w: widgetRef.current.offsetWidth || 124,
        h: widgetRef.current.offsetHeight || 44,
      };
    }

    const clamped = clampPosition(
      appState.settings.position.x,
      appState.settings.position.y,
      isExpanded,
      false
    );
    livePosRef.current = { x: clamped.x, y: clamped.y };
    setRenderPos((prev) =>
      prev.x === clamped.x && prev.y === clamped.y
        ? prev
        : { x: clamped.x, y: clamped.y }
    );
    if (widgetRef.current) {
      widgetRef.current.style.left = `${clamped.x}px`;
      widgetRef.current.style.top = `${clamped.y}px`;
    }
  }, [
    isExpanded,
    appState.settings.size,
    appState.settings.customWidth,
    appState.settings.customHeight,
    appState.settings.position.x,
    appState.settings.position.y,
    activeTab,
    showQuickAddOptions,
    appState.tasks.length,
    appState.settings.buoyShape,
    appState.settings.buoyAvatarMode,
    appState.settings.buoyCustomLabel,
    appState.settings.buoyAvatarSize,
  ]);

  useEffect(() => {
    const handleResize = () => {
      const clamped = clampPosition(
        appState.settings.position.x,
        appState.settings.position.y,
        isExpanded,
        false
      );
      livePosRef.current = { x: clamped.x, y: clamped.y };
      setRenderPos({ x: clamped.x, y: clamped.y });
      if (widgetRef.current) {
        widgetRef.current.style.left = `${clamped.x}px`;
        widgetRef.current.style.top = `${clamped.y}px`;
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [
    isExpanded,
    appState.settings.size,
    appState.settings.customWidth,
    appState.settings.customHeight,
    appState.settings.position.x,
    appState.settings.position.y,
  ]);

  const handleDragMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    // 仅排除输入框、下拉框、文本域、调整大小手柄与任务行自身的拖拽，允许在卡片任意区域（包括按钮、时钟、空白处）按住超过 4px 时顺滑拖动窗口
    if (
      target.closest('input') ||
      target.closest('select') ||
      target.closest('textarea') ||
      target.closest('a') ||
      target.closest('[data-resize-handle="true"]') ||
      target.closest('[draggable="true"]') ||
      target.closest('[data-no-drag="true"]')
    ) {
      return;
    }

    const isInteractiveTarget = Boolean(
      target.closest('button') || target.closest('label')
    );
    if (!isInteractiveTarget) {
      e.preventDefault();
    }
    clearHoverTimers();
    if (reboundTimerRef.current !== null) {
      window.clearTimeout(reboundTimerRef.current);
      reboundTimerRef.current = null;
    }
    if (inertiaRafRef.current !== null) {
      window.cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
    setHasToggledExpand(false);
    setIsRebounding(false);

    const startOrigX = widgetRef.current ? widgetRef.current.offsetLeft : livePosRef.current.x;
    const startOrigY = widgetRef.current ? widgetRef.current.offsetTop : livePosRef.current.y;
    livePosRef.current = { x: startOrigX, y: startOrigY };
    setRenderPos({ x: startOrigX, y: startOrigY });
    const now = performance.now();
    velocitySamplesRef.current = [{ x: e.clientX, y: e.clientY, t: now }];

    dragInfoRef.current = {
      isDragging: true,
      hasMoved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: startOrigX,
      origY: startOrigY,
    };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!dragInfoRef.current.isDragging) return;
      const dx = moveEvent.clientX - dragInfoRef.current.startX;
      const dy = moveEvent.clientY - dragInfoRef.current.startY;

      if (!dragInfoRef.current.hasMoved) {
        if (Math.hypot(dx, dy) < 4) {
          return;
        }
        dragInfoRef.current.hasMoved = true;
        setIsDragging(true);
        isCardDraggingRef.current = true;
      }

      const tNow = performance.now();
      velocitySamplesRef.current.push({
        x: moveEvent.clientX,
        y: moveEvent.clientY,
        t: tNow,
      });
      // 仅保留最近 90ms 内的轨迹点以精确计算释放瞬间的鼠标速度
      while (
        velocitySamplesRef.current.length > 2 &&
        tNow - velocitySamplesRef.current[0].t > 90
      ) {
        velocitySamplesRef.current.shift();
      }

      // 拖拽过程中保持 1:1 跟手；超出视口边界时采用 Apple 橡皮筋阻力 (rubberBandClamp) 而非硬撞墙
      const rawX = dragInfoRef.current.origX + dx;
      const rawY = dragInfoRef.current.origY + dy;
      const snapCheck = clampPosition(
        rawX,
        rawY,
        isExpanded,
        true,
        moveEvent.clientX,
        moveEvent.clientY
      );
      const minDragMargin = 20;
      const elasticX = rubberBandClamp(rawX, minDragMargin, snapCheck.maxX, 200, 0.55);
      const elasticY = rubberBandClamp(rawY, minDragMargin, snapCheck.maxY, 200, 0.55);

      livePosRef.current = { x: elasticX, y: elasticY };
      if (isSnappedRef.current !== snapCheck.snapped) {
        isSnappedRef.current = snapCheck.snapped;
        setIsSnapped(snapCheck.snapped);
      }

      if (rafDragRef.current !== null) {
        window.cancelAnimationFrame(rafDragRef.current);
      }
      rafDragRef.current = window.requestAnimationFrame(() => {
        if (widgetRef.current) {
          widgetRef.current.style.left = `${elasticX}px`;
          widgetRef.current.style.top = `${elasticY}px`;
        }
        rafDragRef.current = null;
      });
    };

    const handleMouseUp = (upEvent: MouseEvent | FocusEvent) => {
      dragInfoRef.current.isDragging = false;
      if (rafDragRef.current !== null) {
        window.cancelAnimationFrame(rafDragRef.current);
        rafDragRef.current = null;
      }

      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);

      setIsDragging(false);
      isCardDraggingRef.current = false;
      isSnappedRef.current = false;
      setIsSnapped(false);

      if (!dragInfoRef.current.hasMoved) {
        const clampedStatic = clampPosition(
          livePosRef.current.x,
          livePosRef.current.y,
          isExpanded,
          false
        );
        livePosRef.current = { x: clampedStatic.x, y: clampedStatic.y };
        setRenderPos({ x: clampedStatic.x, y: clampedStatic.y });
        return;
      }

      // 拦截拖拽后紧随的 click，防止松手误触内部按钮
      const suppressClickOnce = (clickEvt: MouseEvent) => {
        clickEvt.stopPropagation();
        clickEvt.preventDefault();
      };
      window.addEventListener('click', suppressClickOnce, {
        capture: true,
        once: true,
      });
      window.setTimeout(() => {
        window.removeEventListener('click', suppressClickOnce, {
          capture: true,
        });
      }, 60);

      // 精确计算松手瞬间速度 (px/s)，完整交给弹簧物理方程 m·x'' + c·x' + k·x = 0
      const tRelease = performance.now();
      const samples = velocitySamplesRef.current;
      let vx = 0;
      let vy = 0;
      if (samples.length >= 2) {
        const first = samples[0];
        const last = samples[samples.length - 1];
        const dtMs = Math.max(8, last.t - first.t);
        if (tRelease - last.t < 85) {
          vx = ((last.x - first.x) / dtMs) * 1000;
          vy = ((last.y - first.y) / dtMs) * 1000;
        }
      }

      const maxSpeedPxPerSec = 2600;
      const speed = Math.hypot(vx, vy);
      if (speed > maxSpeedPxPerSec) {
        vx = (vx / speed) * maxSpeedPxPerSec;
        vy = (vy / speed) * maxSpeedPxPerSec;
      }

      const pointerClientX =
        'clientX' in upEvent ? upEvent.clientX : undefined;
      const pointerClientY =
        'clientY' in upEvent ? upEvent.clientY : undefined;

      const boundsInfo = clampPosition(
        livePosRef.current.x,
        livePosRef.current.y,
        isExpanded,
        true,
        pointerClientX,
        pointerClientY
      );
      const minMargin = 20;
      const maxX = boundsInfo.maxX;
      const maxY = boundsInfo.maxY;
      const snapThreshold = 40;
      const viewportW = desktopRef.current?.clientWidth || window.innerWidth;
      const viewportH = desktopRef.current?.clientHeight || window.innerHeight;

      let posX = livePosRef.current.x;
      let posY = livePosRef.current.y;

      // 基于 Apple UIScrollView 动量投射公式预测自然落点：轻轻划停得近，猛地甩走得远
      const projectedX = posX + projectMomentum(vx, 0.991);
      const projectedY = posY + projectMomentum(vy, 0.991);

      const nearLeft =
        posX - minMargin <= snapThreshold ||
        projectedX - minMargin <= snapThreshold ||
        (pointerClientX !== undefined && pointerClientX <= snapThreshold);
      const nearRight =
        maxX - posX <= snapThreshold ||
        maxX - projectedX <= snapThreshold ||
        (pointerClientX !== undefined &&
          pointerClientX >= viewportW - snapThreshold);
      const nearTop =
        posY - minMargin <= snapThreshold ||
        projectedY - minMargin <= snapThreshold ||
        (pointerClientY !== undefined && pointerClientY <= snapThreshold);
      const nearBottom =
        maxY - posY <= snapThreshold ||
        maxY - projectedY <= snapThreshold ||
        (pointerClientY !== undefined &&
          pointerClientY >= viewportH - snapThreshold);

      const hitBoundaryX =
        posX < minMargin || posX > maxX || nearLeft || nearRight;
      const hitBoundaryY =
        posY < minMargin || posY > maxY || nearTop || nearBottom;

      const targetX = nearLeft
        ? minMargin
        : nearRight
        ? maxX
        : Math.min(maxX, Math.max(minMargin, projectedX));
      const targetY = nearTop
        ? minMargin
        : nearBottom
        ? maxY
        : Math.min(maxY, Math.max(minMargin, projectedY));

      // 自由落点用 ζ=1.0（临界阻尼：稳稳停住不晃）；撞到/吸附边界用 ζ=0.82（带轻微回弹挤压感）
      const specX = hitBoundaryX ? WIDGET_BOUNDARY_SPRING : WIDGET_FREE_SPRING;
      const specY = hitBoundaryY ? WIDGET_BOUNDARY_SPRING : WIDGET_FREE_SPRING;

      setIsRebounding(true);
      let lastFrameTime = performance.now();

      const stepPhysics = (now: number) => {
        const dtSec = (now - lastFrameTime) / 1000;
        lastFrameTime = now;

        const nextX = integrateSpring1D(posX, vx, targetX, specX, dtSec);
        const nextY = integrateSpring1D(posY, vy, targetY, specY, dtSec);
        posX = nextX.position;
        vx = nextX.velocity;
        posY = nextY.position;
        vy = nextY.velocity;

        // 限制过冲在柔和橡皮筋范围内，保留自然回弹轨迹又不跑出视野
        const boundedDisplayX = rubberBandClamp(posX, minMargin, maxX, 90, 0.55);
        const boundedDisplayY = rubberBandClamp(posY, minMargin, maxY, 90, 0.55);

        livePosRef.current = { x: boundedDisplayX, y: boundedDisplayY };
        if (widgetRef.current) {
          widgetRef.current.style.left = `${boundedDisplayX.toFixed(2)}px`;
          widgetRef.current.style.top = `${boundedDisplayY.toFixed(2)}px`;
        }

        const settledX = Math.abs(targetX - posX) < 0.35 && Math.abs(vx) < 4;
        const settledY = Math.abs(targetY - posY) < 0.35 && Math.abs(vy) < 4;

        if (!settledX || !settledY) {
          inertiaRafRef.current = window.requestAnimationFrame(stepPhysics);
        } else {
          inertiaRafRef.current = null;
          const finalX = Math.min(maxX, Math.max(minMargin, Math.round(targetX)));
          const finalY = Math.min(maxY, Math.max(minMargin, Math.round(targetY)));
          setIsRebounding(false);
          commitSettledPosition(finalX, finalY, maxX, maxY);
        }
      };

      inertiaRafRef.current = window.requestAnimationFrame(stepPhysics);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
  };

  // 支持拖拽卡片四角、底边、顶边或左右侧边自由调整卡片宽高
  type ResizeDirection = 'se' | 'sw' | 's' | 'n' | 'e' | 'w' | 'ne' | 'nw';

  const handleResizeMouseDown = (
    e: React.MouseEvent,
    direction: ResizeDirection
  ) => {
    if (e.button !== 0 || !isExpanded) return;
    e.preventDefault();
    e.stopPropagation();
    clearHoverTimers();
    if (inertiaRafRef.current !== null) {
      window.cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
    if (rafResizeRef.current !== null) {
      window.cancelAnimationFrame(rafResizeRef.current);
      rafResizeRef.current = null;
    }

    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startPosX = widgetRef.current
      ? widgetRef.current.offsetLeft
      : livePosRef.current.x;
    const startPosY = widgetRef.current
      ? widgetRef.current.offsetTop
      : livePosRef.current.y;
    const startW =
      widgetRef.current?.offsetWidth || getEffectiveCardWidth();
    const startH =
      widgetRef.current?.offsetHeight ||
      appState.settings.customHeight ||
      380;

    const containerW =
      desktopRef.current?.clientWidth ||
      document.documentElement.clientWidth ||
      window.innerWidth;
    const containerH =
      desktopRef.current?.clientHeight ||
      document.documentElement.clientHeight ||
      window.innerHeight;

    const minMargin = 20;
    const minW = 300;
    const maxW = Math.min(820, containerW - minMargin * 2);
    const minH = 260;
    const maxH = Math.min(920, containerH - minMargin * 2);

    const isVertical = direction.includes('n') || direction.includes('s');
    const isHorizontal = direction.includes('e') || direction.includes('w');

    // 若从自适应高度开始上下缩放，立即锁定当前高度像素值，防止切换 flex-1 时高度瞬间跳变
    if (isVertical && widgetRef.current) {
      widgetRef.current.style.height = `${Math.round(startH)}px`;
    }

    livePosRef.current = { x: Math.round(startPosX), y: Math.round(startPosY) };
    setIsResizing(true);
    setIsVerticalResizing(isVertical);
    setLiveResizeHud({ w: Math.round(startW), h: Math.round(startH) });

    let latestW = Math.round(startW);
    let latestH: number | undefined = isVertical
      ? Math.round(startH)
      : appState.settings.customHeight
      ? Math.round(startH)
      : undefined;
    let latestX = Math.round(startPosX);
    let latestY = Math.round(startPosY);

    const rightEdge = startPosX + startW;
    const bottomEdge = startPosY + startH;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startMouseX;
      const dy = moveEvent.clientY - startMouseY;

      if (rafResizeRef.current !== null) {
        window.cancelAnimationFrame(rafResizeRef.current);
      }

      rafResizeRef.current = window.requestAnimationFrame(() => {
        rafResizeRef.current = null;
        if (!widgetRef.current) return;

        // 水平方向缩放（右侧或左侧），通过读取真实 offsetWidth 保证左侧缩放时右边界纹丝不动
        if (isHorizontal) {
          if (direction.includes('e')) {
            const targetW = Math.min(
              maxW,
              Math.min(
                containerW - startPosX - minMargin,
                Math.max(minW, startW + dx)
              )
            );
            widgetRef.current.style.width = `${Math.round(targetW)}px`;
            latestW = widgetRef.current.offsetWidth || Math.round(targetW);
          } else if (direction.includes('w')) {
            const maxLeftW = Math.min(maxW, rightEdge - minMargin);
            const targetW = Math.min(maxLeftW, Math.max(minW, startW - dx));
            widgetRef.current.style.width = `${Math.round(targetW)}px`;
            const actualW = widgetRef.current.offsetWidth || Math.round(targetW);
            latestW = actualW;
            latestX = Math.round(rightEdge - actualW);
            widgetRef.current.style.left = `${latestX}px`;
          }
        }

        // 垂直方向缩放（底边或顶边），通过读取真实 offsetHeight 保证顶部缩放达最小高度时底边界不向下漂移
        if (isVertical) {
          if (direction.includes('s')) {
            const targetH = Math.min(
              maxH,
              Math.min(
                containerH - startPosY - minMargin,
                Math.max(minH, startH + dy)
              )
            );
            widgetRef.current.style.height = `${Math.round(targetH)}px`;
            latestH = widgetRef.current.offsetHeight || Math.round(targetH);
          } else if (direction.includes('n')) {
            const maxTopH = Math.min(maxH, bottomEdge - minMargin);
            const targetH = Math.min(maxTopH, Math.max(minH, startH - dy));
            widgetRef.current.style.height = `${Math.round(targetH)}px`;
            const actualH =
              widgetRef.current.offsetHeight || Math.round(targetH);
            latestH = actualH;
            latestY = Math.round(bottomEdge - actualH);
            widgetRef.current.style.top = `${latestY}px`;
          }
        }

        livePosRef.current = { x: latestX, y: latestY };
        const displayH = Math.round(
          latestH ?? widgetRef.current.offsetHeight ?? startH
        );
        if (resizeHudRef.current) {
          resizeHudRef.current.textContent = `${latestW} × ${displayH} px`;
        }
      });
    };

    const handleMouseUp = () => {
      if (rafResizeRef.current !== null) {
        window.cancelAnimationFrame(rafResizeRef.current);
        rafResizeRef.current = null;
      }
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('blur', handleMouseUp);
      setIsResizing(false);
      setIsVerticalResizing(false);
      setLiveResizeHud(null);

      setRenderPos({ x: latestX, y: latestY });
      setAppState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          customWidth: latestW,
          customHeight:
            latestH !== undefined ? latestH : prev.settings.customHeight,
          position: { x: latestX, y: latestY },
        },
      }));
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('blur', handleMouseUp);
  };

  const handleResetCustomSize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const defaultW = WIDGET_WIDTH_MAP[appState.settings.size];
    if (widgetRef.current) {
      widgetRef.current.style.width = `${defaultW}px`;
      widgetRef.current.style.height = '';
    }
    updateSettings({
      customWidth: undefined,
      customHeight: undefined,
    });
    showToast('已恢复预设卡片尺寸');
  };

  const updateSettings = (partial: Partial<WidgetSettings>) => {
    setAppState((prev) => {
      const nextSettings: WidgetSettings = {
        ...prev.settings,
        ...partial,
      };
      // 若用户开启了 autoTheme，立即根据当前小时计算日夜主题
      if (partial.autoTheme === true) {
        const hour = new Date().getHours();
        nextSettings.themeStyle =
          hour >= 18 || hour < 6 ? 'dark-glass' : 'light-glass';
      }
      const nextState: AppDataState = {
        ...prev,
        settings: nextSettings,
      };
      latestAppStateRef.current = nextState;
      if (storageAvailable) {
        saveAppState(nextState, activeClientProfile);
      }
      return nextState;
    });
  };

  // 清理麦克风音频流与声波采样
  const cleanupVoiceMedia = () => {
    if (waveRafRef.current !== null) {
      window.cancelAnimationFrame(waveRafRef.current);
      waveRafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setVoiceWaveLevel(0);
  };

  const stopVoiceRecording = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {}
      speechRecognitionRef.current = null;
    }
    cleanupVoiceMedia();
    setIsRecordingVoice(false);
  };

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.stop();
        } catch {}
      }
      cleanupVoiceMedia();
    };
  }, []);

  const applyRecognizedVoiceText = (transcriptText: string) => {
    const clean = transcriptText.trim();
    if (!clean) return;
    const combined = `${preRecordTitleRef.current}${clean}`;
    hasRecognizedTextRef.current = true;
    setNewTodoTitle(combined);
    setIsAutocompleteDismissed(false);

    // 智能检测紧急词汇并自动勾选重点星标
    if (URGENT_REGEX.test(combined) && !newTodoPriority) {
      setNewTodoPriority(true);
    }

    // 智能根据语音内容推断分类
    if (!hasUserManuallyPickedCategoryRef.current) {
      if (/(工作|周报|会议|汇报|项目|客户|开发|代码|上线)/.test(combined)) {
        const workCat = appState.categories.find((c) =>
          /work|工作/.test(c.name.toLowerCase())
        );
        if (workCat) setNewTodoCategory(workCat.id);
      } else if (/(学习|阅读|课程|英语|复习|作业|论文)/.test(combined)) {
        const studyCat = appState.categories.find((c) =>
          /study|学习/.test(c.name.toLowerCase())
        );
        if (studyCat) setNewTodoCategory(studyCat.id);
      } else if (/(剪辑|视频|脚本|录制|发布|content)/.test(combined)) {
        const contentCat = appState.categories.find((c) =>
          /content|创作/.test(c.name.toLowerCase())
        );
        if (contentCat) setNewTodoCategory(contentCat.id);
      }
    }
  };

  const startVoiceRecording = async (triggerSource: 'click' | 'longpress' = 'click') => {
    if (isRecordingVoice) {
      stopVoiceRecording();
      return;
    }

    playToggleSound(appState.settings.soundEnabled);
    preRecordTitleRef.current = newTodoTitle.trim()
      ? `${newTodoTitle.trim()} `
      : '';
    hasRecognizedTextRef.current = false;
    setIsRecordingVoice(true);
    quickAddInputRef.current?.focus();

    if (triggerSource === 'longpress') {
      showToast('已长按开启语音输入，请说话...');
    }

    // 1. 启动麦克风 API 捕获实时音量波动以提供视觉声波反馈
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          audioContextRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const updateWave = () => {
            if (!mediaStreamRef.current) return;
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            setVoiceWaveLevel(Math.min(1, avg / 95));
            waveRafRef.current = window.requestAnimationFrame(updateWave);
          };
          waveRafRef.current = window.requestAnimationFrame(updateWave);
        }
      } catch {
        // 若浏览器环境静默限制麦克风流，仍继续尝试语音识别引擎
      }
    }

    // 2. 启动 Web Speech API 进行实时语音转文字
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const recognition = new SpeechRec();
        recognition.lang = 'zh-CN';
        recognition.continuous = false;
        recognition.interimResults = true;

        recognition.onresult = (event: any) => {
          let transcript = '';
          for (let i = 0; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
          }
          if (transcript) {
            applyRecognizedVoiceText(transcript);
          }
        };

        recognition.onerror = (event: any) => {
          const errCode = event?.error;
          if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
            showToast('请允许浏览器麦克风权限以使用语音输入');
          } else if (errCode !== 'aborted' && errCode !== 'no-speech') {
            showToast('语音识别暂不可用，请重试或直接输入');
          }
          cleanupVoiceMedia();
          setIsRecordingVoice(false);
        };

        recognition.onend = () => {
          cleanupVoiceMedia();
          setIsRecordingVoice(false);
          speechRecognitionRef.current = null;
          if (hasRecognizedTextRef.current) {
            playToggleSound(appState.settings.soundEnabled);
            showToast('语音已自动转换为待办内容');
          }
        };

        speechRecognitionRef.current = recognition;
        recognition.start();
      } catch {
        cleanupVoiceMedia();
        setIsRecordingVoice(false);
        showToast('启动语音识别失败，请检查麦克风权限');
      }
    } else {
      cleanupVoiceMedia();
      setIsRecordingVoice(false);
      showToast('当前浏览器环境不支持 Web Speech 语音转文字 API');
    }
  };

  const clearQuickAddLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleQuickAddPointerDown = () => {
    clearQuickAddLongPress();
    if (isRecordingVoice) return;
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      startVoiceRecording('longpress');
    }, 450);
  };

  const liveParsedQuickAdd = React.useMemo(() => {
    if (!newTodoTitle.trim()) return null;
    return parseNaturalTaskInput(
      newTodoTitle,
      todayStr,
      activeDate,
      appState.categories
    );
  }, [newTodoTitle, todayStr, activeDate, appState.categories]);

  const handleCreateNaturalTask = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed) return;
    const parsed = parseNaturalTaskInput(
      trimmed,
      todayStr,
      activeDate,
      appState.categories
    );
    const effectivePlanned = parsed.plannedDate || activeDate;
    let finalPriority = parsed.isPriority;
    if (finalPriority) {
      const currentPriorities = appState.tasks.filter(
        (t) =>
          t.plannedDate === effectivePlanned &&
          t.status !== 'cancelled' &&
          t.isPriority
      );
      if (currentPriorities.length >= 3) {
        finalPriority = false;
      }
    }
    const targetCategoryId =
      parsed.categoryId ||
      appState.categories.find((c) => c.id === newTodoCategory)?.id ||
      appState.categories[0]?.id ||
      'cat-life';
    const nowIso = new Date().toISOString();
    const dailyRuleId = parsed.isDailyMustDo
      ? `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      : undefined;
    const newDailyRule: DailyMustDoRule | null = dailyRuleId
      ? {
          id: dailyRuleId,
          title: parsed.cleanTitle,
          categoryId: targetCategoryId,
          startTime: parsed.startTime,
          endTime: parsed.endTime,
          isPriority: finalPriority,
          enabled: true,
          updatedAt: nowIso,
          revision: 1,
          deviceId: activeClientProfile,
        }
      : null;

    const newTask: Task = {
      id: dailyRuleId
        ? `daily-${dailyRuleId}-${effectivePlanned}`
        : `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: parsed.cleanTitle,
      categoryId: targetCategoryId,
      status: 'todo',
      plannedDate: effectivePlanned,
      dueDate: parsed.dueDate,
      startTime: parsed.startTime,
      endTime: parsed.endTime,
      isPriority: finalPriority,
      isDailyMustDo: Boolean(dailyRuleId),
      dailyMustDoId: dailyRuleId,
      tags: parsed.tags.length > 0 ? parsed.tags : undefined,
      isSample: false,
      order: appState.tasks.length,
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
      deviceId: activeClientProfile,
    };

    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: newTask.id,
      action: 'upsert',
      summary: `智能速建任务「${newTask.title}」`,
    });
    if (newDailyRule) {
      enqueuePendingChange(activeClientProfile, {
        entityType: 'dailyMustDo',
        entityId: newDailyRule.id,
        action: 'upsert',
        summary: `新增每日必做「${newDailyRule.title}」`,
      });
    }

    setAppState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === targetCategoryId ? { ...c, collapsed: false } : c
      ),
      dailyMustDos: newDailyRule
        ? [...(prev.dailyMustDos || []), newDailyRule]
        : prev.dailyMustDos,
      tasks: [...prev.tasks, newTask],
    }));
    if (effectivePlanned !== activeDate) setActiveDate(effectivePlanned);
    playTaskAddSound(appState.settings.soundEnabled);
    showToast(
      parsed.summaryParts.length > 0
        ? `✨ 已速建「${newTask.title}」（${parsed.summaryParts.join(' · ')}）`
        : `已新建任务「${newTask.title}」`
    );
  };

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRecordingVoice) {
      stopVoiceRecording();
    }
    const trimmed = newTodoTitle.trim();
    if (!trimmed) {
      quickAddInputRef.current?.focus();
      return;
    }

    const useSmart = Boolean(smartParseEnabled && liveParsedQuickAdd?.hasSmartTokens);
    const resolvedTitle = useSmart && liveParsedQuickAdd ? liveParsedQuickAdd.cleanTitle : trimmed;
    const resolvedPlannedDate =
      (useSmart && liveParsedQuickAdd?.plannedDate) || activeDate;
    const resolvedDueDate =
      newTodoDueDate || (useSmart ? liveParsedQuickAdd?.dueDate : undefined) || '';
    const resolvedStartTime =
      newTodoStartTime || (useSmart ? liveParsedQuickAdd?.startTime : undefined) || '';
    const resolvedEndTime =
      newTodoEndTime || (useSmart ? liveParsedQuickAdd?.endTime : undefined) || '';

    let finalPriority =
      newTodoPriority || Boolean(useSmart && liveParsedQuickAdd?.isPriority);
    if (finalPriority) {
      const currentPriorities = appState.tasks.filter(
        (t) =>
          t.plannedDate === resolvedPlannedDate &&
          t.status !== 'cancelled' &&
          t.isPriority
      );
      if (currentPriorities.length >= 3) {
        finalPriority = false;
        showToast('每天最多 3 件重点任务，已作为普通任务添加');
      }
    }

    const targetCategoryId =
      (useSmart && liveParsedQuickAdd?.categoryId) ||
      appState.categories.find((c) => c.id === newTodoCategory)?.id ||
      appState.categories[0]?.id || 'cat-life';

    const nowIso = new Date().toISOString();
    const shouldBeDailyMustDo =
      newTodoIsDailyMustDo || Boolean(useSmart && liveParsedQuickAdd?.isDailyMustDo);
    const dailyRuleId = shouldBeDailyMustDo
      ? `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      : undefined;
    const newDailyRule: DailyMustDoRule | null = dailyRuleId
      ? {
          id: dailyRuleId,
          title: resolvedTitle,
          categoryId: targetCategoryId,
          startTime: resolvedStartTime || undefined,
          endTime: resolvedEndTime || undefined,
          isPriority: finalPriority,
          enabled: true,
          updatedAt: nowIso,
          revision: 1,
          deviceId: activeClientProfile,
        }
      : null;

    const parsedExtraTags = useSmart && liveParsedQuickAdd ? liveParsedQuickAdd.tags : [];
    const baseTagsCombined = Array.from(new Set([...newTodoTags, ...parsedExtraTags]));
    const finalNewTags = newTodoTagInput.trim()
      ? Array.from(
          new Set([
            ...baseTagsCombined,
            ...newTodoTagInput
              .split(/[,，\s]+/)
              .map((s) => s.trim().replace(/^#+/, ''))
              .filter(Boolean),
          ])
        )
      : baseTagsCombined;

    const newTask: Task = {
      id: dailyRuleId
        ? `daily-${dailyRuleId}-${resolvedPlannedDate}`
        : `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: resolvedTitle,
      categoryId: targetCategoryId,
      status: 'todo',
      plannedDate: resolvedPlannedDate,
      dueDate: resolvedDueDate ? resolvedDueDate : undefined,
      startTime: resolvedStartTime ? resolvedStartTime : undefined,
      endTime: resolvedEndTime ? resolvedEndTime : undefined,
      isPriority: finalPriority,
      isDailyMustDo: Boolean(dailyRuleId),
      dailyMustDoId: dailyRuleId,
      tags: finalNewTags.length > 0 ? finalNewTags : undefined,
      isSample: false,
      order: appState.tasks.length,
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
      deviceId: activeClientProfile,
    };

    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: newTask.id,
      action: 'upsert',
      summary: `新建任务「${newTask.title}」`,
    });

    if (newDailyRule) {
      enqueuePendingChange(activeClientProfile, {
        entityType: 'dailyMustDo',
        entityId: newDailyRule.id,
        action: 'upsert',
        summary: `新增每日必做「${newDailyRule.title}」`,
      });
    }

    setAppState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === targetCategoryId ? { ...c, collapsed: false } : c
      ),
      dailyMustDos: newDailyRule
        ? [...(prev.dailyMustDos || []), newDailyRule]
        : prev.dailyMustDos,
      tasks: [...prev.tasks, newTask],
    }));

    if (newDailyRule) {
      showToast(`🔁 已添加今日任务并设为「每日必做」，以后每天将自动生成`);
    } else if (useSmart && resolvedPlannedDate !== activeDate) {
      showToast(`📅 已智能排入 ${resolvedPlannedDate}：「${resolvedTitle}」`);
    }

    setNewTodoTitle('');
    if (resolvedPlannedDate !== activeDate) setActiveDate(resolvedPlannedDate);
    setNewTodoDueDate('');
    setNewTodoStartTime('');
    setNewTodoEndTime('');
    setNewTodoPriority(false);
    setNewTodoIsDailyMustDo(false);
    setNewTodoTags([]);
    setNewTodoTagInput('');
    setActiveSuggestionIdx(-1);
    setIsAutocompleteDismissed(false);
    setShowQuickAddOptions(false);
    hasUserManuallyPickedCategoryRef.current = false;
    setActiveTab('todo');
    playTaskAddSound(appState.settings.soundEnabled);
  };

  const handleToggleComplete = (taskId: string, options?: { skipSound?: boolean }) => {
    const target = appState.tasks.find((t) => t.id === taskId);
    const willBeCompleted = target ? target.status !== 'completed' : false;
    const nowIso = new Date().toISOString();

    if (willBeCompleted) {
      if (!options?.skipSound) {
        playTaskCompleteSound(appState.settings.soundEnabled);
      }
      const remainingBeforeToggle = appState.tasks.filter(
        (t) =>
          t.plannedDate === activeDate &&
          !t.isArchived &&
          (t.status === 'todo' || t.status === 'pending') &&
          t.id !== taskId
      ).length;
      if (remainingBeforeToggle === 0) {
        triggerConfettiCelebration();
        triggerBuoySpeech(getBuoyMascotQuip(appState.settings, 0), true);
        showToast('🎉 今日待办已全部清零！太棒了，好好放松一下吧 ✨');
      } else if (target?.isDailyCheckin || target?.title.includes('今日桌面整理')) {
        showToast('🎉 今日桌面整理已打卡完成！保持专注好状态，为晚间复盘打下基础 ✨');
      }
    }

    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: taskId,
      action: 'upsert',
      summary: `切换任务完成状态 (${target?.title || taskId})`,
    });

    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const nextStatus: TaskStatus = t.status === 'completed' ? 'todo' : 'completed';
        return {
          ...t,
          status: nextStatus,
          completedAt: nextStatus === 'completed' ? nowIso : undefined,
          updatedAt: nowIso,
          revision: (t.revision || 1) + 1,
          deviceId: activeClientProfile,
        };
      }),
    }));
  };

  const handleTogglePriorityForDate = (
    taskId: string,
    dateStr: string
  ): { ok: boolean; reason?: string } => {
    const target = appState.tasks.find((t) => t.id === taskId);
    if (!target) return { ok: false };

    if (!target.isPriority) {
      const count = appState.tasks.filter(
        (t) =>
          t.plannedDate === dateStr &&
          t.status !== 'cancelled' &&
          t.isPriority &&
          t.id !== taskId
      ).length;
      if (count >= 3) {
        const msg = `每天最多设置 3 件重点任务`;
        showToast(msg);
        return { ok: false, reason: msg };
      }
    }

    const nowIso = new Date().toISOString();
    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: taskId,
      action: 'upsert',
      summary: `更新任务重点星标 (${target.title})`,
    });

    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              isPriority: !t.isPriority,
              updatedAt: nowIso,
              revision: (t.revision || 1) + 1,
              deviceId: activeClientProfile,
            }
          : t
      ),
    }));
    return { ok: true };
  };

  const handleUpdateTask = (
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
  ) => {
    const nowIso = new Date().toISOString();
    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: taskId,
      action: 'upsert',
      summary: `编辑任务 (${updates.title || taskId})`,
    });
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (t.id !== taskId) return t;
        const updated: Task = {
          ...t,
          ...updates,
          updatedAt: nowIso,
          revision: (t.revision || 1) + 1,
          deviceId: activeClientProfile,
        };
        if (updates.status === 'completed' && t.status !== 'completed') {
          updated.completedAt = nowIso;
        } else if (updates.status && updates.status !== 'completed') {
          updated.completedAt = undefined;
        }
        return updated;
      }),
    }));
  };

  const handleMoveOrder = (taskId: string, direction: 'up' | 'down') => {
    setAppState((prev) => {
      const target = prev.tasks.find((t) => t.id === taskId);
      if (!target) return prev;

      // 同分类下仅在相同优先级组（重点组 / 普通组）内调整顺序，确保 isPriority 始终保持在分类最顶端
      const siblings = prev.tasks
        .filter(
          (t) =>
            t.plannedDate === target.plannedDate &&
            t.status === target.status &&
            t.categoryId === target.categoryId &&
            t.isPriority === target.isPriority
        )
        .sort((a, b) => a.order - b.order);

      const idx = siblings.findIndex((t) => t.id === taskId);
      if (idx === -1) return prev;
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (swapIdx < 0 || swapIdx >= siblings.length) return prev;

      const neighbor = siblings[swapIdx];
      return {
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id === target.id) return { ...t, order: neighbor.order };
          if (t.id === neighbor.id) return { ...t, order: target.order };
          return t;
        }),
      };
    });
  };

  // 任务项拖拽重排序交互逻辑：计算悬停在上/下方、并在释放后重排任务 order
  const handleTaskDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    taskId: string
  ) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', taskId);
    } catch {}
    setDraggedTaskId(taskId);
  };

  const handleTaskDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    taskId: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedTaskId || draggedTaskId === taskId) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    const position: 'before' | 'after' = e.clientY < midY ? 'before' : 'after';

    if (
      dragOverTarget?.taskId !== taskId ||
      dragOverTarget?.position !== position
    ) {
      setDragOverTarget({ taskId, position });
    }
  };

  const handleTaskDragLeave = (
    e: React.DragEvent<HTMLDivElement>,
    taskId: string
  ) => {
    e.stopPropagation();
    if (dragOverTarget?.taskId === taskId) {
      setDragOverTarget(null);
    }
  };

  // 任务拖放成功后的『就位』确认视觉反馈状态（微缩回弹 + 半透明遮罩）
  const [justDroppedTaskId, setJustDroppedTaskId] = useState<string | null>(null);
  const justDroppedTimerRef = useRef<number | null>(null);

  const triggerTaskDropConfirm = (taskId: string) => {
    if (justDroppedTimerRef.current !== null) {
      window.clearTimeout(justDroppedTimerRef.current);
    }
    setJustDroppedTaskId(taskId);
    justDroppedTimerRef.current = window.setTimeout(() => {
      setJustDroppedTaskId(null);
      justDroppedTimerRef.current = null;
    }, 750);
  };

  const handleTaskDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetTaskId: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const movingId = draggedTaskId || e.dataTransfer.getData('text/plain');
    if (!movingId || movingId === targetTaskId) {
      setDraggedTaskId(null);
      setDragOverTarget(null);
      return;
    }

    const pos = dragOverTarget?.position || 'after';
    handleReorderTasks(movingId, targetTaskId, pos);
    triggerTaskDropConfirm(movingId);
  };

  const handleTaskDragEnd = () => {
    setDraggedTaskId(null);
    setDragOverTarget(null);
    setDragOverCategoryId(null);
    setDragOverTabStatus(null);
  };

  // 拖拽任务至状态标签（To-do | Pending | Completed | Cancelled）并自动变更任务状态
  const handleTabDragOver = (
    e: React.DragEvent<HTMLButtonElement>,
    targetStatus: TaskStatus
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedTaskId) return;
    e.dataTransfer.dropEffect = 'move';
    if (dragOverTabStatus !== targetStatus) {
      setDragOverTabStatus(targetStatus);
    }
  };

  const handleTabDragLeave = (
    e: React.DragEvent<HTMLButtonElement>,
    targetStatus: TaskStatus
  ) => {
    e.stopPropagation();
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) {
      return;
    }
    if (dragOverTabStatus === targetStatus) {
      setDragOverTabStatus(null);
    }
  };

  const handleTabDrop = (
    e: React.DragEvent<HTMLButtonElement>,
    targetStatus: TaskStatus
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const taskId = draggedTaskId || e.dataTransfer.getData('text/plain');
    setDragOverTabStatus(null);
    setDraggedTaskId(null);
    setDragOverTarget(null);
    setDragOverCategoryId(null);

    if (!taskId) return;
    const task = appState.tasks.find((t) => t.id === taskId);
    if (!task) return;

    if (task.status === targetStatus) {
      showToast(`「${task.title.slice(0, 14)}」当前已是 ${STATUS_LABELS[targetStatus]} 状态`);
      return;
    }

    const nowIso = new Date().toISOString();
    const isNowCompleted = targetStatus === 'completed';
    const updatedTask: Task = {
      ...task,
      status: targetStatus,
      completedAt: isNowCompleted ? task.completedAt || nowIso : undefined,
      isArchived: isNowCompleted ? task.isArchived : false,
      updatedAt: nowIso,
      revision: (task.revision || 1) + 1,
      deviceId: activeClientProfile,
    };

    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: taskId,
      action: 'upsert',
      summary: `拖拽移入 ${STATUS_LABELS[targetStatus]}「${task.title}」`,
    });

    setAppState((prev) => {
      const nextTasks = prev.tasks.map((t) => (t.id === taskId ? updatedTask : t));
      return {
        ...prev,
        tasks: nextTasks,
        archivedTasks: nextTasks.filter((t) => t.isArchived),
      };
    });

    if (isNowCompleted) {
      playTaskCompleteSound(appState.settings.soundEnabled);
    } else {
      playToggleSound(appState.settings.soundEnabled);
    }

    showToast(`已将「${task.title.slice(0, 14)}」拖入 ${STATUS_LABELS[targetStatus]}`);
    setActiveTab(targetStatus);
  };

  // 取消任务归档（移回活跃已完成列表）
  const handleUnarchiveTask = (taskId: string) => {
    const nowIso = new Date().toISOString();
    const task = appState.tasks.find((t) => t.id === taskId);
    if (!task) return;

    const updatedTask: Task = {
      ...task,
      isArchived: false,
      completedAt: nowIso,
      updatedAt: nowIso,
      revision: (task.revision || 1) + 1,
      deviceId: activeClientProfile,
    };

    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: taskId,
      action: 'upsert',
      summary: `取消归档任务「${task.title}」`,
    });

    setAppState((prev) => {
      const nextTasks = prev.tasks.map((t) => (t.id === taskId ? updatedTask : t));
      return {
        ...prev,
        tasks: nextTasks,
        archivedTasks: nextTasks.filter((t) => t.isArchived),
      };
    });

    playToggleSound(appState.settings.soundEnabled);
    showToast(`已取消归档「${task.title.slice(0, 14)}」并移回活跃完成列表`);
  };

  // 立即将完成超过 7 天的任务批量移入专属归档存储
  const handleArchiveOldCompletedTasks = () => {
    const nowIso = new Date().toISOString();
    let count = 0;
    setAppState((prev) => {
      const nextTasks = prev.tasks.map((t) => {
        if (t.status === 'completed' && !t.isArchived && isCompletedTaskOlderThan7Days(t)) {
          count++;
          enqueuePendingChange(activeClientProfile, {
            entityType: 'task',
            entityId: t.id,
            action: 'upsert',
            summary: `自动归档超 7 天完成任务「${t.title}」`,
          });
          return {
            ...t,
            isArchived: true,
            archivedAt: nowIso,
            updatedAt: nowIso,
            revision: (t.revision || 1) + 1,
            deviceId: activeClientProfile,
          };
        }
        return t;
      });

      return {
        ...prev,
        tasks: nextTasks,
        archivedTasks: nextTasks.filter((t) => t.isArchived),
      };
    });

    if (count > 0) {
      playTaskCompleteSound(appState.settings.soundEnabled);
      showToast(`已将 ${count} 项完成超 7 天的任务安全移入专属归档存储`);
    } else {
      showToast('当前没有完成超 7 天需归档的任务');
    }
  };

  // 每日打卡：每天上午 9 点自动在 To-do 列表中生成一个固定的『今日桌面整理』任务，提升晚间复盘仪式感
  const ensureDailyCheckinTask = React.useCallback(
    (customDateStr?: string, forceManual = false): boolean => {
      const targetDate = customDateStr || todayStr;
      const isEnabled = appState.settings.dailyCheckinEnabled !== false;
      if (!isEnabled && !forceManual) return false;

      // 检查当天是否已有桌面打卡任务
      const existing = appState.tasks.find(
        (t) =>
          t.plannedDate === targetDate &&
          (t.isDailyCheckin || t.title.includes('今日桌面整理'))
      );

      if (existing) {
        if (forceManual) {
          showToast(`今日已存在打卡任务「${existing.title}」`);
        }
        return false;
      }

      const lifeCategory =
        appState.categories.find((c) =>
          /life|生活|日常|桌面/.test(c.name.toLowerCase())
        ) || appState.categories[0];

      const nowIso = new Date().toISOString();
      const checkinTaskId = `checkin-${targetDate}`;
      const newCheckinTask: Task = {
        id: checkinTaskId,
        title: '今日桌面整理',
        note: '每天上午 9:00 桌面打卡整理 · 保持环境专注整洁，提升晚间复盘仪式感 ✨',
        categoryId: lifeCategory.id,
        status: 'todo',
        plannedDate: targetDate,
        startTime: '09:00',
        endTime: '09:15',
        isPriority: false,
        isDailyCheckin: true,
        order: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
        revision: 1,
        deviceId: activeClientProfile,
      };

      enqueuePendingChange(activeClientProfile, {
        entityType: 'task',
        entityId: checkinTaskId,
        action: 'upsert',
        summary: `每日打卡任务（今日桌面整理）`,
      });

      setAppState((prev) => ({
        ...prev,
        tasks: [newCheckinTask, ...prev.tasks],
      }));

      playTaskAddSound(appState.settings.soundEnabled);
      showToast('⏰ 上午 9:00 每日打卡：已为您生成『今日桌面整理』任务 ✨');
      return true;
    },
    [
      todayStr,
      appState.settings.dailyCheckinEnabled,
      appState.tasks,
      appState.categories,
      appState.settings.soundEnabled,
      activeClientProfile,
    ]
  );

  // 每日打卡定时调度：检测上午 9 点并在每天到点时自动生成『今日桌面整理』任务
  useEffect(() => {
    if (appState.settings.dailyCheckinEnabled === false) return;

    const checkAndSchedule = () => {
      const now = new Date();
      const currentHour = now.getHours();
      const currentMin = now.getMinutes();

      // 若当前时间已过或正好在上午 9:00 之后，先确保今天的任务存在
      if (currentHour > 9 || (currentHour === 9 && currentMin >= 0)) {
        ensureDailyCheckinTask(todayStr, false);
      }

      // 计算距离下一个上午 9:00:00 的精准毫秒差
      const next9am = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        9,
        0,
        0,
        0
      );
      if (now.getTime() >= next9am.getTime()) {
        next9am.setDate(next9am.getDate() + 1);
      }
      const delayMs = Math.max(1000, next9am.getTime() - now.getTime());

      return window.setTimeout(() => {
        ensureDailyCheckinTask(getLocalTodayStr(), false);
      }, delayMs);
    };

    const timerId = checkAndSchedule();
    return () => {
      window.clearTimeout(timerId);
    };
  }, [todayStr, appState.settings.dailyCheckinEnabled, ensureDailyCheckinTask]);

  // ==================== 自定义『每日必做』任务管理与自动生成引擎 ====================
  const handleAddDailyMustDo = (input: {
    title: string;
    categoryId: string;
    startTime?: string;
    endTime?: string;
    isPriority?: boolean;
  }) => {
    const trimmed = input.title.trim();
    if (!trimmed) return;
    const nowIso = new Date().toISOString();
    const newRule: DailyMustDoRule = {
      id: `dm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: trimmed,
      categoryId:
        appState.categories.find((c) => c.id === input.categoryId)?.id ||
        appState.categories[0].id,
      startTime: input.startTime || undefined,
      endTime: input.endTime || undefined,
      isPriority: Boolean(input.isPriority),
      enabled: true,
      updatedAt: nowIso,
      revision: 1,
      deviceId: activeClientProfile,
    };

    const todayTaskId = `daily-${newRule.id}-${todayStr}`;
    const spawnTodayTask: Task = {
      id: todayTaskId,
      title: newRule.title,
      categoryId: newRule.categoryId,
      status: 'todo',
      plannedDate: todayStr,
      startTime: newRule.startTime,
      endTime: newRule.endTime,
      isPriority: Boolean(newRule.isPriority),
      isDailyMustDo: true,
      dailyMustDoId: newRule.id,
      order: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
      deviceId: activeClientProfile,
    };

    enqueuePendingChange(activeClientProfile, {
      entityType: 'dailyMustDo',
      entityId: newRule.id,
      action: 'upsert',
      summary: `添加每日必做「${newRule.title}」`,
    });
    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: todayTaskId,
      action: 'upsert',
      summary: `生成今日每日必做「${newRule.title}」`,
    });

    setAppState((prev) => ({
      ...prev,
      dailyMustDos: [...(prev.dailyMustDos || []), newRule],
      categories: prev.categories.map((c) =>
        c.id === newRule.categoryId ? { ...c, collapsed: false } : c
      ),
      tasks: [spawnTodayTask, ...prev.tasks],
    }));
    playTaskAddSound(appState.settings.soundEnabled);
    showToast(`🔁 已设置每日必做「${newRule.title}」并加入今日待办`);
  };

  const handleToggleDailyMustDo = (id: string) => {
    const nowIso = new Date().toISOString();
    enqueuePendingChange(activeClientProfile, {
      entityType: 'dailyMustDo',
      entityId: id,
      action: 'upsert',
      summary: `切换每日必做启用状态 (${id})`,
    });
    setAppState((prev) => ({
      ...prev,
      dailyMustDos: (prev.dailyMustDos || []).map((dm) =>
        dm.id === id
          ? {
              ...dm,
              enabled: !dm.enabled,
              updatedAt: nowIso,
              revision: (dm.revision || 1) + 1,
              deviceId: activeClientProfile,
            }
          : dm
      ),
    }));
  };

  const handleDeleteDailyMustDo = (id: string) => {
    const nowIso = new Date().toISOString();
    const target = (appState.dailyMustDos || []).find((dm) => dm.id === id);
    enqueuePendingChange(activeClientProfile, {
      entityType: 'dailyMustDo',
      entityId: id,
      action: 'delete',
      summary: `删除每日必做「${target?.title || id}」`,
    });
    setAppState((prev) => ({
      ...prev,
      dailyMustDos: (prev.dailyMustDos || []).filter((dm) => dm.id !== id),
      tombstones: {
        ...(prev.tombstones || {}),
        [id]: {
          id,
          entityType: 'dailyMustDo',
          deletedAt: nowIso,
          revision: (target?.revision || 1) + 1,
          deviceId: activeClientProfile,
          titleHint: target?.title,
        },
      },
    }));
    showToast(`已移除每日必做「${target?.title || ''}」`);
  };

  const handleSpawnDailyMustDosToday = React.useCallback(
    (manualTrigger = true) => {
      const rules = (appState.dailyMustDos || []).filter((r) => r.enabled);
      if (rules.length === 0) {
        if (manualTrigger) showToast('暂无启用的「每日必做」任务');
        return;
      }

      const nowIso = new Date().toISOString();
      const tasksToAdd: Task[] = [];
      for (const rule of rules) {
        const expectedTaskId = `daily-${rule.id}-${todayStr}`;
        const alreadyExists = appState.tasks.some(
          (t) =>
            t.plannedDate === todayStr &&
            (t.id === expectedTaskId ||
              t.dailyMustDoId === rule.id ||
              (t.isDailyMustDo && t.title.trim() === rule.title.trim()))
        );
        const wasDeletedToday = Boolean(
          !manualTrigger && appState.tombstones && appState.tombstones[expectedTaskId]
        );
        if (!alreadyExists && !wasDeletedToday) {
          tasksToAdd.push({
            id: expectedTaskId,
            title: rule.title,
            categoryId:
              appState.categories.find((c) => c.id === rule.categoryId)?.id ||
              appState.categories[0].id,
            status: 'todo',
            plannedDate: todayStr,
            startTime: rule.startTime,
            endTime: rule.endTime,
            isPriority: Boolean(rule.isPriority),
            isDailyMustDo: true,
            dailyMustDoId: rule.id,
            order: 0,
            createdAt: nowIso,
            updatedAt: nowIso,
            revision: 1,
            deviceId: activeClientProfile,
          });
          enqueuePendingChange(activeClientProfile, {
            entityType: 'task',
            entityId: expectedTaskId,
            action: 'upsert',
            summary: `自动生成每日必做「${rule.title}」`,
          });
        }
      }

      if (tasksToAdd.length > 0) {
        setAppState((prev) => ({
          ...prev,
          tasks: [...tasksToAdd, ...prev.tasks],
        }));
        if (manualTrigger) {
          playTaskAddSound(appState.settings.soundEnabled);
          showToast(`🔁 已将 ${tasksToAdd.length} 项每日必做同步至今日待办`);
        }
      } else if (manualTrigger) {
        showToast('今日的「每日必做」任务已全部就绪');
      }
    },
    [
      appState.dailyMustDos,
      appState.tasks,
      appState.tombstones,
      appState.categories,
      appState.settings.soundEnabled,
      todayStr,
      activeClientProfile,
    ]
  );

  // 每日自动检查并补齐用户自定义『每日必做』任务至今日待办
  useEffect(() => {
    const enabledCount = (appState.dailyMustDos || []).filter((r) => r.enabled).length;
    if (enabledCount === 0) return;
    handleSpawnDailyMustDosToday(false);
  }, [todayStr, appState.dailyMustDos, handleSpawnDailyMustDosToday]);

  // 拖拽任务至分类名称上的合并移动逻辑
  const handleCategoryDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    categoryId: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedTaskId) return;
    e.dataTransfer.dropEffect = 'move';
    if (dragOverCategoryId !== categoryId) {
      setDragOverCategoryId(categoryId);
      if (dragOverTarget !== null) {
        setDragOverTarget(null);
      }
    }
  };

  const handleCategoryDragLeave = (
    e: React.DragEvent<HTMLDivElement>,
    categoryId: string
  ) => {
    e.stopPropagation();
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) {
      return;
    }
    if (dragOverCategoryId === categoryId) {
      setDragOverCategoryId(null);
    }
  };

  const handleCategoryDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetCategory: Category
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const taskId = draggedTaskId || e.dataTransfer.getData('text/plain');
    setDragOverCategoryId(null);
    setDragOverTarget(null);

    if (!taskId) {
      setDraggedTaskId(null);
      return;
    }

    const task = appState.tasks.find((t) => t.id === taskId);
    if (!task) {
      setDraggedTaskId(null);
      return;
    }

    const sourceCategory =
      appState.categories.find((c) => c.id === task.categoryId) || {
        id: task.categoryId,
        name: '未分类',
        order: 999,
        collapsed: false,
      };

    if (task.categoryId === targetCategory.id) {
      showToast(`「${task.title.slice(0, 14)}」已在「${targetCategory.name}」分类中`);
      setDraggedTaskId(null);
      return;
    }

    // 跨分类拖拽：弹出确认移动对话框
    setPendingCategoryMove({
      task,
      sourceCategory,
      targetCategory,
    });
    setDraggedTaskId(null);
  };

  const handleConfirmCategoryMove = () => {
    if (!pendingCategoryMove) return;
    const { task, targetCategory } = pendingCategoryMove;
    const nowIso = new Date().toISOString();

    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: task.id,
      action: 'upsert',
      summary: `移动分类「${task.title}」至「${targetCategory.name}」`,
    });

    setAppState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === targetCategory.id ? { ...c, collapsed: false } : c
      ),
      tasks: prev.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              categoryId: targetCategory.id,
              updatedAt: nowIso,
              revision: (t.revision || 1) + 1,
              deviceId: activeClientProfile,
            }
          : t
      ),
    }));

    playToggleSound(appState.settings.soundEnabled);
    showToast(`已将「${task.title.slice(0, 14)}」移动到「${targetCategory.name}」分类`);
    triggerTaskDropConfirm(task.id);
    setPendingCategoryMove(null);
  };

  const handleCancelCategoryMove = () => {
    setPendingCategoryMove(null);
  };

  const handleReorderTasks = (
    sourceId: string,
    targetId: string,
    position: 'before' | 'after'
  ) => {
    setAppState((prev) => {
      const sourceTask = prev.tasks.find((t) => t.id === sourceId);
      const targetTask = prev.tasks.find((t) => t.id === targetId);
      if (!sourceTask || !targetTask) return prev;

      const targetCategoryId = targetTask.categoryId;
      // 提取目标分类下当前活跃视图中的任务列表并按当前展示顺序排列
      const categoryTasks = sortTasksList(
        prev.tasks.filter(
          (t) =>
            t.categoryId === targetCategoryId &&
            t.plannedDate === activeDate &&
            t.status === activeTab
        ),
        prev.settings.autoSort
      );

      // 移除非目标项中的源任务
      const remaining = categoryTasks.filter((t) => t.id !== sourceId);
      const targetIndex = remaining.findIndex((t) => t.id === targetId);
      if (targetIndex === -1) return prev;

      const insertIndex = position === 'before' ? targetIndex : targetIndex + 1;
      const reordered = [...remaining];
      reordered.splice(insertIndex, 0, {
        ...sourceTask,
        categoryId: targetCategoryId,
      });

      // 重新建立连续 order 序号映射
      const orderMap = new Map<string, number>();
      reordered.forEach((t, idx) => {
        orderMap.set(t.id, idx);
      });

      const nextTasks = prev.tasks.map((t) => {
        if (orderMap.has(t.id)) {
          return {
            ...t,
            categoryId: targetCategoryId,
            order: orderMap.get(t.id)!,
          };
        }
        return t;
      });

      return {
        ...prev,
        tasks: nextTasks,
        settings: {
          ...prev.settings,
          autoSort: false, // 尊重用户的自由拖拽，自动更新为手动自定义排序
        },
      };
    });

    playToggleSound(appState.settings.soundEnabled);
    showToast('已更新任务排序（已切换为自定义排序）');
    triggerTaskDropConfirm(sourceId);
    setDraggedTaskId(null);
    setDragOverTarget(null);
  };

  const handleDeleteTask = (taskId: string) => {
    const target = appState.tasks.find((t) => t.id === taskId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    setDeletedTasksBackup([target]);
    setSelectedTaskIds((prev) => prev.filter((id) => id !== taskId));
    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: taskId,
      action: 'delete',
      summary: `删除任务「${target.title}」`,
    });
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
      tombstones: {
        ...(prev.tombstones || {}),
        [taskId]: {
          id: taskId,
          entityType: 'task',
          deletedAt: nowIso,
          revision: (target.revision || 1) + 1,
          deviceId: activeClientProfile,
          titleHint: target.title,
        },
      },
    }));
    showToast(`已删除「${target.title.slice(0, 14)}」`, true);
  };

  const handleUndoDelete = () => {
    if (!deletedTasksBackup || deletedTasksBackup.length === 0) return;
    const restored = deletedTasksBackup;
    const nowIso = new Date().toISOString();
    setAppState((prev) => {
      const nextTombstones = { ...(prev.tombstones || {}) };
      restored.forEach((rt) => {
        delete nextTombstones[rt.id];
      });
      return {
        ...prev,
        tasks: [
          ...prev.tasks,
          ...restored.map((rt) => ({
            ...rt,
            updatedAt: nowIso,
            revision: (rt.revision || 1) + 2,
            deviceId: activeClientProfile,
          })),
        ],
        tombstones: nextTombstones,
      };
    });
    setDeletedTasksBackup(null);
    setToastMsg(null);
  };

  // 批量选择与批量操作（批量完成、批量移动分类、批量删除）
  const handleToggleSelectTask = (taskId: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId]
    );
  };

  const handleBatchComplete = () => {
    if (selectedTaskIds.length === 0) return;
    const count = selectedTaskIds.length;
    const nowIso = new Date().toISOString();
    selectedTaskIds.forEach((id) => {
      enqueuePendingChange(activeClientProfile, {
        entityType: 'task',
        entityId: id,
        action: 'upsert',
        summary: `批量完成任务 (${id.slice(0, 8)})`,
      });
    });
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        selectedTaskIds.includes(t.id)
          ? {
              ...t,
              status: 'completed',
              completedAt: nowIso,
              updatedAt: nowIso,
              revision: (t.revision || 1) + 1,
              deviceId: activeClientProfile,
            }
          : t
      ),
    }));
    setSelectedTaskIds([]);
    setIsBatchMode(false);
    playTaskCompleteSound(appState.settings.soundEnabled);
    showToast(`已批量完成 ${count} 项任务`);
  };

  const handleBatchMoveCategory = (targetCategoryId: string) => {
    if (!targetCategoryId || selectedTaskIds.length === 0) return;
    const cat = appState.categories.find((c) => c.id === targetCategoryId);
    if (!cat) return;
    const count = selectedTaskIds.length;
    const nowIso = new Date().toISOString();
    setAppState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === targetCategoryId ? { ...c, collapsed: false } : c
      ),
      tasks: prev.tasks.map((t) =>
        selectedTaskIds.includes(t.id)
          ? {
              ...t,
              categoryId: targetCategoryId,
              updatedAt: nowIso,
              revision: (t.revision || 1) + 1,
              deviceId: activeClientProfile,
            }
          : t
      ),
    }));
    setSelectedTaskIds([]);
    setIsBatchMode(false);
    showToast(`已将 ${count} 项任务移至「${cat.name}」`);
  };

  const handleBatchDelete = () => {
    if (selectedTaskIds.length === 0) return;
    const toDelete = appState.tasks.filter((t) =>
      selectedTaskIds.includes(t.id)
    );
    if (toDelete.length === 0) return;
    const nowIso = new Date().toISOString();
    setDeletedTasksBackup(toDelete);
    toDelete.forEach((t) => {
      enqueuePendingChange(activeClientProfile, {
        entityType: 'task',
        entityId: t.id,
        action: 'delete',
        summary: `批量删除任务「${t.title}」`,
      });
    });
    setAppState((prev) => {
      const nextTombstones = { ...(prev.tombstones || {}) };
      toDelete.forEach((t) => {
        nextTombstones[t.id] = {
          id: t.id,
          entityType: 'task',
          deletedAt: nowIso,
          revision: (t.revision || 1) + 1,
          deviceId: activeClientProfile,
          titleHint: t.title,
        };
      });
      return {
        ...prev,
        tasks: prev.tasks.filter((t) => !selectedTaskIds.includes(t.id)),
        tombstones: nextTombstones,
      };
    });
    setSelectedTaskIds([]);
    setIsBatchMode(false);
    showToast(`已批量删除 ${toDelete.length} 项任务`, true);
  };

  // 批量一键顺延未完成任务：将计划日期统一向后顺延一天，并在状态栏显示「已顺延」通知
  const handleBatchPostpone = () => {
    if (selectedTaskIds.length === 0) return;
    const eligibleTasks = appState.tasks.filter(
      (t) => selectedTaskIds.includes(t.id) && t.status !== 'completed'
    );
    if (eligibleTasks.length === 0) {
      showToast('所选任务已全部为已完成状态，无需顺延');
      return;
    }

    const count = eligibleTasks.length;
    const previousPlannedDates: Record<string, string> = {};
    eligibleTasks.forEach((t) => {
      previousPlannedDates[t.id] = t.plannedDate;
    });

    setPostponedBackup({
      taskIds: eligibleTasks.map((t) => t.id),
      previousPlannedDates,
    });

    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (selectedTaskIds.includes(t.id) && t.status !== 'completed') {
          const baseDate = t.plannedDate || activeDate || todayStr;
          const nextDate = addDaysStr(baseDate, 1);
          return {
            ...t,
            plannedDate: nextDate,
            postponeCount: (t.postponeCount || 0) + 1,
          };
        }
        return t;
      }),
    }));

    playToggleSound(appState.settings.soundEnabled);
    setSelectedTaskIds([]);
    setIsBatchMode(false);

    // 状态栏自动呈现「已顺延」通知
    if (postponeTimerRef.current !== null) {
      window.clearTimeout(postponeTimerRef.current);
    }
    setPostponeNotice({
      count,
      targetDate: addDaysStr(activeDate, 1),
    });
    postponeTimerRef.current = window.setTimeout(() => {
      setPostponeNotice(null);
      postponeTimerRef.current = null;
    }, 5500);

    showToast(`已顺延 ${count} 项未完成任务至后一天`, true);
  };

  const handleUndoPostpone = () => {
    if (!postponedBackup) return;
    const { previousPlannedDates } = postponedBackup;
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (previousPlannedDates[t.id] !== undefined) {
          return {
            ...t,
            plannedDate: previousPlannedDates[t.id],
          };
        }
        return t;
      }),
    }));
    playToggleSound(appState.settings.soundEnabled);
    setPostponedBackup(null);
    setPostponeNotice(null);
    if (postponeTimerRef.current !== null) {
      window.clearTimeout(postponeTimerRef.current);
      postponeTimerRef.current = null;
    }
    showToast('已撤销顺延操作，任务计划日期已恢复');
  };

  const handleToggleCategoryCollapse = (catId: string) => {
    setAppState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === catId ? { ...c, collapsed: !c.collapsed } : c
      ),
    }));
  };

  const handleAddCategory = (
    name: string,
    icon: CategoryIconKey = 'folder',
    color?: string
  ) => {
    const newCat: Category = {
      id: `cat-${Date.now()}`,
      name,
      icon,
      color: color || '#4A6B82',
      collapsed: false,
      order: appState.categories.length,
    };
    setAppState((prev) => ({
      ...prev,
      categories: [...prev.categories, newCat],
    }));
    setNewTodoCategory(newCat.id);
  };

  const handleUpdateCategory = (
    id: string,
    name: string,
    icon?: CategoryIconKey,
    color?: string
  ) => {
    setAppState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === id
          ? {
              ...c,
              name,
              icon: icon !== undefined ? icon : c.icon,
              color: color !== undefined ? color : c.color,
            }
          : c
      ),
    }));
  };

  const handleCycleCategoryIcon = (e: React.MouseEvent, cat: Category) => {
    e.stopPropagation();
    const keys = CATEGORY_ICON_OPTIONS.map((o) => o.key);
    const currentIdx = keys.indexOf(cat.icon || 'none');
    const nextIcon = keys[(currentIdx + 1) % keys.length];
    handleUpdateCategory(cat.id, cat.name, nextIcon, cat.color);
  };

  const handleDeleteCategory = (id: string): { ok: boolean; reason?: string } => {
    if (appState.categories.length <= 1) {
      return { ok: false, reason: '至少需要保留一个分类' };
    }
    const hasTasks = appState.tasks.some((t) => t.categoryId === id);
    if (hasTasks) {
      return {
        ok: false,
        reason: '该分类下仍有任务，请先移除或更改这些任务的分类后再删除',
      };
    }
    setAppState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== id),
    }));
    return { ok: true };
  };

  // 智能整理：基于任务重点星标（★）、截止日期（dueDate）和计划日期，自动重新排列各分类下任务的 order 顺序
  const handleSmartOrganizeCategories = (targetCatId?: string) => {
    const nowIso = new Date().toISOString();
    let reorderedTotal = 0;

    setAppState((prev) => {
      const nextTasks = [...prev.tasks];
      const catsToProcess = targetCatId
        ? prev.categories.filter((c) => c.id === targetCatId)
        : prev.categories;

      for (const cat of catsToProcess) {
        // 取出该分类下的所有任务
        const catTaskIndices = nextTasks
          .map((t, idx) => ({ t, idx }))
          .filter((item) => item.t.categoryId === cat.id);

        if (catTaskIndices.length <= 1) continue;

        // 排序规则：
        // 1. 未完成/未取消在最前 (todo/pending 比 completed/cancelled 优先)
        // 2. 重点星标任务 (isPriority) 绝对置顶
        // 3. 临近截止日期 (dueDate) 靠前
        // 4. 计划日期 (plannedDate) 靠前
        // 5. 创建时间 (createdAt)
        const sorted = catTaskIndices.map((item) => item.t).sort((a, b) => {
          const aDone = a.status === 'completed' || a.status === 'cancelled';
          const bDone = b.status === 'completed' || b.status === 'cancelled';
          if (aDone !== bDone) return aDone ? 1 : -1;

          if (a.isPriority !== b.isPriority) {
            return a.isPriority ? -1 : 1;
          }

          if (a.dueDate && b.dueDate) {
            if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
          } else if (a.dueDate && !b.dueDate) {
            return -1;
          } else if (!a.dueDate && b.dueDate) {
            return 1;
          }

          if (a.plannedDate !== b.plannedDate) {
            return a.plannedDate.localeCompare(b.plannedDate);
          }

          return (a.createdAt || '').localeCompare(b.createdAt || '');
        });

        // 重新分配连续的整数 order (0, 1, 2, ...)
        sorted.forEach((sortedTask, rank) => {
          const foundIdx = nextTasks.findIndex((t) => t.id === sortedTask.id);
          if (foundIdx !== -1) {
            if (nextTasks[foundIdx].order !== rank) {
              reorderedTotal++;
            }
            nextTasks[foundIdx] = {
              ...nextTasks[foundIdx],
              order: rank,
              updatedAt: nowIso,
              revision: (nextTasks[foundIdx].revision || 1) + 1,
              deviceId: activeClientProfile,
            };
            enqueuePendingChange(activeClientProfile, {
              entityType: 'task',
              entityId: sortedTask.id,
              action: 'upsert',
              summary: `智能整理「${cat.name}」(${sortedTask.title})`,
            });
          }
        });
      }

      return {
        ...prev,
        tasks: nextTasks,
      };
    });

    playTaskCompleteSound(appState.settings.soundEnabled);
    if (targetCatId) {
      const catName =
        appState.categories.find((c) => c.id === targetCatId)?.name || '当前分类';
      showToast(`✨ 已基于优先级与截止日期智能整理「${catName}」的任务顺序`);
    } else {
      showToast('✨ 已基于重点星标（★）与截止日期智能整理所有分类任务顺序');
    }
  };

  const handleDeferTasks = (taskIds: string[], targetDate: string) => {
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => {
        if (!taskIds.includes(t.id)) return t;
        const isPostponing = targetDate > (t.plannedDate || '');
        return {
          ...t,
          plannedDate: targetDate,
          postponeCount: isPostponing
            ? (t.postponeCount || 0) + 1
            : t.postponeCount,
        };
      }),
    }));
  };

  // 单条任务顺延 +1 天（键盘 T 快捷键）
  const handlePostponeSingleTask = (taskId: string) => {
    const target = appState.tasks.find((t) => t.id === taskId);
    if (!target || target.status === 'completed') return;
    const nextDate = addDaysStr(target.plannedDate || activeDate || todayStr, 1);
    handleDeferTasks([taskId], nextDate);
    playToggleSound(appState.settings.soundEnabled);
    showToast(`已将「${target.title.slice(0, 14)}」顺延至 ${nextDate.slice(5)}`);
  };

  // AI 一键拆解大任务为 3~5 个带预估耗时的可执行子步骤（服务端 Gemini）
  const handleAiDecomposeTask = async (task: Task) => {
    if (aiDecomposingTaskId) return;
    setAiDecomposingTaskId(task.id);
    const catName = appState.categories.find((c) => c.id === task.categoryId)?.name;
    const res = await requestAiDecomposeTask({
      title: task.title,
      note: task.note,
      categoryName: catName,
    });
    setAiDecomposingTaskId(null);
    if (!res.ok || !res.subtasks || res.subtasks.length === 0) {
      showToast(res.error || 'AI 拆解暂时不可用，请稍后重试');
      return;
    }
    const existing = task.subtasks || [];
    const appended = res.subtasks.map((s, idx) => ({
      id: `sub-ai-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      title: `${s.title} (${s.minutes}m)`,
      done: false,
    }));
    handleUpdateTask(task.id, {
      subtasks: [...existing, ...appended],
    });
    playTaskAddSound(appState.settings.soundEnabled);
    showToast(res.tip ? `AI 已拆出 ${appended.length} 步 · ${res.tip}` : `AI 已生成 ${appended.length} 个可执行微步骤`);
  };

  // 拖延破冰器：缩成 2 分钟微行动并立即开启 2 分钟起步计时
  const handleShrinkToTwoMin = (task: Task) => {
    const existing = task.subtasks || [];
    const starterTitle = '先花 2 分钟打开相关文档/工具并完成第 1 个微小动作';
    const hasStarter = existing.some((s) => s.title.includes('2 分钟'));
    const nextSubtasks = hasStarter
      ? existing
      : [
          {
            id: `sub-2min-${Date.now()}`,
            title: starterTitle,
            done: false,
          },
          ...existing,
        ];
    const nowIso = new Date().toISOString();
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              status: 'todo',
              plannedDate: todayStr,
              postponeCount: 0,
              subtasks: nextSubtasks,
              updatedAt: nowIso,
              revision: (t.revision || 1) + 1,
            }
          : t
      ),
    }));
    setActiveDate(todayStr);
    setActiveTab('todo');
    setFocusTaskId(task.id);
    handleSetFocusDurationSec(2 * 60, true);
    setIsFocusStudioOpen(true);
    playFocusTimerSound(appState.settings.soundEnabled);
    showToast(`破冰启动！「${task.title.slice(0, 12)}」已开启 2 分钟微起步倒计时`);
  };

  // 拖延破冰器：无负罪感轻盈暂缓/放手
  const handleGuiltFreeRelease = (task: Task) => {
    const nowIso = new Date().toISOString();
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              status: 'pending',
              postponeCount: 0,
              updatedAt: nowIso,
              revision: (t.revision || 1) + 1,
            }
          : t
      ),
    }));
    playToggleSound(appState.settings.soundEnabled);
    showToast(`已将「${task.title.slice(0, 14)}」移入暂缓清单，放下负担专注当下`);
  };

  // 可复用场景任务包：一键注入模板任务 + 新建/删除自定义模板
  const resolvedRoutinePacks = React.useMemo(
    () =>
      appState.routinePacks && appState.routinePacks.length > 0
        ? appState.routinePacks
        : createDefaultRoutinePacks(),
    [appState.routinePacks]
  );

  const handleApplyRoutinePack = (pack: RoutinePackTemplate, targetDate: string) => {
    const nowIso = new Date().toISOString();
    const fallbackCatId = appState.categories[0]?.id || 'cat-work';
    const validCatIds = new Set(appState.categories.map((c) => c.id));
    const maxOrder = appState.tasks.reduce((max, t) => Math.max(max, t.order || 0), 0);

    const spawned: Task[] = pack.tasks.map((tpl, idx) => ({
      id: `task-pack-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      title: tpl.title,
      note: tpl.note,
      categoryId:
        tpl.categoryId && validCatIds.has(tpl.categoryId)
          ? tpl.categoryId
          : fallbackCatId,
      status: 'todo',
      plannedDate: targetDate,
      startTime: tpl.startTime,
      endTime: tpl.endTime,
      isPriority: Boolean(tpl.isPriority),
      tags: tpl.tags ? [...tpl.tags] : undefined,
      subtasks: tpl.subtasks?.map((st, sIdx) => ({
        id: `sub-pack-${Date.now()}-${idx}-${sIdx}`,
        title: st,
        done: false,
      })),
      order: maxOrder + idx + 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
      deviceId: activeClientProfile,
    }));

    setAppState((prev) => ({
      ...prev,
      tasks: [...prev.tasks, ...spawned],
    }));
    setActiveDate(targetDate);
    setActiveTab('todo');
    playTaskAddSound(appState.settings.soundEnabled);
    showToast(`已套用「${pack.name}」，注入 ${spawned.length} 项待办至 ${targetDate === todayStr ? '今天' : targetDate.slice(5)}`);
  };

  const handleAddRoutinePack = (pack: RoutinePackTemplate) => {
    setAppState((prev) => ({
      ...prev,
      routinePacks: [
        pack,
        ...(prev.routinePacks && prev.routinePacks.length > 0
          ? prev.routinePacks
          : createDefaultRoutinePacks()),
      ],
    }));
    playTaskAddSound(appState.settings.soundEnabled);
    showToast(`已保存场景任务包「${pack.name}」`);
  };

  const handleDeleteRoutinePack = (packId: string) => {
    setAppState((prev) => {
      const current =
        prev.routinePacks && prev.routinePacks.length > 0
          ? prev.routinePacks
          : createDefaultRoutinePacks();
      return {
        ...prev,
        routinePacks: current.filter((p) => p.id !== packId),
      };
    });
    showToast('已删除自定义场景任务包');
  };

  const handleSaveDraft = (draft: EveningReviewDraft) => {
    setAppState((prev) => ({
      ...prev,
      drafts: {
        ...prev.drafts,
        [draft.date]: draft,
      },
    }));
  };

  const handleSaveSnapshot = (snapshot: EveningReviewSnapshot) => {
    setAppState((prev) => ({
      ...prev,
      reviews: {
        ...prev.reviews,
        [snapshot.date]: snapshot,
      },
    }));
  };

  const handleQuickAddTomorrowTask = (
    title: string,
    categoryId: string,
    tomorrowDate: string,
    asPriority: boolean
  ) => {
    const newTask: Task = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      categoryId,
      status: 'todo',
      plannedDate: tomorrowDate,
      isPriority: asPriority,
      isSample: false,
      order: appState.tasks.length,
      createdAt: new Date().toISOString(),
    };
    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: newTask.id,
      action: 'upsert',
      summary: `新建任务「${title}」(${tomorrowDate})`,
    });
    setAppState((prev) => ({
      ...prev,
      tasks: [...prev.tasks, newTask],
    }));
    playTaskAddSound(appState.settings.soundEnabled);
    showToast(`已添加到 ${tomorrowDate.slice(5)}：「${title.slice(0, 14)}」`);
  };

  const handleRescheduleTask = (taskId: string, targetDateStr: string) => {
    const target = appState.tasks.find((t) => t.id === taskId);
    if (!target || target.plannedDate === targetDateStr) return;
    const nowIso = new Date().toISOString();
    enqueuePendingChange(activeClientProfile, {
      entityType: 'task',
      entityId: taskId,
      action: 'upsert',
      summary: `改期「${target.title}」至 ${targetDateStr}`,
    });
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === taskId
          ? {
              ...t,
              plannedDate: targetDateStr,
              updatedAt: nowIso,
              revision: (t.revision || 1) + 1,
              deviceId: activeClientProfile,
            }
          : t
      ),
    }));
    playToggleSound(appState.settings.soundEnabled);
    showToast(`已将「${target.title.slice(0, 14)}」改期至 ${targetDateStr.slice(5)}`);
  };

  const handleClearSamples = () => {
    const sampleCount = appState.tasks.filter((t) => t.isSample).length;
    if (sampleCount === 0) return;
    setAppState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => !t.isSample),
    }));
    showToast(`已清空 ${sampleCount} 条示例任务`);
  };

  const handleRestoreDefaults = () => {
    const fresh = createInitialAppState();
    setAppState(fresh);
    setActiveDate(getLocalTodayStr());
    setActiveTab('todo');
    setIsExpanded(true);
    showToast('已恢复初始示例数据');
  };

  // 统计当前查看日期的数据（默认将完成超 7 天的任务移至专属归档以保持待办界面整洁）
  const showArchived = Boolean(appState.settings.showArchivedTasks);
  const tasksForActiveDate = appState.tasks.filter((t) => {
    if (t.plannedDate !== activeDate) return false;
    if (!showArchived && isCompletedTaskOlderThan7Days(t)) {
      return false;
    }
    return true;
  });

  const totalArchivedCount = appState.tasks.filter((t) =>
    isCompletedTaskOlderThan7Days(t)
  ).length;
  const archivedCountForActiveDate = appState.tasks.filter(
    (t) => t.plannedDate === activeDate && isCompletedTaskOlderThan7Days(t)
  ).length;

  const statusCounts: Record<TaskStatus, number> = {
    todo: tasksForActiveDate.filter((t) => t.status === 'todo').length,
    pending: tasksForActiveDate.filter((t) => t.status === 'pending').length,
    completed: tasksForActiveDate.filter((t) => t.status === 'completed').length,
    cancelled: tasksForActiveDate.filter((t) => t.status === 'cancelled').length,
  };

  const uncompletedCountForActiveDate = statusCounts.todo + statusCounts.pending;
  const totalTrackableForActiveDate =
    statusCounts.todo + statusCounts.pending + statusCounts.completed;
  const progressPercentForActiveDate =
    totalTrackableForActiveDate > 0
      ? Math.round((statusCounts.completed / totalTrackableForActiveDate) * 100)
      : 0;

  const priorityTasksForActiveDate = tasksForActiveDate.filter(
    (t) => t.isPriority && (t.status === 'todo' || t.status === 'pending')
  );

  const triggerBuoySpeech = (customText?: string, force = false) => {
    if (!force && appState.settings.buoySpeechEnabled === false) return;
    const msg =
      customText ||
      getBuoyMascotQuip(appState.settings, uncompletedCountForActiveDate);
    setBuoySpeechText(msg);
    if (buoySpeechTimerRef.current !== null) {
      window.clearTimeout(buoySpeechTimerRef.current);
    }
    buoySpeechTimerRef.current = window.setTimeout(() => {
      setBuoySpeechText(null);
      buoySpeechTimerRef.current = null;
    }, 3600);
  };

  const triggerConfettiCelebration = (overrideX?: number, overrideY?: number) => {
    const rect = widgetRef.current?.getBoundingClientRect();
    const x =
      overrideX ??
      (rect ? Math.round(rect.left + rect.width / 2) : Math.round(renderPos.x + 60));
    const y =
      overrideY ??
      (rect ? Math.round(rect.top + Math.min(rect.height / 2, 70)) : Math.round(renderPos.y + 24));
    setConfettiState({ key: Date.now(), x, y });
  };

  const handleSurpriseBuoyCombo = () => {
    let nextIdx = Math.floor(Math.random() * BUOY_SURPRISE_COMBOS.length);
    if (BUOY_SURPRISE_COMBOS.length > 1 && nextIdx === lastSurpriseComboIdxRef.current) {
      nextIdx = (nextIdx + 1) % BUOY_SURPRISE_COMBOS.length;
    }
    lastSurpriseComboIdxRef.current = nextIdx;
    const combo = BUOY_SURPRISE_COMBOS[nextIdx];
    updateSettings({
      buoyAvatarMode: combo.buoyAvatarMode,
      buoyPresetId: combo.buoyPresetId ?? appState.settings.buoyPresetId ?? 'cockroach',
      buoyCustomEmoji: combo.buoyCustomEmoji ?? appState.settings.buoyCustomEmoji ?? '🪳',
      buoyShape: combo.buoyShape,
      buoyAnimation: combo.buoyAnimation,
      buoyCustomLabel: combo.buoyCustomLabel,
      buoyRoamEnabled: combo.buoyRoamEnabled,
    });
    triggerConfettiCelebration();
    triggerBuoySpeech(combo.quip, true);
    showToast(`🎲 盲盒开启：${combo.name}！`);
  };

  useEffect(() => {
    if (!showBuoyQuickMenu) return;
    const closeMenu = () => setShowBuoyQuickMenu(false);
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowBuoyQuickMenu(false);
    };
    window.addEventListener('mousedown', closeMenu);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', closeMenu);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showBuoyQuickMenu]);

  // 桌面巡逻漫步循环：收起为浮标时让小强/萌宠悠闲巡游桌面，悬停或拖拽时立刻停下方便点击
  useEffect(() => {
    if (
      isExpanded ||
      !appState.settings.buoyRoamEnabled ||
      isDragging ||
      isPointerInsideCard ||
      showSettingsModal ||
      showWallpaperModal ||
      showBuoyQuickMenu
    ) {
      return;
    }

    let vx = Math.random() > 0.5 ? 1.35 : -1.35;
    let vy = (Math.random() - 0.5) * 1.1;
    setRoamFacingDir(vx >= 0 ? 'right' : 'left');
    let pauseTicks = 0;
    let tickCount = 0;

    const timerId = window.setInterval(() => {
      if (dragInfoRef.current.isDragging) return;
      tickCount += 1;

      if (pauseTicks > 0) {
        pauseTicks -= 1;
        return;
      }

      // 偶尔停顿一下张望，或轻微改变移动方向，更有活物感
      if (tickCount % 115 === 0) {
        pauseTicks = 28; // ~1.1s 停顿
        vx = (Math.random() > 0.5 ? 1 : -1) * (1.0 + Math.random() * 0.7);
        vy = (Math.random() - 0.5) * 1.15;
        setRoamFacingDir(vx >= 0 ? 'right' : 'left');
        return;
      }

      const cur = livePosRef.current;
      const clamped = clampPosition(
        cur.x + vx,
        cur.y + vy,
        false,
        false
      );

      if (cur.x + vx <= 20 || cur.x + vx >= clamped.maxX) {
        vx = -vx;
        setRoamFacingDir(vx >= 0 ? 'right' : 'left');
      }
      if (cur.y + vy <= 20 || cur.y + vy >= clamped.maxY) {
        vy = -vy;
      }

      livePosRef.current = { x: clamped.x, y: clamped.y };
      if (widgetRef.current) {
        widgetRef.current.style.left = `${clamped.x}px`;
        widgetRef.current.style.top = `${clamped.y}px`;
      }
      setRenderPos({ x: clamped.x, y: clamped.y });
    }, 42);

    return () => {
      window.clearInterval(timerId);
    };
  }, [
    isExpanded,
    appState.settings.buoyRoamEnabled,
    isDragging,
    isPointerInsideCard,
    showSettingsModal,
    showWallpaperModal,
    showBuoyQuickMenu,
  ]);

  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const isFilteringActive =
    normalizedSearchQuery.length > 0 ||
    selectedCategoryFilter !== 'all' ||
    selectedTagFilter !== null;

  // 聚合当前日期的任务标签云（跨分类统计标签频次）及全库已知标签
  const tagCloudForActiveDate = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of tasksForActiveDate) {
      if (t.status === 'cancelled') continue;
      for (const rawTag of t.tags || []) {
        const clean = rawTag.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [tasksForActiveDate]);

  const allKnownTags = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of appState.tasks) {
      for (const rawTag of t.tags || []) {
        const clean = rawTag.trim();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);
  }, [appState.tasks]);

  const tabTasksForActiveDate = tasksForActiveDate.filter(
    (t) => t.status === activeTab
  );

  const openTaskFromQueue = (taskId: string) => {
    const task = appState.tasks.find(item => item.id === taskId);
    if (!task) return;
    setActiveDate(task.plannedDate);
    setActiveTab(task.status);
    setSelectedCategoryFilter('all');
    setSelectedTagFilter(null);
    setSearchQuery('');
    setAppState(state => state.categories.some(c => c.id === task.categoryId && c.collapsed)
      ? { ...state, categories: state.categories.map(c => c.id === task.categoryId ? { ...c, collapsed: false } : c) }
      : state);
    setWorkspaceView('desktop');
    changeExpanded(true);
    // The destination may enter with a layout animation. Focus only after it exists.
    window.setTimeout(() => {
      const row = document.getElementById('quietdesk-task-' + taskId);
      if (!row) return;
      row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      row.focus({ preventScroll: true });
    }, 320);
  };

  const sortTasksList = (tasks: Task[], autoSort: boolean): Task[] => {
    return [...tasks].sort((a, b) => {
      // 1. 重点任务优先 (Priority star always first)
      if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;

      if (autoSort) {
        // 2. 截止日期升序 (有截止时间的排在前面，较早截止的排在最前)
        if (a.dueDate && b.dueDate) {
          const cmp = a.dueDate.localeCompare(b.dueDate);
          if (cmp !== 0) return cmp;
        } else if (a.dueDate && !b.dueDate) {
          return -1;
        } else if (!a.dueDate && b.dueDate) {
          return 1;
        }

        // 3. 开始时间升序
        if (a.startTime && b.startTime) {
          const cmp = a.startTime.localeCompare(b.startTime);
          if (cmp !== 0) return cmp;
        } else if (a.startTime && !b.startTime) {
          return -1;
        } else if (!a.startTime && b.startTime) {
          return 1;
        }

        // 4. 次序回退
        return a.order - b.order;
      }

      // 手动排序模式：直接遵循自定义 order
      return a.order - b.order;
    });
  };

  const visibleTasks = sortTasksList(
    tabTasksForActiveDate.filter((t) => {
      if (
        selectedCategoryFilter !== 'all' &&
        t.categoryId !== selectedCategoryFilter
      ) {
        return false;
      }
      if (
        selectedTagFilter &&
        !(t.tags || []).includes(selectedTagFilter)
      ) {
        return false;
      }
      if (normalizedSearchQuery) {
        const cleanQuery = normalizedSearchQuery.replace(/^#+/, '');
        const matchesTitle = t.title.toLowerCase().includes(normalizedSearchQuery);
        const matchesTag = (t.tags || []).some((tag) =>
          tag.toLowerCase().includes(cleanQuery)
        );
        if (!matchesTitle && !matchesTag) {
          return false;
        }
      }
      return true;
    }),
    appState.settings.autoSort
  );

  const activeFocusTask = focusTaskId
    ? appState.tasks.find((t) => t.id === focusTaskId) || null
    : null;

  const allVisibleSelected =
    visibleTasks.length > 0 &&
    visibleTasks.every((t) => selectedTaskIds.includes(t.id));

  const handleToggleSelectAllVisible = () => {
    if (visibleTasks.length === 0) return;
    if (!isBatchMode) {
      setIsBatchMode(true);
      setSelectedTaskIds(visibleTasks.map((t) => t.id));
      return;
    }
    if (allVisibleSelected) {
      setSelectedTaskIds([]);
    } else {
      setSelectedTaskIds(visibleTasks.map((t) => t.id));
    }
  };

  // 按视觉分组顺序展平的当前可见任务序列（用于 J/K / ↑/↓ 全键盘无鼠标快操流）
  const keyboardNavTasks = React.useMemo(() => {
    const ordered: Task[] = [];
    const sortedCats = appState.categories.slice().sort((a, b) => a.order - b.order);
    for (const cat of sortedCats) {
      const showCatTasks = !cat.collapsed || normalizedSearchQuery.length > 0;
      if (!showCatTasks) continue;
      const catTasks = sortTasksList(
        visibleTasks.filter((t) => t.categoryId === cat.id),
        appState.settings.autoSort
      );
      ordered.push(...catTasks);
    }
    return ordered;
  }, [appState.categories, visibleTasks, appState.settings.autoSort, normalizedSearchQuery]);

  // 隐修模式待办队列：优先展示正在专注的任务，其余按今日未完成重点优先排序
  const monkQueueTasks = React.useMemo(() => {
    const incomplete = sortTasksList(
      appState.tasks.filter(
        (t) =>
          !t.isArchived &&
          t.plannedDate === activeDate &&
          (t.status === 'todo' || t.status === 'pending')
      ),
      true
    );
    if (activeFocusTask && activeFocusTask.status !== 'completed' && activeFocusTask.status !== 'cancelled') {
      const rest = incomplete.filter((t) => t.id !== activeFocusTask.id);
      return [activeFocusTask, ...rest];
    }
    return incomplete;
  }, [appState.tasks, activeDate, activeFocusTask]);

  const safeMonkIndex =
    monkQueueTasks.length > 0 ? monkQueueIndex % monkQueueTasks.length : 0;
  const activeMonkTask = monkQueueTasks[safeMonkIndex] || null;
  const circadianPhase = getCircadianPhase(currentHour);

  // 全键盘快操流监听：J/K/↑/↓ 移动高亮选中 · Space 勾选 · E 编辑 · F 专注 · P 标星 · T 顺延 · A AI拆解 · M 隐修 · ? 速查表
  useEffect(() => {
    const onTriageKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const activeEl = document.activeElement;
      const isInputActive =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.tagName === 'SELECT' ||
          (activeEl instanceof HTMLElement && activeEl.isContentEditable));
      if (isInputActive) return;

      const anyBlockingModalOpen =
        isCommandPaletteOpen ||
        isCalendarViewOpen ||
        isReviewOpen ||
        isFocusStudioOpen ||
        isDriveSyncModalOpen ||
        isRoutinePacksOpen ||
        isWeeklyWrappedOpen ||
        showSettingsModal ||
        showWallpaperModal ||
        editingTaskCount > 0;

      if (e.key === '?' && !anyBlockingModalOpen) {
        e.preventDefault();
        setIsShortcutsModalOpen((prev) => !prev);
        return;
      }

      if (anyBlockingModalOpen || isShortcutsModalOpen) return;

      const lower = e.key.toLowerCase();

      if (lower === 'm') {
        e.preventDefault();
        setIsMonkMode((prev) => {
          const next = !prev;
          if (next) setMonkQueueIndex(0);
          playToggleSound(appState.settings.soundEnabled);
          return next;
        });
        return;
      }

      if (isMonkMode || !isExpanded || keyboardNavTasks.length === 0) return;

      if (lower === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setKeyboardFocusedTaskId((curr) => {
          const idx = curr ? keyboardNavTasks.findIndex((t) => t.id === curr) : -1;
          const nextIdx = idx < 0 ? 0 : (idx + 1) % keyboardNavTasks.length;
          return keyboardNavTasks[nextIdx]?.id || null;
        });
        return;
      }

      if (lower === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setKeyboardFocusedTaskId((curr) => {
          const idx = curr ? keyboardNavTasks.findIndex((t) => t.id === curr) : -1;
          const nextIdx =
            idx <= 0 ? keyboardNavTasks.length - 1 : idx - 1;
          return keyboardNavTasks[nextIdx]?.id || null;
        });
        return;
      }

      if (!keyboardFocusedTaskId) return;
      const focusedTask = keyboardNavTasks.find((t) => t.id === keyboardFocusedTaskId);
      if (!focusedTask) return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleToggleComplete(focusedTask.id);
        return;
      }
      if (lower === 'e') {
        e.preventDefault();
        setExternalEditTarget({ taskId: focusedTask.id, nonce: Date.now() });
        return;
      }
      if (lower === 'f' && focusedTask.status !== 'completed' && focusedTask.status !== 'cancelled') {
        e.preventDefault();
        handleStartFocus(focusedTask);
        return;
      }
      if (lower === 'p') {
        e.preventDefault();
        handleTogglePriorityForDate(focusedTask.id, focusedTask.plannedDate);
        return;
      }
      if (lower === 't' && focusedTask.status !== 'completed') {
        e.preventDefault();
        handlePostponeSingleTask(focusedTask.id);
        return;
      }
      if (lower === 'a' && focusedTask.status !== 'completed' && focusedTask.status !== 'cancelled') {
        e.preventDefault();
        void handleAiDecomposeTask(focusedTask);
      }
    };

    window.addEventListener('keydown', onTriageKeyDown);
    return () => window.removeEventListener('keydown', onTriageKeyDown);
  }, [
    keyboardNavTasks,
    keyboardFocusedTaskId,
    isExpanded,
    isMonkMode,
    isShortcutsModalOpen,
    isCommandPaletteOpen,
    isCalendarViewOpen,
    isReviewOpen,
    isFocusStudioOpen,
    isDriveSyncModalOpen,
    isRoutinePacksOpen,
    isWeeklyWrappedOpen,
    showSettingsModal,
    showWallpaperModal,
    editingTaskCount,
    appState.settings.soundEnabled,
  ]);

  const sampleCount = appState.tasks.filter((t) => t.isSample).length;
  const taskCountsByCategory: Record<string, number> = {};
  for (const t of appState.tasks) {
    taskCountsByCategory[t.categoryId] = (taskCountsByCategory[t.categoryId] || 0) + 1;
  }

  const wallpaperStyles: Record<WidgetSettings['wallpaper'], string> = {
    forest:
      'bg-[radial-gradient(ellipse_at_top_left,_#354238_0%,_#242c26_52%,_#1b211d_100%)]',
    'warm-stone':
      'bg-[radial-gradient(ellipse_at_top,_#d8d4cc_0%,_#c6c1b7_55%,_#b5afa4_100%)]',
    'slate-night':
      'bg-[radial-gradient(ellipse_at_top,_#262c36_0%,_#1d2129_60%,_#181a1f_100%)]',
    'aurora-mist':
      'bg-[radial-gradient(ellipse_at_top_right,_#382e4d_0%,_#242b38_52%,_#1a1e26_100%)]',
    'katana-girl': 'bg-[#1a1d24]',
    'racing-helmet': 'bg-[#2a2433]',
    custom: 'bg-[#1c1f26]',
  };

  const activeWallpaperImageUrl = React.useMemo<string | null>(() => {
    const wp = appState.settings.wallpaper;
    if (wp === 'custom') {
      return appState.settings.customWallpaperUrl || '/assets/quietdesk-forest.svg';
    }
    const preset = WALLPAPER_PRESET_ITEMS.find((item) => item.key === wp);
    return preset?.imageUrl || null;
  }, [appState.settings.wallpaper, appState.settings.customWallpaperUrl]);

  const cardWidth = getEffectiveCardWidth();
  const cardHeight = appState.settings.customHeight;
  const cardBgAlpha = appState.settings.opacity;

  // ================= 白色主题 ('light-glass') 与 暗调通透毛玻璃 ('dark-glass') 光学参数计算 =================
  // 1. 白色毛玻璃在 60% 推荐透明度下的高明度漫反射与背景折射平衡
  const lightGlassCardAlpha = Math.min(0.98, Math.max(0.68, cardBgAlpha * 0.65 + 0.34));
  const lightGlassBuoyAlpha = Math.min(0.96, Math.max(0.72, cardBgAlpha * 0.62 + 0.36));

  // 2. 暗色毛玻璃平衡透光与高对比度：既保留壁纸轮廓通透感，又避免浅色壁纸透出发灰发白导致文字看不清
  const darkGlassCardAlpha = Math.min(0.88, Math.max(0.28, cardBgAlpha * 0.78 + 0.08));
  const darkGlassBuoyAlpha = Math.min(0.86, Math.max(0.30, cardBgAlpha * 0.76 + 0.08));

  // 3. 深浅双主题文字锐利度保护：白底用轻白背光，暗玻璃用轻黑微投影防止亮壁纸或彩色背景抢字
  const cardTextShadow = isDarkGlass
    ? '0 1px 2px rgba(0, 0, 0, 0.36)'
    : '0 1px 2px rgba(255, 255, 255, 0.72)';

  const renderWindowBackdropLayers = (radiusCss: string, isBuoy = false) => {
    const mode = appState.settings.windowBgMode ?? 'default';
    const baseOpacity = appState.settings.opacity;
    const tintedAlpha = isBuoy
      ? Math.min(0.95, Math.max(0.45, baseOpacity * 0.72 + 0.25))
      : Math.min(0.96, Math.max(0.34, baseOpacity * 0.76 + 0.18));

    if (mode === 'color') {
      const colorHex = appState.settings.windowBgColor || '#243B34';
      return (
        <div
          aria-hidden="true"
          style={{
            borderRadius: radiusCss,
            backgroundColor: hexToRgba(colorHex, tintedAlpha),
            backgroundImage: isDarkGlass
              ? 'linear-gradient(165deg, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0.14) 100%)'
              : 'linear-gradient(150deg, rgba(255,255,255,0.46) 0%, rgba(255,255,255,0.12) 100%)',
            boxShadow: isDarkGlass
              ? 'inset 0 1px 0 rgba(255,255,255,0.22)'
              : 'inset 0 1px 0 rgba(255,255,255,0.75)',
          }}
          className="qd-squircle pointer-events-none absolute inset-0 backdrop-blur-2xl -z-10 backdrop-saturate-150 transition-colors duration-200"
        />
      );
    }

    if (mode === 'gradient') {
      const preset =
        appState.settings.windowBgGradientId &&
        appState.settings.windowBgGradientId !== 'custom'
          ? WINDOW_BG_GRADIENT_PRESETS.find(
              (p) => p.id === appState.settings.windowBgGradientId
            )
          : null;
      const fromHex = preset?.from || appState.settings.windowBgGradientFrom || '#1D332B';
      const toHex = preset?.to || appState.settings.windowBgGradientTo || '#2F5243';
      const angle = preset?.angle ?? appState.settings.windowBgGradientAngle ?? 145;
      return (
        <div
          aria-hidden="true"
          style={{
            borderRadius: radiusCss,
            backgroundImage: `linear-gradient(${angle}deg, ${hexToRgba(
              fromHex,
              tintedAlpha
            )} 0%, ${hexToRgba(toHex, tintedAlpha)} 100%)`,
            boxShadow: isDarkGlass
              ? 'inset 0 1px 0 rgba(255,255,255,0.22)'
              : 'inset 0 1px 0 rgba(255,255,255,0.82)',
          }}
          className="qd-squircle pointer-events-none absolute inset-0 backdrop-blur-2xl -z-10 backdrop-saturate-150 transition-all duration-200"
        />
      );
    }

    if (mode === 'image') {
      const imgUrl =
        appState.settings.windowBgImageUrl || '/assets/quietdesk-forest.svg';
      const blurPx = appState.settings.windowBgBlur ?? 4;
      const dimVal = appState.settings.windowBgDim ?? 0.30;
      const imageOpacity = Math.min(1, Math.max(0.45, baseOpacity + 0.25));

      return (
        <>
          <div
            aria-hidden="true"
            style={{ borderRadius: radiusCss }}
            className="qd-squircle pointer-events-none absolute inset-0 overflow-hidden -z-20"
          >
            <img
              src={imgUrl}
              alt=""
              referrerPolicy="no-referrer"
              style={{
                opacity: imageOpacity,
                filter: [
                  blurPx > 0 ? `blur(${blurPx}px)` : '',
                  isDarkGlass ? 'brightness(0.82) contrast(1.04) saturate(0.94)' : '',
                ]
                  .filter(Boolean)
                  .join(' ') || undefined,
                transform: blurPx > 0 ? 'scale(1.06)' : undefined,
              }}
              className="w-full h-full object-cover"
            />
          </div>
          <div
            aria-hidden="true"
            style={{
              borderRadius: radiusCss,
              backgroundColor: isDarkGlass
                ? `rgba(31, 35, 43, ${Math.max(0.28, dimVal + 0.08)})`
                : `rgba(252, 250, 246, ${Math.min(0.86, Math.max(0.32, dimVal + 0.24))})`,
              backgroundImage: isDarkGlass
                ? 'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(24,27,34,0.22) 100%)'
                : 'linear-gradient(180deg, rgba(255,255,255,0.45) 0%, rgba(246,244,238,0.28) 100%)',
              boxShadow: isDarkGlass
                ? 'inset 0 1px 0 rgba(255,255,255,0.16)'
                : 'inset 0 1px 0 rgba(255,255,255,0.85)',
            }}
            className="qd-squircle pointer-events-none absolute inset-0 backdrop-blur-md -z-10"
          />
        </>
      );
    }

    return (
      <div
        aria-hidden="true"
        style={{
          borderRadius: radiusCss,
          backgroundColor: isDarkGlass
            ? `rgba(31, 35, 43, ${isBuoy ? darkGlassBuoyAlpha : darkGlassCardAlpha})`
            : `rgba(252, 251, 249, ${isBuoy ? lightGlassBuoyAlpha : lightGlassCardAlpha})`,
          backgroundImage: isDarkGlass
            ? 'linear-gradient(180deg, rgba(255,255,255,0.08) 0%, rgba(31,35,43,0.06) 100%)'
            : 'linear-gradient(145deg, rgba(255,255,255,0.80) 0%, rgba(246,245,240,0.56) 100%)',
          boxShadow: isDarkGlass
            ? 'inset 0 1px 0 rgba(255,255,255,0.16)'
            : 'inset 0 1px 0 rgba(255,255,255,0.85)',
        }}
        className={`qd-squircle pointer-events-none absolute inset-0 ${
          isBuoy ? 'backdrop-blur-xl' : 'backdrop-blur-2xl'
        } -z-10 backdrop-saturate-150 ${isDarkGlass ? '' : 'backdrop-brightness-125'}`}
      />
    );
  };

  // 3. 针对深浅双主题的智能字体颜色选择器适配：保证文字对比度 ≥ 4.5:1
  const effectiveClockColor = React.useMemo(() => {
    const rawColor = (appState.settings.clockColor || '').trim();
    if (!rawColor) {
      return isDarkGlass ? undefined : '#141413';
    }
    if (isDarkGlass) {
      return resolveCategoryColor(rawColor, true, '#1F232B');
    }

    // 白色毛玻璃模式下，将浅色预设自动切换为深色高可读性色值
    const lightToDarkMap: Record<string, string> = {
      '#ffffff': '#141413',
      '#f59e0b': '#B45309',
      '#f4a2b8': '#9D174D',
      '#7dd3fc': '#0369A1',
      '#38bdf8': '#1D4ED8',
      '#a7f3d0': '#047857',
      '#fdba74': '#C2410C',
      '#e11d48': '#BE123C',
      '#c4b5fd': '#4338CA',
    };
    const mapped = lightToDarkMap[rawColor.toLowerCase()];
    if (mapped) return mapped;

    // 若用户通过自定义取色器选了亮度过高的浅色 (#RRGGBB)，在白色玻璃下自动加深
    if (/^#[0-9a-fA-F]{6}$/.test(rawColor)) {
      const r = parseInt(rawColor.slice(1, 3), 16);
      const g = parseInt(rawColor.slice(3, 5), 16);
      const b = parseInt(rawColor.slice(5, 7), 16);
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (luminance > 0.65) {
        const darken = (v: number) => Math.max(18, Math.round(v * 0.28));
        return `rgb(${darken(r)}, ${darken(g)}, ${darken(b)})`;
      }
    }
    return rawColor;
  }, [appState.settings.clockColor, isDarkGlass]);

  const selectedCategoryObj =
    appState.categories.find((c) => c.id === newTodoCategory) || appState.categories[0];

  // 基于情境的智能建议：分析最近一周的任务习惯与当前时段，自动推断最可能的分类
  const habitRecommendedCategory = React.useMemo<Category | null>(() => {
    if (!appState.categories || appState.categories.length === 0) return null;

    const sevenDaysAgo = addDaysStr(todayStr, -7);
    const recentTasks = appState.tasks.filter((t) => t.plannedDate >= sevenDaysAgo);

    const scores: Record<string, number> = {};
    for (const cat of appState.categories) {
      scores[cat.id] = 0;
    }

    // 1. 最近一周按分类的创建频次统计
    for (const t of recentTasks) {
      if (scores[t.categoryId] !== undefined) {
        scores[t.categoryId] += 1;
      }
    }

    // 2. 当前时段情境习惯加权（工作时间偏向工作/创作，晨间/晚间偏向生活/学习）
    const nowHour = new Date().getHours();
    const isWorkHours = nowHour >= 9 && nowHour < 18;

    for (const cat of appState.categories) {
      const lower = cat.name.toLowerCase();
      if (isWorkHours) {
        if (/work|工作|project|开发|dev|job/.test(lower)) {
          scores[cat.id] = (scores[cat.id] || 0) + 3;
        } else if (/content|内容|创作|视频|剪辑/.test(lower)) {
          scores[cat.id] = (scores[cat.id] || 0) + 2;
        }
      } else {
        if (/life|生活|home|健康|日常/.test(lower)) {
          scores[cat.id] = (scores[cat.id] || 0) + 3;
        } else if (/study|学习|read|阅读/.test(lower)) {
          scores[cat.id] = (scores[cat.id] || 0) + 2;
        }
      }
    }

    // 3. 最近创建任务的分类连贯性加权
    const latestCreated = [...appState.tasks]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 3);
    for (const lt of latestCreated) {
      if (scores[lt.categoryId] !== undefined) {
        scores[lt.categoryId] += 1.5;
      }
    }

    let topCatId = appState.categories[0].id;
    let maxScore = -1;
    for (const [catId, score] of Object.entries(scores)) {
      if (score > maxScore) {
        maxScore = score;
        topCatId = catId;
      }
    }

    return appState.categories.find((c) => c.id === topCatId) || appState.categories[0];
  }, [appState.categories, appState.tasks, todayStr]);

  // 构建去重后的历史任务标题库及智能周期性循环任务推荐库
  const autocompleteSuggestions = React.useMemo(() => {
    const rawQuery = newTodoTitle.trim();
    const query = rawQuery.toLowerCase();
    if (!query || isAutocompleteDismissed) return [];

    const seen = new Set<string>();
    const pool: Array<{
      title: string;
      categoryId: string;
      isRecurring?: boolean;
      recurringCycle?: 'weekly' | 'monthly' | 'daily';
      recurringLabel?: string;
      suggestedDueOffsetDays?: number;
    }> = [];

    const addCandidate = (
      title: string,
      categoryId?: string,
      isRecurring?: boolean,
      recurringCycle?: 'weekly' | 'monthly' | 'daily',
      recurringLabel?: string,
      suggestedDueOffsetDays?: number
    ) => {
      const clean = title.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);

      const targetCatId =
        categoryId && appState.categories.some((c) => c.id === categoryId)
          ? categoryId
          : appState.categories[0]?.id || 'cat-life';

      pool.push({
        title: clean,
        categoryId: targetCatId,
        isRecurring,
        recurringCycle,
        recurringLabel,
        suggestedDueOffsetDays,
      });
    };

    // 1. 周期性关键词检测（每周、每月、每天、每日、每晚、weekly、monthly、daily 等）
    const isWeekly = /(每周|每星期|每礼拜|周循环|weekly)/i.test(query);
    const isMonthly = /(每月|月循环|月度|monthly)/i.test(query);
    const isDaily = /(每天|每日|每晚|每早|天循环|日常|daily)/i.test(query);
    const startsWithMei = /^每/.test(query);

    // 如果用户输入的正是带周期性关键词的任务标题，生成最高优先级的定制周期提醒项
    if (isWeekly || isMonthly || isDaily || startsWithMei) {
      const cycle: 'weekly' | 'monthly' | 'daily' = isMonthly
        ? 'monthly'
        : isDaily
        ? 'daily'
        : 'weekly';
      const label = isMonthly ? '每月循环' : isDaily ? '每日循环' : '每周循环';
      const offsetDays = isMonthly ? 30 : isDaily ? 1 : 7;

      // 猜测合适分类
      let autoCatId = appState.categories[0]?.id || 'cat-life';
      if (/(工作|周报|会|项目|汇报|开发|代码|客户|上线|运营)/.test(query)) {
        const cat = appState.categories.find((c) => /work|工作/.test(c.name.toLowerCase()));
        if (cat) autoCatId = cat.id;
      } else if (/(学|课|书|英语|背|阅读|作业|复习)/.test(query)) {
        const cat = appState.categories.find((c) => /study|学习/.test(c.name.toLowerCase()));
        if (cat) autoCatId = cat.id;
      } else if (/(剪辑|视频|脚本|录制|content|发布)/.test(query)) {
        const cat = appState.categories.find((c) => /content|创作/.test(c.name.toLowerCase()));
        if (cat) autoCatId = cat.id;
      }

      // 若用户输入不仅是单个关键词，优先将其实时作为周期循环任务推荐
      if (rawQuery.length >= 2) {
        addCandidate(
          rawQuery,
          autoCatId,
          true,
          cycle,
          label,
          offsetDays
        );
      }

      // 推荐高频周期提醒模板库
      if (isWeekly || startsWithMei) {
        const workCat = appState.categories.find((c) => /work|工作/.test(c.name.toLowerCase()))?.id;
        const lifeCat = appState.categories.find((c) => /life|生活/.test(c.name.toLowerCase()))?.id;
        addCandidate('每周工作周报与数据复盘', workCat, true, 'weekly', '每周五循环', 7);
        addCandidate('每周生活物资采购与居室整理', lifeCat, true, 'weekly', '每周循环', 7);
        addCandidate('每周核心项目进度同步例会', workCat, true, 'weekly', '每周一循环', 7);
        addCandidate('每周运动健身与体态拉伸', lifeCat, true, 'weekly', '每周循环', 7);
      }

      if (isMonthly || startsWithMei) {
        const lifeCat = appState.categories.find((c) => /life|生活/.test(c.name.toLowerCase()))?.id;
        const workCat = appState.categories.find((c) => /work|工作/.test(c.name.toLowerCase()))?.id;
        const studyCat = appState.categories.find((c) => /study|学习/.test(c.name.toLowerCase()))?.id;
        addCandidate('每月月初生活账单核对与记账', lifeCat, true, 'monthly', '每月 1 日循环', 30);
        addCandidate('每月全盘数据与冷备份', workCat, true, 'monthly', '每月循环', 30);
        addCandidate('每月房屋租金与水电物业缴费', lifeCat, true, 'monthly', '每月循环', 30);
        addCandidate('每月个人目标回顾与书单总结', studyCat, true, 'monthly', '每月循环', 30);
      }

      if (isDaily || startsWithMei) {
        const workCat = appState.categories.find((c) => /work|工作/.test(c.name.toLowerCase()))?.id;
        const lifeCat = appState.categories.find((c) => /life|生活/.test(c.name.toLowerCase()))?.id;
        const studyCat = appState.categories.find((c) => /study|学习/.test(c.name.toLowerCase()))?.id;
        addCandidate('每日清晨核心 3 件事规划', workCat, true, 'daily', '每日循环', 1);
        addCandidate('每日晚间 QuietDesk 桌面复盘', lifeCat, true, 'daily', '每日循环', 1);
        addCandidate('每日睡前阅读 20 分钟', studyCat, true, 'daily', '每日循环', 1);
      }
    }

    // 2. 当前与历史所有任务（按最近创建优先）
    const sortedTasks = [...appState.tasks].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    for (const t of sortedTasks) {
      addCandidate(t.title, t.categoryId);
    }

    // 3. 晚间总结历史快照中的任务标题
    for (const snap of Object.values(appState.reviews) as EveningReviewSnapshot[]) {
      for (const ct of snap.completedTasks) {
        const catObj = appState.categories.find((c) => c.name === ct.categoryName);
        addCandidate(ct.title, catObj?.id);
      }
      for (const ut of snap.uncompletedTasks) {
        const catObj = appState.categories.find((c) => c.name === ut.categoryName);
        addCandidate(ut.title, catObj?.id);
      }
    }

    // 4. 预置的高频历史记录种子（参考图 1 & 3 中的典型日常任务）
    const fallbackSeeds: Array<{ title: string; catName: string }> = [
      { title: 'weekly report & traffic analysis', catName: 'work' },
      { title: 'register for Physical AI conference', catName: 'work' },
      { title: 'get groceries', catName: 'life' },
      { title: 'buy iphone duo cases', catName: 'life' },
      { title: 'book flight ticket', catName: 'life' },
      { title: 'book friday dinner', catName: 'life' },
      { title: 'organize raw clips', catName: 'content' },
      { title: 'Hw 6', catName: 'study' },
    ];
    for (const seed of fallbackSeeds) {
      const catObj = appState.categories.find((c) => c.name === seed.catName);
      addCandidate(seed.title, catObj?.id);
    }

    return pool
      .filter((item) => {
        if (item.isRecurring) return true;
        return item.title.toLowerCase().includes(query) && item.title.toLowerCase() !== query;
      })
      .sort((a, b) => {
        // 周期性循环推荐在匹配时置顶
        if (a.isRecurring !== b.isRecurring) return a.isRecurring ? -1 : 1;
        const aStarts = a.title.toLowerCase().startsWith(query);
        const bStarts = b.title.toLowerCase().startsWith(query);
        if (aStarts !== bStarts) return aStarts ? -1 : 1;
        return a.title.length - b.title.length;
      })
      .slice(0, 5);
  }, [newTodoTitle, isAutocompleteDismissed, appState.tasks, appState.reviews, appState.categories]);

  const handleSelectSuggestion = (suggestion: {
    title: string;
    categoryId: string;
    isRecurring?: boolean;
    recurringCycle?: 'weekly' | 'monthly' | 'daily';
    recurringLabel?: string;
    suggestedDueOffsetDays?: number;
  }) => {
    setNewTodoTitle(suggestion.title);
    if (appState.categories.some((c) => c.id === suggestion.categoryId)) {
      setNewTodoCategory(suggestion.categoryId);
    }
    if (suggestion.isRecurring) {
      const offset =
        suggestion.suggestedDueOffsetDays ??
        (suggestion.recurringCycle === 'monthly'
          ? 30
          : suggestion.recurringCycle === 'daily'
          ? 1
          : 7);
      const suggestedDdl = addDaysStr(activeDate, offset);
      setNewTodoDueDate(suggestedDdl);
      setShowQuickAddOptions(true);
      showToast(`已推荐「${suggestion.recurringLabel || '周期提醒'}」，建议截止：${suggestedDdl}`);
      playToggleSound(appState.settings.soundEnabled);
    }
    setActiveSuggestionIdx(-1);
    setIsAutocompleteDismissed(true);
    quickAddInputRef.current?.focus();
  };

  const renderHighlightedSuggestion = (title: string, rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return <span>{title}</span>;
    const idx = title.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return <span>{title}</span>;
    const before = title.slice(0, idx);
    const match = title.slice(idx, idx + q.length);
    const after = title.slice(idx + q.length);
    return (
      <span>
        {before}
        <span className="font-semibold text-[#1E1E1C] underline decoration-stone-400/70 underline-offset-2">
          {match}
        </span>
        {after}
      </span>
    );
  };

  return (
    <div
      ref={desktopRef}
      className={`relative w-screen h-screen overflow-hidden select-none transition-colors duration-300 ${
        isDarkGlass ? 'qd-dark-theme' : ''
      } ${wallpaperStyles[appState.settings.wallpaper] || wallpaperStyles.forest}`}
    >
      {/* 桌面壁纸图层（支持图 1 银发刀客、图 3 赛车少女、自定义本地上传壁纸，并支持高斯模糊与暗角护眼遮罩调节） */}
      {activeWallpaperImageUrl && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          <img
            src={activeWallpaperImageUrl}
            alt="Desktop Wallpaper"
            style={{
              filter:
                [
                  (appState.settings.wallpaperBlur ?? 0) > 0
                    ? `blur(${appState.settings.wallpaperBlur}px)`
                    : '',
                  isDarkGlass ? 'brightness(0.84) contrast(1.04) saturate(0.95)' : '',
                ]
                  .filter(Boolean)
                  .join(' ') || undefined,
              transform:
                (appState.settings.wallpaperBlur ?? 0) > 0 ? 'scale(1.04)' : 'scale(1)',
            }}
            className="w-full h-full object-cover transition-all duration-300"
          />
        </div>
      )}

      {/* 全局壁纸护眼暗化遮罩层（深灰暗化，不用纯黑） */}
      {(appState.settings.wallpaperDim ?? 0.12) > 0 && (
        <div
          aria-hidden="true"
          style={{
            backgroundColor: `rgba(24, 26, 31, ${appState.settings.wallpaperDim ?? 0.12})`,
          }}
          className="pointer-events-none absolute inset-0 z-0 transition-colors duration-200"
        />
      )}
      {/* 昼夜氛围联动环境柔光层（晨雾 / 午后专注 / 暮色微暖 / 深夜静谧） */}
      {appState.settings.circadianAtmosphere && (
        <div
          aria-hidden="true"
          style={{ background: circadianPhase.gradientOverlay }}
          className="pointer-events-none absolute inset-0 z-0 transition-all duration-700"
        />
      )}

      {/* 一键「隐修模式」极简专注悬浮条：隐藏主面板与底坞干扰，仅留眼前唯一待办 */}
      <AnimatePresence>
        {isMonkMode && (
          <MonkModeBar
            isDarkGlass={isDarkGlass}
            activeTask={activeMonkTask}
            queueIndex={safeMonkIndex}
            queueLength={monkQueueTasks.length}
            isFocusRunning={isFocusRunning}
            focusFormattedClock={formatFocusClock(focusRemainingSec)}
            circadianEnabled={Boolean(appState.settings.circadianAtmosphere)}
            circadianPhase={circadianPhase}
            onPrevTask={() =>
              setMonkQueueIndex((i) =>
                monkQueueTasks.length > 0
                  ? (i - 1 + monkQueueTasks.length) % monkQueueTasks.length
                  : 0
              )
            }
            onNextTask={() =>
              setMonkQueueIndex((i) =>
                monkQueueTasks.length > 0 ? (i + 1) % monkQueueTasks.length : 0
              )
            }
            onToggleFocus={() => {
              if (activeMonkTask && focusTaskId !== activeMonkTask.id) {
                handleStartFocus(activeMonkTask);
              } else {
                handleToggleFocusRunning();
              }
            }}
            onCompleteActiveTask={() => {
              if (!activeMonkTask) return;
              handleToggleComplete(activeMonkTask.id);
              triggerConfettiCelebration();
            }}
            onToggleCircadian={() => {
              const next = !appState.settings.circadianAtmosphere;
              updateSettings({
                circadianAtmosphere: next,
                autoTheme: next ? true : appState.settings.autoTheme,
              });
              showToast(
                next
                  ? `已开启昼夜氛围联动（当前：${circadianPhase.label}）`
                  : '已关闭昼夜氛围联动'
              );
            }}
            onExitMonkMode={() => {
              setIsMonkMode(false);
              playToggleSound(appState.settings.soundEnabled);
            }}
          />
        )}
      </AnimatePresence>

      {/* 现代非对称 Bento 主工作台（骨架优先 · 语义化双模 Token · 全胶囊数据可视化） */}
      {!isMonkMode && workspaceView === 'bento' && (
        <div className="relative z-20 w-full h-full">
          <BentoWorkspace
            isDarkTheme={isDarkGlass}
            onToggleTheme={() => {
              const mode = appState.settings.windowBgMode ?? 'default';
              if (mode !== 'default') {
                const nextTone = isDarkGlass ? 'dark' : 'light';
                updateSettings({
                  windowTextTone: nextTone,
                  themeStyle: nextTone === 'light' ? 'dark-glass' : 'light-glass',
                  autoTheme: false,
                });
                showToast(
                  nextTone === 'dark'
                    ? '已切换至日间浅色主题'
                    : '已切换至夜间深色主题'
                );
                return;
              }
              const nextTheme = isDarkGlass ? 'light-glass' : 'dark-glass';
              updateSettings({
                themeStyle: nextTheme,
                autoTheme: false,
              });
              showToast(
                nextTheme === 'light-glass'
                  ? '已切换至日间浅色主题'
                  : '已切换至夜间深色主题'
              );
            }}
            activeDateStr={activeDate}
            todayStr={todayStr}
            onSelectDate={setActiveDate}
            tasks={appState.tasks}
            categories={appState.categories}
            dailyMustDos={appState.dailyMustDos || []}
            dailyFocusMetrics={dailyFocusMetrics}
            isFocusRunning={isFocusRunning}
            focusFormattedClock={formatFocusClock(focusRemainingSec)}
            focusTaskTitle={activeFocusTask?.title || null}
            isKuroCatVisible={kuroCatPrefs.visible}
            selectedCategoryId={selectedCategoryFilter}
            onSelectCategoryId={setSelectedCategoryFilter}
            onCreateNaturalTask={handleCreateNaturalTask}
            onToggleTaskComplete={handleToggleComplete}
            onToggleHabitForDate={(ruleId, dateStr) => {
              const rule = (appState.dailyMustDos || []).find((r) => r.id === ruleId);
              if (rule) handleToggleHabitForDate(rule, dateStr);
            }}
            onStartFocusTask={handleStartFocus}
            onStartTwoMinFocus={handleShrinkToTwoMin}
            onToggleFocusRunning={handleToggleFocusRunning}
            onOpenTaskDetail={openTaskFromQueue}
            onSwitchToDesktopMode={() => {
              setWorkspaceView('desktop');
              playToggleSound(appState.settings.soundEnabled);
            }}
            onOpenCommandPalette={() => {
              playCommandOpenSound(appState.settings.soundEnabled);
              setIsCommandPaletteOpen((prev) => !prev);
            }}
            onOpenFocusStudio={() => {
              setIsCalendarViewOpen(false);
              setIsReviewOpen(false);
              setIsRoutinePacksOpen(false);
              setIsFocusStudioOpen(true);
            }}
            onOpenCalendar={() => {
              setIsFocusStudioOpen(false);
              setIsReviewOpen(false);
              setIsRoutinePacksOpen(false);
              setIsCalendarViewOpen(true);
            }}
            onOpenEveningReview={() => {
              setIsFocusStudioOpen(false);
              setIsCalendarViewOpen(false);
              setIsRoutinePacksOpen(false);
              setIsReviewOpen(true);
            }}
            onOpenRoutinePacks={() => {
              setIsFocusStudioOpen(false);
              setIsCalendarViewOpen(false);
              setIsReviewOpen(false);
              setIsRoutinePacksOpen(true);
            }}
            onToggleKuroCat={() => {
              setKuroCatPrefs((prev) => {
                if (prev.visible && prev.clickThrough) {
                  showToast('KuroCat 已恢复交互模式');
                  return { ...prev, clickThrough: false };
                }
                const nextVisible = !prev.visible;
                showToast(nextVisible ? 'KuroCat 桌宠已唤醒' : 'KuroCat 桌宠已收起');
                return { ...prev, visible: nextVisible, clickThrough: false };
              });
              playToggleSound(appState.settings.soundEnabled);
            }}
            onOpenSettings={() => openSettingsAtTab('appearance')}
            onShowToast={showToast}
          />

          {/* Bento 模式底部轻量胶囊 Toast 提示 */}
          <AnimatePresence>
            {toastMsg && (
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.96 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-[12.5px] font-medium shadow-xl flex items-center gap-2 max-w-[90vw]"
                style={{
                  backgroundColor: 'var(--rail)',
                  color: 'var(--ink-on-dark)',
                  border: '1px solid rgba(255,255,255,0.12)',
                }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
                <span className="truncate">{toastMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* 核心待办部件容器（经典桌面悬浮卡片模式，使用整数像素 left/top 定位） */}
      {!isMonkMode && workspaceView === 'desktop' && (() => {
        const isAnySettingsDrawerOpen = showSettingsModal || showWallpaperModal;
        const viewportW =
          desktopRef.current?.clientWidth ||
          (typeof window !== 'undefined' ? window.innerWidth : 1280);
        const settingsReserveW = 492; // 472px 设置抽屉 + 20px 安全间距
        const activeElemW = isExpanded
          ? cardWidth
          : widgetRef.current?.offsetWidth || buoySizeRef.current.w;
        const canFitSideBySide = viewportW >= activeElemW + settingsReserveW + 24;
        const displayX =
          isAnySettingsDrawerOpen && !isDragging && canFitSideBySide
            ? Math.min(renderPos.x, Math.max(16, viewportW - settingsReserveW - activeElemW))
            : renderPos.x;

        return (
      <div
        ref={widgetRef}
        style={{
          left: `${Math.round(displayX)}px`,
          top: `${Math.round(renderPos.y)}px`,
          width: isExpanded ? `${Math.round(cardWidth)}px` : 'auto',
          height:
            isExpanded && cardHeight ? `${Math.round(cardHeight)}px` : 'auto',
        }}
        onMouseEnter={() => {
          hasPointerEnteredCardRef.current = true;
          setIsPointerInsideCard(true);
          if (collapseTimerRef.current !== null) {
            window.clearTimeout(collapseTimerRef.current);
            collapseTimerRef.current = null;
          }
        }}
        onMouseLeave={() => {
          setIsPointerInsideCard(false);
          if (hoverExpandTimerRef.current !== null) {
            window.clearTimeout(hoverExpandTimerRef.current);
            hoverExpandTimerRef.current = null;
          }
        }}
        className={`absolute z-20 ${
          !isDragging &&
          !isResizing &&
          !isRebounding &&
          !(!isExpanded && appState.settings.buoyRoamEnabled)
            ? 'transition-[left] duration-200 ease-out'
            : ''
        }`}
      >
        {!isExpanded ? (
          /* ================= 收起状态：官方 KuroCat 3D/2D 桌宠直接替代浮标 ================= */
          <React.Suspense fallback={<button type="button" onClick={() => changeExpanded(true)} className="rounded-full px-4 py-2 text-sm bg-stone-100 text-stone-900">打开待办</button>}><KuroCatCompanion
            mode="buoy"
            prefs={kuroCatPrefs}
            onChangePrefs={setKuroCatPrefs}
            isDarkGlass={isDarkGlass}
            isFocusRunning={isFocusRunning}
            focusClockText={
              activeFocusTask || isFocusRunning
                ? formatFocusClock(focusRemainingSec)
                : null
            }
            uncompletedCount={uncompletedCountForActiveDate}
            todayCompletedCount={
              appState.tasks.filter(
                (t) =>
                  t.plannedDate === todayStr &&
                  !t.isArchived &&
                  t.status === 'completed'
              ).length
            }
            soundEnabled={appState.settings.soundEnabled}
            onBuoyDragMouseDown={handleDragMouseDown}
            onExpandBuoy={() => {
              clearHoverTimers();
              changeExpanded(true);
            }}
            buoySpeechText={buoySpeechText}
          /></React.Suspense>
        ) : (
          /* ================= 展开状态：纯净还原参考图 1 的浅色半透明大圆角卡片 ================= */
          <div className="relative w-full h-full group/card-wrap">
            {/* 悬停在部件右上角的极简深度专注倒计时浮窗（根据屏幕顶部间距自适应悬浮位置，永不遮挡或裁切） */}
            {(activeFocusTask || isFocusRunning || focusFinished) && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                className={`absolute right-0 z-40 flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#252522]/95 text-[#F4F3EE] backdrop-blur-md border border-white/15 shadow-[0_12px_30px_rgba(0,0,0,0.28)] transition-all duration-200 ${
                  renderPos.y >= 62 ? '-top-11' : 'top-2.5 right-2.5'
                }`}
              >
                {/* 环形进度指示器 */}
                <div className="relative w-4 h-4 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 -rotate-90" viewBox="0 0 20 20">
                    <circle
                      cx="10"
                      cy="10"
                      r="7.5"
                      fill="none"
                      stroke="rgba(255,255,255,0.16)"
                      strokeWidth="2.2"
                    />
                    <circle
                      cx="10"
                      cy="10"
                      r="7.5"
                      fill="none"
                      stroke={focusFinished ? '#34D399' : '#F59E0B'}
                      strokeWidth="2.2"
                      strokeDasharray={2 * Math.PI * 7.5}
                      strokeDashoffset={
                        2 *
                        Math.PI *
                        7.5 *
                        (1 - focusRemainingSec / Math.max(60, focusDurationSec))
                      }
                      strokeLinecap="round"
                    />
                  </svg>
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      focusFinished
                        ? 'bg-emerald-400'
                        : isFocusRunning
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-stone-400'
                    }`}
                  />
                </div>

                {/* 倒计时与当前专注任务标题 */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono-tabular text-[13px] font-semibold tracking-tight text-white">
                    {focusFinished ? '已完成' : formatFocusClock(focusRemainingSec)}
                  </span>
                  <span className="text-white/25">·</span>
                  <span
                    title={`当前专注任务：${activeFocusTask?.title || '自由心流专注'}`}
                    className="max-w-[96px] truncate text-[11.5px] text-stone-200/90 font-medium"
                  >
                    {activeFocusTask?.title || '自由心流'}
                  </span>
                </div>

                {/* 环境音切换按钮 (雨声 / 白噪音 / 咖啡馆) - HTML5 Audio */}
                <div className="relative flex items-center pl-1 border-l border-white/12">
                  <button
                    type="button"
                    onClick={() => setShowAmbientMenu((v) => !v)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      handleCycleAmbientSound();
                    }}
                    title={`专注环境音：${
                      AMBIENT_SOUND_OPTIONS.find(
                        (o) => o.key === (appState.settings.ambientSound ?? 'off')
                      )?.label || '关闭'
                    }（点击展开环境音与音量选择 · 右键快速循环切换）`}
                    className={`px-1.5 py-0.5 rounded-lg text-[10.5px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                      (appState.settings.ambientSound ?? 'off') !== 'off'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : 'text-stone-300 hover:text-white hover:bg-white/12'
                    }`}
                  >
                    {(appState.settings.ambientSound ?? 'off') === 'rain' ? (
                      <CloudRain className="w-3 h-3 shrink-0" />
                    ) : (appState.settings.ambientSound ?? 'off') === 'whitenoise' ? (
                      <Wind className="w-3 h-3 shrink-0" />
                    ) : (appState.settings.ambientSound ?? 'off') === 'cafe' ? (
                      <Coffee className="w-3 h-3 shrink-0" />
                    ) : (appState.settings.ambientSound ?? 'off') === 'forest' ? (
                      <Trees className="w-3 h-3 shrink-0" />
                    ) : (appState.settings.ambientSound ?? 'off') === 'fireplace' ? (
                      <Flame className="w-3 h-3 shrink-0" />
                    ) : (
                      <Headphones className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {AMBIENT_SOUND_OPTIONS.find(
                        (o) => o.key === (appState.settings.ambientSound ?? 'off')
                      )?.shortLabel || '环境音'}
                    </span>
                  </button>

                  {/* 环境音下拉快选与实时音量浮层 */}
                  {showAmbientMenu && (
                    <div
                      onMouseDown={(e) => e.stopPropagation()}
                      className="absolute right-0 top-full mt-2 w-[188px] p-2 rounded-2xl bg-[#252522]/98 text-[#F4F3EE] border border-white/15 shadow-[0_14px_34px_rgba(0,0,0,0.42)] z-50 space-y-2 backdrop-blur-xl"
                    >
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[10.5px] font-semibold text-stone-300">
                          专注环境音 (HTML5 Audio)
                        </span>
                        <button
                          type="button"
                          onClick={handleCycleAmbientSound}
                          className="text-[9.5px] text-amber-300/90 hover:text-amber-200 underline underline-offset-2"
                        >
                          循环切换
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1">
                        {AMBIENT_SOUND_OPTIONS.map((opt) => {
                          const isCurrent =
                            (appState.settings.ambientSound ?? 'off') === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => {
                                updateSettings({ ambientSound: opt.key });
                                if (opt.key !== 'off' && !isFocusRunning && !focusFinished) {
                                  setIsFocusRunning(true);
                                }
                              }}
                              className={`px-2 py-1 rounded-lg text-[11px] text-left flex items-center justify-between transition-colors ${
                                isCurrent
                                  ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/35 font-semibold'
                                  : 'bg-white/[0.06] hover:bg-white/[0.12] text-stone-300'
                              }`}
                            >
                              <span>{opt.key === 'off' ? '关闭' : opt.shortLabel}</span>
                              {isCurrent && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* 浮窗内同步音量控制滑块 */}
                      <div className="pt-1 border-t border-white/10 space-y-1 px-0.5">
                        <div className="flex items-center justify-between text-[10px] text-stone-400">
                          <span>环境音音量</span>
                          <span className="font-mono-tabular text-stone-200">
                            {Math.round((appState.settings.ambientVolume ?? 0.55) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          aria-label="专注环境音音量"
                          value={appState.settings.ambientVolume ?? 0.55}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateSettings({ ambientVolume: val });
                            setAmbientAudioVolume(val);
                          }}
                          className="qd-slider w-full"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* 专注控制按钮：沉浸全屏 · 暂停/继续 · 标记完成 · 重置 · 关闭 */}
                <div className="flex items-center gap-0.5 pl-1 border-l border-white/12">
                  <button
                    type="button"
                    onClick={() => setIsFocusStudioOpen(true)}
                    title="进入 Zen Focus Studio 沉浸专注空间 (Alt+F)"
                    className="p-1 rounded-lg text-emerald-300 hover:text-emerald-200 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3 h-3" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (focusFinished || focusRemainingSec === 0) {
                        setFocusRemainingSec(focusDurationSec);
                        setFocusFinished(false);
                        setIsFocusRunning(true);
                      } else {
                        setIsFocusRunning((v) => !v);
                      }
                    }}
                    title={isFocusRunning ? '暂停专注倒计时' : '继续专注倒计时'}
                    className="p-1 rounded-lg text-stone-300 hover:text-white hover:bg-white/12 transition-colors"
                  >
                    {isFocusRunning ? (
                      <Pause className="w-3 h-3" />
                    ) : (
                      <Play className="w-3 h-3" />
                    )}
                  </button>

                  {activeFocusTask && activeFocusTask.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => {
                        handleToggleComplete(activeFocusTask.id);
                        setIsFocusRunning(false);
                        setFocusTaskId(null);
                        setShowAmbientMenu(false);
                        showToast(`已完成专注任务「${activeFocusTask.title.slice(0, 12)}」`);
                      }}
                      title="直接完成该任务并结束专注"
                      className="p-1 rounded-lg text-emerald-300 hover:text-emerald-200 hover:bg-emerald-500/20 transition-colors"
                    >
                      <Check className="w-3 h-3 stroke-[2.6]" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setFocusRemainingSec(focusDurationSec);
                      setFocusFinished(false);
                      setIsFocusRunning(true);
                    }}
                    title={`重置为 ${Math.round(focusDurationSec / 60)}:00`}
                    className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-white/12 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsFocusRunning(false);
                      setFocusTaskId(null);
                      setFocusFinished(false);
                      setShowAmbientMenu(false);
                    }}
                    title="关闭专注浮窗"
                    className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-white/12 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            <div
              onMouseDown={handleDragMouseDown}
              style={{
                borderRadius: `calc(${appState.settings.cardBorderRadius ?? 28}px * var(--qd-squircle-scale, 1))`,
                textShadow: cardTextShadow,
              }}
              className={`qd-squircle widget-drag-surface group/card relative w-full h-full ${
                hasToggledExpand ? 'widget-expand-enter' : ''
              } flex flex-col overflow-hidden ${
                isDarkGlass
                  ? isDragging
                    ? 'widget-drag-active border border-white/35 shadow-[0_28px_64px_-8px_rgba(0,0,0,0.52)] text-stone-100 ring-2 ring-white/40'
                    : isRebounding
                    ? 'widget-drag-rebound border border-white/25 shadow-[0_16px_40px_rgba(0,0,0,0.40)] text-stone-100'
                    : 'border border-white/18 shadow-[0_12px_32px_rgba(0,0,0,0.30)] text-stone-100'
                  : isDragging
                  ? 'widget-drag-active border border-white shadow-[0_28px_64px_-8px_rgba(0,0,0,0.30),0_12px_26px_-6px_rgba(0,0,0,0.18)] text-[#242320]'
                  : isRebounding
                  ? 'widget-drag-rebound border border-white/95 shadow-[0_14px_34px_rgba(24,24,22,0.14)] text-[#242320]'
                  : 'border border-stone-200/90 shadow-[0_8px_24px_rgba(24,24,22,0.09)] text-[#242320]'
              }`}
            >
            {/* 独立可定制窗口背景层（支持纯色 / 渐变 / 图片 / 黑白磨砂，确保各种底色下文字依然锐利易读） */}
            {renderWindowBackdropLayers(
              `calc(${appState.settings.cardBorderRadius ?? 28}px * var(--qd-squircle-scale, 1))`,
              false
            )}
            {/* 顶部可拖动把手条与标题区域（任意位置按住均可拖动 · 双击收起为浮标） */}
            <div
              onDoubleClick={() => changeExpanded(false)}
              title="按住卡片任意位置即可拖动（靠近边缘 40px 自动吸附） · 双击顶部收起为浮标"
              className="group/header px-5 pt-2.5 pb-1.5 cursor-grab active:cursor-grabbing select-none space-y-2"
            >
              {/* 顶部居中拖拽指示短横条，明确提示可拖拽区域 */}
              <div className="flex items-center justify-center -mt-0.5 mb-0.5 pointer-events-none">
                <div
                  className={`w-9 h-1 rounded-full transition-all ${
                    isDarkGlass
                      ? 'bg-white/20 group-hover/header:bg-white/40'
                      : 'bg-black/15 group-hover/header:bg-black/30'
                  }`}
                />
              </div>

              {/* 顶部时钟与日期栏（或无时钟精简顶栏） + 右侧操作按钮（auto-theme · 总结 · 设置 · 锁定） */}
              <div className="flex items-start justify-between gap-2">
                {appState.settings.showClock ? (
                  <button
                    type="button"
                    onClick={() => setShowHeaderMiniStrip((v) => !v)}
                    title="点击展开/收起 5 日迷你日历切换"
                    className="text-left focus:outline-none group/clk shrink-0"
                  >
                    <div
                      style={{
                        fontSize: `${appState.settings.clockFontSize ?? 32}px`,
                        color: effectiveClockColor,
                        fontFamily:
                          appState.settings.clockFontFamily === 'Inter'
                            ? 'var(--font-sans)'
                            : appState.settings.clockFontFamily === 'Serif'
                            ? 'Georgia, Cambria, "Times New Roman", Times, serif'
                            : 'var(--font-mono)',
                      }}
                      className={`font-light tracking-tight leading-none font-mono-tabular ${
                        isDarkGlass ? 'text-white' : 'text-[#141413] font-normal'
                      }`}
                    >
                      {clockTimeStr}
                    </div>
                    <div
                      style={{
                        fontSize: `${appState.settings.dateFontSize ?? 12}px`,
                        color: effectiveClockColor,
                      }}
                      className={`mt-1 font-medium transition-colors ${
                        isDarkGlass
                          ? 'text-stone-300 group-hover/clk:text-white'
                          : 'text-[#44423E] group-hover/clk:text-[#141413]'
                      }`}
                    >
                      {formatCustomSubDateStr(activeDate)}
                    </div>
                  </button>
                ) : (
                  <div
                    className={`text-[12px] font-medium flex items-center gap-1.5 pt-1 ${
                      isDarkGlass ? 'text-stone-300' : 'text-[#44423E]'
                    }`}
                  >
                    <span>{formatCustomSubDateStr(activeDate)}</span>
                  </div>
                )}

                {/* 极简右上角操作区：去除与底部 Dock 重复的按钮，仅保留 3 个安静图标 + 运行中的专注倒计时 */}
                <div className="flex items-center gap-0.5 pt-0.5 shrink-0 whitespace-nowrap">
                  {isFocusRunning && (
                    <button
                      type="button"
                      onClick={() => setIsFocusStudioOpen(true)}
                      title="专注倒计时进行中 · 点击进入专注空间 (Alt+F)"
                      className={`mr-1 px-2 py-1 rounded-lg text-[12px] font-mono-tabular font-semibold inline-flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95 ${
                        isDarkGlass
                          ? 'bg-[#14B8A6] text-stone-950 hover:bg-[#2DD4BF]'
                          : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                      }`}
                    >
                      <Timer className="w-3 h-3 shrink-0" />
                      <span>{formatFocusClock(focusRemainingSec)}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={isDarkGlass ? '切换至日间模式' : '切换至夜间模式'}
                    onClick={() => {
                      const mode = appState.settings.windowBgMode ?? 'default';
                      if (mode !== 'default') {
                        const nextTone = isDarkGlass ? 'dark' : 'light';
                        updateSettings({
                          windowTextTone: nextTone,
                          themeStyle: nextTone === 'light' ? 'dark-glass' : 'light-glass',
                          autoTheme: false,
                        });
                        showToast(
                          nextTone === 'dark'
                            ? '已切换为深色文字高对比显示'
                            : '已切换为浅色文字高对比显示'
                        );
                        return;
                      }
                      const nextTheme = isDarkGlass ? 'light-glass' : 'dark-glass';
                      updateSettings({
                        themeStyle: nextTheme,
                        autoTheme: false,
                      });
                      showToast(
                        nextTheme === 'light-glass'
                          ? '已切换为日间浅色毛玻璃外观'
                          : '已切换为夜间深色毛玻璃外观'
                      );
                    }}
                    title={
                      (appState.settings.windowBgMode ?? 'default') !== 'default'
                        ? isDarkGlass
                          ? '切换为深色文字对比'
                          : '切换为浅色文字对比'
                        : isDarkGlass
                        ? '切换为日间浅色模式'
                        : '切换为夜间深色模式'
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 active:scale-95 ${
                      isDarkGlass
                        ? 'text-stone-400 hover:text-white hover:bg-white/10'
                        : 'text-stone-500 hover:text-stone-950 hover:bg-black/[0.06]'
                    }`}
                  >
                    {isDarkGlass ? (
                      <Moon className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    aria-label="外观与偏好设置"
                    onClick={() => {
                      if (showSettingsModal) {
                        setShowSettingsModal(false);
                      } else {
                        openSettingsAtTab('appearance');
                      }
                    }}
                    title="外观、分类与偏好设置"
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 active:scale-95 ${
                      showSettingsModal
                        ? isDarkGlass
                          ? 'bg-white/16 text-white'
                          : 'bg-stone-900 text-white'
                        : isDarkGlass
                        ? 'text-stone-400 hover:text-white hover:bg-white/10'
                        : 'text-stone-500 hover:text-stone-950 hover:bg-black/[0.06]'
                    }`}
                  >
                    <Sliders className="w-3.5 h-3.5 shrink-0" />
                  </button>

                  <button
                    type="button"
                    aria-label={appState.settings.pinned ? '取消窗口锁定' : '锁定窗口常驻展开'}
                    onClick={() =>
                      updateSettings({ pinned: !appState.settings.pinned })
                    }
                    title={
                      appState.settings.pinned
                        ? '已锁定常驻展开 · 点击切换为移开自动收起'
                        : '移开自动收起 · 点击锁定常驻展开'
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer shrink-0 ${
                      appState.settings.pinned
                        ? isDarkGlass
                          ? 'text-white hover:bg-white/10'
                          : 'text-[#141413] hover:bg-black/[0.06]'
                        : isDarkGlass
                        ? 'text-stone-400 hover:text-stone-100 hover:bg-white/10'
                        : 'text-stone-400 hover:text-[#141413] hover:bg-black/[0.06]'
                    }`}
                  >
                    <span className="relative flex items-center justify-center w-[14px] h-[14px] rounded-full border-[1.5px] border-current">
                      <span
                        className={`w-[4.5px] h-[4.5px] rounded-full transition-transform ${
                          appState.settings.pinned
                            ? 'bg-current scale-100'
                            : 'bg-transparent scale-0'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              </div>

              {/* 紧贴顶部时钟下方：极简日程进度与分类筛选条 */}
              <div className={`pb-1.5 border-b ${isDarkGlass ? 'border-white/10' : 'border-black/10'}`}>
                <CalendarSummaryCard
                  activeDateStr={activeDate}
                  todayStr={todayStr}
                  tasksForActiveDate={tasksForActiveDate}
                  allTasks={appState.tasks}
                  categories={appState.categories}
                  selectedCategoryFilter={selectedCategoryFilter}
                  onSelectCategoryFilter={(catId) => setSelectedCategoryFilter(catId)}
                  availableTags={tagCloudForActiveDate}
                  selectedTagFilter={selectedTagFilter}
                  onSelectTagFilter={(tag) => setSelectedTagFilter(tag)}
                  isDarkGlass={isDarkGlass}
                  onSelectDate={(dStr) => setActiveDate(dStr)}
                  showMiniStrip={showHeaderMiniStrip}
                  onToggleMiniStrip={() => setShowHeaderMiniStrip((v) => !v)}
                  calendarEventsByDate={calendarEventsByDate}
                  upcomingCalendarEvents={upcomingCalendarEvents}
                  isGoogleConnected={Boolean(googleUser && hasCalendarToken)}
                  googleUserEmail={googleUser?.email || googleUser?.displayName || null}
                  isSigningInGoogle={isSigningInGoogle}
                  isLoadingCalendar={isLoadingCalendar}
                  needsCalendarAuth={needsCalendarAuth}
                  calendarError={calendarError}
                  holidayRegion={holidayRegion}
                  onChangeHolidayRegion={handleChangeHolidayRegion}
                  onConnectGoogleCalendar={handleGoogleLogin}
                  onRefreshGoogleCalendar={() => void loadGoogleCalendarData()}
                  onOpenCalendarView={() => setIsCalendarViewOpen(true)}
                  isSearchOpen={
                    isSearchBarOpen ||
                    isSearchFocused ||
                    searchQuery.trim().length > 0
                  }
                  onToggleSearch={() => {
                    const nextOpen = !(
                      isSearchBarOpen || searchQuery.trim().length > 0
                    );
                    setIsSearchBarOpen(nextOpen);
                    if (nextOpen) {
                      window.setTimeout(() => {
                        searchInputRef.current?.focus();
                      }, 20);
                    } else {
                      setSearchQuery('');
                    }
                  }}
                  isBatchMode={isBatchMode}
                  selectedCount={selectedTaskIds.length}
                  visibleCount={visibleTasks.length}
                  allVisibleSelected={allVisibleSelected}
                  onToggleBatchMode={() => setIsBatchMode(true)}
                  onToggleSelectAllVisible={handleToggleSelectAllVisible}
                />
              </div>

              {/* 状态分段控制条（单层结构，支持直接将任务拖拽移入对应状态） */}
              <div className="pt-0.5">
                <div
                  className={`grid grid-cols-4 gap-0.5 p-0.5 rounded-xl ${
                    isDarkGlass ? 'bg-white/[0.06]' : 'bg-black/[0.045]'
                  }`}
                >
                  {(['todo', 'pending', 'completed', 'cancelled'] as TaskStatus[]).map(
                    (statusKey) => {
                      const isActive = activeTab === statusKey;
                      const isHoveredDrop = dragOverTabStatus === statusKey;
                      const count = statusCounts[statusKey];
                      return (
                        <motion.button
                          key={statusKey}
                          type="button"
                          onClick={() => setActiveTab(statusKey)}
                          onDragOver={(e) => handleTabDragOver(e, statusKey)}
                          onDragLeave={(e) => handleTabDragLeave(e, statusKey)}
                          onDrop={(e) => handleTabDrop(e, statusKey)}
                          animate={{
                            scale: isHoveredDrop ? 1.04 : 1,
                          }}
                          transition={FLUID_SPRING_SNAPPY}
                          title={
                            draggedTaskId
                              ? `释放将任务移入「${STATUS_LABELS[statusKey]}」`
                              : `查看 ${STATUS_LABELS[statusKey]} 列表`
                          }
                          className={`relative px-2 py-1 rounded-[9px] text-[12px] transition-colors duration-150 flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                            isHoveredDrop
                              ? isDarkGlass
                                ? 'bg-[#14B8A6]/25 text-[#5EEAD4] font-semibold ring-1 ring-[#2DD4BF] z-10'
                                : 'bg-[#0F766E]/12 text-[#0F766E] font-semibold ring-1 ring-[#0F766E] z-10'
                              : draggedTaskId
                              ? isDarkGlass
                                ? 'border border-dashed border-white/25 text-stone-200 hover:bg-white/10 cursor-copy'
                                : 'border border-dashed border-stone-400/60 text-stone-700 hover:bg-stone-100 cursor-copy'
                              : isActive
                              ? isDarkGlass
                                ? 'text-white font-semibold'
                                : 'text-[#141413] font-semibold'
                              : isDarkGlass
                              ? 'text-stone-400 hover:text-stone-100 font-medium'
                              : 'text-stone-500 hover:text-stone-900 font-medium'
                          }`}
                        >
                          {isActive && !draggedTaskId && !isHoveredDrop && (
                            <motion.span
                              layoutId="status-tab-active-bg"
                              transition={FLUID_SPRING_SNAPPY}
                              aria-hidden="true"
                              className={`absolute inset-0 rounded-[9px] ${
                                isDarkGlass
                                  ? 'bg-white/16'
                                  : 'bg-white shadow-2xs'
                              }`}
                            />
                          )}
                          {isHoveredDrop ? (
                            <span className={`relative z-10 flex items-center gap-0.5 ${isDarkGlass ? 'text-[#5EEAD4]' : 'text-[#0F766E]'}`}>
                              <ArrowDownToLine className="w-3 h-3 shrink-0" />
                              <span>移入</span>
                            </span>
                          ) : (
                            <span className="relative z-10 flex items-center justify-center gap-1 min-w-0">
                              <span className="truncate">{STATUS_LABELS[statusKey]}</span>
                              {count > 0 && (
                                <span
                                  className={`text-[12px] font-mono-tabular ${
                                    isActive
                                      ? isDarkGlass
                                        ? 'text-stone-200'
                                        : 'text-stone-600'
                                      : isDarkGlass
                                      ? 'text-stone-400'
                                      : 'text-stone-400'
                                  }`}
                                >
                                  {count}
                                </span>
                              )}
                            </span>
                          )}
                        </motion.button>
                      );
                    }
                  )}
                </div>
              </div>
            </div>

            {/* 按需显示的通知条 / 搜索框 / 批量操作栏（默认无占位，保持列表顶部干净利落） */}
            <div className="px-5 space-y-1.5">
              <DayQueuePanel tasks={appState.tasks} today={todayStr} activeDate={activeDate} dark={isDarkGlass} onToday={() => setActiveDate(todayStr)} onOpenTask={openTaskFromQueue} />


              {/* 状态栏：顺延通知条（自动在状态栏显示「已顺延」通知，并提供撤销入口） */}
              {postponeNotice && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-[12px] ${
                    isDarkGlass
                      ? 'bg-[#262B35] border-white/12 text-stone-200'
                      : 'bg-stone-100 border-stone-200/90 text-stone-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`font-semibold ${isDarkGlass ? 'text-stone-100' : 'text-stone-900'}`}>已顺延</span>
                    <span className="opacity-40">·</span>
                    <span className="truncate">
                      已将 <span className="font-mono-tabular font-semibold">{postponeNotice.count}</span> 项未完成任务顺延至后一天
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {postponedBackup && (
                      <button
                        type="button"
                        onClick={handleUndoPostpone}
                        className={`px-2 py-0.5 rounded-md text-[12px] font-medium transition-colors cursor-pointer ${
                          isDarkGlass
                            ? 'bg-white/12 hover:bg-white/20 text-stone-100'
                            : 'bg-white hover:bg-stone-200/70 text-stone-800 border border-stone-200'
                        }`}
                      >
                        撤销
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPostponeNotice(null)}
                      title="关闭通知"
                      className={`p-0.5 rounded cursor-pointer ${isDarkGlass ? 'text-stone-400 hover:text-white' : 'text-stone-500 hover:text-stone-900'}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* 按需展开的极简搜索框 (支持 Pin Search 固定搜索，切换 To-do/Completed 标签保持状态) */}
              {(isSearchPinned ||
                isSearchBarOpen ||
                isSearchFocused ||
                searchQuery.trim().length > 0) && (
                <div
                  onMouseDown={(e) => e.stopPropagation()}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border transition-all duration-150 ${
                    isDarkGlass
                      ? 'bg-[#262B35] border-white/14 text-stone-100'
                      : 'bg-white border-stone-300/90 text-[#2C2C29]'
                  }`}
                >
                  <Search className={`w-3.5 h-3.5 shrink-0 ${isDarkGlass ? 'text-stone-400' : 'text-stone-500'}`} />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onFocus={() => setIsSearchFocused(true)}
                    onBlur={() => setIsSearchFocused(false)}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      selectedCategoryFilter === 'all'
                        ? `在「${STATUS_LABELS[activeTab]}」中搜索任务...`
                        : `在「${
                            appState.categories.find(
                              (c) => c.id === selectedCategoryFilter
                            )?.name || '当前分类'
                          }」中搜索...`
                    }
                    aria-label="搜索任务标题"
                    className={`flex-1 min-w-0 bg-transparent text-[14px] focus:outline-none ${
                      isDarkGlass
                        ? 'text-stone-100 placeholder:text-stone-400'
                        : 'text-[#2C2C29] placeholder:text-[#8E8D87]'
                    }`}
                  />

                  {/* 当前分类范围快选器 */}
                  <select
                    aria-label="按分类过滤"
                    value={selectedCategoryFilter}
                    onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                    title="选择要在其中过滤搜索的分类范围"
                    className={`px-1.5 py-0.5 rounded-md text-[12px] font-medium focus:outline-none cursor-pointer shrink-0 ${
                      isDarkGlass
                        ? 'bg-white/10 hover:bg-white/15 text-stone-200 border border-white/10'
                        : 'bg-black/[0.045] hover:bg-black/[0.07] text-[#575652]'
                    }`}
                  >
                    <option value="all" className={isDarkGlass ? 'bg-stone-900 text-stone-100' : ''}>全部分类</option>
                    {appState.categories.map((cat) => (
                      <option key={cat.id} value={cat.id} className={isDarkGlass ? 'bg-stone-900 text-stone-100' : ''}>
                        {cat.name}
                      </option>
                    ))}
                  </select>

                  {/* 固定搜索 (Pin Search) 切换按钮 */}
                  <button
                    type="button"
                    onClick={() => {
                      const next = !isSearchPinned;
                      setIsSearchPinned(next);
                      updateSettings({ pinSearch: next });
                      showToast(
                        next
                          ? '已开启固定搜索：切换标签页时保持搜索框与关键词'
                          : '已取消固定搜索'
                      );
                    }}
                    title={
                      isSearchPinned
                        ? '固定搜索：已开启（跨标签页切换时保持搜索框与关键词）· 点击取消固定'
                        : '点击固定搜索 (Pin Search)：切换 To-do / Pending / Completed 标签时保持搜索状态'
                    }
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[12px] transition-all shrink-0 cursor-pointer ${
                      isDarkGlass
                        ? isSearchPinned
                          ? 'bg-white/20 text-white border border-white/25 font-medium'
                          : 'text-stone-400 hover:text-stone-200 hover:bg-white/10'
                        : isSearchPinned
                        ? 'bg-stone-200/90 text-stone-900 border border-stone-300 font-medium'
                        : 'text-stone-400 hover:text-stone-700 hover:bg-black/5'
                    }`}
                  >
                    <Pin
                      className={`w-3 h-3 ${
                        isSearchPinned ? 'rotate-45' : ''
                      }`}
                    />
                    <span className="text-[12px] hidden sm:inline">
                      {isSearchPinned ? '已固定' : '固定'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategoryFilter('all');
                      if (!isSearchPinned) {
                        setIsSearchBarOpen(false);
                      }
                    }}
                    title={isSearchPinned ? '清空搜索词' : '关闭搜索框 (Esc)'}
                    className={`p-0.5 rounded-md transition-colors shrink-0 cursor-pointer ${
                      isDarkGlass
                        ? 'text-stone-400 hover:text-stone-100 hover:bg-white/10'
                        : 'text-stone-400 hover:text-stone-700 hover:bg-black/5'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* 当搜索词存在时，呈现当前跨标签搜索结果提示 */}
              {searchQuery.trim().length > 0 && (
                <div className={`flex items-center justify-between px-2.5 py-1 rounded-lg text-[12px] ${
                  isDarkGlass
                    ? 'bg-white/10 border border-white/12 text-stone-200'
                    : 'bg-stone-100 border border-stone-200 text-stone-700'
                }`}>
                  <span className="truncate">
                    正在「{STATUS_LABELS[activeTab]}」中筛选 “
                    <strong className={isDarkGlass ? 'text-white font-semibold' : 'text-stone-900 font-semibold'}>{searchQuery}</strong>” · 找到{' '}
                    <span className="font-mono-tabular font-semibold">{visibleTasks.length}</span> 项
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className={`shrink-0 ml-2 underline underline-offset-2 cursor-pointer ${isDarkGlass ? 'text-stone-300 hover:text-white' : 'text-stone-500 hover:text-stone-900'}`}
                  >
                    清空关键词
                  </button>
                </div>
              )}

              {/* 当前跨分类标签筛选提示条 */}
              {selectedTagFilter && (
                <div
                  className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg text-[12px] border ${
                    isDarkGlass
                      ? 'bg-[#262B35] border-white/14 text-stone-200'
                      : 'bg-stone-100 border-stone-200 text-stone-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                    <Tag className={`w-3.5 h-3.5 shrink-0 ${isDarkGlass ? 'text-[#2DD4BF]' : 'text-[#0F766E]'}`} />
                    <span className="truncate">
                      按标签{' '}
                      <strong className="font-semibold">#{selectedTagFilter}</strong>{' '}
                      {selectedCategoryFilter === 'all' ? '跨分类检索' : '筛选'} · 找到{' '}
                      <span className="font-mono-tabular font-semibold">{visibleTasks.length}</span> 项
                    </span>
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {selectedCategoryFilter !== 'all' && (
                      <button
                        type="button"
                        onClick={() => setSelectedCategoryFilter('all')}
                        className="underline underline-offset-2 hover:opacity-80 font-medium cursor-pointer"
                      >
                        查全部分类
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedTagFilter(null)}
                      className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:opacity-80 cursor-pointer"
                    >
                      <span>清除标签</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 批量操作工具条（开启批量模式或选中任务时浮现） */}
              {isBatchMode && visibleTasks.length > 0 && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-1 px-2 py-1.5 rounded-xl border text-[12px] ${
                    isDarkGlass
                      ? 'bg-[#262B35] border-white/14 text-stone-100 dark-native-inputs'
                      : 'bg-white border-stone-200/90 text-stone-800'
                  }`}
                >
                  <div className="flex items-center gap-1 flex-wrap">
                    {activeTab !== 'completed' && (
                      <button
                        type="button"
                        disabled={selectedTaskIds.length === 0}
                        onClick={handleBatchComplete}
                        className={`px-2 py-0.5 rounded-lg font-medium disabled:opacity-35 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                          isDarkGlass
                            ? 'bg-[#14B8A6] text-stone-950 hover:bg-[#2DD4BF]'
                            : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[2.5]" />
                        <span>完成</span>
                      </button>
                    )}

                    {activeTab !== 'completed' && (
                      <button
                        type="button"
                        disabled={selectedTaskIds.length === 0}
                        onClick={handleBatchPostpone}
                        title="将选中的未完成任务计划日期统一向后顺延一天 (+1 天)"
                        className={`px-2 py-0.5 rounded-lg font-medium disabled:opacity-35 transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 border cursor-pointer ${
                          isDarkGlass
                            ? 'bg-white/[0.08] text-stone-200 hover:bg-white/[0.15] border-white/14'
                            : 'bg-stone-100 text-stone-700 hover:bg-stone-200/80 border-stone-200'
                        }`}
                      >
                        <CalendarClock className="w-3 h-3 opacity-75" />
                        <span>一键顺延</span>
                      </button>
                    )}

                    <select
                      aria-label="批量移动分类"
                      disabled={selectedTaskIds.length === 0}
                      value=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handleBatchMoveCategory(e.target.value);
                        }
                      }}
                      className={`px-1.5 py-0.5 rounded-lg font-medium disabled:opacity-35 focus:outline-none cursor-pointer ${
                        isDarkGlass
                          ? 'bg-white/[0.08] hover:bg-white/[0.15] text-stone-100 border border-white/12'
                          : 'bg-stone-100 hover:bg-stone-200/80 text-stone-700 border border-stone-200'
                      }`}
                    >
                      <option value="" disabled>
                        移至分类...
                      </option>
                      {appState.categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={selectedTaskIds.length === 0}
                      onClick={handleBatchDelete}
                      className={`px-2 py-0.5 rounded-lg font-medium disabled:opacity-35 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isDarkGlass
                          ? 'text-rose-300 bg-rose-500/15 hover:bg-rose-500/25'
                          : 'text-red-700 bg-red-50 hover:bg-red-100'
                      }`}
                    >
                      删除
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsBatchMode(false);
                      setSelectedTaskIds([]);
                    }}
                    className={`px-1.5 py-0.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isDarkGlass
                        ? 'text-stone-300 hover:text-white hover:bg-white/15'
                        : 'text-stone-500 hover:text-stone-800 hover:bg-stone-200/60'
                    }`}
                  >
                    退出
                  </button>
                </div>
              )}
            </div>

            {/* 中间任务列表区：支持 Bas Ording 风格边界橡皮筋回弹 */}
            <div
              ref={taskListScrollRef}
              className={`px-5 py-1.5 overflow-y-auto overscroll-y-contain ${
                isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
              } ${
                cardHeight || isVerticalResizing
                  ? 'flex-1 min-h-[110px]'
                  : 'max-h-[310px] min-h-[158px]'
              }`}
            >
              <div ref={taskListContentRef} className="space-y-3">
              {/* 「拖延破冰器」：自动识别反复顺延 3+ 次或长期滞留的任务，给出温柔三选一破冰方案 */}
              {activeTab === 'todo' && (
                <ProcrastinationBusterCard
                  tasks={appState.tasks}
                  todayStr={todayStr}
                  isDarkGlass={isDarkGlass}
                  aiDecomposingTaskId={aiDecomposingTaskId}
                  onShrinkToTwoMin={handleShrinkToTwoMin}
                  onAiDecompose={(task) => void handleAiDecomposeTask(task)}
                  onGuiltFreeRelease={handleGuiltFreeRelease}
                />
              )}

              {/* 已完成列表中的专属归档存储信息条与快捷展开/隐藏（深浅色主题均保持高对比度清晰可读） */}
              {activeTab === 'completed' && totalArchivedCount > 0 && (
                <div>
                  {!appState.settings.showArchivedTasks ? (
                    <div
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-[12px] font-medium ${
                        isDarkGlass
                          ? 'bg-[#262B35] border-white/14 text-stone-200'
                          : 'bg-stone-100 border-stone-200 text-stone-800'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Archive
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                          }`}
                        />
                        <span className="truncate">
                          已自动归档 <span className="font-mono-tabular font-semibold">{totalArchivedCount}</span> 项完成超 7 天的任务
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          updateSettings({ showArchivedTasks: true });
                          showToast('已展开显示所有已归档任务');
                        }}
                        className={`px-2 py-0.5 rounded-md font-medium text-[12px] border transition-colors shrink-0 cursor-pointer ${
                          isDarkGlass
                            ? 'bg-white/12 hover:bg-white/20 text-stone-100 border-white/15'
                            : 'bg-white hover:bg-stone-50 text-[#141413] border-stone-300'
                        }`}
                      >
                        显示已归档
                      </button>
                    </div>
                  ) : (
                    <div
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-xl border text-[12px] font-medium ${
                        isDarkGlass
                          ? 'bg-[#262B35] border-white/14 text-stone-200'
                          : 'bg-stone-100 border-stone-200 text-stone-800'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Archive
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                          }`}
                        />
                        <span className="truncate">
                          正在显示已归档任务（共 <span className="font-mono-tabular font-semibold">{totalArchivedCount}</span> 项）
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          updateSettings({ showArchivedTasks: false });
                          showToast('已隐藏归档任务，保持界面清爽');
                        }}
                        className={`px-2 py-0.5 rounded-md font-medium text-[12px] border transition-colors shrink-0 cursor-pointer ${
                          isDarkGlass
                            ? 'bg-white/12 hover:bg-white/20 text-stone-100 border-white/15'
                            : 'bg-white hover:bg-stone-50 text-[#141413] border-stone-300'
                        }`}
                      >
                        隐藏归档
                      </button>
                    </div>
                  )}
                </div>
              )}
              {visibleTasks.length === 0 ? (
                <div className="py-8 text-center space-y-2.5">
                  {isFilteringActive ? (
                    <>
                      <p
                        className={`text-[14px] font-medium ${
                          isDarkGlass ? 'text-stone-200' : 'text-[#22211E]'
                        }`}
                      >
                        未找到匹配
                        {searchQuery.trim() ? `「${searchQuery.trim()}」` : ''}
                        {selectedTagFilter ? ` #${selectedTagFilter}` : ''}
                        {selectedCategoryFilter !== 'all'
                          ? `（${
                              appState.categories.find(
                                (c) => c.id === selectedCategoryFilter
                              )?.name || '当前分类'
                            }）`
                          : ''}
                        的任务
                      </p>
                      <div className="flex items-center justify-center gap-2 flex-wrap">
                        {selectedTagFilter && selectedCategoryFilter !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setSelectedCategoryFilter('all')}
                            className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                              isDarkGlass
                                ? 'bg-[#14B8A6] hover:bg-[#2DD4BF] text-stone-950'
                                : 'bg-[#0F766E] hover:bg-[#115E59] text-white'
                            }`}
                          >
                            <Tag className="w-3 h-3" />
                            <span>跨全部分类查看 #{selectedTagFilter}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedCategoryFilter('all');
                            setSelectedTagFilter(null);
                          }}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                            isDarkGlass
                              ? 'bg-white/12 hover:bg-white/20 text-stone-100'
                              : 'bg-stone-200/80 hover:bg-stone-300/80 text-[#141413]'
                          }`}
                        >
                          <X className="w-3 h-3" />
                          <span>清空筛选</span>
                        </button>
                      </div>
                    </>
                  ) : activeTab === 'todo' && statusCounts.completed > 0 ? (
                    <>
                      <p
                        className={`text-[14px] font-medium ${
                          isDarkGlass ? 'text-stone-200' : 'text-[#22211E]'
                        }`}
                      >
                        今日待办已全部理清（已完成{' '}
                        <span className="font-mono-tabular">{statusCounts.completed}</span> 项）
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsReviewOpen(true)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                          isDarkGlass
                            ? 'bg-white/12 hover:bg-white/20 text-stone-100'
                            : 'bg-stone-200/75 hover:bg-stone-300/80 text-[#181816]'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5 opacity-75" />
                        <span>开启晚间总结与明日计划</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <p
                        className={`text-[14px] font-medium ${
                          isDarkGlass ? 'text-stone-300' : 'text-[#33322E]'
                        }`}
                      >
                        暂无 {STATUS_LABELS[activeTab]} 事项
                      </p>
                      {activeTab !== 'todo' && statusCounts.todo > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('todo')}
                          className={`text-[12px] font-medium underline underline-offset-2 cursor-pointer ${
                            isDarkGlass
                              ? 'text-stone-200 hover:text-white'
                              : 'text-[#22211E] hover:text-black'
                          }`}
                        >
                          查看 <span className="font-mono-tabular">{statusCounts.todo}</span> 项 To-do
                        </button>
                      )}
                    </>
                  )}
                </div>
              ) : (
                <LayoutGroup id="tasks-dnd-board">
                  {(() => {
                    let visualTaskIdx = 0;
                    let freshTaskIdx = 0;
                    const renderNow = Date.now();
                    return appState.categories
                      .slice()
                      .sort((a, b) => a.order - b.order)
                      .map((category, catIdx) => {
                      // 根据智能排序开关或手动次序对同分类任务排序
                      const catTasks = sortTasksList(
                        visibleTasks.filter((t) => t.categoryId === category.id),
                        appState.settings.autoSort
                      );
                      const isDraggingOverThisCat = dragOverCategoryId === category.id;
                      const isTargetOfCurrentDrag =
                        draggedTaskId !== null &&
                        appState.tasks.find((t) => t.id === draggedTaskId)?.categoryId !== category.id;

                      if (catTasks.length === 0) {
                        // 若用户正在拖拽任务且不是分类/标签过滤模式，显示空分类作为拖拽放置目标
                        if (!draggedTaskId || selectedCategoryFilter !== 'all' || selectedTagFilter !== null) return null;
                      }

                      const priorityCountInCat = catTasks.filter((t) => t.isPriority).length;
                      const showCatTasks =
                        !category.collapsed || normalizedSearchQuery.length > 0;

                      return (
                        <motion.div
                          key={category.id}
                          layout="position"
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            opacity: {
                              duration: 0.2,
                              delay: hasInitialListMountedRef.current ? 0 : Math.min(catIdx, 5) * 0.035,
                            },
                            y: {
                              ...FLUID_SPRING_LIST,
                              delay: hasInitialListMountedRef.current ? 0 : Math.min(catIdx, 5) * 0.035,
                            },
                            layout: FLUID_SPRING_LIST,
                          }}
                          className="space-y-1"
                        >
                          {/* 分类标题行：去框轻排版，视觉重心聚焦任务本身 */}
                          <motion.div
                            onDragOver={(e) => handleCategoryDragOver(e, category.id)}
                            onDragLeave={(e) => handleCategoryDragLeave(e, category.id)}
                            onDrop={(e) => handleCategoryDrop(e, category)}
                            animate={{
                              scale: isDraggingOverThisCat ? 1.015 : 1,
                            }}
                            transition={FLUID_SPRING_SNAPPY}
                            className={`relative w-full flex items-center justify-between px-1.5 py-1 rounded-lg transition-colors duration-150 group/cat ${
                              isDraggingOverThisCat
                                ? isDarkGlass
                                  ? 'bg-white/18 ring-1 ring-white/50 z-10'
                                  : 'bg-amber-100/95 ring-1 ring-amber-500 z-10'
                                : draggedTaskId && isTargetOfCurrentDrag
                                ? isDarkGlass
                                  ? 'bg-white/[0.06] border border-dashed border-white/25 cursor-copy'
                                  : 'bg-amber-50/50 border border-dashed border-amber-400/70 cursor-copy'
                                : isDarkGlass
                                ? 'hover:bg-white/[0.05]'
                                : 'hover:bg-black/[0.03]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleCategoryCollapse(category.id)}
                              className="flex-1 flex items-center gap-1.5 text-left min-w-0 cursor-pointer"
                            >
                              <span
                                style={{
                                  backgroundColor: resolveCategoryColor(
                                    category.color || '#4A6B82',
                                    isDarkGlass,
                                    '#1F232B'
                                  ),
                                }}
                                className="w-2 h-2 rounded-full shrink-0 cursor-pointer hover:scale-125 transition-transform"
                                title={`分类色彩：${category.color || '#4A6B82'}（点击循环切换颜色）`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const colors = CATEGORY_COLOR_PRESETS.map((p) => p.color);
                                  const currIdx = colors.findIndex(
                                    (c) => c.toLowerCase() === (category.color || '').toLowerCase()
                                  );
                                  const nextColor = colors[(currIdx + 1) % colors.length];
                                  handleUpdateCategory(category.id, category.name, category.icon, nextColor);
                                }}
                              />
                              <span className={`text-[12px] font-semibold truncate ${
                                isDarkGlass ? 'text-stone-200 group-hover/cat:text-white' : 'text-stone-600 group-hover/cat:text-stone-950'
                              }`}>
                                {category.name}
                              </span>
                              {!showCatTasks && (
                                <span className="text-[12px] text-stone-400">
                                  ▸
                                </span>
                              )}
                            </button>

                            <AnimatePresence>
                              {isDraggingOverThisCat && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.96 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.96 }}
                                  transition={FLUID_SPRING_SNAPPY}
                                  className={`absolute inset-0 rounded-lg flex items-center justify-between px-2.5 pointer-events-none z-10 ${
                                    isDarkGlass
                                      ? 'bg-[#2D3340] border border-dashed border-[#2DD4BF]/70 text-[#5EEAD4]'
                                      : 'bg-stone-100 border border-dashed border-[#0F766E] text-[#0F766E]'
                                  }`}
                                >
                                  <span className="flex items-center gap-1.5 text-[12px] font-semibold truncate">
                                    <FolderInput className="w-3.5 h-3.5 shrink-0" />
                                    移入「{category.name}」
                                  </span>
                                </motion.div>
                              )}
                            </AnimatePresence>

                            {!isDraggingOverThisCat && draggedTaskId && isTargetOfCurrentDrag ? (
                              <span className={`inline-flex items-center gap-1 text-[12px] font-medium shrink-0 ${
                                isDarkGlass ? 'text-stone-200' : 'text-stone-700'
                              }`}>
                                <FolderInput className="w-3 h-3" />
                                移入
                              </span>
                            ) : !isDraggingOverThisCat ? (
                              <div className="flex items-center gap-1.5">
                                {catTasks.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleSmartOrganizeCategories(category.id);
                                    }}
                                    title={`智能整理「${category.name}」下的任务`}
                                    className={`opacity-0 group-hover/cat:opacity-85 hover:!opacity-100 p-0.5 rounded transition-all cursor-pointer ${
                                      isDarkGlass ? 'text-stone-400 hover:text-stone-100' : 'text-stone-400 hover:text-stone-800'
                                    }`}
                                  >
                                    <Sparkles className="w-3 h-3" />
                                  </button>
                                )}
                                <span
                                  className={`text-[12px] ${
                                    catTasks.length === 0 && draggedTaskId ? '' : 'font-mono-tabular'
                                  } ${isDarkGlass ? 'text-stone-400' : 'text-stone-400'}`}
                                >
                                  {catTasks.length === 0 && draggedTaskId ? '空' : catTasks.length}
                                </span>
                              </div>
                            ) : null}
                          </motion.div>

                          {/* 分类下的任务列表：移除冗余左竖线，留白更通透 */}
                          {showCatTasks && (
                            <motion.div
                              layout="position"
                              transition={{
                                layout: FLUID_SPRING_LIST,
                              }}
                              className="space-y-0.5"
                            >
                              <AnimatePresence initial={true}>
                                {catTasks.map((task, idx) => {
                                  const isFirstInTier = task.isPriority
                                    ? idx === 0
                                    : idx === priorityCountInCat;
                                  const isLastInTier = task.isPriority
                                    ? idx === priorityCountInCat - 1
                                    : idx === catTasks.length - 1;

                                  const currentVisualIndex = visualTaskIdx++;
                                  const createdTs = task.createdAt ? Date.parse(task.createdAt) : 0;
                                  const isFreshlyCreated =
                                    hasInitialListMountedRef.current &&
                                    Number.isFinite(createdTs) &&
                                    Math.abs(renderNow - createdTs) < 1500;
                                  const entranceDelay = !hasInitialListMountedRef.current
                                    ? Math.min(currentVisualIndex, 10) * 0.036
                                    : isFreshlyCreated
                                    ? Math.min(freshTaskIdx++, 6) * 0.032
                                    : Math.min(currentVisualIndex, 8) * 0.026;

                                  return (
                                    <TaskItem
                                      key={task.id}
                                      task={task}
                                      categories={appState.categories}
                                      todayStr={todayStr}
                                      isFirst={isFirstInTier}
                                      isLast={isLastInTier}
                                      onToggleComplete={handleToggleComplete}
                                      onTogglePriority={(id) =>
                                        handleTogglePriorityForDate(id, task.plannedDate)
                                      }
                                      onUpdateTask={handleUpdateTask}
                                      onMoveOrder={handleMoveOrder}
                                      onDeleteTask={handleDeleteTask}
                                      onEditingStateChange={(editing) =>
                                        setEditingTaskCount((c) =>
                                          editing ? c + 1 : Math.max(0, c - 1)
                                        )
                                      }
                                      isBatchMode={isBatchMode}
                                      isSelected={selectedTaskIds.includes(task.id)}
                                      onToggleSelect={handleToggleSelectTask}
                                      isFocusing={focusTaskId === task.id}
                                      onStartFocus={handleStartFocus}
                                      soundEnabled={appState.settings.soundEnabled}
                                      searchQuery={searchQuery}
                                      allAvailableTags={allKnownTags}
                                      activeTagFilter={selectedTagFilter}
                                      onTagClick={(tag) =>
                                        setSelectedTagFilter((prev) =>
                                          prev === tag ? null : tag
                                        )
                                      }
                                      isDragging={draggedTaskId === task.id}
                                      dragOverPosition={
                                        dragOverTarget?.taskId === task.id
                                          ? dragOverTarget.position
                                          : null
                                      }
                                      onDragStartItem={handleTaskDragStart}
                                      onDragOverItem={handleTaskDragOver}
                                      onDragLeaveItem={handleTaskDragLeave}
                                      onDropItem={handleTaskDrop}
                                      onDragEndItem={handleTaskDragEnd}
                                      onUnarchiveTask={handleUnarchiveTask}
                                      isDarkGlass={isDarkGlass}
                                      isJustDropped={justDroppedTaskId === task.id}
                                      currencySymbol={appState.settings.currencySymbol || '$'}
                                      isKeyboardFocused={keyboardFocusedTaskId === task.id}
                                      externalEditNonce={
                                        externalEditTarget?.taskId === task.id
                                          ? externalEditTarget.nonce
                                          : 0
                                      }
                                      onAiDecompose={(t) => void handleAiDecomposeTask(t)}
                                      isAiDecomposing={aiDecomposingTaskId === task.id}
                                      entranceDelay={entranceDelay}
                                    />
                                  );
                                })}
                              </AnimatePresence>
                            </motion.div>
                          )}
                        </motion.div>
                      );
                    });
                  })()}
                </LayoutGroup>
              )}
              </div>
            </div>

            {/* 轻量提示 / 删除撤销条 */}
            <AnimatePresence>
              {toastMsg && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={FLUID_SPRING_SNAPPY}
                  className={`mx-4 mb-2 px-3 py-1.5 rounded-xl border text-[12px] flex items-center justify-between gap-2 shadow-sm ${
                    isDarkGlass
                      ? 'bg-[#2D3340] border-white/14 text-stone-100'
                      : 'bg-stone-900 border-stone-800 text-stone-50'
                  }`}
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2DD4BF] shrink-0" />
                    <span className="truncate">{toastMsg}</span>
                  </span>
                  {deletedTasksBackup && deletedTasksBackup.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUndoDelete}
                      className="px-2 py-0.5 rounded-md bg-[#14B8A6] text-stone-950 font-semibold text-[12px] flex items-center gap-1 shrink-0 hover:bg-[#2DD4BF] cursor-pointer"
                    >
                      <Undo2 className="w-3 h-3" /> 撤销
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* 底部快速添加区域（纯净收尾，支持基于近一周习惯智能推荐分类、紧急词汇自动星标、历史任务自动补全与焦点占位符微动效） */}
            <div className="px-4 pb-4 pt-1.5">
              <form onSubmit={handleAddTodo} className="relative space-y-1.5">
                {liveParsedQuickAdd?.hasSmartTokens && (
                  <div
                    className={`px-2.5 py-1 rounded-xl text-[12px] flex items-center justify-between gap-2 ${
                      isDarkGlass
                        ? 'bg-[#262B35] border border-white/12 text-stone-200'
                        : 'bg-stone-100 border border-stone-200 text-stone-700'
                    }`}
                  >
                    <span className="truncate inline-flex items-center gap-1.5">
                      <Sparkles className={`w-3.5 h-3.5 shrink-0 ${isDarkGlass ? 'text-[#2DD4BF]' : 'text-[#0F766E]'}`} />
                      <span className="truncate">
                        {smartParseEnabled
                          ? `智能识别：${liveParsedQuickAdd.cleanTitle} · ${liveParsedQuickAdd.summaryParts.join(' · ')}`
                          : '已关闭智能语义提取（按原样标题保存）'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setSmartParseEnabled((v) => !v)}
                      className={`text-[12px] underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer ${
                        isDarkGlass ? 'text-stone-300 hover:text-white' : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      {smartParseEnabled ? '原样保留' : '开启解析'}
                    </button>
                  </div>
                )}
                <div
                  style={{
                    borderRadius: `calc(${Math.max(
                      10,
                      (appState.settings.cardBorderRadius ?? 28) - 14
                    )}px * var(--qd-squircle-scale, 1))`,
                  }}
                  className={`qd-squircle relative flex items-center gap-1.5 px-3.5 py-2.5 transition-all ${
                    isRecordingVoice
                      ? isDarkGlass
                        ? 'bg-[#262B35] ring-2 ring-[#2DD4BF]/70 text-stone-100'
                        : 'bg-white ring-2 ring-[#0F766E]/70 text-[#141413]'
                      : isDarkGlass
                      ? 'bg-white/[0.08] hover:bg-white/[0.12] focus-within:bg-white/[0.14] border border-white/14 focus-within:border-white/28 text-stone-100'
                      : 'bg-white/75 hover:bg-white/90 focus-within:bg-white border border-stone-200/90 focus-within:border-stone-400 text-[#141413]'
                  }`}
                >
                  <input
                    ref={quickAddInputRef}
                    type="text"
                    value={newTodoTitle}
                    onMouseDown={handleQuickAddPointerDown}
                    onMouseUp={clearQuickAddLongPress}
                    onMouseLeave={clearQuickAddLongPress}
                    onTouchStart={handleQuickAddPointerDown}
                    onTouchEnd={clearQuickAddLongPress}
                    onFocus={() => {
                      setIsQuickAddFocused(true);
                      // 点击添加任务时，若用户尚未手动强制选过分类，根据最近一周习惯与时段自动推断最可能的分类
                      if (
                        !hasUserManuallyPickedCategoryRef.current &&
                        habitRecommendedCategory &&
                        newTodoTitle.trim() === ''
                      ) {
                        setNewTodoCategory(habitRecommendedCategory.id);
                      }
                    }}
                    onBlur={() => {
                      clearQuickAddLongPress();
                      setIsQuickAddFocused(false);
                      setActiveSuggestionIdx(-1);
                    }}
                    onChange={(e) => {
                      clearQuickAddLongPress();
                      const val = e.target.value;
                      setNewTodoTitle(val);
                      setIsAutocompleteDismissed(false);
                      setActiveSuggestionIdx(-1);

                      // 自动检测可能需要紧急关注的词汇（如『紧急』、『立刻』、『马上』、『urgent』）并自动勾选重点优先级
                      if (URGENT_REGEX.test(val) && !newTodoPriority) {
                        setNewTodoPriority(true);
                        playToggleSound(appState.settings.soundEnabled);
                        showToast('检测到紧急关注词汇，已自动勾选重点优先级 ★');
                      }
                    }}
                    onKeyDown={(e) => {
                      clearQuickAddLongPress();
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      if (
                        isQuickAddFocused &&
                        autocompleteSuggestions.length > 0
                      ) {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setActiveSuggestionIdx((prev) =>
                            prev < autocompleteSuggestions.length - 1
                              ? prev + 1
                              : 0
                          );
                          return;
                        }
                        if (e.key === 'ArrowUp') {
                          e.preventDefault();
                          setActiveSuggestionIdx((prev) =>
                            prev > 0
                              ? prev - 1
                              : autocompleteSuggestions.length - 1
                          );
                          return;
                        }
                        if (e.key === 'Enter' && activeSuggestionIdx >= 0) {
                          e.preventDefault();
                          handleSelectSuggestion(
                            autocompleteSuggestions[activeSuggestionIdx]
                          );
                          return;
                        }
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          setIsAutocompleteDismissed(true);
                          setActiveSuggestionIdx(-1);
                          return;
                        }
                      }
                    }}
                    placeholder="添加新待办..."
                    aria-label="添加新待办（长按可开启语音输入）"
                    title="输入新待办事项 · 长按输入框 0.45 秒或点击右侧麦克风可语音转文字"
                    autoComplete="off"
                    className={`quick-add-input flex-1 min-w-0 bg-transparent text-[14px] font-medium placeholder:text-transparent focus:outline-none ${
                      isDarkGlass ? 'text-stone-100' : 'text-[#141413]'
                    }`}
                  />

                  {/* 微妙的焦点占位符动画层：未聚焦时静置，聚焦时轻盈微移并柔和淡化，输入文字时平滑上浮隐去 */}
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-3.5 text-[14px] font-medium select-none transition-all duration-200 ease-out ${
                      newTodoTitle.length > 0
                        ? 'opacity-0 -translate-y-2 scale-95 text-[#52514C]'
                        : isRecordingVoice
                        ? `opacity-95 translate-y-0 font-medium animate-pulse ${
                            isDarkGlass ? 'text-amber-300' : 'text-amber-700'
                          }`
                        : isQuickAddFocused
                        ? `opacity-70 -translate-y-[2.5px] translate-x-[2px] scale-[0.98] ${
                            isDarkGlass ? 'text-stone-200' : 'text-[#52514C]'
                          }`
                        : `opacity-100 translate-y-0 translate-x-0 scale-100 ${
                            isDarkGlass ? 'text-stone-200/85' : 'text-[#52514C]'
                          }`
                    }`}
                  >
                    {isRecordingVoice ? '正在聆听语音，请说话...' : '添加新待办...'}
                  </span>

                  {/* 麦克风语音转文字按钮（支持点击录音或长按输入框触发） */}
                  <button
                    type="button"
                    onClick={() =>
                      isRecordingVoice
                        ? stopVoiceRecording()
                        : startVoiceRecording('click')
                    }
                    title={
                      isRecordingVoice
                        ? '正在录音转换文字（点击结束录音）'
                        : '点击开始语音输入（也可长按左侧输入框开启录音）'
                    }
                    aria-label={isRecordingVoice ? '停止语音输入' : '开启语音输入'}
                    className={`relative px-1.5 py-1 rounded-full text-[11px] flex items-center gap-1 transition-all shrink-0 ${
                      isRecordingVoice
                        ? 'bg-amber-500 text-white font-medium shadow-xs'
                        : isDarkGlass
                        ? 'text-stone-300 hover:text-white hover:bg-white/10'
                        : 'text-[#3A3935] hover:text-[#141413] hover:bg-black/[0.06]'
                    }`}
                  >
                    {isRecordingVoice ? (
                      <>
                        <MicOff className="w-3.5 h-3.5 animate-pulse" />
                        {/* 实时麦克风音量微声波指示条 */}
                        <span className="flex items-end gap-[1.5px] h-2.5 px-0.5">
                          <span
                            style={{
                              height: `${Math.max(3, Math.round((0.3 + voiceWaveLevel * 0.7) * 10))}px`,
                            }}
                            className="w-[2px] bg-white rounded-full transition-all duration-75"
                          />
                          <span
                            style={{
                              height: `${Math.max(4, Math.round((0.5 + voiceWaveLevel * 0.5) * 10))}px`,
                            }}
                            className="w-[2px] bg-white rounded-full transition-all duration-75"
                          />
                          <span
                            style={{
                              height: `${Math.max(3, Math.round((0.25 + voiceWaveLevel * 0.75) * 10))}px`,
                            }}
                            className="w-[2px] bg-white rounded-full transition-all duration-75"
                          />
                        </span>
                      </>
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowQuickAddOptions((v) => !v)}
                    title="选择分类、截止日期或时间段"
                    className={`px-2 py-1 rounded-lg text-[12px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      showQuickAddOptions ||
                      newTodoDueDate ||
                      newTodoStartTime ||
                      newTodoPriority ||
                      newTodoTags.length > 0
                        ? isDarkGlass
                          ? 'bg-white/18 text-white'
                          : 'bg-stone-900 text-white'
                        : isDarkGlass
                        ? 'text-stone-300 hover:text-white hover:bg-white/10'
                        : 'text-stone-600 hover:text-stone-950 hover:bg-black/[0.05]'
                    }`}
                  >
                    <span
                      style={{ backgroundColor: selectedCategoryObj?.color || '#4A6B82' }}
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                    />
                    <span>{selectedCategoryObj?.name || 'life'}</span>
                    {newTodoTags.length > 0 && (
                      <span className="text-[12px] font-mono-tabular opacity-80">
                        #{newTodoTags.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="submit"
                    title="添加任务 (Enter)"
                    aria-label="添加任务"
                    className={`p-1.5 rounded-xl transition-all shrink-0 cursor-pointer active:scale-95 ${
                      newTodoTitle.trim().length > 0
                        ? isDarkGlass
                          ? 'bg-[#14B8A6] text-stone-950 hover:bg-[#2DD4BF]'
                          : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
                        : isDarkGlass
                        ? 'text-stone-400 hover:text-white hover:bg-white/10'
                        : 'text-stone-500 hover:text-stone-950 hover:bg-black/[0.05]'
                    }`}
                  >
                    <Plus className="w-4 h-4 stroke-[2.4]" />
                  </button>
                </div>

                {/* 轻量历史任务自动补全下拉建议列表（真正浮层，保留清晰浮起阴影） */}
                <AnimatePresence>
                {isQuickAddFocused && autocompleteSuggestions.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={FLUID_SPRING_SNAPPY}
                    role="listbox"
                    aria-label="历史任务建议"
                    className={`absolute bottom-full left-0 right-0 mb-1.5 z-30 py-1 px-1 rounded-2xl border space-y-0.5 overflow-hidden shadow-[0_14px_34px_-6px_rgba(0,0,0,0.28)] ${
                      isDarkGlass
                        ? 'bg-[#2D3340] border-white/18 text-stone-100'
                        : 'bg-[#FAF9F5] border-stone-200/90 text-stone-800'
                    }`}
                  >
                    {autocompleteSuggestions.map((item, idx) => {
                      const cat = appState.categories.find(
                        (c) => c.id === item.categoryId
                      );
                      const isHighlighted = idx === activeSuggestionIdx;
                      return (
                        <button
                          key={`${item.title}-${idx}`}
                          type="button"
                          role="option"
                          aria-selected={isHighlighted}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSuggestion(item);
                          }}
                          onMouseEnter={() => setActiveSuggestionIdx(idx)}
                          className={`w-full px-2.5 py-1.5 rounded-xl text-left text-[14px] flex items-center justify-between gap-2 transition-colors ${
                            isHighlighted
                              ? isDarkGlass
                                ? 'bg-white/14 text-white'
                                : 'bg-stone-800/[0.07] text-[#141413]'
                              : isDarkGlass
                              ? 'text-stone-300 hover:bg-white/[0.07]'
                              : 'text-[#575652] hover:bg-stone-800/[0.04]'
                          }`}
                        >
                          <span className="truncate flex items-center gap-1.5 min-w-0">
                            {item.isRecurring && (
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[12px] font-medium shrink-0 ${
                                  isDarkGlass
                                    ? 'bg-white/10 text-stone-300'
                                    : 'bg-stone-200/80 text-stone-700'
                                }`}
                              >
                                <Repeat className="w-3 h-3" />
                                <span>{item.recurringLabel || '循环提醒'}</span>
                              </span>
                            )}
                            <span className="truncate">
                              {renderHighlightedSuggestion(item.title, newTodoTitle)}
                            </span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0 text-[12px] text-stone-400">
                            {cat && (
                              <span className={`px-1.5 py-0.5 rounded-md ${isDarkGlass ? 'bg-white/10 text-stone-300' : 'bg-black/[0.04] text-stone-500'}`}>
                                {cat.name}
                              </span>
                            )}
                            {isHighlighted && (
                              <span className="font-mono-tabular text-[12px] text-stone-400">
                                ↵
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </motion.div>
                )}
                </AnimatePresence>

                {/* 全新排版的分类、截止日期与时间段一键快选面板 */}
                <AnimatePresence>
                {showQuickAddOptions && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.97 }}
                    transition={FLUID_SPRING_CRITICAL}
                    className={`p-2.5 rounded-2xl border text-[12px] space-y-2.5 overflow-hidden ${
                      isDarkGlass
                        ? 'bg-[#262B35] border-white/14 text-stone-100'
                        : 'bg-white border-stone-200/90 text-stone-600'
                    }`}
                  >
                    <div className={`flex flex-wrap items-center justify-between gap-1.5 pb-2 border-b ${
                      isDarkGlass ? 'border-white/10' : 'border-stone-200/70'
                    }`}>
                      <div className="flex flex-wrap items-center gap-1">
                        {appState.categories.map((cat) => {
                          const isHabit = habitRecommendedCategory?.id === cat.id;
                          const isSelected = newTodoCategory === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                hasUserManuallyPickedCategoryRef.current = true;
                                setNewTodoCategory(cat.id);
                              }}
                              title={isHabit ? '基于近 7 日习惯智能推荐' : undefined}
                              className={`px-2 py-0.5 rounded-lg flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isSelected
                                  ? isDarkGlass
                                    ? 'bg-white/22 text-white font-medium border border-white/25'
                                    : 'bg-stone-900 text-white font-medium'
                                  : isDarkGlass
                                  ? 'bg-white/[0.08] text-stone-200 hover:bg-white/[0.14]'
                                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200/70'
                              }`}
                            >
                              {cat.icon && cat.icon !== 'none' && (
                                <CategoryIcon icon={cat.icon} className="w-3 h-3" />
                              )}
                              <span>{cat.name}</span>
                              {isHabit && (
                                <span className="text-[12px] opacity-70">
                                  {isSelected ? '· 荐' : '荐'}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setNewTodoIsDailyMustDo((v) => !v)}
                          title="勾选后：此任务不仅加入今天，还会每天自动出现在待办列表中"
                          className={`px-2 py-0.5 rounded-lg flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            newTodoIsDailyMustDo
                              ? isDarkGlass
                                ? 'bg-white/20 text-white border border-white/25 font-medium'
                                : 'bg-stone-900 text-white font-medium'
                              : isDarkGlass
                              ? 'text-stone-300 hover:bg-white/10'
                              : 'text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          <Repeat className="w-3 h-3" />
                          <span>每日必做</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openSettingsAtTab('habits')}
                          title="打开设置集中管理所有『每日必做』任务"
                          className={`px-1.5 py-0.5 rounded-lg text-[12px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isDarkGlass
                              ? 'text-stone-400 hover:text-stone-100 hover:bg-white/10'
                              : 'text-stone-500 hover:text-stone-900 hover:bg-stone-100'
                          }`}
                        >
                          管理
                        </button>

                        <button
                          type="button"
                          onClick={() => setNewTodoPriority((v) => !v)}
                          title="设为今日重点（最多 3 件）"
                          className={`px-2 py-0.5 rounded-lg flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            newTodoPriority
                              ? isDarkGlass
                                ? 'bg-white/20 text-white border border-white/25 font-medium'
                                : 'bg-stone-900 text-white font-medium'
                              : isDarkGlass
                              ? 'text-stone-300 hover:bg-white/10'
                              : 'text-stone-600 hover:bg-stone-100'
                          }`}
                        >
                          <Star
                            className={`w-3 h-3 ${
                              newTodoPriority ? 'fill-current' : ''
                            }`}
                          />
                          <span>重点</span>
                        </button>
                      </div>
                    </div>

                    {/* 自定义多标签快选与输入区 */}
                    <div
                      className={`pb-2 border-b space-y-1.5 ${
                        isDarkGlass ? 'border-white/10' : 'border-stone-200/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 text-[12px] font-medium ${
                            isDarkGlass ? 'text-stone-200' : 'text-stone-600'
                          }`}
                        >
                          <Tag className="w-3 h-3 opacity-70" />
                          <span>添加标签 (跨分类检索)</span>
                        </span>
                        {newTodoTags.length > 0 && (
                          <span
                            className={`text-[12px] ${
                              isDarkGlass ? 'text-stone-300' : 'text-stone-600'
                            }`}
                          >
                            已选 <span className="font-mono-tabular">{newTodoTags.length}</span> 个
                          </span>
                        )}
                      </div>

                      {newTodoTags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          {newTodoTags.map((tag) => (
                            <span
                              key={tag}
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[12px] font-medium border ${
                                isDarkGlass
                                  ? 'bg-white/10 text-stone-100 border-white/15'
                                  : 'bg-stone-100 text-stone-800 border-stone-200'
                              }`}
                            >
                              <span>#{tag}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setNewTodoTags((prev) =>
                                    prev.filter((item) => item !== tag)
                                  )
                                }
                                title={`移除 #${tag}`}
                                className="ml-0.5 rounded hover:bg-black/10 p-0.5 cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={newTodoTagInput}
                          onChange={(e) => setNewTodoTagInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ',') {
                              e.preventDefault();
                              e.stopPropagation();
                              const tokens = newTodoTagInput
                                .split(/[,，\s]+/)
                                .map((s) => s.trim().replace(/^#+/, ''))
                                .filter(Boolean);
                              if (tokens.length > 0) {
                                setNewTodoTags((prev) =>
                                  Array.from(new Set([...prev, ...tokens]))
                                );
                                setNewTodoTagInput('');
                              }
                            }
                          }}
                          placeholder="输入自定义标签后按 Enter（可添多个）"
                          className={`flex-1 min-w-0 px-2 py-1 rounded-lg text-[12px] focus:outline-none transition-colors ${
                            isDarkGlass
                              ? 'bg-[#2D3340] border border-white/14 text-stone-100 placeholder:text-stone-400 focus:border-white/30'
                              : 'bg-stone-100 border border-stone-200 text-stone-800 placeholder:text-stone-400 focus:bg-white focus:border-stone-400'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const tokens = newTodoTagInput
                              .split(/[,，\s]+/)
                              .map((s) => s.trim().replace(/^#+/, ''))
                              .filter(Boolean);
                            if (tokens.length > 0) {
                              setNewTodoTags((prev) =>
                                Array.from(new Set([...prev, ...tokens]))
                              );
                              setNewTodoTagInput('');
                            }
                          }}
                          className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[12px] font-medium shrink-0 transition-colors cursor-pointer ${
                            isDarkGlass
                              ? 'bg-white/12 hover:bg-white/20 text-stone-100 border border-white/15'
                              : 'bg-stone-200/80 hover:bg-stone-300/80 text-stone-800'
                          }`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>加标签</span>
                        </button>
                      </div>

                      {(() => {
                        const tagSuggestions = Array.from(
                          new Set([
                            ...allKnownTags,
                            '高频',
                            '加急',
                            '深度专注',
                            '灵感',
                            '跟进',
                          ])
                        )
                          .filter((t) => !newTodoTags.includes(t))
                          .slice(0, 8);
                        if (tagSuggestions.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`text-[10px] ${
                                isDarkGlass ? 'text-stone-400' : 'text-stone-400'
                              }`}
                            >
                              标签云快选:
                            </span>
                            {tagSuggestions.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() =>
                                  setNewTodoTags((prev) =>
                                    prev.includes(tag) ? prev : [...prev, tag]
                                  )
                                }
                                className={`px-1.5 py-0.5 rounded-md text-[10px] border transition-colors ${
                                  isDarkGlass
                                    ? 'bg-white/[0.06] hover:bg-teal-500/20 text-stone-300 hover:text-teal-200 border-white/10'
                                    : 'bg-stone-100 hover:bg-teal-50 text-stone-600 hover:text-[#21463B] border-stone-200'
                                }`}
                              >
                                + #{tag}
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    <QuickDateTimePicker
                      todayStr={todayStr}
                      activeDateStr={activeDate}
                      dueDate={newTodoDueDate}
                      onChangeDueDate={(nextDue) => setNewTodoDueDate(nextDue)}
                      startTime={newTodoStartTime}
                      endTime={newTodoEndTime}
                      onChangeTimeSlot={(nextStart, nextEnd) => {
                        setNewTodoStartTime(nextStart);
                        setNewTodoEndTime(nextEnd);
                      }}
                      onClose={() => setShowQuickAddOptions(false)}
                      isDarkGlass={isDarkGlass}
                    />
                  </motion.div>
                )}
                </AnimatePresence>
              </form>
            </div>

            {/* 拖拽缩放时的实时尺寸轻量角标 */}
            {liveResizeHud && (
              <div
                ref={resizeHudRef}
                className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-40 px-2.5 py-0.5 rounded-full bg-stone-900/85 text-stone-100 font-mono-tabular text-[11px] shadow-md whitespace-nowrap"
              >
                {liveResizeHud.w} × {liveResizeHud.h} px
              </div>
            )}
            </div>

            {/* 置于 overflow-hidden 卡片外层的宽幅边角与四边拖拽缩放感应区（无需精准对准即可轻松拉大拉小，双击任意手柄恢复默认尺寸） */}
            {/* 左侧宽幅边缘缩放 (20px 感应带宽) */}
            <div
              data-resize-handle="true"
              onMouseDown={(e) => handleResizeMouseDown(e, 'w')}
              onDoubleClick={handleResetCustomSize}
              title="按住左右拖拽调整宽度 · 双击恢复默认尺寸"
              className="group/wresize absolute -left-2.5 top-6 bottom-6 w-5 cursor-ew-resize z-30 flex items-center justify-center"
            >
              <span
                className={`w-[3px] h-9 rounded-full group-hover/wresize:h-12 transition-all duration-150 ${
                  isDarkGlass
                    ? 'bg-white/0 group-hover/card-wrap:bg-white/20 group-hover/wresize:!bg-white/75'
                    : 'bg-stone-500/0 group-hover/card-wrap:bg-stone-500/20 group-hover/wresize:!bg-stone-700/75'
                }`}
              />
            </div>

            {/* 右侧宽幅边缘缩放 (20px 感应带宽) */}
            <div
              data-resize-handle="true"
              onMouseDown={(e) => handleResizeMouseDown(e, 'e')}
              onDoubleClick={handleResetCustomSize}
              title="按住左右拖拽调整宽度 · 双击恢复默认尺寸"
              className="group/eresize absolute -right-2.5 top-6 bottom-6 w-5 cursor-ew-resize z-30 flex items-center justify-center"
            >
              <span
                className={`w-[3px] h-9 rounded-full group-hover/eresize:h-12 transition-all duration-150 ${
                  isDarkGlass
                    ? 'bg-white/0 group-hover/card-wrap:bg-white/20 group-hover/eresize:!bg-white/75'
                    : 'bg-stone-500/0 group-hover/card-wrap:bg-stone-500/20 group-hover/eresize:!bg-stone-700/75'
                }`}
              />
            </div>

            {/* 顶部宽幅边缘缩放 (18px 感应带宽) */}
            <div
              data-resize-handle="true"
              onMouseDown={(e) => handleResizeMouseDown(e, 'n')}
              onDoubleClick={handleResetCustomSize}
              title="按住上下拖拽调整高度 · 双击恢复默认尺寸"
              className="group/nresize absolute -top-2 left-8 right-8 h-4 cursor-ns-resize z-30 flex items-center justify-center"
            >
              <span
                className={`w-9 h-[3px] rounded-full group-hover/nresize:w-12 transition-all duration-150 ${
                  isDarkGlass
                    ? 'bg-white/0 group-hover/nresize:bg-white/75'
                    : 'bg-stone-500/0 group-hover/nresize:bg-stone-700/70'
                }`}
              />
            </div>

            {/* 底部宽幅边缘缩放 (20px 感应带宽，静止完全隐形，悬停平滑显露) */}
            <div
              data-resize-handle="true"
              onMouseDown={(e) => handleResizeMouseDown(e, 's')}
              onDoubleClick={handleResetCustomSize}
              title="按住上下拖拽调整高度 · 双击恢复默认尺寸"
              className="group/sresize absolute -bottom-2.5 left-10 right-10 h-5 cursor-ns-resize z-30 flex items-center justify-center"
            >
              <span
                className={`w-9 h-[3px] rounded-full group-hover/sresize:w-12 transition-all duration-150 ${
                  isDarkGlass
                    ? 'bg-white/0 group-hover/card-wrap:bg-white/20 group-hover/sresize:!bg-white/80'
                    : 'bg-stone-500/0 group-hover/card-wrap:bg-stone-500/20 group-hover/sresize:!bg-stone-700/80'
                }`}
              />
            </div>

            {/* 四角同心连续曲率弧形缩放手柄（紧贴卡片内侧 4px，完全随连续圆角动态贴合，彻底告别突兀直角） */}
            {(() => {
              const outerCornerR = appState.settings.cardBorderRadius ?? 28;
              const innerArcR = Math.max(8, outerCornerR - 4);
              const arcRadiusCss = `calc(${innerArcR}px * var(--qd-squircle-scale, 1))`;
              const arcBoxSizeCss = `clamp(22px, calc(${Math.max(14, innerArcR)}px * var(--qd-squircle-scale, 1)), 46px)`;
              const isActivelyResizing = Boolean(liveResizeHud);

              const corners: Array<{
                dir: 'nw' | 'ne' | 'sw' | 'se';
                title: string;
                hitCls: string;
                arcPosCls: string;
                borderCls: string;
                radiusStyle: React.CSSProperties;
                maskOrigin: string;
                restHintCls: string;
                hoverHighlightCls: string;
              }> = [
                {
                  dir: 'nw',
                  title: '按住拖拽左上角自由缩放 · 双击恢复默认尺寸',
                  hitCls: 'group/nwresize -left-1.5 -top-1.5 cursor-nwse-resize',
                  arcPosCls: 'left-[10px] top-[10px]',
                  borderCls: 'border-t-[2.5px] border-l-[2.5px]',
                  radiusStyle: { borderTopLeftRadius: arcRadiusCss },
                  maskOrigin: '0% 0%',
                  restHintCls: isActivelyResizing ? 'opacity-35' : 'opacity-0',
                  hoverHighlightCls: isDarkGlass
                    ? 'border-white/85 group-hover/nwresize:!opacity-100 group-hover/nwresize:!border-[#2DD4BF]'
                    : 'border-stone-700/80 group-hover/nwresize:!opacity-100 group-hover/nwresize:!border-[#0F766E]',
                },
                {
                  dir: 'ne',
                  title: '按住拖拽右上角自由缩放 · 双击恢复默认尺寸',
                  hitCls: 'group/neresize -right-1.5 -top-1.5 cursor-nesw-resize',
                  arcPosCls: 'right-[10px] top-[10px]',
                  borderCls: 'border-t-[2.5px] border-r-[2.5px]',
                  radiusStyle: { borderTopRightRadius: arcRadiusCss },
                  maskOrigin: '100% 0%',
                  restHintCls: isActivelyResizing ? 'opacity-35' : 'opacity-0',
                  hoverHighlightCls: isDarkGlass
                    ? 'border-white/85 group-hover/neresize:!opacity-100 group-hover/neresize:!border-[#2DD4BF]'
                    : 'border-stone-700/80 group-hover/neresize:!opacity-100 group-hover/neresize:!border-[#0F766E]',
                },
                {
                  dir: 'sw',
                  title: '按住拖拽左下角自由缩放 · 双击恢复默认尺寸',
                  hitCls: 'group/swresize -left-1.5 -bottom-1.5 cursor-nesw-resize',
                  arcPosCls: 'left-[10px] bottom-[10px]',
                  borderCls: 'border-b-[2.5px] border-l-[2.5px]',
                  radiusStyle: { borderBottomLeftRadius: arcRadiusCss },
                  maskOrigin: '0% 100%',
                  restHintCls: isActivelyResizing
                    ? 'opacity-45'
                    : 'opacity-0 group-hover/card-wrap:opacity-30',
                  hoverHighlightCls: isDarkGlass
                    ? 'border-white/85 group-hover/swresize:!opacity-100 group-hover/swresize:!border-[#2DD4BF]'
                    : 'border-stone-700/80 group-hover/swresize:!opacity-100 group-hover/swresize:!border-[#0F766E]',
                },
                {
                  dir: 'se',
                  title: '按住拖拽右下角自由缩放 · 双击恢复默认尺寸',
                  hitCls: 'group/seresize -right-1.5 -bottom-1.5 cursor-nwse-resize',
                  arcPosCls: 'right-[10px] bottom-[10px]',
                  borderCls: 'border-b-[2.5px] border-r-[2.5px]',
                  radiusStyle: { borderBottomRightRadius: arcRadiusCss },
                  maskOrigin: '100% 100%',
                  restHintCls: isActivelyResizing
                    ? 'opacity-90'
                    : 'opacity-0 group-hover/card-wrap:opacity-45',
                  hoverHighlightCls: isDarkGlass
                    ? 'border-white/85 group-hover/seresize:!opacity-100 group-hover/seresize:!border-[#2DD4BF]'
                    : 'border-stone-700/80 group-hover/seresize:!opacity-100 group-hover/seresize:!border-[#0F766E]',
                },
              ];

              return corners.map((c) => {
                const maskCss = `radial-gradient(circle at ${c.maskOrigin}, black 0%, black 56%, transparent 78%)`;
                return (
                  <div
                    key={c.dir}
                    data-resize-handle="true"
                    onMouseDown={(e) => handleResizeMouseDown(e, c.dir)}
                    onDoubleClick={handleResetCustomSize}
                    title={c.title}
                    className={`absolute w-10 h-10 z-40 ${c.hitCls}`}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: arcBoxSizeCss,
                        height: arcBoxSizeCss,
                        ...c.radiusStyle,
                        WebkitMaskImage: maskCss,
                        maskImage: maskCss,
                      }}
                      className={`qd-squircle pointer-events-none absolute ${c.arcPosCls} ${c.borderCls} transition-all duration-200 ${c.restHintCls} ${c.hoverHighlightCls}`}
                    />
                  </div>
                );
              });
            })()}
          </div>
        )}
      </div>
        );
      })()}

      {/* 拖拽分组确认弹窗：在将任务从一个分类项拖拽到另一个分类标题放下后触发 */}
      {pendingCategoryMove && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="category-move-dialog-title"
          className="fixed inset-0 z-50 bg-[#12141A]/55 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn"
          onClick={handleCancelCategoryMove}
        >
          <div
            className={`w-full max-w-sm rounded-2xl border shadow-[0_20px_50px_rgba(0,0,0,0.42)] p-5 space-y-4 animate-scaleIn ${
              isDarkGlass
                ? 'bg-[#262B35] border-white/14 text-stone-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'bg-[#EBE9E1] border-stone-300 text-[#2C2C29]'
            }`}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') handleCancelCategoryMove();
              if (e.key === 'Enter') handleConfirmCategoryMove();
            }}
            tabIndex={-1}
          >
            {/* 弹窗头部 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center ${
                    isDarkGlass ? 'text-amber-400' : 'text-amber-700'
                  }`}
                >
                  <FolderInput className="w-4 h-4" />
                </div>
                <div>
                  <h3
                    id="category-move-dialog-title"
                    className={`text-[14px] font-semibold tracking-tight ${
                      isDarkGlass ? 'text-stone-100' : 'text-stone-900'
                    }`}
                  >
                    确认移动任务分类
                  </h3>
                  <p className={`text-[11px] ${isDarkGlass ? 'text-stone-400' : 'text-stone-500'}`}>
                    拖拽分组归类确认
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelCategoryMove}
                className={`p-1 rounded-lg transition-colors cursor-pointer ${
                  isDarkGlass
                    ? 'text-stone-400 hover:text-stone-200 hover:bg-white/10'
                    : 'text-stone-400 hover:text-stone-700 hover:bg-black/5'
                }`}
                title="取消 (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 任务详情预览卡片 */}
            <div
              className={`rounded-xl border p-3 space-y-2.5 shadow-2xs ${
                isDarkGlass
                  ? 'bg-[#2D3340] border-white/12'
                  : 'bg-white/70 border-stone-300/70'
              }`}
            >
              <div className="flex items-start gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[13px] font-medium line-clamp-2 ${
                      isDarkGlass ? 'text-stone-100' : 'text-stone-900'
                    }`}
                  >
                    {pendingCategoryMove.task.title}
                  </p>
                  {pendingCategoryMove.task.isPriority && (
                    <span
                      className={`inline-flex items-center gap-0.5 mt-1 px-1.5 py-0.2 rounded text-[10px] font-medium bg-amber-500/15 border border-amber-400/40 ${
                        isDarkGlass ? 'text-amber-300' : 'text-amber-800'
                      }`}
                    >
                      <Star className="w-2.5 h-2.5 fill-current" />
                      重点任务
                    </span>
                  )}
                </div>
              </div>

              {/* 分类流转箭头展示 */}
              <div
                className={`pt-2 border-t flex items-center justify-between text-[11px] ${
                  isDarkGlass ? 'border-white/10' : 'border-stone-200'
                }`}
              >
                <div
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border max-w-[42%] min-w-0 ${
                    isDarkGlass
                      ? 'bg-[#343B4A] border-white/12'
                      : 'bg-stone-100 border-stone-300/60'
                  }`}
                >
                  <span
                    style={{
                      backgroundColor: resolveCategoryColor(
                        pendingCategoryMove.sourceCategory.color || '#4A6B82',
                        isDarkGlass,
                        '#343B4A'
                      ),
                    }}
                    className="w-2 h-2 rounded-full shrink-0"
                  />
                  <span className={`truncate ${isDarkGlass ? 'text-stone-300' : 'text-stone-600'}`}>
                    {pendingCategoryMove.sourceCategory.name}
                  </span>
                </div>

                <div
                  className={`flex items-center font-bold px-1 ${
                    isDarkGlass ? 'text-amber-400' : 'text-amber-600'
                  }`}
                >
                  <ArrowRight className="w-4 h-4" />
                </div>

                <div
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 font-medium max-w-[42%] min-w-0 ${
                    isDarkGlass ? 'text-amber-200' : 'text-amber-950'
                  }`}
                >
                  <span
                    style={{
                      backgroundColor:
                        pendingCategoryMove.targetCategory.color || '#4A6B82',
                    }}
                    className="w-2 h-2 rounded-full shrink-0"
                  />
                  <span className="truncate font-semibold">
                    {pendingCategoryMove.targetCategory.name}
                  </span>
                </div>
              </div>
            </div>

            <p className={`text-[11.5px] leading-relaxed ${isDarkGlass ? 'text-stone-400' : 'text-stone-600'}`}>
              是否将此任务从「{pendingCategoryMove.sourceCategory.name}」移入「
              <strong className={`font-semibold ${isDarkGlass ? 'text-stone-100' : 'text-stone-900'}`}>
                {pendingCategoryMove.targetCategory.name}
              </strong>
              」分类？
            </p>

            {/* 操作按钮组 */}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={handleCancelCategoryMove}
                className={`px-3 py-1.5 rounded-xl border text-[12px] font-medium transition-colors cursor-pointer ${
                  isDarkGlass
                    ? 'border-white/15 bg-white/5 hover:bg-white/10 text-stone-300'
                    : 'border-stone-300 bg-white/70 hover:bg-white text-stone-700'
                }`}
              >
                取消 (Esc)
              </button>
              <button
                type="button"
                autoFocus
                onClick={handleConfirmCategoryMove}
                className="px-4 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[12px] font-medium shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>确认移动 (Enter)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 月历全局排期视图覆盖层（支持跨日期拖拽改期与一键专注） */}
      <CalendarViewOverlay
        isOpen={isCalendarViewOpen}
        onClose={() => setIsCalendarViewOpen(false)}
        tasks={appState.tasks}
        categories={appState.categories}
        todayStr={todayStr}
        activeDateStr={activeDate}
        isDarkGlass={isDarkGlass}
        calendarEventsByDate={calendarEventsByDate}
        onRescheduleTask={handleRescheduleTask}
        onToggleComplete={handleToggleComplete}
        onTogglePriorityForDate={handleTogglePriorityForDate}
        onQuickAddTaskForDate={handleQuickAddTomorrowTask}
        onJumpToDateInWidget={(dateStr) => setActiveDate(dateStr)}
        onVisibleRangeChange={handleCalendarMonthRangeChange}
        onStartFocusTask={(task) => {
          handleStartFocus(task);
        }}
        onExportIcs={() => {
          void downloadIcsSchedule(appState).then((ok) => {
            showToast(
              ok
                ? '已导出 .ics 标准日历日程文件'
                : '导出 .ics 失败，请稍后重试'
            );
          });
        }}
      />

      {/* Zen Focus Studio 唯一统一沉浸专注与杂念捕捉空间 */}
      <FocusStudioOverlay
        isOpen={isFocusStudioOpen}
        onClose={() => setIsFocusStudioOpen(false)}
        isDarkGlass={isDarkGlass}
        settings={appState.settings}
        todayStr={todayStr}
        activeDateStr={activeDate}
        tasks={appState.tasks}
        categories={appState.categories}
        focusTaskId={focusTaskId}
        focusRemainingSec={focusRemainingSec}
        focusDurationSec={focusDurationSec}
        isFocusRunning={isFocusRunning}
        focusFinished={focusFinished}
        dailyFocusMetrics={dailyFocusMetrics}
        onSelectFocusTask={(taskId) => {
          setFocusTaskId(taskId);
          setFocusFinished(false);
        }}
        onSetFocusDurationSec={handleSetFocusDurationSec}
        onToggleFocusRunning={handleToggleFocusRunning}
        onResetFocus={handleResetFocus}
        onExtendFocusFiveMin={handleExtendFocusFiveMin}
        onToggleTaskComplete={handleToggleComplete}
        onCaptureDistraction={handleCaptureDistraction}
        onUpdateAmbientSound={(sound) => updateSettings({ ambientSound: sound })}
        onUpdateAmbientVolume={(vol) => updateSettings({ ambientVolume: vol })}
        onOpenMascotCustomize={() => {
          setIsFocusStudioOpen(false);
          openSettingsAtTab('appearance');
        }}
        onTriggerCelebration={() => triggerConfettiCelebration()}
        onUpdateTask={handleUpdateTask}
      />

      {/* 晚间总结与明日计划独立视图 */}
      {isReviewOpen && (
        <EveningReviewModal
          initialDate={activeDate}
          todayStr={todayStr}
          tasks={appState.tasks}
          categories={appState.categories}
          reviews={appState.reviews}
          drafts={appState.drafts}
          dailyFocusMetrics={dailyFocusMetrics}
          isDarkGlass={isDarkGlass}
          onClose={() => setIsReviewOpen(false)}
          onSaveDraft={handleSaveDraft}
          onSaveSnapshot={handleSaveSnapshot}
          onDeferTasks={handleDeferTasks}
          onToggleTaskPriorityForDate={handleTogglePriorityForDate}
          onQuickAddTomorrowTask={handleQuickAddTomorrowTask}
          onToggleTaskComplete={handleToggleComplete}
        />
      )}

      {/* 数据同步、服务端快照恢复与 Google Drive (appDataFolder) 云备份模态窗 */}
      <GoogleDriveSyncModal
        isOpen={isDriveSyncModalOpen}
        onClose={() => setIsDriveSyncModalOpen(false)}
        isDarkGlass={isDarkGlass}
        activeClient={activeClientProfile}
        currentAppState={appState}
        onApplySyncedState={(nextState) => {
          isApplyingSyncedStateRef.current = true;
          setAppState(nextState);
        }}
        syncStatus={syncStatus}
        syncError={syncError}
        googleUser={googleUser}
        isSigningIn={isSigningInGoogle}
        onGoogleLogin={handleGoogleLogin}
        onGoogleLogout={handleGoogleLogout}
        onTriggerSyncNow={() => runSyncForActiveClient(appState, false)}
        onDeleteCloudDataConfirmed={handleDeleteCloudDataConfirmed}
        onShowToast={(msg) => showToast(msg)}
      />

      {/* 极简四标签偏好设置抽屉与壁纸选择器 */}
      <PreviewControls
        settings={appState.settings}
        isExpanded={isExpanded}
        sampleCount={sampleCount}
        storageAvailable={storageAvailable}
        storageError={storageError}
        categories={appState.categories}
        taskCountsByCategory={taskCountsByCategory}
        fullState={appState}
        onUpdateSettings={updateSettings}
        onToggleExpanded={() => changeExpanded(!isExpanded)}
        onClearSamples={handleClearSamples}
        onRestoreDefaults={handleRestoreDefaults}
        onAddCategory={handleAddCategory}
        onUpdateCategory={handleUpdateCategory}
        onDeleteCategory={handleDeleteCategory}
        onImportState={(newState) => {
          setAppState(newState);
          showToast('已成功导入备份数据');
        }}
        onOpenEveningReview={() => setIsReviewOpen(true)}
        onOpenDriveSync={() => setIsDriveSyncModalOpen(true)}
        onArchiveOldCompletedTasks={handleArchiveOldCompletedTasks}
        isSettingsOpen={showSettingsModal}
        onOpenSettings={() => openSettingsAtTab('appearance')}
        onCloseSettings={() => setShowSettingsModal(false)}
        isWallpaperOpen={showWallpaperModal}
        onOpenWallpaper={() => setShowWallpaperModal(true)}
        onCloseWallpaper={() => setShowWallpaperModal(false)}
        onSmartOrganizeCategories={() => handleSmartOrganizeCategories()}
        onTriggerDailyCheckin={() => ensureDailyCheckinTask(todayStr, true)}
        dailyMustDos={appState.dailyMustDos || []}
        onAddDailyMustDo={handleAddDailyMustDo}
        onToggleDailyMustDo={handleToggleDailyMustDo}
        onDeleteDailyMustDo={handleDeleteDailyMustDo}
        onSpawnDailyMustDosToday={() => handleSpawnDailyMustDosToday(true)}
        requestedTab={settingsInitialTab}
      />

      {/* 全局命令与自然语言速建面板 (Ctrl+K / Cmd+K) */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        isDarkGlass={isDarkGlass}
        todayStr={todayStr}
        activeDateStr={activeDate}
        tasks={appState.tasks}
        categories={appState.categories}
        soundEnabled={appState.settings.soundEnabled}
        ambientLabel={
          AMBIENT_SOUND_OPTIONS.find(
            (o) => o.key === (appState.settings.ambientSound ?? 'off')
          )?.shortLabel || '静音'
        }
        onCreateNaturalTask={handleCreateNaturalTask}
        onJumpToDate={(dateStr) => {
          setActiveDate(dateStr);
          if (!isExpanded) {
            changeExpanded(true);
          }
        }}
        onToggleTaskComplete={handleToggleComplete}
        onStartFocusTask={(task) => {
          handleStartFocus(task);
        }}
        onOpenFocusStudio={() => setIsFocusStudioOpen(true)}
        onOpenCalendar={() => setIsCalendarViewOpen(true)}
        onOpenEveningReview={() => setIsReviewOpen(true)}
        onOpenDriveSync={() => setIsDriveSyncModalOpen(true)}
        onOpenSettings={() => openSettingsAtTab('appearance')}
        onToggleThemePolarity={() => {
          const mode = appState.settings.windowBgMode ?? 'default';
          if (mode !== 'default') {
            const nextTone = isDarkGlass ? 'dark' : 'light';
            updateSettings({
              windowTextTone: nextTone,
              themeStyle: nextTone === 'light' ? 'dark-glass' : 'light-glass',
              autoTheme: false,
            });
          } else {
            const nextTheme = isDarkGlass ? 'light-glass' : 'dark-glass';
            updateSettings({
              themeStyle: nextTheme,
              autoTheme: false,
            });
          }
        }}
        onToggleSound={() =>
          updateSettings({ soundEnabled: !appState.settings.soundEnabled })
        }
        onCycleAmbientSound={handleCycleAmbientSound}
        onExportIcs={() => {
          void downloadIcsSchedule(appState).then((ok) => {
            showToast(
              ok
                ? '已导出 .ics 标准日历日程文件'
                : '导出 .ics 失败，请稍后重试'
            );
          });
        }}
        isMonkMode={isMonkMode}
        onToggleMonkMode={() => {
          setIsMonkMode((prev) => {
            const next = !prev;
            if (next) setMonkQueueIndex(0);
            return next;
          });
        }}
        onOpenRoutinePacks={() => setIsRoutinePacksOpen(true)}
        onOpenWeeklyWrapped={() => setIsWeeklyWrappedOpen(true)}
        onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
      />

      {/* 场景任务包（可复用一键模板库） */}
      <RoutinePacksModal
        isOpen={isRoutinePacksOpen}
        onClose={() => setIsRoutinePacksOpen(false)}
        isDarkGlass={isDarkGlass}
        activeDateStr={activeDate}
        todayStr={todayStr}
        packs={resolvedRoutinePacks}
        categories={appState.categories}
        tasksForActiveDate={tasksForActiveDate}
        onApplyPack={handleApplyRoutinePack}
        onAddPack={handleAddRoutinePack}
        onDeletePack={handleDeleteRoutinePack}
      />

      {/* 每周回顾画报（可通过 Cmd+K 唤起，支持 PNG 导出） */}
      <WeeklyWrappedModal
        isOpen={isWeeklyWrappedOpen}
        onClose={() => setIsWeeklyWrappedOpen(false)}
        isDarkGlass={isDarkGlass}
        todayStr={todayStr}
        tasks={appState.tasks}
        categories={appState.categories}
        reviews={appState.reviews}
        dailyFocusMetrics={dailyFocusMetrics}
      />

      {/* 键盘快捷键速查表 (?) */}
      <ShortcutCheatSheetModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
        isDarkGlass={isDarkGlass}
      />

      {/* 展开卡片或 Bento 工作台模式下显示独立悬浮 KuroCat（桌面收起态已直接替代浮标，保证屏幕永远只有一只 KuroCat） */}
      {kuroCatPrefs.visible && (workspaceView === 'bento' || isExpanded) && (
        <React.Suspense fallback={null}><KuroCatCompanion
          mode="floating"
          prefs={kuroCatPrefs}
          onChangePrefs={setKuroCatPrefs}
          isDarkGlass={isDarkGlass}
          isFocusRunning={isFocusRunning}
          todayCompletedCount={
            appState.tasks.filter(
              (t) =>
                t.plannedDate === todayStr &&
                !t.isArchived &&
                t.status === 'completed'
            ).length
          }
          soundEnabled={appState.settings.soundEnabled}
        /></React.Suspense>
      )}

      {/* 桌面底部精简 5 项启动坞（仅在经典桌面悬浮模式下展示，Bento 模式由 88px 左侧导航轨承载） */}
      {!isMonkMode && workspaceView === 'desktop' && (
        <DesktopQuickDock
          isDarkGlass={isDarkGlass}
          isFocusRunning={isFocusRunning}
          focusFormattedClock={formatFocusClock(focusRemainingSec)}
          syncStatus={syncStatus}
          isSettingsOpen={showSettingsModal}
          isCommandOpen={isCommandPaletteOpen}
          isFocusStudioOpen={isFocusStudioOpen}
          isCalendarOpen={isCalendarViewOpen}
          isReviewOpen={isReviewOpen}
          isDriveSyncOpen={isDriveSyncModalOpen}
          isRoutinePacksOpen={isRoutinePacksOpen}
          isKuroCatVisible={kuroCatPrefs.visible}
          isKuroCatClickThrough={kuroCatPrefs.clickThrough}
          hasSavedReviewToday={Boolean(appState.reviews[todayStr])}
          actionableCalendarCount={
            appState.tasks.filter(
              (t) =>
                !t.isArchived &&
                t.status === 'pending' &&
                t.plannedDate < todayStr
            ).length
          }
          hasNewEveningReviewDot={
            !appState.reviews[todayStr] &&
            seenReviewBadgeDate !== todayStr &&
            (currentHour >= 18 ||
              appState.tasks.some(
                (t) =>
                  t.plannedDate === todayStr &&
                  !t.isArchived &&
                  t.status === 'completed'
              ))
          }
          onOpenCommandPalette={() => {
            playCommandOpenSound(appState.settings.soundEnabled);
            setIsCommandPaletteOpen((prev) => !prev);
          }}
          onSwitchToBentoMode={() => {
            setWorkspaceView('bento');
            playToggleSound(appState.settings.soundEnabled);
          }}
          onOpenFocusStudio={() => {
            const next = !isFocusStudioOpen;
            setIsCalendarViewOpen(false);
            setIsReviewOpen(false);
            setIsDriveSyncModalOpen(false);
            setIsRoutinePacksOpen(false);
            setIsWeeklyWrappedOpen(false);
            setIsFocusStudioOpen(next);
          }}
          onOpenCalendar={() => {
            const next = !isCalendarViewOpen;
            setIsFocusStudioOpen(false);
            setIsReviewOpen(false);
            setIsDriveSyncModalOpen(false);
            setIsRoutinePacksOpen(false);
            setIsWeeklyWrappedOpen(false);
            setIsCalendarViewOpen(next);
          }}
          onOpenEveningReview={() => {
            const next = !isReviewOpen;
            setIsFocusStudioOpen(false);
            setIsCalendarViewOpen(false);
            setIsDriveSyncModalOpen(false);
            setIsRoutinePacksOpen(false);
            setIsWeeklyWrappedOpen(false);
            setIsReviewOpen(next);
          }}
          onToggleKuroCat={() => {
            if (!isExpanded) {
              clearHoverTimers();
              changeExpanded(true);
              playToggleSound(appState.settings.soundEnabled);
              return;
            }
            setKuroCatPrefs((prev) => {
              if (prev.visible && prev.clickThrough) {
                showToast('KuroCat 已恢复交互模式');
                return { ...prev, clickThrough: false };
              }
              const nextVisible = !prev.visible;
              showToast(nextVisible ? 'KuroCat 桌宠已唤醒' : 'KuroCat 桌宠已收起');
              return { ...prev, visible: nextVisible, clickThrough: false };
            });
            playToggleSound(appState.settings.soundEnabled);
          }}
          onOpenRoutinePacks={() => {
            const next = !isRoutinePacksOpen;
            setIsFocusStudioOpen(false);
            setIsCalendarViewOpen(false);
            setIsReviewOpen(false);
            setIsDriveSyncModalOpen(false);
            setIsWeeklyWrappedOpen(false);
            setIsRoutinePacksOpen(next);
          }}
          onOpenShortcuts={() => setIsShortcutsModalOpen((prev) => !prev)}
          onOpenDriveSync={() => {
            const next = !isDriveSyncModalOpen;
            setIsFocusStudioOpen(false);
            setIsCalendarViewOpen(false);
            setIsReviewOpen(false);
            setIsRoutinePacksOpen(false);
            setIsWeeklyWrappedOpen(false);
            setIsDriveSyncModalOpen(next);
          }}
          onToggleSettings={() => {
            if (showSettingsModal) {
              setShowSettingsModal(false);
            } else {
              openSettingsAtTab('appearance');
            }
          }}
        />
      )}

      {/* 全清待办 / 惊喜时刻的轻量桌面庆祝礼花 */}
      <DesktopConfettiBurst
        burstKey={confettiState.key}
        originX={confettiState.x}
        originY={confettiState.y}
      />
    </div>
  );
}
