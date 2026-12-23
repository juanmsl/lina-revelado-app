import { Button, Input, Typography } from 'polpo/components';
import { cn } from 'polpo/helpers';
import { useEffect, useRef } from 'react';
import { LuGlobe, LuPlus, LuRefreshCw, LuSearch } from 'react-icons/lu';

import type { SettingsView } from '../../../shared/api';

type Props = {
  settings: SettingsView | null;
  search: string;
  setSearch: (value: string) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  /** Ajustes is open: the photo controls are disabled. */
  settingsOpen: boolean;
  /** Fotos is the part on screen (⌘K only focuses this search then). */
  active: boolean;
  onImport: () => void;
  onPublish: () => void;
  isPublishing: boolean;
  /** Sanity documents changed since the last publication. */
  unpublished: number;
};

/**
 * The window's title bar: it drags the window and leaves room on the left for
 * the macOS traffic lights (titleBarStyle "hiddenInset"). Its controls opt out
 * of the drag region. Configuración is not here: it opens from the rail's Ajustes.
 */
export const TitleBar = ({
  settings,
  search,
  setSearch,
  onRefresh,
  isRefreshing,
  settingsOpen,
  active,
  onImport,
  onPublish,
  isPublishing,
  unpublished,
}: Props) => {
  const connected = Boolean(settings?.cloudinary.saved && settings.sanity.projectId);
  const searchRef = useRef<HTMLInputElement>(null);

  // ⌘K focuses the search, as the hint in the field says.
  useEffect(() => {
    if (!active) return undefined;

    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  return (
    <header className='app-drag flex h-12 shrink-0 items-center gap-4 border-b border-border bg-background-paper pr-4 pl-24'>
      <div className='flex items-baseline gap-2'>
        <Typography variant='header4' noPadding className='font-title font-extrabold'>
          Revelado
        </Typography>
        <Typography variant='body' noPadding className='font-serif text-[1.05rem] text-ash italic'>
          portafolio de Lina
        </Typography>
      </div>
      <div className='flex-1' />
      <div className='app-no-drag title-search relative w-80'>
        <Input
          ref={searchRef}
          name='search'
          type='search'
          value={search}
          setValue={setSearch}
          placeholder='Buscar por nombre, título o lugar…'
          leftIcon={LuSearch}
          disabled={settingsOpen}
        />
        {!search && (
          <kbd className='pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-code t-small text-smoke'>
            ⌘K
          </kbd>
        )}
      </div>
      <div className='flex-1' />
      <div className='flex items-center gap-2 rounded-full border border-border px-3 py-1 font-code t-small text-ash'>
        <span className={cn('size-1.5 rounded-full', connected ? 'bg-moss' : 'bg-smoke')} />
        Cloudinary · {settings?.cloudinary.hint?.split(' · ')[0] ?? 'sin conectar'}
      </div>
      <div className='app-no-drag flex items-center gap-2'>
        <Button color='primary' variant='outlined' size='small' onClick={onImport} disabled={settingsOpen}>
          <LuPlus /> Importar fotos
        </Button>
        <Button
          color={unpublished ? 'accent' : 'primary'}
          variant={unpublished ? 'solid' : 'outlined'}
          size='small'
          onClick={onPublish}
          isLoading={isPublishing}
          disabled={!connected}
          title={
            unpublished
              ? `${unpublished === 1 ? 'Hay 1 cambio' : `Hay ${unpublished} cambios`} en Sanity que linanieto.com todavía no muestra. Publicar firma las direcciones de las fotos y pide a Vercel que construya el sitio.`
              : 'Firma las direcciones de las fotos en Sanity y pide a Vercel que publique el sitio'
          }
        >
          <LuGlobe />{' '}
          {unpublished ? `Publicar · ${unpublished} ${unpublished === 1 ? 'cambio' : 'cambios'}` : 'Publicar'}
        </Button>
        <Button
          color='primary'
          variant='outlined'
          size='small'
          forIcon
          aria-label='Volver a leer Sanity y Cloudinary'
          title='Volver a leer Sanity y Cloudinary'
          onClick={onRefresh}
          isLoading={isRefreshing}
          disabled={settingsOpen}
        >
          <LuRefreshCw />
        </Button>
      </div>
    </header>
  );
};
