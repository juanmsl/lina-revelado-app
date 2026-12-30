import { join } from 'node:path';

import { BrowserWindow, app, clipboard, ipcMain, nativeTheme, shell } from 'electron';

import {
  CHANNELS,
  type EditTarget,
  type EmailDraft,
  type InboxPatch,
  type NewCategory,
  type NewProject,
  type Progress,
  type SettingsInput,
  type GridZoom,
  type Theme,
  type WatermarkSettings,
} from '../shared/api';

import { movePhoto, reorderGallery, setCover } from './arrange';
import { discardChange, getChanges, undoDiscard } from './changes';
import { applyWatermark, checkCloudinary, planUsage } from './cloudinary';
import { createCategory, createProject } from './create';
import { deletePhoto, deletePhotos } from './deletion';
import {
  importPaths,
  importPhotos,
  readInbox,
  removeInboxItems,
  updateInboxItem,
  uploadFileFor,
  uploadInbox,
} from './inbox';
import { edit, loadLibrary } from './library';
import { setAppMenu } from './menu';
import { chooseFolder, emailQuote, revealQuotePdf, saveQuotePdf, whatsappQuote } from './proposal-pdf';
import { getVersions, publish, regenerate, regenerateAll } from './publish';
import {
  addPayment,
  createQuote,
  deletePayment,
  deleteQuote,
  duplicateQuote,
  getQuotes,
  getRates,
  reopenQuote,
  saveQuote,
  saveRates,
  setFollowUp,
  setQuoteAccepted,
} from './quotes';
import { startReminders } from './reminders';
import { checkSanity } from './sanity';
import { forgetCloudinary, saveSettings, setGridZoom, settingsView } from './settings';
import { connectEmail, disconnectEmail, saveStudioView, studioView } from './studio';
import { checkForUpdates, installUpdate, openRelease, setAutoUpdate, startUpdater, updateStatus } from './updater';
import { watermarkTileSvg } from './watermark';

import type { Quote, QuotePayment, Rates, StudioSettings } from '../shared/quotes';

/** The window's own background (Cuarto oscuro's or Cuarto claro's ink), so it never flashes the other one while loading. */
const background = () => (nativeTheme.shouldUseDarkColors ? '#0a0a0b' : '#f2efea');

let mainWindow: BrowserWindow | null = null;

const createWindow = () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    title: 'Revelado',
    backgroundColor: background(),
    // macOS: the traffic lights sit inside the app's own title bar (see TitleBar.tsx).
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 17 },
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  win.once('ready-to-show', () => win.show());
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null;
  });

  // Links never open inside the app: https ones go to the browser, anything else is ignored.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);

    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', event => event.preventDefault());

  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void win.loadFile(join(import.meta.dirname, '../renderer/index.html'));

  mainWindow = win;
};

const window = () => {
  if (!mainWindow) throw new Error('No hay una ventana abierta.');

  return mainWindow;
};

/** Progress of long tasks, pushed to the window (see `onProgress` in the preload). */
const send = (progress: Progress) => mainWindow?.webContents.send(CHANNELS.onProgress, progress);

/** Runs a task that reports its progress; if it fails, its line in the panel ends as an error instead of running forever. */
const tracked = async <T>(task: Progress['task'], run: () => Promise<T>): Promise<T> => {
  try {
    return await run();
  } catch (error) {
    send({ task, stage: 'error', message: (error as Error).message });
    throw error;
  }
};

const handle = <A extends Array<unknown>, R>(channel: string, fn: (...args: A) => Promise<R>) =>
  ipcMain.handle(channel, (_event, ...args) => fn(...(args as A)));

const registerIpc = () => {
  handle(CHANNELS.getSettings, settingsView);
  handle(CHANNELS.saveSettings, (input: SettingsInput) => saveSettings(input));
  handle(CHANNELS.forgetCloudinary, forgetCloudinary);
  handle(CHANNELS.checkCloudinary, checkCloudinary);
  handle(CHANNELS.checkSanity, checkSanity);
  handle(CHANNELS.getUsage, planUsage);
  handle(CHANNELS.createProject, (project: NewProject, photoIds: Array<string>) => createProject(project, photoIds));
  handle(CHANNELS.createCategory, (category: NewCategory) => createCategory(category));
  handle(CHANNELS.loadLibrary, loadLibrary);
  handle(CHANNELS.edit, (target: EditTarget) => edit(target));
  handle(CHANNELS.openExternal, async (url: string) => {
    if (url.startsWith('https://')) await shell.openExternal(url);
  });
  handle(CHANNELS.copyText, async (text: string) => clipboard.writeText(text));

  handle(CHANNELS.importPhotos, () => importPhotos(window()));
  handle(CHANNELS.importFiles, async (paths: Array<string>) =>
    importPaths(Array.isArray(paths) ? paths.filter(p => typeof p === 'string') : []),
  );
  handle(CHANNELS.getInbox, readInbox);
  handle(CHANNELS.updateInboxItem, (id: string, patch: InboxPatch) => updateInboxItem(id, patch));
  handle(CHANNELS.removeInboxItems, (ids: Array<string>) => removeInboxItems(ids));
  handle(CHANNELS.uploadInbox, (ids: Array<string>, projectId: string | null, newProject: NewProject | null) =>
    uploadInbox(ids, projectId, newProject, send),
  );
  handle(CHANNELS.uploadFileFor, (photoId: string, replace?: boolean) =>
    uploadFileFor(window(), photoId, replace === true, send),
  );
  handle(CHANNELS.deletePhoto, (photoId: string, newCovers: Record<string, string>) =>
    deletePhoto(photoId, newCovers && typeof newCovers === 'object' ? newCovers : {}, send),
  );
  handle(CHANNELS.deletePhotos, (photoIds: Array<string>, newCovers: Record<string, string>) =>
    deletePhotos(
      Array.isArray(photoIds) ? photoIds.filter(id => typeof id === 'string') : [],
      newCovers && typeof newCovers === 'object' ? newCovers : {},
      send,
    ),
  );

  handle(CHANNELS.movePhoto, (photoId: string, fromId: string | null, toId: string) =>
    movePhoto(photoId, fromId, toId),
  );
  handle(CHANNELS.setCover, (projectId: string, photoId: string) => setCover(projectId, photoId));
  handle(CHANNELS.reorderGallery, (projectId: string, photoIds: Array<string>) =>
    reorderGallery(projectId, Array.isArray(photoIds) ? photoIds.map(String) : []),
  );
  handle(CHANNELS.getVersions, (photoId: string) => getVersions(photoId));
  handle(CHANNELS.regenerate, (photoId: string) => regenerate(photoId));
  handle(CHANNELS.regenerateAll, () => tracked('regenerate', () => regenerateAll(send)));

  handle(CHANNELS.watermarkTile, async (settings: WatermarkSettings) => watermarkTileSvg(settings));
  handle(CHANNELS.applyWatermark, async (settings: WatermarkSettings) => {
    await tracked('watermark', () =>
      applyWatermark(settings, message => send({ task: 'watermark', stage: 'running', message })),
    );
    send({ task: 'watermark', stage: 'done', message: 'Marca de agua aplicada' });

    return settingsView();
  });

  handle(CHANNELS.publish, () => tracked('publish', () => publish(send)));
  handle(CHANNELS.getChanges, (fresh?: boolean) => getChanges(fresh === true));
  handle(CHANNELS.discardChange, (id: string) => discardChange(id));
  handle(CHANNELS.undoDiscard, (id: string) => undoDiscard(id));

  handle(CHANNELS.setTheme, async (theme: Theme) => {
    nativeTheme.themeSource = theme === 'light' ? 'light' : 'dark';
  });
  handle(CHANNELS.setGridZoom, (zoom: GridZoom) => setGridZoom(zoom));
  handle(CHANNELS.getQuotes, getQuotes);
  handle(CHANNELS.getRates, getRates);
  handle(CHANNELS.saveRates, (rates: Rates) => saveRates(rates));
  handle(CHANNELS.createQuote, (serviceId: string | null) => createQuote(serviceId));
  handle(CHANNELS.saveQuote, (quote: Quote) => saveQuote(quote));
  handle(CHANNELS.deleteQuote, (id: string) => deleteQuote(id));
  handle(CHANNELS.saveQuotePdf, (id: string) => saveQuotePdf(window(), id));
  handle(CHANNELS.revealQuotePdf, (id: string) => revealQuotePdf(id));
  handle(CHANNELS.setQuoteAccepted, (id: string, accepted: boolean) => setQuoteAccepted(id, accepted === true));
  handle(CHANNELS.reopenQuote, (id: string) => reopenQuote(id));
  handle(CHANNELS.duplicateQuote, (id: string) => duplicateQuote(id));
  handle(CHANNELS.addPayment, (id: string, payment: Omit<QuotePayment, 'id'>) => addPayment(id, payment));
  handle(CHANNELS.deletePayment, (id: string, paymentId: string) => deletePayment(id, paymentId));
  handle(CHANNELS.emailQuote, (id: string, draft: EmailDraft) => emailQuote(id, draft));
  handle(CHANNELS.whatsappQuote, (id: string) => whatsappQuote(id));
  handle(CHANNELS.setFollowUp, (id: string, on: boolean) => setFollowUp(id, on === true));
  handle(CHANNELS.getStudio, studioView);
  handle(CHANNELS.saveStudio, (studio: StudioSettings & { nextNumber?: number }) => saveStudioView(studio));
  handle(CHANNELS.chooseStudioFolder, () => chooseFolder(window()));
  handle(CHANNELS.connectEmail, (key: string) => connectEmail(key));
  handle(CHANNELS.disconnectEmail, disconnectEmail);

  handle(CHANNELS.getUpdateStatus, updateStatus);
  handle(CHANNELS.checkForUpdates, () => checkForUpdates(true));
  handle(CHANNELS.setAutoUpdate, (auto: boolean) => setAutoUpdate(auto === true));
  handle(CHANNELS.installUpdate, installUpdate);
  handle(CHANNELS.openRelease, openRelease);
};

void app.whenReady().then(() => {
  /*
   * The packaged app gets its icon from electron-builder (build/icon.png); in development the Dock would show
   * Electron's, so it is set by hand.
   */
  if (!app.isPackaged) app.dock?.setIcon(join(app.getAppPath(), 'build/icon.png'));

  /*
   * Theme: the macOS appearance at every start, followed live. "Cambiar tema" overrides it until the app closes;
   * Chromium updates `prefers-color-scheme`, which is all the CSS reads.
   */
  nativeTheme.themeSource = 'system';
  nativeTheme.on('updated', () => mainWindow?.setBackgroundColor(background()));

  registerIpc();
  setAppMenu(() => mainWindow);
  createWindow();
  startReminders(
    id => {
      const win = window();

      if (win.isMinimized()) win.restore();

      win.show();
      win.focus();
      win.webContents.send(CHANNELS.onOpenQuote, id);
    },
    () => mainWindow?.webContents.send(CHANNELS.onQuotesChanged, Date.now()),
  );
  void startUpdater(status => mainWindow?.webContents.send(CHANNELS.onUpdateStatus, status));
});

// Revelado has a single window: closing it quits the app, also on macOS (nothing stays in the Dock).
app.on('window-all-closed', () => app.quit());
