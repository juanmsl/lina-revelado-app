import { Button, Modal, Typography } from 'polpo/components';
import { cn } from 'polpo/helpers';
import { useEffect, useState } from 'react';
import { LuCloudUpload, LuFolder, LuGlobe, LuImage, LuLoaderCircle, LuTrash2, LuUndo2, LuX } from 'react-icons/lu';

import { api } from '../api';
import { useScrim } from '../theme';

import { DeletePhotoDialog } from './DeletePhotoDialog';
import { Dialog } from './Dialog';
import { Pill, type Tone } from './StatusBadge';

import type { Change, Library, Photo, PublishReview } from '../../../shared/api';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  library: Library;
  onLibrary: (library: Library) => void;
  /** The existing publish flow (sign the URLs, Deploy Hook). Resolves with an error message, or null when it worked. */
  onPublish: () => Promise<string | null>;
};

type Row = Change & { discarded?: boolean };

const GROUPS: Array<[Change['type'], string]> = [
  ['photo', 'Fotos'],
  ['project', 'Proyectos'],
  ['category', 'Categorías'],
];

/** Pill text: photos and categories are feminine in Spanish, projects masculine. */
const kindLabel = ({ kind, type }: Change) => {
  const o = type === 'project' ? 'o' : 'a';

  return {
    edited: `Editad${o}`,
    new: `Nuev${o}`,
    deleted: `Eliminad${o}`,
    order: 'Orden y portada',
    gallery: 'Galería',
    watermark: 'Marca de agua',
  }[kind];
};

const TONES: Record<Change['kind'], Tone> = {
  edited: 'busy',
  order: 'busy',
  gallery: 'busy',
  new: 'ok',
  watermark: 'changed',
  deleted: 'alert',
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const DAY = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });
const TIME = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit' });

/** "7 dic, 9:41 p. m.", as the Figma file writes it (Intl adds a "de" between day and month). */
const when = (iso: string) => {
  const date = new Date(iso);

  return `${DAY.format(date).replace(' de ', ' ').replace('.', '')}, ${TIME.format(date)}`;
};

const Thumb = ({ row, photo }: { row: Row; photo?: Photo }) => {
  if (photo?.thumbUrl) {
    return <img src={photo.thumbUrl} alt='' draggable={false} className='size-10 shrink-0 rounded-md object-cover' />;
  }

  const Icon = row.kind === 'deleted' && row.type === 'photo' ? LuTrash2 : row.type === 'category' ? LuFolder : LuImage;

  return (
    <div className='flex size-10 shrink-0 items-center justify-center rounded-md bg-raised'>
      <Icon className={cn('size-4', row.kind === 'deleted' ? 'text-coral' : 'text-smoke')} />
    </div>
  );
};

/** The note under a row: why it cannot be discarded, what discarding does, or that it was discarded. */
const noteOf = (row: Row, photo?: Photo) => {
  if (row.discarded) {
    return row.undo === false ? 'Se eliminó: no se puede deshacer.' : 'Volvió a como está en linanieto.com.';
  }

  if (row.discard === 'delete') {
    const place =
      photo?.status === 'uploaded'
        ? `Ya está en Cloudinary con ${photo.watermark ? 'sus 6 versiones' : 'lina_page'}. `
        : '';

    return `${place}Descartarla la elimina, como «Eliminar foto».`;
  }

  return row.note;
};

const ChangeRow = ({
  row,
  photo,
  busy,
  disabled,
  onDiscard,
  onUndo,
}: {
  row: Row;
  photo?: Photo;
  busy: boolean;
  disabled: boolean;
  onDiscard: () => void;
  onUndo: () => void;
}) => {
  const note = noteOf(row, photo);

  return (
    <div className='flex items-start gap-3 border-t border-border px-4 py-3'>
      <div className={cn(row.discarded && 'opacity-55')}>
        <Thumb row={row} photo={photo} />
      </div>
      <div className={cn('flex min-w-0 flex-1 flex-col gap-1.5', row.discarded && 'opacity-55')}>
        <div className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
          <span className='t-label font-medium text-foreground'>{row.title}</span>
          {row.detail && <span className='truncate font-code t-small text-smoke'>{row.detail}</span>}
          {row.discarded ? <Pill tone='muted'>Descartado</Pill> : <Pill tone={TONES[row.kind]}>{kindLabel(row)}</Pill>}
        </div>
        {row.fields.map(field => (
          <div key={field.label} className='flex items-start gap-2.5'>
            <span className='w-[6.5rem] shrink-0 t-small font-medium text-ash'>{field.label}</span>
            <span className='min-w-0 flex-1 t-caption text-foreground'>
              {field.before !== null && (
                <>
                  <del className='text-smoke'>{field.before}</del>
                  <span aria-hidden className='text-smoke'>
                    {'  →  '}
                  </span>
                  <span className='sr-only'> ahora </span>
                </>
              )}
              {field.after}
            </span>
          </div>
        ))}
        {note && (
          <span className={cn('t-small', !row.discarded && row.discard === 'regenerate' ? 'text-gold' : 'text-smoke')}>
            {note}
          </span>
        )}
      </div>
      {row.discarded ? (
        row.undo !== false && (
          <Button color='primary' variant='text' size='small' isLoading={busy} disabled={disabled} onClick={onUndo}>
            <LuUndo2 /> Deshacer
          </Button>
        )
      ) : row.discard === 'with-photo' ? (
        <span className='shrink-0 pt-2 t-small text-smoke'>Va con la foto nueva</span>
      ) : (
        row.discard !== 'no' && (
          <Button color='primary' variant='text' size='small' isLoading={busy} disabled={disabled} onClick={onDiscard}>
            <LuUndo2 /> {row.discard === 'delete' ? 'Descartar…' : 'Descartar'}
          </Button>
        )
      )}
    </div>
  );
};

/**
 * "06 · Publicar — revisar cambios" and "06 · Publicar — sin cambios" in the Figma file. Lists every Sanity document
 * changed since the last publication, field by field, lets each one be discarded (and undone while the dialog is
 * open), and then runs the existing publish flow.
 */
export const PublishDialog = ({ isOpen, onClose, library, onLibrary, onPublish }: Props) => {
  const scrim = useScrim();
  const [review, setReview] = useState<PublishReview | null>(null);
  const [order, setOrder] = useState<Array<string>>([]);
  const [discarded, setDiscarded] = useState<Record<string, Row>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toRegenerate, setToRegenerate] = useState<Change | null>(null);
  const [toDelete, setToDelete] = useState<{ change: Change; photo: Photo } | null>(null);
  const [publishing, setPublishing] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setReview(null);
    setDiscarded({});
    setError(null);
    setPublishing(null);
    api
      .getChanges(true)
      .then(next => {
        setReview(next);
        setOrder(next.changes.map(c => c.id));
      })
      .catch((e: Error) => setError(e.message));
  }, [isOpen]);

  // Progress of the publication, inside the dialog.
  useEffect(
    () =>
      api.onProgress(progress => {
        if (progress.task === 'publish' && progress.stage === 'running') setPublishing(progress.message);
      }),
    [],
  );

  const apply = (next: PublishReview) => {
    setReview(next);
    setOrder(current => [...current, ...next.changes.map(c => c.id).filter(id => !current.includes(id))]);
  };

  const run = async (id: string, action: () => Promise<void>) => {
    setBusy(id);
    setError(null);

    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const discard = (change: Change) =>
    run(change.id, async () => {
      const result = await api.discardChange(change.id);

      onLibrary(result.library);
      apply(result.review);
      setDiscarded(current => ({ ...current, [change.id]: { ...change, discarded: true, undo: true } }));
    });

  const undo = (id: string) =>
    run(id, async () => {
      const result = await api.undoDiscard(id);

      onLibrary(result.library);
      apply(result.review);
      setDiscarded(({ [id]: _, ...rest }) => rest);
    });

  const ask = (change: Change) => {
    if (change.discard === 'regenerate') setToRegenerate(change);
    else if (change.discard === 'delete') {
      const photo = library.photos.find(p => p._id === change.id);

      if (photo) setToDelete({ change, photo });
      else setError('Esa foto ya no está en la biblioteca: vuelve a abrir Publicar.');
    } else void discard(change);
  };

  const publish = async () => {
    setPublishing('Preparando la publicación');
    setError(null);

    const failure = await onPublish();

    if (failure) {
      setError(failure);
      setPublishing(null);
    } else onClose();
  };

  const close = () => {
    if (!publishing) onClose();
  };

  const changes = review?.changes ?? [];
  const live = new Map(changes.map(c => [c.id, c]));
  const rows: Array<Row> = order.map(id => discarded[id] ?? live.get(id)).filter((r): r is Row => Boolean(r));
  const count = changes.length;
  const photos = new Map(library.photos.map(p => [p._id, p]));
  const signed = library.photos.filter(p => p.status === 'uploaded').length;
  const since = review?.lastPublishedAt
    ? `desde la publicación del ${when(review.lastPublishedAt)}`
    : 'todavía sin publicar desde Revelado';
  const summary = [
    plural(changes.filter(c => c.type === 'photo').length, 'foto', 'fotos'),
    plural(changes.filter(c => c.type === 'project').length, 'proyecto', 'proyectos'),
    plural(changes.filter(c => c.type === 'category').length, 'categoría', 'categorías'),
  ]
    .filter(part => !part.startsWith('0 '))
    .concat(since)
    .join(' · ');
  const empty = review !== null && rows.length === 0;

  return (
    <>
      <Modal
        id='publish-review'
        isOpen={isOpen}
        onClose={close}
        position='center'
        {...scrim}
        closeOnClickOutside={false}
        className={cn(
          'max-w-[calc(100vw-2rem)] rounded-[0.875rem] border border-border bg-raised shadow-[0_24px_64px_rgba(0,0,0,0.6)]',
          empty ? 'w-[41.25rem]' : 'w-[47.5rem]',
        )}
      >
        <div
          role='dialog'
          aria-labelledby='publish-review-title'
          aria-describedby='publish-review-lead'
          className='flex max-h-[calc(100vh-5rem)] flex-col gap-[1.125rem] p-6'
        >
          <header className='flex shrink-0 items-start gap-3.5'>
            <div className='rounded-lg bg-ink p-2.5'>
              <LuGlobe className='size-[1.125rem] text-gold' />
            </div>
            <div className='flex min-w-0 flex-1 flex-col gap-1'>
              <div className='flex flex-wrap items-baseline gap-x-2.5'>
                <Typography
                  id='publish-review-title'
                  variant='header3'
                  noPadding
                  className='font-title text-[1.375rem] font-extrabold'
                >
                  Publicar en linanieto.com
                </Typography>
                {review && (
                  <span className='font-serif text-[1.25rem] text-gold italic'>
                    {empty ? 'sin cambios' : plural(count, 'cambio', 'cambios')}
                  </span>
                )}
              </div>
              <p id='publish-review-lead' className='m-0 t-label text-ash'>
                {empty
                  ? 'linanieto.com ya muestra todo lo que hay en Sanity. Puedes publicar de todos modos para volver a firmar las URLs de las fotos (por ejemplo, después de cambiar la marca de agua).'
                  : 'Revisa lo que cambia en el sitio. Si descartas un cambio, vuelve a como está hoy en linanieto.com.'}
              </p>
              {review && (
                <p className='m-0 font-code t-small text-smoke'>
                  {empty
                    ? review.lastPublishedAt
                      ? `Última publicación: ${when(review.lastPublishedAt)}${review.lastPublishDeployed === null ? '' : review.lastPublishDeployed ? ' · desplegada en Vercel' : ' · solo URLs firmadas'}`
                      : 'Todavía no se ha publicado desde Revelado'
                    : summary}
                </p>
              )}
            </div>
            <button
              type='button'
              onClick={close}
              disabled={Boolean(publishing)}
              aria-label='Cerrar sin publicar'
              className='text-ash transition-colors hover:text-foreground disabled:opacity-40'
            >
              <LuX className='size-4' />
            </button>
          </header>

          {!review && !error && (
            <p className='flex items-center gap-2 t-label text-smoke'>
              <LuLoaderCircle className='size-4 animate-spin motion-reduce:animate-none' /> Comparando con la última
              publicación…
            </p>
          )}

          {!empty && review && (
            <div
              aria-label='Cambios'
              className='min-h-0 overflow-y-auto rounded-[0.625rem] border border-border bg-ink'
            >
              {GROUPS.map(([type, label]) => {
                const group = rows.filter(r => r.type === type);

                return (
                  group.length > 0 && (
                    <section key={type} aria-label={label}>
                      <h3 className='eyebrow px-4 pt-3 pb-1.5'>{label}</h3>
                      {group.map(row => (
                        <ChangeRow
                          key={row.id}
                          row={row}
                          photo={row.photoId ? photos.get(row.photoId) : undefined}
                          busy={busy === row.id}
                          disabled={busy !== null || Boolean(publishing)}
                          onDiscard={() => ask(row)}
                          onUndo={() => void undo(row.id)}
                        />
                      ))}
                    </section>
                  )
                );
              })}
            </div>
          )}

          {error && (
            <Typography variant='small' noPadding className='text-coral'>
              {error}
            </Typography>
          )}

          <footer className='flex shrink-0 items-center gap-2.5'>
            {publishing ? (
              <LuLoaderCircle className='size-3.5 shrink-0 animate-spin text-gold motion-reduce:animate-none' />
            ) : (
              <LuGlobe className='size-3.5 shrink-0 text-smoke' />
            )}
            <p className='m-0 min-w-0 flex-1 t-caption text-smoke' aria-live='polite'>
              {publishing ??
                `Al publicar, Revelado firma las URLs de las ${signed} fotos y Vercel construye linanieto.com (unos 2 minutos).`}
            </p>
            <Button color='primary' variant='text' size='small' disabled={Boolean(publishing)} onClick={close}>
              Cancelar
            </Button>
            {empty ? (
              <Button
                color='primary'
                variant='outlined'
                size='small'
                isLoading={Boolean(publishing)}
                onClick={() => void publish()}
              >
                <LuCloudUpload /> Publicar de todos modos
              </Button>
            ) : (
              <Button
                color='accent'
                size='small'
                isLoading={Boolean(publishing)}
                disabled={!review || busy !== null}
                onClick={() => void publish()}
              >
                <LuCloudUpload /> {count === 1 ? 'Publicar 1 cambio' : `Publicar ${count} cambios`}
              </Button>
            )}
          </footer>
        </div>
      </Modal>

      <Dialog
        id='discard-watermark'
        title='¿Descartar y regenerar?'
        voice={toRegenerate?.title}
        isOpen={toRegenerate !== null}
        onClose={() => setToRegenerate(null)}
        actions={
          <>
            <Button color='primary' variant='text' size='small' onClick={() => setToRegenerate(null)}>
              Cancelar
            </Button>
            <Button
              color='accent'
              size='small'
              onClick={() => {
                const change = toRegenerate;

                setToRegenerate(null);

                if (change) void discard(change);
              }}
            >
              <LuUndo2 /> Descartar y regenerar
            </Button>
          </>
        }
      >
        <Typography variant='label' noPadding className='text-ash'>
          {toRegenerate?.note} Cloudinary vuelve a generar sus versiones con la marca de agua de antes.
        </Typography>
      </Dialog>

      {toDelete && (
        <DeletePhotoDialog
          photo={toDelete.photo}
          library={library}
          isOpen
          onClose={() => setToDelete(null)}
          onDeleted={result => {
            const { change } = toDelete;

            setToDelete(null);
            onLibrary(result.library);
            setDiscarded(current => ({ ...current, [change.id]: { ...change, discarded: true, undo: false } }));
            void api
              .getChanges()
              .then(apply)
              .catch((e: Error) => setError(e.message));

            if (result.cloudinaryErrors.length) {
              setError(`Se eliminó de Sanity, pero no de Cloudinary: ${result.cloudinaryErrors[0].message}`);
            }
          }}
        />
      )}
    </>
  );
};
