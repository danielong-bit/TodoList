import {
  AmbientSoundType,
  AppDataState,
  BuoyAnimation,
  BuoyAvatarMode,
  BuoyPresetId,
  BuoyShape,
  CategoryIconKey,
  createDefaultAccounts,
  createDefaultRoutinePacks,
  createDefaultTransactions,
  createDefaultWeeklyMissions,
  createInitialAppState,
  DailyMustDoRule,
  getLocalTodayStr,
  MoneyAccount,
  MoneyAccountType,
  MoneyCategoryKey,
  MoneyTransaction,
  RoutinePackTemplate,
  SyncTombstone,
  TaskStatus,
  WeeklyMissionRule,
} from './types';

export type ClientProfileId = 'windows-desktop' | 'android-mobile';

export const CLIENT_STORAGE_KEYS: Record<ClientProfileId, string> = {
  'windows-desktop': 'quietdesk_todo_preview_v2',
  'android-mobile': 'quietdesk_todo_client_android_v2',
};

const ACTIVE_CLIENT_KEY = 'quietdesk_active_client_profile_v1';
const PRE_MIGRATION_BACKUP_KEY = 'quietdesk_pre_sync_migration_backup_v1';
const LEGACY_KEY = 'quietdesk_todo_preview_v1';

export interface PreMigrationBackupSnapshot {
  backedUpAt: string;
  sourceStorageKey: string;
  taskCount: number;
  categoryCount: number;
  rawState: AppDataState;
}

export interface StorageLoadResult {
  state: AppDataState;
  storageAvailable: boolean;
  errorMessage?: string;
  migratedWithBackup?: boolean;
}

export function getActiveClientProfile(): ClientProfileId {
  try {
    const val = window.localStorage.getItem(ACTIVE_CLIENT_KEY);
    if (val === 'android-mobile' || val === 'windows-desktop') {
      return val;
    }
  } catch {
    // ignore
  }
  return 'windows-desktop';
}

export function setActiveClientProfile(profile: ClientProfileId): void {
  try {
    window.localStorage.setItem(ACTIVE_CLIENT_KEY, profile);
  } catch {
    // ignore
  }
}

export function checkLocalStorageAvailable(): boolean {
  try {
    const testKey = '__quietdesk_storage_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

export function ensurePreMigrationBackup(
  clientProfile: ClientProfileId = 'windows-desktop'
): PreMigrationBackupSnapshot | null {
  try {
    const existing = window.localStorage.getItem(PRE_MIGRATION_BACKUP_KEY);
    if (existing) {
      return JSON.parse(existing) as PreMigrationBackupSnapshot;
    }
    const storageKey = CLIENT_STORAGE_KEYS[clientProfile];
    const currentRaw = window.localStorage.getItem(storageKey);
    const parsedState = currentRaw
      ? validateAndNormalizeState(JSON.parse(currentRaw), createInitialAppState())
      : createInitialAppState();
    const snapshot: PreMigrationBackupSnapshot = {
      backedUpAt: new Date().toISOString(),
      sourceStorageKey: storageKey,
      taskCount: parsedState.tasks.length,
      categoryCount: parsedState.categories.length,
      rawState: parsedState,
    };
    window.localStorage.setItem(PRE_MIGRATION_BACKUP_KEY, JSON.stringify(snapshot));
    return snapshot;
  } catch {
    return null;
  }
}

export function createManualBackupSnapshot(
  state: AppDataState,
  clientProfile: ClientProfileId = 'windows-desktop'
): PreMigrationBackupSnapshot | null {
  try {
    const snapshot: PreMigrationBackupSnapshot = {
      backedUpAt: new Date().toISOString(),
      sourceStorageKey: CLIENT_STORAGE_KEYS[clientProfile],
      taskCount: state.tasks.length,
      categoryCount: state.categories.length,
      rawState: state,
    };
    window.localStorage.setItem(PRE_MIGRATION_BACKUP_KEY, JSON.stringify(snapshot));
    return snapshot;
  } catch {
    return null;
  }
}

export function getPreMigrationBackup(): PreMigrationBackupSnapshot | null {
  try {
    const raw = window.localStorage.getItem(PRE_MIGRATION_BACKUP_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PreMigrationBackupSnapshot;
  } catch {
    return null;
  }
}

function parseWorkspaceSnapshot(raw: string): AppDataState {
  const parsed = JSON.parse(raw) as AppDataState | null;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tasks)) {
    throw new Error('未找到有效的任务记录');
  }
  return parsed;
}

export function loadAppState(
  clientProfile: ClientProfileId = getActiveClientProfile()
): StorageLoadResult {
  const available = checkLocalStorageAvailable();
  const initial = createInitialAppState();
  const storageKey = CLIENT_STORAGE_KEYS[clientProfile];

  if (!available) {
    return {
      state: initial,
      storageAvailable: false,
      errorMessage:
        '当前浏览环境禁用了 localStorage，您的试用修改仅在本次页面打开期间有效，刷新后将无法保留。建议使用“导出 JSON”备份。',
    };
  }

  // 在首次启用同步数据结构迁移前自动备份现有本地数据
  ensurePreMigrationBackup('windows-desktop');

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      if (clientProfile === 'windows-desktop') {
        const legacyRaw = window.localStorage.getItem(LEGACY_KEY);
        if (legacyRaw) {
          try {
            const legacyParsed = validateAndNormalizeState(JSON.parse(legacyRaw), initial);
            const customTasks = legacyParsed.tasks.filter((t) => !t.isSample);
            if (customTasks.length > 0) {
              return {
                state: {
                  ...initial,
                  tasks: [...customTasks, ...initial.tasks],
                  reviews: legacyParsed.reviews,
                  drafts: legacyParsed.drafts,
                  tombstones: {},
                },
                storageAvailable: true,
              };
            }
          } catch {
            // ignore legacy parse error
          }
        }
      }
      const seeded: AppDataState = {
        ...initial,
        version: 2,
        tombstones: {},
        categories: initial.categories.map((c) => ({
          ...c,
          updatedAt: '2026-10-31T00:00:00.000Z',
          revision: 1,
          deviceId: clientProfile,
        })),
        tasks: initial.tasks.map((t) => ({
          ...t,
          updatedAt: t.createdAt || '2026-10-31T00:00:00.000Z',
          revision: 1,
          deviceId: clientProfile,
        })),
      };
      window.localStorage.setItem(storageKey, JSON.stringify(seeded));
      return { state: seeded, storageAvailable: true };
    }
    const parsed = parseWorkspaceSnapshot(raw);
    const validated = validateAndNormalizeState(parsed, initial, clientProfile);
    if (parsed.version !== 2) {
      window.localStorage.setItem(storageKey, JSON.stringify(validated));
      return { state: validated, storageAvailable: true, migratedWithBackup: true };
    }
    return { state: validated, storageAvailable: true };
  } catch (err) {
    return {
      state: initial,
      storageAvailable: false,
      errorMessage: `本地工作区无法读取。原有数据已保留，已暂停自动保存和同步（${
        err instanceof Error ? err.message : '未知错误'
      }）。`,
    };
  }
}

export function saveAppState(
  state: AppDataState,
  clientProfile: ClientProfileId = getActiveClientProfile()
): { ok: boolean; error?: string } {
  const storageKey = CLIENT_STORAGE_KEYS[clientProfile];
  try {
    const previous = window.localStorage.getItem(storageKey);
    if (previous !== null) parseWorkspaceSnapshot(previous);
  } catch {
    return { ok: false, error: '无法安全覆盖本地工作区。原有数据未被替换。' };
  }
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    // 若因自定义上传壁纸 Base64 过大触发 QuotaExceededError，自动剔除超大 Base64 并优先保证所有设置与任务 100% 写入成功
    try {
      const compactState: AppDataState = {
        ...state,
        settings: {
          ...state.settings,
          customWallpaperUrl: undefined,
          wallpaper:
            state.settings.wallpaper === 'custom'
              ? 'katana-girl'
              : state.settings.wallpaper,
        },
      };
      window.localStorage.setItem(storageKey, JSON.stringify(compactState));
      return { ok: true };
    } catch (innerErr) {
      return {
        ok: false,
        error: `数据未能写入浏览器 localStorage（可能存储空间已满或被隐私模式拦截：${
          innerErr instanceof Error ? innerErr.message : '写入失败'
        }）。`,
      };
    }
  }
}

export function validateAndNormalizeState(
  raw: unknown,
  fallback: AppDataState = createInitialAppState(),
  defaultDeviceId: string = 'windows-desktop'
): AppDataState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('数据根结构不是有效 JSON 对象');
  }
  const obj = raw as Record<string, unknown>;

  if (!Array.isArray(obj.categories) || obj.categories.length === 0) {
    throw new Error('缺少有效的分类列表 (categories)');
  }
  if (!Array.isArray(obj.tasks)) {
    throw new Error('缺少有效的任务列表 (tasks)');
  }

  const validStatuses: TaskStatus[] = ['todo', 'pending', 'completed', 'cancelled'];
  const defaultIconByCatId: Record<string, CategoryIconKey> = {
    'cat-work': 'briefcase',
    'cat-life': 'coffee',
    'cat-content': 'film',
    'cat-study': 'book-open',
  };

  const categories = obj.categories.map((c: unknown, idx: number) => {
    if (!c || typeof c !== 'object') throw new Error(`第 ${idx + 1} 个分类格式无效`);
    const cat = c as Record<string, unknown>;
    if (typeof cat.id !== 'string' || typeof cat.name !== 'string') {
      throw new Error(`第 ${idx + 1} 个分类缺少 id 或 name`);
    }
    const rawIcon = typeof cat.icon === 'string' ? (cat.icon as CategoryIconKey) : undefined;
    const rawColor =
      typeof cat.color === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cat.color.trim())
        ? cat.color.trim()
        : fallback.categories.find((fc) => fc.id === cat.id)?.color;
    return {
      id: cat.id,
      name: cat.name.trim() || 'unnamed',
      icon: rawIcon ?? defaultIconByCatId[cat.id] ?? 'none',
      color: rawColor,
      collapsed: Boolean(cat.collapsed),
      order: typeof cat.order === 'number' ? cat.order : idx,
      updatedAt:
        typeof cat.updatedAt === 'string' ? cat.updatedAt : '2026-10-31T00:00:00.000Z',
      revision: typeof cat.revision === 'number' ? cat.revision : 1,
      deviceId: typeof cat.deviceId === 'string' ? cat.deviceId : defaultDeviceId,
    };
  });

  const tasks = obj.tasks.map((t: unknown, idx: number) => {
    if (!t || typeof t !== 'object') throw new Error(`第 ${idx + 1} 条任务格式无效`);
    const task = t as Record<string, unknown>;
    if (typeof task.id !== 'string' || typeof task.title !== 'string') {
      throw new Error(`第 ${idx + 1} 条任务缺少 id 或 title`);
    }
    const status = validStatuses.includes(task.status as TaskStatus)
      ? (task.status as TaskStatus)
      : 'todo';
    const createdAt =
      typeof task.createdAt === 'string' ? task.createdAt : new Date().toISOString();
    const normalizedTags = Array.isArray(task.tags)
      ? Array.from(
          new Set(
            task.tags
              .filter((item): item is string => typeof item === 'string')
              .map((s) => s.trim().replace(/^#+/, ''))
              .filter(Boolean)
      )
        )
      : undefined;
    const normalizedSubtasks = Array.isArray(task.subtasks)
      ? task.subtasks
          .filter((st): st is Record<string, unknown> => Boolean(st && typeof st === 'object'))
          .map((st, sIdx) => ({
            id: typeof st.id === 'string' && st.id ? st.id : `sub-${task.id}-${sIdx}`,
            title: typeof st.title === 'string' ? st.title.trim() : '',
            done: Boolean(st.done),
          }))
          .filter((st) => st.title.length > 0)
      : undefined;
    return {
      id: task.id,
      title: task.title,
      note: typeof task.note === 'string' && task.note.trim() ? task.note : undefined,
      subtasks: normalizedSubtasks && normalizedSubtasks.length > 0 ? normalizedSubtasks : undefined,
      categoryId: typeof task.categoryId === 'string' ? task.categoryId : categories[0].id,
      status,
      plannedDate:
        typeof task.plannedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(task.plannedDate)
          ? task.plannedDate
          : fallback.tasks[0]?.plannedDate || '2026-10-25',
      dueDate:
        typeof task.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(task.dueDate)
          ? task.dueDate
          : undefined,
      startTime: typeof task.startTime === 'string' && task.startTime ? task.startTime : undefined,
      endTime: typeof task.endTime === 'string' && task.endTime ? task.endTime : undefined,
      isPriority: Boolean(task.isPriority),
      isDailyCheckin: Boolean(task.isDailyCheckin),
      isDailyMustDo: Boolean(task.isDailyMustDo),
      dailyMustDoId:
        typeof task.dailyMustDoId === 'string' ? task.dailyMustDoId : undefined,
      isWeeklyMission: Boolean(task.isWeeklyMission),
      weeklyMissionId:
        typeof task.weeklyMissionId === 'string' ? task.weeklyMissionId : undefined,
      billAmount:
        typeof task.billAmount === 'number' && Number.isFinite(task.billAmount)
          ? task.billAmount
          : undefined,
      tags: normalizedTags && normalizedTags.length > 0 ? normalizedTags : undefined,
      postponeCount:
        typeof task.postponeCount === 'number' && Number.isFinite(task.postponeCount)
          ? Math.max(0, Math.round(task.postponeCount))
          : undefined,
      isSample: Boolean(task.isSample),
      isArchived: Boolean(task.isArchived),
      archivedAt: typeof task.archivedAt === 'string' ? task.archivedAt : undefined,
      order: typeof task.order === 'number' ? task.order : idx,
      createdAt,
      completedAt: typeof task.completedAt === 'string' ? task.completedAt : undefined,
      updatedAt: typeof task.updatedAt === 'string' ? task.updatedAt : createdAt,
      revision: typeof task.revision === 'number' ? task.revision : 1,
      deviceId: typeof task.deviceId === 'string' ? task.deviceId : defaultDeviceId,
    };
  });

  const validMoneyCats: MoneyCategoryKey[] = [
    'bills',
    'food',
    'transport',
    'daily',
    'subscription',
    'investment',
    'income',
    'other',
  ];

  const validAccountTypes: MoneyAccountType[] = [
    'ewallet',
    'bank_debit',
    'credit_card',
    'asnb',
    'stocks',
    'cash',
  ];

  const accounts: MoneyAccount[] = Array.isArray(obj.accounts)
    ? obj.accounts
        .filter((acc): acc is Record<string, unknown> => Boolean(acc && typeof acc === 'object'))
        .map((acc, idx) => ({
          id: typeof acc.id === 'string' ? acc.id : `acc-${idx}-${Date.now()}`,
          name:
            typeof acc.name === 'string' && acc.name.trim()
              ? acc.name.trim()
              : '资产账户',
          accountType: validAccountTypes.includes(acc.accountType as MoneyAccountType)
            ? (acc.accountType as MoneyAccountType)
            : 'bank_debit',
          balance:
            typeof acc.balance === 'number' && Number.isFinite(acc.balance)
              ? acc.balance
              : 0,
          creditLimit:
            typeof acc.creditLimit === 'number' && Number.isFinite(acc.creditLimit)
              ? Math.max(0, acc.creditLimit)
              : undefined,
          returnRatePct:
            typeof acc.returnRatePct === 'number' && Number.isFinite(acc.returnRatePct)
              ? acc.returnRatePct
              : undefined,
          color:
            typeof acc.color === 'string' && acc.color.trim()
              ? acc.color.trim()
              : '#10B981',
          note: typeof acc.note === 'string' ? acc.note : undefined,
          updatedAt:
            typeof acc.updatedAt === 'string' ? acc.updatedAt : new Date().toISOString(),
          revision: typeof acc.revision === 'number' ? acc.revision : 1,
          deviceId: typeof acc.deviceId === 'string' ? acc.deviceId : defaultDeviceId,
        }))
    : fallback.accounts ?? createDefaultAccounts();

  const transactions: MoneyTransaction[] = Array.isArray(obj.transactions)
    ? obj.transactions
        .filter((tx): tx is Record<string, unknown> => Boolean(tx && typeof tx === 'object'))
        .map((tx, idx) => {
          const createdAt =
            typeof tx.createdAt === 'string' ? tx.createdAt : new Date().toISOString();
          return {
            id: typeof tx.id === 'string' ? tx.id : `tx-${idx}-${Date.now()}`,
            title: typeof tx.title === 'string' && tx.title.trim() ? tx.title.trim() : '账单记录',
            amount:
              typeof tx.amount === 'number' && Number.isFinite(tx.amount)
                ? Math.max(0, tx.amount)
                : 0,
            type: tx.type === 'income' ? 'income' : 'expense',
            category: validMoneyCats.includes(tx.category as MoneyCategoryKey)
              ? (tx.category as MoneyCategoryKey)
              : 'bills',
            accountId: typeof tx.accountId === 'string' ? tx.accountId : undefined,
            date:
              typeof tx.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tx.date)
                ? tx.date
                : getLocalTodayStr(),
            linkedTaskId: typeof tx.linkedTaskId === 'string' ? tx.linkedTaskId : undefined,
            createdAt,
            updatedAt: typeof tx.updatedAt === 'string' ? tx.updatedAt : createdAt,
            revision: typeof tx.revision === 'number' ? tx.revision : 1,
            deviceId: typeof tx.deviceId === 'string' ? tx.deviceId : defaultDeviceId,
          };
        })
    : fallback.transactions ?? createDefaultTransactions(getLocalTodayStr());

  const weeklyMissions: WeeklyMissionRule[] = Array.isArray(obj.weeklyMissions)
    ? obj.weeklyMissions
        .filter((wm): wm is Record<string, unknown> => Boolean(wm && typeof wm === 'object'))
        .map((wm, idx) => ({
          id: typeof wm.id === 'string' ? wm.id : `wm-${idx}-${Date.now()}`,
          title:
            typeof wm.title === 'string' && wm.title.trim()
              ? wm.title.trim()
              : '每周固定账单任务',
          billType:
            wm.billType === 'sim' ||
            wm.billType === 'water' ||
            wm.billType === 'electricity' ||
            wm.billType === 'internet'
              ? wm.billType
              : 'other',
          estimatedAmount:
            typeof wm.estimatedAmount === 'number' && Number.isFinite(wm.estimatedAmount)
              ? Math.max(0, wm.estimatedAmount)
              : 35,
          dayOfWeek:
            typeof wm.dayOfWeek === 'number' && wm.dayOfWeek >= 0 && wm.dayOfWeek <= 6
              ? wm.dayOfWeek
              : 1,
          enabled: typeof wm.enabled === 'boolean' ? wm.enabled : true,
          updatedAt:
            typeof wm.updatedAt === 'string' ? wm.updatedAt : new Date().toISOString(),
          revision: typeof wm.revision === 'number' ? wm.revision : 1,
          deviceId: typeof wm.deviceId === 'string' ? wm.deviceId : defaultDeviceId,
        }))
    : fallback.weeklyMissions ?? createDefaultWeeklyMissions();

  const dailyMustDos: DailyMustDoRule[] = Array.isArray(obj.dailyMustDos)
    ? obj.dailyMustDos
        .filter((dm): dm is Record<string, unknown> => Boolean(dm && typeof dm === 'object'))
        .map((dm, idx) => ({
          id: typeof dm.id === 'string' ? dm.id : `dm-${idx}-${Date.now()}`,
          title:
            typeof dm.title === 'string' && dm.title.trim()
              ? dm.title.trim()
              : '每日必做任务',
          categoryId:
            typeof dm.categoryId === 'string' ? dm.categoryId : categories[0].id,
          startTime:
            typeof dm.startTime === 'string' && dm.startTime ? dm.startTime : undefined,
          endTime:
            typeof dm.endTime === 'string' && dm.endTime ? dm.endTime : undefined,
          isPriority: Boolean(dm.isPriority),
          enabled: typeof dm.enabled === 'boolean' ? dm.enabled : true,
          updatedAt:
            typeof dm.updatedAt === 'string' ? dm.updatedAt : new Date().toISOString(),
          revision: typeof dm.revision === 'number' ? dm.revision : 1,
          deviceId: typeof dm.deviceId === 'string' ? dm.deviceId : defaultDeviceId,
        }))
    : fallback.dailyMustDos ?? [];

  const routinePacks: RoutinePackTemplate[] = Array.isArray(obj.routinePacks)
    ? obj.routinePacks
        .filter((rp): rp is Record<string, unknown> => Boolean(rp && typeof rp === 'object'))
        .map((rp, idx) => ({
          id: typeof rp.id === 'string' && rp.id.trim() ? rp.id.trim() : `pack-${idx}-${Date.now()}`,
          name: typeof rp.name === 'string' && rp.name.trim() ? rp.name.trim().slice(0, 60) : '未命名场景包',
          description: typeof rp.description === 'string' ? rp.description.trim().slice(0, 140) : '',
          accentColor:
            typeof rp.accentColor === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(rp.accentColor.trim())
              ? rp.accentColor.trim()
              : '#4A6B82',
          badge: typeof rp.badge === 'string' && rp.badge.trim() ? rp.badge.trim().slice(0, 20) : '自定义',
          isBuiltIn: Boolean(rp.isBuiltIn),
          tasks: Array.isArray(rp.tasks)
            ? rp.tasks
                .filter((rt): rt is Record<string, unknown> => Boolean(rt && typeof rt === 'object'))
                .map((rt, tIdx) => ({
                  id: typeof rt.id === 'string' && rt.id.trim() ? rt.id.trim() : `tpl-${idx}-${tIdx}`,
                  title: typeof rt.title === 'string' ? rt.title.trim().slice(0, 120) : '',
                  categoryId: typeof rt.categoryId === 'string' && rt.categoryId ? rt.categoryId : categories[0].id,
                  isPriority: Boolean(rt.isPriority),
                  startTime: typeof rt.startTime === 'string' && rt.startTime ? rt.startTime : undefined,
                  endTime: typeof rt.endTime === 'string' && rt.endTime ? rt.endTime : undefined,
                  note: typeof rt.note === 'string' && rt.note.trim() ? rt.note.trim().slice(0, 200) : undefined,
                  tags: Array.isArray(rt.tags)
                    ? rt.tags.filter((tg): tg is string => typeof tg === 'string' && tg.trim().length > 0).slice(0, 5)
                    : undefined,
                  subtasks: Array.isArray(rt.subtasks)
                    ? rt.subtasks
                        .filter((st): st is string => typeof st === 'string' && st.trim().length > 0)
                        .map((st) => st.trim().slice(0, 80))
                        .slice(0, 8)
                    : undefined,
                }))
                .filter((rt) => rt.title.length > 0)
            : [],
          createdAt: typeof rp.createdAt === 'string' ? rp.createdAt : new Date().toISOString(),
        }))
        .filter((rp) => rp.tasks.length > 0)
    : fallback.routinePacks ?? createDefaultRoutinePacks();

  const tombstones: Record<string, SyncTombstone> = {};
  if (obj.tombstones && typeof obj.tombstones === 'object') {
    for (const [key, val] of Object.entries(obj.tombstones as Record<string, unknown>)) {
      if (val && typeof val === 'object') {
        const tb = val as Record<string, unknown>;
        if (typeof tb.id === 'string' && typeof tb.deletedAt === 'string') {
          tombstones[key] = {
            id: tb.id,
            entityType:
              tb.entityType === 'category' ||
              tb.entityType === 'review' ||
              tb.entityType === 'transaction' ||
              tb.entityType === 'weeklyMission' ||
              tb.entityType === 'dailyMustDo' ||
              tb.entityType === 'account'
                ? tb.entityType
                : 'task',
            deletedAt: tb.deletedAt,
            revision: typeof tb.revision === 'number' ? tb.revision : 1,
            deviceId: typeof tb.deviceId === 'string' ? tb.deviceId : defaultDeviceId,
            titleHint: typeof tb.titleHint === 'string' ? tb.titleHint : undefined,
          };
        }
      }
    }
  }

  const settingsRaw =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};

  const posRaw =
    settingsRaw.position && typeof settingsRaw.position === 'object'
      ? (settingsRaw.position as Record<string, unknown>)
      : {};

  const validAmbientSounds: AmbientSoundType[] = ['off', 'rain', 'whitenoise', 'cafe', 'forest', 'fireplace'];
  const ambientSound: AmbientSoundType = validAmbientSounds.includes(
    settingsRaw.ambientSound as AmbientSoundType
  )
    ? (settingsRaw.ambientSound as AmbientSoundType)
    : fallback.settings.ambientSound ?? 'off';

  const ambientVolume =
    typeof settingsRaw.ambientVolume === 'number' && Number.isFinite(settingsRaw.ambientVolume)
      ? Math.min(1, Math.max(0, settingsRaw.ambientVolume))
      : fallback.settings.ambientVolume ?? 0.55;

  const validWallpapers = [
    'forest',
    'warm-stone',
    'slate-night',
    'katana-girl',
    'racing-helmet',
    'aurora-mist',
    'custom',
  ];

  return {
    version: 2,
    categories,
    tasks,
    archivedTasks: tasks.filter((t) => t.isArchived),
    accounts,
    transactions,
    weeklyMissions,
    dailyMustDos,
    routinePacks,
    reviews:
      obj.reviews && typeof obj.reviews === 'object'
        ? (obj.reviews as AppDataState['reviews'])
        : {},
    drafts:
      obj.drafts && typeof obj.drafts === 'object'
        ? (obj.drafts as AppDataState['drafts'])
        : {},
    tombstones,
    settings: {
      size:
        settingsRaw.size === 'compact' ||
        settingsRaw.size === 'standard' ||
        settingsRaw.size === 'relaxed'
          ? settingsRaw.size
          : fallback.settings.size,
      customWidth:
        typeof settingsRaw.customWidth === 'number' &&
        Number.isFinite(settingsRaw.customWidth)
          ? Math.round(Math.min(820, Math.max(300, settingsRaw.customWidth)))
          : undefined,
      customHeight:
        typeof settingsRaw.customHeight === 'number' &&
        Number.isFinite(settingsRaw.customHeight)
          ? Math.round(Math.min(920, Math.max(260, settingsRaw.customHeight)))
          : undefined,
      cardBorderRadius:
        typeof settingsRaw.cardBorderRadius === 'number' &&
        Number.isFinite(settingsRaw.cardBorderRadius)
          ? Math.round(Math.min(40, Math.max(12, settingsRaw.cardBorderRadius)))
          : fallback.settings.cardBorderRadius ?? 28,
      opacity:
        typeof settingsRaw.opacity === 'number'
          ? Math.min(0.98, Math.max(0.20, settingsRaw.opacity))
          : fallback.settings.opacity,
      showClock:
        typeof settingsRaw.showClock === 'boolean'
          ? settingsRaw.showClock
          : fallback.settings.showClock,
      clockFontFamily:
        settingsRaw.clockFontFamily === 'Inter' ||
        settingsRaw.clockFontFamily === 'Serif' ||
        settingsRaw.clockFontFamily === 'JetBrains Mono'
          ? settingsRaw.clockFontFamily
          : fallback.settings.clockFontFamily ?? 'JetBrains Mono',
      clockFormat24h:
        typeof settingsRaw.clockFormat24h === 'boolean'
          ? settingsRaw.clockFormat24h
          : true,
      clockShowSeconds:
        typeof settingsRaw.clockShowSeconds === 'boolean'
          ? settingsRaw.clockShowSeconds
          : false,
      clockShowYear:
        typeof settingsRaw.clockShowYear === 'boolean'
          ? settingsRaw.clockShowYear
          : false,
      clockShowDate:
        typeof settingsRaw.clockShowDate === 'boolean'
          ? settingsRaw.clockShowDate
          : true,
      clockShowWeekday:
        typeof settingsRaw.clockShowWeekday === 'boolean'
          ? settingsRaw.clockShowWeekday
          : true,
      clockFontSize:
        typeof settingsRaw.clockFontSize === 'number' && Number.isFinite(settingsRaw.clockFontSize)
          ? Math.round(Math.min(48, Math.max(18, settingsRaw.clockFontSize)))
          : 32,
      dateFontSize:
        typeof settingsRaw.dateFontSize === 'number' && Number.isFinite(settingsRaw.dateFontSize)
          ? Math.round(Math.min(18, Math.max(9, settingsRaw.dateFontSize)))
          : 11,
      clockColor:
        typeof settingsRaw.clockColor === 'string' && settingsRaw.clockColor.trim()
          ? settingsRaw.clockColor.trim()
          : undefined,
      autoStartTodoOnBoot:
        typeof settingsRaw.autoStartTodoOnBoot === 'boolean'
          ? settingsRaw.autoStartTodoOnBoot
          : true,
      bootAutoMinimizeToBuoy:
        typeof settingsRaw.bootAutoMinimizeToBuoy === 'boolean'
          ? settingsRaw.bootAutoMinimizeToBuoy
          : fallback.settings.bootAutoMinimizeToBuoy ?? false,
      autoCollapse:
        typeof settingsRaw.autoCollapse === 'boolean'
          ? settingsRaw.autoCollapse
          : fallback.settings.autoCollapse,
      pinned:
        typeof settingsRaw.pinned === 'boolean'
          ? settingsRaw.pinned
          : fallback.settings.pinned,
      autoSort:
        typeof settingsRaw.autoSort === 'boolean'
          ? settingsRaw.autoSort
          : fallback.settings.autoSort ?? false,
      soundEnabled:
        typeof settingsRaw.soundEnabled === 'boolean'
          ? settingsRaw.soundEnabled
          : fallback.settings.soundEnabled ?? true,
      ambientSound,
      ambientVolume,
      showArchivedTasks:
        typeof settingsRaw.showArchivedTasks === 'boolean'
          ? settingsRaw.showArchivedTasks
          : false,
      pinSearch:
        typeof settingsRaw.pinSearch === 'boolean'
          ? settingsRaw.pinSearch
          : false,
      dailyCheckinEnabled:
        typeof settingsRaw.dailyCheckinEnabled === 'boolean'
          ? settingsRaw.dailyCheckinEnabled
          : true,
      dailyCheckinTime:
        typeof settingsRaw.dailyCheckinTime === 'string' && settingsRaw.dailyCheckinTime.trim()
          ? settingsRaw.dailyCheckinTime.trim()
          : '09:00',
      weeklyMissionsEnabled:
        typeof settingsRaw.weeklyMissionsEnabled === 'boolean'
          ? settingsRaw.weeklyMissionsEnabled
          : true,
      monthlyBudget:
        typeof settingsRaw.monthlyBudget === 'number' && Number.isFinite(settingsRaw.monthlyBudget)
          ? Math.max(0, settingsRaw.monthlyBudget)
          : fallback.settings.monthlyBudget ?? 1500,
      currencySymbol:
        typeof settingsRaw.currencySymbol === 'string' && settingsRaw.currencySymbol.trim()
          ? settingsRaw.currencySymbol.trim()
          : fallback.settings.currencySymbol ?? '$',
      themeStyle:
        settingsRaw.themeStyle === 'light-glass' ? 'light-glass' : 'dark-glass',
      autoTheme:
        typeof settingsRaw.autoTheme === 'boolean'
          ? settingsRaw.autoTheme
          : fallback.settings.autoTheme ?? false,
      circadianAtmosphere:
        typeof settingsRaw.circadianAtmosphere === 'boolean'
          ? settingsRaw.circadianAtmosphere
          : fallback.settings.circadianAtmosphere ?? false,
      windowBgMode:
        settingsRaw.windowBgMode === 'gradient' ||
        settingsRaw.windowBgMode === 'color' ||
        settingsRaw.windowBgMode === 'image' ||
        settingsRaw.windowBgMode === 'default'
          ? settingsRaw.windowBgMode
          : fallback.settings.windowBgMode ?? 'default',
      windowBgColor:
        typeof settingsRaw.windowBgColor === 'string' && settingsRaw.windowBgColor.trim()
          ? settingsRaw.windowBgColor.trim()
          : fallback.settings.windowBgColor ?? '#243B34',
      windowBgGradientId:
        typeof settingsRaw.windowBgGradientId === 'string' &&
        settingsRaw.windowBgGradientId.trim()
          ? settingsRaw.windowBgGradientId.trim()
          : fallback.settings.windowBgGradientId ?? 'sage-mist',
      windowBgGradientFrom:
        typeof settingsRaw.windowBgGradientFrom === 'string' &&
        settingsRaw.windowBgGradientFrom.trim()
          ? settingsRaw.windowBgGradientFrom.trim()
          : fallback.settings.windowBgGradientFrom ?? '#1D332B',
      windowBgGradientTo:
        typeof settingsRaw.windowBgGradientTo === 'string' &&
        settingsRaw.windowBgGradientTo.trim()
          ? settingsRaw.windowBgGradientTo.trim()
          : fallback.settings.windowBgGradientTo ?? '#2F5243',
      windowBgGradientAngle:
        typeof settingsRaw.windowBgGradientAngle === 'number' &&
        Number.isFinite(settingsRaw.windowBgGradientAngle)
          ? Math.round(Math.min(360, Math.max(0, settingsRaw.windowBgGradientAngle)))
          : fallback.settings.windowBgGradientAngle ?? 145,
      windowBgImageUrl:
        typeof settingsRaw.windowBgImageUrl === 'string' &&
        settingsRaw.windowBgImageUrl.trim()
          ? settingsRaw.windowBgImageUrl.trim()
          : fallback.settings.windowBgImageUrl,
      windowBgBlur:
        typeof settingsRaw.windowBgBlur === 'number' && Number.isFinite(settingsRaw.windowBgBlur)
          ? Math.min(20, Math.max(0, settingsRaw.windowBgBlur))
          : fallback.settings.windowBgBlur ?? 4,
      windowBgDim:
        typeof settingsRaw.windowBgDim === 'number' && Number.isFinite(settingsRaw.windowBgDim)
          ? Math.min(0.75, Math.max(0, settingsRaw.windowBgDim))
          : fallback.settings.windowBgDim ?? 0.30,
      windowTextTone:
        settingsRaw.windowTextTone === 'light' ||
        settingsRaw.windowTextTone === 'dark' ||
        settingsRaw.windowTextTone === 'auto'
          ? settingsRaw.windowTextTone
          : fallback.settings.windowTextTone ?? 'auto',
      buoyAvatarMode:
        settingsRaw.buoyAvatarMode === 'preset' ||
        settingsRaw.buoyAvatarMode === 'emoji' ||
        settingsRaw.buoyAvatarMode === 'image' ||
        settingsRaw.buoyAvatarMode === 'default'
          ? (settingsRaw.buoyAvatarMode as BuoyAvatarMode)
          : fallback.settings.buoyAvatarMode ?? 'default',
      buoyPresetId:
        typeof settingsRaw.buoyPresetId === 'string' &&
        [
          'cockroach',
          'cat',
          'frog',
          'duck',
          'shiba',
          'capybara',
          'ghost',
          'alien',
          'flame',
          'boba',
        ].includes(settingsRaw.buoyPresetId)
          ? (settingsRaw.buoyPresetId as BuoyPresetId)
          : fallback.settings.buoyPresetId ?? 'cockroach',
      buoyCustomEmoji:
        typeof settingsRaw.buoyCustomEmoji === 'string' &&
        settingsRaw.buoyCustomEmoji.trim()
          ? settingsRaw.buoyCustomEmoji.trim().slice(0, 16)
          : fallback.settings.buoyCustomEmoji ?? '🪳',
      buoyCustomImageUrl:
        typeof settingsRaw.buoyCustomImageUrl === 'string' &&
        settingsRaw.buoyCustomImageUrl.trim()
          ? settingsRaw.buoyCustomImageUrl.trim()
          : fallback.settings.buoyCustomImageUrl,
      buoyShape:
        settingsRaw.buoyShape === 'compact' ||
        settingsRaw.buoyShape === 'mascot' ||
        settingsRaw.buoyShape === 'pill'
          ? (settingsRaw.buoyShape as BuoyShape)
          : fallback.settings.buoyShape ?? 'pill',
      buoyCustomLabel:
        typeof settingsRaw.buoyCustomLabel === 'string'
          ? settingsRaw.buoyCustomLabel.slice(0, 24)
          : fallback.settings.buoyCustomLabel ?? '',
      buoyAnimation:
        settingsRaw.buoyAnimation === 'none' ||
        settingsRaw.buoyAnimation === 'wiggle' ||
        settingsRaw.buoyAnimation === 'float' ||
        settingsRaw.buoyAnimation === 'scurry'
          ? (settingsRaw.buoyAnimation as BuoyAnimation)
          : fallback.settings.buoyAnimation ?? 'wiggle',
      buoyAvatarSize:
        typeof settingsRaw.buoyAvatarSize === 'number' &&
        Number.isFinite(settingsRaw.buoyAvatarSize)
          ? Math.round(Math.min(42, Math.max(20, settingsRaw.buoyAvatarSize)))
          : fallback.settings.buoyAvatarSize ?? 24,
      buoyRoamEnabled:
        typeof settingsRaw.buoyRoamEnabled === 'boolean'
          ? settingsRaw.buoyRoamEnabled
          : fallback.settings.buoyRoamEnabled ?? false,
      buoySpeechEnabled:
        typeof settingsRaw.buoySpeechEnabled === 'boolean'
          ? settingsRaw.buoySpeechEnabled
          : fallback.settings.buoySpeechEnabled ?? true,
      wallpaper: validWallpapers.includes(String(settingsRaw.wallpaper))
        ? (settingsRaw.wallpaper as AppDataState['settings']['wallpaper'])
        : fallback.settings.wallpaper,
      customWallpaperUrl:
        typeof settingsRaw.customWallpaperUrl === 'string' && settingsRaw.customWallpaperUrl.trim()
          ? settingsRaw.customWallpaperUrl.trim()
          : undefined,
      wallpaperBlur:
        typeof settingsRaw.wallpaperBlur === 'number' && Number.isFinite(settingsRaw.wallpaperBlur)
          ? Math.min(20, Math.max(0, settingsRaw.wallpaperBlur))
          : fallback.settings.wallpaperBlur ?? 0,
      wallpaperDim:
        typeof settingsRaw.wallpaperDim === 'number' && Number.isFinite(settingsRaw.wallpaperDim)
          ? Math.min(0.75, Math.max(0, settingsRaw.wallpaperDim))
          : fallback.settings.wallpaperDim ?? 0.12,
      position: {
        x: typeof posRaw.x === 'number' ? Math.round(posRaw.x) : fallback.settings.position.x,
        y: typeof posRaw.y === 'number' ? Math.round(posRaw.y) : fallback.settings.position.y,
      },
    },
  };
}
