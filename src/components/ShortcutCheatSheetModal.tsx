import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface ShortcutCheatSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkGlass: boolean;
}

const SHORTCUT_GROUPS: Array<{
  title: string;
  items: Array<{ keys: string[]; desc: string }>;
}> = [
  {
    title: '任务列表纯键盘流',
    items: [
      { keys: ['J', '↓'], desc: '向下移动高亮选中任务' },
      { keys: ['K', '↑'], desc: '向上移动高亮选中任务' },
      { keys: ['Space'], desc: '勾选完成 / 取消完成当前选中任务' },
      { keys: ['E'], desc: '进入选中任务的行内编辑模式' },
      { keys: ['F'], desc: '为选中任务开启 25 分钟深度专注' },
      { keys: ['P'], desc: '切换选中任务的 ★ 今日重点标星' },
      { keys: ['T'], desc: '将选中任务顺延至明天 (+1 天)' },
      { keys: ['A'], desc: 'AI 一键将选中任务拆解为 3~5 个微步骤' },
    ],
  },
  {
    title: '全局快速呼出与视图',
    items: [
      { keys: ['Ctrl / ⌘', 'K'], desc: '全局命令面板与自然语言速建' },
      { keys: ['N', '/'], desc: '快速聚焦「新增待办」输入框' },
      { keys: ['M'], desc: '一键进入 / 退出「隐修模式」极简浮条' },
      { keys: ['Alt', 'F'], desc: '打开 Zen Focus Studio 沉浸专注空间' },
      { keys: ['Alt', 'C'], desc: '打开全月日历与日程排程视图' },
      { keys: ['Alt', 'R'], desc: '打开晚间复盘与 AI 次日规划副驾' },
      { keys: ['Alt', 'B'], desc: '在主窗口与悬浮浮标间快速切换' },
      { keys: ['?'], desc: '打开 / 关闭本快捷键速查表' },
      { keys: ['Esc'], desc: '退出隐修模式、取消选中或关闭浮窗' },
    ],
  },
];

export const ShortcutCheatSheetModal: React.FC<ShortcutCheatSheetModalProps> = ({
  isOpen,
  onClose,
  isDarkGlass,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-md p-4 animate-fadeIn"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-[640px] max-h-[85vh] flex flex-col rounded-[24px] border overflow-hidden animate-scaleIn ${
          isDarkGlass
            ? 'bg-[#141720]/96 border-white/15 text-stone-100 shadow-[0_28px_72px_rgba(0,0,0,0.68)]'
            : 'bg-[#F8F7F3]/98 border-white/85 text-stone-800 shadow-2xl'
        }`}
      >
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between ${
            isDarkGlass ? 'border-white/10 bg-white/[0.02]' : 'border-stone-200/80'
          }`}
        >
          <div className="flex items-center gap-2">
            <div
              className={`w-7 h-7 rounded-xl flex items-center justify-center border ${
                isDarkGlass
                  ? 'bg-white/10 border-white/15 text-emerald-300'
                  : 'bg-stone-900 text-white border-stone-900'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight">
                键盘快捷键速查表
              </h2>
              <p
                className={`text-[11px] ${
                  isDarkGlass ? 'text-stone-400' : 'text-stone-500'
                }`}
              >
                零鼠标高效浏览、勾选、专注与拆解任务
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭快捷键面板"
            className={`p-1.5 rounded-xl transition-colors cursor-pointer ${
              isDarkGlass
                ? 'text-stone-400 hover:text-white hover:bg-white/10'
                : 'text-stone-500 hover:text-stone-900 hover:bg-stone-200/70'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 ${
            isDarkGlass ? 'widget-scroll-dark' : 'widget-scroll'
          }`}
        >
          {SHORTCUT_GROUPS.map((group) => (
            <div
              key={group.title}
              className={`rounded-2xl border p-3.5 space-y-2 ${
                isDarkGlass
                  ? 'bg-white/[0.03] border-white/10'
                  : 'bg-white/85 border-stone-200/80'
              }`}
            >
              <div
                className={`text-[11.5px] font-semibold tracking-wide pb-1 border-b ${
                  isDarkGlass
                    ? 'text-stone-300 border-white/10'
                    : 'text-stone-600 border-stone-200/80'
                }`}
              >
                {group.title}
              </div>
              <ul className="space-y-1.5">
                {group.items.map((item) => (
                  <li
                    key={item.desc}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span
                      className={isDarkGlass ? 'text-stone-300' : 'text-stone-700'}
                    >
                      {item.desc}
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          className={`px-1.5 py-0.5 rounded-md border text-[10.5px] font-mono-tabular font-semibold ${
                            isDarkGlass
                              ? 'bg-white/[0.08] border-white/20 text-stone-100'
                              : 'bg-stone-100 border-stone-300/90 text-stone-800 shadow-[0_1px_0_rgba(0,0,0,0.06)]'
                          }`}
                        >
                          {k}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
