import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AppSettings,
  Board,
  BoardEdge,
  GroupFrame,
  MaterialCard,
  Position,
  PositionUpdate,
  StoreSnapshot,
} from '../src/shared/types';

export const CARD_WIDTH = 304;
export const COL_GAP = 36;
export const ROW_GAP = 28;
export const ORIGIN_X = 64;
export const ORIGIN_Y = 72;
export const COLUMN_COUNT = 3;

export function estimateCardHeight(card: Pick<MaterialCard, 'type' | 'content' | 'title' | 'note' | 'collapsed' | 'sourceUrl' | 'linkUrl'>): number {
  let h = 52; // header bar + padding
  if (card.title) h += 28;
  if (card.type === 'image') {
    h += 196;
  } else if (card.type === 'link') {
    h += 84;
  } else {
    const len = (card.content || '').length;
    const lines = Math.max(1, (card.content || '').split('\n').length);
    const estLines = Math.min(card.collapsed ? 4 : 14, Math.max(lines, Math.ceil(len / 20)));
    h += Math.max(52, estLines * 22 + 12);
    if (card.collapsed && (len > 140 || lines > 5)) {
      h += 24;
    }
  }
  if (card.note) h += 36;
  if (card.sourceUrl || card.linkUrl) h += 34;
  return h;
}

function boxesOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  const pad = 16;
  return ax < bx + bw + pad && ax + aw + pad > bx && ay < by + bh + pad && ay + ah + pad > by;
}

export function findNextCardPosition(existingCards: MaterialCard[], estHeight = 168): Position {
  if (existingCards.length === 0) {
    return { x: ORIGIN_X, y: ORIGIN_Y };
  }

  const colHeights = new Array<number>(COLUMN_COUNT).fill(ORIGIN_Y);
  const existingBoxes = existingCards.map((c) => ({
    x: c.position.x,
    y: c.position.y,
    w: CARD_WIDTH,
    h: estimateCardHeight(c),
  }));

  // First try picking the lowest slot in the 3-column flow grid
  for (let row = 0; row < 200; row++) {
    for (let col = 0; col < COLUMN_COUNT; col++) {
      const cx = ORIGIN_X + col * (CARD_WIDTH + COL_GAP);
      const cy = colHeights[col];
      const hit = existingBoxes.find((b) => boxesOverlap(cx, cy, CARD_WIDTH, estHeight, b.x, b.y, b.w, b.h));
      if (!hit) {
        return { x: cx, y: cy };
      }
      colHeights[col] = Math.max(colHeights[col], hit.y + hit.h + ROW_GAP);
    }
  }

  // Fallback below everything
  const maxY = Math.max(...existingBoxes.map((b) => b.y + b.h), ORIGIN_Y);
  return { x: ORIGIN_X, y: maxY + ROW_GAP };
}

export function createStarterBoard(): Board {
  const now = Date.now();
  return {
    id: `board_${now}_${crypto.randomBytes(3).toString('hex')}`,
    name: '默认选题',
    cards: [],
    groups: [],
    edges: [],
    draftContent: '',
    createdAt: now,
    updatedAt: now,
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  hotkey: 'Alt+S',
  hotkeyEnabled: true,
  autoMarkUsedOnInsert: true,
  ballPosition: null,
  ballVisible: true,
};

export class MaterialBoardStore {
  public readonly dataDir: string;
  public readonly assetsDir: string;
  private readonly dataFile: string;
  private state: StoreSnapshot;

  constructor(baseDataDir: string) {
    this.dataDir = baseDataDir;
    this.assetsDir = path.join(baseDataDir, 'assets');
    this.dataFile = path.join(baseDataDir, 'data.json');
    fs.mkdirSync(this.assetsDir, { recursive: true });
    this.state = this.load();
  }

  private load(): StoreSnapshot {
    try {
      if (fs.existsSync(this.dataFile)) {
        const raw = fs.readFileSync(this.dataFile, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
        if (Array.isArray(parsed.boards) && parsed.boards.length > 0) {
          const activeExists = parsed.boards.some((b) => b.id === parsed.activeBoardId);
          return {
            boards: parsed.boards.map((b) => ({
              ...b,
              cards: Array.isArray(b.cards) ? b.cards : [],
              groups: Array.isArray(b.groups) ? b.groups : [],
              edges: Array.isArray(b.edges) ? b.edges : [],
              draftContent: typeof b.draftContent === 'string' ? b.draftContent : '',
            })),
            activeBoardId: activeExists ? (parsed.activeBoardId as string) : parsed.boards[0].id,
            settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
          };
        }
      }
    } catch {
      // Fall through to seed
    }

    const starter = createStarterBoard();
    const initial: StoreSnapshot = {
      boards: [starter],
      activeBoardId: starter.id,
      settings: { ...DEFAULT_SETTINGS },
    };
    this.writeAtomic(initial);
    return initial;
  }

  private writeAtomic(data: StoreSnapshot): void {
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmp = `${this.dataFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, this.dataFile);
  }

  private persist(): void {
    this.writeAtomic(this.state);
  }

  getSnapshot(): StoreSnapshot {
    return this.state;
  }

  getActiveBoard(): Board {
    const found = this.state.boards.find((b) => b.id === this.state.activeBoardId);
    if (found) return found;
    return this.state.boards[0];
  }

  private findBoard(boardId: string): Board | undefined {
    return this.state.boards.find((b) => b.id === boardId);
  }

  getNextCardPosition(boardId?: string, estHeight = 168): Position {
    const board = boardId ? this.findBoard(boardId) : this.getActiveBoard();
    return findNextCardPosition(board ? board.cards : [], estHeight);
  }

  createBoard(name?: string): StoreSnapshot {
    const now = Date.now();
    const trimmed = (name || '').trim() || `新选题 ${this.state.boards.length + 1}`;
    const board: Board = {
      id: `board_${now}_${crypto.randomBytes(3).toString('hex')}`,
      name: trimmed,
      cards: [],
      groups: [],
      edges: [],
      draftContent: '',
      createdAt: now,
      updatedAt: now,
    };
    this.state.boards.push(board);
    this.state.activeBoardId = board.id;
    this.persist();
    return this.state;
  }

  renameBoard(boardId: string, name: string): StoreSnapshot {
    const board = this.findBoard(boardId);
    const trimmed = name.trim();
    if (board && trimmed) {
      board.name = trimmed;
      board.updatedAt = Date.now();
      this.persist();
    }
    return this.state;
  }

  deleteBoard(boardId: string): StoreSnapshot {
    if (this.state.boards.length <= 1) return this.state;
    this.state.boards = this.state.boards.filter((b) => b.id !== boardId);
    if (!this.state.boards.some((b) => b.id === this.state.activeBoardId)) {
      this.state.activeBoardId = this.state.boards[0].id;
    }
    this.persist();
    return this.state;
  }

  setActiveBoard(boardId: string): StoreSnapshot {
    if (this.state.boards.some((b) => b.id === boardId)) {
      this.state.activeBoardId = boardId;
      this.persist();
    }
    return this.state;
  }

  addCard(boardId: string, partial: Partial<MaterialCard>): StoreSnapshot {
    const board = this.findBoard(boardId) || this.getActiveBoard();
    const now = Date.now();
    const position = partial.position || findNextCardPosition(board.cards, estimateCardHeight({
      type: partial.type || 'note',
      content: partial.content || '',
      title: partial.title || '',
      note: partial.note || '',
      collapsed: partial.collapsed ?? false,
      sourceUrl: partial.sourceUrl || '',
      linkUrl: partial.linkUrl || '',
    }));

    const card: MaterialCard = {
      id: partial.id || `card_${now}_${crypto.randomBytes(4).toString('hex')}`,
      type: partial.type || 'note',
      title: partial.title || '',
      content: partial.content || '',
      note: partial.note || '',
      sourceUrl: partial.sourceUrl || '',
      sourceTitle: partial.sourceTitle || '',
      fragmentUrl: partial.fragmentUrl || partial.sourceUrl || '',
      linkUrl: partial.linkUrl || '',
      imageFile: partial.imageFile || '',
      imageRemoteUrl: partial.imageRemoteUrl || '',
      color: partial.color || 'default',
      used: partial.used ?? false,
      collapsed: partial.collapsed ?? false,
      position,
      createdAt: partial.createdAt || now,
      updatedAt: now,
    };

    board.cards.push(card);
    board.updatedAt = now;
    this.persist();
    return this.state;
  }

  updateCard(boardId: string, cardId: string, patch: Partial<MaterialCard>): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    const card = board.cards.find((c) => c.id === cardId);
    if (!card) return this.state;

    Object.assign(card, patch, { id: card.id, updatedAt: Date.now() });
    board.updatedAt = Date.now();
    this.persist();
    return this.state;
  }

  deleteCard(boardId: string, cardId: string): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    board.cards = board.cards.filter((c) => c.id !== cardId);
    board.edges = board.edges.filter((e) => e.source !== cardId && e.target !== cardId);
    board.updatedAt = Date.now();
    this.persist();
    return this.state;
  }

  autoTidyBoard(boardId: string): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    const colHeights = new Array<number>(COLUMN_COUNT).fill(ORIGIN_Y);
    const sorted = [...board.cards].sort((a, b) => a.createdAt - b.createdAt);

    for (const card of sorted) {
      let bestCol = 0;
      for (let i = 1; i < COLUMN_COUNT; i++) {
        if (colHeights[i] < colHeights[bestCol]) bestCol = i;
      }
      card.position = {
        x: ORIGIN_X + bestCol * (CARD_WIDTH + COL_GAP),
        y: colHeights[bestCol],
      };
      colHeights[bestCol] += estimateCardHeight(card) + ROW_GAP;
    }

    board.updatedAt = Date.now();
    this.persist();
    return this.state;
  }

  addGroup(boardId: string, partial?: Partial<GroupFrame>): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    const now = Date.now();
    const offset = board.groups.length * 36;
    const group: GroupFrame = {
      id: `group_${now}_${crypto.randomBytes(3).toString('hex')}`,
      title: partial?.title || '分组主题',
      color: partial?.color || 'blue',
      position: partial?.position || { x: ORIGIN_X + offset, y: ORIGIN_Y + offset },
      size: partial?.size || { width: 420, height: 300 },
    };
    board.groups.push(group);
    board.updatedAt = now;
    this.persist();
    return this.state;
  }

  updateGroup(boardId: string, groupId: string, patch: Partial<GroupFrame>): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    const group = board.groups.find((g) => g.id === groupId);
    if (!group) return this.state;
    Object.assign(group, patch, { id: group.id });
    board.updatedAt = Date.now();
    this.persist();
    return this.state;
  }

  deleteGroup(boardId: string, groupId: string): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    board.groups = board.groups.filter((g) => g.id !== groupId);
    board.updatedAt = Date.now();
    this.persist();
    return this.state;
  }

  addEdge(boardId: string, edgeInput: Omit<BoardEdge, 'id'> & { id?: string }): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    const exists = board.edges.some(
      (e) =>
        e.source === edgeInput.source &&
        e.target === edgeInput.target &&
        e.sourceHandle === edgeInput.sourceHandle &&
        e.targetHandle === edgeInput.targetHandle
    );
    if (exists) return this.state;
    const edge: BoardEdge = {
      id: edgeInput.id || `edge_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      source: edgeInput.source,
      target: edgeInput.target,
      sourceHandle: edgeInput.sourceHandle,
      targetHandle: edgeInput.targetHandle,
      label: edgeInput.label || '',
    };
    board.edges.push(edge);
    board.updatedAt = Date.now();
    this.persist();
    return this.state;
  }

  updateEdge(boardId: string, edgeId: string, patch: Partial<BoardEdge>): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    const edge = board.edges.find((e) => e.id === edgeId);
    if (!edge) return this.state;
    Object.assign(edge, patch, { id: edge.id });
    board.updatedAt = Date.now();
    this.persist();
    return this.state;
  }

  deleteEdge(boardId: string, edgeId: string): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    board.edges = board.edges.filter((e) => e.id !== edgeId);
    board.updatedAt = Date.now();
    this.persist();
    return this.state;
  }

  batchUpdatePositions(boardId: string, updates: PositionUpdate[]): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board || updates.length === 0) return this.state;
    const now = Date.now();
    const cardMap = new Map(board.cards.map((c) => [c.id, c]));
    const groupMap = new Map(board.groups.map((g) => [g.id, g]));
    let changed = false;

    for (const u of updates) {
      if (u.kind === 'card') {
        const card = cardMap.get(u.id);
        if (card) {
          card.position = { x: Math.round(u.position.x), y: Math.round(u.position.y) };
          card.updatedAt = now;
          changed = true;
        }
      } else {
        const group = groupMap.get(u.id);
        if (group) {
          group.position = { x: Math.round(u.position.x), y: Math.round(u.position.y) };
          changed = true;
        }
      }
    }

    if (changed) {
      board.updatedAt = now;
      this.persist();
    }
    return this.state;
  }

  batchDeleteItems(boardId: string, cardIds: string[], groupIds: string[]): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board) return this.state;
    const cardSet = new Set(cardIds);
    const groupSet = new Set(groupIds);
    if (cardSet.size === 0 && groupSet.size === 0) return this.state;

    board.cards = board.cards.filter((c) => !cardSet.has(c.id));
    board.edges = board.edges.filter((e) => !cardSet.has(e.source) && !cardSet.has(e.target));
    board.groups = board.groups.filter((g) => !groupSet.has(g.id));
    board.updatedAt = Date.now();
    this.persist();
    return this.state;
  }

  batchMarkUsed(boardId: string, cardIds: string[], used: boolean): StoreSnapshot {
    const board = this.findBoard(boardId);
    if (!board || cardIds.length === 0) return this.state;
    const cardSet = new Set(cardIds);
    const now = Date.now();
    let changed = false;
    for (const card of board.cards) {
      if (cardSet.has(card.id) && card.used !== used) {
        card.used = used;
        card.updatedAt = now;
        changed = true;
      }
    }
    if (changed) {
      board.updatedAt = now;
      this.persist();
    }
    return this.state;
  }

  saveDraft(boardId: string, content: string): void {
    const board = this.findBoard(boardId);
    if (!board) return;
    board.draftContent = content;
    board.updatedAt = Date.now();
    this.persist();
  }

  updateSettings(patch: Partial<AppSettings>): StoreSnapshot {
    this.state.settings = { ...this.state.settings, ...patch };
    this.persist();
    return this.state;
  }
}
