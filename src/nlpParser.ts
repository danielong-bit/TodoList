import { Category, addDaysStr } from './types';

export interface ParsedNaturalTask {
  cleanTitle: string;
  plannedDate?: string;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  categoryId?: string;
  categoryName?: string;
  tags: string[];
  isPriority: boolean;
  isDailyMustDo: boolean;
  hasSmartTokens: boolean;
  summaryParts: string[];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function calendarDate(year: number, month: number, day: number): string | undefined {
  if (year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const date = new Date(year, month - 1, day, 12);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return undefined;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function meridiemTime(h: string, m: string | undefined, period: string): string {
  const hour = Number(h) % 12 + (period.toLowerCase() === 'pm' ? 12 : 0);
  return `${pad2(hour)}:${m ?? '00'}`;
}

function addMinutesToHHMM(hhmm: string, mins: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = Math.min(23 * 60 + 59, Math.max(0, h * 60 + m + mins));
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

/**
 * Deterministic client-side natural-language task parser (Chinese & English).
 * Supports:
 * - Dates: 今天/today, 明天/tmr/tomorrow, 后天, 大后天, 周一..周日, 下周一..下周日, MM/DD, M月D日
 * - Deadlines: ddl:明天, ddl:11/25, 截止明天, due:tomorrow
 * - Time ranges & points: 14:00-15:30, 09:30, 下午3点, 今晚8点半, 10am-11am
 * - Categories: @work / @工作 / @life / @study / @content
 * - Tags: #加急 #深度专注
 * - Priority: ! / ！ / ★ / p1
 * - Daily habit: 每日必做 / 每天循环
 */
export function parseNaturalTaskInput(
  rawInput: string,
  todayStr: string,
  activeDateStr: string,
  categories: Category[]
): ParsedNaturalTask {
  let working = rawInput;
  const tags: string[] = [];
  let plannedDate: string | undefined;
  let dueDate: string | undefined;
  let startTime: string | undefined;
  let endTime: string | undefined;
  let categoryId: string | undefined;
  let categoryName: string | undefined;
  let isPriority = false;
  let isDailyMustDo = false;

  // 1. Extract #tags (supports Chinese & English characters, avoids matching "#11" numbers)
  working = working.replace(/(?:^|\s)#([^\s#.,!?;:，。！？；：]+)(?=\s|$)/g, (full, tagRaw: string) => {
    if (/^\d+$/.test(tagRaw)) return full;
    const clean = tagRaw.trim();
    if (clean && !tags.includes(clean)) {
      tags.push(clean);
    }
    return ' ';
  });

  // 2. Extract @category
  working = working.replace(/(?:^|\s)@([^\s@]+)(?=\s|$)/g, (full, catToken: string) => {
    const token = catToken.trim().toLowerCase();
    const aliasMap: Record<string, string> = {
      工作: 'work',
      生活: 'life',
      学习: 'study',
      创作: 'content',
      内容: 'content',
    };
    const mapped = aliasMap[token] || token;
    const found = categories.find(
      (c) =>
        c.name.toLowerCase() === mapped ||
        c.name.toLowerCase() === token ||
        c.id.replace(/^cat-/, '').toLowerCase() === mapped
    );
    if (found) {
      categoryId = found.id;
      categoryName = found.name;
      return ' ';
    }
    return full;
  });

  // 3. Extract explicit priority markers (! / ！ at end or standalone, p1, ★)
  if (/(?:^|\s)(?:!|！|★|p1|P1)(?=\s|$)/.test(working) || /(?:!|！)$/.test(working.trim())) {
    isPriority = true;
    working = working
      .replace(/(?:^|\s)(?:!|！|★|p1|P1)(?=\s|$)/g, ' ')
      .replace(/(?:!|！)+$/, ' ');
  }

  // 4. Extract explicit daily recurring marker
  if (/(?:每日必做|每天打卡|daily-must)/i.test(working)) {
    isDailyMustDo = true;
    working = working.replace(/(?:每日必做|每天打卡|daily-must)/gi, ' ');
  }

  // 5. Extract explicit deadline (ddl:..., due:..., 截止...)
  working = working.replace(
    /(?:^|\s)(?:ddl[:：]|due[:：]|截止(?:于|到)?)[ \t]*(\S+)/i,
    (full, ddlVal: string) => {
      const resolved = resolveDateToken(ddlVal.replace(/[，。,.]$/, ''), todayStr);
      if (resolved) {
        dueDate = resolved;
        return ' ';
      }
      return full;
    }
  );

  // Parse meridiem before generic HH:mm so "3:30pm" is never stored at 03:30.
  working = working.replace(
    /\b(1[0-2]|[1-9])(?::([0-5]\d))?\s*(am|pm)\s*(?:-|–|~|to)\s*(1[0-2]|[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i,
    (_, h1, m1, p1, h2, m2, p2) => {
      startTime = meridiemTime(h1, m1, p1);
      endTime = meridiemTime(h2, m2, p2);
      return ' ';
    }
  );
  if (!startTime) {
    working = working.replace(/\b(1[0-2]|[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i, (_, h, m, period) => {
      startTime = meridiemTime(h, m, period);
      endTime = addMinutesToHHMM(startTime, 60);
      return ' ';
    });
  }

  // 6. Extract HH:mm - HH:mm range (e.g. 14:00-15:30 or 9:00~10:30)
  if (!startTime) working = working.replace(
    /\b([01]?\d|2[0-3]):([0-5]\d)\s*(?:-|–|~|至|到)\s*([01]?\d|2[0-3]):([0-5]\d)\b/,
    (_full, h1: string, m1: string, h2: string, m2: string) => {
      startTime = `${pad2(Number(h1))}:${m1}`;
      endTime = `${pad2(Number(h2))}:${m2}`;
      return ' ';
    }
  );

  // 7. Extract single HH:mm time if not already matched
  if (!startTime) {
    working = working.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/, (_full, h1: string, m1: string) => {
      startTime = `${pad2(Number(h1))}:${m1}`;
      endTime = addMinutesToHHMM(startTime, 60);
      return ' ';
    });
  }

  // 8. Extract Chinese natural time (e.g., 下午3点半, 今晚8点, 上午10点)
  if (!startTime) {
    working = working.replace(
      /(今早|上午|早上|中午|下午|傍晚|今晚|晚上)?\s*(\d{1,2})\s*(?:点|时)(半|(\d{1,2})分?)?/,
      (full, period: string | undefined, hourStr: string, halfOrMin?: string, minDigits?: string) => {
        let hr = Number(hourStr);
        if (hr > 23) return full;
        if (period && /(下午|傍晚|今晚|晚上)/.test(period) && hr < 12) {
          hr += 12;
        } else if (period === '中午' && hr >= 1 && hr <= 3) {
          hr += 12;
        }
        if (period && /(今早|今晚)/.test(period) && !plannedDate) {
          plannedDate = todayStr;
        }
        const mins = halfOrMin === '半' ? 30 : minDigits ? Math.min(59, Number(minDigits)) : 0;
        startTime = `${pad2(hr)}:${pad2(mins)}`;
        endTime = addMinutesToHHMM(startTime, 60);
        return ' ';
      }
    );
  }

  // 9. Extract relative/natural planned date tokens
  const datePatterns: Array<{ regex: RegExp; resolve: (m: RegExpExecArray) => string | undefined }> = [
    {
      regex: /(?:^|\s)(今天|今日|today)(?=\s|$|[，,])/i,
      resolve: () => todayStr,
    },
    {
      regex: /(?:^|\s)(明天|明日|tomorrow|tmr)(?=\s|$|[，,])/i,
      resolve: () => addDaysStr(todayStr, 1),
    },
    {
      regex: /(?:^|\s)(后天)(?=\s|$)/,
      resolve: () => addDaysStr(todayStr, 2),
    },
    {
      regex: /(?:^|\s)(大后天)(?=\s|$)/,
      resolve: () => addDaysStr(todayStr, 3),
    },
    {
      regex: /(下周|本周|周|星期)([一二三四五六日天])/,
      resolve: (m) => {
        const prefix = m[1];
        const dayChar = m[2];
        const map: Record<string, number> = {
          日: 0,
          天: 0,
          一: 1,
          二: 2,
          三: 3,
          四: 4,
          五: 5,
          六: 6,
        };
        const targetDow = map[dayChar];
        if (targetDow === undefined) return undefined;
        const [y, mo, d] = todayStr.split('-').map(Number);
        const curDow = new Date(y, mo - 1, d).getDay();
        let diff = targetDow - curDow;
        if (prefix === '下周') {
          diff = (targetDow === 0 ? 7 : targetDow) - (curDow === 0 ? 7 : curDow) + 7;
        } else if (diff <= 0) {
          diff += 7;
        }
        return addDaysStr(todayStr, diff);
      },
    },
    {
      regex: /(?:^|\s)(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2})(?=\s|$|[，,])/,
      resolve: (m) => resolveDateToken(m[1], todayStr),
    },
    {
      regex: /(\d{1,2})月(\d{1,2})[日号]/,
      resolve: (m) => calendarDate(Number(todayStr.slice(0, 4)), Number(m[1]), Number(m[2])),
    },
  ];

  for (const dp of datePatterns) {
    const execMatch = dp.regex.exec(working);
    if (execMatch) {
      const resolved = dp.resolve(execMatch);
      if (resolved) {
        plannedDate = resolved;
        working =
          working.slice(0, execMatch.index) +
          ' ' +
          working.slice(execMatch.index + execMatch[0].length);
        break;
      }
    }
  }

  // Also check leading standalone "明天" / "今天" / "后天" glued right before Chinese verb (e.g. "明天评审设计稿")
  if (!plannedDate) {
    const glued = /^(今天|明天|后天|大后天)(?=.{2,})/.exec(working.trim());
    if (glued) {
      const word = glued[1];
      const offset = word === '今天' ? 0 : word === '明天' ? 1 : word === '后天' ? 2 : 3;
      plannedDate = addDaysStr(todayStr, offset);
      working = working.trim().slice(word.length);
    }
  }

  const cleanTitle = working.replace(/\s+/g, ' ').trim();
  const finalTitle = cleanTitle || rawInput.trim();

  const summaryParts: string[] = [];
  if (plannedDate) {
    summaryParts.push(
      plannedDate === todayStr
        ? '计划 今天'
        : plannedDate === addDaysStr(todayStr, 1)
        ? '计划 明天'
        : plannedDate === activeDateStr
        ? `计划 所选日期 ${plannedDate.slice(5)}`
        : `计划 ${plannedDate.slice(5)}`
    );
  }
  if (startTime) {
    summaryParts.push(endTime ? `${startTime}–${endTime}` : startTime);
  }
  if (dueDate) {
    summaryParts.push(`截止 ${dueDate.slice(5)}`);
  }
  if (categoryName) {
    summaryParts.push(`@${categoryName}`);
  }
  if (tags.length > 0) {
    summaryParts.push(tags.map((t) => `#${t}`).join(' '));
  }
  if (isPriority) {
    summaryParts.push('★ 重点');
  }
  if (isDailyMustDo) {
    summaryParts.push('每日必做');
  }

  return {
    cleanTitle: finalTitle,
    plannedDate,
    dueDate,
    startTime,
    endTime,
    categoryId,
    categoryName,
    tags,
    isPriority,
    isDailyMustDo,
    hasSmartTokens: summaryParts.length > 0 && cleanTitle.length > 0,
    summaryParts,
  };
}

function resolveDateToken(token: string, todayStr: string): string | undefined {
  const clean = token.trim().toLowerCase();
  if (clean === '今天' || clean === 'today') return todayStr;
  if (clean === '明天' || clean === 'tomorrow' || clean === 'tmr') return addDaysStr(todayStr, 1);
  if (clean === '后天') return addDaysStr(todayStr, 2);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (iso) return calendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const md = /^(\d{1,2})[/-](\d{1,2})$/.exec(clean);
  if (md) {
    return calendarDate(Number(todayStr.slice(0, 4)), Number(md[1]), Number(md[2]));
  }
  return undefined;
}
