import React, { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Download,
  RotateCcw,
  X,
  LogOut,
  Trash2,
  ShieldCheck,
  Server,
  Calendar,
  History,
  Plus,
} from 'lucide-react';
import { AppDataState } from '../types';
import {
  ClientProfileId,
  createManualBackupSnapshot,
  saveAppState,
  validateAndNormalizeState,
} from '../storage';
import {
  loadClientSyncMeta,
  SyncStatusState,
} from '../googleDriveSync';
import {
  createServerBackupSnapshot,
  deleteServerBackupSnapshot,
  downloadIcsSchedule,
  fetchServerBackups,
  fetchServerHealth,
  restoreServerBackupSnapshot,
  ServerBackupSummary,
  ServerHealthStatus,
} from '../apiClient';

interface GoogleDriveSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeClient: ClientProfileId;
  currentAppState: AppDataState;
  onApplySyncedState: (newState: AppDataState) => void;
  syncStatus: SyncStatusState;
  syncError: string | null;
  googleUser: { email: string | null; displayName: string | null } | null;
  isSigningIn: boolean;
  onGoogleLogin: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onTriggerSyncNow: () => Promise<void>;
  onDeleteCloudDataConfirmed: () => Promise<void>;
  onShowToast: (msg: string) => void;
  isDarkGlass?: boolean;
}

export const GoogleDriveSyncModal: React.FC<GoogleDriveSyncModalProps> = ({
  isOpen,
  onClose,
  activeClient,
  currentAppState,
  onApplySyncedState,
  syncStatus,
  syncError,
  googleUser,
  isSigningIn,
  onGoogleLogin,
  onGoogleLogout,
  onTriggerSyncNow,
  onDeleteCloudDataConfirmed,
  onShowToast,
  isDarkGlass = false,
}) => {
  const [confirmDeleteCloud, setConfirmDeleteCloud] = useState(false);
  const [snapshots, setSnapshots] = useState<ServerBackupSummary[]>([]);
  const [serverHealth, setServerHealth] = useState<ServerHealthStatus | null>(null);
  const [isLoadingSnapshots, setIsLoadingSnapshots] = useState(false);
  const [isCreatingSnapshot, setIsCreatingSnapshot] = useState(false);
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [isExportingIcs, setIsExportingIcs] = useState(false);

  const refreshServerDiagnostics = useCallback(async () => {
    setIsLoadingSnapshots(true);
    try {
      const [health, list] = await Promise.all([
        fetchServerHealth(),
        fetchServerBackups(),
      ]);
      setServerHealth(health);
      setSnapshots(list);
    } finally {
      setIsLoadingSnapshots(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    void refreshServerDiagnostics();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, refreshServerDiagnostics]);

  if (!isOpen) return null;

  const activeMeta = loadClientSyncMeta(activeClient);

  const handleDownloadBackup = () => {
    createManualBackupSnapshot(currentAppState, activeClient);
    const blob = new Blob([JSON.stringify(currentAppState, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quietdesk-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast('已导出完整 JSON 数据备份');
  };

  const handleExportIcs = async () => {
    setIsExportingIcs(true);
    try {
      const ok = await downloadIcsSchedule(currentAppState);
      if (ok) {
        onShowToast('已导出 .ics 日历日程文件，可直接导入系统日历或 Outlook');
      } else {
        onShowToast('导出 .ics 日历文件失败，请稍后重试');
      }
    } finally {
      setIsExportingIcs(false);
    }
  };

  const handleCreateManualSnapshot = async () => {
    setIsCreatingSnapshot(true);
    try {
      const label = `手动备份 · ${new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
      const res = await createServerBackupSnapshot(currentAppState, label);
      if (res.ok) {
        setSnapshots(res.snapshots);
        const health = await fetchServerHealth();
        setServerHealth(health);
        onShowToast('已在服务端创建新的时间点快照');
      } else {
        onShowToast('创建服务端快照失败');
      }
    } finally {
      setIsCreatingSnapshot(false);
    }
  };

  const handleRestoreSnapshot = async (snapId: string) => {
    setRestoringId(snapId);
    try {
      const res = await restoreServerBackupSnapshot(snapId);
      if (res.ok && res.state) {
        const normalized = validateAndNormalizeState(res.state, currentAppState);
        saveAppState(normalized, activeClient);
        onApplySyncedState(normalized);
        if (res.snapshots) setSnapshots(res.snapshots);
        setConfirmRestoreId(null);
        onShowToast('已恢复至所选服务端时间点快照（原状态已自动留档）');
      } else {
        onShowToast('恢复快照失败，请重试');
      }
    } finally {
      setRestoringId(null);
    }
  };

  const handleDeleteSnapshot = async (snapId: string) => {
    const next = await deleteServerBackupSnapshot(snapId);
    setSnapshots(next);
    if (confirmRestoreId === snapId) setConfirmRestoreId(null);
  };

  const statusText = () => {
    switch (syncStatus) {
      case 'syncing':
        return (
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-amber-500">
            <RefreshCw className="w-3 h-3 animate-spin" />
            <span>同步中</span>
          </span>
        );
      case 'synced':
        return (
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-500">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>已实时保存</span>
          </span>
        );
      case 'offline':
        return (
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-stone-400">
            <CloudOff className="w-3.5 h-3.5" />
            <span>离线队列保护中</span>
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-rose-500">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>云同步待重试</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[12px] font-medium text-stone-400">
            <Cloud className="w-3.5 h-3.5" />
            <span>就绪</span>
          </span>
        );
    }
  };

  const todoCount = currentAppState.tasks.filter(
    (t) => !t.isArchived && (t.status === 'todo' || t.status === 'pending')
  ).length;
  const completedCount = currentAppState.tasks.filter(
    (t) => t.status === 'completed'
  ).length;

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-md animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[540px] rounded-[24px] border flex flex-col overflow-hidden animate-scaleIn ${
          isDarkGlass
            ? 'bg-[#151821]/96 border-white/15 shadow-[0_28px_72px_rgba(0,0,0,0.65)] text-stone-100 dark-native-inputs'
            : 'bg-[#F4F6FA]/98 border-stone-200/90 shadow-[0_24px_64px_rgba(15,23,42,0.28)] text-slate-800'
        }`}
      >
        {/* 1. 顶部标题栏 */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between gap-4 ${
            isDarkGlass
              ? 'bg-white/[0.02] border-white/10'
              : 'bg-white border-slate-200/80'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Cloud className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h2
                  className={`text-[15.5px] font-bold tracking-tight whitespace-nowrap ${
                    isDarkGlass ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  数据同步与时间点备份
                </h2>
                {statusText()}
              </div>
              <p
                className={`text-[11.5px] mt-0.5 truncate ${
                  isDarkGlass ? 'text-stone-400' : 'text-slate-500'
                }`}
              >
                本地与服务端双重实时落盘 · 可选 Google Drive 专属应用空间同步
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title="关闭窗口 (Esc)"
            className={`p-1.5 rounded-xl transition-colors cursor-pointer shrink-0 ${
              isDarkGlass
                ? 'hover:bg-white/10 text-stone-400 hover:text-white'
                : 'hover:bg-slate-100 text-slate-400 hover:text-slate-700'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 2. 服务端健康与最小权限安全说明条 */}
        <div
          className={`px-6 py-2 border-b flex items-center justify-between gap-3 text-[11.5px] ${
            isDarkGlass
              ? 'bg-black/25 border-white/10 text-stone-300'
              : 'bg-slate-100/90 border-slate-200/70 text-slate-600'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <ShieldCheck
              className={`w-3.5 h-3.5 shrink-0 ${
                isDarkGlass ? 'text-emerald-400' : 'text-emerald-600'
              }`}
            />
            <span className="truncate">
              {syncError
                ? `提示：${syncError}`
                : '最小权限保护：仅访问应用专属隐藏目录 (appDataFolder)，绝不读取个人云盘文件'}
            </span>
          </span>
          <span
            className={`font-mono-tabular whitespace-nowrap shrink-0 ${
              isDarkGlass ? 'text-stone-400' : 'text-slate-500'
            }`}
          >
            {serverHealth?.ok
              ? `服务端 #v${serverHealth.revision}`
              : activeMeta.lastSyncedAt
              ? activeMeta.lastSyncedAt.slice(11, 19)
              : '本地保护中'}
          </span>
        </div>

        {/* 3. 主体滚动区 */}
        <div
          className={`p-5 space-y-3.5 max-h-[74vh] overflow-y-auto ${
            isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
          }`}
        >
          {/* 区块一：Google 账号云同步与数据概览 */}
          <div
            className={`rounded-2xl p-4 border space-y-3.5 ${
              isDarkGlass
                ? 'bg-white/[0.03] border-white/10'
                : 'bg-white border-slate-200/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server
                  className={`w-4 h-4 ${
                    isDarkGlass ? 'text-blue-400' : 'text-blue-600'
                  }`}
                />
                <span
                  className={`text-[13.5px] font-semibold ${
                    isDarkGlass ? 'text-stone-100' : 'text-slate-900'
                  }`}
                >
                  跨设备云端同步 (Google Drive)
                </span>
              </div>

              {googleUser && (
                <button
                  type="button"
                  onClick={onGoogleLogout}
                  className={`text-[11.5px] inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    isDarkGlass
                      ? 'text-stone-400 hover:text-rose-400'
                      : 'text-slate-500 hover:text-rose-600'
                  }`}
                >
                  <LogOut className="w-3 h-3" />
                  <span>退出账号</span>
                </button>
              )}
            </div>

            <div
              className={`flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl border ${
                isDarkGlass
                  ? 'bg-black/25 border-white/10'
                  : 'bg-slate-50 border-slate-200/70'
              }`}
            >
              {!googleUser ? (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={onGoogleLogin}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
                    isDarkGlass
                      ? 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
                      : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-800 shadow-2xs'
                  }`}
                >
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-4 h-4 block shrink-0"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>{isSigningIn ? '正在授权...' : 'Sign in with Google'}</span>
                </button>
              ) : (
                <div className="min-w-0">
                  <div
                    className={`text-[12.5px] font-semibold truncate ${
                      isDarkGlass ? 'text-stone-100' : 'text-slate-900'
                    }`}
                  >
                    已连接：{googleUser.email || googleUser.displayName}
                  </div>
                  <div
                    className={`text-[11px] ${
                      isDarkGlass ? 'text-stone-400' : 'text-slate-500'
                    }`}
                  >
                    任务、子步骤、每日必做与晚间复盘均自动双向合并
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={async () => {
                  await onTriggerSyncNow();
                  await refreshServerDiagnostics();
                }}
                disabled={syncStatus === 'syncing'}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    syncStatus === 'syncing' ? 'animate-spin' : ''
                  }`}
                />
                <span>立即同步</span>
              </button>
            </div>

            {/* 简洁指标列（无卡片套卡片阴影，使用轻量分隔） */}
            <div
              className={`grid grid-cols-3 divide-x pt-1 text-center ${
                isDarkGlass ? 'divide-white/10' : 'divide-slate-200/80'
              }`}
            >
              <div>
                <div
                  className={`text-[11px] ${
                    isDarkGlass ? 'text-stone-400' : 'text-slate-500'
                  }`}
                >
                  进行中待办
                </div>
                <div
                  className={`text-[15px] font-bold font-mono-tabular mt-0.5 ${
                    isDarkGlass ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {todoCount}
                </div>
              </div>
              <div>
                <div
                  className={`text-[11px] ${
                    isDarkGlass ? 'text-stone-400' : 'text-slate-500'
                  }`}
                >
                  累计已完成
                </div>
                <div className="text-[15px] font-bold text-emerald-500 font-mono-tabular mt-0.5">
                  {completedCount}
                </div>
              </div>
              <div>
                <div
                  className={`text-[11px] ${
                    isDarkGlass ? 'text-stone-400' : 'text-slate-500'
                  }`}
                >
                  服务端快照
                </div>
                <div className="text-[15px] font-bold text-blue-500 font-mono-tabular mt-0.5">
                  {snapshots.length}
                </div>
              </div>
            </div>
          </div>

          {/* 区块二：服务端时间点快照 (Point-in-Time Recovery) */}
          <div
            className={`rounded-2xl p-4 border space-y-3 ${
              isDarkGlass
                ? 'bg-white/[0.03] border-white/10'
                : 'bg-white border-slate-200/80'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History
                  className={`w-4 h-4 ${
                    isDarkGlass ? 'text-amber-400' : 'text-amber-600'
                  }`}
                />
                <span
                  className={`text-[13.5px] font-semibold ${
                    isDarkGlass ? 'text-stone-100' : 'text-slate-900'
                  }`}
                >
                  服务端时间点快照恢复
                </span>
              </div>

              <button
                type="button"
                onClick={handleCreateManualSnapshot}
                disabled={isCreatingSnapshot}
                className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
                  isDarkGlass
                    ? 'bg-white/10 hover:bg-white/15 border-white/15 text-stone-100'
                    : 'bg-slate-100 hover:bg-slate-200/80 border-slate-200 text-slate-800'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isCreatingSnapshot ? '创建中...' : '新建快照'}</span>
              </button>
            </div>

            {isLoadingSnapshots && snapshots.length === 0 ? (
              <div
                className={`py-4 text-center text-[12px] ${
                  isDarkGlass ? 'text-stone-400' : 'text-slate-500'
                }`}
              >
                正在读取服务端历史快照...
              </div>
            ) : snapshots.length === 0 ? (
              <div
                className={`py-3 px-3 rounded-xl text-[12px] flex items-center justify-between ${
                  isDarkGlass
                    ? 'bg-black/20 text-stone-400'
                    : 'bg-slate-50 text-slate-500'
                }`}
              >
                <span>系统每 5 分钟在任务变动时自动生成快照，也可点击右上角手动创建</span>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[188px] overflow-y-auto pr-0.5">
                {snapshots.slice(0, 8).map((snap) => {
                  const isConfirming = confirmRestoreId === snap.id;
                  const timeStr = new Date(snap.createdAt).toLocaleString('zh-CN', {
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });
                  return (
                    <div
                      key={snap.id}
                      className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-[12px] ${
                        isDarkGlass
                          ? 'bg-black/25 border-white/10'
                          : 'bg-slate-50/90 border-slate-200/70'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-medium truncate ${
                              isDarkGlass ? 'text-stone-100' : 'text-slate-800'
                            }`}
                          >
                            {snap.label}
                          </span>
                        </div>
                        <div
                          className={`text-[11px] font-mono-tabular ${
                            isDarkGlass ? 'text-stone-400' : 'text-slate-500'
                          }`}
                        >
                          {timeStr} · {snap.taskCount} 项任务 · 已完成 {snap.completedCount}
                        </div>
                      </div>

                      {!isConfirming ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmRestoreId(snap.id)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                              isDarkGlass
                                ? 'bg-white/10 hover:bg-amber-500/25 text-stone-200 hover:text-amber-200'
                                : 'bg-white hover:bg-amber-50 border border-slate-200 text-slate-700 hover:text-amber-800'
                            }`}
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>恢复</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSnapshot(snap.id)}
                            title="删除此快照"
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              isDarkGlass
                                ? 'text-stone-500 hover:text-rose-400 hover:bg-white/10'
                                : 'text-slate-400 hover:text-rose-600 hover:bg-slate-200/60'
                            }`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={restoringId === snap.id}
                            onClick={() => void handleRestoreSnapshot(snap.id)}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                          >
                            {restoringId === snap.id ? '恢复中...' : '确认恢复'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRestoreId(null)}
                            className={`px-2 py-1 rounded-lg text-[11px] cursor-pointer whitespace-nowrap ${
                              isDarkGlass
                                ? 'bg-white/10 text-stone-300'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            取消
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 区块三：跨平台日历 (.ics) 与本地 JSON 归档导出 */}
          <div
            className={`rounded-2xl p-4 border space-y-3 ${
              isDarkGlass
                ? 'bg-white/[0.03] border-white/10'
                : 'bg-white border-slate-200/80'
            }`}
          >
            <div className="flex items-center gap-2">
              <Download
                className={`w-4 h-4 ${
                  isDarkGlass ? 'text-emerald-400' : 'text-emerald-600'
                }`}
              />
              <span
                className={`text-[13.5px] font-semibold ${
                  isDarkGlass ? 'text-stone-100' : 'text-slate-900'
                }`}
              >
                日程导出与本地离线备份
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isExportingIcs}
                onClick={handleExportIcs}
                className={`py-2.5 px-3 rounded-xl border text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  isDarkGlass
                    ? 'bg-white/[0.07] hover:bg-white/[0.13] border-white/12 text-stone-100'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200/90 text-slate-800'
                }`}
              >
                <Calendar
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isDarkGlass ? 'text-sky-400' : 'text-sky-600'
                  }`}
                />
                <span>{isExportingIcs ? '生成中...' : '导出 .ics 日历日程'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadBackup}
                className={`py-2.5 px-3 rounded-xl border text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  isDarkGlass
                    ? 'bg-white/[0.07] hover:bg-white/[0.13] border-white/12 text-stone-100'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200/90 text-slate-800'
                }`}
              >
                <Download
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isDarkGlass ? 'text-emerald-400' : 'text-emerald-600'
                  }`}
                />
                <span>下载 JSON 全量备份</span>
              </button>
            </div>

            {/* 底部清理云端文件（带二次确认，符合破坏性操作保护规范） */}
            {googleUser && (
              <div
                className={`pt-2.5 border-t flex items-center justify-between gap-2 ${
                  isDarkGlass ? 'border-white/10' : 'border-slate-100'
                }`}
              >
                <span
                  className={`text-[11px] ${
                    isDarkGlass ? 'text-stone-400' : 'text-slate-400'
                  }`}
                >
                  重置 Google Drive 云端同步文件（不影响本地与服务端数据）
                </span>
                {!confirmDeleteCloud ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteCloud(true)}
                    className="text-[11px] text-rose-500 hover:text-rose-400 font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>重置云端文件</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        setConfirmDeleteCloud(false);
                        await onDeleteCloudDataConfirmed();
                      }}
                      className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-medium cursor-pointer whitespace-nowrap"
                    >
                      确认删除云端备份
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCloud(false)}
                      className={`px-2 py-0.5 rounded text-[11px] cursor-pointer whitespace-nowrap ${
                        isDarkGlass
                          ? 'bg-white/10 text-stone-300'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
