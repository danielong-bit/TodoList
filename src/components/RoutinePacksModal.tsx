import React, { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Clock,
  Layers,
  ListTodo,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Category,
  RoutinePackTaskTemplate,
  RoutinePackTemplate,
  Task,
} from '../types';

interface RoutinePacksModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkGlass: boolean;
  activeDateStr: string;
  todayStr: string;
  packs: RoutinePackTemplate[];
  categories: Category[];
  tasksForActiveDate: Task[];
  onApplyPack: (pack: RoutinePackTemplate, targetDate: string) => void;
  onAddPack: (pack: RoutinePackTemplate) => void;
  onDeletePack: (packId: string) => void;
}

const ACCENT_CHOICES = ['#D97706', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899', '#14B8A6'];

export const RoutinePacksModal: React.FC<RoutinePacksModalProps> = ({
  isOpen,
  onClose,
  isDarkGlass,
  activeDateStr,
  todayStr,
  packs,
  categories,
  tasksForActiveDate,
  onApplyPack,
  onAddPack,
  onDeletePack,
}) => {
  const [isCreating, setIsCreating] = useState(false);
  const [packName, setPackName] = useState('');
  const [packDesc, setPackDesc] = useState('');
  const [packAccent, setPackAccent] = useState(ACCENT_CHOICES[1]);
  const [draftLines, setDraftLines] = useState('');
  const [justAppliedId, setJustAppliedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const targetLabel = activeDateStr === todayStr ? '今天' : activeDateStr.slice(5);

  const handleSaveCurrentDayAsPack = () => {
    const activeIncomplete = tasksForActiveDate.filter(
      (t) => !t.isArchived && t.status !== 'cancelled'
    );
    if (activeIncomplete.length === 0) return;

    const newPack: RoutinePackTemplate = {
      id: `pack-custom-${Date.now()}`,
      name: `${targetLabel} 清单模板`,
      description: `保存自 ${activeDateStr}，包含 ${activeIncomplete.length} 项预设任务`,
      accentColor: '#10B981',
      badge: '自定义保存',
      createdAt: new Date().toISOString(),
      tasks: activeIncomplete.slice(0, 12).map((t, idx) => ({
        id: `tpl-snap-${Date.now()}-${idx}`,
        title: t.title,
        categoryId: t.categoryId,
        isPriority: t.isPriority,
        startTime: t.startTime,
        endTime: t.endTime,
        tags: t.tags ? [...t.tags] : undefined,
        subtasks: t.subtasks ? t.subtasks.map((s) => s.title) : undefined,
        note: t.note,
      })),
    };
    onAddPack(newPack);
  };

  const handleCreateCustomPack = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = packName.trim();
    const lines = draftLines
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!cleanName || lines.length === 0) return;

    const defaultCatId = categories[0]?.id || 'cat-work';
    const tasks: RoutinePackTaskTemplate[] = lines.slice(0, 12).map((line, idx) => {
      const isPriority = line.startsWith('*') || line.startsWith('★');
      const cleanTitle = line.replace(/^[*★]\s*/, '').trim();
      return {
        id: `tpl-custom-${Date.now()}-${idx}`,
        title: cleanTitle,
        categoryId: defaultCatId,
        isPriority,
      };
    });

    onAddPack({
      id: `pack-custom-${Date.now()}`,
      name: cleanName,
      description: packDesc.trim() || `自定义场景模板 · ${tasks.length} 项任务`,
      accentColor: packAccent,
      badge: '自定义',
      createdAt: new Date().toISOString(),
      tasks,
    });

    setPackName('');
    setPackDesc('');
    setDraftLines('');
    setIsCreating(false);
  };

  const handleInject = (pack: RoutinePackTemplate) => {
    onApplyPack(pack, activeDateStr);
    setJustAppliedId(pack.id);
    window.setTimeout(() => {
      setJustAppliedId((cur) => (cur === pack.id ? null : cur));
    }, 1800);
  };

  const catMap = new Map(categories.map((c) => [c.id, c]));

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-md p-3 sm:p-4 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[740px] max-h-[88vh] flex flex-col rounded-[26px] border overflow-hidden animate-scaleIn ${
          isDarkGlass
            ? 'bg-[#15171F]/96 border-white/15 text-stone-100 shadow-[0_28px_72px_rgba(0,0,0,0.68)]'
            : 'bg-[#F7F6F2]/98 border-white/85 text-stone-800 shadow-2xl'
        }`}
      >
        {/* Header */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between gap-3 flex-wrap ${
            isDarkGlass ? 'border-white/10 bg-white/[0.02]' : 'border-stone-200/80'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center border ${
                isDarkGlass
                  ? 'bg-emerald-500/18 border-emerald-400/30 text-emerald-300'
                  : 'bg-stone-900 border-stone-900 text-white'
              }`}
            >
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15.5px] font-semibold tracking-tight">
                场景任务包 · 一键模板
              </h2>
              <p
                className={`text-[11.5px] ${
                  isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                }`}
              >
                一键将成组清单（含时段、子步骤与标签）注入「{targetLabel}」待办
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {tasksForActiveDate.length > 0 && (
              <button
                type="button"
                onClick={handleSaveCurrentDayAsPack}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isDarkGlass
                    ? 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-stone-200'
                    : 'bg-white hover:bg-stone-100 border-stone-200 text-stone-700'
                }`}
              >
                <BookmarkPlus className="w-3.5 h-3.5 text-emerald-500" />
                <span>存当日为模板</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCreating((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                isDarkGlass
                  ? 'bg-white text-stone-950 hover:bg-stone-200'
                  : 'bg-stone-900 text-white hover:bg-stone-800'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>新建模板</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭场景任务包"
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

        {/* Body */}
        <div
          className={`p-5 overflow-y-auto space-y-4 ${
            isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
          }`}
        >
          {isCreating && (
            <form
              onSubmit={handleCreateCustomPack}
              className={`rounded-2xl border p-4 space-y-3 ${
                isDarkGlass
                  ? 'bg-white/[0.04] border-white/15'
                  : 'bg-white border-stone-200 shadow-xs'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  创建自定义场景任务包
                </span>
                <div className="flex items-center gap-1.5">
                  {ACCENT_CHOICES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setPackAccent(hex)}
                      style={{ backgroundColor: hex }}
                      className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                        packAccent === hex
                          ? 'ring-2 ring-offset-2 ring-white scale-110'
                          : 'opacity-70 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  placeholder="模板名称（例如：深度写作启动流）"
                  required
                  className={`px-3 py-1.5 rounded-xl border text-[12.5px] focus:outline-none ${
                    isDarkGlass
                      ? 'bg-black/30 border-white/15 text-white placeholder:text-stone-500 focus:border-white/35'
                      : 'bg-stone-100/80 border-stone-200 text-stone-900 focus:bg-white focus:border-stone-400'
                  }`}
                />
                <input
                  type="text"
                  value={packDesc}
                  onChange={(e) => setPackDesc(e.target.value)}
                  placeholder="一句话简介（可选）"
                  className={`px-3 py-1.5 rounded-xl border text-[12.5px] focus:outline-none ${
                    isDarkGlass
                      ? 'bg-black/30 border-white/15 text-white placeholder:text-stone-500 focus:border-white/35'
                      : 'bg-stone-100/80 border-stone-200 text-stone-900 focus:bg-white focus:border-stone-400'
                  }`}
                />
              </div>

              <textarea
                rows={4}
                value={draftLines}
                onChange={(e) => setDraftLines(e.target.value)}
                placeholder={
                  '每行一条任务（行首加 ★ 或 * 可标为重点）\n例如：\n★ 撰写文章核心大纲\n收集 3 个参考案例\n校对排版并发布'
                }
                required
                className={`w-full px-3 py-2 rounded-xl border text-[12.5px] leading-relaxed focus:outline-none ${
                  isDarkGlass
                    ? 'bg-black/30 border-white/15 text-white placeholder:text-stone-500 focus:border-white/35'
                    : 'bg-stone-100/80 border-stone-200 text-stone-900 focus:bg-white focus:border-stone-400'
                }`}
              />

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreating(false)}
                  className={`px-3 py-1.5 rounded-xl text-[12px] cursor-pointer ${
                    isDarkGlass
                      ? 'text-stone-400 hover:text-white hover:bg-white/10'
                      : 'text-stone-500 hover:bg-stone-200/70'
                  }`}
                >
                  取消
                </button>
                <button
                  type="submit"
                  className={`px-3.5 py-1.5 rounded-xl text-[12px] font-semibold cursor-pointer ${
                    isDarkGlass
                      ? 'bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-100'
                      : 'bg-stone-900 hover:bg-stone-800 text-white'
                  }`}
                >
                  保存任务包
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {packs.map((pack) => {
              const applied = justAppliedId === pack.id;
              return (
                <div
                  key={pack.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isDarkGlass
                      ? 'bg-white/[0.04] border-white/12 hover:border-white/25'
                      : 'bg-white/90 border-stone-200/85 hover:border-stone-300 shadow-2xs'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: pack.accentColor }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                        <h3 className="text-[14px] font-semibold truncate">
                          {pack.name}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`text-[10px] font-mono-tabular px-1.5 py-0.5 rounded-md border ${
                            isDarkGlass
                              ? 'bg-white/[0.06] border-white/12 text-stone-300'
                              : 'bg-stone-100 border-stone-200 text-stone-600'
                          }`}
                        >
                          {pack.badge}
                        </span>
                        {!pack.isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => onDeletePack(pack.id)}
                            title="删除该自定义模板"
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              isDarkGlass
                                ? 'text-stone-400 hover:text-rose-300 hover:bg-rose-500/15'
                                : 'text-stone-400 hover:text-rose-600 hover:bg-rose-50'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p
                      className={`text-[11.5px] leading-relaxed ${
                        isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                      }`}
                    >
                      {pack.description}
                    </p>

                    <ul className="space-y-1.5 pt-1">
                      {pack.tasks.map((item) => {
                        const cat = item.categoryId ? catMap.get(item.categoryId) : undefined;
                        return (
                          <li
                            key={item.id}
                            className={`px-2.5 py-1.5 rounded-xl text-[11.5px] flex items-center justify-between gap-2 ${
                              isDarkGlass ? 'bg-white/[0.04]' : 'bg-stone-100/75'
                            }`}
                          >
                            <span className="truncate flex items-center gap-1.5 min-w-0">
                              <span
                                style={{ backgroundColor: cat?.color || pack.accentColor }}
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                              />
                              <span className="truncate">
                                {item.isPriority ? '★ ' : ''}
                                {item.title}
                              </span>
                            </span>
                            <span
                              className={`flex items-center gap-1.5 shrink-0 font-mono-tabular text-[10px] ${
                                isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                              }`}
                            >
                              {item.startTime && (
                                <span className="inline-flex items-center gap-0.5">
                                  <Clock className="w-2.5 h-2.5" />
                                  {item.startTime}
                                </span>
                              )}
                              {item.subtasks && item.subtasks.length > 0 && (
                                <span className="inline-flex items-center gap-0.5">
                                  <ListTodo className="w-2.5 h-2.5" />
                                  {item.subtasks.length}步
                                </span>
                              )}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleInject(pack)}
                    className={`w-full py-2 rounded-xl text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.99] ${
                      applied
                        ? 'bg-emerald-600 text-white'
                        : isDarkGlass
                        ? 'bg-white/14 hover:bg-white/22 border border-white/20 text-white'
                        : 'bg-stone-900 hover:bg-stone-800 text-white'
                    }`}
                  >
                    {applied ? (
                      <>
                        <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                        <span>已注入「{targetLabel}」待办列表</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3" />
                        <span>
                          一键注入「{targetLabel}」（+{pack.tasks.length} 项）
                        </span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
