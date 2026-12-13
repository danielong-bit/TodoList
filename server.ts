import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeText(input: unknown, maxLen: number): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, maxLen);
}

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, '.data');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const WORKSPACE_FILE = path.join(DATA_DIR, 'workspace.json');

const MAX_AUTO_BACKUPS = 12;
const MAX_MANUAL_BACKUPS = 12;
const AUTO_BACKUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

interface StoredSubtask {
  id: string;
  title: string;
  done: boolean;
}

interface StoredTask {
  id: string;
  title: string;
  categoryId: string;
  status: 'todo' | 'pending' | 'completed' | 'cancelled';
  plannedDate: string;
  dueDate?: string;
  startTime?: string;
  endTime?: string;
  tags?: string[];
  subtasks?: StoredSubtask[];
  note?: string;
  isPriority: boolean;
  isArchived?: boolean;
  postponeCount?: number;
  createdAt: string;
  completedAt?: string;
  updatedAt?: string;
}

interface StoredCategory {
  id: string;
  name: string;
  color?: string;
}

interface StoredAccount {
  id: string;
  name: string;
  type: string;
  balance: number;
}

interface StoredTransaction {
  id: string;
  type: 'expense' | 'income';
  amount: number;
  date: string;
}

interface StoredWorkspaceState {
  version: number;
  categories: StoredCategory[];
  tasks: StoredTask[];
  accounts?: StoredAccount[];
  transactions?: StoredTransaction[];
  weeklyMissions?: unknown[];
  dailyMustDos?: unknown[];
  routinePacks?: unknown[];
  studioGoals?: unknown[];
  studioNotes?: unknown[];
  studioCountdowns?: unknown[];
  mascotPet?: Record<string, unknown>;
  reviews?: Record<string, unknown>;
  drafts?: Record<string, unknown>;
  tombstones?: Record<string, unknown>;
  settings?: Record<string, unknown>;
}

interface ServerWorkspaceEnvelope {
  schemaVersion: 2;
  revision: number;
  updatedAt: string;
  lastAutoBackupAt: string | null;
  state: StoredWorkspaceState;
}

interface BackupSnapshotFile {
  id: string;
  label: string;
  kind: 'auto' | 'manual' | 'safety';
  createdAt: string;
  revision: number;
  taskCount: number;
  completedCount: number;
  transactionCount: number;
  state: StoredWorkspaceState;
}

interface HolidaySeed {
  monthDay: string; // MM-DD or YYYY-MM-DD
  year?: number;
  title: string;
}

const REGIONAL_HOLIDAYS: Record<string, { summary: string; items: HolidaySeed[] }> = {
  china: {
    summary: '中国节假日',
    items: [
      { monthDay: '01-01', title: '元旦' },
      { year: 2025, monthDay: '01-28', title: '除夕' },
      { year: 2025, monthDay: '01-29', title: '春节' },
      { year: 2025, monthDay: '04-04', title: '清明节' },
      { monthDay: '05-01', title: '劳动节' },
      { year: 2025, monthDay: '05-31', title: '端午节' },
      { monthDay: '10-01', title: '国庆节' },
      { year: 2025, monthDay: '10-06', title: '中秋节' },
      { year: 2026, monthDay: '02-16', title: '除夕' },
      { year: 2026, monthDay: '02-17', title: '春节' },
      { year: 2026, monthDay: '03-03', title: '元宵节' },
      { year: 2026, monthDay: '04-05', title: '清明节' },
      { year: 2026, monthDay: '06-19', title: '端午节' },
      { year: 2026, monthDay: '09-25', title: '中秋节' },
      { year: 2026, monthDay: '10-02', title: '国庆假期' },
      { year: 2026, monthDay: '10-03', title: '国庆假期' },
      { year: 2027, monthDay: '02-05', title: '除夕' },
      { year: 2027, monthDay: '02-06', title: '春节' },
      { year: 2027, monthDay: '04-05', title: '清明节' },
      { year: 2027, monthDay: '06-09', title: '端午节' },
      { year: 2027, monthDay: '09-15', title: '中秋节' },
    ],
  },
  malaysia: {
    summary: '马来西亚公共假期 · Malaysia',
    items: [
      { monthDay: '01-01', title: 'New Year’s Day · 元旦' },
      { year: 2026, monthDay: '02-01', title: 'Thaipusam · 大宝森节' },
      { year: 2026, monthDay: '02-17', title: 'Chinese New Year · 农历新年' },
      { year: 2026, monthDay: '02-18', title: 'Chinese New Year Day 2 · 年初二' },
      { year: 2026, monthDay: '03-20', title: 'Hari Raya Aidilfitri · 开斋节' },
      { year: 2026, monthDay: '03-21', title: 'Hari Raya Aidilfitri Day 2' },
      { monthDay: '05-01', title: 'Labour Day · 劳动节' },
      { year: 2026, monthDay: '05-27', title: 'Hari Raya Haji · 哈芝节' },
      { year: 2026, monthDay: '05-31', title: 'Wesak Day · 卫塞节' },
      { year: 2026, monthDay: '06-01', title: 'Agong’s Birthday · 最高元首诞辰' },
      { monthDay: '08-31', title: 'Merdeka Day · 国庆日' },
      { monthDay: '09-16', title: 'Malaysia Day · 马来西亚日' },
      { year: 2026, monthDay: '11-08', title: 'Deepavali · 屠妖节' },
      { monthDay: '12-25', title: 'Christmas Day · 圣诞节' },
      { year: 2027, monthDay: '02-06', title: 'Chinese New Year · 农历新年' },
      { year: 2027, monthDay: '03-10', title: 'Hari Raya Aidilfitri · 开斋节' },
    ],
  },
  singapore: {
    summary: '新加坡公共假期 · Singapore',
    items: [
      { monthDay: '01-01', title: 'New Year’s Day · 元旦' },
      { year: 2026, monthDay: '02-17', title: 'Chinese New Year · 农历新年' },
      { year: 2026, monthDay: '02-18', title: 'Chinese New Year Day 2' },
      { year: 2026, monthDay: '03-20', title: 'Hari Raya Puasa · 开斋节' },
      { year: 2026, monthDay: '04-03', title: 'Good Friday · 耶稣受难日' },
      { monthDay: '05-01', title: 'Labour Day · 劳动节' },
      { year: 2026, monthDay: '05-27', title: 'Hari Raya Haji · 哈芝节' },
      { year: 2026, monthDay: '05-31', title: 'Vesak Day · 卫塞节' },
      { monthDay: '08-09', title: 'National Day · 新加坡国庆日' },
      { year: 2026, monthDay: '11-08', title: 'Deepavali · 屠妖节' },
      { monthDay: '12-25', title: 'Christmas Day · 圣诞节' },
    ],
  },
  hongkong: {
    summary: '香港公众假期 · Hong Kong',
    items: [
      { monthDay: '01-01', title: '元旦' },
      { year: 2026, monthDay: '02-17', title: '农历年初一' },
      { year: 2026, monthDay: '02-18', title: '农历年初二' },
      { year: 2026, monthDay: '02-19', title: '农历年初三' },
      { year: 2026, monthDay: '04-03', title: '耶稣受难节' },
      { year: 2026, monthDay: '04-05', title: '清明节' },
      { year: 2026, monthDay: '04-06', title: '复活节星期一' },
      { monthDay: '05-01', title: '劳动节' },
      { year: 2026, monthDay: '05-24', title: '佛诞' },
      { year: 2026, monthDay: '06-19', title: '端午节' },
      { monthDay: '07-01', title: '香港特别行政区成立纪念日' },
      { year: 2026, monthDay: '09-26', title: '中秋节翌日' },
      { monthDay: '10-01', title: '国庆日' },
      { year: 2026, monthDay: '10-18', title: '重阳节' },
      { monthDay: '12-25', title: '圣诞节' },
      { monthDay: '12-26', title: '圣诞节后第一个周日' },
    ],
  },
  taiwan: {
    summary: '台湾国定假日 · Taiwan',
    items: [
      { monthDay: '01-01', title: '开国纪念日 / 元旦' },
      { year: 2026, monthDay: '02-16', title: '除夕' },
      { year: 2026, monthDay: '02-17', title: '春节' },
      { monthDay: '02-28', title: '和平纪念日' },
      { monthDay: '04-04', title: '儿童节' },
      { year: 2026, monthDay: '04-05', title: '清明节' },
      { monthDay: '05-01', title: '劳动节' },
      { year: 2026, monthDay: '06-19', title: '端午节' },
      { year: 2026, monthDay: '09-25', title: '中秋节' },
      { monthDay: '10-10', title: '双十节' },
    ],
  },
  usa: {
    summary: 'US Federal Holidays',
    items: [
      { monthDay: '01-01', title: 'New Year’s Day' },
      { year: 2026, monthDay: '01-19', title: 'Martin Luther King Jr. Day' },
      { year: 2026, monthDay: '02-16', title: 'Presidents’ Day' },
      { year: 2026, monthDay: '05-25', title: 'Memorial Day' },
      { monthDay: '06-19', title: 'Juneteenth' },
      { monthDay: '07-04', title: 'Independence Day' },
      { year: 2026, monthDay: '09-07', title: 'Labor Day' },
      { year: 2026, monthDay: '10-12', title: 'Indigenous Peoples’ Day' },
      { monthDay: '11-11', title: 'Veterans Day' },
      { year: 2026, monthDay: '11-26', title: 'Thanksgiving Day' },
      { monthDay: '12-25', title: 'Christmas Day' },
    ],
  },
  uk: {
    summary: 'UK Bank Holidays',
    items: [
      { monthDay: '01-01', title: 'New Year’s Day' },
      { year: 2026, monthDay: '04-03', title: 'Good Friday' },
      { year: 2026, monthDay: '04-06', title: 'Easter Monday' },
      { year: 2026, monthDay: '05-04', title: 'Early May Bank Holiday' },
      { year: 2026, monthDay: '05-25', title: 'Spring Bank Holiday' },
      { year: 2026, monthDay: '08-31', title: 'Summer Bank Holiday' },
      { monthDay: '12-25', title: 'Christmas Day' },
      { monthDay: '12-26', title: 'Boxing Day' },
    ],
  },
  japan: {
    summary: '日本の祝日 · Japan',
    items: [
      { monthDay: '01-01', title: '元日' },
      { monthDay: '02-11', title: '建国記念の日' },
      { monthDay: '02-23', title: '天皇誕生日' },
      { year: 2026, monthDay: '03-20', title: '春分の日' },
      { monthDay: '04-29', title: '昭和の日' },
      { monthDay: '05-03', title: '憲法記念日' },
      { monthDay: '05-04', title: 'みどりの日' },
      { monthDay: '05-05', title: 'こどもの日' },
      { monthDay: '08-11', title: '山の日' },
      { monthDay: '11-03', title: '文化の日' },
      { monthDay: '11-23', title: '勤労感謝の日' },
    ],
  },
};

async function ensureStorageDirs(): Promise<void> {
  await fsp.mkdir(BACKUPS_DIR, { recursive: true });
}

async function atomicWriteJson(filePath: string, data: unknown): Promise<void> {
  await ensureStorageDirs();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  const payload = JSON.stringify(data, null, 2);
  await fsp.writeFile(tmpPath, payload, 'utf-8');
  await fsp.rename(tmpPath, filePath);
}

async function readWorkspaceEnvelope(): Promise<ServerWorkspaceEnvelope | null> {
  try {
    const raw = await fsp.readFile(WORKSPACE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.schemaVersion === 2 &&
      parsed.state &&
      Array.isArray(parsed.state.tasks) &&
      Array.isArray(parsed.state.categories)
    ) {
      return parsed as ServerWorkspaceEnvelope;
    }
  } catch {
    // Workspace file not initialized yet
  }
  return null;
}

function isValidWorkspaceState(candidate: unknown): candidate is StoredWorkspaceState {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as Record<string, unknown>;
  return Array.isArray(obj.tasks) && Array.isArray(obj.categories);
}

async function listSnapshotSummaries(): Promise<
  Array<Omit<BackupSnapshotFile, 'state'> & { sizeBytes: number }>
> {
  await ensureStorageDirs();
  let files: string[] = [];
  try {
    files = await fsp.readdir(BACKUPS_DIR);
  } catch {
    return [];
  }

  const summaries: Array<Omit<BackupSnapshotFile, 'state'> & { sizeBytes: number }> = [];
  for (const fname of files) {
    if (!fname.endsWith('.json')) continue;
    const fullPath = path.join(BACKUPS_DIR, fname);
    try {
      const [stat, content] = await Promise.all([
        fsp.stat(fullPath),
        fsp.readFile(fullPath, 'utf-8'),
      ]);
      const parsed = JSON.parse(content) as BackupSnapshotFile;
      if (parsed && parsed.id && parsed.createdAt) {
        summaries.push({
          id: parsed.id,
          label: parsed.label || '自动快照',
          kind: parsed.kind || 'auto',
          createdAt: parsed.createdAt,
          revision: parsed.revision || 1,
          taskCount: parsed.taskCount ?? (parsed.state?.tasks?.length || 0),
          completedCount:
            parsed.completedCount ??
            (parsed.state?.tasks?.filter((t) => t.status === 'completed').length || 0),
          transactionCount:
            parsed.transactionCount ?? (parsed.state?.transactions?.length || 0),
          sizeBytes: stat.size,
        });
      }
    } catch {
      // Ignore malformed backup file
    }
  }

  summaries.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return summaries;
}

async function pruneOldBackups(): Promise<void> {
  const summaries = await listSnapshotSummaries();
  const autoList = summaries.filter((s) => s.kind === 'auto' || s.kind === 'safety');
  const manualList = summaries.filter((s) => s.kind === 'manual');

  const toDelete = [
    ...autoList.slice(MAX_AUTO_BACKUPS),
    ...manualList.slice(MAX_MANUAL_BACKUPS),
  ];

  for (const item of toDelete) {
    const safeId = path.basename(item.id);
    const targetPath = path.join(BACKUPS_DIR, `${safeId}.json`);
    await fsp.unlink(targetPath).catch(() => {});
  }
}

async function createBackupSnapshot(
  state: StoredWorkspaceState,
  revision: number,
  kind: 'auto' | 'manual' | 'safety',
  customLabel?: string
): Promise<Omit<BackupSnapshotFile, 'state'>> {
  const now = new Date();
  const nowIso = now.toISOString();
  const stamp = nowIso.replace(/[:.]/g, '-');
  const id = `snap-${kind}-${stamp}-${Math.random().toString(36).slice(2, 6)}`;
  const taskCount = Array.isArray(state.tasks) ? state.tasks.length : 0;
  const completedCount = Array.isArray(state.tasks)
    ? state.tasks.filter((t) => t.status === 'completed').length
    : 0;
  const transactionCount = Array.isArray(state.transactions)
    ? state.transactions.length
    : 0;

  const defaultLabel =
    kind === 'manual'
      ? '手动备份快照'
      : kind === 'safety'
      ? '恢复前安全快照'
      : '服务端自动滚动快照';

  const snapshot: BackupSnapshotFile = {
    id,
    label: (customLabel || '').trim() || defaultLabel,
    kind,
    createdAt: nowIso,
    revision,
    taskCount,
    completedCount,
    transactionCount,
    state,
  };

  await atomicWriteJson(path.join(BACKUPS_DIR, `${id}.json`), snapshot);
  await pruneOldBackups();

  return {
    id,
    label: snapshot.label,
    kind,
    createdAt: nowIso,
    revision,
    taskCount,
    completedCount,
    transactionCount,
  };
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function addOneDayStr(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function buildIcsCalendar(state: StoredWorkspaceState): string {
  const catMap = new Map<string, string>();
  for (const c of state.categories || []) {
    catMap.set(c.id, c.name);
  }

  const dtStamp =
    new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QuietDesk Todo//Schedule Export//CN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:QuietDesk 待办日程',
  ];

  const exportableTasks = (state.tasks || []).filter(
    (t) => !t.isArchived && t.status !== 'cancelled' && /^\d{4}-\d{2}-\d{2}$/.test(t.plannedDate)
  );

  for (const task of exportableTasks) {
    const cleanDate = task.plannedDate.replace(/-/g, '');
    const uid = `${task.id.replace(/[^a-zA-Z0-9_-]/g, '')}@quietdesk.local`;
    const prefix = task.status === 'completed' ? '✓ ' : task.isPriority ? '★ ' : '';
    const summary = escapeIcsText(`${prefix}${task.title}`);

    const descParts: string[] = [];
    const catName = catMap.get(task.categoryId);
    if (catName) descParts.push(`分类: ${catName}`);
    if (task.dueDate) descParts.push(`截止日期: ${task.dueDate}`);
    if (task.tags && task.tags.length > 0) {
      descParts.push(`标签: ${task.tags.map((tg) => `#${tg}`).join(' ')}`);
    }
    if (task.subtasks && task.subtasks.length > 0) {
      descParts.push(
        '子步骤:\n' +
          task.subtasks
            .map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title}`)
            .join('\n')
      );
    }
    if (task.note && task.note.trim()) {
      descParts.push(`备注:\n${task.note.trim()}`);
    }

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);

    if (task.startTime && /^\d{2}:\d{2}$/.test(task.startTime)) {
      const startClean = task.startTime.replace(':', '') + '00';
      let endClean = '';
      if (task.endTime && /^\d{2}:\d{2}$/.test(task.endTime)) {
        endClean = task.endTime.replace(':', '') + '00';
      } else {
        const [hh, mm] = task.startTime.split(':').map(Number);
        const nextHour = Math.min(23, (hh || 9) + 1);
        endClean = `${String(nextHour).padStart(2, '0')}${String(mm || 0).padStart(2, '0')}00`;
      }
      lines.push(`DTSTART:${cleanDate}T${startClean}`);
      lines.push(`DTEND:${cleanDate}T${endClean}`);
    } else {
      const nextDayClean = addOneDayStr(task.plannedDate).replace(/-/g, '');
      lines.push(`DTSTART;VALUE=DATE:${cleanDate}`);
      lines.push(`DTEND;VALUE=DATE:${nextDayClean}`);
    }

    lines.push(`SUMMARY:${summary}`);
    if (descParts.length > 0) {
      lines.push(`DESCRIPTION:${escapeIcsText(descParts.join('\n\n'))}`);
    }
    lines.push(
      `STATUS:${task.status === 'completed' ? 'COMPLETED' : 'CONFIRMED'}`
    );
    lines.push(`PRIORITY:${task.isPriority ? '1' : '5'}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

function resolveRegionKey(rawRegion: string, rawLocale: string): string {
  const r = (rawRegion || 'auto').toLowerCase();
  if (r !== 'auto' && REGIONAL_HOLIDAYS[r]) {
    return r;
  }
  const loc = (rawLocale || 'zh-cn').toLowerCase();
  if (loc.includes('my') || loc === 'ms') return 'malaysia';
  if (loc.includes('sg')) return 'singapore';
  if (loc === 'zh-hk') return 'hongkong';
  if (loc === 'zh-tw' || loc === 'zh-hant') return 'taiwan';
  if (loc.startsWith('ja')) return 'japan';
  if (loc === 'en-gb') return 'uk';
  if (loc.startsWith('en')) return 'usa';
  return 'china';
}

async function startServer() {
  await ensureStorageDirs();
  const app = express();

  app.use(express.json({ limit: '15mb' }));

  // 1. Backend Health & Storage Status
  app.get('/api/health', async (_req: Request, res: Response) => {
    const [envelope, backups] = await Promise.all([
      readWorkspaceEnvelope(),
      listSnapshotSummaries(),
    ]);
    res.json({
      ok: true,
      serverTime: new Date().toISOString(),
      hasWorkspace: Boolean(envelope),
      revision: envelope?.revision ?? 0,
      updatedAt: envelope?.updatedAt ?? null,
      taskCount: envelope?.state.tasks.length ?? 0,
      backupCount: backups.length,
    });
  });

  // 2. Read Persisted Server Workspace
  app.get('/api/state', async (_req: Request, res: Response) => {
    const envelope = await readWorkspaceEnvelope();
    res.json({
      ok: true,
      envelope,
    });
  });

  // 3. Persist Workspace Atomically + Throttled Rolling Auto-Backup
  app.put('/api/state', async (req: Request, res: Response) => {
    try {
      const candidate = req.body?.state ?? req.body;
      if (!isValidWorkspaceState(candidate)) {
        res.status(400).json({
          ok: false,
          error: 'Invalid workspace payload: tasks and categories arrays are required.',
        });
        return;
      }

      const existing = await readWorkspaceEnvelope();
      const nowIso = new Date().toISOString();
      const nextRevision = (existing?.revision ?? 0) + 1;

      let lastAutoBackupAt = existing?.lastAutoBackupAt ?? null;
      const elapsedSinceBackup = lastAutoBackupAt
        ? Date.now() - Date.parse(lastAutoBackupAt)
        : Number.POSITIVE_INFINITY;

      const prevTaskCount = existing?.state.tasks.length ?? 0;
      const hasMeaningfulData = candidate.tasks.length > 0 || (candidate.transactions?.length ?? 0) > 0;
      const shouldCreateAutoBackup =
        hasMeaningfulData &&
        (!lastAutoBackupAt ||
          elapsedSinceBackup >= AUTO_BACKUP_INTERVAL_MS ||
          Math.abs(candidate.tasks.length - prevTaskCount) >= 5);

      if (shouldCreateAutoBackup) {
        await createBackupSnapshot(candidate, nextRevision, 'auto');
        lastAutoBackupAt = nowIso;
      }

      const nextEnvelope: ServerWorkspaceEnvelope = {
        schemaVersion: 2,
        revision: nextRevision,
        updatedAt: nowIso,
        lastAutoBackupAt,
        state: candidate,
      };

      await atomicWriteJson(WORKSPACE_FILE, nextEnvelope);
      const backups = await listSnapshotSummaries();

      res.json({
        ok: true,
        revision: nextRevision,
        updatedAt: nowIso,
        lastAutoBackupAt,
        backupCount: backups.length,
      });
    } catch (err) {
      console.error('PUT /api/state failed:', err);
      res.status(500).json({
        ok: false,
        error: 'Failed to persist workspace state on server.',
      });
    }
  });

  // 4. List Server Point-in-Time Snapshots
  app.get('/api/backups', async (_req: Request, res: Response) => {
    const snapshots = await listSnapshotSummaries();
    res.json({
      ok: true,
      snapshots,
    });
  });

  // 5. Create Manual Point-in-Time Snapshot
  app.post('/api/backups', async (req: Request, res: Response) => {
    try {
      const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
      let targetState: StoredWorkspaceState | null = null;
      let revision = 1;

      if (isValidWorkspaceState(req.body?.state)) {
        targetState = req.body.state;
      } else {
        const existing = await readWorkspaceEnvelope();
        if (existing) {
          targetState = existing.state;
          revision = existing.revision;
        }
      }

      if (!targetState) {
        res.status(400).json({
          ok: false,
          error: 'No workspace state available to snapshot.',
        });
        return;
      }

      const created = await createBackupSnapshot(targetState, revision, 'manual', label);
      const snapshots = await listSnapshotSummaries();
      res.json({
        ok: true,
        snapshot: created,
        snapshots,
      });
    } catch (err) {
      console.error('POST /api/backups failed:', err);
      res.status(500).json({
        ok: false,
        error: 'Failed to create server snapshot.',
      });
    }
  });

  // 6. Restore a Server Point-in-Time Snapshot
  app.post('/api/backups/:id/restore', async (req: Request, res: Response) => {
    try {
      const safeId = path.basename(String(req.params.id || ''));
      const snapPath = path.join(BACKUPS_DIR, `${safeId}.json`);
      const raw = await fsp.readFile(snapPath, 'utf-8').catch(() => null);

      if (!raw) {
        res.status(404).json({
          ok: false,
          error: 'Snapshot not found.',
        });
        return;
      }

      const parsed = JSON.parse(raw) as BackupSnapshotFile;
      if (!parsed || !isValidWorkspaceState(parsed.state)) {
        res.status(400).json({
          ok: false,
          error: 'Snapshot data is invalid.',
        });
        return;
      }

      const currentEnvelope = await readWorkspaceEnvelope();
      const nextRevision = (currentEnvelope?.revision ?? 0) + 1;
      if (currentEnvelope) {
        await createBackupSnapshot(
          currentEnvelope.state,
          currentEnvelope.revision,
          'safety',
          '恢复前自动留档'
        );
      }

      const nowIso = new Date().toISOString();
      const restoredEnvelope: ServerWorkspaceEnvelope = {
        schemaVersion: 2,
        revision: nextRevision,
        updatedAt: nowIso,
        lastAutoBackupAt: currentEnvelope?.lastAutoBackupAt ?? nowIso,
        state: parsed.state,
      };

      await atomicWriteJson(WORKSPACE_FILE, restoredEnvelope);
      const snapshots = await listSnapshotSummaries();

      res.json({
        ok: true,
        revision: nextRevision,
        updatedAt: nowIso,
        state: parsed.state,
        snapshots,
      });
    } catch (err) {
      console.error('POST /api/backups/:id/restore failed:', err);
      res.status(500).json({
        ok: false,
        error: 'Failed to restore server snapshot.',
      });
    }
  });

  // 7. Delete a Server Snapshot
  app.delete('/api/backups/:id', async (req: Request, res: Response) => {
    try {
      const safeId = path.basename(String(req.params.id || ''));
      const snapPath = path.join(BACKUPS_DIR, `${safeId}.json`);
      await fsp.unlink(snapPath).catch(() => {});
      const snapshots = await listSnapshotSummaries();
      res.json({ ok: true, snapshots });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to delete snapshot.' });
    }
  });

  // 8. Built-in Zero-Auth Regional Public Holidays API
  app.get('/api/holidays', (req: Request, res: Response) => {
    const regionParam = String(req.query.region || 'auto');
    const localeParam = String(req.query.locale || 'zh-CN');
    const startStr = String(req.query.start || '2025-01-01');
    const endStr = String(req.query.end || '2027-12-31');

    const resolvedKey = resolveRegionKey(regionParam, localeParam);
    const regionPack = REGIONAL_HOLIDAYS[resolvedKey] || REGIONAL_HOLIDAYS.china;

    const startYear = Math.max(2024, Number(startStr.slice(0, 4)) || 2025);
    const endYear = Math.min(2029, Number(endStr.slice(0, 4)) || 2027);

    const events: Array<{
      id: string;
      title: string;
      dateStr: string;
      isAllDay: boolean;
      kind: 'holiday';
      calendarSummary: string;
      calendarId: string;
    }> = [];

    for (let y = startYear; y <= endYear; y++) {
      for (const seed of regionPack.items) {
        if (seed.year && seed.year !== y) continue;
        const dateStr = `${y}-${seed.monthDay}`;
        if (dateStr < startStr || dateStr > endStr) continue;
        events.push({
          id: `builtin-holiday:${resolvedKey}:${dateStr}:${seed.title}`,
          title: seed.title,
          dateStr,
          isAllDay: true,
          kind: 'holiday',
          calendarSummary: regionPack.summary,
          calendarId: `builtin-${resolvedKey}`,
        });
      }
    }

    events.sort((a, b) => a.dateStr.localeCompare(b.dateStr));

    res.json({
      ok: true,
      region: resolvedKey,
      summary: regionPack.summary,
      events,
    });
  });

  // 9. RFC 5545 iCalendar (.ics) Schedule Export
  app.get('/api/export/ics', async (_req: Request, res: Response) => {
    const envelope = await readWorkspaceEnvelope();
    const state: StoredWorkspaceState = envelope?.state ?? {
      version: 2,
      categories: [],
      tasks: [],
    };
    const icsContent = buildIcsCalendar(state);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="quietdesk-schedule-${new Date().toISOString().slice(0, 10)}.ics"`
    );
    res.send(icsContent);
  });

  app.post('/api/export/ics', (req: Request, res: Response) => {
    const candidate = req.body?.state ?? req.body;
    if (!isValidWorkspaceState(candidate)) {
      res.status(400).json({ ok: false, error: 'Invalid workspace state for ICS export.' });
      return;
    }
    const icsContent = buildIcsCalendar(candidate);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="quietdesk-schedule-${new Date().toISOString().slice(0, 10)}.ics"`
    );
    res.send(icsContent);
  });

  // 10. Server-Computed Workspace Insights
  app.get('/api/insights', async (_req: Request, res: Response) => {
    const [envelope, snapshots] = await Promise.all([
      readWorkspaceEnvelope(),
      listSnapshotSummaries(),
    ]);
    const tasks = envelope?.state.tasks ?? [];
    const todayIso = new Date().toISOString().slice(0, 10);
    const activeTasks = tasks.filter(
      (t) => !t.isArchived && (t.status === 'todo' || t.status === 'pending')
    );
    const completedTasks = tasks.filter((t) => t.status === 'completed');
    const overdueTasks = activeTasks.filter(
      (t) => (t.dueDate && t.dueDate < todayIso) || t.plannedDate < todayIso
    );
    const trackableTotal = activeTasks.length + completedTasks.length;
    const completionRate =
      trackableTotal > 0 ? Math.round((completedTasks.length / trackableTotal) * 100) : 0;

    const netWorth = (envelope?.state.accounts ?? []).reduce(
      (sum, acc) => sum + (Number(acc.balance) || 0),
      0
    );

    res.json({
      ok: true,
      revision: envelope?.revision ?? 0,
      updatedAt: envelope?.updatedAt ?? null,
      activeCount: activeTasks.length,
      completedCount: completedTasks.length,
      overdueCount: overdueTasks.length,
      completionRate,
      netWorth,
      snapshotCount: snapshots.length,
    });
  });

  // 11. Server-Side Gemini AI: Task Decomposer (拆解大任务为 3-5 个带预估耗时的可执行微步骤)
  app.post('/api/ai/decompose-task', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'Gemini AI 服务未配置密钥，请在 Settings > Secrets 中配置 GEMINI_API_KEY 后重试。',
      });
      return;
    }

    const title = sanitizeText(req.body?.title, 200);
    const note = sanitizeText(req.body?.note, 600);
    const categoryName = sanitizeText(req.body?.categoryName, 60);
    if (!title) {
      res.status(400).json({ ok: false, error: '请提供需要拆解的任务标题。' });
      return;
    }

    try {
      const promptLines = [
        `任务标题：${title}`,
        categoryName ? `所属分类：${categoryName}` : '',
        note ? `任务附注：${note}` : '',
        '请将上述任务拆解为 3 到 5 个极简、具体、立刻可开始执行的子步骤（第一步最好能在 2~5 分钟内启动，降低拖延阻力），并给出一句简短温和的破冰执行建议。',
      ].filter(Boolean);

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptLines.join('\n'),
        config: {
          systemInstruction:
            '你是 QuietDesk 的专注与执行力教练。请始终使用简洁自然的中文回复，步骤必须动词开头、具体可执行、每步不超过 22 字，预计耗时为 2 到 45 之间的整数分钟。',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              subtasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: '具体可执行的中文子步骤（动词开头，<=22字）' },
                    minutes: { type: Type.INTEGER, description: '预计耗时分钟数（2~45）' },
                  },
                  required: ['title', 'minutes'],
                },
              },
              tip: {
                type: Type.STRING,
                description: '一句简短温和的启动建议（<=32字）',
              },
            },
            required: ['subtasks', 'tip'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as {
        subtasks?: Array<{ title?: string; minutes?: number }>;
        tip?: string;
      };
      const cleanSubtasks = (Array.isArray(parsed.subtasks) ? parsed.subtasks : [])
        .map((s) => ({
          title: sanitizeText(s?.title, 60),
          minutes: Math.max(2, Math.min(60, Math.round(Number(s?.minutes) || 10))),
        }))
        .filter((s) => s.title.length > 0)
        .slice(0, 6);

      if (cleanSubtasks.length === 0) {
        res.status(502).json({ ok: false, error: 'AI 未返回有效的子步骤，请稍后再试。' });
        return;
      }

      res.json({
        ok: true,
        subtasks: cleanSubtasks,
        tip: sanitizeText(parsed.tip, 100) || '先从第一步开始，只需动起来就赢了一半。',
      });
    } catch (err) {
      console.error('Gemini decompose-task failed:', err);
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const msg =
        status === 429
          ? 'AI 请求频率已达上限，请稍后再试或检查 Secrets 配额。'
          : status === 403 || status === 400
          ? 'Gemini API 密钥无效或权限不足，请在 Settings > Secrets 中检查密钥。'
          : 'AI 任务拆解暂时不可用，请稍后再试。';
      res.status(status >= 400 && status < 600 ? status : 500).json({ ok: false, error: msg });
    }
  });

  // 12. Server-Side Gemini AI: Morning/Evening Review & Tomorrow Top-3 Co-Pilot
  app.post('/api/ai/plan-day', async (req: Request, res: Response) => {
    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'Gemini AI 服务未配置密钥，请在 Settings > Secrets 中配置 GEMINI_API_KEY 后重试。',
      });
      return;
    }

    const dateStr = sanitizeText(req.body?.dateStr, 20) || new Date().toISOString().slice(0, 10);
    const nextDateStr = sanitizeText(req.body?.nextDateStr, 20) || dateStr;
    const focusMinutes = Math.max(0, Math.min(1440, Math.round(Number(req.body?.focusMinutes) || 0)));
    const expenseToday = Math.max(0, Math.min(1e9, Number(req.body?.expenseToday) || 0));
    const currencySymbol = sanitizeText(req.body?.currencySymbol, 6) || '¥';

    type BriefTask = { id: string; title: string; category: string; isPriority: boolean; dueDate?: string; postponeCount?: number };
    const cleanTaskList = (raw: unknown): BriefTask[] => {
      if (!Array.isArray(raw)) return [];
      return raw.slice(0, 30).map((item) => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          id: sanitizeText(obj.id, 80),
          title: sanitizeText(obj.title, 120),
          category: sanitizeText(obj.category, 40) || '默认',
          isPriority: Boolean(obj.isPriority),
          dueDate: sanitizeText(obj.dueDate, 20) || undefined,
          postponeCount: Math.max(0, Math.min(99, Math.round(Number(obj.postponeCount) || 0))),
        };
      }).filter((t) => t.title.length > 0);
    };

    const completedTasks = cleanTaskList(req.body?.completedTasks);
    const uncompletedTasks = cleanTaskList(req.body?.uncompletedTasks);
    const tomorrowTasks = cleanTaskList(req.body?.tomorrowTasks);
    const overdueTasks = cleanTaskList(req.body?.overdueTasks);

    const candidatePool = [...tomorrowTasks, ...uncompletedTasks, ...overdueTasks]
      .filter((t, idx, arr) => t.id && arr.findIndex((x) => x.id === t.id) === idx)
      .slice(0, 25);

    try {
      const summaryContext = [
        `复盘日期：${dateStr}，次日计划日期：${nextDateStr}`,
        `今日深度专注：${focusMinutes} 分钟；今日支出：${currencySymbol}${expenseToday.toFixed(0)}`,
        `已完成 (${completedTasks.length})：${completedTasks.map((t) => t.title).join('；') || '暂无'}`,
        `未完成 (${uncompletedTasks.length})：${uncompletedTasks.map((t) => `${t.title}${t.postponeCount ? `(推迟${t.postponeCount}次)` : ''}`).join('；') || '全部清零'}`,
        `逾期积压 (${overdueTasks.length})：${overdueTasks.map((t) => `${t.title}${t.dueDate ? `[截止${t.dueDate}]` : ''}`).join('；') || '无'}`,
        `次日候选任务池（包含 ID）：${candidatePool.map((t) => `[id=${t.id}] ${t.title} (${t.category}${t.dueDate ? `, ddl:${t.dueDate}` : ''})`).join('\n') || '暂无候选任务，请建议 3 个轻盈合理的明日起点任务'}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: summaryContext,
        config: {
          systemInstruction:
            '你是 QuietDesk 温柔而务实的晚间复盘与次日规划副驾。请用温暖、克制、不制造焦虑的中文：1) 总结今日收获、卡点与明日改进各 1-2 句；2) 精选不超过 3 件最关键且现实可完成的「次日 Top 3 方案」（优先从候选任务池选出并准确填入其 taskId，若候选池为空则给出建议标题并将 taskId 留空），并给出简短理由与推荐时段（如 09:30-10:30）；3) 给出一句温暖收尾鼓励。',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reflection: {
                type: Type.OBJECT,
                properties: {
                  gains: { type: Type.STRING, description: '今日收获与进展（1-2句）' },
                  issues: { type: Type.STRING, description: '今日问题或节奏卡点（1-2句）' },
                  improvements: { type: Type.STRING, description: '明日可执行改进建议（1-2句）' },
                },
                required: ['gains', 'issues', 'improvements'],
              },
              topThree: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    taskId: { type: Type.STRING, description: '若来自候选池则填准确 id，否则空字符串' },
                    title: { type: Type.STRING, description: '任务标题' },
                    reason: { type: Type.STRING, description: '推荐作为 Top 3 的简短理由（<=28字）' },
                    suggestedSlot: { type: Type.STRING, description: '建议时段，如 09:30-10:30' },
                  },
                  required: ['taskId', 'title', 'reason', 'suggestedSlot'],
                },
              },
              encouragement: {
                type: Type.STRING,
                description: '一句温暖克制的收尾鼓励（<=40字）',
              },
            },
            required: ['reflection', 'topThree', 'encouragement'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as {
        reflection?: { gains?: string; issues?: string; improvements?: string };
        topThree?: Array<{ taskId?: string; title?: string; reason?: string; suggestedSlot?: string }>;
        encouragement?: string;
      };

      const validPoolIds = new Set(candidatePool.map((t) => t.id));
      const cleanTopThree = (Array.isArray(parsed.topThree) ? parsed.topThree : [])
        .slice(0, 3)
        .map((item) => {
          const id = sanitizeText(item?.taskId, 80);
          return {
            taskId: validPoolIds.has(id) ? id : undefined,
            title: sanitizeText(item?.title, 120),
            reason: sanitizeText(item?.reason, 80),
            suggestedSlot: sanitizeText(item?.suggestedSlot, 30) || '09:30-10:30',
          };
        })
        .filter((i) => i.title.length > 0);

      res.json({
        ok: true,
        reflection: {
          gains: sanitizeText(parsed.reflection?.gains, 300),
          issues: sanitizeText(parsed.reflection?.issues, 300),
          improvements: sanitizeText(parsed.reflection?.improvements, 300),
        },
        topThree: cleanTopThree,
        encouragement: sanitizeText(parsed.encouragement, 120) || '今天已经很努力了，好好休息，明天从第一件小事轻盈起步。',
      });
    } catch (err) {
      console.error('Gemini plan-day failed:', err);
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      const msg =
        status === 429
          ? 'AI 请求频率已达上限，请稍后再试。'
          : status === 403 || status === 400
          ? 'Gemini API 密钥无效或权限不足，请在 Settings > Secrets 中检查密钥。'
          : 'AI 复盘副驾暂时不可用，请稍后再试。';
      res.status(status >= 400 && status < 600 ? status : 500).json({ ok: false, error: msg });
    }
  });

  // Mount Vite Middleware in Development, or Static dist/ in Production
  const distPath = path.join(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.SERVE_STATIC === '1' && fs.existsSync(path.join(distPath, 'index.html')));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '127.0.0.1', () => {
    console.log(`QuietDesk full-stack server running on http://127.0.0.1:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start QuietDesk server:', err);
  process.exit(1);
});
