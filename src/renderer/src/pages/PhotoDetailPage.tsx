import { Button, Typography } from 'polpo/components';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { LuChevronRight, LuFileUp, LuRefreshCw, LuTrash2 } from 'react-icons/lu';

import { api } from '../api';
import { PhotoForm } from '../components/PhotoForm';
import { PhotoPlace } from '../components/PhotoPlace';
import { ShotDataCard } from '../components/ShotDataCard';
import { StatusBadge } from '../components/StatusBadge';
import { WATERMARK_NOTE, WatermarkChoice } from '../components/WatermarkChoice';
import { defaultPreview, VersionPreview } from '../components/versions/VersionPreview';
import { VersionsTable } from '../components/versions/VersionsTable';
import { formatDay } from '../components/versions/format';
import { projectsWith } from '../status';

import type { EditTarget, Library, Photo, Project, PhotoVersions, WatermarkSettings } from '../../../shared/api';

type Props = {
  photo: Photo;
  library: Library;
  /** The project open in 01, if any: where the photo moves out of when it is in several projects. */
  viewed: Project | null;
  onBack: () => void;
  /** Saves a change to Sanity and refreshes the library (the same path as the inspector in 01). */
  onSave: (target: EditTarget) => Promise<void>;
  setLibrary: (library: Library) => void;
  onDelete: (photo: Photo) => void;
};

/** "Categoría › Proyecto" of the first project that uses the photo, or "Biblioteca". */
const placeOf = (photo: Photo, library: Library): Array<string> => {
  const project = projectsWith(library, photo.key)[0];

  if (!project) return ['Biblioteca', 'Sin proyecto'];

  const category = library.categories.find(c => c._id === project.categoryId);

  return category ? [category.label, project.title] : [project.title];
};

/**
 * "02 · Detalle de la foto" in the Figma file: everything about one photo, editable, plus its versions. The
 * page scrolls; saving here updates the library, so 01 and its inspector show the change without reloading.
 */
export const PhotoDetailPage = ({ photo, library, viewed, onBack, onSave, setLibrary, onDelete }: Props) => {
  const [data, setData] = useState<PhotoVersions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(() => defaultPreview(photo.watermark));
  const [cardError, setCardError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'regenerate' | 'generate' | 'replace' | null>(null);
  /** Files replaced here: a new one may bring other shot data, so its box starts again, locked. */
  const [replaced, setReplaced] = useState(0);
  const [watermark, setWatermark] = useState<WatermarkSettings | null>(null);

  const load = useCallback(async () => {
    setError(null);

    try {
      const result = await api.getVersions(photo._id);

      setData(result);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [photo._id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Con/Sin marca changes which versions the photo uses: go back to the default if the shown one no longer applies.
  useEffect(() => {
    setPreview(current =>
      data?.versions.find(v => v.name === current)?.needed === false ? defaultPreview(photo.watermark) : current,
    );
  }, [data, photo.watermark]);

  useEffect(() => {
    let current = true;

    // Only for the label over the preview: without it the label is simply not shown.
    api
      .getSettings()
      .then(settings => current && setWatermark(settings.watermark))
      .catch(() => undefined);

    return () => {
      current = false;
    };
  }, []);

  const action = async (kind: 'regenerate' | 'generate' | 'replace') => {
    setBusy(kind);
    setError(null);

    try {
      if (kind === 'replace') {
        const next = await api.uploadFileFor(photo._id, true);

        if (next) {
          setLibrary(next);
          setReplaced(n => n + 1);
          await load();
        }
      } else setData(await api.regenerate(photo._id));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const generated = data?.versions.filter(v => v.needed && v.generated).length ?? 0;
  const needed = data?.versions.filter(v => v.needed).length ?? 0;
  const crumbs = placeOf(photo, library);

  return (
    <main className='flex min-w-0 flex-1 flex-col gap-[1.125rem] overflow-y-auto px-8 pt-[1.375rem] pb-6'>
      <nav aria-label='Ruta' className='flex items-center gap-1.5 text-xs'>
        {crumbs.map(crumb => (
          <Fragment key={crumb}>
            <button
              type='button'
              onClick={onBack}
              title='Volver a la biblioteca'
              className='text-smoke transition-colors hover:text-foreground'
            >
              {crumb}
            </button>
            <LuChevronRight aria-hidden className='size-3 text-smoke' />
          </Fragment>
        ))}
        <span aria-current='page' className='font-code text-ash'>
          {photo.file}
        </span>
      </nav>
      <div className='flex flex-wrap items-center gap-2.5'>
        <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
          <div className='flex flex-wrap items-baseline gap-x-3'>
            <h1 className='font-title text-[2rem] leading-tight font-extrabold tracking-[-0.02em]'>{photo.title}</h1>
            {photo.region && (
              <span className='font-serif text-[1.625rem] leading-tight italic'>
                <span className='text-gold'>{photo.region}</span>
              </span>
            )}
          </div>
          <div className='flex items-center gap-3.5 text-xs'>
            <StatusBadge status={photo.status} changed={photo.changed} />
            {data && (
              <span className='font-code text-smoke'>
                Subida el {formatDay(data.original.uploadedAt)} · {generated} de {needed} versiones listas
              </span>
            )}
          </div>
        </div>
        <Button variant='text' color='alert' size='small' disabled={busy !== null} onClick={() => onDelete(photo)}>
          <LuTrash2 /> Eliminar foto
        </Button>
        <Button
          variant='outlined'
          color='primary'
          size='small'
          isLoading={busy === 'replace'}
          disabled={busy !== null && busy !== 'replace'}
          onClick={() => void action('replace')}
        >
          <LuFileUp /> Reemplazar archivo
        </Button>
        <Button
          variant='outlined'
          color='primary'
          size='small'
          isLoading={busy === 'regenerate'}
          disabled={busy !== null && busy !== 'regenerate'}
          onClick={() => void action('regenerate')}
        >
          <LuRefreshCw /> Regenerar versiones
        </Button>
      </div>
      {error && (
        <Typography variant='label' noPadding className='text-coral'>
          {error}
        </Typography>
      )}
      <div className='flex items-start gap-7'>
        <VersionPreview
          data={data}
          failed={error !== null}
          onRetry={() => void load()}
          preview={preview}
          alt={photo.description}
          watermark={watermark}
        >
          <ShotDataCard key={`${photo._id}-${replaced}`} photo={photo} onSave={onSave} disabled={busy === 'replace'} />
        </VersionPreview>
        <div className='flex min-w-0 flex-1 flex-col gap-5'>
          <section
            aria-labelledby='photo-data'
            className='flex flex-col gap-4 rounded-[0.625rem] border border-border bg-background-paper p-4'
          >
            <header className='flex flex-wrap items-baseline gap-x-2.5'>
              <Typography id='photo-data' variant='header4' noPadding className='font-semibold'>
                Datos de la foto
              </Typography>
              <span className='font-serif text-base italic'>
                <span className='text-ash'>lo que muestra linanieto.com</span>
              </span>
              <span className='ml-auto font-code t-small text-smoke'>Sanity · {photo._id}</span>
            </header>
            <PhotoForm
              key={photo._id}
              photo={photo}
              onSave={onSave}
              layout='card'
              aside={
                <div className='flex min-w-0 flex-col gap-4'>
                  <PhotoPlace photo={photo} library={library} viewed={viewed} onLibrary={setLibrary} stacked />
                  <section className='flex flex-col items-start gap-2.5'>
                    <span className='eyebrow'>Marca de agua</span>
                    <WatermarkChoice photo={photo} onSave={onSave} onError={setCardError} />
                    <span className='t-small text-smoke'>{WATERMARK_NOTE}</span>
                    {cardError && (
                      <Typography variant='small' noPadding className='text-alert-500'>
                        {cardError}
                      </Typography>
                    )}
                  </section>
                </div>
              }
            />
          </section>
          <VersionsTable
            data={data}
            failed={error !== null}
            watermarked={photo.watermark}
            preview={preview}
            setPreview={setPreview}
            onGenerate={() => void action('generate')}
            isGenerating={busy === 'generate'}
            disabled={busy !== null}
          />
        </div>
      </div>
    </main>
  );
};
