import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { BuoyPresetId, WidgetSettings } from '../types';
import { NotificationBadge, formatBadgeCount } from './NotificationBadge';

interface BuoyPresetSvgProps {
  presetId: BuoyPresetId;
  size: number;
}

export const BuoyPresetSvg: React.FC<BuoyPresetSvgProps> = ({ presetId, size }) => {
  switch (presetId) {
    case 'cockroach':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Long sweeping antennae */}
          <path
            d="M15 9.5C12.5 5 8.5 3.5 4.5 4.2"
            stroke="#5C2D16"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M21 9.5C23.5 5 27.5 3.5 31.5 4.2"
            stroke="#5C2D16"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Six articulated legs */}
          <path
            d="M12 15L6.5 12.5L4.5 15M11.5 20L5.5 20.5L3.8 23.5M12.5 25.5L7.5 28.5L6.5 31.5"
            stroke="#5C2D16"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M24 15L29.5 12.5L31.5 15M24.5 20L30.5 20.5L32.2 23.5M23.5 25.5L28.5 28.5L29.5 31.5"
            stroke="#5C2D16"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Abdomen & wing carapace */}
          <ellipse cx="18" cy="21.5" rx="7.2" ry="10.2" fill="#8D4420" stroke="#4A200D" strokeWidth="1.4" />
          {/* Wing seam & subtle segment stripes */}
          <path d="M18 14.5V31.3" stroke="#53230F" strokeWidth="1.1" strokeLinecap="round" />
          <path d="M13 21.5C14.8 22.3 16.4 22.5 18 22.5C19.6 22.5 21.2 22.3 23 21.5" stroke="#6E3114" strokeWidth="1" strokeLinecap="round" />
          <path d="M13.5 25.5C15.1 26.2 16.5 26.4 18 26.4C19.5 26.4 20.9 26.2 22.5 25.5" stroke="#6E3114" strokeWidth="1" strokeLinecap="round" />
          {/* Glossy thorax shield */}
          <ellipse cx="18" cy="13" rx="5.2" ry="4" fill="#A9582D" stroke="#4A200D" strokeWidth="1.3" />
          {/* Carapace highlight */}
          <ellipse cx="15.7" cy="19.5" rx="1.6" ry="3.8" transform="rotate(-8 15.7 19.5)" fill="#C6784B" opacity="0.55" />
          {/* Head & expressive eyes */}
          <circle cx="18" cy="9.8" r="3.1" fill="#6F3216" stroke="#4A200D" strokeWidth="1.2" />
          <circle cx="16.7" cy="9.5" r="0.95" fill="#FFFDF8" />
          <circle cx="19.3" cy="9.5" r="0.95" fill="#FFFDF8" />
          <circle cx="16.8" cy="9.5" r="0.45" fill="#1E1410" />
          <circle cx="19.2" cy="9.5" r="0.45" fill="#1E1410" />
        </svg>
      );

    case 'cat':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path
            d="M8.5 15L7 6.5L14 10.5C15.3 10.1 16.6 10 18 10C19.4 10 20.7 10.1 22 10.5L29 6.5L27.5 15C29.4 17 30.5 19.5 30.5 22.2C30.5 27.9 24.9 31.5 18 31.5C11.1 31.5 5.5 27.9 5.5 22.2C5.5 19.5 6.6 17 8.5 15Z"
            fill="#F6C88F"
            stroke="#593B1F"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M9.6 13.5L8.9 9.2L12.6 11.4" fill="#F29B9B" />
          <path d="M26.4 13.5L27.1 9.2L23.4 11.4" fill="#F29B9B" />
          <circle cx="13.5" cy="20" r="1.6" fill="#2A2018" />
          <circle cx="22.5" cy="20" r="1.6" fill="#2A2018" />
          <circle cx="14" cy="19.4" r="0.55" fill="#FFFFFF" />
          <circle cx="23" cy="19.4" r="0.55" fill="#FFFFFF" />
          <path d="M16.6 22.5L18 23.8L19.4 22.5H16.6Z" fill="#EA7B7B" />
          <path d="M15.5 24.8C16.4 25.8 17.5 25.4 18 24.3C18.5 25.4 19.6 25.8 20.5 24.8" stroke="#593B1F" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M5 21H9.5M5 23.5H9.2M26.5 21H31M26.8 23.5H31" stroke="#593B1F" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'frog':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" fill="#7AC75C" stroke="#285923" strokeWidth="1.5" />
          <circle cx="24" cy="12" r="4.5" fill="#7AC75C" stroke="#285923" strokeWidth="1.5" />
          <ellipse cx="18" cy="22" rx="12" ry="9" fill="#7AC75C" stroke="#285923" strokeWidth="1.5" />
          <ellipse cx="18" cy="25" rx="8.5" ry="5" fill="#CDEEA8" />
          <circle cx="12" cy="12" r="2.3" fill="#FFFFFF" />
          <circle cx="24" cy="12" r="2.3" fill="#FFFFFF" />
          <circle cx="12.3" cy="12" r="1.15" fill="#182216" />
          <circle cx="23.7" cy="12" r="1.15" fill="#182216" />
          <ellipse cx="10.2" cy="21" rx="1.8" ry="1" fill="#F49A9A" opacity="0.7" />
          <ellipse cx="25.8" cy="21" rx="1.8" ry="1" fill="#F49A9A" opacity="0.7" />
          <path d="M13.5 21.5C15.5 23.5 20.5 23.5 22.5 21.5" stroke="#285923" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'capybara':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <ellipse cx="10.5" cy="12" rx="2.6" ry="3.2" fill="#9A7152" stroke="#4D3321" strokeWidth="1.3" />
          <ellipse cx="25.5" cy="12" rx="2.6" ry="3.2" fill="#9A7152" stroke="#4D3321" strokeWidth="1.3" />
          <rect x="7" y="11" width="22" height="19" rx="9" fill="#B5855E" stroke="#4D3321" strokeWidth="1.5" />
          {/* Tangerine on head! */}
          <circle cx="18" cy="9" r="3.4" fill="#F97316" stroke="#9A3412" strokeWidth="1.2" />
          <path d="M18 5.5C19 4.5 20.5 4.5 21 5.4" stroke="#16A34A" strokeWidth="1.4" strokeLinecap="round" />
          {/* Calm sleepy eyes */}
          <path d="M11.5 18.5H14.3M21.7 18.5H24.5" stroke="#332114" strokeWidth="1.7" strokeLinecap="round" />
          {/* Snout */}
          <ellipse cx="18" cy="23.5" rx="5.2" ry="3.5" fill="#8C6040" />
          <circle cx="16.2" cy="22.8" r="0.8" fill="#2A190E" />
          <circle cx="19.8" cy="22.8" r="0.8" fill="#2A190E" />
          <path d="M18 24V25.5M16.6 25.5C17.4 26.2 18.6 26.2 19.4 25.5" stroke="#2A190E" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'shiba':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M8 14L7 6L14 10L8 14Z" fill="#E08F44" stroke="#5B3517" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M28 14L29 6L22 10L28 14Z" fill="#E08F44" stroke="#5B3517" strokeWidth="1.4" strokeLinejoin="round" />
          <circle cx="18" cy="20.5" r="10.5" fill="#EA9B4E" stroke="#5B3517" strokeWidth="1.5" />
          <path d="M9.5 22C9.5 27.2 13.5 30.8 18 30.8C22.5 30.8 26.5 27.2 26.5 22C24 20.5 21.5 21 18 21C14.5 21 12 20.5 9.5 22Z" fill="#FFF7EB" />
          <ellipse cx="14" cy="17" rx="1.6" ry="1.1" fill="#FFF7EB" />
          <ellipse cx="22" cy="17" rx="1.6" ry="1.1" fill="#FFF7EB" />
          <circle cx="13.8" cy="19.2" r="1.4" fill="#2B1C10" />
          <circle cx="22.2" cy="19.2" r="1.4" fill="#2B1C10" />
          <ellipse cx="18" cy="22.6" rx="2" ry="1.4" fill="#2B1C10" />
          <path d="M16 25.3C17 26.2 17.6 25.7 18 24.5C18.4 25.7 19 26.2 20 25.3" stroke="#5B3517" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case 'duck':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M16 7.5C16.5 5 18.5 4.2 19.8 5.2C20.5 5.8 20 7.2 19 8" stroke="#D97706" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="18" cy="19.5" r="10.8" fill="#FDE047" stroke="#A16207" strokeWidth="1.5" />
          <circle cx="13.5" cy="17.8" r="1.5" fill="#1F1A11" />
          <circle cx="22.5" cy="17.8" r="1.5" fill="#1F1A11" />
          <circle cx="14" cy="17.2" r="0.5" fill="#FFFFFF" />
          <circle cx="23" cy="17.2" r="0.5" fill="#FFFFFF" />
          <ellipse cx="10.8" cy="20.5" rx="1.8" ry="1" fill="#FB7185" opacity="0.65" />
          <ellipse cx="25.2" cy="20.5" rx="1.8" ry="1" fill="#FB7185" opacity="0.65" />
          <ellipse cx="18" cy="22" rx="4.8" ry="2.6" fill="#FB923C" stroke="#9A3412" strokeWidth="1.3" />
        </svg>
      );

    case 'ghost':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path
            d="M8.5 18C8.5 11.4 12.8 6.5 18 6.5C23.2 6.5 27.5 11.4 27.5 18V29.5L24.2 26.8L21 29.5L18 26.8L15 29.5L11.8 26.8L8.5 29.5V18Z"
            fill="#F8FAFC"
            stroke="#475569"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="14.5" cy="17.5" r="1.8" fill="#1E293B" />
          <circle cx="21.5" cy="17.5" r="1.8" fill="#1E293B" />
          <ellipse cx="18" cy="21.6" rx="1.6" ry="2" fill="#FDA4AF" stroke="#475569" strokeWidth="1" />
        </svg>
      );

    case 'alien':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <rect x="11" y="6" width="3" height="3" fill="#8B5CF6" />
          <rect x="22" y="6" width="3" height="3" fill="#8B5CF6" />
          <rect x="14" y="9" width="2" height="3" fill="#8B5CF6" />
          <rect x="20" y="9" width="2" height="3" fill="#8B5CF6" />
          <rect x="8" y="12" width="20" height="12" rx="2" fill="#7C3AED" />
          <rect x="5" y="16" width="3" height="7" rx="1" fill="#7C3AED" />
          <rect x="28" y="16" width="3" height="7" rx="1" fill="#7C3AED" />
          <rect x="12" y="15.5" width="3.5" height="3.5" rx="0.6" fill="#34D399" />
          <rect x="20.5" y="15.5" width="3.5" height="3.5" rx="0.6" fill="#34D399" />
          <rect x="12" y="24" width="4" height="4" rx="1" fill="#6D28D9" />
          <rect x="20" y="24" width="4" height="4" rx="1" fill="#6D28D9" />
        </svg>
      );

    case 'flame':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path
            d="M18.6 5.5C19.2 10.5 25.5 13 26.5 19.8C27.2 25 23.4 30.2 18 30.2C12.6 30.2 9.2 25.7 9.6 20.2C9.9 15.8 13.4 13.4 14 10.8C15.5 12 16 13.8 16 13.8C16.2 10.5 17.5 7.8 18.6 5.5Z"
            fill="#F97316"
            stroke="#9A3412"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M18 16C19.6 18.6 22 20.5 22 23.6C22 26.3 20.2 28.2 18 28.2C15.8 28.2 14 26.3 14 23.6C14 20.8 16.5 18.8 18 16Z"
            fill="#FDE047"
          />
        </svg>
      );

    case 'boba':
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
          <path d="M21 5L18.5 13" stroke="#9D174D" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M11 13H25L23.2 29.5H12.8L11 13Z" fill="#FDE6C4" stroke="#78350F" strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="9.5" y="11" width="17" height="3.2" rx="1.6" fill="#F472B6" stroke="#831843" strokeWidth="1.3" />
          <circle cx="15" cy="25.8" r="1.4" fill="#3B2314" />
          <circle cx="18.2" cy="26.5" r="1.4" fill="#3B2314" />
          <circle cx="21" cy="25.5" r="1.4" fill="#3B2314" />
          <circle cx="16.6" cy="23.2" r="1.3" fill="#3B2314" />
          <circle cx="19.6" cy="23.1" r="1.3" fill="#3B2314" />
        </svg>
      );
  }
};

export interface BuoyMascotBadgeProps {
  settings: WidgetSettings;
  uncompletedCount: number;
  isDarkGlass: boolean;
  sizeOverride?: number;
  facingDir?: 'left' | 'right';
}

export const BuoyMascotAvatar: React.FC<BuoyMascotBadgeProps> = ({
  settings,
  uncompletedCount,
  isDarkGlass,
  sizeOverride,
  facingDir = 'right',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const mode = settings.buoyAvatarMode ?? 'default';
  const presetId = settings.buoyPresetId ?? 'cockroach';
  const emoji = settings.buoyCustomEmoji?.trim() || '🪳';
  const imageUrl = settings.buoyCustomImageUrl?.trim();
  const anim = settings.buoyAnimation ?? 'wiggle';
  const avatarSize = sizeOverride ?? settings.buoyAvatarSize ?? 24;

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  const animClass =
    mode === 'default'
      ? ''
      : anim === 'wiggle'
      ? 'buoy-anim-wiggle'
      : anim === 'float'
      ? 'buoy-anim-float'
      : anim === 'scurry'
      ? 'buoy-anim-scurry'
      : '';

  if (mode === 'default') {
    return (
      <span
        className={`w-[16px] h-[16px] rounded-[5px] border-[1.5px] flex items-center justify-center shrink-0 transition-colors ${
          uncompletedCount === 0
            ? isDarkGlass
              ? 'bg-white/90 border-white text-stone-900'
              : 'bg-[#2C2C29] border-[#2C2C29] text-white'
            : isDarkGlass
            ? 'border-stone-400 bg-white/10 group-hover/buoy:border-white'
            : 'border-[#33322E] bg-white/75 group-hover/buoy:border-[#141413]'
        }`}
      >
        {uncompletedCount === 0 ? (
          <Check className="w-2.5 h-2.5 stroke-[2.5]" />
        ) : (
          <span
            className={`w-1.5 h-1.5 rounded-[2px] transition-colors ${
              isDarkGlass
                ? 'bg-white/80 group-hover/buoy:bg-white'
                : 'bg-[#33322E] group-hover/buoy:bg-[#141413]'
            }`}
          />
        )}
      </span>
    );
  }

  const shouldFlip =
    facingDir === 'left' &&
    (mode === 'preset' || mode === 'image' || (mode === 'emoji' && emoji.length <= 2));

  return (
    <span
      style={{
        width: `${avatarSize}px`,
        height: `${avatarSize}px`,
        transform: shouldFlip ? 'scaleX(-1)' : undefined,
      }}
      className="relative inline-flex items-center justify-center shrink-0 select-none transition-transform duration-200"
    >
      <span
        style={{ width: `${avatarSize}px`, height: `${avatarSize}px` }}
        className={`relative inline-flex items-center justify-center ${animClass}`}
      >
      {mode === 'preset' && <BuoyPresetSvg presetId={presetId} size={avatarSize} />}

      {mode === 'emoji' && (
        <span
          style={{
            fontSize: `${Math.max(14, Math.round(avatarSize * (emoji.length > 2 ? 0.56 : 0.84)))}px`,
            lineHeight: 1,
          }}
          className="inline-flex items-center justify-center whitespace-nowrap"
        >
          {emoji}
        </span>
      )}

      {mode === 'image' && (
        imageUrl && !imgFailed ? (
          <img
            src={imageUrl}
            alt="Custom buoy avatar"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            style={{ width: `${avatarSize}px`, height: `${avatarSize}px` }}
            className={`rounded-lg object-contain pointer-events-none ${
              isDarkGlass ? 'qd-dark-img-dim' : ''
            }`}
          />
        ) : (
          <BuoyPresetSvg presetId={presetId} size={avatarSize} />
        )
      )}
      </span>
    </span>
  );
};

interface FloatingBuoyContentProps {
  settings: WidgetSettings;
  uncompletedCount: number;
  priorityCount: number;
  isDarkGlass: boolean;
  focusClockText?: string | null;
  isFocusRunning?: boolean;
  isDragging?: boolean;
  isRebounding?: boolean;
  isSnapped?: boolean;
  cardTextShadow?: string;
  renderBackdropLayers: (radiusCss: string, isBuoy?: boolean) => React.ReactNode;
  isPreview?: boolean;
  facingDir?: 'left' | 'right';
  speechBubbleText?: string | null;
  speechBelow?: boolean;
}

export const FloatingBuoySurface: React.FC<FloatingBuoyContentProps> = ({
  settings,
  uncompletedCount,
  priorityCount,
  isDarkGlass,
  focusClockText,
  isFocusRunning = false,
  isDragging = false,
  isRebounding = false,
  isSnapped = false,
  cardTextShadow,
  renderBackdropLayers,
  isPreview = false,
  facingDir = 'right',
  speechBubbleText = null,
  speechBelow = false,
}) => {
  const renderSpeechBubble = () => {
    if (!speechBubbleText) return null;
    return (
      <div
        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-40 px-2.5 py-1 rounded-xl text-[11px] font-medium whitespace-nowrap shadow-lg border animate-scaleIn ${
          speechBelow ? 'top-full mt-2' : 'bottom-full mb-2'
        } ${
          isDarkGlass
            ? 'bg-stone-900/95 text-stone-100 border-white/20'
            : 'bg-white/95 text-stone-800 border-stone-200/90'
        }`}
      >
        {speechBubbleText}
      </div>
    );
  };
  const shape = settings.buoyShape ?? 'pill';
  const avatarMode = settings.buoyAvatarMode ?? 'default';
  const baseAvatarSize = settings.buoyAvatarSize ?? 24;
  const customLabel = settings.buoyCustomLabel?.trim();
  const statusLabel = customLabel || (uncompletedCount === 0 ? 'Done' : 'To-do');

  // 纯桌面萌宠模式：把自定义图标/小强/图片放大显示为无框/轻光晕桌面挂件
  if (shape === 'mascot') {
    const petSize = Math.max(32, Math.min(48, baseAvatarSize + 10));
    return (
      <div
        style={{ textShadow: cardTextShadow }}
        className={`widget-drag-surface ${isPreview ? '' : 'widget-buoy-enter'} relative group/buoy p-2 rounded-[22px] inline-flex items-center justify-center cursor-grab active:cursor-grabbing ${
          isDarkGlass ? 'text-stone-100' : 'text-[#242320]'
        } ${
          isDragging
            ? 'widget-drag-active scale-105'
            : isRebounding
            ? 'widget-drag-rebound'
            : 'hover:scale-105 transition-transform duration-150'
        } ${
          isSnapped ? 'ring-2 ring-white/90' : ''
        }`}
      >
        {renderSpeechBubble()}
        <div
          className={`relative rounded-2xl p-1.5 border overflow-hidden ${
            isDarkGlass
              ? 'border-white/25 shadow-[0_10px_24px_rgba(0,0,0,0.42)]'
              : 'border-white/90 shadow-[0_10px_24px_rgba(0,0,0,0.18)]'
          }`}
        >
          {renderBackdropLayers('var(--radius-2xl, 16px)', true)}
          <div className="relative z-10 flex items-center justify-center">
            <BuoyMascotAvatar
              settings={
                avatarMode === 'default'
                  ? { ...settings, buoyAvatarMode: 'preset', buoyPresetId: settings.buoyPresetId ?? 'cockroach' }
                  : settings
              }
              uncompletedCount={uncompletedCount}
              isDarkGlass={isDarkGlass}
              sizeOverride={petSize}
              facingDir={facingDir}
            />
          </div>
        </div>

        {/* 右上角数量徽标：右边缘锚定 (Δx=0) 向左膨胀，超过 99 自动收为 99+ */}
        <NotificationBadge
          variant="count"
          count={uncompletedCount}
          showZero
          tone={uncompletedCount === 0 ? 'success' : 'neutral'}
          isDarkGlass={isDarkGlass}
          topOffset={-4}
          rightOffset={-4}
          ringClassName={
            uncompletedCount === 0
              ? 'ring-[1.5px] ring-white/90'
              : isDarkGlass
              ? 'ring-[1.5px] ring-white/30'
              : 'ring-[1.5px] ring-white'
          }
          ariaLabel={
            uncompletedCount === 0
              ? '今日待办已全部完成'
              : `${formatBadgeCount(uncompletedCount)} 项待办任务`
          }
        />

        {focusClockText && (
          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-20 px-1.5 py-0.2 rounded-md bg-[#3C493F] text-white text-[9.5px] font-mono-tabular font-semibold whitespace-nowrap shadow-xs">
            {focusClockText}
          </span>
        )}
      </div>
    );
  }

  // 紧凑徽章模式：仅保留形象 + 数字 + 重点星标
  if (shape === 'compact') {
    const compactAvatarSize = Math.min(30, Math.max(20, baseAvatarSize));
    return (
      <div className="relative inline-flex">
        {renderSpeechBubble()}
        <div
          style={{ textShadow: cardTextShadow }}
          className={`widget-drag-surface ${isPreview ? '' : 'widget-buoy-enter'} relative group/buoy h-[44px] px-3 rounded-[16px] inline-flex items-center gap-2 cursor-grab active:cursor-grabbing overflow-hidden ${
            isDarkGlass ? 'text-stone-100' : 'text-[#242320]'
          } ${
            isDragging
              ? isDarkGlass
                ? `widget-drag-active border border-white/40 shadow-[0_22px_44px_-6px_rgba(0,0,0,0.65)] opacity-100 ${isSnapped ? 'ring-2 ring-white/90' : ''}`
                : `widget-drag-active border border-white shadow-[0_22px_44px_-6px_rgba(0,0,0,0.36)] opacity-100 ${isSnapped ? 'ring-2 ring-white/90' : ''}`
              : isRebounding
              ? isDarkGlass
                ? 'widget-drag-rebound border border-white/20 shadow-[0_12px_28px_rgba(0,0,0,0.45)] opacity-100'
                : 'widget-drag-rebound border border-white/80 shadow-[0_12px_28px_rgba(0,0,0,0.18)] opacity-100'
              : isDarkGlass
              ? 'border border-white/24 shadow-[0_10px_26px_rgba(0,0,0,0.38)] opacity-95 hover:opacity-100'
              : 'border border-white/90 shadow-[0_10px_26px_rgba(0,0,0,0.18)] opacity-95 hover:opacity-100'
          }`}
        >
          {renderBackdropLayers('calc(16px * var(--qd-squircle-scale, 1))', true)}
          <BuoyMascotAvatar
            settings={settings}
            uncompletedCount={uncompletedCount}
            isDarkGlass={isDarkGlass}
            sizeOverride={compactAvatarSize}
            facingDir={facingDir}
          />
        <span
          className={`text-[13px] font-semibold font-mono-tabular ${
            isDarkGlass ? 'text-white' : 'text-[#141413]'
          }`}
        >
          {formatBadgeCount(uncompletedCount)}
        </span>
        {priorityCount > 0 && (
          <span className="text-[11px] font-mono-tabular text-[#EAB308] font-medium">
            ★{formatBadgeCount(priorityCount)}
          </span>
        )}
        {focusClockText && (
          <span className="px-1.5 py-0.5 rounded-md bg-[#3C493F] text-white text-[10px] font-mono-tabular font-medium inline-flex items-center gap-1">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isFocusRunning ? 'bg-emerald-300' : 'bg-amber-300'
              }`}
            />
            {focusClockText}
          </span>
        )}
        </div>
      </div>
    );
  }

  // 默认胶囊 Pill 模式（兼容原始 0 Done 样式 + 任意定制形象与文案）
  const pillAvatarSize = Math.min(30, Math.max(18, baseAvatarSize));
  return (
    <div className="relative inline-flex">
      {renderSpeechBubble()}
      <div
        style={{ textShadow: cardTextShadow }}
        className={`widget-drag-surface ${isPreview ? '' : 'widget-buoy-enter'} relative group/buoy h-[44px] px-3.5 rounded-[18px] inline-flex items-center gap-2.5 cursor-grab active:cursor-grabbing overflow-hidden ${
          isDarkGlass ? 'text-stone-100' : 'text-[#242320]'
        } ${
          isDragging
            ? isDarkGlass
              ? `widget-drag-active border border-white/40 shadow-[0_22px_44px_-6px_rgba(0,0,0,0.65)] opacity-100 ${isSnapped ? 'ring-2 ring-white/90' : ''}`
              : `widget-drag-active border border-white shadow-[0_22px_44px_-6px_rgba(0,0,0,0.36),0_8px_18px_-4px_rgba(0,0,0,0.22)] opacity-100 ${isSnapped ? 'ring-2 ring-white/90' : ''}`
            : isRebounding
            ? isDarkGlass
              ? 'widget-drag-rebound border border-white/20 shadow-[0_12px_28px_rgba(0,0,0,0.45)] opacity-100'
              : 'widget-drag-rebound border border-white/80 shadow-[0_12px_28px_rgba(0,0,0,0.18)] opacity-100'
            : isDarkGlass
            ? 'border border-white/24 shadow-[0_10px_26px_rgba(0,0,0,0.38)] opacity-95 hover:opacity-100'
            : 'border border-white/90 shadow-[0_10px_26px_rgba(0,0,0,0.18)] opacity-95 hover:opacity-100 hover:shadow-[0_14px_32px_rgba(0,0,0,0.24)]'
        }`}
      >
        {renderBackdropLayers('calc(18px * var(--qd-squircle-scale, 1))', true)}

        <BuoyMascotAvatar
          settings={settings}
          uncompletedCount={uncompletedCount}
          isDarkGlass={isDarkGlass}
          sizeOverride={pillAvatarSize}
          facingDir={facingDir}
        />

      <div className="flex items-baseline gap-1.5 text-[13px] leading-none">
        <span
          className={`font-semibold font-mono-tabular ${
            isDarkGlass ? 'text-white' : 'text-[#141413]'
          }`}
        >
          {formatBadgeCount(uncompletedCount)}
        </span>
        <span
          className={`text-[12.5px] font-semibold whitespace-nowrap max-w-[110px] truncate ${
            isDarkGlass ? 'text-stone-300' : 'text-[#33322E]'
          }`}
        >
          {statusLabel}
        </span>
        {priorityCount > 0 && (
          <span className="ml-0.5 text-[11.5px] font-mono-tabular text-[#EAB308] font-medium">
            ★{formatBadgeCount(priorityCount)}
          </span>
        )}
        {focusClockText && (
          <span className="ml-1 px-1.5 py-0.5 rounded-md bg-[#3C493F] text-white text-[10.5px] font-mono-tabular font-medium inline-flex items-center gap-1">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isFocusRunning ? 'bg-emerald-300' : 'bg-amber-300'
              }`}
            />
            {focusClockText}
          </span>
        )}
      </div>

      <span
        className={`ml-0.5 w-3 h-3 rounded-full border-[1.4px] flex items-center justify-center transition-colors shrink-0 ${
          isDarkGlass
            ? 'border-stone-500 group-hover/buoy:border-stone-300'
            : 'border-stone-500 group-hover/buoy:border-stone-800'
        }`}
      >
        <span
          className={`w-1 h-1 rounded-full ${
            isDarkGlass
              ? 'bg-stone-500 group-hover/buoy:bg-stone-300'
              : 'bg-stone-500 group-hover/buoy:bg-stone-800'
          }`}
        />
      </span>
      </div>
    </div>
  );
};

const CONFETTI_COLORS = [
  '#F59E0B',
  '#10B981',
  '#3B82F6',
  '#EC4899',
  '#8B5CF6',
  '#F97316',
  '#FDE047',
];

export const DesktopConfettiBurst: React.FC<{
  burstKey: number;
  originX: number;
  originY: number;
}> = ({ burstKey, originX, originY }) => {
  if (burstKey <= 0) return null;
  const pieces = Array.from({ length: 28 }, (_, idx) => {
    const angle = (Math.PI * 2 * idx) / 28 + (idx % 3) * 0.14;
    const dist = 70 + ((idx * 37) % 140);
    const cx = Math.round(Math.cos(angle) * dist);
    const cy = Math.round(Math.sin(angle) * dist - 55);
    const rot = `${(idx % 2 === 0 ? 1 : -1) * (220 + (idx % 5) * 90)}deg`;
    const color = CONFETTI_COLORS[idx % CONFETTI_COLORS.length];
    const isCircle = idx % 4 === 0;
    return { idx, cx, cy, rot, color, isCircle };
  });

  return (
    <div
      key={burstKey}
      aria-hidden="true"
      style={{ left: `${originX}px`, top: `${originY}px` }}
      className="pointer-events-none fixed z-50"
    >
      {pieces.map((p) => (
        <span
          key={p.idx}
          style={
            {
              backgroundColor: p.color,
              width: p.isCircle ? '7px' : '8px',
              height: p.isCircle ? '7px' : '5px',
              borderRadius: p.isCircle ? '9999px' : '2px',
              '--cx': `${p.cx}px`,
              '--cy': `${p.cy}px`,
              '--crot': p.rot,
              animationDelay: `${(p.idx % 5) * 28}ms`,
            } as React.CSSProperties
          }
          className="qd-confetti-piece absolute -translate-x-1/2 -translate-y-1/2 shadow-2xs"
        />
      ))}
    </div>
  );
};
