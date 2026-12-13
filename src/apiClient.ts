import { AppDataState } from './types';
import { CalendarEventItem, HolidayRegionKey } from './googleCalendar';

export interface ServerWorkspaceEnvelope {
  schemaVersion: 2;
  revision: number;
  updatedAt: string;
  lastAutoBackupAt: string | null;
  state: AppDataState;
}

export interface ServerBackupSummary {
  id: string;
  label: string;
  kind: 'auto' | 'manual' | 'safety';
  createdAt: string;
  revision: number;
  taskCount: number;
  completedCount: number;
  transactionCount: number;
  sizeBytes: number;
}

export interface ServerHealthStatus {
  ok: boolean;
  serverTime: string;
  hasWorkspace: boolean;
  revision: number;
  updatedAt: string | null;
  taskCount: number;
  backupCount: number;
}

export async function fetchServerHealth(): Promise<ServerHealthStatus | null> {
  try {
    const res = await fetch('/api/health', { method: 'GET' });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.ok ? (data as ServerHealthStatus) : null;
  } catch {
    return null;
  }
}

export async function fetchServerWorkspace(): Promise<ServerWorkspaceEnvelope | null> {
  try {
    const res = await fetch('/api/state', { method: 'GET' });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.ok && data.envelope && data.envelope.state) {
      return data.envelope as ServerWorkspaceEnvelope;
    }
    return null;
  } catch {
    return null;
  }
}

export async function pushServerWorkspace(state: AppDataState): Promise<{
  ok: boolean;
  revision?: number;
  updatedAt?: string;
  backupCount?: number;
}> {
  try {
    const res = await fetch('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state }),
    });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    return {
      ok: Boolean(data?.ok),
      revision: data?.revision,
      updatedAt: data?.updatedAt,
      backupCount: data?.backupCount,
    };
  } catch {
    return { ok: false };
  }
}

export async function fetchServerBackups(): Promise<ServerBackupSummary[]> {
  try {
    const res = await fetch('/api/backups', { method: 'GET' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.snapshots) ? (data.snapshots as ServerBackupSummary[]) : [];
  } catch {
    return [];
  }
}

export async function createServerBackupSnapshot(
  state: AppDataState,
  label?: string
): Promise<{ ok: boolean; snapshots: ServerBackupSummary[] }> {
  try {
    const res = await fetch('/api/backups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state, label }),
    });
    if (!res.ok) return { ok: false, snapshots: [] };
    const data = await res.json();
    return {
      ok: Boolean(data?.ok),
      snapshots: Array.isArray(data?.snapshots) ? data.snapshots : [],
    };
  } catch {
    return { ok: false, snapshots: [] };
  }
}

export async function restoreServerBackupSnapshot(id: string): Promise<{
  ok: boolean;
  state?: AppDataState;
  snapshots?: ServerBackupSummary[];
}> {
  try {
    const res = await fetch(`/api/backups/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
    });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    return {
      ok: Boolean(data?.ok && data.state),
      state: data.state as AppDataState,
      snapshots: Array.isArray(data?.snapshots) ? data.snapshots : [],
    };
  } catch {
    return { ok: false };
  }
}

export async function deleteServerBackupSnapshot(
  id: string
): Promise<ServerBackupSummary[]> {
  try {
    const res = await fetch(`/api/backups/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.snapshots) ? data.snapshots : [];
  } catch {
    return [];
  }
}

export async function fetchBuiltinHolidays(
  startDateStr: string,
  endDateStr: string,
  region: HolidayRegionKey = 'auto'
): Promise<CalendarEventItem[]> {
  try {
    const locale =
      typeof navigator !== 'undefined' ? navigator.language || 'zh-CN' : 'zh-CN';
    const params = new URLSearchParams({
      region,
      locale,
      start: startDateStr,
      end: endDateStr,
    });
    const res = await fetch(`/api/holidays?${params.toString()}`, { method: 'GET' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.events) ? (data.events as CalendarEventItem[]) : [];
  } catch {
    return [];
  }
}

export async function downloadIcsSchedule(state: AppDataState): Promise<boolean> {
  try {
    const res = await fetch('/api/export/ics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state }),
    });
    if (!res.ok) return false;
    const icsText = await res.text();
    const blob = new Blob([icsText], { type: 'text/calendar; charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quietdesk-schedule-${new Date().toISOString().slice(0, 10)}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

export interface AiDecomposedSubtask {
  title: string;
  minutes: number;
}

export async function requestAiDecomposeTask(payload: {
  title: string;
  note?: string;
  categoryName?: string;
}): Promise<{
  ok: boolean;
  subtasks?: AiDecomposedSubtask[];
  tip?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/ai/decompose-task', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: typeof data?.error === 'string' ? data.error : 'AI 拆解请求失败，请稍后重试。',
      };
    }
    return {
      ok: true,
      subtasks: Array.isArray(data.subtasks) ? data.subtasks : [],
      tip: typeof data.tip === 'string' ? data.tip : undefined,
    };
  } catch {
    return { ok: false, error: '网络连接异常，无法连接 AI 拆解服务。' };
  }
}

export interface AiPlanDayTaskBrief {
  id: string;
  title: string;
  category: string;
  isPriority: boolean;
  dueDate?: string;
  postponeCount?: number;
}

export interface AiPlanDayResponse {
  ok: boolean;
  reflection?: {
    gains: string;
    issues: string;
    improvements: string;
  };
  topThree?: Array<{
    taskId?: string;
    title: string;
    reason: string;
    suggestedSlot: string;
  }>;
  encouragement?: string;
  error?: string;
}

export async function requestAiDayPlan(payload: {
  dateStr: string;
  nextDateStr: string;
  focusMinutes: number;
  expenseToday?: number;
  currencySymbol?: string;
  completedTasks: AiPlanDayTaskBrief[];
  uncompletedTasks: AiPlanDayTaskBrief[];
  tomorrowTasks: AiPlanDayTaskBrief[];
  overdueTasks: AiPlanDayTaskBrief[];
}): Promise<AiPlanDayResponse> {
  try {
    const res = await fetch('/api/ai/plan-day', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: typeof data?.error === 'string' ? data.error : 'AI 复盘副驾请求失败，请稍后重试。',
      };
    }
    return {
      ok: true,
      reflection: data.reflection,
      topThree: Array.isArray(data.topThree) ? data.topThree : [],
      encouragement: typeof data.encouragement === 'string' ? data.encouragement : undefined,
    };
  } catch {
    return { ok: false, error: '网络连接异常，无法连接 AI 复盘副驾。' };
  }
}

