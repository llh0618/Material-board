import React, { memo, useState } from 'react';
import { NodeProps, NodeResizer } from '@xyflow/react';
import { Trash2 } from 'lucide-react';
import { CARD_COLOR_ORDER, CARD_COLORS, type CardColor, type GroupFrame } from '../shared/types';

export interface GroupFrameNodeData extends Record<string, unknown> {
  group: GroupFrame;
  onUpdate: (groupId: string, patch: Partial<GroupFrame>) => void;
  onDelete: (groupId: string) => void;
}

export const GroupFrameNode = memo(({ data, selected }: NodeProps) => {
  const { group, onUpdate, onDelete } = data as GroupFrameNodeData;
  const [editing, setEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState(group.title);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const colorStyle = CARD_COLORS[group.color] || CARD_COLORS.blue;

  const commit = () => {
    setEditing(false);
    if (titleDraft.trim() && titleDraft.trim() !== group.title) {
      onUpdate(group.id, { title: titleDraft.trim() });
    } else {
      setTitleDraft(group.title);
    }
  };

  return (
    <div
      style={{
        backgroundColor: colorStyle.groupBg,
        borderColor: selected ? '#4F46E5' : colorStyle.groupBorder,
      }}
      className="w-full h-full rounded-2xl border-2 border-dashed relative group/frame"
    >
      <NodeResizer
        minWidth={220}
        minHeight={150}
        isVisible={selected}
        lineStyle={{ borderColor: '#4F46E5' }}
        handleStyle={{ width: 10, height: 10, borderRadius: 3, backgroundColor: '#4F46E5' }}
        onResizeEnd={(_, params) => {
          onUpdate(group.id, {
            position: { x: params.x, y: params.y },
            size: { width: Math.round(params.width), height: Math.round(params.height) },
          });
        }}
      />

      {/* Group label bar */}
      <div className="px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative nodrag">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setPaletteOpen((v) => !v);
              }}
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: colorStyle.dot }}
              title="切换分组颜色"
            />
            {paletteOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 top-5 z-50 bg-white border border-border rounded-lg shadow-lg p-1.5 flex gap-1"
              >
                {CARD_COLOR_ORDER.map((ck: CardColor) => (
                  <button
                    key={ck}
                    onClick={() => {
                      onUpdate(group.id, { color: ck });
                      setPaletteOpen(false);
                    }}
                    className="w-4 h-4 rounded-full hover:scale-110 transition"
                    style={{ backgroundColor: CARD_COLORS[ck].dot }}
                  />
                ))}
              </div>
            )}
          </div>

          {editing ? (
            <input
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit();
                if (e.key === 'Escape') {
                  setTitleDraft(group.title);
                  setEditing(false);
                }
              }}
              className="nodrag text-sm font-semibold bg-white border border-accent rounded px-1.5 py-0.5 outline-none"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                setTitleDraft(group.title);
                setEditing(true);
              }}
              className="text-sm font-semibold text-ink/80 truncate cursor-text"
              title="双击编辑分组名称"
            >
              {group.title}
            </span>
          )}
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete(group.id);
          }}
          className="nodrag p-1 rounded hover:bg-rose-50 text-muted hover:text-rose-600 opacity-0 group-hover/frame:opacity-100 transition"
          title="删除分组框（不会删除里面的卡片）"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

GroupFrameNode.displayName = 'GroupFrameNode';
