import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
// Public app configuration is supplied by the operator, never bundled from an export.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim(),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim(),
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim(),
};
const desktopOAuthClientId = import.meta.env.VITE_GOOGLE_DESKTOP_CLIENT_ID?.trim() || '';
import {
  AppDataState,
  Category,
  DailyMustDoRule,
  EveningReviewDraft,
  EveningReviewSnapshot,
  MoneyAccount,
  MoneyTransaction,
  SyncConflictItem,
  SyncTombstone,
  Task,
  WeeklyMissionRule,
} from './types';
import {
  ClientProfileId,
  ensurePreMigrationBackup,
  loadAppState,
  saveAppState,
} from './storage';

import {
  fetchServerWorkspace,
  pushServerWorkspace,
} from './apiClient';
import { validateAndNormalizeState } from './storage';

// Least-privilege Google Drive & Calendar scopes:
// - drive.appdata: private application data folder only (never touches user's personal Drive files)
// - calendar.calendarlist.readonly & calendar.events.readonly: read holiday & personal event highlights
export const SCOPES = [
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
];

export const PRIMARY_SYNC_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const DRIVE_SYNC_FILENAME = 'quietdesk-sync-v2.json';

// Desktop Electron & Android Native bridge declarations
declare global {
  interface Window {
    quietDeskElectron?: {
      platform: 'win32' | string;
      startGoogleOAuth: (clientId: string) => Promise<{
        accessToken: string;
        refreshToken?: string;
        expiresIn?: number;
        email?: string;
      }>;
    };
    QuietDeskAndroid?: {
      startGoogleOAuth: () => Promise<{
        accessToken: string;
        email?: string;
      }>;
    };
  }
}

const app = getApps().length > 0
  ? getApp()
  : Object.values(firebaseConfig).every(Boolean) ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;

const provider = new GoogleAuthProvider();
// Request the configured Drive scopes, prioritizing drive.appdata for appDataFolder access
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({
  prompt: 'select_account',
});

// In-memory access token cache (NEVER persisted to localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedAuthSource: 'firebase-web' | 'electron-pkce' | 'android-native' | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  if (!auth) return () => {};
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      if (cachedAuthSource === 'firebase-web') {
        cachedAccessToken = null;
        cachedAuthSource = null;
      }
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const googleSignIn = async (): Promise<{
  user: User | { email: string | null; displayName: string | null; uid: string };
  accessToken: string;
  authFlow: 'firebase-web' | 'electron-pkce' | 'android-native';
} | null> => {
  try {
    isSigningIn = true;

    // 1. Check if running inside Windows Electron with native Loopback IP + PKCE OAuth bridge
    if (window.quietDeskElectron?.startGoogleOAuth) {
      const desktopRes = await window.quietDeskElectron.startGoogleOAuth(
        desktopOAuthClientId
      );
      cachedAccessToken = desktopRes.accessToken;
      cachedAuthSource = 'electron-pkce';
      return {
        user: {
          email: desktopRes.email || 'Windows Electron User',
          displayName: desktopRes.email || 'Windows Desktop',
          uid: 'electron-user',
        },
        accessToken: cachedAccessToken,
        authFlow: 'electron-pkce',
      };
    }

    // 2. Check if running inside Android Native / Capacitor bridge
    if (window.QuietDeskAndroid?.startGoogleOAuth) {
      const androidRes = await window.QuietDeskAndroid.startGoogleOAuth();
      cachedAccessToken = androidRes.accessToken;
      cachedAuthSource = 'android-native';
      return {
        user: {
          email: androidRes.email || 'Android User',
          displayName: androidRes.email || 'Android Device',
          uid: 'android-user',
        },
        accessToken: cachedAccessToken,
        authFlow: 'android-native',
      };
    }

    // 3. Standard Web / AI Studio Preview: Firebase Auth popup
    if (!auth) throw new Error('Google Drive sync is not configured for this build.');
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to obtain Google Drive OAuth access token.');
    }

    cachedAccessToken = credential.accessToken;
    cachedAuthSource = 'firebase-web';
    return {
      user: result.user,
      accessToken: cachedAccessToken,
      authFlow: 'firebase-web',
    };
  } catch (error: any) {
    const code = String(error?.code || '');
    const message = String(error?.message || '');
    const isCancelled =
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/user-cancelled' ||
      message.includes('auth/popup-closed-by-user') ||
      message.includes('auth/cancelled-popup-request');

    if (isCancelled) {
      // User closed the popup or cancelled authorization flow without completing sign-in
      return null;
    }

    if (code === 'auth/popup-blocked' || message.includes('auth/popup-blocked')) {
      throw new Error('浏览器拦截了 Google 登录弹窗，请在地址栏允许弹出式窗口后重试。');
    }

    console.error('Google Sign-In error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const logoutGoogle = async () => {
  await auth?.signOut();
  cachedAccessToken = null;
  cachedAuthSource = null;
};

// ============================================================================
// Offline Pending-Change Queue & Sync Metadata Types
// ============================================================================

export type SyncStatusState = 'synced' | 'syncing' | 'offline' | 'failed' | 'idle';

export interface PendingSyncOperation {
  opId: string;
  entityType:
    | 'task'
    | 'category'
    | 'review'
    | 'settings'
    | 'transaction'
    | 'weeklyMission'
    | 'dailyMustDo'
    | 'account';
  entityId: string;
  action: 'upsert' | 'delete';
  timestamp: string;
  clientId: ClientProfileId;
  summary: string;
}

export interface QuietDeskCloudEnvelope {
  schemaVersion: 2;
  appId: 'quietdesk-todo';
  storageSpace: 'appDataFolder';
  updatedAt: string;
  lastModifiedByClient: string;
  syncGeneration: number;
  categories: Record<string, Category>;
  tasks: Record<string, Task>;
  accounts?: Record<string, MoneyAccount>;
  transactions?: Record<string, MoneyTransaction>;
  weeklyMissions?: Record<string, WeeklyMissionRule>;
  dailyMustDos?: Record<string, DailyMustDoRule>;
  studioGoals?: AppDataState['studioGoals'];
  studioNotes?: AppDataState['studioNotes'];
  studioCountdowns?: AppDataState['studioCountdowns'];
  mascotPet?: AppDataState['mascotPet'];
  reviews: Record<string, EveningReviewSnapshot>;
  drafts: Record<string, EveningReviewDraft>;
  tombstones: Record<string, SyncTombstone>;
}

export interface ClientSyncMeta {
  clientId: ClientProfileId;
  lastSyncedAt: string | null;
  lastSyncGeneration: number;
  driveFileId: string | null;
  serverRevision?: number;
  conflicts: SyncConflictItem[];
}

const SHARED_CLOUD_MIRROR_KEY = 'quietdesk_shared_appdata_cloud_envelope_v2';

function getQueueKey(clientId: ClientProfileId): string {
  return `quietdesk_sync_pending_queue_${clientId}_v1`;
}

function getSyncMetaKey(clientId: ClientProfileId): string {
  return `quietdesk_sync_meta_${clientId}_v1`;
}

export function loadPendingQueue(clientId: ClientProfileId): PendingSyncOperation[] {
  try {
    const raw = window.localStorage.getItem(getQueueKey(clientId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingQueue(
  clientId: ClientProfileId,
  queue: PendingSyncOperation[]
): void {
  try {
    window.localStorage.setItem(getQueueKey(clientId), JSON.stringify(queue));
  } catch {
    // ignore
  }
}

export function enqueuePendingChange(
  clientId: ClientProfileId,
  op: Omit<PendingSyncOperation, 'opId' | 'timestamp' | 'clientId'>
): PendingSyncOperation[] {
  const queue = loadPendingQueue(clientId);
  const now = new Date().toISOString();
  // Coalesce earlier queued operations for the same entityType + entityId
  const filtered = queue.filter(
    (item) => !(item.entityType === op.entityType && item.entityId === op.entityId)
  );
  const nextOp: PendingSyncOperation = {
    ...op,
    opId: `op-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: now,
    clientId,
  };
  const updated = [...filtered, nextOp];
  savePendingQueue(clientId, updated);
  return updated;
}

export function clearPendingQueue(clientId: ClientProfileId): void {
  savePendingQueue(clientId, []);
}

export function loadClientSyncMeta(clientId: ClientProfileId): ClientSyncMeta {
  try {
    const raw = window.localStorage.getItem(getSyncMetaKey(clientId));
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        clientId,
        lastSyncedAt: parsed.lastSyncedAt || null,
        lastSyncGeneration:
          typeof parsed.lastSyncGeneration === 'number' ? parsed.lastSyncGeneration : 0,
        driveFileId: parsed.driveFileId || null,
        serverRevision:
          typeof parsed.serverRevision === 'number' ? parsed.serverRevision : 0,
        conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : [],
      };
    }
  } catch {
    // ignore
  }
  return {
    clientId,
    lastSyncedAt: null,
    lastSyncGeneration: 0,
    driveFileId: null,
    serverRevision: 0,
    conflicts: [],
  };
}

export function saveClientSyncMeta(meta: ClientSyncMeta): void {
  try {
    window.localStorage.setItem(getSyncMetaKey(meta.clientId), JSON.stringify(meta));
  } catch {
    // ignore
  }
}

// ============================================================================
// Google Drive REST v3 `appDataFolder` Operations
// ============================================================================

export async function findDriveSyncFile(
  accessToken: string
): Promise<{ id: string; name: string; modifiedTime?: string } | null> {
  const q = encodeURIComponent(`name = '${DRIVE_SYNC_FILENAME}' and trashed = false`);
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)&pageSize=5`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Drive API list appDataFolder failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const files = Array.isArray(data.files) ? data.files : [];
  return files.length > 0 ? files[0] : null;
}

export async function downloadDriveEnvelope(
  accessToken: string,
  fileId: string
): Promise<QuietDeskCloudEnvelope | null> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
    fileId
  )}?alt=media`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Drive API download failed (${res.status}): ${errText}`);
  }

  const parsed = await res.json();
  if (parsed && parsed.schemaVersion === 2 && parsed.tasks && parsed.categories) {
    return parsed as QuietDeskCloudEnvelope;
  }
  return null;
}

export async function uploadDriveEnvelope(
  accessToken: string,
  envelope: QuietDeskCloudEnvelope,
  existingFileId?: string | null
): Promise<{ id: string }> {
  const jsonContent = JSON.stringify(envelope, null, 2);

  if (existingFileId) {
    const patchUrl = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
      existingFileId
    )}?uploadType=media`;
    const res = await fetch(patchUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: jsonContent,
    });
    if (res.ok) {
      const data = await res.json();
      return { id: data.id || existingFileId };
    }
    // If 404 on patch, fall through to create a new file in appDataFolder
    if (res.status !== 404) {
      const errText = await res.text();
      throw new Error(`Drive API update failed (${res.status}): ${errText}`);
    }
  }

  // Create new file inside `appDataFolder` using multipart upload
  const boundary = 'quietdesk_sync_boundary_' + Date.now();
  const metadata = {
    name: DRIVE_SYNC_FILENAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  };

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const createUrl =
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name';
  const createRes = await fetch(createUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Drive API create appDataFolder file failed (${createRes.status}): ${errText}`);
  }

  const created = await createRes.json();
  return { id: created.id };
}

export async function deleteDriveSyncFileWithConfirmation(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok && res.status !== 404) {
    const errText = await res.text();
    throw new Error(`Drive API delete failed (${res.status}): ${errText}`);
  }
}

// ============================================================================
// Shared Cloud Mirror (Allows genuine dual-client verification & offline inspection)
// ============================================================================

export function loadLocalCloudMirror(): QuietDeskCloudEnvelope | null {
  try {
    const raw = window.localStorage.getItem(SHARED_CLOUD_MIRROR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.schemaVersion === 2) {
      return parsed as QuietDeskCloudEnvelope;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveLocalCloudMirror(envelope: QuietDeskCloudEnvelope): void {
  try {
    window.localStorage.setItem(SHARED_CLOUD_MIRROR_KEY, JSON.stringify(envelope));
  } catch {
    // ignore
  }
}

// ============================================================================
// Record-Level Safe Merge, Tombstones, Conflict Handling & Deduplication
// ============================================================================

function normalizeTaskFingerprint(t: Task): string {
  return `${t.title.trim().toLowerCase()}::${t.plannedDate}::${t.categoryId}`;
}

function isTaskContentEqual(a: Task, b: Task): boolean {
  const tagsA = (a.tags || []).slice().sort().join('\u0000');
  const tagsB = (b.tags || []).slice().sort().join('\u0000');
  const subsA = (a.subtasks || [])
    .map((s) => `${s.id}:${s.done ? '1' : '0'}:${s.title}`)
    .join('\u0001');
  const subsB = (b.subtasks || [])
    .map((s) => `${s.id}:${s.done ? '1' : '0'}:${s.title}`)
    .join('\u0001');
  return (
    a.title === b.title &&
    a.categoryId === b.categoryId &&
    a.status === b.status &&
    a.plannedDate === b.plannedDate &&
    (a.dueDate || '') === (b.dueDate || '') &&
    (a.startTime || '') === (b.startTime || '') &&
    (a.endTime || '') === (b.endTime || '') &&
    (a.note || '') === (b.note || '') &&
    Boolean(a.isPriority) === Boolean(b.isPriority) &&
    tagsA === tagsB &&
    subsA === subsB
  );
}

function isCategoryContentEqual(a: Category, b: Category): boolean {
  return (
    a.name === b.name &&
    (a.icon || 'none') === (b.icon || 'none') &&
    (a.color || '') === (b.color || '')
  );
}

export interface MergeSyncResult {
  mergedClientState: AppDataState;
  nextCloudEnvelope: QuietDeskCloudEnvelope;
  newConflicts: SyncConflictItem[];
  stats: {
    pulledTasks: number;
    pushedTasks: number;
    deletedByTombstone: number;
    deduplicatedCount: number;
    conflictsResolved: number;
  };
}

export function mergeClientWithCloudEnvelope(
  localState: AppDataState,
  remoteEnvelope: QuietDeskCloudEnvelope | null,
  clientId: ClientProfileId,
  lastSyncedAt: string | null
): MergeSyncResult {
  const nowIso = new Date().toISOString();
  const baseSyncTime = lastSyncedAt ? Date.parse(lastSyncedAt) : 0;

  let pulledTasks = 0;
  let pushedTasks = 0;
  let deletedByTombstone = 0;
  let deduplicatedCount = 0;
  const newConflicts: SyncConflictItem[] = [];

  // 1. Merge Tombstones (Deletion Markers) first so deletions are never resurrected
  const mergedTombstones: Record<string, SyncTombstone> = {
    ...(remoteEnvelope?.tombstones || {}),
  };

  for (const [id, localTb] of Object.entries(localState.tombstones || {})) {
    const remoteTb = mergedTombstones[id];
    if (
      !remoteTb ||
      Date.parse(localTb.deletedAt) >= Date.parse(remoteTb.deletedAt) ||
      (localTb.revision || 0) > (remoteTb.revision || 0)
    ) {
      mergedTombstones[id] = localTb;
    }
  }

  // 2. Merge Categories by stable ID
  const remoteCategoriesMap: Record<string, Category> = {
    ...(remoteEnvelope?.categories || {}),
  };
  const localCategoriesMap: Record<string, Category> = {};
  for (const cat of localState.categories) {
    localCategoriesMap[cat.id] = cat;
  }

  const allCategoryIds = new Set([
    ...Object.keys(remoteCategoriesMap),
    ...Object.keys(localCategoriesMap),
  ]);

  const mergedCategoriesMap: Record<string, Category> = {};
  for (const catId of allCategoryIds) {
    const localCat = localCategoriesMap[catId];
    const remoteCat = remoteCategoriesMap[catId];
    const tb = mergedTombstones[catId];

    const latestCatTime = Math.max(
      localCat?.updatedAt ? Date.parse(localCat.updatedAt) : 0,
      remoteCat?.updatedAt ? Date.parse(remoteCat.updatedAt) : 0
    );

    if (tb && Date.parse(tb.deletedAt) >= latestCatTime) {
      deletedByTombstone++;
      continue;
    }

    if (localCat && !remoteCat) {
      mergedCategoriesMap[catId] = localCat;
    } else if (!localCat && remoteCat) {
      mergedCategoriesMap[catId] = remoteCat;
    } else if (localCat && remoteCat) {
      const localT = localCat.updatedAt ? Date.parse(localCat.updatedAt) : 0;
      const remoteT = remoteCat.updatedAt ? Date.parse(remoteCat.updatedAt) : 0;

      if (!isCategoryContentEqual(localCat, remoteCat)) {
        const bothChangedSinceSync =
          baseSyncTime > 0 && localT > baseSyncTime && remoteT > baseSyncTime;
        if (bothChangedSinceSync && localCat.deviceId !== remoteCat.deviceId) {
          const winner = localT >= remoteT ? localCat : remoteCat;
          newConflicts.push({
            id: `conf-cat-${catId}-${Date.now()}`,
            entityType: 'category',
            recordId: catId,
            detectedAt: nowIso,
            localVersion: localCat,
            remoteVersion: remoteCat,
            resolvedWith: localT >= remoteT ? 'local' : 'remote',
            summary: `分类「${winner.name}」在多端同时修改，已保留最新修改并备份另一版本`,
          });
        }
      }

      mergedCategoriesMap[catId] =
        localT >= remoteT
          ? {
              ...remoteCat,
              ...localCat,
              collapsed: localCat.collapsed,
            }
          : {
              ...localCat,
              ...remoteCat,
              // Preserve local UI collapse preference while adopting remote name/color/icon
              collapsed: localCat.collapsed,
            };
    }
  }

  // Ensure at least default categories exist if all were deleted
  const mergedCategoriesList = Object.values(mergedCategoriesMap).sort(
    (a, b) => a.order - b.order
  );

  // 3. Merge Tasks by stable ID with Tombstone & Conflict Handling
  const remoteTasksMap: Record<string, Task> = {
    ...(remoteEnvelope?.tasks || {}),
  };
  const localTasksMap: Record<string, Task> = {};
  for (const task of localState.tasks) {
    localTasksMap[task.id] = task;
  }

  const allTaskIds = new Set([
    ...Object.keys(remoteTasksMap),
    ...Object.keys(localTasksMap),
  ]);

  const rawMergedTasksMap: Record<string, Task> = {};

  for (const taskId of allTaskIds) {
    const localTask = localTasksMap[taskId];
    const remoteTask = remoteTasksMap[taskId];
    const tb = mergedTombstones[taskId];

    const latestTaskTime = Math.max(
      localTask?.updatedAt ? Date.parse(localTask.updatedAt) : 0,
      remoteTask?.updatedAt ? Date.parse(remoteTask.updatedAt) : 0
    );

    // If a deletion tombstone is newer than or equal to the task's latest update, honor deletion
    if (tb && Date.parse(tb.deletedAt) >= latestTaskTime) {
      deletedByTombstone++;
      continue;
    }

    // If task was explicitly updated after the tombstone, clear the outdated tombstone
    if (tb && latestTaskTime > Date.parse(tb.deletedAt)) {
      delete mergedTombstones[taskId];
    }

    if (localTask && !remoteTask) {
      rawMergedTasksMap[taskId] = localTask;
      pushedTasks++;
    } else if (!localTask && remoteTask) {
      rawMergedTasksMap[taskId] = remoteTask;
      pulledTasks++;
    } else if (localTask && remoteTask) {
      if (isTaskContentEqual(localTask, remoteTask)) {
        const localRev = localTask.revision || 1;
        const remoteRev = remoteTask.revision || 1;
        rawMergedTasksMap[taskId] = localRev >= remoteRev ? localTask : remoteTask;
        continue;
      }

      const localT = localTask.updatedAt
        ? Date.parse(localTask.updatedAt)
        : Date.parse(localTask.createdAt);
      const remoteT = remoteTask.updatedAt
        ? Date.parse(remoteTask.updatedAt)
        : Date.parse(remoteTask.createdAt);

      const bothModifiedConcurrently =
        baseSyncTime > 0 &&
        localT > baseSyncTime &&
        remoteT > baseSyncTime &&
        localTask.deviceId !== remoteTask.deviceId;

      if (bothModifiedConcurrently) {
        // Field-level smart merge:
        // If one side changed schedule/dueDate while the other side changed title or status, combine non-overlapping changes!
        const winner = localT >= remoteT ? localTask : remoteTask;
        const mergedRecord: Task = {
          ...remoteTask,
          ...localTask,
          title: winner.title,
          status: winner.status,
          categoryId: winner.categoryId,
          plannedDate: winner.plannedDate,
          dueDate: localTask.dueDate || remoteTask.dueDate,
          startTime: localTask.startTime || remoteTask.startTime,
          endTime: localTask.endTime || remoteTask.endTime,
          note: winner.note ?? localTask.note ?? remoteTask.note,
          subtasks: winner.subtasks ?? localTask.subtasks ?? remoteTask.subtasks,
          isPriority: localTask.isPriority || remoteTask.isPriority,
          completedAt:
            winner.status === 'completed'
              ? winner.completedAt || localTask.completedAt || remoteTask.completedAt || nowIso
              : undefined,
          updatedAt: nowIso,
          revision: Math.max(localTask.revision || 1, remoteTask.revision || 1) + 1,
          deviceId: winner.deviceId || clientId,
        };

        newConflicts.push({
          id: `conf-task-${taskId}-${Date.now()}`,
          entityType: 'task',
          recordId: taskId,
          detectedAt: nowIso,
          localVersion: localTask,
          remoteVersion: remoteTask,
          resolvedWith: 'merged',
          summary: `任务「${mergedRecord.title}」在双端并发修改，已执行字段级安全合并并保留双方历史版本`,
        });

        rawMergedTasksMap[taskId] = mergedRecord;
      } else if (localT >= remoteT) {
        rawMergedTasksMap[taskId] = localTask;
        pushedTasks++;
      } else {
        rawMergedTasksMap[taskId] = remoteTask;
        pulledTasks++;
      }
    }
  }

  // 4. Duplicate Prevention: Deduplicate tasks created independently with identical fingerprint
  // (excluding sample tasks which already have deterministic IDs)
  const fingerprintToPrimaryTask = new Map<string, Task>();
  const deduplicatedTasksMap: Record<string, Task> = {};

  const sortedTasksByCreation = Object.values(rawMergedTasksMap).sort((a, b) => {
    const ta = Date.parse(a.createdAt || '2026-01-01');
    const tb = Date.parse(b.createdAt || '2026-01-01');
    return ta - tb;
  });

  for (const task of sortedTasksByCreation) {
    const fp = normalizeTaskFingerprint(task);
    const existing = fingerprintToPrimaryTask.get(fp);

    if (existing && existing.id !== task.id && !task.isSample && !existing.isSample) {
      // Duplicate found! Merge into the primary (earliest created) ID and tombstone the duplicate ID
      deduplicatedCount++;
      const mergedDup: Task = {
        ...existing,
        status:
          existing.status === 'completed' || task.status === 'completed'
            ? 'completed'
            : existing.status,
        isPriority: existing.isPriority || task.isPriority,
        dueDate: existing.dueDate || task.dueDate,
        startTime: existing.startTime || task.startTime,
        endTime: existing.endTime || task.endTime,
        updatedAt:
          Date.parse(task.updatedAt || task.createdAt) >
          Date.parse(existing.updatedAt || existing.createdAt)
            ? task.updatedAt
            : existing.updatedAt,
        revision: Math.max(existing.revision || 1, task.revision || 1) + 1,
      };
      deduplicatedTasksMap[existing.id] = mergedDup;
      fingerprintToPrimaryTask.set(fp, mergedDup);

      mergedTombstones[task.id] = {
        id: task.id,
        entityType: 'task',
        deletedAt: nowIso,
        revision: (task.revision || 1) + 1,
        deviceId: clientId,
        titleHint: `${task.title} (去重合并)`,
      };
    } else {
      deduplicatedTasksMap[task.id] = task;
      fingerprintToPrimaryTask.set(fp, task);
    }
  }

  const finalTasksList = Object.values(deduplicatedTasksMap).sort(
    (a, b) => a.order - b.order
  );

  // 5. Merge Evening Reviews & Drafts
  const mergedReviews: Record<string, EveningReviewSnapshot> = {
    ...(remoteEnvelope?.reviews || {}),
  };
  for (const [dateKey, localRev] of Object.entries(localState.reviews || {})) {
    const remoteRev = mergedReviews[dateKey];
    if (
      !remoteRev ||
      Date.parse(localRev.updatedAt || localRev.savedAt) >=
        Date.parse(remoteRev.updatedAt || remoteRev.savedAt)
    ) {
      mergedReviews[dateKey] = localRev;
    }
  }

  const mergedDrafts: Record<string, EveningReviewDraft> = {
    ...(remoteEnvelope?.drafts || {}),
  };
  for (const [dateKey, localDraft] of Object.entries(localState.drafts || {})) {
    const remoteDraft = mergedDrafts[dateKey];
    if (
      !remoteDraft ||
      Date.parse(localDraft.updatedAt) >= Date.parse(remoteDraft.updatedAt)
    ) {
      mergedDrafts[dateKey] = localDraft;
    }
  }

  // 6. Merge Money Transactions (PC <-> Phone Record-Level Sync with Tombstones)
  const remoteTransactionsMap: Record<string, MoneyTransaction> = {
    ...(remoteEnvelope?.transactions || {}),
  };
  const localTransactionsMap: Record<string, MoneyTransaction> = {};
  for (const tx of localState.transactions || []) {
    localTransactionsMap[tx.id] = tx;
  }
  const allTxIds = new Set([
    ...Object.keys(remoteTransactionsMap),
    ...Object.keys(localTransactionsMap),
  ]);
  const mergedTransactionsMap: Record<string, MoneyTransaction> = {};
  for (const txId of allTxIds) {
    const localTx = localTransactionsMap[txId];
    const remoteTx = remoteTransactionsMap[txId];
    const tb = mergedTombstones[txId];
    const latestTxTime = Math.max(
      localTx?.updatedAt ? Date.parse(localTx.updatedAt) : 0,
      remoteTx?.updatedAt ? Date.parse(remoteTx.updatedAt) : 0
    );
    if (tb && Date.parse(tb.deletedAt) >= latestTxTime) {
      deletedByTombstone++;
      continue;
    }
    if (localTx && !remoteTx) {
      mergedTransactionsMap[txId] = localTx;
    } else if (!localTx && remoteTx) {
      mergedTransactionsMap[txId] = remoteTx;
    } else if (localTx && remoteTx) {
      const localT = localTx.updatedAt ? Date.parse(localTx.updatedAt) : 0;
      const remoteT = remoteTx.updatedAt ? Date.parse(remoteTx.updatedAt) : 0;
      mergedTransactionsMap[txId] = localT >= remoteT ? localTx : remoteTx;
    }
  }
  const mergedTransactionsList = Object.values(mergedTransactionsMap).sort(
    (a, b) => Date.parse(b.createdAt || b.date) - Date.parse(a.createdAt || a.date)
  );

  // 7. Merge Weekly Missions (SIM Card / Water Bills / Recurring Weekly Missions)
  const remoteWeeklyMap: Record<string, WeeklyMissionRule> = {
    ...(remoteEnvelope?.weeklyMissions || {}),
  };
  const localWeeklyMap: Record<string, WeeklyMissionRule> = {};
  for (const wm of localState.weeklyMissions || []) {
    localWeeklyMap[wm.id] = wm;
  }
  const allWeeklyIds = new Set([
    ...Object.keys(remoteWeeklyMap),
    ...Object.keys(localWeeklyMap),
  ]);
  const mergedWeeklyMap: Record<string, WeeklyMissionRule> = {};
  for (const wmId of allWeeklyIds) {
    const localWm = localWeeklyMap[wmId];
    const remoteWm = remoteWeeklyMap[wmId];
    const tb = mergedTombstones[wmId];
    const latestWmTime = Math.max(
      localWm?.updatedAt ? Date.parse(localWm.updatedAt) : 0,
      remoteWm?.updatedAt ? Date.parse(remoteWm.updatedAt) : 0
    );
    if (tb && Date.parse(tb.deletedAt) >= latestWmTime) {
      continue;
    }
    if (localWm && !remoteWm) {
      mergedWeeklyMap[wmId] = localWm;
    } else if (!localWm && remoteWm) {
      mergedWeeklyMap[wmId] = remoteWm;
    } else if (localWm && remoteWm) {
      const localT = localWm.updatedAt ? Date.parse(localWm.updatedAt) : 0;
      const remoteT = remoteWm.updatedAt ? Date.parse(remoteWm.updatedAt) : 0;
      mergedWeeklyMap[wmId] = localT >= remoteT ? localWm : remoteTxOrWm(localWm, remoteWm);
    }
  }
  function remoteTxOrWm(l: WeeklyMissionRule, r: WeeklyMissionRule): WeeklyMissionRule {
    return (r.revision || 1) >= (l.revision || 1) ? r : l;
  }
  const mergedWeeklyList = Object.values(mergedWeeklyMap);

  // 8. Merge Money Accounts (TNG eWallet / Banks / Credit / ASNB / Stocks / Cash)
  const remoteAccountsMap: Record<string, MoneyAccount> = {
    ...(remoteEnvelope?.accounts || {}),
  };
  const localAccountsMap: Record<string, MoneyAccount> = {};
  for (const acc of localState.accounts || []) {
    localAccountsMap[acc.id] = acc;
  }
  const allAccountIds = new Set([
    ...Object.keys(remoteAccountsMap),
    ...Object.keys(localAccountsMap),
  ]);
  const mergedAccountsMap: Record<string, MoneyAccount> = {};
  for (const accId of allAccountIds) {
    const localAcc = localAccountsMap[accId];
    const remoteAcc = remoteAccountsMap[accId];
    const tb = mergedTombstones[accId];
    const latestAccTime = Math.max(
      localAcc?.updatedAt ? Date.parse(localAcc.updatedAt) : 0,
      remoteAcc?.updatedAt ? Date.parse(remoteAcc.updatedAt) : 0
    );
    if (tb && Date.parse(tb.deletedAt) >= latestAccTime) {
      continue;
    }
    if (localAcc && !remoteAcc) {
      mergedAccountsMap[accId] = localAcc;
    } else if (!localAcc && remoteAcc) {
      mergedAccountsMap[accId] = remoteAcc;
    } else if (localAcc && remoteAcc) {
      const localT = localAcc.updatedAt ? Date.parse(localAcc.updatedAt) : 0;
      const remoteT = remoteAcc.updatedAt ? Date.parse(remoteAcc.updatedAt) : 0;
      mergedAccountsMap[accId] = localT >= remoteT ? localAcc : remoteAcc;
    }
  }
  const mergedAccountsList = Object.values(mergedAccountsMap);

  // 9. Merge Custom Daily Must-Do Rules (每日必做循环任务规则)
  const remoteDailyMap: Record<string, DailyMustDoRule> = {
    ...(remoteEnvelope?.dailyMustDos || {}),
  };
  const localDailyMap: Record<string, DailyMustDoRule> = {};
  for (const dm of localState.dailyMustDos || []) {
    localDailyMap[dm.id] = dm;
  }
  const allDailyIds = new Set([
    ...Object.keys(remoteDailyMap),
    ...Object.keys(localDailyMap),
  ]);
  const mergedDailyMap: Record<string, DailyMustDoRule> = {};
  for (const dmId of allDailyIds) {
    const localDm = localDailyMap[dmId];
    const remoteDm = remoteDailyMap[dmId];
    const tb = mergedTombstones[dmId];
    const latestDmTime = Math.max(
      localDm?.updatedAt ? Date.parse(localDm.updatedAt) : 0,
      remoteDm?.updatedAt ? Date.parse(remoteDm.updatedAt) : 0
    );
    if (tb && Date.parse(tb.deletedAt) >= latestDmTime) {
      continue;
    }
    if (localDm && !remoteDm) {
      mergedDailyMap[dmId] = localDm;
    } else if (!localDm && remoteDm) {
      mergedDailyMap[dmId] = remoteDm;
    } else if (localDm && remoteDm) {
      const localT = localDm.updatedAt ? Date.parse(localDm.updatedAt) : 0;
      const remoteT = remoteDm.updatedAt ? Date.parse(remoteDm.updatedAt) : 0;
      mergedDailyMap[dmId] = localT >= remoteT ? localDm : remoteDm;
    }
  }
  const mergedDailyList = Object.values(mergedDailyMap);

  const nextGeneration = (remoteEnvelope?.syncGeneration || 0) + 1;

  const nextCloudEnvelope: QuietDeskCloudEnvelope = {
    schemaVersion: 2,
    appId: 'quietdesk-todo',
    storageSpace: 'appDataFolder',
    updatedAt: nowIso,
    lastModifiedByClient: clientId,
    syncGeneration: nextGeneration,
    categories: mergedCategoriesMap,
    tasks: deduplicatedTasksMap,
    accounts: mergedAccountsMap,
    transactions: mergedTransactionsMap,
    weeklyMissions: mergedWeeklyMap,
    dailyMustDos: mergedDailyMap,
    studioGoals: localState.studioGoals ?? remoteEnvelope?.studioGoals,
    studioNotes: localState.studioNotes ?? remoteEnvelope?.studioNotes,
    studioCountdowns:
      localState.studioCountdowns ?? remoteEnvelope?.studioCountdowns,
    mascotPet: localState.mascotPet ?? remoteEnvelope?.mascotPet,
    reviews: mergedReviews,
    drafts: mergedDrafts,
    tombstones: mergedTombstones,
  };

  const mergedClientState: AppDataState = {
    ...localState,
    version: 2,
    categories:
      mergedCategoriesList.length > 0 ? mergedCategoriesList : localState.categories,
    tasks: finalTasksList,
    accounts:
      mergedAccountsList.length > 0 ? mergedAccountsList : localState.accounts,
    transactions: mergedTransactionsList,
    weeklyMissions:
      mergedWeeklyList.length > 0 ? mergedWeeklyList : localState.weeklyMissions,
    dailyMustDos: mergedDailyList,
    studioGoals: localState.studioGoals ?? remoteEnvelope?.studioGoals,
    studioNotes: localState.studioNotes ?? remoteEnvelope?.studioNotes,
    studioCountdowns:
      localState.studioCountdowns ?? remoteEnvelope?.studioCountdowns,
    mascotPet: localState.mascotPet ?? remoteEnvelope?.mascotPet,
    reviews: mergedReviews,
    drafts: mergedDrafts,
    tombstones: mergedTombstones,
  };

  return {
    mergedClientState,
    nextCloudEnvelope,
    newConflicts,
    stats: {
      pulledTasks,
      pushedTasks,
      deletedByTombstone,
      deduplicatedCount,
      conflictsResolved: newConflicts.length,
    },
  };
}

// ============================================================================
// High-Level Sync Orchestrator (Syncs Client Profile <-> Google Drive appDataFolder)
// ============================================================================

function stateToCloudEnvelope(
  state: AppDataState,
  updatedAt: string,
  syncGeneration: number
): QuietDeskCloudEnvelope {
  const categories: Record<string, Category> = {};
  for (const c of state.categories || []) categories[c.id] = c;
  const tasks: Record<string, Task> = {};
  for (const t of state.tasks || []) tasks[t.id] = t;
  const accounts: Record<string, MoneyAccount> = {};
  for (const a of state.accounts || []) accounts[a.id] = a;
  const transactions: Record<string, MoneyTransaction> = {};
  for (const tx of state.transactions || []) transactions[tx.id] = tx;
  const weeklyMissions: Record<string, WeeklyMissionRule> = {};
  for (const wm of state.weeklyMissions || []) weeklyMissions[wm.id] = wm;
  const dailyMustDos: Record<string, DailyMustDoRule> = {};
  for (const dm of state.dailyMustDos || []) dailyMustDos[dm.id] = dm;

  return {
    schemaVersion: 2,
    appId: 'quietdesk-todo',
    storageSpace: 'appDataFolder',
    updatedAt,
    lastModifiedByClient: 'server',
    syncGeneration,
    categories,
    tasks,
    accounts,
    transactions,
    weeklyMissions,
    dailyMustDos,
    studioGoals: state.studioGoals,
    studioNotes: state.studioNotes,
    studioCountdowns: state.studioCountdowns,
    mascotPet: state.mascotPet,
    reviews: state.reviews || {},
    drafts: state.drafts || {},
    tombstones: state.tombstones || {},
  };
}

export async function performClientSync(
  clientId: ClientProfileId,
  currentClientState?: AppDataState,
  options: { canCommitLocal?: () => boolean } = {}
): Promise<{
  ok: boolean;
  status: SyncStatusState;
  mergedState: AppDataState;
  meta: ClientSyncMeta;
  cloudSource: 'google-drive-appdata' | 'server-persistence' | 'local-appdata-mirror';
  stats?: MergeSyncResult['stats'];
  errorMessage?: string;
}> {
  ensurePreMigrationBackup(clientId);

  const meta = loadClientSyncMeta(clientId);
  const localState = currentClientState ?? loadAppState(clientId).state;

  if (!navigator.onLine) {
    return {
      ok: false,
      status: 'offline',
      mergedState: localState,
      meta,
      cloudSource: 'local-appdata-mirror',
      errorMessage: '当前网络离线，修改已安全保存在本地待同步队列中',
    };
  }

  try {
    // Step 1: Merge with Express Backend (/api/state) first so server & local stay unified
    let workingState = localState;
    const serverEnv = await fetchServerWorkspace();
    if (serverEnv && serverEnv.state) {
      const normalizedServerState = validateAndNormalizeState(
        serverEnv.state,
        localState
      );
      const serverMerge = mergeClientWithCloudEnvelope(
        workingState,
        stateToCloudEnvelope(
          normalizedServerState,
          serverEnv.updatedAt,
          serverEnv.revision
        ),
        clientId,
        meta.lastSyncedAt
      );
      workingState = serverMerge.mergedClientState;
    }

    // Step 2: Merge with Google Drive appDataFolder if user has authorized Google OAuth
    const token = await getAccessToken();
    let remoteEnvelope: QuietDeskCloudEnvelope | null = null;
    let driveFileId = meta.driveFileId;
    let cloudSource:
      | 'google-drive-appdata'
      | 'server-persistence'
      | 'local-appdata-mirror' = 'server-persistence';

    if (token) {
      cloudSource = 'google-drive-appdata';
      if (!driveFileId) {
        const found = await findDriveSyncFile(token);
        if (found) {
          driveFileId = found.id;
        }
      }
      if (driveFileId) {
        remoteEnvelope = await downloadDriveEnvelope(token, driveFileId);
      }
      if (!remoteEnvelope) {
        remoteEnvelope = loadLocalCloudMirror();
      }
    }

    const mergeResult = remoteEnvelope
      ? mergeClientWithCloudEnvelope(
          workingState,
          remoteEnvelope,
          clientId,
          meta.lastSyncedAt
        )
      : {
          mergedClientState: workingState,
          nextCloudEnvelope: stateToCloudEnvelope(
            workingState,
            new Date().toISOString(),
            (meta.lastSyncGeneration || 0) + 1
          ),
          newConflicts: [] as SyncConflictItem[],
          stats: {
            pulledTasks: 0,
            pushedTasks: workingState.tasks.length,
            deletedByTombstone: 0,
            deduplicatedCount: 0,
            conflictsResolved: 0,
          },
        };

    if (token) {
      const uploaded = await uploadDriveEnvelope(
        token,
        mergeResult.nextCloudEnvelope,
        driveFileId
      );
      driveFileId = uploaded.id;
    }

    // Step 3: Persist unified state back to Express backend (/api/state) + localStorage
    const serverPush = await pushServerWorkspace(mergeResult.mergedClientState);
    if (!token && !serverPush.ok) {
      cloudSource = 'local-appdata-mirror';
    }

    saveLocalCloudMirror(mergeResult.nextCloudEnvelope);
    if (options.canCommitLocal?.() !== false) {
      const localWrite = saveAppState(mergeResult.mergedClientState, clientId);
      if (!localWrite.ok) throw new Error(localWrite.error || '未能安全写入本地工作区。');
      clearPendingQueue(clientId);
    }

    const updatedMeta: ClientSyncMeta = {
      ...meta,
      lastSyncedAt: mergeResult.nextCloudEnvelope.updatedAt,
      lastSyncGeneration: mergeResult.nextCloudEnvelope.syncGeneration,
      driveFileId,
      serverRevision: serverPush.revision ?? meta.serverRevision ?? 0,
      conflicts: [...mergeResult.newConflicts, ...meta.conflicts].slice(0, 20),
    };
    saveClientSyncMeta(updatedMeta);

    return {
      ok: true,
      status: 'synced',
      mergedState: mergeResult.mergedClientState,
      meta: updatedMeta,
      cloudSource,
      stats: mergeResult.stats,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : '云端与服务端同步失败，数据已保存在本地';
    return {
      ok: false,
      status: 'failed',
      mergedState: localState,
      meta,
      cloudSource: 'google-drive-appdata',
      errorMessage: message,
    };
  }
}
