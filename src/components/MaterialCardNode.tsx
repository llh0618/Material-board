import React, { memo, useState } from 'react';
import { Handle, NodeProps, Position } from '@xyflow/react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Maximize2,
  StickyNote,
  Trash2,
} from 'lucide-react';
import {
  CARD_COLOR_ORDER,
  CARD_COLORS,
  CARD_TYPE_LABELS,
  type CardColor,
  type MaterialCard,
} from '../shared/types';

export interface MaterialCardNodeData extends Record<string, unknown> {
  card: MaterialCard;
  onUpdate: (cardId: string, patch: Partial<MaterialCard>) => void;
  onDelete: (cardId: string) => void;
  onOpenDetail: (card: MaterialCard) => void;
  onOpenSource: (url: string) => void;
}

export function getCardImageSrc(card: MaterialCard): string {
  if (card.imageFile) {
    return `materialboard-asset://local/${encodeURIComponent(card.imageFile)}`;
  }
  return card.imageRemoteUrl || '';
}

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

const TypeIcon: React.FC<{ type: MaterialCard['type'] }> = ({ type }) => {
  switch (type) {
    case 'image':
      return <ImageIcon className="w-3 h-3" />;
    case 'link':
      return <Link2 className="w-3 h-3" />;
    case 'note':
      return <StickyNote className="w-3 h-3" />;
    default:
      return <FileText className="w-3 h-3" />;
  }
};

export const MaterialCardNode = memo(({ data, selected }: NodeProps) => {
  const { card, onUpdate, onDelete, onOpenDetail, onOpenSource } =
    data as MaterialCardNodeData;

  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(card.title);
  const [imgFailed, setImgFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  const colorStyle = CARD_COLORS[card.color] || CARD_COLORS.default;
  const isLongText =
    (card.type === 'text' || card.type === 'note') &&
    ((card.content || '').length > 140 || (card.content || '').split('\n').length > 5);

  const targetUrl = card.fragmentUrl || card.sourceUrl || card.linkUrl;
  const domain = targetUrl ? getDomain(targetUrl) : '';
  const imageSrc = getCardImageSrc(card);

  const handleCopyBody = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const text = card.content || card.linkUrl || card.title || '';
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const commitTitle = () => {
    setEditingTitle(false);
    if (titleDraft.trim() !== card.title) {
      onUpdate(card.id, { title: titleDraft.trim() });
    }
  };

  return (
    <div
      style={{
        backgroundColor: colorStyle.bg,
        borderColor: selected ? '#4F46E5' : colorStyle.border,
      }}
      className={`w-[304px] rounded-xl border transition-shadow duration-150 relative group ${
        selected ? 'shadow-[0_6px_22px_rgba(79,70,229,0.16)] ring-1 ring-accent/30' : 'shadow-[0_2px_8px_rgba(24,24,20,0.06)] hover:shadow-[0_6px_18px_rgba(24,24,20,0.10)]'
      } ${card.used ? 'opacity-60 grayscale-[0.25]' : ''}`}
    >
      {/* 4-side handles for connecting cards */}
      <Handle type="target" position={Position.Top} id="top-target" />
      <Handle type="source" position={Position.Top} id="top-source" />
      <Handle type="target" position={Position.Right} id="right-target" />
      <Handle type="source" position={Position.Right} id="right-source" />
      <Handle type="target" position={Position.Bottom} id="bottom-target" />
      <Handle type="source" position={Position.Bottom} id="bottom-source" />
      <Handle type="target" position={Position.Left} id="left-target" />
      <Handle type="source" position={Position.Left} id="left-source" />

      {/* Header bar */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-1.5 border-b border-black/[0.05]">
        <div className="flex items-center gap-1.5 min-w-0">
          {/* Color dot picker */}
          <div className="relative nodrag">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setColorMenuOpen((v) => !v);
              }}
              className="w-4 h-4 rounded-full flex items-center justify-center hover:scale-110 transition"
              title={`标签颜色：${colorStyle.label}（点击切换）`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full ring-2 ring-white shadow-sm"
                style={{ backgroundColor: colorStyle.dot }}
              />
            </button>
            {colorMenuOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute left-0 top-6 z-50 bg-white border border-border rounded-lg shadow-lg p-1.5 flex items-center gap-1"
              >
                {CARD_COLOR_ORDER.map((ck: CardColor) => (
                  <button
                    key={ck}
                    onClick={() => {
                      onUpdate(card.id, { color: ck });
                      setColorMenuOpen(false);
                    }}
                    title={CARD_COLORS[ck].label}
                    className={`w-5 h-5 rounded-full flex items-center justify-center transition hover:scale-110 ${
                      card.color === ck ? 'ring-2 ring-accent/50' : ''
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full"
                      style={{ backgroundColor: CARD_COLORS[ck].dot }}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted bg-black/[0.04] px-1.5 py-0.5 rounded">
            <TypeIcon type={card.type} />
            {CARD_TYPE_LABELS[card.type]}
          </span>

          {/* Used checkmark toggle */}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onUpdate(card.id, { used: !card.used });
            }}
            className={`nodrag inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded font-medium transition ${
              card.used
                ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                : 'text-muted hover:bg-black/[0.05] hover:text-ink border border-transparent'
            }`}
            title={card.used ? '已写进文案（点击恢复未用）' : '标记为已写进文案'}
          >
            <Check className="w-3 h-3" />
            {card.used ? '已用' : ''}
          </button>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-0.5 shrink-0 nodrag">
          {card.type !== 'image' && (card.content || card.linkUrl || card.title) && (
            <button
              onClick={handleCopyBody}
              className="p-1 rounded hover:bg-indigo-50 text-muted hover:text-accent transition"
              title={copied ? '已复制正文' : '复制正文（不含来源链接）'}
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail(card);
            }}
            className="p-1 rounded hover:bg-black/[0.06] text-muted hover:text-ink transition opacity-70 group-hover:opacity-100"
            title="查看全文 / 编辑"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(card.id);
            }}
            className="p-1 rounded hover:bg-rose-50 text-muted hover:text-rose-600 transition opacity-0 group-hover:opacity-100"
            title="删除卡片"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Card body */}
      <div className="px-3 py-2.5 space-y-2">
        {/* Editable short title */}
        {editingTitle ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') {
                setTitleDraft(card.title);
                setEditingTitle(false);
              }
            }}
            placeholder="加一句标题/观察…"
            className="nodrag w-full text-[13px] font-semibold bg-white/90 border border-accent rounded px-1.5 py-0.5 outline-none text-ink"
          />
        ) : card.title ? (
          <div
            onDoubleClick={(e) => {
              e.stopPropagation();
              setTitleDraft(card.title);
              setEditingTitle(true);
            }}
            className="text-[13px] font-semibold text-ink leading-snug cursor-text"
            title="双击编辑标题"
          >
            {card.title}
          </div>
        ) : null}

        {/* Content by card type */}
        {card.type === 'image' && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetail(card);
            }}
            className="nodrag cursor-zoom-in rounded-lg overflow-hidden bg-black/[0.03] border border-black/[0.05]"
          >
            {imageSrc && !imgFailed ? (
              <img
                src={imageSrc}
                alt={card.title || '素材图片'}
                onError={() => setImgFailed(true)}
                className="w-full max-h-[210px] object-cover block"
                draggable={false}
              />
            ) : (
              <div className="h-28 flex flex-col items-center justify-center text-muted text-xs gap-1">
                <ImageIcon className="w-5 h-5 opacity-50" />
                <span>图片暂时无法加载</span>
              </div>
            )}
          </div>
        )}

        {card.type === 'link' && (
          <div
            onClick={(e) => {
              e.stopPropagation();
              if (card.linkUrl || card.sourceUrl) onOpenSource(card.linkUrl || card.sourceUrl);
            }}
            className="nodrag rounded-lg border border-black/[0.07] bg-white/70 hover:bg-white p-2.5 cursor-pointer transition flex items-start gap-2"
          >
            <div className="w-7 h-7 rounded-md bg-indigo-50 text-accent flex items-center justify-center shrink-0 mt-0.5">
              <Link2 className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[12.5px] font-medium text-ink line-clamp-2 break-words leading-snug">
                {card.title || domain || '网页链接'}
              </div>
              <div className="text-[11px] text-muted truncate mt-0.5">
                {card.linkUrl || card.content}
              </div>
            </div>
          </div>
        )}

        {(card.type === 'text' || card.type === 'note') && (
          <div>
            <div
              onDoubleClick={(e) => {
                e.stopPropagation();
                onOpenDetail(card);
              }}
              className={`text-[13px] text-ink/90 leading-[1.6] whitespace-pre-wrap break-words ${
                isLongText && card.collapsed ? 'line-clamp-4' : ''
              }`}
            >
              {card.content || (
                <span className="text-muted italic">双击填写内容…</span>
              )}
            </div>
            {isLongText && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdate(card.id, { collapsed: !card.collapsed });
                }}
                className="nodrag mt-1 inline-flex items-center gap-0.5 text-[11px] text-accent hover:text-indigo-800 font-medium"
              >
                {card.collapsed ? (
                  <>
                    展开全文 <ChevronDown className="w-3 h-3" />
                  </>
                ) : (
                  <>
                    收起 <ChevronUp className="w-3 h-3" />
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* User observation note */}
        {card.note && (
          <div className="text-[11.5px] text-amber-900 bg-amber-50/90 border border-amber-200/70 rounded-md px-2 py-1 leading-relaxed whitespace-pre-wrap break-words">
            {card.note}
          </div>
        )}
      </div>

      {/* Footer source link */}
      {targetUrl && (
        <div className="px-3 pb-2.5 pt-1 border-t border-black/[0.04]">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenSource(targetUrl);
            }}
            className="nodrag w-full flex items-center gap-1.5 text-[11px] text-muted hover:text-accent transition text-left group/src"
            title={
              card.fragmentUrl && card.fragmentUrl.includes(':~:text=')
                ? `跳回原网页并高亮定位：${card.sourceUrl}`
                : `跳回原网页：${targetUrl}`
            }
          >
            <ExternalLink className="w-3 h-3 shrink-0 opacity-70 group-hover/src:opacity-100" />
            <span className="truncate flex-1">
              {card.sourceTitle && card.sourceTitle !== domain
                ? `${domain ? domain + ' · ' : ''}${card.sourceTitle}`
                : domain || targetUrl}
            </span>
          </button>
        </div>
      )}
    </div>
  );
});

MaterialCardNode.displayName = 'MaterialCardNode';
