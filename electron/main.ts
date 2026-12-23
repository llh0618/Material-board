import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  net,
  protocol,
  screen,
  shell,
  Tray,
} from 'electron';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import type {
  AppSettings,
  BoardEdge,
  BrowserContext,
  DropPayload,
  GroupFrame,
  MaterialCard,
  PositionUpdate,
} from '../src/shared/types';
import {
  buildCardFromParsed,
  classifyDropPayload,
  isHttpUrl,
  parseCfHtmlSourceUrl,
  saveImageAsset,
} from './dropParser';
import { estimateCardHeight, MaterialBoardStore } from './store';
import { WinContextClient } from './winContext';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'materialboard-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

const BALL_SIZE = 112;
const BALL_TOP_CLIP = 34; // Sacrificial top strip clipped out by setShape() to hide Windows 10 Classic caption bar
const BALL_WIN_WIDTH = BALL_SIZE;
const BALL_WIN_HEIGHT = BALL_SIZE + BALL_TOP_CLIP; // 146
const ORB_VISUAL_SIZE = 56;
const ORB_INSET = (BALL_SIZE - ORB_VISUAL_SIZE) / 2; // 28px transparent margin on all 4 sides
const DEV_URL = process.env.MATERIAL_BOARD_DEV_URL || '';

let mainWin: BrowserWindow | null = null;
let ballWin: BrowserWindow | null = null;
let tray: Tray | null = null;
let store: MaterialBoardStore;
let winContext: WinContextClient;
let isQuitting = false;

let lastBrowserContext: BrowserContext | null = null;
let lastBrowserFetchAt = 0;
let ballDragging = false;

function writeErrorLog(scope: string, err: unknown): void {
  try {
    const dir = path.join(app.getPath('userData'), 'MaterialBoard');
    fs.mkdirSync(dir, { recursive: true });
    const logPath = path.join(dir, 'error.log');
    const detail = err instanceof Error ? err.stack || err.message : String(err);
    const entry = `[${new Date().toISOString()}] [${scope}] ${detail}\n`;
    fs.appendFileSync(logPath, entry, 'utf8');
  } catch {
    // ignore logging failure
  }
}

process.on('uncaughtException', (err) => {
  writeErrorLog('uncaughtException', err);
  if (app.isReady()) {
    try {
      dialog.showErrorBox('素材板启动异常', err.stack || err.message);
    } catch {
      // ignore dialog failure
    }
  }
});

process.on('unhandledRejection', (reason) => {
  writeErrorLog('unhandledRejection', reason);
  if (app.isReady()) {
    try {
      const msg = reason instanceof Error ? reason.stack || reason.message : String(reason);
      dialog.showErrorBox('素材板启动异常', msg);
    } catch {
      // ignore dialog failure
    }
  }
});

// Pointer drag state handled natively via Win32 SetWindowPos(SWP_NOSIZE)

function getPreloadPath(): string {
  return path.join(__dirname, 'preload.cjs');
}

function loadWindowPage(win: BrowserWindow, page: 'index.html' | 'ball.html'): void {
  if (DEV_URL) {
    void win.loadURL(`${DEV_URL.replace(/\/$/, '')}/${page}`);
  } else {
    void win.loadFile(path.join(__dirname, '..', 'dist', page));
  }
}

function getAppIconPath(): string {
  const candidates = [
    path.join(process.resourcesPath || '', 'build', 'icon.png'),
    path.join(__dirname, '..', 'build', 'icon.png'),
    path.join(process.cwd(), 'build', 'icon.png'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return '';
}

function createWindowIcon(): Electron.NativeImage {
  const iconPath = getAppIconPath();
  if (iconPath) {
    const img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) return img;
  }
  return createTrayIconFallback();
}

function createTrayIcon(): Electron.NativeImage {
  const iconPath = getAppIconPath();
  if (iconPath) {
    const img = nativeImage.createFromPath(iconPath);
    if (!img.isEmpty()) return img.resize({ width: 32, height: 32, quality: 'best' });
  }
  return createTrayIconFallback();
}

function createTrayIconFallback(): Electron.NativeImage {
  // Draw a crisp 32x32 indigo rounded-square icon with two stacked white card bars
  const size = 32;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      // Rounded rect SDF
      const cx = Math.abs(x - 15.5);
      const cy = Math.abs(y - 15.5);
      const r = 7;
      const dx = Math.max(cx - (13 - r), 0);
      const dy = Math.max(cy - (13 - r), 0);
      const dist = Math.sqrt(dx * dx + dy * dy);
      const inside = dist <= r + 0.5;
      if (!inside) {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
        continue;
      }

      // Soft indigo-violet gradient (#4F46E5 -> #7C3AED)
      const t = (x + y) / (size * 2);
      let rr = Math.round(79 + (124 - 79) * t);
      let gg = Math.round(70 + (58 - 70) * t);
      let bb = Math.round(229 + (237 - 229) * t);

      // Two clean card shapes inside
      const inBackCard = x >= 11 && x <= 23 && y >= 8 && y <= 17;
      const inFrontCard = x >= 8 && x <= 20 && y >= 13 && y <= 23;
      const inBorderFront = inFrontCard && (x === 8 || x === 20 || y === 13 || y === 23);

      if (inFrontCard) {
        rr = 255;
        gg = 255;
        bb = 255;
      } else if (inBackCard) {
        rr = Math.min(255, Math.round(rr * 0.45 + 255 * 0.55));
        gg = Math.min(255, Math.round(gg * 0.45 + 255 * 0.55));
        bb = Math.min(255, Math.round(bb * 0.45 + 255 * 0.55));
      }
      if (inBorderFront) {
        rr = 238;
        gg = 242;
        bb = 255;
      }

      // BGRA order for Electron Windows nativeImage.createFromBitmap
      buf[idx] = bb;
      buf[idx + 1] = gg;
      buf[idx + 2] = rr;
      buf[idx + 3] = 255;
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function broadcastStore(): void {
  const snapshot = store.getSnapshot();
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('store:changed', snapshot);
  }
  const activeBoard = store.getActiveBoard();
  if (ballWin && !ballWin.isDestroyed()) {
    ballWin.webContents.send('ball:active-board', activeBoard.name);
  }
  updateTrayMenu();
}

function applyBallClipShape(): void {
  if (ballWin && !ballWin.isDestroyed()) {
    ballWin.setShape([{ x: 0, y: BALL_TOP_CLIP, width: BALL_SIZE, height: BALL_SIZE }]);
  }
}

function getDefaultBallPosition(): { x: number; y: number } {
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  return {
    x: Math.round(wa.x + wa.width - ORB_VISUAL_SIZE - 16 - ORB_INSET),
    y: Math.round(wa.y + wa.height * 0.42 - ORB_INSET - BALL_TOP_CLIP),
  };
}

function clampBallPosition(x: number, y: number): { x: number; y: number } {
  const display = screen.getDisplayNearestPoint({
    x: x + BALL_WIN_WIDTH / 2,
    y: y + BALL_TOP_CLIP + BALL_SIZE / 2,
  });
  const wa = display.workArea;
  return {
    x: Math.max(wa.x - ORB_INSET + 4, Math.min(wa.x + wa.width - ORB_INSET - ORB_VISUAL_SIZE - 4, Math.round(x))),
    y: Math.max(
      wa.y - BALL_TOP_CLIP - ORB_INSET + 4,
      Math.min(wa.y + wa.height - BALL_TOP_CLIP - ORB_INSET - ORB_VISUAL_SIZE - 4, Math.round(y))
    ),
  };
}

function createMainWindow(): void {
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.show();
    mainWin.focus();
    return;
  }

  mainWin = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: '素材板',
    backgroundColor: '#F7F6F2',
    icon: createWindowIcon(),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  loadWindowPage(mainWin, 'index.html');

  mainWin.webContents.on('did-fail-load', (_e, errorCode, errorDescription, validatedURL) => {
    writeErrorLog('did-fail-load', `${errorCode} ${errorDescription} (${validatedURL})`);
    mainWin?.show();
  });

  mainWin.once('ready-to-show', () => {
    mainWin?.show();
  });

  mainWin.on('show', applyBallClipShape);
  mainWin.on('focus', applyBallClipShape);

  setTimeout(() => {
    if (mainWin && !mainWin.isDestroyed() && !mainWin.isVisible()) {
      mainWin.show();
    }
  }, 2500);

  mainWin.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWin?.hide();
    }
  });

  mainWin.on('closed', () => {
    mainWin = null;
  });

  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (isHttpUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

function createBallWindow(): void {
  if (ballWin && !ballWin.isDestroyed()) return;

  const saved = store.getSnapshot().settings.ballPosition;
  const pos = saved ? clampBallPosition(saved.x, saved.y) : getDefaultBallPosition();

  ballWin = new BrowserWindow({
    width: BALL_WIN_WIDTH,
    height: BALL_WIN_HEIGHT,
    minWidth: BALL_WIN_WIDTH,
    maxWidth: BALL_WIN_WIDTH,
    minHeight: BALL_WIN_HEIGHT,
    maxHeight: BALL_WIN_HEIGHT,
    x: pos.x,
    y: pos.y,
    title: '',
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: getPreloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  ballWin.setAlwaysOnTop(true, 'screen-saver');
  applyBallClipShape();
  loadWindowPage(ballWin, 'ball.html');

  ballWin.once('ready-to-show', () => {
    if (ballWin && !ballWin.isDestroyed() && store.getSnapshot().settings.ballVisible) {
      applyBallClipShape();
      ballWin.showInactive();
    }
  });

  setTimeout(() => {
    if (
      ballWin &&
      !ballWin.isDestroyed() &&
      !ballWin.isVisible() &&
      store.getSnapshot().settings.ballVisible
    ) {
      applyBallClipShape();
      ballWin.showInactive();
    }
  }, 2500);

  ballWin.on('closed', () => {
    ballWin = null;
  });
}

function flashBallSuccess(): void {
  if (ballWin && !ballWin.isDestroyed()) {
    ballWin.webContents.send('ball:flash-success');
  }
}

function updateTrayMenu(): void {
  if (!tray) return;
  const activeBoard = store.getActiveBoard();
  const settings = store.getSnapshot().settings;
  const menu = Menu.buildFromTemplate([
    { label: `素材板 · 当前投递《${activeBoard.name}》`, enabled: false },
    { type: 'separator' },
    { label: '打开主窗口', click: () => createMainWindow() },
    {
      label: settings.ballVisible ? '隐藏桌面悬浮球' : '显示桌面悬浮球',
      click: () => {
        const nextVisible = !store.getSnapshot().settings.ballVisible;
        store.updateSettings({ ballVisible: nextVisible });
        if (nextVisible) {
          if (!ballWin || ballWin.isDestroyed()) createBallWindow();
          else ballWin.showInactive();
        } else {
          ballWin?.hide();
        }
        broadcastStore();
      },
    },
    { label: '打开数据目录', click: () => shell.openPath(store.dataDir) },
    { type: 'separator' },
    {
      label: '退出素材板',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
  tray.setToolTip(`素材板 · 投递到《${activeBoard.name}》`);
}

function createTray(): void {
  if (tray) return;
  try {
    tray = new Tray(createTrayIcon());
    tray.on('double-click', () => createMainWindow());
    updateTrayMenu();
  } catch (err) {
    writeErrorLog('createTray', err);
    tray = null;
  }
}

function registerHotkey(): void {
  globalShortcut.unregisterAll();
  const settings = store.getSnapshot().settings;
  if (!settings.hotkeyEnabled || !settings.hotkey) return;

  try {
    globalShortcut.register(settings.hotkey, () => {
      void handleQuickCaptureHotkey();
    });
  } catch {
    // Invalid accelerator string - ignore safely
  }
}

async function handleQuickCaptureHotkey(): Promise<void> {
  try {
    const browserCtx = await winContext.getActiveBrowser(process.pid);
    await winContext.sendCtrlC();

    let cfSourceUrl: string | null = null;
    let htmlText = '';
    try {
      const cfBuf = clipboard.readBuffer('HTML Format');
      if (cfBuf && cfBuf.length > 0) {
        cfSourceUrl = parseCfHtmlSourceUrl(cfBuf);
        htmlText = cfBuf.toString('utf8');
      }
    } catch {
      // ignore clipboard buffer errors
    }

    const plainText = clipboard.readText() || '';
    const clipImg = clipboard.readImage();
    const files =
      !clipImg.isEmpty() && !plainText.trim()
        ? [{ name: 'clipboard.png', type: 'image/png', dataUrl: clipImg.toDataURL() }]
        : [];

    const payload: DropPayload = {
      plainText,
      html: htmlText || clipboard.readHTML() || '',
      uriList: '',
      url: '',
      files,
    };

    const parsed = classifyDropPayload(payload, browserCtx, cfSourceUrl);
    if (!parsed) {
      return;
    }

    const savedImg =
      parsed.type === 'image'
        ? await saveImageAsset(store.assetsDir, parsed)
        : { imageFile: '', imageRemoteUrl: '' };

    const activeBoard = store.getActiveBoard();
    const pos = store.getNextCardPosition(
      activeBoard.id,
      estimateCardHeight({
        type: parsed.type,
        content: parsed.content,
        title: parsed.title,
        note: '',
        collapsed: parsed.content.length > 140,
        sourceUrl: parsed.sourceUrl,
        linkUrl: parsed.linkUrl,
      })
    );
    const card = buildCardFromParsed(parsed, savedImg.imageFile, pos);
    if (savedImg.imageRemoteUrl) card.imageRemoteUrl = savedImg.imageRemoteUrl;

    store.addCard(activeBoard.id, card);
    broadcastStore();
    flashBallSuccess();
  } catch (err) {
    writeErrorLog('hotkey', err);
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('store:get', () => store.getSnapshot());

  ipcMain.handle('board:create', (_e, name?: string) => {
    const snap = store.createBoard(name);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('board:rename', (_e, boardId: string, name: string) => {
    const snap = store.renameBoard(boardId, name);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('board:delete', (_e, boardId: string) => {
    const snap = store.deleteBoard(boardId);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('board:set-active', (_e, boardId: string) => {
    const snap = store.setActiveBoard(boardId);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('card:add', (_e, boardId: string, partial: Partial<MaterialCard>) => {
    const snap = store.addCard(boardId, partial);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('card:update', (_e, boardId: string, cardId: string, patch: Partial<MaterialCard>) => {
    const snap = store.updateCard(boardId, cardId, patch);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('card:delete', (_e, boardId: string, cardId: string) => {
    const snap = store.deleteCard(boardId, cardId);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('board:auto-tidy', (_e, boardId: string) => {
    const snap = store.autoTidyBoard(boardId);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('group:add', (_e, boardId: string, partial?: Partial<GroupFrame>) => {
    const snap = store.addGroup(boardId, partial);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('group:update', (_e, boardId: string, groupId: string, patch: Partial<GroupFrame>) => {
    const snap = store.updateGroup(boardId, groupId, patch);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('group:delete', (_e, boardId: string, groupId: string) => {
    const snap = store.deleteGroup(boardId, groupId);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('edge:add', (_e, boardId: string, edge: Omit<BoardEdge, 'id'> & { id?: string }) => {
    const snap = store.addEdge(boardId, edge);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('edge:update', (_e, boardId: string, edgeId: string, patch: Partial<BoardEdge>) => {
    const snap = store.updateEdge(boardId, edgeId, patch);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('edge:delete', (_e, boardId: string, edgeId: string) => {
    const snap = store.deleteEdge(boardId, edgeId);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('board:batch-update-positions', (_e, boardId: string, updates: PositionUpdate[]) => {
    const snap = store.batchUpdatePositions(boardId, updates);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('board:batch-delete', (_e, boardId: string, cardIds: string[], groupIds: string[]) => {
    const snap = store.batchDeleteItems(boardId, cardIds, groupIds);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('board:batch-mark-used', (_e, boardId: string, cardIds: string[], used: boolean) => {
    const snap = store.batchMarkUsed(boardId, cardIds, used);
    broadcastStore();
    return snap;
  });

  ipcMain.handle('draft:save', (_e, boardId: string, content: string) => {
    store.saveDraft(boardId, content);
  });

  ipcMain.handle('settings:update', (_e, patch: Partial<AppSettings>) => {
    const snap = store.updateSettings(patch);
    registerHotkey();
    broadcastStore();
    return snap;
  });

  ipcMain.handle('ball:toggle', (_e, visible: boolean) => {
    const snap = store.updateSettings({ ballVisible: visible });
    if (visible) {
      if (!ballWin || ballWin.isDestroyed()) createBallWindow();
      else ballWin.showInactive();
    } else {
      ballWin?.hide();
    }
    broadcastStore();
    return snap;
  });

  ipcMain.handle('shell:open-external', async (_e, url: string) => {
    if (!url || !isHttpUrl(url)) return false;
    await shell.openExternal(url);
    return true;
  });

  ipcMain.handle('draft:export-md', async (_e, boardName: string, content: string) => {
    const safeName = (boardName || '文案').replace(/[\\/:*?"<>|]/g, '_');
    const win = mainWin && !mainWin.isDestroyed() ? mainWin : undefined;
    const result = win
      ? await dialog.showSaveDialog(win, {
          title: '导出 Markdown 文案',
          defaultPath: `${safeName}.md`,
          filters: [
            { name: 'Markdown 文件', extensions: ['md'] },
            { name: '文本文件', extensions: ['txt'] },
          ],
        })
      : await dialog.showSaveDialog({
          title: '导出 Markdown 文案',
          defaultPath: `${safeName}.md`,
          filters: [{ name: 'Markdown 文件', extensions: ['md'] }],
        });

    if (result.canceled || !result.filePath) {
      return { ok: false };
    }
    fs.writeFileSync(result.filePath, content, 'utf8');
    return { ok: true, filePath: result.filePath };
  });

  ipcMain.handle('app:open-data-dir', () => {
    return shell.openPath(store.dataDir);
  });

  ipcMain.handle('app:show-main', () => {
    createMainWindow();
  });

  // Floating ball IPC
  ipcMain.handle('ball:get-state', () => ({
    activeBoardName: store.getActiveBoard().name,
    ballVisible: store.getSnapshot().settings.ballVisible,
  }));

  ipcMain.handle('ball:drag-enter', async () => {
    const ctx = await winContext.getActiveBrowser(process.pid);
    if (ctx.ok && (ctx.url || ctx.title)) {
      lastBrowserContext = ctx;
      lastBrowserFetchAt = Date.now();
    }
  });

  ipcMain.handle('ball:drop', async (_e, payload: DropPayload) => {
    try {
      let browserCtx: BrowserContext | null =
        lastBrowserContext && Date.now() - lastBrowserFetchAt < 8000 ? lastBrowserContext : null;

      if (!browserCtx || !browserCtx.url) {
        const fresh = await winContext.getActiveBrowser(process.pid);
        if (fresh.ok && (fresh.url || fresh.title)) {
          browserCtx = fresh;
        }
      }

      const parsed = classifyDropPayload(payload, browserCtx);
      if (!parsed) {
        return { ok: false, error: '未识别到可收藏的内容' };
      }

      const savedImg =
        parsed.type === 'image'
          ? await saveImageAsset(store.assetsDir, parsed)
          : { imageFile: '', imageRemoteUrl: '' };

      const activeBoard = store.getActiveBoard();
      const pos = store.getNextCardPosition(
        activeBoard.id,
        estimateCardHeight({
          type: parsed.type,
          content: parsed.content,
          title: parsed.title,
          note: '',
          collapsed: parsed.content.length > 140,
          sourceUrl: parsed.sourceUrl,
          linkUrl: parsed.linkUrl,
        })
      );

      const card = buildCardFromParsed(parsed, savedImg.imageFile, pos);
      if (savedImg.imageRemoteUrl) card.imageRemoteUrl = savedImg.imageRemoteUrl;

      store.addCard(activeBoard.id, card);
      broadcastStore();

      return { ok: true, boardName: activeBoard.name, cardType: card.type };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '采集失败';
      writeErrorLog('ball:drop', err);
      return { ok: false, error: msg };
    }
  });

  ipcMain.on('ball:start-drag', () => {
    if (!ballWin || ballWin.isDestroyed() || ballDragging) return;
    ballDragging = true;
    const win = ballWin;
    void winContext
      .startNativeDrag(win.getNativeWindowHandle())
      .then((res) => {
        if (res.moved && !win.isDestroyed()) {
          const b = win.getBounds();
          store.updateSettings({ ballPosition: { x: Math.round(b.x), y: Math.round(b.y) } });
        }
      })
      .finally(() => {
        ballDragging = false;
      });
  });

  ipcMain.on('ball:context-menu', () => {
    if (!ballWin || ballWin.isDestroyed()) return;
    const activeBoard = store.getActiveBoard();
    const menu = Menu.buildFromTemplate([
      { label: `当前投递：${activeBoard.name}`, enabled: false },
      { type: 'separator' },
      { label: '打开素材板主窗口', click: () => createMainWindow() },
      {
        label: '隐藏悬浮球',
        click: () => {
          store.updateSettings({ ballVisible: false });
          ballWin?.hide();
          broadcastStore();
        },
      },
      { type: 'separator' },
      {
        label: '退出素材板',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    menu.popup({ window: ballWin });
  });
}

function registerAssetProtocol(): void {
  protocol.handle('materialboard-asset', async (request) => {
    try {
      const u = new URL(request.url);
      const rawName = decodeURIComponent((u.pathname || '').replace(/^\/+/, ''));
      const safeName = path.basename(rawName);
      if (!safeName || safeName === '.' || safeName === '..') {
        return new Response('Invalid asset name', { status: 400 });
      }
      const fullPath = path.join(store.assetsDir, safeName);
      if (!fs.existsSync(fullPath)) {
        return new Response('Asset not found', { status: 404 });
      }
      return await net.fetch(pathToFileURL(fullPath).toString());
    } catch {
      return new Response('Asset error', { status: 500 });
    }
  });
}

function migrateLegacyDataDir(userDataDir: string): string {
  const newDir = path.join(userDataDir, 'MaterialBoard');
  const legacyDir = path.join(userDataDir, 'sucaiban');
  try {
    const newDataFile = path.join(newDir, 'data.json');
    const legacyDataFile = path.join(legacyDir, 'data.json');
    if (!fs.existsSync(newDataFile) && fs.existsSync(legacyDataFile)) {
      fs.mkdirSync(newDir, { recursive: true });
      fs.copyFileSync(legacyDataFile, newDataFile);
      const legacyAssets = path.join(legacyDir, 'assets');
      const newAssets = path.join(newDir, 'assets');
      if (fs.existsSync(legacyAssets)) {
        fs.mkdirSync(newAssets, { recursive: true });
        for (const f of fs.readdirSync(legacyAssets)) {
          fs.copyFileSync(path.join(legacyAssets, f), path.join(newAssets, f));
        }
      }
    }
  } catch (err) {
    writeErrorLog('migrateLegacyDataDir', err);
  }
  return newDir;
}

// Single-instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    createMainWindow();
  });

  app.whenReady().then(() => {
    store = new MaterialBoardStore(migrateLegacyDataDir(app.getPath('userData')));
    winContext = new WinContextClient();
    winContext.warmup();

    registerAssetProtocol();
    registerIpcHandlers();
    createTray();
    createMainWindow();
    createBallWindow();
    registerHotkey();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    winContext?.dispose();
  });

  app.on('window-all-closed', () => {
    // Keep app running in tray unless quitting explicitly
    if (process.platform !== 'darwin' && isQuitting) {
      app.quit();
    }
  });
}
