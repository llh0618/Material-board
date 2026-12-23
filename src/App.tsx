import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BoardEdge, GroupFrame, MaterialCard, PositionUpdate, StoreSnapshot } from './shared/types';
import { CardDetailModal } from './components/CardDetailModal';
import { Sidebar } from './components/Sidebar';
import { Whiteboard } from './components/Whiteboard';
import { WritingPane } from './components/WritingPane';

export const App: React.FC = () => {
  const [snapshot, setSnapshot] = useState<StoreSnapshot | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [writingOpen, setWritingOpen] = useState(false);
  const [writingWidth, setWritingWidth] = useState(440);
  const [detailCardId, setDetailCardId] = useState<string | null>(null);

  const draftSaveTimerRef = useRef<number | null>(null);
  const pendingDraftRef = useRef<{ boardId: string; content: string } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const applyIncomingSnapshot = useCallback((incoming: StoreSnapshot) => {
    const pending = pendingDraftRef.current;
    if (!pending) {
      setSnapshot(incoming);
      return;
    }
    setSnapshot({
      ...incoming,
      boards: incoming.boards.map((b) =>
        b.id === pending.boardId ? { ...b, draftContent: pending.content } : b
      ),
    });
  }, []);

  useEffect(() => {
    void window.materialBoard.getSnapshot().then(applyIncomingSnapshot);
    const unsub = window.materialBoard.onStoreChanged(applyIncomingSnapshot);
    return () => unsub();
  }, [applyIncomingSnapshot]);

  const activeBoard = useMemo(() => {
    if (!snapshot) return null;
    return snapshot.boards.find((b) => b.id === snapshot.activeBoardId) || snapshot.boards[0] || null;
  }, [snapshot]);

  const detailCard = useMemo(() => {
    if (!activeBoard || !detailCardId) return null;
    return activeBoard.cards.find((c) => c.id === detailCardId) || null;
  }, [activeBoard, detailCardId]);

  const handleSelectBoard = useCallback(
    (boardId: string) => {
      setDetailCardId(null);
      void window.materialBoard.setActiveBoard(boardId).then(applyIncomingSnapshot);
    },
    [applyIncomingSnapshot]
  );

  const handleCreateBoard = useCallback(
    (name?: string) => {
      setDetailCardId(null);
      void window.materialBoard.createBoard(name).then(applyIncomingSnapshot);
    },
    [applyIncomingSnapshot]
  );

  const handleRenameBoard = useCallback(
    (boardId: string, name: string) => {
      void window.materialBoard.renameBoard(boardId, name).then(applyIncomingSnapshot);
    },
    [applyIncomingSnapshot]
  );

  const handleDeleteBoard = useCallback(
    (boardId: string) => {
      setDetailCardId(null);
      void window.materialBoard.deleteBoard(boardId).then(applyIncomingSnapshot);
    },
    [applyIncomingSnapshot]
  );

  const handleAddNoteCard = useCallback(() => {
    if (!activeBoard) return;
    void window.materialBoard
      .addCard(activeBoard.id, {
        type: 'note',
        title: '',
        content: '',
        color: 'amber',
      })
      .then((snap) => {
        applyIncomingSnapshot(snap);
        const board = snap.boards.find((b) => b.id === activeBoard.id);
        const latest = board?.cards[board.cards.length - 1];
        if (latest) setDetailCardId(latest.id);
      });
  }, [activeBoard, applyIncomingSnapshot]);

  const handleUpdateCard = useCallback(
    (cardId: string, patch: Partial<MaterialCard>) => {
      if (!activeBoard) return;
      void window.materialBoard.updateCard(activeBoard.id, cardId, patch).then(applyIncomingSnapshot);
    },
    [activeBoard, applyIncomingSnapshot]
  );

  const handleDeleteCard = useCallback(
    (cardId: string) => {
      if (!activeBoard) return;
      if (detailCardId === cardId) setDetailCardId(null);
      void window.materialBoard.deleteCard(activeBoard.id, cardId).then(applyIncomingSnapshot);
    },
    [activeBoard, detailCardId, applyIncomingSnapshot]
  );

  const handleAddGroup = useCallback(() => {
    if (!activeBoard) return;
    void window.materialBoard.addGroup(activeBoard.id).then(applyIncomingSnapshot);
  }, [activeBoard, applyIncomingSnapshot]);

  const handleUpdateGroup = useCallback(
    (groupId: string, patch: Partial<GroupFrame>) => {
      if (!activeBoard) return;
      void window.materialBoard.updateGroup(activeBoard.id, groupId, patch).then(applyIncomingSnapshot);
    },
    [activeBoard, applyIncomingSnapshot]
  );

  const handleDeleteGroup = useCallback(
    (groupId: string) => {
      if (!activeBoard) return;
      void window.materialBoard.deleteGroup(activeBoard.id, groupId).then(applyIncomingSnapshot);
    },
    [activeBoard, applyIncomingSnapshot]
  );

  const handleAddEdge = useCallback(
    (edge: Omit<BoardEdge, 'id'>) => {
      if (!activeBoard) return;
      void window.materialBoard.addEdge(activeBoard.id, edge).then(applyIncomingSnapshot);
    },
    [activeBoard, applyIncomingSnapshot]
  );

  const handleUpdateEdge = useCallback(
    (edgeId: string, patch: Partial<BoardEdge>) => {
      if (!activeBoard) return;
      void window.materialBoard.updateEdge(activeBoard.id, edgeId, patch).then(applyIncomingSnapshot);
    },
    [activeBoard, applyIncomingSnapshot]
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      if (!activeBoard) return;
      void window.materialBoard.deleteEdge(activeBoard.id, edgeId).then(applyIncomingSnapshot);
    },
    [activeBoard, applyIncomingSnapshot]
  );

  const handleBatchUpdatePositions = useCallback(
    (updates: PositionUpdate[]) => {
      if (!activeBoard || updates.length === 0) return;
      void window.materialBoard.batchUpdatePositions(activeBoard.id, updates).then(applyIncomingSnapshot);
    },
    [activeBoard, applyIncomingSnapshot]
  );

  const handleBatchDelete = useCallback(
    (cardIds: string[], groupIds: string[]) => {
      if (!activeBoard || (cardIds.length === 0 && groupIds.length === 0)) return;
      if (detailCardId && cardIds.includes(detailCardId)) setDetailCardId(null);
      void window.materialBoard.batchDeleteItems(activeBoard.id, cardIds, groupIds).then(applyIncomingSnapshot);
    },
    [activeBoard, detailCardId, applyIncomingSnapshot]
  );

  const handleBatchMarkUsed = useCallback(
    (cardIds: string[], used: boolean) => {
      if (!activeBoard || cardIds.length === 0) return;
      void window.materialBoard.batchMarkUsed(activeBoard.id, cardIds, used).then(applyIncomingSnapshot);
    },
    [activeBoard, applyIncomingSnapshot]
  );

  const handleAutoTidy = useCallback(() => {
    if (!activeBoard) return;
    void window.materialBoard.autoTidyBoard(activeBoard.id).then(applyIncomingSnapshot);
  }, [activeBoard, applyIncomingSnapshot]);

  const handleChangeDraft = useCallback(
    (next: string, immediate?: boolean) => {
      if (!activeBoard) return;
      const targetBoardId = activeBoard.id;
      pendingDraftRef.current = { boardId: targetBoardId, content: next };
      setSnapshot((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          boards: prev.boards.map((b) => (b.id === targetBoardId ? { ...b, draftContent: next } : b)),
        };
      });
      if (draftSaveTimerRef.current) {
        window.clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
      const flush = () => {
        void window.materialBoard.saveDraft(targetBoardId, next).then(() => {
          if (
            pendingDraftRef.current?.boardId === targetBoardId &&
            pendingDraftRef.current?.content === next
          ) {
            pendingDraftRef.current = null;
          }
        });
      };
      if (immediate) {
        flush();
      } else {
        draftSaveTimerRef.current = window.setTimeout(flush, 320);
      }
    },
    [activeBoard]
  );

  const handleStartResize = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = writingWidth;
      const maxWidth = Math.max(420, Math.floor((containerRef.current?.clientWidth || window.innerWidth) * 0.62));

      const onMove = (ev: MouseEvent) => {
        const delta = startX - ev.clientX;
        const next = Math.max(320, Math.min(maxWidth, startWidth + delta));
        setWritingWidth(next);
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [writingWidth]
  );

  if (!snapshot || !activeBoard) {
    return (
      <div className="h-screen w-screen bg-paper flex items-center justify-center text-sm text-muted">
        正在打开素材板…
      </div>
    );
  }

  return (
    <div ref={containerRef} className="h-screen w-screen overflow-hidden flex bg-paper">
      <Sidebar
        boards={snapshot.boards}
        activeBoardId={activeBoard.id}
        settings={snapshot.settings}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        onSelectBoard={handleSelectBoard}
        onCreateBoard={handleCreateBoard}
        onRenameBoard={handleRenameBoard}
        onDeleteBoard={handleDeleteBoard}
        onToggleBall={(visible) => void window.materialBoard.toggleBall(visible).then(applyIncomingSnapshot)}
        onToggleHotkey={(enabled) =>
          void window.materialBoard.updateSettings({ hotkeyEnabled: enabled }).then(applyIncomingSnapshot)
        }
        onOpenDataDir={() => void window.materialBoard.openDataDir()}
      />

      <Whiteboard
        board={activeBoard}
        writingOpen={writingOpen}
        onToggleWriting={() => setWritingOpen((v) => !v)}
        onRenameBoard={(name) => handleRenameBoard(activeBoard.id, name)}
        onAddNoteCard={handleAddNoteCard}
        onUpdateCard={handleUpdateCard}
        onDeleteCard={handleDeleteCard}
        onOpenDetail={(card) => setDetailCardId(card.id)}
        onOpenSource={(url) => void window.materialBoard.openExternal(url)}
        onAddGroup={handleAddGroup}
        onUpdateGroup={handleUpdateGroup}
        onDeleteGroup={handleDeleteGroup}
        onAddEdge={handleAddEdge}
        onUpdateEdge={handleUpdateEdge}
        onDeleteEdge={handleDeleteEdge}
        onBatchUpdatePositions={handleBatchUpdatePositions}
        onBatchDelete={handleBatchDelete}
        onBatchMarkUsed={handleBatchMarkUsed}
        onAutoTidy={handleAutoTidy}
      />

      {writingOpen && (
        <WritingPane
          boardId={activeBoard.id}
          boardName={activeBoard.name}
          content={activeBoard.draftContent}
          width={writingWidth}
          onChangeContent={handleChangeDraft}
          onExportMarkdown={() =>
            void window.materialBoard.exportMarkdown(activeBoard.name, activeBoard.draftContent)
          }
          onClose={() => setWritingOpen(false)}
          onStartResize={handleStartResize}
        />
      )}

      {detailCard && (
        <CardDetailModal
          card={detailCard}
          onClose={() => setDetailCardId(null)}
          onUpdate={handleUpdateCard}
          onDelete={handleDeleteCard}
          onOpenSource={(url) => void window.materialBoard.openExternal(url)}
        />
      )}
    </div>
  );
};

export default App;
