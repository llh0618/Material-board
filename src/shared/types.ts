export type CardType = 'text' | 'image' | 'link' | 'note';

export type CardColor = 'default' | 'blue' | 'green' | 'amber' | 'purple' | 'rose';

export interface Position {
  x: number;
  y: number;
}

export interface PositionUpdate {
  id: string;
  kind: 'card' | 'group';
  position: Position;
}

export interface Size {
  width: number;
  height: number;
}

export interface MaterialCard {
  id: string;
  type: CardType;
  title: string;
  content: string;
  note: string;
  sourceUrl: string;
  sourceTitle: string;
  fragmentUrl: string;
  linkUrl: string;
  imageFile: string;
  imageRemoteUrl: string;
  color: CardColor;
  used: boolean;
  collapsed: boolean;
  position: Position;
  createdAt: number;
  updatedAt: number;
}

export interface GroupFrame {
  id: string;
  title: string;
  color: CardColor;
  position: Position;
  size: Size;
}

export interface BoardEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
}

export interface Board {
  id: string;
  name: string;
  cards: MaterialCard[];
  groups: GroupFrame[];
  edges: BoardEdge[];
  draftContent: string;
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  hotkey: string;
  hotkeyEnabled: boolean;
  autoMarkUsedOnInsert: boolean;
  ballPosition: Position | null;
  ballVisible: boolean;
}

export interface StoreSnapshot {
  boards: Board[];
  activeBoardId: string;
  settings: AppSettings;
}

export interface BrowserContext {
  ok: boolean;
  app: string;
  title: string;
  url: string;
  error?: string;
}

export interface DroppedFilePayload {
  name: string;
  type: string;
  dataUrl: string;
}

export interface DropPayload {
  plainText: string;
  html: string;
  uriList: string;
  url: string;
  files: DroppedFilePayload[];
}

export interface ToastPayload {
  boardName: string;
  cardType: CardType;
  preview: string;
  error?: string;
}

export const CARD_COLORS: Record<
  CardColor,
  { label: string; dot: string; bg: string; border: string; groupBg: string; groupBorder: string }
> = {
  default: {
    label: '默认',
    dot: '#9CA3AF',
    bg: '#FFFFFF',
    border: '#E7E5DF',
    groupBg: 'rgba(110, 108, 102, 0.05)',
    groupBorder: 'rgba(110, 108, 102, 0.30)',
  },
  blue: {
    label: '观点',
    dot: '#3B82F6',
    bg: '#F4F8FF',
    border: '#BFDBFE',
    groupBg: 'rgba(59, 130, 246, 0.06)',
    groupBorder: 'rgba(59, 130, 246, 0.35)',
  },
  green: {
    label: '数据',
    dot: '#10B981',
    bg: '#F2FBF7',
    border: '#A7F3D0',
    groupBg: 'rgba(16, 185, 129, 0.06)',
    groupBorder: 'rgba(16, 185, 129, 0.35)',
  },
  amber: {
    label: '案例',
    dot: '#F59E0B',
    bg: '#FFFBF0',
    border: '#FDE68A',
    groupBg: 'rgba(245, 158, 11, 0.07)',
    groupBorder: 'rgba(245, 158, 11, 0.38)',
  },
  purple: {
    label: '金句',
    dot: '#8B5CF6',
    bg: '#F8F5FF',
    border: '#DDD6FE',
    groupBg: 'rgba(139, 92, 246, 0.06)',
    groupBorder: 'rgba(139, 92, 246, 0.35)',
  },
  rose: {
    label: '待核实',
    dot: '#F43F5E',
    bg: '#FFF5F6',
    border: '#FECDD3',
    groupBg: 'rgba(244, 63, 94, 0.06)',
    groupBorder: 'rgba(244, 63, 94, 0.35)',
  },
};

export const CARD_COLOR_ORDER: CardColor[] = ['default', 'blue', 'green', 'amber', 'purple', 'rose'];

export const CARD_TYPE_LABELS: Record<CardType, string> = {
  text: '摘录',
  image: '图片',
  link: '链接',
  note: '笔记',
};

export interface MaterialBoardAPI {
  getSnapshot: () => Promise<StoreSnapshot>;
  createBoard: (name?: string) => Promise<StoreSnapshot>;
  renameBoard: (boardId: string, name: string) => Promise<StoreSnapshot>;
  deleteBoard: (boardId: string) => Promise<StoreSnapshot>;
  setActiveBoard: (boardId: string) => Promise<StoreSnapshot>;

  addCard: (boardId: string, partial: Partial<MaterialCard>) => Promise<StoreSnapshot>;
  updateCard: (boardId: string, cardId: string, patch: Partial<MaterialCard>) => Promise<StoreSnapshot>;
  deleteCard: (boardId: string, cardId: string) => Promise<StoreSnapshot>;
  autoTidyBoard: (boardId: string) => Promise<StoreSnapshot>;

  addGroup: (boardId: string, partial?: Partial<GroupFrame>) => Promise<StoreSnapshot>;
  updateGroup: (boardId: string, groupId: string, patch: Partial<GroupFrame>) => Promise<StoreSnapshot>;
  deleteGroup: (boardId: string, groupId: string) => Promise<StoreSnapshot>;

  addEdge: (boardId: string, edge: Omit<BoardEdge, 'id'> & { id?: string }) => Promise<StoreSnapshot>;
  updateEdge: (boardId: string, edgeId: string, patch: Partial<BoardEdge>) => Promise<StoreSnapshot>;
  deleteEdge: (boardId: string, edgeId: string) => Promise<StoreSnapshot>;

  batchUpdatePositions: (boardId: string, updates: PositionUpdate[]) => Promise<StoreSnapshot>;
  batchDeleteItems: (boardId: string, cardIds: string[], groupIds: string[]) => Promise<StoreSnapshot>;
  batchMarkUsed: (boardId: string, cardIds: string[], used: boolean) => Promise<StoreSnapshot>;

  saveDraft: (boardId: string, content: string) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<StoreSnapshot>;

  openExternal: (url: string) => Promise<boolean>;
  exportMarkdown: (boardName: string, content: string) => Promise<{ ok: boolean; filePath?: string }>;
  openDataDir: () => Promise<void>;
  showMainWindow: () => Promise<void>;
  toggleBall: (visible: boolean) => Promise<StoreSnapshot>;

  // Floating ball IPC
  ballGetState: () => Promise<{ activeBoardName: string; ballVisible: boolean }>;
  ballDragEnter: () => Promise<void>;
  ballDrop: (payload: DropPayload) => Promise<{ ok: boolean; boardName?: string; cardType?: CardType; error?: string }>;
  ballStartDrag: () => void;
  ballContextMenu: () => void;

  // Events
  onStoreChanged: (cb: (snapshot: StoreSnapshot) => void) => () => void;
  onActiveBoardChanged: (cb: (boardName: string) => void) => () => void;
  onBallFlashSuccess: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    materialBoard: MaterialBoardAPI;
  }
}
