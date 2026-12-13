import { addDaysStr } from './types';

export type HolidayRegionKey =
  | 'auto'
  | 'malaysia'
  | 'china'
  | 'singapore'
  | 'hongkong'
  | 'taiwan'
  | 'usa'
  | 'uk'
  | 'japan';

export interface HolidayRegionOption {
  key: HolidayRegionKey;
  label: string;
  calendarId?: string;
}

export const HOLIDAY_REGION_OPTIONS: HolidayRegionOption[] = [
  { key: 'auto', label: '自动 (已订阅/系统区域)' },
  {
    key: 'malaysia',
    label: '马来西亚 · Malaysia',
    calendarId: 'en.malaysia#holiday@group.v.calendar.google.com',
  },
  {
    key: 'china',
    label: '中国大陆 · China',
    calendarId: 'zh.china#holiday@group.v.calendar.google.com',
  },
  {
    key: 'singapore',
    label: '新加坡 · Singapore',
    calendarId: 'en.singapore#holiday@group.v.calendar.google.com',
  },
  {
    key: 'hongkong',
    label: '中国香港 · Hong Kong',
    calendarId: 'zh_tw.hong_kong#holiday@group.v.calendar.google.com',
  },
  {
    key: 'taiwan',
    label: '中国台湾 · Taiwan',
    calendarId: 'zh_tw.taiwan#holiday@group.v.calendar.google.com',
  },
  {
    key: 'usa',
    label: '美国 · United States',
    calendarId: 'en.usa#holiday@group.v.calendar.google.com',
  },
  {
    key: 'uk',
    label: '英国 · United Kingdom',
    calendarId: 'en.uk#holiday@group.v.calendar.google.com',
  },
  {
    key: 'japan',
    label: '日本 · Japan',
    calendarId: 'ja.japanese#holiday@group.v.calendar.google.com',
  },
];

export interface CalendarEventItem {
  id: string;
  title: string;
  dateStr: string; // YYYY-MM-DD
  isAllDay: boolean;
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  kind: 'holiday' | 'important';
  calendarSummary: string;
  calendarId: string;
  htmlLink?: string;
  location?: string;
}

interface GoogleCalendarListEntry {
  id: string;
  summary?: string;
  primary?: boolean;
  selected?: boolean;
}

interface GoogleCalendarApiEvent {
  id: string;
  summary?: string;
  status?: string;
  htmlLink?: string;
  location?: string;
  start?: {
    date?: string;
    dateTime?: string;
  };
  end?: {
    date?: string;
    dateTime?: string;
  };
}

const REGION_STORAGE_KEY = 'quietdesk_gcal_holiday_region_v1';

export function loadHolidayRegion(): HolidayRegionKey {
  try {
    const val = window.localStorage.getItem(REGION_STORAGE_KEY);
    if (val && HOLIDAY_REGION_OPTIONS.some((opt) => opt.key === val)) {
      return val as HolidayRegionKey;
    }
  } catch {
    // ignore
  }
  return 'auto';
}

export function saveHolidayRegion(region: HolidayRegionKey): void {
  try {
    window.localStorage.setItem(REGION_STORAGE_KEY, region);
  } catch {
    // ignore
  }
}

function getDefaultHolidayCalendarFromLocale(): {
  id: string;
  summary: string;
} {
  const lang = (
    typeof navigator !== 'undefined' ? navigator.language : 'en-US'
  ).toLowerCase();
  if (lang.includes('my') || lang === 'ms') {
    return {
      id: 'en.malaysia#holiday@group.v.calendar.google.com',
      summary: 'Holidays in Malaysia',
    };
  }
  if (lang === 'zh-cn' || lang === 'zh-hans') {
    return {
      id: 'zh.china#holiday@group.v.calendar.google.com',
      summary: '中国节假日',
    };
  }
  if (lang === 'zh-hk') {
    return {
      id: 'zh_tw.hong_kong#holiday@group.v.calendar.google.com',
      summary: '香港节假日',
    };
  }
  if (lang === 'zh-tw' || lang === 'zh-hant') {
    return {
      id: 'zh_tw.taiwan#holiday@group.v.calendar.google.com',
      summary: '台湾节假日',
    };
  }
  if (lang.includes('sg')) {
    return {
      id: 'en.singapore#holiday@group.v.calendar.google.com',
      summary: 'Holidays in Singapore',
    };
  }
  if (lang.startsWith('ja')) {
    return {
      id: 'ja.japanese#holiday@group.v.calendar.google.com',
      summary: '日本の祝日',
    };
  }
  if (lang === 'en-gb') {
    return {
      id: 'en.uk#holiday@group.v.calendar.google.com',
      summary: 'Holidays in United Kingdom',
    };
  }
  return {
    id: 'en.usa#holiday@group.v.calendar.google.com',
    summary: 'Holidays in United States',
  };
}

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toLocalTimeStr(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

function expandEventToDateItems(
  raw: GoogleCalendarApiEvent,
  calendarId: string,
  calendarSummary: string,
  kind: 'holiday' | 'important'
): CalendarEventItem[] {
  if (!raw || raw.status === 'cancelled') return [];
  const title = (raw.summary || '').trim() || (kind === 'holiday' ? '公共假日' : '重要日程');

  if (raw.start?.date) {
    const startDateStr = raw.start.date;
    const endDateStr = raw.end?.date || addDaysStr(startDateStr, 1);
    const items: CalendarEventItem[] = [];
    // Expand up to 5 days max for multi-day all-day events
    let cursor = startDateStr;
    let safety = 0;
    while (cursor < endDateStr && safety < 5) {
      items.push({
        id: `${calendarId}:${raw.id}:${cursor}`,
        title,
        dateStr: cursor,
        isAllDay: true,
        kind,
        calendarSummary,
        calendarId,
        htmlLink: raw.htmlLink,
        location: raw.location,
      });
      cursor = addDaysStr(cursor, 1);
      safety += 1;
    }
    if (items.length === 0) {
      items.push({
        id: `${calendarId}:${raw.id}:${startDateStr}`,
        title,
        dateStr: startDateStr,
        isAllDay: true,
        kind,
        calendarSummary,
        calendarId,
        htmlLink: raw.htmlLink,
        location: raw.location,
      });
    }
    return items;
  }

  if (raw.start?.dateTime) {
    const startDt = new Date(raw.start.dateTime);
    if (isNaN(startDt.getTime())) return [];
    const endDt = raw.end?.dateTime ? new Date(raw.end.dateTime) : null;
    const dateStr = toLocalDateStr(startDt);
    return [
      {
        id: `${calendarId}:${raw.id}:${dateStr}`,
        title,
        dateStr,
        isAllDay: false,
        startTime: toLocalTimeStr(startDt),
        endTime:
          endDt && !isNaN(endDt.getTime()) ? toLocalTimeStr(endDt) : undefined,
        kind,
        calendarSummary,
        calendarId,
        htmlLink: raw.htmlLink,
        location: raw.location,
      },
    ];
  }

  return [];
}

export interface FetchGoogleCalendarResult {
  eventsByDate: Record<string, CalendarEventItem[]>;
  allEvents: CalendarEventItem[];
  needsReauth?: boolean;
  errorMessage?: string;
}

export async function fetchGoogleCalendarHighlights(
  accessToken: string,
  startDateStr: string,
  endDateStr: string,
  holidayRegion: HolidayRegionKey = 'auto'
): Promise<FetchGoogleCalendarResult> {
  const timeMin = new Date(`${startDateStr}T00:00:00`).toISOString();
  const timeMax = new Date(`${endDateStr}T23:59:59`).toISOString();

  // 1. Discover subscribed calendars via CalendarList API
  const listRes = await fetch(
    'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader&maxResults=40',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (listRes.status === 401 || listRes.status === 403) {
    return {
      eventsByDate: {},
      allEvents: [],
      needsReauth: true,
      errorMessage: '需要重新授权 Google 日历读取权限',
    };
  }

  if (!listRes.ok) {
    const errText = await listRes.text().catch(() => '');
    throw new Error(`获取日历列表失败 (${listRes.status}): ${errText}`);
  }

  const listJson = await listRes.json();
  const entries: GoogleCalendarListEntry[] = Array.isArray(listJson.items)
    ? listJson.items
    : [];

  const targetCalendars: Array<{
    id: string;
    summary: string;
    kind: 'holiday' | 'important';
  }> = [];

  // Primary & selected non-holiday calendars (for important events)
  const personalCalendars = entries
    .filter(
      (c) =>
        !c.id.includes('#holiday@group.v.calendar.google.com') &&
        !c.id.includes('#contacts@group.v.calendar.google.com') &&
        (c.primary || c.selected !== false)
    )
    .slice(0, 4);

  for (const cal of personalCalendars) {
    targetCalendars.push({
      id: cal.id,
      summary: cal.primary ? '主日历' : cal.summary || '重要日历',
      kind: 'important',
    });
  }

  // Fallback to 'primary' if calendarList was empty
  if (personalCalendars.length === 0) {
    targetCalendars.push({
      id: 'primary',
      summary: '主日历',
      kind: 'important',
    });
  }

  // Holiday calendar(s)
  if (holidayRegion !== 'auto') {
    const regionOpt = HOLIDAY_REGION_OPTIONS.find(
      (opt) => opt.key === holidayRegion
    );
    if (regionOpt?.calendarId) {
      targetCalendars.push({
        id: regionOpt.calendarId,
        summary: regionOpt.label,
        kind: 'holiday',
      });
    }
  } else {
    const subscribedHolidays = entries.filter((c) =>
      c.id.includes('#holiday@group.v.calendar.google.com')
    );
    if (subscribedHolidays.length > 0) {
      for (const hCal of subscribedHolidays.slice(0, 2)) {
        targetCalendars.push({
          id: hCal.id,
          summary: hCal.summary || '公共假日',
          kind: 'holiday',
        });
      }
    } else {
      const localeHoliday = getDefaultHolidayCalendarFromLocale();
      targetCalendars.push({
        id: localeHoliday.id,
        summary: localeHoliday.summary,
        kind: 'holiday',
      });
    }
  }

  // 2. Fetch events across selected calendars in parallel
  const eventRequests = targetCalendars.map(async (cal) => {
    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      cal.id
    )}/events?timeMin=${encodeURIComponent(
      timeMin
    )}&timeMax=${encodeURIComponent(
      timeMax
    )}&singleEvents=true&orderBy=startTime&maxResults=120`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 401 || res.status === 403) {
      return { unauthorized: true as const, items: [] as CalendarEventItem[] };
    }
    if (!res.ok) {
      return { unauthorized: false as const, items: [] as CalendarEventItem[] };
    }

    const json = await res.json();
    const rawItems: GoogleCalendarApiEvent[] = Array.isArray(json.items)
      ? json.items
      : [];
    const normalized: CalendarEventItem[] = [];
    for (const ev of rawItems) {
      normalized.push(
        ...expandEventToDateItems(ev, cal.id, cal.summary, cal.kind)
      );
    }
    return { unauthorized: false as const, items: normalized };
  });

  const results = await Promise.all(eventRequests);
  if (results.every((r) => r.unauthorized)) {
    return {
      eventsByDate: {},
      allEvents: [],
      needsReauth: true,
      errorMessage: '请重新登录 Google 以授予日历事件读取权限',
    };
  }

  const eventsByDate: Record<string, CalendarEventItem[]> = {};
  const dedupSet = new Set<string>();
  const allEvents: CalendarEventItem[] = [];

  for (const r of results) {
    for (const item of r.items) {
      const dedupKey = `${item.dateStr}::${item.kind}::${item.title.toLowerCase()}`;
      if (dedupSet.has(dedupKey)) continue;
      dedupSet.add(dedupKey);
      allEvents.push(item);
      if (!eventsByDate[item.dateStr]) {
        eventsByDate[item.dateStr] = [];
      }
      eventsByDate[item.dateStr].push(item);
    }
  }

  // Sort each day's events: holidays first, then all-day important, then timed important
  for (const key of Object.keys(eventsByDate)) {
    eventsByDate[key].sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'holiday' ? -1 : 1;
      if (a.isAllDay !== b.isAllDay) return a.isAllDay ? -1 : 1;
      return (a.startTime || '').localeCompare(b.startTime || '');
    });
  }

  allEvents.sort((a, b) => {
    const cmp = a.dateStr.localeCompare(b.dateStr);
    if (cmp !== 0) return cmp;
    if (a.kind !== b.kind) return a.kind === 'holiday' ? -1 : 1;
    return (a.startTime || '').localeCompare(b.startTime || '');
  });

  return {
    eventsByDate,
    allEvents,
  };
}

export function buildGoogleCalendarCreateUrl(params: {
  title: string;
  dateStr: string;
  startTime?: string;
  endTime?: string;
  details?: string;
}): string {
  const cleanDate = params.dateStr.replace(/-/g, '');
  let datesParam = `${cleanDate}/${addDaysStr(params.dateStr, 1).replace(/-/g, '')}`;

  if (params.startTime) {
    const [sh, sm] = params.startTime.split(':').map(Number);
    if (!isNaN(sh) && !isNaN(sm)) {
      const startDate = new Date(`${params.dateStr}T${params.startTime}:00`);
      const endDate = params.endTime
        ? new Date(`${params.dateStr}T${params.endTime}:00`)
        : new Date(startDate.getTime() + 60 * 60 * 1000);
      const fmtUtc = (d: Date) =>
        d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
      if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
        datesParam = `${fmtUtc(startDate)}/${fmtUtc(endDate)}`;
      }
    }
  }

  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.title,
    dates: datesParam,
  });
  if (params.details) {
    query.set('details', params.details);
  }
  return `https://calendar.google.com/calendar/render?${query.toString()}`;
}
