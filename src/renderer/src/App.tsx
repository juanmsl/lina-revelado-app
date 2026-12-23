import { Button, Typography } from 'polpo/components';
import { cn } from 'polpo/helpers';
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';

import {
  GRID_CARD_WIDTH,
  GRID_ZOOMS,
  type AppPart,
  type DeleteResult,
  type EditTarget,
  type GridZoom,
  type InboxItem,
  type Library,
  type MenuCommand,
  type Photo,
  type PlanUsage,
  type SettingsView,
} from '../../shared/api';

import { api } from './api';
import { DeletePhotoDialog } from './components/DeletePhotoDialog';
import { NewCategoryDialog } from './components/NewCategoryDialog';
import { NewProjectDialog } from './components/NewProjectDialog';
import { ProgressPanel } from './components/ProgressPanel';
import { PublishDialog } from './components/PublishDialog';
import { Sidebar } from './components/Sidebar';
import { TitleBar } from './components/TitleBar';
import { AppRail } from './components/rail/AppRail';
import { GridZoomContext } from './grid-zoom';
import { InboxPage } from './pages/InboxPage';
import { LibraryPage } from './pages/LibraryPage';
import { PhotoDetailPage } from './pages/PhotoDetailPage';
import { SettingsPage } from './pages/SettingsPage';
import { QuotesApp, type QuotesMode } from './quotes/QuotesApp';
import { QuotesTitleBar } from './quotes/QuotesTitleBar';
import { UpdateBanner } from './updates/UpdateBanner';

import type { View } from './status';

type Load = { status: 'idle' | 'loading' | 'ready' | 'error'; error?: string };

export const App = () => {
  const [settings, setSettings] = useState<SettingsView | null>(null);
  const [library, setLibrary] = useState<Library | null>(null);
  const [inbox, setInbox] = useState<Array<InboxItem>>([]);
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const [view, setView] = useState<View>({ kind: 'all' });
  const [detailKey, setDetailKey] = useState<string | null>(null);
  /*
   * The part of the app on screen (the rail) and the app Ajustes goes back to. Each part keeps its state while
   * the other is shown, until the app closes.
   */
  const [part, setPart] = useState<AppPart>('photos');
  const [lastApp, setLastApp] = useState<Exclude<AppPart, 'settings'>>('photos');
  const [gridZoom, setGridZoom] = useState<GridZoom>('medium');
  const [search, setSearch] = useState('');
  const [quoteSearch, setQuoteSearch] = useState('');
  const [quotesMode, setQuotesMode] = useState<QuotesMode>('loading');
  /** Counts the requests for a new quote ("Nuevo presupuesto", ⌘N): Cotizar opens step 1 on each change. */
  const [newQuote, setNewQuote] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [toDelete, setToDelete] = useState<Photo | null>(null);
  const [usage, setUsage] = useState<PlanUsage | null>(null);
  // "+ Nuevo proyecto" open, in this category (or none); "+" next to Categorías open.
  const [newProjectIn, setNewProjectIn] = useState<{ categoryId: string | null } | null>(null);
  const [newCategory, setNewCategory] = useState(false);

  const configured = Boolean(settings?.sanity.projectId);

  const refresh = useCallback(async () => {
    setLoad({ status: 'loading' });

    // The plan usage is a free Admin API call; without it the sidebar just hides the card.
    void api
      .getUsage()
      .then(setUsage)
      .catch(() => setUsage(null));

    try {
      setLibrary(await api.loadLibrary());
      setLoad({ status: 'ready' });
    } catch (e) {
      setLoad({ status: 'error', error: (e as Error).message });
    }
  }, []);

  useEffect(() => {
    void api.getSettings().then(next => {
      setSettings(next);
      setGridZoom(next.gridZoom);
    });
    void api.getInbox().then(setInbox);
  }, []);

  // Read the library once Sanity is configured, and again when its settings change.
  useEffect(() => {
    if (configured) void refresh();
  }, [configured, refresh, settings?.sanity.projectId, settings?.sanity.dataset, settings?.cloudinary.saved]);

  // The project or category being viewed may disappear after a reload.
  useEffect(() => {
    if (!library || (view.kind !== 'project' && view.kind !== 'category')) return;

    const exists =
      view.kind === 'project'
        ? library.projects.some(p => p._id === view.id)
        : library.categories.some(c => c._id === view.id);

    if (!exists) setView({ kind: 'all' });
  }, [library, view]);

  useEffect(() => {
    if (!notice || notice.error) return undefined;

    const timer = setTimeout(() => setNotice(null), 6000);

    return () => clearTimeout(timer);
  }, [notice]);

  const save = async (target: EditTarget) => setLibrary(await api.edit(target));

  const uploadFile = async (photo: Photo) => {
    const next = await api.uploadFileFor(photo._id);

    if (next) setLibrary(next);
  };

  const deleted = ({ library: next, cloudinaryErrors: [left] }: DeleteResult) => {
    const photo = toDelete;

    setLibrary(next);
    setToDelete(null);
    setDetailKey(null);
    setNotice(
      left
        ? {
            text: `${photo?.file} se eliminó de Sanity, pero no de Cloudinary (${left.message}). Bórrala desde la consola de Cloudinary.`,
            error: true,
          }
        : { text: `${photo?.file} eliminada. linanieto.com la deja de mostrar en la próxima publicación.` },
    );
  };

  const importPhotos = async () => {
    setPart('photos');
    setDetailKey(null);
    setView({ kind: 'inbox' });

    try {
      const { inbox: next, skipped } = await api.importPhotos();

      setInbox(next);

      if (skipped.length) setNotice({ text: `No se importaron (solo JPG o PNG): ${skipped.join(', ')}`, error: true });
    } catch (e) {
      setNotice({ text: (e as Error).message, error: true });
    }
  };

  /** The publish flow, run from 06 · Publicar: resolves with the error message, or null when it worked. */
  const publish = async (): Promise<string | null> => {
    setPublishing(true);

    try {
      const result = await api.publish();
      const next = await api.getSettings();

      setSettings(next);
      setLibrary(current => current && { ...current, unpublished: next.publishing.unpublished });
      setNotice({
        text: result.deployed
          ? `Publicado: ${result.signed} fotos firmadas. Vercel está construyendo linanieto.com.`
          : `${result.signed} fotos firmadas en Sanity. Guarda el Deploy Hook de Vercel para publicar el sitio desde aquí.`,
      });

      return null;
    } catch (e) {
      return (e as Error).message;
    } finally {
      setPublishing(false);
    }
  };

  const changeView = (next: View) => {
    setDetailKey(null);
    setView(next);
  };

  /** The rail and the app menu: Ajustes again goes back to the app it was opened from. */
  const select = useCallback(
    (next: AppPart) => {
      if (next === 'settings') {
        setPart(current => (current === 'settings' ? lastApp : 'settings'));

        return;
      }

      setLastApp(next);
      setPart(next);
    },
    [lastApp],
  );

  // A follow-up notification was clicked: Cotizar opens that quote.
  const [openQuote, setOpenQuote] = useState<{ id: string; at: number } | null>(null);

  useEffect(
    () =>
      api.onOpenQuote(id => {
        select('quotes');
        setOpenQuote({ id, at: Date.now() });
      }),
    [select],
  );

  const startQuote = useCallback(() => {
    select('quotes');
    setNewQuote(count => count + 1);
  }, [select]);

  const zoom = useMemo(
    () => ({
      zoom: gridZoom,
      setZoom: (next: GridZoom) => {
        setGridZoom(next);
        void api.setGridZoom(next);
      },
    }),
    [gridZoom],
  );

  // Without Sanity there is no library: Fotos shows Configuración until it is saved. Cotizar does not need it.
  const showSettings = part === 'settings' || (part === 'photos' && settings !== null && !configured);
  const photosShown = part === 'photos' && !showSettings;

  // ⌘+ / ⌘− (and ⌘=, the unshifted +) size the photo cards; the menu shows them but the window handles the keys.
  const step = useCallback(
    (by: 1 | -1) => {
      const next = GRID_ZOOMS[GRID_ZOOMS.indexOf(gridZoom) + by];

      if (next) zoom.setZoom(next);
    },
    [gridZoom, zoom],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.metaKey || !photosShown) return;

      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        step(1);
      } else if (event.key === '-') {
        event.preventDefault();
        step(-1);
      }
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [photosShown, step]);

  useEffect(
    () =>
      api.onMenuCommand((command: MenuCommand) => {
        if (command === 'zoomIn' || command === 'zoomOut') {
          if (photosShown) step(command === 'zoomIn' ? 1 : -1);
        } else if (command === 'newQuote') {
          startQuote();
        } else select(command);
      }),
    [photosShown, select, startQuote, step],
  );
  const detailPhoto = detailKey ? (library?.photos.find(p => p.key === detailKey) ?? null) : null;

  let content;

  if (!settings || !configured) content = <div className='flex-1' />;
  else if (load.status === 'error') {
    content = (
      <main className='flex flex-1 flex-col items-center justify-center gap-3 text-center'>
        <Typography variant='header4' noPadding>
          No se pudo leer el contenido
        </Typography>
        <Typography variant='label' className='max-w-lg text-smoke'>
          {load.error}
        </Typography>
        <div className='flex gap-2'>
          <Button color='primary' variant='outlined' size='small' onClick={() => void refresh()}>
            Reintentar
          </Button>
          <Button color='primary' variant='text' size='small' onClick={() => setPart('settings')}>
            Revisar configuración
          </Button>
        </div>
      </main>
    );
  } else if (library && detailPhoto) {
    content = (
      <PhotoDetailPage
        photo={detailPhoto}
        library={library}
        onBack={() => setDetailKey(null)}
        onSave={save}
        viewed={view.kind === 'project' ? (library.projects.find(p => p._id === view.id) ?? null) : null}
        setLibrary={setLibrary}
        onDelete={setToDelete}
      />
    );
  } else if (library && view.kind === 'inbox') {
    content = <InboxPage inbox={inbox} setInbox={setInbox} library={library} setLibrary={setLibrary} />;
  } else if (library) {
    content = (
      <LibraryPage
        key={'id' in view ? view.id : view.kind}
        library={library}
        view={view}
        search={search}
        onSave={save}
        onOpenDetail={photo => setDetailKey(photo.key)}
        onUploadFile={uploadFile}
        onDelete={setToDelete}
        onLibrary={setLibrary}
      />
    );
  } else {
    content = (
      <main className='flex flex-1 items-center justify-center'>
        <Typography variant='label' className='text-smoke'>
          Leyendo Sanity y Cloudinary…
        </Typography>
      </main>
    );
  }

  return (
    <GridZoomContext value={zoom}>
      <div
        className='flex h-full flex-col bg-background text-foreground'
        style={{ '--card-w': `${GRID_CARD_WIDTH[gridZoom]}px` } as CSSProperties}
      >
        {part === 'quotes' ? (
          <QuotesTitleBar
            search={quoteSearch}
            setSearch={setQuoteSearch}
            searchEnabled={quotesMode === 'list'}
            onNew={startQuote}
          />
        ) : (
          <TitleBar
            settings={settings}
            search={search}
            setSearch={setSearch}
            settingsOpen={showSettings}
            active={photosShown}
            onImport={() => void importPhotos()}
            onPublish={() => setReviewOpen(true)}
            isPublishing={publishing}
            unpublished={library?.unpublished ?? 0}
          />
        )}
        <UpdateBanner />
        {notice && (
          <div
            role='status'
            className={`flex items-center gap-3 border-b border-border bg-raised px-6 py-2 t-small ${notice.error ? 'text-coral' : 'text-moss'}`}
          >
            <span className='flex-1'>{notice.text}</span>
            <button type='button' onClick={() => setNotice(null)} className='text-ash hover:text-foreground'>
              Cerrar
            </button>
          </div>
        )}
        {library?.warnings.length && photosShown ? (
          <div className='border-b border-border bg-raised px-6 py-2 t-small text-gold'>
            {library.warnings.join(' ')}
          </div>
        ) : null}
        <div className='flex min-h-0 flex-1'>
          <AppRail
            active={showSettings ? 'settings' : part}
            onSelect={select}
            onRefresh={() => void refresh()}
            isRefreshing={load.status === 'loading'}
          />
          {/* Fotos stays mounted while another part is shown, so it comes back as it was. */}
          <div className={cn('flex min-w-0 flex-1', !photosShown && 'hidden')}>
            <Sidebar
              library={library}
              inboxCount={inbox.length}
              view={detailKey ? { kind: 'all' } : view}
              setView={changeView}
              usage={usage}
              onNewCategory={() => setNewCategory(true)}
              onNewProject={categoryId => setNewProjectIn({ categoryId })}
            />
            {content}
          </div>
          {settings && showSettings && (
            <SettingsPage
              settings={settings}
              onSaved={setSettings}
              onLibrary={setLibrary}
              onPublish={() => setReviewOpen(true)}
              isPublishing={publishing}
              library={library}
            />
          )}
          <div className={cn('flex min-w-0 flex-1', part !== 'quotes' && 'hidden')}>
            <QuotesApp
              active={part === 'quotes'}
              library={library}
              onSave={save}
              search={quoteSearch}
              onMode={setQuotesMode}
              newRequest={newQuote}
              openRequest={openQuote}
            />
          </div>
        </div>
        <ProgressPanel />
        {library && (
          <PublishDialog
            isOpen={reviewOpen}
            onClose={() => setReviewOpen(false)}
            library={library}
            onLibrary={setLibrary}
            onPublish={publish}
          />
        )}
        {library && toDelete && (
          <DeletePhotoDialog
            key={toDelete._id}
            photo={toDelete}
            library={library}
            isOpen
            onClose={() => setToDelete(null)}
            onDeleted={deleted}
          />
        )}
        {library && newProjectIn && (
          <NewProjectDialog
            library={library}
            categoryId={newProjectIn.categoryId}
            photos={[]}
            onClose={() => setNewProjectIn(null)}
            onSubmit={async (project, photoIds) => {
              const next = await api.createProject(project, photoIds);
              const created = next.projects.find(
                p => p.title === project.title.trim() && p.categoryId === project.categoryId,
              );

              setLibrary(next);
              setNewProjectIn(null);

              if (created) changeView({ kind: 'project', id: created._id });
            }}
          />
        )}
        {newCategory && (
          <NewCategoryDialog
            onClose={() => setNewCategory(false)}
            onSubmit={async category => {
              setLibrary(await api.createCategory(category));
              setNewCategory(false);
            }}
          />
        )}
      </div>
    </GridZoomContext>
  );
};
