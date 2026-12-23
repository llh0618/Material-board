import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppSettings,
  BoardEdge,
  DropPayload,
  GroupFrame,
  MaterialCard,
  PositionUpdate,
  StoreSnapshot,
  MaterialBoardAPI,
} from '../src/shared/types';

const api: MaterialBoardAPI = {
  getSnapshot: () => ipcRenderer.invoke('store:get'),
  createBoard: (name?: string) => ipcRenderer.invoke('board:create', name),
  renameBoard: (boardId: string, name: string) => ipcRenderer.invoke('board:rename', boardId, name),
  deleteBoard: (boardId: string) => ipcRenderer.invoke('board:delete', boardId),
  setActiveBoard: (boardId: string) => ipcRenderer.invoke('board:set-active', boardId),

  addCard: (boardId: string, partial: Partial<MaterialCard>) =>
    ipcRenderer.invoke('card:add', boardId, partial),
  updateCard: (boardId: string, cardId: string, patch: Partial<MaterialCard>) =>
    ipcRenderer.invoke('card:update', boardId, cardId, patch),
  deleteCard: (boardId: string, cardId: string) =>
    ipcRenderer.invoke('card:delete', boardId, cardId),
  autoTidyBoard: (boardId: string) => ipcRenderer.invoke('board:auto-tidy', boardId),

  addGroup: (boardId: string, partial?: Partial<GroupFrame>) =>
    ipcRenderer.invoke('group:add', boardId, partial),
  updateGroup: (boardId: string, groupId: string, patch: Partial<GroupFrame>) =>
    ipcRenderer.invoke('group:update', boardId, groupId, patch),
  deleteGroup: (boardId: string, groupId: string) =>
    ipcRenderer.invoke('group:delete', boardId, groupId),

  addEdge: (boardId: string, edge: Omit<BoardEdge, 'id'> & { id?: string }) =>
    ipcRenderer.invoke('edge:add', boardId, edge),
  updateEdge: (boardId: string, edgeId: string, patch: Partial<BoardEdge>) =>
    ipcRenderer.invoke('edge:update', boardId, edgeId, patch),
  deleteEdge: (boardId: string, edgeId: string) =>
    ipcRenderer.invoke('edge:delete', boardId, edgeId),

  batchUpdatePositions: (boardId: string, updates: PositionUpdate[]) =>
    ipcRenderer.invoke('board:batch-update-positions', boardId, updates),
  batchDeleteItems: (boardId: string, cardIds: string[], groupIds: string[]) =>
    ipcRenderer.invoke('board:batch-delete', boardId, cardIds, groupIds),
  batchMarkUsed: (boardId: string, cardIds: string[], used: boolean) =>
    ipcRenderer.invoke('board:batch-mark-used', boardId, cardIds, used),

  saveDraft: (boardId: string, content: string) => ipcRenderer.invoke('draft:save', boardId, content),
  updateSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke('settings:update', patch),

  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  exportMarkdown: (boardName: string, content: string) =>
    ipcRenderer.invoke('draft:export-md', boardName, content),
  openDataDir: () => ipcRenderer.invoke('app:open-data-dir'),
  showMainWindow: () => ipcRenderer.invoke('app:show-main'),
  toggleBall: (visible: boolean) => ipcRenderer.invoke('ball:toggle', visible),

  ballGetState: () => ipcRenderer.invoke('ball:get-state'),
  ballDragEnter: () => ipcRenderer.invoke('ball:drag-enter'),
  ballDrop: (payload: DropPayload) => ipcRenderer.invoke('ball:drop', payload),
  ballStartDrag: () => ipcRenderer.send('ball:start-drag'),
  ballContextMenu: () => ipcRenderer.send('ball:context-menu'),

  onStoreChanged: (cb: (snapshot: StoreSnapshot) => void) => {
    const listener = (_: Electron.IpcRendererEvent, snapshot: StoreSnapshot) => cb(snapshot);
    ipcRenderer.on('store:changed', listener);
    return () => ipcRenderer.removeListener('store:changed', listener);
  },
  onActiveBoardChanged: (cb: (boardName: string) => void) => {
    const listener = (_: Electron.IpcRendererEvent, boardName: string) => cb(boardName);
    ipcRenderer.on('ball:active-board', listener);
    return () => ipcRenderer.removeListener('ball:active-board', listener);
  },
  onBallFlashSuccess: (cb: () => void) => {
    const listener = () => cb();
    ipcRenderer.on('ball:flash-success', listener);
    return () => ipcRenderer.removeListener('ball:flash-success', listener);
  },
};

contextBridge.exposeInMainWorld('materialBoard', api);
