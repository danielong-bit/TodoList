import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Calendar,
  Check,
  Cloud,
  Download,
  FolderEdit,
  Headphones,
  Moon,
  Palette,
  Plus,
  Repeat,
  RotateCcw,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AMBIENT_SOUND_OPTIONS,
  AmbientSoundType,
  AppDataState,
  Category,
  CategoryIconKey,
  CATEGORY_COLOR_PRESETS,
  DailyMustDoRule,
  WALLPAPER_PRESET_ITEMS,
  WidgetSettings,
  createInitialAppState,
  getWindowEffectiveIsDarkGlass,
  isCompletedTaskOlderThan7Days,
  resolveCategoryColor,
} from '../types';
import { setAmbientAudioVolume, syncAmbientAudio } from '../sound';
import { validateAndNormalizeState } from '../storage';
import { downloadIcsSchedule } from '../apiClient';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from './CategoryIcon';

export type SettingsTabKey = 'appearance' | 'habits' | 'sound' | 'backup';

export interface PreviewControlsProps {
  settings: WidgetSettings;
  isExpanded: boolean;
  sampleCount: number;
  storageAvailable: boolean;
  storageError: string | null;
  categories: Category[];
  taskCountsByCategory: Record<string, number>;
  fullState: AppDataState;
  onUpdateSettings: (partial: Partial<WidgetSettings>) => void;
  onToggleExpanded: () => void;
  onClearSamples: () => void;
  onRestoreDefaults: () => void;
  onAddCategory: (name: string, icon?: CategoryIconKey, color?: string) => void;
  onUpdateCategory: (
    id: string,
    name: string,
    icon?: CategoryIconKey,
    color?: string
  ) => void;
  onDeleteCategory: (id: string) => { ok: boolean; reason?: string };
  onImportState: (newState: AppDataState) => void;
  onOpenEveningReview: () => void;
  onOpenDriveSync?: () => void;
  onArchiveOldCompletedTasks?: () => void;
  isSettingsOpen?: boolean;
  onOpenSettings?: () => void;
  onCloseSettings?: () => void;
  isWallpaperOpen?: boolean;
  onOpenWallpaper?: () => void;
  onCloseWallpaper?: () => void;
  onSmartOrganizeCategories?: () => void;
  onTriggerDailyCheckin?: () => void;
  dailyMustDos?: DailyMustDoRule[];
  onAddDailyMustDo?: (rule: {
    title: string;
    categoryId: string;
    startTime?: string;
    endTime?: string;
    isPriority?: boolean;
  }) => void;
  onToggleDailyMustDo?: (id: string) => void;
  onDeleteDailyMustDo?: (id: string) => void;
  onSpawnDailyMustDosToday?: () => void;
  requestedTab?: SettingsTabKey;
}

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={(e) => {
      e.stopPropagation();
      onChange(!checked);
    }}
    style={{
      backgroundColor: checked ? 'var(--accent)' : 'var(--track-bg)',
      borderColor: checked ? 'var(--accent)' : 'var(--border-color)',
    }}
    className="relative inline-flex h-[22px] w-[40px] shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus:outline-none"
  >
    <span
      className={`pointer-events-none inline-block h-[16px] w-[16px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? 'translate-x-[20px]' : 'translate-x-[2px]'
      }`}
    />
  </button>
);

const SETTINGS_TABS: Array<{
  key: SettingsTabKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'appearance',
    label: '外观与主题',
    subtitle: '明暗主题、昼夜氛围与桌面壁纸',
    icon: Palette,
  },
  {
    key: 'habits',
    label: '每日必做与分类',
    subtitle: '固定习惯规则与任务分类管理',
    icon: Repeat,
  },
  {
    key: 'sound',
    label: '音效与专注',
    subtitle: '环境白噪音、交互微音效与每日提醒',
    icon: Headphones,
  },
  {
    key: 'backup',
    label: '数据备份与重置',
    subtitle: '云端同步、本地 JSON / .ics 导出与重置',
    icon: Cloud,
  },
];

export const PreviewControls: React.FC<PreviewControlsProps> = ({
  settings,
  sampleCount,
  storageAvailable,
  storageError,
  categories,
  taskCountsByCategory,
  fullState,
  onUpdateSettings,
  onClearSamples,
  onRestoreDefaults,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onImportState,
  onOpenDriveSync,
  onArchiveOldCompletedTasks,
  isSettingsOpen,
  onCloseSettings,
  isWallpaperOpen,
  onCloseWallpaper,
  onSmartOrganizeCategories,
  onTriggerDailyCheckin,
  dailyMustDos = [],
  onAddDailyMustDo,
  onToggleDailyMustDo,
  onDeleteDailyMustDo,
  onSpawnDailyMustDosToday,
  requestedTab,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabKey>('appearance');
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  // Everyday Must-Do form state
  const [newMustDoTitle, setNewMustDoTitle] = useState('');
  const [newMustDoCategoryId, setNewMustDoCategoryId] = useState<string>(
    categories[1]?.id || categories[0]?.id || 'cat-life'
  );
  const [newMustDoStartTime, setNewMustDoStartTime] = useState('');
  const [newMustDoPriority, setNewMustDoPriority] = useState(false);

  // Category form state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] =
    useState<CategoryIconKey>('folder');
  const [newCategoryColor, setNewCategoryColor] = useState<string>(
    CATEGORY_COLOR_PRESETS[0]?.color || '#568568'
  );
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingCatIcon, setEditingCatIcon] =
    useState<CategoryIconKey>('folder');
  const [editingCatColor, setEditingCatColor] = useState<string>('#568568');

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const isAppOpen = Boolean(isSettingsOpen || isWallpaperOpen);
  const isDark = getWindowEffectiveIsDarkGlass(settings);

  useEffect(() => {
    if (isWallpaperOpen) {
      setActiveTab('appearance');
    } else if (isSettingsOpen && requestedTab) {
      setActiveTab(requestedTab);
    }
  }, [isWallpaperOpen, isSettingsOpen, requestedTab]);

  useEffect(() => {
    if (!isAppOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseSettings?.();
        onCloseWallpaper?.();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isAppOpen, onCloseSettings, onCloseWallpaper]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  if (!isAppOpen) return null;

  const handleClose = () => {
    setConfirmResetAll(false);
    onCloseSettings?.();
    onCloseWallpaper?.();
  };

  const oldCompletedCount = fullState.tasks.filter(
    (t) => !t.isArchived && isCompletedTaskOlderThan7Days(t)
  ).length;

  const handleExportJson = () => {
    try {
      const payload = JSON.stringify(fullState, null, 2);
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `quietdesk-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flashNotice('已导出本地 JSON 备份文件');
    } catch {
      flashNotice('导出失败，请稍后重试');
    }
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const normalized = validateAndNormalizeState(parsed);
        onImportState(normalized);
        flashNotice('已成功从本地备份恢复数据');
      } catch {
        flashNotice('备份文件格式无效，请选择 QuietDesk 导出的 JSON');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleResetAppearance = () => {
    const fresh = createInitialAppState().settings;
    onUpdateSettings({
      themeStyle: fresh.themeStyle,
      autoTheme: fresh.autoTheme,
      circadianAtmosphere: false,
      wallpaper: fresh.wallpaper,
      wallpaperDim: fresh.wallpaperDim,
      wallpaperBlur: 0,
      windowBgMode: 'default',
      showClock: true,
    });
    flashNotice('已将主题与壁纸外观恢复为默认设置');
  };

  const handleAmbientSelect = (sound: AmbientSoundType) => {
    onUpdateSettings({ ambientSound: sound });
    syncAmbientAudio(sound, settings.ambientVolume ?? 0.35, true);
  };

  const activeTabMeta =
    SETTINGS_TABS.find((t) => t.key === activeTab) || SETTINGS_TABS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QuietDesk 偏好设置"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-sm p-3 sm:p-5 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'var(--surface)',
          color: 'var(--ink)',
          border: 'var(--border)',
          borderRadius: 'var(--r)',
        }}
        className={`w-full max-w-[780px] h-[min(84vh,640px)] flex flex-col sm:flex-row overflow-hidden shadow-2xl animate-scaleIn ${
          isDark ? 'dark-native-inputs' : ''
        }`}
      >
        {/* Left Navigation (4 clean tabs) */}
        <aside
          style={{
            backgroundColor: 'var(--card-subtle)',
            borderColor: 'var(--border-color)',
          }}
          className="sm:w-[216px] shrink-0 border-b sm:border-b-0 sm:border-r p-3 sm:p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <div
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--ink-on-accent)',
                }}
                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
              >
                <Sliders className="w-3.5 h-3.5" />
              </div>
              <span className="text-[14px] font-bold tracking-tight">
                偏好设置
              </span>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="关闭设置"
              className="sm:hidden p-1.5 rounded-full cursor-pointer"
              style={{ color: 'var(--muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex sm:flex-col gap-1 overflow-x-auto sm:overflow-visible">
            {SETTINGS_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  style={{
                    backgroundColor: isActive ? 'var(--accent)' : 'transparent',
                    color: isActive ? 'var(--ink-on-accent)' : 'var(--ink)',
                  }}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0"
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div
            className="hidden sm:block mt-auto pt-3 border-t text-[11px] leading-relaxed"
            style={{
              borderColor: 'var(--border-color)',
              color: 'var(--muted)',
            }}
          >
            {storageAvailable ? (
              <span>本地自动持久化已启用</span>
            ) : (
              <span className="text-amber-600">
                {storageError || '浏览器本地存储受限'}
              </span>
            )}
          </div>
        </aside>

        {/* Right Content */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          <header
            style={{ borderColor: 'var(--border-color)' }}
            className="px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          >
            <div className="min-w-0">
              <h2 className="text-[16px] font-bold tracking-tight">
                {activeTabMeta.label}
              </h2>
              <p className="text-[12px] mt-0.5" style={{ color: 'var(--muted)' }}>
                {activeTabMeta.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="关闭设置"
              style={{
                backgroundColor: 'var(--card)',
                border: 'var(--border)',
                color: 'var(--muted)',
              }}
              className="hidden sm:inline-flex w-8 h-8 rounded-full items-center justify-center cursor-pointer transition-colors hover:opacity-80 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </header>

          {notice && (
            <div
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--ink)',
              }}
              className="mx-5 mt-3 px-3.5 py-2 rounded-full border text-[12px] font-medium flex items-center gap-2 shrink-0"
            >
              <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="truncate">{notice}</span>
            </div>
          )}

          <div
            className={`flex-1 overflow-y-auto p-5 space-y-4 ${
              isDark ? 'widget-scroll-dark' : 'widget-scroll'
            }`}
          >
            {/* ==================== TAB 1: 外观与主题 ==================== */}
            {activeTab === 'appearance' && (
              <>
                <section className="finesse-card p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[13.5px] font-semibold">色彩模式</div>
                      <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                        暖宣纸浅色 / 深夜书桌深色，全局实时切换
                      </div>
                    </div>
                    <div
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: 'var(--border)',
                      }}
                      className="inline-flex p-1 rounded-full gap-1"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            themeStyle: 'light-glass',
                            windowBgMode: 'default',
                            autoTheme: false,
                          })
                        }
                        style={{
                          backgroundColor: !isDark ? 'var(--accent)' : 'transparent',
                          color: !isDark ? 'var(--ink-on-accent)' : 'var(--muted)',
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer transition-colors"
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>日间</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            themeStyle: 'dark-glass',
                            windowBgMode: 'default',
                            autoTheme: false,
                          })
                        }
                        style={{
                          backgroundColor: isDark ? 'var(--accent)' : 'transparent',
                          color: isDark ? 'var(--ink-on-accent)' : 'var(--muted)',
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer transition-colors"
                      >
                        <Moon className="w-3.5 h-3.5" />
                        <span>夜间</span>
                      </button>
                    </div>
                  </div>

                  <div
                    className="pt-3 border-t flex items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div>
                      <div className="text-[13px] font-medium">
                        自动昼夜主题（晚间 19:00 切暗色）
                      </div>
                      <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                        按当地时间自动保护夜间用眼
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={Boolean(settings.autoTheme)}
                      onChange={(checked) =>
                        onUpdateSettings({ autoTheme: checked })
                      }
                      ariaLabel="自动昼夜主题"
                    />
                  </div>

                  <div
                    className="pt-3 border-t flex items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div>
                      <div className="text-[13px] font-medium">
                        经典桌面卡片顶部时钟
                      </div>
                      <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                        在经典桌面模式显示极简当前时间与日期
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.showClock ?? true}
                      onChange={(checked) =>
                        onUpdateSettings({ showClock: checked })
                      }
                      ariaLabel="显示顶部时钟"
                    />
                  </div>

                  <div
                    className="pt-3 border-t flex items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div>
                      <div className="text-[13px] font-medium">
                        桌面悬浮卡自动收起为 KuroCat
                      </div>
                      <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                        未固定时，鼠标离开卡片自动收起腾出视野
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={!settings.pinned}
                      onChange={(checked) =>
                        onUpdateSettings({ pinned: !checked })
                      }
                      ariaLabel="自动收起为桌宠"
                    />
                  </div>
                </section>

                {/* Wallpaper Presets for Classic Desktop Mode */}
                <section className="finesse-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[13.5px] font-semibold">
                        经典桌面背景壁纸
                      </div>
                      <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                        仅用于经典桌面悬浮卡片模式
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {WALLPAPER_PRESET_ITEMS.slice(0, 8).map((wp) => {
                      const active = settings.wallpaper === wp.key;
                      return (
                        <button
                          key={wp.key}
                          type="button"
                          onClick={() => onUpdateSettings({ wallpaper: wp.key })}
                          style={{
                            borderColor: active
                              ? 'var(--accent)'
                              : 'var(--border-color)',
                          }}
                          className="group relative h-14 rounded-xl border-2 overflow-hidden text-left cursor-pointer transition-all"
                        >
                          {wp.imageUrl ? (
                            <img
                              src={wp.imageUrl}
                              alt={wp.label}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div
                              className={`w-full h-full ${wp.previewClass || 'bg-stone-700'}`}
                            />
                          )}
                          <div className="absolute inset-x-0 bottom-0 bg-black/50 px-1.5 py-0.5 text-[10px] font-medium text-white truncate">
                            {wp.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="pt-2.5 border-t flex items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <span className="text-[12px]" style={{ color: 'var(--muted)' }}>
                      护眼暗化遮罩 ({Math.round((settings.wallpaperDim ?? 0.12) * 100)}%)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={0.65}
                      step={0.05}
                      value={settings.wallpaperDim ?? 0.12}
                      onChange={(e) =>
                        onUpdateSettings({ wallpaperDim: Number(e.target.value) })
                      }
                      className="w-36 accent-[var(--accent)] cursor-pointer"
                    />
                  </div>
                </section>
              </>
            )}

            {/* ==================== TAB 2: 每日必做与分类 ==================== */}
            {activeTab === 'habits' && (
              <>
                <section className="finesse-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[13.5px] font-semibold">
                        每日必做习惯 (Everyday Must-Do)
                      </div>
                      <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                        每天自动同步至今日待办，培养安静稳定的日常节律
                      </div>
                    </div>
                    {onSpawnDailyMustDosToday && dailyMustDos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onSpawnDailyMustDosToday();
                          flashNotice('已将启用的每日必做同步至今日待办');
                        }}
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                          border: '1px solid var(--accent-border)',
                        }}
                        className="px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer shrink-0"
                      >
                        同步今日
                      </button>
                    )}
                  </div>

                  {onAddDailyMustDo && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const title = newMustDoTitle.trim();
                        if (!title) return;
                        onAddDailyMustDo({
                          title,
                          categoryId:
                            newMustDoCategoryId || categories[0]?.id || 'cat-life',
                          startTime: newMustDoStartTime || undefined,
                          isPriority: newMustDoPriority,
                        });
                        setNewMustDoTitle('');
                        setNewMustDoStartTime('');
                        setNewMustDoPriority(false);
                        flashNotice(`已添加每日必做「${title}」`);
                      }}
                      className="space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newMustDoTitle}
                          onChange={(e) => setNewMustDoTitle(e.target.value)}
                          placeholder="输入每天必做的事，如：喝 2L 水 / 冥想 10 分钟"
                          style={{
                            backgroundColor: 'var(--surface)',
                            border: 'var(--border)',
                            color: 'var(--ink)',
                          }}
                          className="flex-1 min-w-0 px-3 py-2 rounded-xl text-[12.5px] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={!newMustDoTitle.trim()}
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--ink-on-accent)',
                          }}
                          className="px-3.5 py-2 rounded-xl text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>添加</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap text-[12px]">
                        <select
                          value={newMustDoCategoryId}
                          onChange={(e) => setNewMustDoCategoryId(e.target.value)}
                          style={{
                            backgroundColor: 'var(--surface)',
                            border: 'var(--border)',
                            color: 'var(--ink)',
                          }}
                          className="px-2.5 py-1 rounded-lg text-[12px] focus:outline-none"
                        >
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="time"
                          value={newMustDoStartTime}
                          onChange={(e) => setNewMustDoStartTime(e.target.value)}
                          style={{
                            backgroundColor: 'var(--surface)',
                            border: 'var(--border)',
                            color: 'var(--ink)',
                          }}
                          className="px-2 py-1 rounded-lg text-[12px] font-mono-tabular focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setNewMustDoPriority((v) => !v)}
                          style={{
                            backgroundColor: newMustDoPriority
                              ? 'var(--accent-soft)'
                              : 'var(--surface)',
                            color: newMustDoPriority
                              ? 'var(--accent)'
                              : 'var(--muted)',
                            border: 'var(--border)',
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer"
                        >
                          <Star
                            className={`w-3 h-3 ${
                              newMustDoPriority ? 'fill-current' : ''
                            }`}
                          />
                          <span>设为重点</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {dailyMustDos.length === 0 ? (
                    <div
                      className="text-[12px] py-3 text-center rounded-xl"
                      style={{
                        backgroundColor: 'var(--surface)',
                        color: 'var(--muted)',
                      }}
                    >
                      暂无每日必做规则，可在上方直接添加
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {dailyMustDos.map((rule) => {
                        const cat = categories.find(
                          (c) => c.id === rule.categoryId
                        );
                        return (
                          <div
                            key={rule.id}
                            style={{
                              backgroundColor: 'var(--surface)',
                              border: 'var(--border)',
                            }}
                            className="px-3 py-2 rounded-xl flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor: resolveCategoryColor(
                                    cat?.color || '#568568',
                                    isDark
                                  ),
                                }}
                              />
                              <span
                                className={`text-[12.5px] font-medium truncate ${
                                  rule.enabled ? '' : 'opacity-50 line-through'
                                }`}
                              >
                                {rule.title}
                              </span>
                              {rule.startTime && (
                                <span
                                  className="text-[11px] font-mono-tabular shrink-0"
                                  style={{ color: 'var(--muted)' }}
                                >
                                  {rule.startTime}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {onToggleDailyMustDo && (
                                <ToggleSwitch
                                  checked={rule.enabled}
                                  onChange={() => onToggleDailyMustDo(rule.id)}
                                  ariaLabel={`启用 ${rule.title}`}
                                />
                              )}
                              {onDeleteDailyMustDo && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteDailyMustDo(rule.id)}
                                  aria-label={`删除 ${rule.title}`}
                                  className="p-1 rounded-lg hover:text-rose-500 cursor-pointer"
                                  style={{ color: 'var(--muted)' }}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Category Management */}
                <section className="finesse-card p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[13.5px] font-semibold">
                        任务分类管理 ({categories.length})
                      </div>
                      <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                        管理工作、生活、学习等项目分类与配色
                      </div>
                    </div>
                    {onSmartOrganizeCategories && (
                      <button
                        type="button"
                        onClick={() => {
                          onSmartOrganizeCategories();
                          flashNotice('已完成智能分类归整');
                        }}
                        style={{
                          backgroundColor: 'var(--surface)',
                          border: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                        <span>智能归类</span>
                      </button>
                    )}
                  </div>

                  {/* Add Category */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const clean = newCategoryName.trim();
                      if (!clean) return;
                      onAddCategory(clean, newCategoryIcon, newCategoryColor);
                      setNewCategoryName('');
                      flashNotice(`已创建分类「${clean}」`);
                    }}
                    className="space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="新分类名称（如：深度写作、运动健康）"
                        style={{
                          backgroundColor: 'var(--surface)',
                          border: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl text-[12.5px] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={!newCategoryName.trim()}
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--ink-on-accent)',
                        }}
                        className="px-3.5 py-2 rounded-xl text-[12.5px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>新建</span>
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {CATEGORY_COLOR_PRESETS.slice(0, 8).map((c) => (
                        <button
                          key={c.color}
                          type="button"
                          onClick={() => setNewCategoryColor(c.color)}
                          title={c.label}
                          style={{ backgroundColor: c.color }}
                          className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                            newCategoryColor === c.color
                              ? 'scale-115 ring-2 ring-offset-1 ring-[var(--ink)]'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </form>

                  {/* Category List */}
                  <div className="space-y-1.5">
                    {categories
                      .slice()
                      .sort((a, b) => a.order - b.order)
                      .map((cat) => {
                        const count = taskCountsByCategory[cat.id] || 0;
                        const isEditing = editingCatId === cat.id;

                        if (isEditing) {
                          return (
                            <div
                              key={cat.id}
                              style={{
                                backgroundColor: 'var(--surface)',
                                border: '1px solid var(--accent-border)',
                              }}
                              className="p-2.5 rounded-xl space-y-2"
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editingCatName}
                                  onChange={(e) =>
                                    setEditingCatName(e.target.value)
                                  }
                                  style={{
                                    backgroundColor: 'var(--card)',
                                    border: 'var(--border)',
                                    color: 'var(--ink)',
                                  }}
                                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-[12.5px] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingCatName.trim()) {
                                      onUpdateCategory(
                                        cat.id,
                                        editingCatName.trim(),
                                        editingCatIcon,
                                        editingCatColor
                                      );
                                      flashNotice('已更新分类');
                                    }
                                    setEditingCatId(null);
                                  }}
                                  style={{
                                    backgroundColor: 'var(--accent)',
                                    color: 'var(--ink-on-accent)',
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold cursor-pointer"
                                >
                                  保存
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCatId(null)}
                                  className="px-2 py-1.5 rounded-lg text-[11.5px] cursor-pointer"
                                  style={{ color: 'var(--muted)' }}
                                >
                                  取消
                                </button>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {CATEGORY_COLOR_PRESETS.slice(0, 8).map((c) => (
                                  <button
                                    key={c.color}
                                    type="button"
                                    onClick={() => setEditingCatColor(c.color)}
                                    style={{ backgroundColor: c.color }}
                                    className={`w-4 h-4 rounded-full cursor-pointer ${
                                      editingCatColor === c.color
                                        ? 'ring-2 ring-offset-1 ring-[var(--ink)]'
                                        : 'opacity-70'
                                    }`}
                                  />
                                ))}
                                <span
                                  className="mx-1 text-[10px]"
                                  style={{ color: 'var(--muted)' }}
                                >
                                  |
                                </span>
                                {CATEGORY_ICON_OPTIONS.slice(0, 8).map((opt) => (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => setEditingCatIcon(opt.key)}
                                    style={{
                                      backgroundColor:
                                        editingCatIcon === opt.key
                                          ? 'var(--accent-soft)'
                                          : 'transparent',
                                      color:
                                        editingCatIcon === opt.key
                                          ? 'var(--accent)'
                                          : 'var(--muted)',
                                    }}
                                    className="p-1 rounded-md cursor-pointer"
                                    title={opt.label}
                                  >
                                    <CategoryIcon
                                      icon={opt.key}
                                      className="w-3.5 h-3.5"
                                    />
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={cat.id}
                            style={{
                              backgroundColor: 'var(--surface)',
                              border: 'var(--border)',
                            }}
                            className="px-3 py-2 rounded-xl flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{
                                  backgroundColor: resolveCategoryColor(
                                    cat.color || '#568568',
                                    isDark
                                  ),
                                }}
                              />
                              {cat.icon && cat.icon !== 'none' && (
                                <CategoryIcon
                                  icon={cat.icon}
                                  className="w-3.5 h-3.5 opacity-75 shrink-0"
                                />
                              )}
                              <span className="text-[12.5px] font-medium truncate">
                                {cat.name}
                              </span>
                              <span
                                className="text-[11px] font-mono-tabular"
                                style={{ color: 'var(--muted)' }}
                              >
                                ({count})
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(cat.id);
                                  setEditingCatName(cat.name);
                                  setEditingCatIcon(cat.icon || 'folder');
                                  setEditingCatColor(cat.color || '#568568');
                                }}
                                aria-label={`编辑分类 ${cat.name}`}
                                className="p-1.5 rounded-lg cursor-pointer hover:opacity-80"
                                style={{ color: 'var(--muted)' }}
                              >
                                <FolderEdit className="w-3.5 h-3.5" />
                              </button>
                              {categories.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onDeleteCategory(cat.id);
                                    if (!res.ok && res.reason) {
                                      flashNotice(res.reason);
                                    } else {
                                      flashNotice(`已删除分类「${cat.name}」`);
                                    }
                                  }}
                                  aria-label={`删除分类 ${cat.name}`}
                                  className="p-1.5 rounded-lg cursor-pointer hover:text-rose-500"
                                  style={{ color: 'var(--muted)' }}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </section>
              </>
            )}

            {/* ==================== TAB 3: 音效与专注 ==================== */}
            {activeTab === 'sound' && (
              <>
                <section className="finesse-card p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {settings.soundEnabled ? (
                        <Volume2
                          className="w-4 h-4 shrink-0"
                          style={{ color: 'var(--accent)' }}
                        />
                      ) : (
                        <VolumeX
                          className="w-4 h-4 shrink-0"
                          style={{ color: 'var(--muted)' }}
                        />
                      )}
                      <div>
                        <div className="text-[13.5px] font-semibold">
                          勾选与操作微音效
                        </div>
                        <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                          完成任务、开启专注或切换界面时的轻柔声音反馈
                        </div>
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.soundEnabled}
                      onChange={(checked) =>
                        onUpdateSettings({ soundEnabled: checked })
                      }
                      ariaLabel="勾选与操作微音效"
                    />
                  </div>

                  <div
                    className="pt-3 border-t flex items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div>
                      <div className="text-[13px] font-medium">
                        每日 09:00 晨间打卡提示
                      </div>
                      <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                        提醒快速勾选今日重点与每日必做事项
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {onTriggerDailyCheckin && (
                        <button
                          type="button"
                          onClick={onTriggerDailyCheckin}
                          style={{
                            backgroundColor: 'var(--surface)',
                            border: 'var(--border)',
                            color: 'var(--ink)',
                          }}
                          className="px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer"
                        >
                          试播提示
                        </button>
                      )}
                      <ToggleSwitch
                        checked={settings.dailyCheckinEnabled ?? true}
                        onChange={(checked) =>
                          onUpdateSettings({ dailyCheckinEnabled: checked })
                        }
                        ariaLabel="每日打卡提醒"
                      />
                    </div>
                  </div>
                </section>

                <section className="finesse-card p-4 space-y-3.5">
                  <div>
                    <div className="text-[13.5px] font-semibold">
                      沉浸环境白噪音
                    </div>
                    <div className="text-[11.5px]" style={{ color: 'var(--muted)' }}>
                      在 Zen Focus Studio 或日常待办中随时开启陪伴白噪音
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {AMBIENT_SOUND_OPTIONS.map((opt) => {
                      const active = (settings.ambientSound || 'none') === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => handleAmbientSelect(opt.key)}
                          style={{
                            backgroundColor: active
                              ? 'var(--accent)'
                              : 'var(--surface)',
                            color: active ? 'var(--ink-on-accent)' : 'var(--ink)',
                            border: active ? '1px solid var(--accent)' : 'var(--border)',
                          }}
                          className="px-3 py-2.5 rounded-xl text-left cursor-pointer transition-all"
                        >
                          <div className="text-[12.5px] font-semibold">
                            {opt.label}
                          </div>
                          <div className="text-[10.5px] opacity-75 truncate">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="pt-2.5 border-t flex items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <span className="text-[12px]" style={{ color: 'var(--muted)' }}>
                      白噪音音量 ({Math.round((settings.ambientVolume ?? 0.35) * 100)}%)
                    </span>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={settings.ambientVolume ?? 0.35}
                      onChange={(e) => {
                        const vol = Number(e.target.value);
                        onUpdateSettings({ ambientVolume: vol });
                        setAmbientAudioVolume(vol);
                      }}
                      className="w-40 accent-[var(--accent)] cursor-pointer"
                    />
                  </div>
                </section>
              </>
            )}

            {/* ==================== TAB 4: 数据备份与重置 ==================== */}
            {activeTab === 'backup' && (
              <>
                <section className="finesse-card p-4 space-y-3">
                  <div className="text-[13.5px] font-semibold">
                    云端同步与日程导出
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {onOpenDriveSync && (
                      <button
                        type="button"
                        onClick={() => {
                          handleClose();
                          onOpenDriveSync();
                        }}
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--ink-on-accent)',
                        }}
                        className="px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Cloud className="w-4 h-4" />
                        <span>Google Drive 云端同步</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        void downloadIcsSchedule(fullState);
                        flashNotice('已导出 .ics 标准日历排程文件');
                      }}
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: 'var(--border)',
                        color: 'var(--ink)',
                      }}
                      className="px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Calendar className="w-4 h-4" />
                      <span>导出 .ics 日历文件</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleExportJson}
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: 'var(--border)',
                        color: 'var(--ink)',
                      }}
                      className="px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>导出 JSON 本地备份</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: 'var(--border)',
                        color: 'var(--ink)',
                      }}
                      className="px-3.5 py-2.5 rounded-xl text-[12.5px] font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4" />
                      <span>从 JSON 备份恢复</span>
                    </button>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept="application/json"
                      className="hidden"
                      onChange={handleImportJson}
                    />
                  </div>
                </section>

                <section className="finesse-card p-4 space-y-3">
                  <div className="text-[13.5px] font-semibold">整理与重置</div>

                  {onArchiveOldCompletedTasks && (
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-[12.5px] font-medium">
                          归档 7 天前的已完成事项
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
                          当前有 {oldCompletedCount} 项超过 7 天的已完成任务
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={oldCompletedCount === 0}
                        onClick={() => {
                          onArchiveOldCompletedTasks();
                          flashNotice('已完成归档清理');
                        }}
                        style={{
                          backgroundColor: 'var(--surface)',
                          border: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                        className="px-3 py-1.5 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>立即归档</span>
                      </button>
                    </div>
                  )}

                  {sampleCount > 0 && (
                    <div
                      className="pt-3 border-t flex items-center justify-between gap-3"
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      <div>
                        <div className="text-[12.5px] font-medium">
                          清理初始示例任务 ({sampleCount} 项)
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
                          保留您自己新建的任务与分类
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClearSamples();
                          flashNotice('已清理所有示例任务');
                        }}
                        style={{
                          backgroundColor: 'var(--surface)',
                          border: 'var(--border)',
                          color: 'var(--ink)',
                        }}
                        className="px-3 py-1.5 rounded-full text-[11.5px] font-medium cursor-pointer shrink-0"
                      >
                        清理示例
                      </button>
                    </div>
                  )}

                  <div
                    className="pt-3 border-t flex items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div>
                      <div className="text-[12.5px] font-medium">
                        恢复默认外观与主题
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
                        重置主题与壁纸设置，不删除任务数据
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetAppearance}
                      style={{
                        backgroundColor: 'var(--surface)',
                        border: 'var(--border)',
                        color: 'var(--ink)',
                      }}
                      className="px-3 py-1.5 rounded-full text-[11.5px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>重置外观</span>
                    </button>
                  </div>

                  <div
                    className="pt-3 border-t flex items-center justify-between gap-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div>
                      <div className="text-[12.5px] font-medium text-rose-600 dark:text-rose-400">
                        全部重置至出厂状态
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--muted)' }}>
                        清空当前全部本地任务、复盘与偏好（建议先导出备份）
                      </div>
                    </div>
                    {!confirmResetAll ? (
                      <button
                        type="button"
                        onClick={() => setConfirmResetAll(true)}
                        className="px-3 py-1.5 rounded-full text-[11.5px] font-semibold border border-rose-500/35 text-rose-600 dark:text-rose-400 cursor-pointer shrink-0"
                      >
                        重置全部
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmResetAll(false);
                            onRestoreDefaults();
                            handleClose();
                          }}
                          className="px-3 py-1.5 rounded-full text-[11.5px] font-semibold bg-rose-600 text-white inline-flex items-center gap-1 cursor-pointer"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>确认清空</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResetAll(false)}
                          className="px-2.5 py-1.5 rounded-full text-[11.5px] cursor-pointer"
                          style={{ color: 'var(--muted)' }}
                        >
                          取消
                        </button>
                      </div>
                    )}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
