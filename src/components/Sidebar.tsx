import React, { useState } from 'react';
import {
  FolderOpen,
  Keyboard,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AppSettings, Board } from '../shared/types';

interface SidebarProps {
  boards: Board[];
  activeBoardId: string;
  settings: AppSettings;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onSelectBoard: (boardId: string) => void;
  onCreateBoard: (name?: string) => void;
  onRenameBoard: (boardId: string, name: string) => void;
  onDeleteBoard: (boardId: string) => void;
  onToggleBall: (visible: boolean) => void;
  onToggleHotkey: (enabled: boolean) => void;
  onOpenDataDir: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  boards,
  activeBoardId,
  settings,
  collapsed,
  onToggleCollapse,
  onSelectBoard,
  onCreateBoard,
  onRenameBoard,
  onDeleteBoard,
  onToggleBall,
  onToggleHotkey,
  onOpenDataDir,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const startRename = (board: Board, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setEditingId(board.id);
    setEditingName(board.name);
  };

  const commitRename = () => {
    if (editingId && editingName.trim()) {
      onRenameBoard(editingId, editingName.trim());
    }
    setEditingId(null);
  };

  if (collapsed) {
    return (
      <aside className="w-12 shrink-0 h-full bg-white border-r border-border flex flex-col items-center py-3 gap-3 z-20">
        <button
          onClick={onToggleCollapse}
          className="w-8 h-8 rounded-lg hover:bg-paper flex items-center justify-center text-muted hover:text-ink transition"
          title="展开选题侧边栏"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
        <div className="w-6 h-px bg-border" />
        <button
          onClick={() => onCreateBoard()}
          className="w-8 h-8 rounded-lg bg-accent/10 hover:bg-accent/20 text-accent flex items-center justify-center transition"
          title="新建选题白板"
        >
          <Plus className="w-4 h-4" />
        </button>
        <div className="flex-1 overflow-y-auto flex flex-col items-center gap-1.5 w-full px-1">
          {boards.map((board) => {
            const active = board.id === activeBoardId;
            return (
              <button
                key={board.id}
                onClick={() => onSelectBoard(board.id)}
                title={`${board.name}（${board.cards.length} 条素材）${active ? ' · 当前投递目标' : ''}`}
                className={`relative w-8 h-8 rounded-lg text-xs font-semibold flex items-center justify-center transition ${
                  active
                    ? 'bg-accent text-white shadow-sm'
                    : 'bg-paper text-muted hover:text-ink hover:bg-[#ECEAE4]'
                }`}
              >
                {board.name.slice(0, 1)}
                {active && (
                  <span className="absolute -right-0.5 -top-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white" />
                )}
              </button>
            );
          })}
        </div>
        <button
          onClick={() => onToggleBall(!settings.ballVisible)}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
            settings.ballVisible ? 'bg-indigo-50 text-accent' : 'text-muted hover:bg-paper'
          }`}
          title={settings.ballVisible ? '悬浮球已开启（点击隐藏）' : '点击显示悬浮球'}
        >
          <Sparkles className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-60 shrink-0 h-full bg-white border-r border-border flex flex-col z-20">
      {/* Brand header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-border/70">
        <div className="flex items-center gap-2.5">
          <svg
            width="28"
            height="28"
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="shrink-0 drop-shadow-[0_2px_4px_rgba(79,70,229,0.28)]"
          >
            <defs>
              <linearGradient id="logo-bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#6366F1" />
                <stop offset="55%" stopColor="#4F46E5" />
                <stop offset="100%" stopColor="#4338CA" />
              </linearGradient>
              <linearGradient id="logo-back" x1="22" y1="16" x2="46" y2="38" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
                <stop offset="100%" stopColor="#C7D2FE" stopOpacity="0.44" />
              </linearGradient>
            </defs>
            <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#logo-bg)" />
            <rect
              x="24"
              y="18"
              width="21"
              height="17"
              rx="4.2"
              transform="rotate(9 34.5 26.5)"
              fill="url(#logo-back)"
              stroke="rgba(255,255,255,0.5)"
              strokeWidth="0.9"
            />
            <rect
              x="17"
              y="24.5"
              width="22.5"
              height="18.5"
              rx="4.5"
              transform="rotate(-5 28.25 33.75)"
              fill="#FFFFFF"
            />
            <rect
              x="21.5"
              y="29.5"
              width="12.5"
              height="2.2"
              rx="1.1"
              transform="rotate(-5 27.75 30.6)"
              fill="#4F46E5"
              fillOpacity="0.7"
            />
            <rect
              x="22"
              y="34.4"
              width="8.8"
              height="2.1"
              rx="1.05"
              transform="rotate(-5 26.4 35.45)"
              fill="#6366F1"
              fillOpacity="0.45"
            />
            <path
              d="M44.2 14.2L45.35 17.85L49 19L45.35 20.15L44.2 23.8L43.05 20.15L39.4 19L43.05 17.85L44.2 14.2Z"
              fill="#FEF3C7"
            />
          </svg>
          <div>
            <div className="text-[15px] font-bold leading-none text-ink tracking-tight">素材板</div>
            <div className="text-[11px] text-muted mt-0.5">拖进悬浮球 · 理清脉络</div>
          </div>
        </div>
        <button
          onClick={onToggleCollapse}
          className="w-7 h-7 rounded-md hover:bg-paper flex items-center justify-center text-muted hover:text-ink transition"
          title="收起侧边栏"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Create button */}
      <div className="px-3 pt-3 pb-2">
        <button
          onClick={() => onCreateBoard()}
          className="w-full h-9 rounded-lg bg-accent hover:bg-indigo-700 text-white text-sm font-medium flex items-center justify-center gap-1.5 shadow-sm transition active:scale-[0.99]"
        >
          <Plus className="w-4 h-4" />
          新建选题白板
        </button>
      </div>

      {/* Board list */}
      <div className="px-3 py-1.5 flex items-center justify-between">
        <span className="text-[11px] font-medium text-muted tracking-wide">选题列表（{boards.length}）</span>
        <span className="text-[10px] text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded px-1.5 py-0.5">
          打开即投递
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-1">
        {boards.map((board) => {
          const active = board.id === activeBoardId;
          const unusedCount = board.cards.filter((c) => !c.used).length;
          const isEditing = editingId === board.id;

          return (
            <div
              key={board.id}
              onClick={() => !isEditing && onSelectBoard(board.id)}
              onDoubleClick={(e) => startRename(board, e)}
              className={`group rounded-lg px-2.5 py-2 cursor-pointer transition border ${
                active
                  ? 'bg-indigo-50/80 border-indigo-200 text-ink shadow-[0_1px_2px_rgba(79,70,229,0.06)]'
                  : 'bg-transparent border-transparent hover:bg-paper text-ink/85'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    active ? 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.18)]' : 'bg-[#D0CEC6]'
                  }`}
                />
                {isEditing ? (
                  <input
                    autoFocus
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 min-w-0 text-sm font-medium bg-white border border-accent rounded px-1.5 py-0.5 outline-none"
                  />
                ) : (
                  <span className={`flex-1 min-w-0 truncate text-sm ${active ? 'font-semibold' : 'font-medium'}`}>
                    {board.name}
                  </span>
                )}

                {!isEditing && (
                  <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={(e) => startRename(board, e)}
                      className="p-1 rounded hover:bg-black/5 text-muted hover:text-ink"
                      title="重命名"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    {boards.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`确定删除选题《${board.name}》及其 ${board.cards.length} 条素材吗？`)) {
                            onDeleteBoard(board.id);
                          }
                        }}
                        className="p-1 rounded hover:bg-rose-50 text-muted hover:text-rose-600"
                        title="删除选题"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-1 pl-4 flex items-center justify-between text-[11px] text-muted">
                <span>
                  {board.cards.length} 张卡片
                  {board.cards.length > 0 && unusedCount < board.cards.length && (
                    <span className="ml-1 text-emerald-700">· {unusedCount} 未用</span>
                  )}
                </span>
                {active && <span className="text-emerald-700 font-medium">当前投递</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom controls */}
      <div className="border-t border-border p-3 space-y-2.5 bg-[#FCFCFA]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-ink/85">
            <Sparkles className="w-3.5 h-3.5 text-accent" />
            <span>桌面悬浮球</span>
          </div>
          <button
            onClick={() => onToggleBall(!settings.ballVisible)}
            className={`w-9 h-5 rounded-full transition relative ${
              settings.ballVisible ? 'bg-accent' : 'bg-[#D6D3CB]'
            }`}
            title={settings.ballVisible ? '点击隐藏桌面悬浮球' : '点击显示桌面悬浮球'}
          >
            <span
              className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${
                settings.ballVisible ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-ink/85">
            <Keyboard className="w-3.5 h-3.5 text-muted" />
            <span>快捷键</span>
            <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-paper border border-border text-muted font-mono">
              {settings.hotkey}
            </kbd>
          </div>
          <button
            onClick={() => onToggleHotkey(!settings.hotkeyEnabled)}
            className={`w-9 h-5 rounded-full transition relative ${
              settings.hotkeyEnabled ? 'bg-emerald-500' : 'bg-[#D6D3CB]'
            }`}
            title="选中文字后按快捷键静默采集进当前白板"
          >
            <span
              className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${
                settings.hotkeyEnabled ? 'left-[18px]' : 'left-0.5'
              }`}
            />
          </button>
        </div>

        <button
          onClick={onOpenDataDir}
          className="w-full h-8 rounded-lg border border-border bg-white hover:bg-paper text-xs text-muted hover:text-ink flex items-center justify-center gap-1.5 transition"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          打开本地素材文件夹
        </button>
      </div>
    </aside>
  );
};
