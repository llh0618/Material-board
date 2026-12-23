import React, { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { Markdown } from 'tiptap-markdown';
import {
  Bold,
  Check,
  Code,
  Copy,
  Download,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Minus,
  Quote,
  X,
} from 'lucide-react';

interface WritingPaneProps {
  boardId: string;
  boardName: string;
  content: string;
  width: number;
  onChangeContent: (next: string) => void;
  onExportMarkdown: () => void;
  onClose: () => void;
  onStartResize: (e: React.MouseEvent) => void;
}

function getMarkdownFromEditor(editor: ReturnType<typeof useEditor>): string {
  if (!editor) return '';
  const storage = editor.storage as unknown as { markdown?: { getMarkdown: () => string } };
  if (storage?.markdown?.getMarkdown) {
    return storage.markdown.getMarkdown();
  }
  return editor.getText();
}

export const WritingPane: React.FC<WritingPaneProps> = ({
  boardId,
  boardName,
  content,
  width,
  onChangeContent,
  onExportMarkdown,
  onClose,
  onStartResize,
}) => {
  const [copied, setCopied] = useState(false);
  const [charCount, setCharCount] = useState(() => (content || '').replace(/\s+/g, '').length);
  const loadedBoardIdRef = useRef<string | null>(null);
  const onChangeRef = useRef(onChangeContent);
  onChangeRef.current = onChangeContent;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Placeholder.configure({
        placeholder: '像 Typora 一样直接写…\n\n支持即时排版：输入 # + 空格变标题，- + 空格变列表，> + 空格变引用，**文字** 变加粗',
      }),
      Markdown.configure({
        html: false,
        tightLists: true,
        transformPastedText: true,
        transformCopiedText: false,
      }),
    ],
    content: content || '',
    editorProps: {
      attributes: {
        class: 'tiptap select-text',
        spellcheck: 'false',
      },
    },
    onUpdate: ({ editor: ed }) => {
      const md = getMarkdownFromEditor(ed);
      setCharCount(ed.getText().replace(/\s+/g, '').length);
      onChangeRef.current(md);
    },
  });

  // Sync content when switching boards (avoid overwriting user typing on same board)
  useEffect(() => {
    if (!editor) return;
    if (loadedBoardIdRef.current === boardId) return;
    loadedBoardIdRef.current = boardId;
    editor.commands.setContent(content || '', { emitUpdate: false });
    setCharCount(editor.getText().replace(/\s+/g, '').length);
  }, [boardId, content, editor]);

  const handleCopyPlain = async () => {
    const plain = editor ? editor.getText().trim() : content.trim();
    if (!plain) return;
    await navigator.clipboard.writeText(plain);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const toolbarBtn = (
    active: boolean,
    onClick: () => void,
    title: string,
    icon: React.ReactNode
  ) => (
    <button
      type="button"
      onMouseDown={(e) => {
        e.preventDefault();
        onClick();
      }}
      title={title}
      className={`h-7 w-7 rounded-md flex items-center justify-center transition ${
        active
          ? 'bg-indigo-100 text-accent'
          : 'text-muted hover:text-ink hover:bg-black/[0.05]'
      }`}
    >
      {icon}
    </button>
  );

  return (
    <section
      style={{ width }}
      className="h-full shrink-0 bg-white border-l border-border flex flex-col relative z-20 shadow-[-4px_0_18px_rgba(24,24,20,0.04)]"
    >
      {/* Resizable seam handle */}
      <div
        onMouseDown={onStartResize}
        title="拖动调整写作区分屏宽度"
        className="w-1.5 h-full absolute -left-[3px] top-0 cursor-col-resize hover:bg-accent/35 active:bg-accent/50 transition z-30"
      />

      {/* Top header */}
      <div className="h-14 px-4 border-b border-border flex items-center justify-between gap-2 bg-[#FCFCFA] shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-ink">文案写作区</span>
            <span className="text-[11px] text-muted bg-paper px-1.5 py-0.5 rounded border border-border/70">
              {charCount} 字
            </span>
          </div>
          <div className="text-[11px] text-muted truncate mt-0.5">《{boardName}》 · 即时渲染 Markdown</div>
        </div>

        <button
          onClick={onClose}
          className="w-7 h-7 rounded-lg hover:bg-paper flex items-center justify-center text-muted hover:text-ink shrink-0"
          title="收起写作区"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Slim minimalist formatting bar */}
      <div className="px-3 py-1.5 border-b border-border/70 bg-white flex items-center gap-0.5 flex-wrap shrink-0">
        {toolbarBtn(
          Boolean(editor?.isActive('heading', { level: 1 })),
          () => editor?.chain().focus().toggleHeading({ level: 1 }).run(),
          '一级标题（# + 空格）',
          <Heading1 className="w-3.5 h-3.5" />
        )}
        {toolbarBtn(
          Boolean(editor?.isActive('heading', { level: 2 })),
          () => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
          '二级标题（## + 空格）',
          <Heading2 className="w-3.5 h-3.5" />
        )}
        {toolbarBtn(
          Boolean(editor?.isActive('heading', { level: 3 })),
          () => editor?.chain().focus().toggleHeading({ level: 3 }).run(),
          '三级标题（### + 空格）',
          <Heading3 className="w-3.5 h-3.5" />
        )}
        <div className="w-px h-4 bg-border mx-1" />
        {toolbarBtn(
          Boolean(editor?.isActive('bold')),
          () => editor?.chain().focus().toggleBold().run(),
          '加粗（Ctrl+B 或 **文字**）',
          <Bold className="w-3.5 h-3.5" />
        )}
        {toolbarBtn(
          Boolean(editor?.isActive('italic')),
          () => editor?.chain().focus().toggleItalic().run(),
          '斜体（Ctrl+I 或 *文字*）',
          <Italic className="w-3.5 h-3.5" />
        )}
        <div className="w-px h-4 bg-border mx-1" />
        {toolbarBtn(
          Boolean(editor?.isActive('blockquote')),
          () => editor?.chain().focus().toggleBlockquote().run(),
          '引用（> + 空格）',
          <Quote className="w-3.5 h-3.5" />
        )}
        {toolbarBtn(
          Boolean(editor?.isActive('bulletList')),
          () => editor?.chain().focus().toggleBulletList().run(),
          '无序列表（- + 空格）',
          <List className="w-3.5 h-3.5" />
        )}
        {toolbarBtn(
          Boolean(editor?.isActive('orderedList')),
          () => editor?.chain().focus().toggleOrderedList().run(),
          '有序列表（1. + 空格）',
          <ListOrdered className="w-3.5 h-3.5" />
        )}
        <div className="w-px h-4 bg-border mx-1" />
        {toolbarBtn(
          Boolean(editor?.isActive('codeBlock')),
          () => editor?.chain().focus().toggleCodeBlock().run(),
          '代码块（``` + 回车）',
          <Code className="w-3.5 h-3.5" />
        )}
        {toolbarBtn(
          false,
          () => editor?.chain().focus().setHorizontalRule().run(),
          '分隔线（---）',
          <Minus className="w-3.5 h-3.5" />
        )}
      </div>

      {/* Live WYSIWYG Markdown editor */}
      <div
        className="flex-1 min-h-0 overflow-y-auto px-5 py-4 cursor-text bg-white"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            editor?.chain().focus('end').run();
          }
        }}
      >
        <EditorContent editor={editor} className="min-h-full" />
      </div>

      {/* Footer toolbar */}
      <div className="px-4 py-2.5 border-t border-border bg-[#FCFCFA] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] text-muted">实时自动保存</span>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleCopyPlain}
            disabled={charCount === 0}
            className="h-8 px-3 rounded-lg border border-border bg-white hover:bg-paper disabled:opacity-40 text-xs font-medium text-ink inline-flex items-center gap-1.5 transition"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? '已复制' : '复制纯文本'}
          </button>
          <button
            onClick={onExportMarkdown}
            disabled={charCount === 0}
            className="h-8 px-3 rounded-lg bg-accent hover:bg-indigo-700 disabled:opacity-40 text-xs font-medium text-white inline-flex items-center gap-1.5 shadow-sm transition"
          >
            <Download className="w-3.5 h-3.5" />
            导出 .md
          </button>
        </div>
      </div>
    </section>
  );
};
