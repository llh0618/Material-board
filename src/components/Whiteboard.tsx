import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Connection,
  Controls,
  Edge,
  EdgeChange,
  MarkerType,
  MiniMap,
  Node,
  NodeChange,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  useReactFlow,
} from '@xyflow/react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  BoxSelect,
  Check,
  Hand,
  LayoutGrid,
  Maximize2,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Board, BoardEdge, GroupFrame, MaterialCard, PositionUpdate } from '../shared/types';
import { CardDetailModal } from './CardDetailModal';
import { GroupFrameNode } from './GroupFrameNode';
import { MaterialCardNode } from './MaterialCardNode';

interface WhiteboardProps {
  board: Board;
  writingOpen: boolean;
  detailCard: MaterialCard | null;
  onCloseDetail: () => void;
  onToggleWriting: () => void;
  onRenameBoard: (name: string) => void;
  onAddNoteCard: () => void;
  onUpdateCard: (cardId: string, patch: Partial<MaterialCard>) => void;
  onDeleteCard: (cardId: string) => void;
  onOpenDetail: (card: MaterialCard) => void;
  onOpenSource: (url: string) => void;
  onAddGroup: () => void;
  onUpdateGroup: (groupId: string, patch: Partial<GroupFrame>) => void;
  onDeleteGroup: (groupId: string) => void;
  onAddEdge: (edge: Omit<BoardEdge, 'id'>) => void;
  onUpdateEdge: (edgeId: string, patch: Partial<BoardEdge>) => void;
  onDeleteEdge: (edgeId: string) => void;
  onBatchUpdatePositions: (updates: PositionUpdate[]) => void;
  onBatchDelete: (cardIds: string[], groupIds: string[]) => void;
  onBatchMarkUsed: (cardIds: string[], used: boolean) => void;
  onAutoTidy: () => void;
}

const nodeTypes = {
  materialCard: MaterialCardNode,
  groupFrame: GroupFrameNode,
};

type FilterMode = 'all' | 'unused' | 'used';
type AlignType =
  | 'left'
  | 'centerX'
  | 'right'
  | 'top'
  | 'centerY'
  | 'bottom'
  | 'distributeX'
  | 'distributeY';

function getNodeBox(n: Node): { x: number; y: number; w: number; h: number } {
  const w =
    n.measured?.width ??
    (typeof n.width === 'number' ? n.width : n.type === 'groupFrame' ? 420 : 304);
  const h =
    n.measured?.height ??
    (typeof n.height === 'number' ? n.height : n.type === 'groupFrame' ? 300 : 160);
  return { x: n.position.x, y: n.position.y, w, h };
}

const WhiteboardInner: React.FC<WhiteboardProps> = ({
  board,
  writingOpen,
  detailCard,
  onCloseDetail,
  onToggleWriting,
  onRenameBoard,
  onAddNoteCard,
  onUpdateCard,
  onDeleteCard,
  onOpenDetail,
  onOpenSource,
  onAddGroup,
  onUpdateGroup,
  onDeleteGroup,
  onAddEdge,
  onUpdateEdge,
  onDeleteEdge,
  onBatchUpdatePositions,
  onBatchDelete,
  onBatchMarkUsed,
  onAutoTidy,
}) => {
  const { fitView } = useReactFlow();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [interactionMode, setInteractionMode] = useState<'select' | 'pan'>('select');
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(board.name);

  const unusedCount = useMemo(() => board.cards.filter((c) => !c.used).length, [board.cards]);
  const usedCount = board.cards.length - unusedCount;

  const visibleCards = useMemo(() => {
    if (filter === 'unused') return board.cards.filter((c) => !c.used);
    if (filter === 'used') return board.cards.filter((c) => c.used);
    return board.cards;
  }, [board.cards, filter]);

  const computedNodes: Node[] = useMemo(() => {
    const groupNodes: Node[] = board.groups.map((g) => ({
      id: g.id,
      type: 'groupFrame',
      position: g.position,
      width: g.size.width,
      height: g.size.height,
      style: { width: g.size.width, height: g.size.height },
      zIndex: -1,
      data: {
        group: g,
        onUpdate: onUpdateGroup,
        onDelete: onDeleteGroup,
      },
    }));

    const cardNodes: Node[] = visibleCards.map((c) => ({
      id: c.id,
      type: 'materialCard',
      position: c.position,
      zIndex: 1,
      data: {
        card: c,
        onUpdate: onUpdateCard,
        onDelete: onDeleteCard,
        onOpenDetail,
        onOpenSource,
      },
    }));

    return [...groupNodes, ...cardNodes];
  }, [
    board.groups,
    visibleCards,
    onUpdateGroup,
    onDeleteGroup,
    onUpdateCard,
    onDeleteCard,
    onOpenDetail,
    onOpenSource,
  ]);

  const computedEdges: Edge[] = useMemo(() => {
    const visibleIds = new Set(visibleCards.map((c) => c.id));
    return board.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.sourceHandle,
        targetHandle: e.targetHandle,
        label: e.label || undefined,
        type: 'smoothstep',
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
          color: '#8C8A83',
        },
        labelStyle: { fontSize: 11, fontWeight: 500, fill: '#37352F' },
        labelBgStyle: { fill: '#FFFFFF', fillOpacity: 0.92 },
        labelBgPadding: [6, 3] as [number, number],
        labelBgBorderRadius: 6,
      }));
  }, [board.edges, visibleCards]);

  const [rfNodes, setRfNodes] = useState<Node[]>(computedNodes);
  const [rfEdges, setRfEdges] = useState<Edge[]>(computedEdges);
  const draggingIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setRfNodes((prev) => {
      const prevMap = new Map(prev.map((n) => [n.id, n]));
      return computedNodes.map((n) => {
        const existing = prevMap.get(n.id);
        if (!existing) return n;
        return {
          ...n,
          selected: existing.selected,
          dragging: existing.dragging,
          position: draggingIdsRef.current.has(n.id) ? existing.position : n.position,
          measured: existing.measured,
        };
      });
    });
  }, [computedNodes]);

  useEffect(() => {
    setRfEdges((prev) => {
      const prevMap = new Map(prev.map((e) => [e.id, e]));
      return computedEdges.map((e) => {
        const existing = prevMap.get(e.id);
        return existing ? { ...e, selected: existing.selected } : e;
      });
    });
  }, [computedEdges]);

  const selectedNodes = useMemo(() => rfNodes.filter((n) => n.selected), [rfNodes]);
  const selectedCardIds = useMemo(
    () => selectedNodes.filter((n) => n.type === 'materialCard').map((n) => n.id),
    [selectedNodes]
  );
  const selectedGroupIds = useMemo(
    () => selectedNodes.filter((n) => n.type === 'groupFrame').map((n) => n.id),
    [selectedNodes]
  );
  const allSelectedCardsUsed = useMemo(() => {
    if (selectedCardIds.length === 0) return false;
    const cardSet = new Set(selectedCardIds);
    return board.cards.filter((c) => cardSet.has(c.id)).every((c) => c.used);
  }, [board.cards, selectedCardIds]);

  const handleNodesChange = useCallback((changes: NodeChange[]) => {
    setRfNodes((nds) => applyNodeChanges(changes, nds));
  }, []);

  const handleEdgesChange = useCallback((changes: EdgeChange[]) => {
    setRfEdges((eds) => applyEdgeChanges(changes, eds));
  }, []);

  const handleNodeDragStart = useCallback(
    (_: React.MouseEvent | MouseEvent | TouchEvent, node: Node, nodes?: Node[]) => {
      const dragged = nodes && nodes.length > 0 ? nodes : [node];
      draggingIdsRef.current = new Set(dragged.map((n) => n.id));
    },
    []
  );

  const handleNodeDragStop = useCallback(
    (_: React.MouseEvent | MouseEvent | TouchEvent, node: Node, nodes?: Node[]) => {
      const dragged = nodes && nodes.length > 0 ? nodes : [node];
      for (const d of dragged) {
        draggingIdsRef.current.delete(d.id);
      }
      const updates: PositionUpdate[] = dragged
        .filter((n) => n.type === 'materialCard' || n.type === 'groupFrame')
        .map((n) => ({
          id: n.id,
          kind: n.type === 'groupFrame' ? 'group' : 'card',
          position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
        }));
      if (updates.length > 0) {
        onBatchUpdatePositions(updates);
      }
    },
    [onBatchUpdatePositions]
  );

  const handleNodesDelete = useCallback(
    (deleted: Node[]) => {
      const cardIds = deleted.filter((n) => n.type === 'materialCard').map((n) => n.id);
      const groupIds = deleted.filter((n) => n.type === 'groupFrame').map((n) => n.id);
      if (cardIds.length > 0 || groupIds.length > 0) {
        onBatchDelete(cardIds, groupIds);
      }
    },
    [onBatchDelete]
  );

  const handleConnect = useCallback(
    (conn: Connection) => {
      if (!conn.source || !conn.target || conn.source === conn.target) return;
      onAddEdge({
        source: conn.source,
        target: conn.target,
        sourceHandle: conn.sourceHandle || undefined,
        targetHandle: conn.targetHandle || undefined,
      });
    },
    [onAddEdge]
  );

  const handleEdgesDelete = useCallback(
    (deleted: Edge[]) => {
      for (const e of deleted) {
        onDeleteEdge(e.id);
      }
    },
    [onDeleteEdge]
  );

  const handleEdgeDoubleClick = useCallback(
    (_: React.MouseEvent, edge: Edge) => {
      const next = window.prompt('输入连线说明（留空则清除标签）：', typeof edge.label === 'string' ? edge.label : '');
      if (next !== null) {
        onUpdateEdge(edge.id, { label: next.trim() });
      }
    },
    [onUpdateEdge]
  );

  const alignSelected = useCallback(
    (type: AlignType) => {
      if (selectedNodes.length < 2) return;
      const items = selectedNodes.map((n) => ({ node: n, ...getNodeBox(n) }));
      const nextPosMap = new Map<string, { x: number; y: number }>();

      if (type === 'left') {
        const minX = Math.min(...items.map((i) => i.x));
        for (const i of items) nextPosMap.set(i.node.id, { x: Math.round(minX), y: Math.round(i.y) });
      } else if (type === 'right') {
        const maxRight = Math.max(...items.map((i) => i.x + i.w));
        for (const i of items) nextPosMap.set(i.node.id, { x: Math.round(maxRight - i.w), y: Math.round(i.y) });
      } else if (type === 'centerX') {
        const minX = Math.min(...items.map((i) => i.x));
        const maxRight = Math.max(...items.map((i) => i.x + i.w));
        const midX = (minX + maxRight) / 2;
        for (const i of items) nextPosMap.set(i.node.id, { x: Math.round(midX - i.w / 2), y: Math.round(i.y) });
      } else if (type === 'top') {
        const minY = Math.min(...items.map((i) => i.y));
        for (const i of items) nextPosMap.set(i.node.id, { x: Math.round(i.x), y: Math.round(minY) });
      } else if (type === 'bottom') {
        const maxBottom = Math.max(...items.map((i) => i.y + i.h));
        for (const i of items) nextPosMap.set(i.node.id, { x: Math.round(i.x), y: Math.round(maxBottom - i.h) });
      } else if (type === 'centerY') {
        const minY = Math.min(...items.map((i) => i.y));
        const maxBottom = Math.max(...items.map((i) => i.y + i.h));
        const midY = (minY + maxBottom) / 2;
        for (const i of items) nextPosMap.set(i.node.id, { x: Math.round(i.x), y: Math.round(midY - i.h / 2) });
      } else if (type === 'distributeX' && items.length >= 3) {
        const sorted = [...items].sort((a, b) => a.x - b.x);
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const totalW = sorted.reduce((acc, i) => acc + i.w, 0);
        const span = last.x + last.w - first.x;
        const gap = span > totalW ? (span - totalW) / (sorted.length - 1) : 28;
        let curX = first.x;
        for (const i of sorted) {
          nextPosMap.set(i.node.id, { x: Math.round(curX), y: Math.round(i.y) });
          curX += i.w + gap;
        }
      } else if (type === 'distributeY' && items.length >= 3) {
        const sorted = [...items].sort((a, b) => a.y - b.y);
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const totalH = sorted.reduce((acc, i) => acc + i.h, 0);
        const span = last.y + last.h - first.y;
        const gap = span > totalH ? (span - totalH) / (sorted.length - 1) : 24;
        let curY = first.y;
        for (const i of sorted) {
          nextPosMap.set(i.node.id, { x: Math.round(i.x), y: Math.round(curY) });
          curY += i.h + gap;
        }
      }

      if (nextPosMap.size === 0) return;

      // Optimistic instant visual update
      setRfNodes((prev) =>
        prev.map((n) => {
          const pos = nextPosMap.get(n.id);
          return pos ? { ...n, position: pos } : n;
        })
      );

      const updates: PositionUpdate[] = [];
      for (const n of selectedNodes) {
        const pos = nextPosMap.get(n.id);
        if (pos && (n.type === 'materialCard' || n.type === 'groupFrame')) {
          updates.push({
            id: n.id,
            kind: n.type === 'groupFrame' ? 'group' : 'card',
            position: pos,
          });
        }
      }
      if (updates.length > 0) {
        onBatchUpdatePositions(updates);
      }
    },
    [selectedNodes, onBatchUpdatePositions]
  );

  const commitTitle = () => {
    setEditingTitle(false);
    if (titleDraft.trim() && titleDraft.trim() !== board.name) {
      onRenameBoard(titleDraft.trim());
    } else {
      setTitleDraft(board.name);
    }
  };

  return (
    <div className="flex-1 h-full min-w-0 flex flex-col relative bg-paper">
      {/* Top toolbar */}
      <header className="h-14 px-4 bg-white/95 backdrop-blur border-b border-border flex items-center justify-between gap-3 z-10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {editingTitle ? (
            <input
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') {
                  setTitleDraft(board.name);
                  setEditingTitle(false);
                }
              }}
              className="text-[15px] font-bold text-ink bg-paper border border-accent rounded-md px-2 py-0.5 outline-none"
            />
          ) : (
            <h1
              onDoubleClick={() => {
                setTitleDraft(board.name);
                setEditingTitle(true);
              }}
              className="text-[15px] font-bold text-ink truncate cursor-text"
              title="双击重命名当前白板"
            >
              {board.name}
            </h1>
          )}

          {/* Filter pills */}
          <div className="hidden sm:flex items-center bg-paper rounded-lg p-0.5 border border-border/70 ml-1 shrink-0">
            <button
              onClick={() => setFilter('all')}
              className={`px-2 py-0.5 rounded-md text-xs font-medium transition ${
                filter === 'all' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              全部 {board.cards.length}
            </button>
            <button
              onClick={() => setFilter('unused')}
              className={`px-2 py-0.5 rounded-md text-xs font-medium transition ${
                filter === 'unused' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              未用 {unusedCount}
            </button>
            <button
              onClick={() => setFilter('used')}
              className={`px-2 py-0.5 rounded-md text-xs font-medium transition ${
                filter === 'used' ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              已用 {usedCount}
            </button>
          </div>
        </div>

        {/* Center/Right Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Select / Pan mode toggle */}
          <div className="flex items-center bg-paper rounded-lg p-0.5 border border-border/70 mr-1">
            <button
              onClick={() => setInteractionMode('select')}
              className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1 transition ${
                interactionMode === 'select' ? 'bg-white text-accent shadow-sm' : 'text-muted hover:text-ink'
              }`}
              title="框选模式：左键拉框多选元素，右键或中键拖动画布"
            >
              <MousePointer2 className="w-3.5 h-3.5" />
              框选
            </button>
            <button
              onClick={() => setInteractionMode('pan')}
              className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1 transition ${
                interactionMode === 'pan' ? 'bg-white text-accent shadow-sm' : 'text-muted hover:text-ink'
              }`}
              title="抓手模式：左键自由拖动画布"
            >
              <Hand className="w-3.5 h-3.5" />
              抓手
            </button>
          </div>

          <button
            onClick={onAddNoteCard}
            className="h-8 px-2.5 rounded-lg border border-border bg-white hover:bg-paper text-xs font-medium text-ink inline-flex items-center gap-1 transition"
            title="新建手写观察/笔记卡片"
          >
            <Plus className="w-3.5 h-3.5" />
            卡片
          </button>
          <button
            onClick={onAddGroup}
            className="h-8 px-2.5 rounded-lg border border-border bg-white hover:bg-paper text-xs font-medium text-ink inline-flex items-center gap-1 transition"
            title="添加分组框，将相关卡片归类"
          >
            <BoxSelect className="w-3.5 h-3.5" />
            分组框
          </button>
          <button
            onClick={() => {
              onAutoTidy();
              setTimeout(() => fitView({ padding: 0.16, duration: 280 }), 80);
            }}
            className="h-8 px-2.5 rounded-lg border border-border bg-white hover:bg-paper text-xs font-medium text-ink inline-flex items-center gap-1 transition"
            title="将所有卡片整齐排列不重叠"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            整理
          </button>
          <button
            onClick={() => fitView({ padding: 0.18, duration: 260 })}
            className="h-8 w-8 rounded-lg border border-border bg-white hover:bg-paper text-muted hover:text-ink flex items-center justify-center transition"
            title="缩放适应全部卡片"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-5 bg-border mx-1" />

          <button
            onClick={onToggleWriting}
            className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition border ${
              writingOpen
                ? 'bg-accent text-white border-accent shadow-sm hover:bg-indigo-700'
                : 'bg-white text-ink border-border hover:bg-indigo-50 hover:text-accent hover:border-indigo-200'
            }`}
          >
            {writingOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
            写作分屏
          </button>
        </div>
      </header>

      {/* Infinite Canvas */}
      <div className="flex-1 min-h-0 relative">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onNodeDragStart={handleNodeDragStart}
          onNodeDragStop={handleNodeDragStop}
          onNodesDelete={handleNodesDelete}
          onConnect={handleConnect}
          onEdgesDelete={handleEdgesDelete}
          onEdgeDoubleClick={handleEdgeDoubleClick}
          selectionOnDrag={interactionMode === 'select'}
          selectionMode={SelectionMode.Partial}
          panOnDrag={interactionMode === 'pan' ? true : [1, 2]}
          multiSelectionKeyCode={['Shift', 'Control']}
          deleteKeyCode={['Delete', 'Backspace']}
          minZoom={0.2}
          maxZoom={2.2}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          proOptions={{ hideAttribution: true }}
          connectionLineStyle={{ stroke: '#4F46E5', strokeWidth: 2 }}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#D8D5CC" />
          <Controls showInteractive={false} />
          {board.cards.length > 0 && (
            <MiniMap
              pannable
              zoomable
              nodeColor={(n) => (n.type === 'groupFrame' ? '#E5E7EB' : '#A5B4FC')}
              maskColor="rgba(247, 246, 242, 0.72)"
            />
          )}
        </ReactFlow>

        {/* Floating multi-select alignment & batch action bar */}
        {selectedNodes.length >= 1 && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/95 backdrop-blur border border-border shadow-[0_8px_28px_rgba(24,24,20,0.14)]">
            <span className="text-xs font-semibold text-accent px-1.5 whitespace-nowrap">
              已选 {selectedNodes.length} 项
            </span>

            {selectedNodes.length >= 2 && (
              <>
                <div className="w-px h-5 bg-border mx-0.5" />
                <button
                  onClick={() => alignSelected('left')}
                  className="h-7 w-7 rounded-lg hover:bg-paper text-ink/80 hover:text-accent flex items-center justify-center transition"
                  title="左对齐"
                >
                  <AlignStartVertical className="w-4 h-4" />
                </button>
                <button
                  onClick={() => alignSelected('centerX')}
                  className="h-7 w-7 rounded-lg hover:bg-paper text-ink/80 hover:text-accent flex items-center justify-center transition"
                  title="水平居中对齐"
                >
                  <AlignCenterVertical className="w-4 h-4" />
                </button>
                <button
                  onClick={() => alignSelected('right')}
                  className="h-7 w-7 rounded-lg hover:bg-paper text-ink/80 hover:text-accent flex items-center justify-center transition"
                  title="右对齐"
                >
                  <AlignEndVertical className="w-4 h-4" />
                </button>

                <div className="w-px h-5 bg-border mx-0.5" />
                <button
                  onClick={() => alignSelected('top')}
                  className="h-7 w-7 rounded-lg hover:bg-paper text-ink/80 hover:text-accent flex items-center justify-center transition"
                  title="顶对齐"
                >
                  <AlignStartHorizontal className="w-4 h-4" />
                </button>
                <button
                  onClick={() => alignSelected('centerY')}
                  className="h-7 w-7 rounded-lg hover:bg-paper text-ink/80 hover:text-accent flex items-center justify-center transition"
                  title="垂直居中对齐"
                >
                  <AlignCenterHorizontal className="w-4 h-4" />
                </button>
                <button
                  onClick={() => alignSelected('bottom')}
                  className="h-7 w-7 rounded-lg hover:bg-paper text-ink/80 hover:text-accent flex items-center justify-center transition"
                  title="底对齐"
                >
                  <AlignEndHorizontal className="w-4 h-4" />
                </button>
              </>
            )}

            {selectedNodes.length >= 3 && (
              <>
                <div className="w-px h-5 bg-border mx-0.5" />
                <button
                  onClick={() => alignSelected('distributeX')}
                  className="h-7 w-7 rounded-lg hover:bg-paper text-ink/80 hover:text-accent flex items-center justify-center transition"
                  title="水平等距分布"
                >
                  <AlignHorizontalDistributeCenter className="w-4 h-4" />
                </button>
                <button
                  onClick={() => alignSelected('distributeY')}
                  className="h-7 w-7 rounded-lg hover:bg-paper text-ink/80 hover:text-accent flex items-center justify-center transition"
                  title="垂直等距分布"
                >
                  <AlignVerticalDistributeCenter className="w-4 h-4" />
                </button>
              </>
            )}

            {selectedCardIds.length > 0 && (
              <>
                <div className="w-px h-5 bg-border mx-0.5" />
                <button
                  onClick={() => onBatchMarkUsed(selectedCardIds, !allSelectedCardsUsed)}
                  className={`h-7 px-2 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition whitespace-nowrap ${
                    allSelectedCardsUsed
                      ? 'hover:bg-paper text-muted hover:text-ink'
                      : 'hover:bg-emerald-50 text-emerald-700'
                  }`}
                  title={allSelectedCardsUsed ? '恢复选中卡片为未用' : '标记选中卡片为已用'}
                >
                  <Check className="w-3.5 h-3.5" />
                  {allSelectedCardsUsed ? '标为未用' : '标为已用'}
                </button>
              </>
            )}

            <div className="w-px h-5 bg-border mx-0.5" />
            <button
              onClick={() => onBatchDelete(selectedCardIds, selectedGroupIds)}
              className="h-7 px-2 rounded-lg hover:bg-rose-50 text-rose-600 text-xs font-medium inline-flex items-center gap-1 transition whitespace-nowrap"
              title="删除选中的卡片和分组框（也可直接按 Delete 键）"
            >
              <Trash2 className="w-3.5 h-3.5" />
              删除
            </button>
          </div>
        )}

        {/* Empty state guide */}
        {board.cards.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-8">
            <div className="max-w-md bg-white/85 backdrop-blur-sm border border-border rounded-2xl p-6 text-center shadow-sm pointer-events-auto">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center mx-auto shadow-md mb-3">
                <Sparkles className="w-5 h-5" />
              </div>
              <h2 className="text-[16px] font-bold text-ink">开始向《{board.name}》收集素材</h2>
              <p className="text-[13px] text-muted mt-2 leading-relaxed">
                在 Edge 浏览器里选中文字、图片或链接，直接<strong>拖到桌面右侧悬浮球</strong>即可自动落入当前白板并保留原网页出处。
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
                <span className="px-2 py-1 rounded-md bg-paper border border-border">拖文字自动带原文高亮</span>
                <span className="px-2 py-1 rounded-md bg-paper border border-border">
                  快捷键 <kbd className="font-mono text-ink">Alt+S</kbd>
                </span>
              </div>
              <div className="mt-4">
                <button
                  onClick={onAddNoteCard}
                  className="h-8 px-3.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-accent text-xs font-medium inline-flex items-center gap-1.5 border border-indigo-200/70 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  先手动加一张卡片试试
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Card detail overlay scoped strictly inside whiteboard so sidebar & writing pane remain usable */}
      {detailCard && (
        <CardDetailModal
          card={detailCard}
          onClose={onCloseDetail}
          onUpdate={onUpdateCard}
          onDelete={onDeleteCard}
          onOpenSource={onOpenSource}
        />
      )}
    </div>
  );
};

export const Whiteboard: React.FC<WhiteboardProps> = (props) => (
  <ReactFlowProvider>
    <WhiteboardInner {...props} />
  </ReactFlowProvider>
);
