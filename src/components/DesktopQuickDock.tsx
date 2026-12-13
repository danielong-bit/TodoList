import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Calendar,
  Cat,
  Check,
  Cloud,
  Command,
  Keyboard,
  Layers,
  LayoutDashboard,
  MoreHorizontal,
  Sliders,
  Sparkles,
  Timer,
} from 'lucide-react';
import { SyncStatusState } from '../googleDriveSync';
import { FLUID_SPRING_SNAPPY } from '../utils/fluidSpring';
import { NotificationBadge, formatBadgeCount } from './NotificationBadge';

interface DesktopQuickDockProps {
  isDarkGlass: boolean;
  isFocusRunning: boolean;
  focusFormattedClock: string;
  syncStatus: SyncStatusState;
  isSettingsOpen: boolean;
  isCommandOpen?: boolean;
  isFocusStudioOpen?: boolean;
  isCalendarOpen?: boolean;
  isReviewOpen?: boolean;
  isDriveSyncOpen?: boolean;
  isRoutinePacksOpen?: boolean;
  isKuroCatVisible?: boolean;
  isKuroCatClickThrough?: boolean;
  hasSavedReviewToday?: boolean;
  actionableCalendarCount?: number;
  hasNewEveningReviewDot?: boolean;
  onOpenCommandPalette: () => void;
  onOpenFocusStudio: () => void;
  onOpenCalendar: () => void;
  onOpenEveningReview: () => void;
  onOpenRoutinePacks?: () => void;
  onToggleKuroCat?: () => void;
  onOpenShortcuts?: () => void;
  onOpenDriveSync: () => void;
  onToggleSettings: () => void;
  onSwitchToBentoMode?: () => void;
}

export const DesktopQuickDock: React.FC<DesktopQuickDockProps> = ({
  isDarkGlass,
  isFocusRunning,
  focusFormattedClock,
  syncStatus,
  isSettingsOpen,
  isCommandOpen = false,
  isFocusStudioOpen = false,
  isCalendarOpen = false,
  isReviewOpen = false,
  isDriveSyncOpen = false,
  isRoutinePacksOpen = false,
  isKuroCatVisible = false,
  isKuroCatClickThrough = false,
  hasSavedReviewToday = false,
  actionableCalendarCount = 0,
  hasNewEveningReviewDot = false,
  onOpenCommandPalette,
  onOpenFocusStudio,
  onOpenCalendar,
  onOpenEveningReview,
  onOpenRoutinePacks,
  onToggleKuroCat,
  onOpenShortcuts,
  onOpenDriveSync,
  onToggleSettings,
  onSwitchToBentoMode,
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const moreWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMoreOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreWrapRef.current && !moreWrapRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMoreOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isMoreOpen]);

  const secondaryItems = [
    onOpenRoutinePacks
      ? {
          id: 'packs',
          label: '场景任务包',
          shortcut: '模板',
          icon: Layers,
          active: isRoutinePacksOpen,
          onClick: onOpenRoutinePacks,
        }
      : null,
    {
      id: 'sync',
      label: syncStatus === 'failed' ? '云端备份（异常）' : '云端备份与导出',
      shortcut: '.ics',
      icon: Cloud,
      active: isDriveSyncOpen,
      alert: syncStatus === 'failed',
      hasDot: syncStatus === 'failed' && !isDriveSyncOpen,
      onClick: onOpenDriveSync,
    },
    onOpenShortcuts
      ? {
          id: 'shortcuts',
          label: '快捷键速查',
          shortcut: '?',
          icon: Keyboard,
          active: false,
          onClick: onOpenShortcuts,
        }
      : null,
    {
      id: 'settings',
      label: '偏好设置',
      shortcut: '',
      icon: Sliders,
      active: isSettingsOpen,
      onClick: onToggleSettings,
    },
  ].filter(Boolean) as Array<{
    id: string;
    label: string;
    shortcut: string;
    icon: React.ComponentType<{ className?: string }>;
    active: boolean;
    alert?: boolean;
    hasDot?: boolean;
    onClick: () => void;
  }>;

  const hasSecondaryActive =
    isRoutinePacksOpen || isDriveSyncOpen || isSettingsOpen;

  return (
    <nav
      aria-label="经典桌面快捷坞"
      onMouseDown={(e) => e.stopPropagation()}
      style={{
        backgroundColor: 'var(--card)',
        color: 'var(--ink)',
        border: 'var(--border)',
      }}
      className="fixed bottom-3.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 max-w-[calc(100vw-24px)] px-2 py-1.5 rounded-full shadow-lg transition-colors"
    >
      {/* 1. 工作台 (Bento) */}
      {onSwitchToBentoMode && (
        <button
          type="button"
          onClick={onSwitchToBentoMode}
          title="切换至 Bento 今日工作台"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--ink-on-accent)',
          }}
          className="px-3 py-1.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 transition-transform cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
        >
          <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
          <span>工作台</span>
        </button>
      )}

      {/* 2. 专注 */}
      <button
        type="button"
        onClick={onOpenFocusStudio}
        aria-pressed={isFocusStudioOpen}
        title="Zen Focus Studio 沉浸专注 (Alt+F)"
        style={
          isFocusStudioOpen || isFocusRunning
            ? {
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }
            : { color: 'var(--ink)' }
        }
        className="px-2.5 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:bg-[var(--card-hover)]"
      >
        <Timer className="w-3.5 h-3.5 shrink-0" />
        <span className={isFocusRunning ? 'font-mono-tabular font-semibold' : undefined}>
          {isFocusRunning ? focusFormattedClock : '专注'}
        </span>
      </button>

      {/* 3. 日历 */}
      <button
        type="button"
        onClick={onOpenCalendar}
        aria-pressed={isCalendarOpen}
        title={
          actionableCalendarCount > 0
            ? `全月日历排程 · ${formatBadgeCount(actionableCalendarCount)} 项逾期 (Alt+C)`
            : '全月日历排程 (Alt+C)'
        }
        style={
          isCalendarOpen
            ? { backgroundColor: 'var(--accent)', color: 'var(--ink-on-accent)' }
            : { color: 'var(--ink)' }
        }
        className="relative px-2.5 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:bg-[var(--card-hover)]"
      >
        <Calendar className="w-3.5 h-3.5 shrink-0" />
        <span>日历</span>
        <NotificationBadge
          variant="count"
          count={actionableCalendarCount}
          show={!isCalendarOpen && actionableCalendarCount > 0}
          isDarkGlass={isDarkGlass}
          topOffset={-5}
          rightOffset={-2}
          ariaLabel={`${formatBadgeCount(actionableCalendarCount)} 项逾期任务`}
        />
      </button>

      {/* 4. 复盘 */}
      <button
        type="button"
        onClick={onOpenEveningReview}
        aria-pressed={isReviewOpen}
        title="晚间复盘与明日计划 (Alt+R)"
        style={
          isReviewOpen
            ? { backgroundColor: 'var(--accent)', color: 'var(--ink-on-accent)' }
            : { color: 'var(--ink)' }
        }
        className="relative px-2.5 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:bg-[var(--card-hover)]"
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        <span>复盘</span>
        {hasSavedReviewToday && (
          <Check
            className="w-3 h-3 stroke-[2.6] shrink-0"
            style={{ color: isReviewOpen ? 'var(--ink-on-accent)' : 'var(--calm)' }}
          />
        )}
        <NotificationBadge
          variant="dot"
          show={hasNewEveningReviewDot && !isReviewOpen && !hasSavedReviewToday}
          isDarkGlass={isDarkGlass}
          topOffset={2}
          rightOffset={2}
          ariaLabel="今日晚间复盘可生成"
        />
      </button>

      {/* 5. KuroCat */}
      {onToggleKuroCat && (
        <button
          type="button"
          onClick={onToggleKuroCat}
          aria-pressed={isKuroCatVisible}
          title={
            isKuroCatVisible && isKuroCatClickThrough
              ? 'KuroCat 穿透中 · 点击恢复交互'
              : isKuroCatVisible
              ? '收起 KuroCat 桌宠'
              : '召唤 KuroCat 桌宠'
          }
          style={
            isKuroCatVisible
              ? { backgroundColor: 'var(--calm-soft)', color: 'var(--calm)' }
              : { color: 'var(--ink)' }
          }
          className="px-2.5 py-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:bg-[var(--card-hover)]"
        >
          <Cat className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">
            {isKuroCatVisible && isKuroCatClickThrough ? '穿透中' : 'KuroCat'}
          </span>
        </button>
      )}

      <span
        aria-hidden="true"
        className="w-[1px] h-4 mx-0.5 shrink-0"
        style={{ backgroundColor: 'var(--border-color)' }}
      />

      {/* Compact Cmd+K Trigger */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        aria-pressed={isCommandOpen}
        title="全局命令面板与自然语言速建 (Cmd/Ctrl+K)"
        style={
          isCommandOpen
            ? { backgroundColor: 'var(--accent)', color: 'var(--ink-on-accent)' }
            : { color: 'var(--muted)' }
        }
        className="px-2 py-1.5 rounded-full text-[11.5px] font-mono-tabular font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0 hover:bg-[var(--card-hover)]"
      >
        <Command className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">⌘K</span>
      </button>

      {/* Compact Utility Menu (Scene Packs / Backup / Shortcuts / Settings) */}
      <div ref={moreWrapRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setIsMoreOpen((v) => !v)}
          aria-expanded={isMoreOpen}
          aria-haspopup="menu"
          title="场景包、云备份、快捷键与设置"
          style={
            isMoreOpen || hasSecondaryActive
              ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
              : { color: 'var(--muted)' }
          }
          className="relative p-1.5 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer hover:bg-[var(--card-hover)]"
        >
          <MoreHorizontal className="w-4 h-4 shrink-0" />
          <NotificationBadge
            variant="dot"
            show={!isMoreOpen && syncStatus === 'failed' && !isDriveSyncOpen}
            isDarkGlass={isDarkGlass}
            topOffset={2}
            rightOffset={2}
            ariaLabel="云端同步异常"
          />
        </button>

        <AnimatePresence>
          {isMoreOpen && (
            <motion.div
              role="menu"
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={FLUID_SPRING_SNAPPY}
              style={{
                backgroundColor: 'var(--card)',
                color: 'var(--ink)',
                border: 'var(--border)',
              }}
              className="absolute bottom-full right-0 mb-2.5 w-48 p-1.5 rounded-2xl shadow-xl z-50"
            >
              {secondaryItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsMoreOpen(false);
                      item.onClick();
                    }}
                    style={
                      item.active
                        ? {
                            backgroundColor: 'var(--accent)',
                            color: 'var(--ink-on-accent)',
                          }
                        : undefined
                    }
                    className="w-full px-2.5 py-2 rounded-xl text-[12px] font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer hover:bg-[var(--card-hover)]"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.shortcut && (
                      <span className="text-[11px] font-mono-tabular opacity-60 shrink-0">
                        {item.shortcut}
                      </span>
                    )}
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </nav>
  );
};
