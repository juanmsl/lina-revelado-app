/**
 * What the window and the main process exchange. The window never sees a
 * secret: it only learns whether one is saved and gets finished results
 * (signed thumbnail URLs, check results, content).
 */

import type { Quote, QuotePayment, QuoteView, Rates, StudioSettings, StudioView } from './quotes';

/** Settings shown in Configuración. Secrets appear only as "saved or not" plus a masked hint. */
export type SettingsView = {
  cloudinary: {
    /** Whether a CLOUDINARY_URL is saved in the Keychain. */
    saved: boolean;
    /** Cloud name and the last digits of the API key, never the secret. */
    hint: string | null;
  };
  sanity: {
    projectId: string;
    dataset: string;
    /** Whether a Sanity token with Editor rights is saved in the Keychain. */
    tokenSaved: boolean;
  };
  publishing: {
    /** Whether the Vercel Deploy Hook URL is saved in the Keychain. */
    deployHookSaved: boolean;
    lastPublishedAt: string | null;
    /** Sanity documents changed since the last publication (the site does not show them yet). */
    unpublished: number;
  };
  /** The watermark last applied to Cloudinary (or the site's defaults). */
  watermark: WatermarkSettings;
  /** Whether secrets can be stored safely on this computer (macOS Keychain through Electron's safeStorage). */
  encryptionAvailable: boolean;
  /** Size of the photo cards in the grids (Figma "Zoom de cuadrícula"). */
  gridZoom: GridZoom;
};

/** The steps of "Zoom de cuadrícula": pequeño, medio (the default) and grande. */
export type GridZoom = 'small' | 'medium' | 'large';

export const GRID_ZOOMS: Array<GridZoom> = ['small', 'medium', 'large'];

/**
 * Width in px of a photo card at each step; its thumbnail keeps Figma's 162:190 proportion. The grid fits as many
 * columns as the window allows: at 1440 px (about 705 px of grid once the scrollbar is out, 16 px gaps) that is
 * 5, 4 and 3, as in Figma (which draws 130, 162 and 227 in 714 px; the ends are a little smaller to leave room for
 * the scrollbar).
 */
export const GRID_CARD_WIDTH: Record<GridZoom, number> = { small: 128, medium: 162, large: 224 };

/** The two parts of the app in the rail, plus the global Ajustes. */
export type AppPart = 'photos' | 'quotes' | 'settings';

/** What the app menu asks the window to do (its shortcuts: ⌘1, ⌘2, ⌘,, ⌘N and ⌘+ / ⌘−). */
/** What "Descargar PDF" answers: the quote after saving, where the file went and its size in bytes. */
export type SavedPdf = { quote: QuoteView; path: string; size: number };

/** A proposal's PDF printed for sending (08, WhatsApp). */
export type PreparedPdf = { path: string; size: number; fileName: string };

/** 08 · Enviar por correo as Lina leaves it. */
export type EmailDraft = { to: string; subject: string; message: string };

export type MenuCommand = AppPart | 'zoomIn' | 'zoomOut' | 'newQuote';

/** What Configuración sends to save. Empty secret fields keep the saved value. */
export type SettingsInput = {
  cloudinaryUrl?: string;
  sanityProjectId?: string;
  sanityDataset?: string;
  sanityToken?: string;
  deployHookUrl?: string;
};

/** The LN watermark tile: mark width and gap in px of the delivered image, angle in degrees, opacity in %. */
export type WatermarkSettings = { width: number; gap: number; angle: number; opacity: number };

export type Check = { label: string; ok: boolean; detail: string };

export type CheckResult = { ok: boolean; checks: Array<Check> };

/** Cloudinary's plan usage: credits this cycle (when the plan has a limit), files and derived versions stored. */
export type PlanUsage = { credits: { used: number; limit: number } | null; resources: number; derived: number };

/** A new project: it starts with these photos (Sanity photo IDs, the first is the cover) in its gallery. */
export type NewProject = { categoryId: string; title: string; subtitle: string; summary: string; facts: Array<Fact> };

export type NewCategory = { label: string; title: string; voice: string; intro?: string };

/** Degrees and minutes with their hemisphere (N/S, O/E), as stored in Sanity. */
export type Coordinate = { degrees: number; minutes: number; hemisphere: string };

/** Camera settings of a shot, as the site stores them: exposure like "1/250", aperture f/…, focal length in mm. */
export type Camera = { iso?: number; exposure?: string; aperture?: number; focalLength?: number };

/** What the EXIF of the original file says about the shot. Every field is optional. */
export type ShotData = { camera?: Camera; latitude?: Coordinate; longitude?: Coordinate; altitude?: string };

/** Changes to the shot data: only the values that changed, `null` to remove one. */
export type ShotPatch = { [K in keyof ShotData]?: ShotData[K] | null };

export type PhotoStatus = 'uploaded' | 'missing';

export type Photo = {
  /** Sanity document ID (photo-<key>). */
  _id: string;
  key: string;
  file: string;
  width: number;
  height: number;
  title: string;
  description: string;
  region?: string;
  latitude?: Coordinate;
  longitude?: Coordinate;
  altitude?: string;
  camera?: Camera;
  /**
   * The shot data as it came in the file, or as Sanity had it before its first edit. Missing on photos never edited
   * and uploaded before this existed: their current values are the original ones.
   */
  shotOriginal?: ShotData;
  watermark: boolean;
  provisional: boolean;
  /** Whether the original is in Cloudinary (lina/photos/<name>). */
  status: PhotoStatus;
  /** Whether its watermark choice changed after its versions were made (they need regenerating). */
  changed: boolean;
  /** Signed URLs for the grid and the inspector, or null when the photo is not in Cloudinary. */
  thumbUrl: string | null;
  previewUrl: string | null;
};

/** A service of a category: the Cotizador uses it, and linanieto.com shows it when `enabled`. `photoId` is a Sanity photo ID. */
export type CategoryService = {
  /** Its `_key` in Sanity: it never changes, so its template in Tarifas stays with it. */
  key: string;
  enabled: boolean;
  title: string;
  description: string;
  photoId: string | null;
};

export type Category = {
  _id: string;
  key: string;
  slug: string;
  label: string;
  title: string;
  voice: string;
  intro?: string;
  services: Array<CategoryService>;
  order: number;
};

/** A row of a project's "Ficha" on the site: "Tipo", "Paisaje y naturaleza". */
export type Fact = { label: string; value: string };

export type Project = {
  _id: string;
  slug: string;
  order: number;
  /** Category document ID. */
  categoryId: string;
  title: string;
  subtitle: string;
  summary: string;
  /** The project page's facts, in order, without "Fotos" (the site counts it). */
  facts: Array<Fact>;
  /** Photo keys: the cover first, then the gallery rows, without repeats (the order of the project page). */
  photoKeys: Array<string>;
  coverKey: string | null;
  /** The project page's gallery and the preview on its category page, row by row (photo keys). */
  gallery: Array<PhotoRow>;
  preview: Array<PhotoRow>;
  /** Photo of the "blue to color" block, if the project has one. */
  blueToColorKey: string | null;
};

/** A row of a project's gallery or preview: its Sanity `_key` and the keys of its photos, in order. */
export type PhotoRow = { _key: string; keys: Array<string> };

export type Library = {
  categories: Array<Category>;
  projects: Array<Project>;
  photos: Array<Photo>;
  /** When the library was read, and any part that could not be read (e.g. Cloudinary not configured). */
  loadedAt: string;
  warnings: Array<string>;
  /** Sanity documents changed since the last publication (the site does not show them yet). */
  unpublished: number;
};

/** Fields the window can change on each kind of document. */
export type PhotoPatch = Partial<Pick<Photo, 'title' | 'description' | 'region' | 'watermark' | 'provisional'>> &
  ShotPatch;
export type ProjectPatch = Partial<Pick<Project, 'title' | 'subtitle' | 'summary' | 'categoryId' | 'facts'>>;
export type CategoryPatch = Partial<Pick<Category, 'label' | 'title' | 'voice' | 'intro' | 'services'>>;

export type EditTarget =
  | { type: 'photo'; id: string; patch: PhotoPatch }
  | { type: 'project'; id: string; patch: ProjectPatch }
  | { type: 'category'; id: string; patch: CategoryPatch }
  /** Moves a service from category `id` to `toId`, saving its other changes too. */
  | { type: 'service'; id: string; toId: string; service: CategoryService };

/** Every size the site asks for, signed (the site's PhotoUrls in lina-nieto/build/photos-plugin.ts). */
export type PhotoUrls = Record<'page' | 'tiny' | 'small' | 'thumb' | 'large' | 'full' | 'view', string>;

/** A named version of a photo in Cloudinary. */
export type VersionInfo = {
  name: string;
  use: string;
  limit: string;
  watermark: boolean;
  /** Width × height it comes out at, from the original and the version's limit. */
  size: string;
  /** Weight of the generated file, or null when it does not exist (yet). */
  bytes: number | null;
  /** Whether this photo uses it (watermarked ladder and view, or only lina_page). */
  needed: boolean;
  generated: boolean;
  url: string | null;
};

export type PhotoVersions = {
  original: { publicId: string; size: string; bytes: number; uploadedAt: string; matchesSanity: boolean };
  versions: Array<VersionInfo>;
};

/** A photo imported into the app and not uploaded yet ("03 · Sin organizar"). */
export type InboxItem = {
  id: string;
  /** Name of the file the photo came from. */
  sourceName: string;
  /** Name it will have in Cloudinary (lina/photos/<file without extension>) and in Sanity. */
  file: string;
  key: string;
  width: number;
  height: number;
  bytes: number;
  /** Small JPEG as a data URL, for the grid. */
  thumb: string;
  title: string;
  description: string;
  region: string;
  watermark: boolean;
  /** Project chosen with "Solo asignar", used when it uploads (nothing is written to Sanity before that). */
  projectId?: string | null;
  /** Shot data read from the original file's EXIF on import (the web copy has none). */
  shot?: ShotData;
  /** Last upload error, if any. */
  error?: string;
};

export type InboxPatch = Partial<Pick<InboxItem, 'title' | 'description' | 'region' | 'watermark' | 'projectId'>> & {
  /** New file name without extension; it is turned into kebab-case and made unique. */
  name?: string;
};

export type ImportResult = { inbox: Array<InboxItem>; skipped: Array<string> };

/** A step of a long task, sent from the main process while it runs. */
export type Progress = {
  task: 'upload' | 'watermark' | 'publish' | 'regenerate' | 'delete';
  /** The inbox item or photo it refers to, when it is per photo. */
  id?: string;
  stage: 'running' | 'done' | 'error';
  message: string;
};

/**
 * After deleting photos: the library read again and the files Cloudinary could
 * not delete (their photos are already gone from Sanity), with the reason.
 */
export type DeleteResult = { library: Library; cloudinaryErrors: Array<{ file: string; message: string }> };

export type PublishResult = { signed: number; withoutFile: number; deployed: boolean; publishedAt: string };

/** 06 · Publicar: one Sanity document changed since the last publication. */
export type ChangeKind = 'edited' | 'order' | 'gallery' | 'new' | 'watermark' | 'deleted';

/** One changed field. `before: null` shows `after` alone (a summary, such as gallery moves). */
export type ChangeField = { label: string; before: string | null; after: string };

export type Change = {
  id: string;
  type: 'photo' | 'project' | 'category';
  kind: ChangeKind;
  title: string;
  /** The file (photos) or the route on the site (projects, categories). */
  detail: string;
  /** Photo whose thumbnail the row shows (the photo itself, or a project's cover). */
  photoId: string | null;
  fields: Array<ChangeField>;
  /**
   * yes: written back at once · regenerate: also regenerates the versions (ask first) · delete: a new photo, deleted
   * through 05 · with-photo: goes with the new photo it received · no: cannot be discarded (`note` says why).
   */
  discard: 'yes' | 'regenerate' | 'delete' | 'with-photo' | 'no';
  note?: string;
  undo?: boolean;
};

export type PublishReview = {
  changes: Array<Change>;
  /** IDs discarded while the dialog is open, which "Deshacer" can still put back. */
  discarded: Array<string>;
  lastPublishedAt: string | null;
  lastPublishDeployed: boolean | null;
};

export type DiscardResult = { library: Library; review: PublishReview };

/** Cuarto oscuro or Cuarto claro. */
export type Theme = 'dark' | 'light';

/** Where the app is with updates from the GitHub releases. */
export type UpdateState =
  | { stage: 'idle' }
  | { stage: 'checking' }
  /** No newer release (or none published yet). */
  | { stage: 'current'; checkedAt: string }
  /** A newer release the app cannot install by itself (`reason`): it can only open its page. */
  | { stage: 'available'; version: string; url: string; notes: string; reason: string }
  | { stage: 'downloading'; version: string; progress: number }
  /** Downloaded and checked: installs on "Reiniciar y actualizar" or when the app quits. */
  | { stage: 'ready'; version: string; url: string; notes: string }
  | { stage: 'error'; message: string; manual: boolean };

export type UpdateStatus = {
  currentVersion: string;
  /** Whether the app looks for updates by itself (at start and every few hours) and downloads them. */
  auto: boolean;
  state: UpdateState;
};

/** The API the preload exposes as `window.revelado`. */
export type ReveladoApi = {
  getSettings: () => Promise<SettingsView>;
  saveSettings: (input: SettingsInput) => Promise<SettingsView>;
  forgetCloudinary: () => Promise<SettingsView>;
  checkCloudinary: () => Promise<CheckResult>;
  checkSanity: () => Promise<CheckResult>;
  /** Cloudinary's plan usage, or null when Cloudinary is not configured. */
  getUsage: () => Promise<PlanUsage | null>;
  /** Creates a project with its cover and first gallery photos (Sanity photo IDs, the first is the cover). */
  createProject: (project: NewProject, photoIds: Array<string>) => Promise<Library>;
  /** Creates a category at the end of the list. */
  createCategory: (category: NewCategory) => Promise<Library>;
  loadLibrary: () => Promise<Library>;
  /** Saves the change in Sanity and returns the library read again. */
  edit: (target: EditTarget) => Promise<Library>;
  /** Opens an https link in the default browser (Cloudinary and Sanity consoles). */
  openExternal: (url: string) => Promise<void>;
  copyText: (text: string) => Promise<void>;

  /** Opens the file picker and prepares web copies of the chosen photos. */
  importPhotos: () => Promise<ImportResult>;
  /** Imports files dropped on the window (the preload turns them into paths). */
  importFiles: (files: Array<File>) => Promise<ImportResult>;
  getInbox: () => Promise<Array<InboxItem>>;
  updateInboxItem: (id: string, patch: InboxPatch) => Promise<Array<InboxItem>>;
  removeInboxItems: (ids: Array<string>) => Promise<Array<InboxItem>>;
  /** Uploads inbox photos to Cloudinary, creates them in Sanity and adds them to a project (or none). */
  uploadInbox: (
    ids: Array<string>,
    projectId: string | null,
    /** A project to create with the first photo that uploads as its cover (when `projectId` is null). */
    newProject?: NewProject | null,
  ) => Promise<{ inbox: Array<InboxItem>; library: Library }>;
  /**
   * Uploads a file for a photo that already exists in Sanity (first upload or replacement). A replacement also takes
   * the shot data of the new file, when it has any.
   */
  uploadFileFor: (photoId: string, replace?: boolean) => Promise<Library | null>;
  /**
   * Deletes a photo: takes it out of its projects (a project whose cover it is
   * gets the one in `newCovers`, project ID → photo ID), deletes it from Sanity
   * and then its original and versions from Cloudinary.
   */
  deletePhoto: (photoId: string, newCovers: Record<string, string>) => Promise<DeleteResult>;
  /** The same for several photos: one Sanity transaction for all of them, then Cloudinary file by file. */
  deletePhotos: (photoIds: Array<string>, newCovers: Record<string, string>) => Promise<DeleteResult>;
  /** Moves a photo to the end of another project's gallery (from no project when `fromId` is null). */
  movePhoto: (photoId: string, fromId: string | null, toId: string) => Promise<Library>;
  setCover: (projectId: string, photoId: string) => Promise<Library>;
  /** Saves a new order for a project's gallery (photo document IDs, same photos). */
  reorderGallery: (projectId: string, photoIds: Array<string>) => Promise<Library>;

  getVersions: (photoId: string) => Promise<PhotoVersions>;
  regenerate: (photoId: string) => Promise<PhotoVersions>;
  /** Regenerates the versions of every uploaded photo (after changing the watermark). */
  regenerateAll: () => Promise<Library>;

  /** SVG of the watermark tile for some settings, for the preview. */
  watermarkTile: (settings: WatermarkSettings) => Promise<string>;
  applyWatermark: (settings: WatermarkSettings) => Promise<SettingsView>;

  /** Signs every photo's URLs into Sanity and triggers the Vercel Deploy Hook. */
  publish: () => Promise<PublishResult>;
  /** The changes since the last publication; `fresh` when the dialog opens (earlier discards can no longer be undone). */
  getChanges: (fresh?: boolean) => Promise<PublishReview>;
  discardChange: (id: string) => Promise<DiscardResult>;
  undoDiscard: (id: string) => Promise<DiscardResult>;

  getUpdateStatus: () => Promise<UpdateStatus>;
  /** Looks for a newer release now and, when there is one, downloads it. */
  checkForUpdates: () => Promise<UpdateStatus>;
  setAutoUpdate: (auto: boolean) => Promise<UpdateStatus>;
  /** Replaces the app with the downloaded version and opens it again. */
  installUpdate: () => Promise<void>;
  /** Opens the page of the newer release (to download it by hand). */
  openRelease: () => Promise<void>;

  /**
   * Overrides the macOS appearance until the app closes (it is not saved). The window learns the result through
   * `prefers-color-scheme`.
   */
  setTheme: (theme: Theme) => Promise<void>;
  /** Remembers the size of the photo cards (settings.json `gridZoom`). */
  setGridZoom: (zoom: GridZoom) => Promise<void>;

  /** Every quote of the Cotizador (quotes.json), most recently changed first, with Vencido worked out. */
  getQuotes: () => Promise<Array<QuoteView>>;
  /** Tarifas (rates.json): the services and their templates. */
  getRates: () => Promise<Rates>;
  /** Saves Tarifas; existing quotes keep their values. Refuses to drop a service that quotes use. */
  saveRates: (rates: Rates) => Promise<Rates>;
  /** Starts a draft from a service's template (null: "En blanco") and gives it its number. */
  createQuote: (serviceId: string | null) => Promise<QuoteView>;
  /** Saves a draft as the wizard edits it. */
  saveQuote: (quote: Quote) => Promise<QuoteView>;
  /** Deletes a draft; its number is never given out again. */
  deleteQuote: (id: string) => Promise<void>;
  /** "Descargar PDF": asks where, saves it and marks a draft as Enviado. Null when the dialog is cancelled. */
  saveQuotePdf: (id: string) => Promise<SavedPdf | null>;
  /** "Abrir la carpeta": the quote's last saved PDF in Finder. */
  revealQuotePdf: (id: string) => Promise<void>;
  /** "Marcar aceptado" (true) or "Volver a enviado" (false). */
  setQuoteAccepted: (id: string, accepted: boolean) => Promise<QuoteView>;
  /** "Editar" a sent or accepted quote: back to Borrador. */
  reopenQuote: (id: string) => Promise<QuoteView>;
  duplicateQuote: (id: string) => Promise<QuoteView>;
  addPayment: (id: string, payment: Omit<QuotePayment, 'id'>) => Promise<QuoteView>;
  /** Deletes a payment registered by mistake. */
  deletePayment: (id: string, paymentId: string) => Promise<QuoteView>;
  /** "Enviar propuesta" (08): emails the PDF with Resend and marks a draft as Enviado. */
  emailQuote: (id: string, draft: EmailDraft) => Promise<SavedPdf>;
  /** "WhatsApp": saves the PDF, opens WhatsApp with the message and shows the PDF in Finder. */
  whatsappQuote: (id: string) => Promise<SavedPdf>;
  /** "Recordarme hacer seguimiento" on or off. */
  setFollowUp: (id: string, on: boolean) => Promise<QuoteView>;
  /** 12 · Datos del PDF. */
  getStudio: () => Promise<StudioView>;
  saveStudio: (studio: StudioSettings & { nextNumber?: number }) => Promise<StudioView>;
  /** "Carpeta de guardado": a folder picker; null when cancelled. */
  chooseStudioFolder: () => Promise<string | null>;
  /** "Conectar": saves the Resend key (encrypted; it never comes back to the window). */
  connectEmail: (key: string) => Promise<StudioView>;
  disconnectEmail: () => Promise<StudioView>;

  /** Subscribes to progress messages; returns the unsubscribe function. */
  onProgress: (listener: (progress: Progress) => void) => () => void;
  /** Subscribes to update status changes; returns the unsubscribe function. */
  onUpdateStatus: (listener: (status: UpdateStatus) => void) => () => void;
  /** Subscribes to the app menu's commands; returns the unsubscribe function. */
  onMenuCommand: (listener: (command: MenuCommand) => void) => () => void;
  /** A follow-up reminder was clicked: open that quote. */
  onOpenQuote: (listener: (id: string) => void) => () => void;
  /** Quotes changed in the main process (a reminder was noted): read them again. */
  onQuotesChanged: (listener: (at: number) => void) => () => void;
};

export const CHANNELS = {
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
  forgetCloudinary: 'settings:forget-cloudinary',
  checkCloudinary: 'check:cloudinary',
  checkSanity: 'check:sanity',
  getUsage: 'cloudinary:usage',
  createProject: 'project:create',
  createCategory: 'category:create',
  loadLibrary: 'library:load',
  edit: 'library:edit',
  openExternal: 'shell:open-external',
  copyText: 'clipboard:copy',
  importPhotos: 'inbox:import',
  importFiles: 'inbox:import-paths',
  getInbox: 'inbox:get',
  updateInboxItem: 'inbox:update',
  removeInboxItems: 'inbox:remove',
  uploadInbox: 'inbox:upload',
  uploadFileFor: 'photo:upload-file',
  deletePhoto: 'photo:delete',
  deletePhotos: 'photo:delete-several',
  movePhoto: 'photo:move',
  setCover: 'project:cover',
  reorderGallery: 'project:reorder',
  getVersions: 'photo:versions',
  regenerate: 'photo:regenerate',
  regenerateAll: 'photos:regenerate-all',
  watermarkTile: 'watermark:tile',
  applyWatermark: 'watermark:apply',
  publish: 'site:publish',
  getChanges: 'site:changes',
  discardChange: 'site:discard',
  undoDiscard: 'site:undo-discard',
  getUpdateStatus: 'update:status',
  checkForUpdates: 'update:check',
  setAutoUpdate: 'update:auto',
  installUpdate: 'update:install',
  openRelease: 'update:open-release',
  setTheme: 'theme:set',
  setGridZoom: 'grid:zoom',
  getQuotes: 'quotes:get',
  getRates: 'rates:get',
  saveRates: 'rates:save',
  createQuote: 'quotes:create',
  saveQuote: 'quotes:save',
  deleteQuote: 'quotes:delete',
  saveQuotePdf: 'quotes:save-pdf',
  revealQuotePdf: 'quotes:reveal-pdf',
  setQuoteAccepted: 'quotes:set-accepted',
  reopenQuote: 'quotes:reopen',
  duplicateQuote: 'quotes:duplicate',
  addPayment: 'quotes:add-payment',
  deletePayment: 'quotes:delete-payment',
  emailQuote: 'quotes:email',
  whatsappQuote: 'quotes:whatsapp',
  setFollowUp: 'quotes:follow-up',
  getStudio: 'studio:get',
  saveStudio: 'studio:save',
  chooseStudioFolder: 'studio:choose-folder',
  connectEmail: 'studio:connect-email',
  disconnectEmail: 'studio:disconnect-email',
  onProgress: 'progress',
  onUpdateStatus: 'update:changed',
  onMenuCommand: 'menu:command',
  onOpenQuote: 'quotes:open',
  onQuotesChanged: 'quotes:changed',
} as const satisfies Record<keyof ReveladoApi, string>;
