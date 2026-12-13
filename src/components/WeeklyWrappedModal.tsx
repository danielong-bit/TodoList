import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Download,
  Flame,
  Moon,
  Sparkles,
  Sun,
  Timer,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Category,
  EveningReviewSnapshot,
  Task,
  addDaysStr,
} from '../types';
import { DailyFocusMetrics } from './FocusStudioOverlay';

interface WeeklyWrappedModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkGlass: boolean;
  todayStr: string;
  tasks: Task[];
  categories: Category[];
  reviews: Record<string, EveningReviewSnapshot>;
  dailyFocusMetrics: DailyFocusMetrics;
}

interface WeeklyStats {
  startDate: string;
  endDate: string;
  completedCount: number;
  totalPlannedCount: number;
  completionRate: number;
  streakDays: number;
  peakWindowLabel: string;
  topCategories: Array<{ name: string; color: string; count: number; pct: number }>;
  focusMinutes: number;
  focusSessions: number;
  reviewDaysCount: number;
  personaTitle: string;
  personaSubtitle: string;
  insightLine: string;
  dailyBars: Array<{ label: string; count: number; isToday: boolean }>;
}

const WEEKDAY_SHORT = ['日', '一', '二', '三', '四', '五', '六'];

export const WeeklyWrappedModal: React.FC<WeeklyWrappedModalProps> = ({
  isOpen,
  onClose,
  isDarkGlass,
  todayStr,
  tasks,
  categories,
  reviews,
  dailyFocusMetrics,
}) => {
  const [posterTheme, setPosterTheme] = useState<'dark' | 'light'>(
    isDarkGlass ? 'dark' : 'light'
  );
  const [exported, setExported] = useState(false);

  useEffect(() => {
    setPosterTheme(isDarkGlass ? 'dark' : 'light');
  }, [isDarkGlass, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const stats: WeeklyStats = useMemo(() => {
    const startDate = addDaysStr(todayStr, -6);
    const weekDates: string[] = [];
    for (let i = -6; i <= 0; i++) {
      weekDates.push(addDaysStr(todayStr, i));
    }
    const weekDateSet = new Set(weekDates);

    const weekTasks = tasks.filter(
      (t) =>
        t.status !== 'cancelled' &&
        (weekDateSet.has(t.plannedDate) ||
          (t.completedAt && weekDateSet.has(t.completedAt.slice(0, 10))))
    );

    const completedWeekTasks = weekTasks.filter((t) => t.status === 'completed');
    const completionRate =
      weekTasks.length > 0
        ? Math.round((completedWeekTasks.length / weekTasks.length) * 100)
        : 0;

    // Daily bars & streak
    const countByDate = new Map<string, number>();
    completedWeekTasks.forEach((t) => {
      const d = t.completedAt ? t.completedAt.slice(0, 10) : t.plannedDate;
      if (weekDateSet.has(d)) {
        countByDate.set(d, (countByDate.get(d) || 0) + 1);
      }
    });

    const dailyBars = weekDates.map((d) => {
      const dt = new Date(`${d}T12:00:00`);
      return {
        label: WEEKDAY_SHORT[dt.getDay()] || d.slice(8),
        count: countByDate.get(d) || 0,
        isToday: d === todayStr,
      };
    });

    // Calculate consecutive completion streak ending today (or yesterday)
    const allCompletedDates = new Set(
      tasks
        .filter((t) => t.status === 'completed')
        .map((t) => (t.completedAt ? t.completedAt.slice(0, 10) : t.plannedDate))
    );
    let streakDays = 0;
    let cursor = allCompletedDates.has(todayStr) ? todayStr : addDaysStr(todayStr, -1);
    while (allCompletedDates.has(cursor) && streakDays < 365) {
      streakDays += 1;
      cursor = addDaysStr(cursor, -1);
    }

    // Peak productivity window
    const buckets: Record<string, number> = {
      '06:00 – 11:00 晨间': 0,
      '11:00 – 15:00 午间': 0,
      '15:00 – 19:00 午后': 0,
      '19:00 – 24:00 夜间': 0,
    };
    completedWeekTasks.forEach((t) => {
      let hour: number | null = null;
      if (t.completedAt) {
        const dt = new Date(t.completedAt);
        if (!isNaN(dt.getTime())) hour = dt.getHours();
      } else if (t.startTime) {
        const parsed = parseInt(t.startTime.slice(0, 2), 10);
        if (!isNaN(parsed)) hour = parsed;
      }
      if (hour === null) return;
      if (hour >= 6 && hour < 11) buckets['06:00 – 11:00 晨间'] += 1;
      else if (hour >= 11 && hour < 15) buckets['11:00 – 15:00 午间'] += 1;
      else if (hour >= 15 && hour < 19) buckets['15:00 – 19:00 午后'] += 1;
      else buckets['19:00 – 24:00 夜间'] += 1;
    });

    let peakWindowLabel = '09:00 – 11:00 晨间';
    let bestBucketCount = 0;
    for (const [label, cnt] of Object.entries(buckets)) {
      if (cnt > bestBucketCount) {
        bestBucketCount = cnt;
        peakWindowLabel = label;
      }
    }

    // Top categories
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const catCounts = new Map<string, number>();
    completedWeekTasks.forEach((t) => {
      catCounts.set(t.categoryId, (catCounts.get(t.categoryId) || 0) + 1);
    });
    const topCategories = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([catId, count]) => {
        const cat = catMap.get(catId);
        return {
          name: cat?.name || '默认分类',
          color: cat?.color || '#10B981',
          count,
          pct:
            completedWeekTasks.length > 0
              ? Math.round((count / completedWeekTasks.length) * 100)
              : 0,
        };
      });

    const reviewDaysCount = weekDates.filter((d) => Boolean(reviews[d])).length;

    const focusMinutes = dailyFocusMetrics.minutes || 0;
    const focusSessions = dailyFocusMetrics.sessions || 0;

    // Dynamic persona & focus insight
    let personaTitle = '稳健节奏掌舵人';
    let personaSubtitle = '在安静可控的节奏里持续推进';
    if (completionRate >= 80 && completedWeekTasks.length >= 5) {
      personaTitle = '高能清零实干家';
      personaSubtitle = `本周达成率 ${completionRate}%，执行力稳定在线`;
    } else if (peakWindowLabel.includes('夜间')) {
      personaTitle = '暗夜心流建筑师';
      personaSubtitle = '夜色沉静时最容易进入深度产出';
    } else if (peakWindowLabel.includes('晨间')) {
      personaTitle = '晨光破晓推进者';
      personaSubtitle = '擅长在清晨黄金时段拿下硬骨头';
    }

    const insightLine =
      completedWeekTasks.length === 0
        ? `本周刚刚启程，建议先用「2 分钟起步」拿下今天的第一件小事。`
        : `本周已累计推进 ${completedWeekTasks.length} 项任务、完成 ${reviewDaysCount} 天复盘，黄金时段集中在${peakWindowLabel}。`;

    return {
      startDate,
      endDate: todayStr,
      completedCount: completedWeekTasks.length,
      totalPlannedCount: weekTasks.length,
      completionRate,
      streakDays,
      peakWindowLabel,
      topCategories,
      focusMinutes,
      focusSessions,
      reviewDaysCount,
      personaTitle,
      personaSubtitle,
      insightLine,
      dailyBars,
    };
  }, [
    tasks,
    categories,
    reviews,
    dailyFocusMetrics,
    todayStr,
  ]);

  if (!isOpen) return null;

  const isCardDark = posterTheme === 'dark';
  const maxBar = Math.max(1, ...stats.dailyBars.map((b) => b.count));

  const handleExportPng = () => {
    const scale = 2;
    const width = 640;
    const height = 820;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    if (isCardDark) {
      bgGrad.addColorStop(0, '#10141D');
      bgGrad.addColorStop(0.55, '#171C29');
      bgGrad.addColorStop(1, '#0D1318');
    } else {
      bgGrad.addColorStop(0, '#FAF8F3');
      bgGrad.addColorStop(0.55, '#F2EFE7');
      bgGrad.addColorStop(1, '#E8EFEA');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle decorative glow
    const glow = ctx.createRadialGradient(width - 90, 90, 10, width - 90, 90, 260);
    glow.addColorStop(0, isCardDark ? 'rgba(16,185,129,0.22)' : 'rgba(16,185,129,0.14)');
    glow.addColorStop(1, 'rgba(16,185,129,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const drawRoundRect = (
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
      fill: string,
      stroke?: string
    ) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    const fgPrimary = isCardDark ? '#F8FAFC' : '#18181B';
    const fgMuted = isCardDark ? '#94A3B8' : '#64748B';
    const cardFill = isCardDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.84)';
    const cardStroke = isCardDark ? 'rgba(255,255,255,0.14)' : 'rgba(24,24,27,0.10)';

    // Header
    ctx.fillStyle = isCardDark ? '#34D399' : '#059669';
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('QUIETDESK WEEKLY WRAPPED', 40, 56);

    ctx.fillStyle = fgMuted;
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText(`${stats.startDate}  →  ${stats.endDate}`, 40, 78);

    // Persona headline
    ctx.fillStyle = fgPrimary;
    ctx.font = '700 32px "Plus Jakarta Sans", "PingFang SC", sans-serif';
    ctx.fillText(stats.personaTitle, 40, 128);

    ctx.fillStyle = fgMuted;
    ctx.font = '400 15px "Plus Jakarta Sans", "PingFang SC", sans-serif';
    ctx.fillText(stats.personaSubtitle, 40, 156);

    // 4 Stat KPI Tiles
    const kpis = [
      { label: '本周完成', val: `${stats.completedCount} 项`, sub: `达成率 ${stats.completionRate}%` },
      { label: '连续打卡', val: `${stats.streakDays} 天`, sub: `复盘 ${stats.reviewDaysCount} 天` },
      { label: '今日深度专注', val: `${stats.focusMinutes}m`, sub: `${stats.focusSessions} 轮番茄` },
      { label: '本周计划量', val: `${stats.totalPlannedCount} 项`, sub: `聚焦 ${stats.peakWindowLabel}` },
    ];
    kpis.forEach((k, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 40 + col * 288;
      const y = 186 + row * 112;
      drawRoundRect(x, y, 272, 98, 18, cardFill, cardStroke);
      ctx.fillStyle = fgMuted;
      ctx.font = '500 12.5px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      ctx.fillText(k.label, x + 18, y + 28);
      ctx.fillStyle = fgPrimary;
      ctx.font = '700 26px "JetBrains Mono", "PingFang SC", monospace';
      ctx.fillText(k.val, x + 18, y + 62);
      ctx.fillStyle = isCardDark ? '#6EE7B7' : '#047857';
      ctx.font = '500 12px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      ctx.fillText(k.sub, x + 18, y + 83);
    });

    // 7-day cadence chart
    drawRoundRect(40, 424, 560, 152, 20, cardFill, cardStroke);
    ctx.fillStyle = fgPrimary;
    ctx.font = '600 14px "Plus Jakarta Sans", "PingFang SC", sans-serif';
    ctx.fillText('7 日交付节律', 60, 452);
    ctx.fillStyle = fgMuted;
    ctx.font = '500 12px "Plus Jakarta Sans", "PingFang SC", sans-serif';
    ctx.fillText(`黄金效率时段：${stats.peakWindowLabel}`, 340, 452);

    stats.dailyBars.forEach((bar, i) => {
      const bx = 76 + i * 74;
      const maxH = 66;
      const h = Math.max(8, Math.round((bar.count / maxBar) * maxH));
      const by = 540 - h;
      drawRoundRect(
        bx,
        by,
        36,
        h,
        8,
        bar.isToday
          ? '#10B981'
          : isCardDark
          ? 'rgba(255,255,255,0.22)'
          : 'rgba(24,24,27,0.18)'
      );
      ctx.fillStyle = fgMuted;
      ctx.font = '500 12px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      ctx.fillText(bar.label, bx + 11, 562);
    });

    // Top categories + insight
    drawRoundRect(40, 594, 560, 156, 20, cardFill, cardStroke);
    ctx.fillStyle = fgPrimary;
    ctx.font = '600 14px "Plus Jakarta Sans", "PingFang SC", sans-serif';
    ctx.fillText('精力分布与跨模块洞察', 60, 624);

    if (stats.topCategories.length > 0) {
      stats.topCategories.forEach((c, idx) => {
        const cy = 648 + idx * 24;
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.arc(66, cy - 4, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = fgPrimary;
        ctx.font = '500 13px "Plus Jakarta Sans", "PingFang SC", sans-serif';
        ctx.fillText(`${c.name} · ${c.count} 项 (${c.pct}%)`, 80, cy);
      });
    } else {
      ctx.fillStyle = fgMuted;
      ctx.font = '400 13px "Plus Jakarta Sans", "PingFang SC", sans-serif';
      ctx.fillText('完成更多任务后，这里将自动绘出你的本周精力分布。', 60, 654);
    }

    ctx.fillStyle = fgMuted;
    ctx.font = '400 12.5px "Plus Jakarta Sans", "PingFang SC", sans-serif';
    ctx.fillText(stats.insightLine.slice(0, 44), 60, 730);

    // Footer watermark
    ctx.fillStyle = fgMuted;
    ctx.font = '500 11.5px "JetBrains Mono", monospace';
    ctx.fillText('QuietDesk Todo · 安静高效的桌面复盘工作台', 40, 788);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `quietdesk-weekly-wrapped-${todayStr}.png`;
    a.click();
    setExported(true);
    window.setTimeout(() => setExported(false), 2000);
  };

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#12141A]/56 backdrop-blur-md p-3 sm:p-4 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[660px] max-h-[90vh] flex flex-col rounded-[28px] border overflow-hidden animate-scaleIn ${
          isDarkGlass
            ? 'qd-dark-theme bg-[#1F232B]/98 border-white/15 text-stone-100 shadow-[0_30px_80px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)]'
            : 'bg-[#F8F7F2]/98 border-white/85 text-stone-900 shadow-2xl'
        }`}
      >
        {/* Top Controls */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between gap-2 flex-wrap ${
            isDarkGlass ? 'border-white/10 bg-[#262B35]' : 'border-stone-200/80'
          }`}
        >
          <div className="flex items-center gap-2">
            <Award className={`w-4 h-4 ${isDarkGlass ? 'text-stone-300' : 'text-stone-600'}`} />
            <span className="text-[14px] font-semibold">
              每周回顾画报
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPosterTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[12px] font-medium cursor-pointer transition-colors ${
                isDarkGlass
                  ? 'bg-[#2D3340] hover:bg-[#343B4A] border-white/14 text-stone-200'
                  : 'bg-white hover:bg-stone-100 border-stone-200 text-stone-700'
              }`}
            >
              {isCardDark ? (
                <>
                  <Sun className="w-3.5 h-3.5 opacity-80" />
                  <span>浅色画报</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 opacity-80" />
                  <span>暗夜画报</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportPng}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[12px] font-semibold cursor-pointer transition-colors ${
                exported
                  ? isDarkGlass
                    ? 'bg-[#2DD4BF] text-stone-950'
                    : 'bg-[#0F766E] text-white'
                  : isDarkGlass
                  ? 'bg-[#14B8A6] text-stone-950 hover:bg-[#2DD4BF]'
                  : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
              }`}
            >
              {exported ? (
                <>
                  <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                  <span>已保存 PNG</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>导出画报图片</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="关闭每周画报"
              className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
                isDarkGlass
                  ? 'text-stone-400 hover:text-white hover:bg-white/10'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/70'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Visual Story Card Preview: 单层平整画报容器 + 留白与细分隔线，避免卡片套卡片与发光渐变 */}
        <div
          className={`p-5 overflow-y-auto ${
            isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
          }`}
        >
          <div
            className={`relative rounded-2xl border p-6 overflow-hidden space-y-6 ${
              isCardDark
                ? 'bg-[#262B35] border-white/12 text-stone-100'
                : 'bg-[#FAF9F6] border-stone-200/90 text-stone-900'
            }`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <div
                  className={`text-[12px] font-medium ${
                    isCardDark ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  每周专注回顾 ·{' '}
                  <span className="font-mono-tabular">
                    {stats.startDate} – {stats.endDate}
                  </span>
                </div>
                <h3 className="text-[20px] font-semibold tracking-tight mt-1.5">
                  {stats.personaTitle}
                </h3>
                <p
                  className={`text-[14px] mt-1 ${
                    isCardDark ? 'text-stone-300' : 'text-stone-600'
                  }`}
                >
                  {stats.personaSubtitle}
                </p>
              </div>
              <div className="text-right">
                <div
                  className={`text-[12px] ${
                    isCardDark ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  黄金高效窗口
                </div>
                <div
                  className={`text-[14px] font-mono-tabular font-semibold mt-0.5 ${
                    isCardDark ? 'text-[#5EEAD4]' : 'text-[#0F766E]'
                  }`}
                >
                  {stats.peakWindowLabel}
                </div>
              </div>
            </div>

            {/* 4 KPI Grid: 去嵌套边框，使用清晰大数字 + 暖灰辅助文字 */}
            <div
              className={`grid grid-cols-2 sm:grid-cols-4 gap-4 pt-5 border-t ${
                isCardDark ? 'border-white/10' : 'border-stone-200/80'
              }`}
            >
              {[
                {
                  icon: <Sparkles className="w-3.5 h-3.5 opacity-70" />,
                  label: '本周完成',
                  value: `${stats.completedCount}`,
                  sub: `达成率 ${stats.completionRate}%`,
                },
                {
                  icon: <Flame className="w-3.5 h-3.5 opacity-70" />,
                  label: '连续打卡',
                  value: `${stats.streakDays}天`,
                  sub: `复盘 ${stats.reviewDaysCount} 天`,
                },
                {
                  icon: <Timer className="w-3.5 h-3.5 opacity-70" />,
                  label: '深度专注',
                  value: `${stats.focusMinutes}m`,
                  sub: `${stats.focusSessions} 轮番茄`,
                },
                {
                  icon: <TrendingUp className="w-3.5 h-3.5 opacity-70" />,
                  label: '本周计划量',
                  value: `${stats.totalPlannedCount}项`,
                  sub: `复盘 ${stats.reviewDaysCount} 天`,
                },
              ].map((kpi) => (
                <div key={kpi.label}>
                  <div
                    className={`flex items-center gap-1.5 text-[12px] ${
                      isCardDark ? 'text-stone-400' : 'text-stone-500'
                    }`}
                  >
                    {kpi.icon}
                    <span>{kpi.label}</span>
                  </div>
                  <div className="text-[28px] leading-tight font-semibold font-mono-tabular mt-1">
                    {kpi.value}
                  </div>
                  <div
                    className={`text-[12px] mt-0.5 ${
                      isCardDark ? 'text-stone-400' : 'text-stone-500'
                    }`}
                  >
                    {kpi.sub}
                  </div>
                </div>
              ))}
            </div>

            {/* 7-day bar rhythm: 细分隔线，去除发光阴影 */}
            <div
              className={`pt-5 border-t ${
                isCardDark ? 'border-white/10' : 'border-stone-200/80'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-[14px] font-semibold flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 opacity-70" />
                  <span>7 日交付节律</span>
                </span>
                <span
                  className={`text-[12px] ${
                    isCardDark ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  共规划 <span className="font-mono-tabular">{stats.totalPlannedCount}</span> 项
                </span>
              </div>
              <div className="grid grid-cols-7 gap-2 items-end h-[88px]">
                {stats.dailyBars.map((bar, idx) => {
                  const pct = Math.max(12, Math.round((bar.count / maxBar) * 100));
                  return (
                    <div key={idx} className="flex flex-col items-center gap-1 h-full justify-end">
                      <span
                        className={`text-[12px] font-mono-tabular ${
                          bar.count > 0
                            ? isCardDark
                              ? 'text-stone-200'
                              : 'text-stone-700'
                            : 'opacity-40'
                        }`}
                      >
                        {bar.count}
                      </span>
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full max-w-[34px] rounded-lg transition-all ${
                          bar.isToday
                            ? isCardDark
                              ? 'bg-[#2DD4BF]'
                              : 'bg-[#0F766E]'
                            : isCardDark
                            ? 'bg-white/18'
                            : 'bg-stone-300'
                        }`}
                      />
                      <span
                        className={`text-[12px] ${
                          bar.isToday
                            ? isCardDark
                              ? 'font-semibold text-[#5EEAD4]'
                              : 'font-semibold text-[#0F766E]'
                            : isCardDark
                            ? 'text-stone-400'
                            : 'text-stone-500'
                        }`}
                      >
                        周{bar.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Category focus + Cross-module insight */}
            <div
              className={`pt-5 border-t space-y-2.5 ${
                isCardDark ? 'border-white/10' : 'border-stone-200/80'
              }`}
            >
              <div className="text-[14px] font-semibold">重点精力分类与平衡洞察</div>
              {stats.topCategories.length > 0 ? (
                <div className="space-y-1.5">
                  {stats.topCategories.map((cat) => (
                    <div key={cat.name} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="flex items-center gap-1.5">
                          <span
                            style={{ backgroundColor: cat.color }}
                            className="w-2 h-2 rounded-full"
                          />
                          <span>{cat.name}</span>
                        </span>
                        <span className="opacity-80">
                          <span className="font-mono-tabular">{cat.count}</span> 项 (
                          <span className="font-mono-tabular">{cat.pct}%</span>)
                        </span>
                      </div>
                      <div
                        className={`h-1.5 rounded-full overflow-hidden ${
                          isCardDark ? 'bg-white/10' : 'bg-stone-200'
                        }`}
                      >
                        <div
                          style={{ width: `${cat.pct}%`, backgroundColor: cat.color }}
                          className="h-full rounded-full"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[12px] opacity-70">
                  本周完成任务后，这里将展示你的 Top 3 精力分类占比。
                </p>
              )}

              <p
                className={`pt-2 border-t text-[12px] leading-relaxed ${
                  isCardDark
                    ? 'border-white/10 text-stone-300'
                    : 'border-stone-200 text-stone-600'
                }`}
              >
                {stats.insightLine}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
