import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Trash2, X } from 'lucide-react';
import {
  CARD_COLOR_ORDER,
  CARD_COLORS,
  CARD_TYPE_LABELS,
  type CardColor,
  type MaterialCard,
} from '../shared/types';
import { getCardImageSrc } from './MaterialCardNode';

interface CardDetailModalProps {
  card: MaterialCard;
  onClose: () => void;
  onUpdate: (cardId: string, patch: Partial<MaterialCard>) => void;
  onDelete: (cardId: string) => void;
  onOpenSource: (url: string) => void;
}

export const CardDetailModal: React.FC<CardDetailModalProps> = ({
  card,
  onClose,
  onUpdate,
  onDelete,
  onOpenSource,
}) => {
  const [title, setTitle] = useState(card.title);
  const [content, setContent] = useState(card.content);
  const [note, setNote] = useState(card.note);
  const [sourceUrl, setSourceUrl] = useState(card.sourceUrl || card.linkUrl);
  const [color, setColor] = useState<CardColor>(card.color);
  const [used, setUsed] = useState(card.used);
  const [copied, setCopied] = useState(false);

  const handleCopyBody = async () => {
    const text = content || card.linkUrl || title || '';
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const imageSrc = getCardImageSrc(card);
  const jumpUrl = card.fragmentUrl && sourceUrl === card.sourceUrl ? card.fragmentUrl : sourceUrl;

  const handleSave = () => {
    const trimmedSrc = sourceUrl.trim();
    const patch: Partial<MaterialCard> = {
      title: title.trim(),
      content,
      note: note.trim(),
      color,
      used,
    };
    if (card.type === 'link') {
      patch.linkUrl = trimmedSrc;
      patch.sourceUrl = trimmedSrc;
      patch.fragmentUrl = trimmedSrc;
    } else {
      patch.sourceUrl = trimmedSrc;
      if (trimmedSrc !== card.sourceUrl) {
        patch.fragmentUrl = trimmedSrc;
      }
    }
    onUpdate(card.id, patch);
    onClose();
  };

  return (
    <div
      onClick={onClose}
      className="absolute inset-0 z-40 bg-black/20 backdrop-blur-[1.5px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92%] bg-white rounded-2xl shadow-2xl border border-border flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between bg-[#FCFCFA]">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium px-2 py-0.5 rounded bg-paper border border-border text-muted">
              {CARD_TYPE_LABELS[card.type]}
            </span>
            <div className="flex items-center gap-1.5">
              {CARD_COLOR_ORDER.map((ck) => (
                <button
                  key={ck}
                  onClick={() => setColor(ck)}
                  title={CARD_COLORS[ck].label}
                  className={`w-5 h-5 rounded-full flex items-center justify-center transition hover:scale-110 ${
                    color === ck ? 'ring-2 ring-accent ring-offset-1' : ''
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: CARD_COLORS[ck].dot }} />
                </button>
              ))}
            </div>
            <button
              onClick={() => setUsed((v) => !v)}
              className={`ml-1 inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border font-medium transition ${
                used
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-white border-border text-muted hover:text-ink'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              {used ? '已写进文案' : '标记已用'}
            </button>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-paper flex items-center justify-center text-muted hover:text-ink"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {card.type === 'image' && imageSrc && (
            <div className="rounded-xl overflow-hidden bg-paper border border-border flex items-center justify-center">
              <img src={imageSrc} alt={title || '素材图片'} className="max-h-[380px] object-contain" />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-muted mb-1">一句话标题 / 摘要（可选）</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：核心观点 / 关键数据 / 反常识案例…"
              className="select-text w-full px-3 py-2 rounded-lg border border-border bg-paper/50 focus:bg-white focus:border-accent outline-none text-sm"
            />
          </div>

          {card.type !== 'image' && (
            <div>
              <label className="block text-xs font-medium text-muted mb-1">
                {card.type === 'link' ? '链接说明 / 备注' : '正文内容'}
              </label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={7}
                className="select-text w-full px-3 py-2 rounded-lg border border-border bg-paper/50 focus:bg-white focus:border-accent outline-none text-sm leading-relaxed resize-y"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-muted mb-1">我的观察 / 批注</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="这条素材准备怎么用？能串起哪条脉络？"
              className="select-text w-full px-3 py-2 rounded-lg border border-amber-200/80 bg-amber-50/40 focus:bg-white focus:border-amber-400 outline-none text-sm leading-relaxed resize-y"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-muted">来源网页链接</label>
              {jumpUrl && (
                <button
                  onClick={() => onOpenSource(jumpUrl)}
                  className="inline-flex items-center gap-1 text-xs text-accent hover:text-indigo-800 font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  在 Edge 中跳回原文
                  {card.fragmentUrl?.includes(':~:text=') ? '（自动高亮）' : ''}
                </button>
              )}
            </div>
            <input
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg border border-border bg-paper/50 focus:bg-white focus:border-accent outline-none text-xs font-mono"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border bg-[#FCFCFA] flex items-center justify-between">
          <button
            onClick={() => {
              onDelete(card.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 text-xs text-rose-600 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            删除卡片
          </button>

          <div className="flex items-center gap-2">
            {card.type !== 'image' && (content || card.linkUrl || title) && (
              <button
                onClick={handleCopyBody}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-indigo-50 text-accent hover:bg-indigo-100 border border-indigo-200/70 transition"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? '已复制' : '复制正文'}
              </button>
            )}
            <button
              onClick={onClose}
              className="text-xs px-3 py-1.5 rounded-lg border border-border bg-white hover:bg-paper text-muted"
            >
              取消
            </button>
            <button
              onClick={handleSave}
              className="text-xs font-medium px-4 py-1.5 rounded-lg bg-accent hover:bg-indigo-700 text-white shadow-sm transition"
            >
              保存修改
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
