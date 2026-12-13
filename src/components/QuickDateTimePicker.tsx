import React, { useMemo, useState } from 'react';
import { Calendar, Clock, ChevronLeft, ChevronRight, X, Zap, Sun, Sunset, Moon } from 'lucide-react';
import { addDaysStr, formatShortDdl } from '../types';

interface QuickDateTimePickerProps {
  todayStr: string;
  activeDateStr: string;
  dueDate: string;
  onChangeDueDate: (nextDueDate: string) => void;
  startTime: string;
  endTime: string;
  onChangeTimeSlot: (nextStart: string, nextEnd: string) => void;
  plannedDate?: string;
  onChangePlannedDate?: (nextPlannedDate: string) => void;
  onClose?: () => void;
  isDarkGlass?: boolean;
}

const WEEKDAY_SHORT = ['日', '一', '二', '三', '四', '五', '六'];

function getUpcomingWeekendStr(baseDateStr: string): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dayOfWeek = dt.getDay(); // 0 is Sun, 6 is Sat
  if (dayOfWeek === 6) {
    return addDaysStr(baseDateStr, 1); // 周六则推荐周日
  }
  if (dayOfWeek === 0) {
    return addDaysStr(baseDateStr, 6); // 周日则推荐下周六
  }
  return addDaysStr(baseDateStr, 6 - dayOfWeek);
}

function addMinutesToTimeStr(timeStr: string, durationMinutes: number): string {
  const parts = timeStr.split(':').map(Number);
  if (parts.length !== 2 || isNaN(parts[0]) || isNaN(parts[1])) return '10:00';
  const totalMins = (parts[0] * 60 + parts[1] + durationMinutes) % (24 * 60);
  const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function getDurationMinutes(start: string, end: string): number {
  if (!start || !end) return 60;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return 60;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 60;
}

function getNowRoundedSlot(durationMins = 60): { start: string; end: string } {
  const now = new Date();
  const mins = now.getMinutes();
  const roundedMins = Math.ceil(mins / 15) * 15;
  const startDt = new Date(now);
  startDt.setMinutes(roundedMins, 0, 0);
  const sh = String(startDt.getHours()).padStart(2, '0');
  const sm = String(startDt.getMinutes()).padStart(2, '0');
  const start = `${sh}:${sm}`;
  return {
    start,
    end: addMinutesToTimeStr(start, durationMins),
  };
}

export const QuickDateTimePicker: React.FC<QuickDateTimePickerProps> = ({
  todayStr,
  activeDateStr,
  dueDate,
  onChangeDueDate,
  startTime,
  endTime,
  onChangeTimeSlot,
  plannedDate,
  onChangePlannedDate,
  onClose,
  isDarkGlass = false,
}) => {
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [selectedDuration, setSelectedDuration] = useState<number>(() =>
    getDurationMinutes(startTime, endTime)
  );

  const baseDate = activeDateStr || todayStr;
  const tomorrowStr = addDaysStr(todayStr, 1);
  const dayAfterStr = addDaysStr(todayStr, 2);
  const weekendStr = getUpcomingWeekendStr(todayStr);
  const nextWeekStr = addDaysStr(todayStr, 7);

  // 7日点选日历条数据
  const sevenDays = useMemo(() => {
    const startBase = addDaysStr(baseDate, weekOffset * 7);
    return Array.from({ length: 7 }, (_, idx) => {
      const dStr = addDaysStr(startBase, idx);
      const [y, m, d] = dStr.split('-').map(Number);
      const dt = new Date(y, (m || 1) - 1, d || 1);
      const wShort = WEEKDAY_SHORT[dt.getDay()] || '';
      return {
        dateStr: dStr,
        dayLabel: String(d).padStart(2, '0'),
        monthDay: `${m}/${d}`,
        weekday: dStr === todayStr ? '今' : wShort,
        isToday: dStr === todayStr,
      };
    });
  }, [baseDate, weekOffset, todayStr]);

  const dateQuickPresets = [
    { label: '今天', dateStr: todayStr },
    { label: '明天', dateStr: tomorrowStr },
    { label: '后天', dateStr: dayAfterStr },
    { label: '本周末', dateStr: weekendStr },
    { label: '下周', dateStr: nextWeekStr },
  ];

  const timePresets = [
    {
      id: 'now',
      label: '现在 1h',
      sub: '立即开始',
      icon: Zap,
      getSlot: () => getNowRoundedSlot(60),
    },
    {
      id: 'morning',
      label: '上午',
      sub: '09:00–11:00',
      icon: Sun,
      getSlot: () => ({ start: '09:00', end: '11:00' }),
    },
    {
      id: 'afternoon',
      label: '下午',
      sub: '14:00–16:00',
      icon: Sunset,
      getSlot: () => ({ start: '14:00', end: '16:00' }),
    },
    {
      id: 'evening',
      label: '晚间',
      sub: '20:00–21:30',
      icon: Moon,
      getSlot: () => ({ start: '20:00', end: '21:30' }),
    },
  ];

  const startHourOptions = [
    '08:00',
    '09:00',
    '10:00',
    '11:00',
    '13:00',
    '14:00',
    '15:00',
    '16:00',
    '17:00',
    '19:00',
    '20:00',
    '21:00',
  ];

  const durationOptions = [
    { label: '30m', mins: 30 },
    { label: '1h', mins: 60 },
    { label: '1.5h', mins: 90 },
    { label: '2h', mins: 120 },
  ];

  const handleSelectStartHour = (hourStr: string) => {
    if (startTime === hourStr) {
      onChangeTimeSlot('', '');
      return;
    }
    const dur = selectedDuration || 60;
    onChangeTimeSlot(hourStr, addMinutesToTimeStr(hourStr, dur));
  };

  const handleSelectDuration = (mins: number) => {
    setSelectedDuration(mins);
    const baseStart = startTime || getNowRoundedSlot(mins).start;
    onChangeTimeSlot(baseStart, addMinutesToTimeStr(baseStart, mins));
  };

  return (
    <div className={`space-y-2.5 text-[11px] select-none ${isDarkGlass ? 'text-stone-300' : 'text-stone-600'}`}>
      {/* 可选：计划执行日期快选（仅在编辑面板传入 plannedDate 时显示） */}
      {plannedDate !== undefined && onChangePlannedDate && (
        <div className={`flex items-center justify-between gap-1.5 pb-2 border-b ${isDarkGlass ? 'border-white/10' : 'border-stone-200/70'}`}>
          <span className={`font-medium shrink-0 ${isDarkGlass ? 'text-stone-400' : 'text-stone-500'}`}>计划日期</span>
          <div className="flex items-center gap-1 flex-wrap justify-end">
            {[
              { label: '今天', val: todayStr },
              { label: '明天', val: tomorrowStr },
              { label: '后天', val: dayAfterStr },
            ].map((p) => {
              const active = plannedDate === p.val;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onChangePlannedDate(p.val)}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-medium transition-colors ${
                    active
                      ? isDarkGlass
                        ? 'bg-white/25 text-white shadow-2xs border border-white/30'
                        : 'bg-[#2C2C29] text-white shadow-2xs'
                      : isDarkGlass
                      ? 'bg-white/[0.08] text-stone-300 hover:bg-white/[0.14] border border-white/5'
                      : 'bg-stone-200/75 text-stone-600 hover:bg-stone-300/70'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
            <span className={`px-1.5 py-0.5 rounded font-mono-tabular text-[10.5px] border ${
              isDarkGlass ? 'bg-white/10 text-stone-200 border-white/15' : 'bg-stone-100 text-stone-700 border-stone-200/80'
            }`}>
              {formatShortDdl(plannedDate)}
            </span>
          </div>
        </div>
      )}

      {/* ================= 1. 截止日期 (ddl) 直观快选区 ================= */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5">
            <Calendar className={`w-3.5 h-3.5 ${isDarkGlass ? 'text-stone-400' : 'text-stone-500'}`} />
            <span className={`font-medium ${isDarkGlass ? 'text-stone-200' : 'text-stone-700'}`}>截止日期 (ddl)</span>
            {dueDate ? (
              <span className={`px-1.5 py-[1px] rounded-md font-mono-tabular text-[10.5px] font-semibold ${
                isDarkGlass ? 'bg-amber-400/20 text-amber-200 border border-amber-400/30' : 'bg-amber-500/15 text-amber-900'
              }`}>
                {dueDate === todayStr
                  ? '今天'
                  : dueDate === tomorrowStr
                  ? '明天'
                  : formatShortDdl(dueDate)}
              </span>
            ) : (
              <span className="text-[10.5px] text-stone-400">未设限</span>
            )}
          </div>

          {/* 快捷预设胶囊：今天 / 明天 / 后天 / 本周末 / 下周 / 清除 */}
          <div className="flex items-center gap-1 flex-wrap justify-end">
            {dateQuickPresets.map((preset) => {
              const isSelected = dueDate === preset.dateStr;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChangeDueDate(isSelected ? '' : preset.dateStr)
                  }
                  className={`px-1.5 py-0.5 rounded-md text-[10.5px] font-medium transition-all ${
                    isSelected
                      ? isDarkGlass
                        ? 'bg-white/25 text-white shadow-2xs border border-white/30'
                        : 'bg-[#2C2C29] text-white shadow-2xs'
                      : isDarkGlass
                      ? 'bg-white/[0.08] text-stone-300 hover:bg-white/[0.14] border border-white/5'
                      : 'bg-stone-200/70 text-stone-600 hover:bg-stone-300/75 hover:text-stone-900'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
            {dueDate && (
              <button
                type="button"
                onClick={() => onChangeDueDate('')}
                title="清除截止日期"
                className={`p-0.5 rounded-md ${isDarkGlass ? 'text-stone-400 hover:text-stone-200 hover:bg-white/10' : 'text-stone-400 hover:text-stone-700 hover:bg-stone-200/70'}`}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* 7日可视化轻触日历条（无需打开浏览器原生 dd/mm/yyyy 弹窗） */}
        <div className={`flex items-center gap-1 p-1 rounded-xl border ${
          isDarkGlass ? 'bg-white/[0.05] border-white/10' : 'bg-stone-100/90 border-stone-200/70'
        }`}>
          <button
            type="button"
            onClick={() => setWeekOffset((w) => w - 1)}
            title="上一周"
            className={`p-1 rounded-lg shrink-0 ${
              isDarkGlass ? 'text-stone-400 hover:text-white hover:bg-white/10' : 'text-stone-400 hover:text-stone-700 hover:bg-stone-200/60'
            }`}
          >
            <ChevronLeft className="w-3 h-3" />
          </button>

          <div className="flex-1 grid grid-cols-7 gap-0.5">
            {sevenDays.map((d) => {
              const isSelected = dueDate === d.dateStr;
              return (
                <button
                  key={d.dateStr}
                  type="button"
                  onClick={() =>
                    onChangeDueDate(isSelected ? '' : d.dateStr)
                  }
                  title={`设为截止日期：${d.dateStr}`}
                  className={`flex flex-col items-center py-1 rounded-lg transition-all ${
                    isSelected
                      ? isDarkGlass
                        ? 'bg-white/25 text-white font-semibold border border-white/30 shadow-2xs'
                        : 'bg-[#2C2C29] text-white font-semibold shadow-2xs'
                      : d.isToday
                      ? isDarkGlass
                        ? 'bg-amber-400/20 text-amber-200 font-medium hover:bg-amber-400/30 border border-amber-400/30'
                        : 'bg-amber-500/12 text-amber-950 font-medium hover:bg-amber-500/20'
                      : isDarkGlass
                      ? 'text-stone-300 hover:bg-white/[0.10]'
                      : 'text-stone-600 hover:bg-stone-200/70'
                  }`}
                >
                  <span
                    className={`text-[9px] leading-none ${
                      isSelected
                        ? isDarkGlass ? 'text-stone-200' : 'text-stone-300'
                        : d.isToday
                        ? isDarkGlass ? 'text-amber-300 font-semibold' : 'text-amber-700 font-semibold'
                        : isDarkGlass ? 'text-stone-400' : 'text-stone-400'
                    }`}
                  >
                    {d.weekday}
                  </span>
                  <span className="text-[11px] font-mono-tabular leading-tight mt-0.5">
                    {d.dayLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setWeekOffset((w) => w + 1)}
            title="下一周"
            className={`p-1 rounded-lg shrink-0 ${
              isDarkGlass ? 'text-stone-400 hover:text-white hover:bg-white/10' : 'text-stone-400 hover:text-stone-700 hover:bg-stone-200/60'
            }`}
          >
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* ================= 2. 时间段 (可选) 直观快选区 ================= */}
      <div className={`space-y-1.5 pt-1 border-t ${isDarkGlass ? 'border-white/10' : 'border-stone-200/70'}`}>
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5">
            <Clock className={`w-3.5 h-3.5 ${isDarkGlass ? 'text-stone-400' : 'text-stone-500'}`} />
            <span className={`font-medium ${isDarkGlass ? 'text-stone-200' : 'text-stone-700'}`}>时间段</span>
            {startTime || endTime ? (
              <span className={`px-1.5 py-[1px] rounded-md font-mono-tabular text-[10.5px] font-semibold ${
                isDarkGlass ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/30' : 'bg-[#3C493F]/15 text-[#2B352E]'
              }`}>
                {startTime || '--:--'}–{endTime || '--:--'}
              </span>
            ) : (
              <span className="text-[10.5px] text-stone-400">全天灵活</span>
            )}
          </div>

          {/* 持续时长一键调节：30m / 1h / 1.5h / 2h / 清除 */}
          <div className="flex items-center gap-1">
            {durationOptions.map((dur) => {
              const isCurrentDur =
                Boolean(startTime && endTime) &&
                getDurationMinutes(startTime, endTime) === dur.mins;
              return (
                <button
                  key={dur.label}
                  type="button"
                  onClick={() => handleSelectDuration(dur.mins)}
                  title={`按 ${dur.label} 自动计算结束时间`}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono-tabular font-medium transition-colors ${
                    isCurrentDur
                      ? isDarkGlass
                        ? 'bg-emerald-500/30 text-emerald-200 border border-emerald-400/40 shadow-2xs'
                        : 'bg-[#3C493F] text-white'
                      : isDarkGlass
                      ? 'bg-white/[0.08] text-stone-300 hover:bg-white/[0.14] border border-white/5'
                      : 'bg-stone-200/70 text-stone-600 hover:bg-stone-300/75'
                  }`}
                >
                  {dur.label}
                </button>
              );
            })}
            {(startTime || endTime) && (
              <button
                type="button"
                onClick={() => onChangeTimeSlot('', '')}
                title="清除时间段"
                className={`p-0.5 rounded-md ${isDarkGlass ? 'text-stone-400 hover:text-stone-200 hover:bg-white/10' : 'text-stone-400 hover:text-stone-700 hover:bg-stone-200/70'}`}
              >
                <X className="w-3 h-3" />
              </button>
            )}
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className={`ml-1 px-1.5 py-0.5 rounded-md text-[10.5px] ${isDarkGlass ? 'text-stone-400 hover:text-stone-200 hover:bg-white/10' : 'text-stone-400 hover:text-stone-700 hover:bg-stone-200/60'}`}
              >
                收起
              </button>
            )}
          </div>
        </div>

        {/* 4 个黄金时段一键卡片（现在 1h / 上午 / 下午 / 晚间） */}
        <div className="grid grid-cols-4 gap-1">
          {timePresets.map((preset) => {
            const Icon = preset.icon;
            const slot = preset.getSlot();
            const isSelected =
              startTime === slot.start && endTime === slot.end;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  if (isSelected) {
                    onChangeTimeSlot('', '');
                  } else {
                    onChangeTimeSlot(slot.start, slot.end);
                  }
                }}
                className={`py-1 px-1.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                  isSelected
                    ? isDarkGlass
                      ? 'bg-white/25 text-white border-white/35 shadow-2xs'
                      : 'bg-[#2C2C29] text-white border-[#2C2C29] shadow-2xs'
                    : isDarkGlass
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] text-stone-200 border-white/10'
                    : 'bg-stone-100/90 hover:bg-stone-200/75 text-stone-700 border-stone-200/70'
                }`}
              >
                <div className="flex items-center gap-1 font-medium text-[10.5px]">
                  <Icon
                    className={`w-3 h-3 shrink-0 ${
                      isSelected ? 'text-amber-300' : isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                    }`}
                  />
                  <span className="truncate">{preset.label}</span>
                </div>
                <span
                  className={`text-[9.5px] font-mono-tabular mt-0.5 truncate ${
                    isSelected ? isDarkGlass ? 'text-stone-200' : 'text-stone-300' : isDarkGlass ? 'text-stone-400' : 'text-stone-400'
                  }`}
                >
                  {preset.id === 'now' ? `${slot.start}起` : preset.sub}
                </span>
              </button>
            );
          })}
        </div>

        {/* 整点起始时间点选条（点击任意整点自动配合上方时长 30m/1h/1.5h/2h 生成时间段） */}
        <div className="grid grid-cols-6 gap-1 pt-0.5">
          {startHourOptions.map((hStr) => {
            const isStartSelected = startTime === hStr;
            return (
              <button
                key={hStr}
                type="button"
                onClick={() => handleSelectStartHour(hStr)}
                className={`py-0.5 rounded-lg text-[10px] font-mono-tabular transition-colors ${
                  isStartSelected
                    ? isDarkGlass
                      ? 'bg-emerald-500/30 text-emerald-200 font-semibold border border-emerald-400/35 shadow-2xs'
                      : 'bg-[#3C493F] text-white font-semibold shadow-2xs'
                    : isDarkGlass
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] text-stone-300 border border-white/5'
                    : 'bg-stone-100 hover:bg-stone-200/80 text-stone-600'
                }`}
              >
                {hStr}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
