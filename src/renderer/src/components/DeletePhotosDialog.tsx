import { Button, Modal, Select, Typography } from 'polpo/components';
import { useState, type MouseEvent } from 'react';
import { LuFolder, LuImageOff, LuLayers, LuLock, LuSun, LuTrash2, LuX } from 'react-icons/lu';

import { api } from '../api';
import { coverCandidates, joinNames, originOf, placesIn } from '../deletion';
import { useScrim } from '../theme';

import { DeletedItem } from './DeletePhotoDialog';
import { Pill } from './StatusBadge';
import { focusCancel, useEscape } from './dialog-keys';

import type { DeleteResult, Library, Photo } from '../../../shared/api';

type Props = {
  /** Two or more; with one, the single-photo dialog is used. */
  photos: Array<Photo>;
  library: Library;
  onClose: () => void;
  /** Takes a photo out of the selection, without deleting it. */
  onKeep: (photo: Photo) => void;
  onDeleted: (result: DeleteResult) => void;
};

/**
 * "05 · Eliminar varias fotos" in the Figma file: the photos, what goes away and one box per project that loses its
 * cover. "Eliminar" stays inactive until each of them has a new cover, and while a project would be left empty.
 */
export const DeletePhotosDialog = ({ photos, library, onClose, onKeep, onDeleted }: Props) => {
  const scrim = useScrim();
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const keys = photos.map(p => p.key);
  const usedIn = library.projects.filter(p => p.photoKeys.some(key => keys.includes(key)));
  const origin = originOf(usedIn, keys);
  const uploaded = photos.filter(p => p.status === 'uploaded').length;
  const missing = photos.length - uploaded;
  const places = usedIn.map(p => `${p.title} (${placesIn(p, keys)})`);

  const affected = usedIn.map(project => ({ project, options: coverCandidates(library, project, keys) }));
  const emptied = affected.filter(({ options }) => !options.length);
  const uncovered = affected.flatMap(({ project, options }) => {
    const cover = photos.find(p => p.key === project.coverKey);

    // A chosen cover may have changed since; only one that stays counts.
    return cover && options.length
      ? [{ project, options, cover, chosen: options.find(o => o.photo._id === covers[project._id]) }]
      : [];
  });
  const ready = !emptied.length && uncovered.every(u => u.chosen);

  const close = () => {
    if (!deleting) onClose();
  };

  useEscape(close);

  /** The row goes away with the focus on it: the next × (or the previous) takes it. */
  const keep = (photo: Photo, event: MouseEvent<HTMLButtonElement>) => {
    const row = event.currentTarget.closest('li');

    (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector('button')?.focus();
    onKeep(photo);
  };

  const confirm = async () => {
    setDeleting(true);
    setError(null);

    try {
      onDeleted(
        await api.deletePhotos(
          photos.map(p => p._id),
          Object.fromEntries(uncovered.flatMap(u => (u.chosen ? [[u.project._id, u.chosen.photo._id]] : []))),
        ),
      );
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    }
  };

  return (
    <Modal
      id='delete-photos'
      isOpen
      onClose={close}
      position='center'
      {...scrim}
      // As in the single-photo dialog: the cover select's menu lives outside the modal.
      closeOnClickOutside={false}
      className='w-[32.5rem] max-w-[calc(100vw-2rem)] rounded-[0.875rem] border border-border bg-raised shadow-[0_24px_64px_rgba(0,0,0,0.6)]'
    >
      <div
        ref={focusCancel}
        role='alertdialog'
        aria-labelledby='delete-photos-title'
        className='flex max-h-[calc(100vh-5rem)] flex-col gap-[1.125rem] p-6'
      >
        <div className='flex flex-col gap-1'>
          <Typography
            id='delete-photos-title'
            variant='header3'
            noPadding
            className='font-title text-[1.375rem] font-extrabold'
          >
            ¿Eliminar {photos.length} fotos?
          </Typography>
          {origin && <span className='font-serif text-[1.25rem] text-gold italic'>{origin}</span>}
        </div>

        {/* Only the middle scrolls when it does not fit (several covers to choose): the buttons stay in sight. */}
        <div className='-mx-6 flex min-h-0 flex-col gap-[1.125rem] overflow-y-auto px-6'>
          {/* Four rows and a bit of the fifth, so it shows that it scrolls. */}
          <ul className='flex max-h-[15.5rem] shrink-0 flex-col overflow-y-auto rounded-lg border border-border bg-background'>
            {photos.map(photo => (
              <li
                key={photo._id}
                className='flex shrink-0 items-center gap-3 border-b border-border px-3 py-2 last:border-0'
              >
                <div className='flex h-10 w-8 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-graphite'>
                  {photo.thumbUrl ? (
                    <img src={photo.thumbUrl} alt='' draggable={false} className='size-full object-cover' />
                  ) : (
                    <LuImageOff className='size-3.5 text-smoke' />
                  )}
                </div>
                <div className='flex min-w-0 flex-1 flex-col gap-0.5'>
                  <span className='truncate t-label font-medium text-foreground'>{photo.title}</span>
                  <span className='truncate font-code text-[0.6875rem] text-smoke'>{photo.file}</span>
                </div>
                {usedIn.some(p => p.coverKey === photo.key) && <Pill tone='changed'>Portada</Pill>}
                <button
                  type='button'
                  aria-label={`Quitar ${photo.file} de la selección`}
                  title='Quitar de la selección'
                  disabled={deleting}
                  onClick={event => keep(photo, event)}
                  className='-m-1 p-1 text-ash transition-colors hover:text-foreground disabled:opacity-45'
                >
                  <LuX className='size-3.5' />
                </button>
              </li>
            ))}
          </ul>

          {!emptied.length && (
            <div className='flex shrink-0 flex-col gap-2.5 rounded-lg border border-border bg-background p-3.5'>
              <span className='eyebrow'>Se borra</span>
              {uploaded > 0 && (
                <DeletedItem icon={LuLayers}>
                  {uploaded === 1 ? '1 original' : `${uploaded} originales`} y sus versiones en Cloudinary
                  {missing > 0 && ` (${missing === 1 ? '1 foto está' : `${missing} fotos están`} sin subir)`}
                </DeletedItem>
              )}
              <DeletedItem icon={LuLock}>
                Las {photos.length} fotos en Sanity: título, descripción, lugar y datos de toma
              </DeletedItem>
              {places.length > 0 && <DeletedItem icon={LuFolder}>Su lugar en {joinNames(places)}</DeletedItem>}
            </div>
          )}

          {emptied.map(({ project }) => {
            const kept =
              photos.find(p => p.key === project.coverKey) ?? photos.find(p => project.photoKeys.includes(p.key));

            return (
              <div
                key={project._id}
                className='flex shrink-0 flex-col gap-2.5 rounded-lg border border-gold bg-background p-3.5'
              >
                <div className='flex items-start gap-2'>
                  <LuSun className='mt-0.5 size-3.5 shrink-0 text-gold' />
                  <span className='t-label text-gold'>
                    {project.title} se quedaría sin fotos, y un proyecto necesita al menos su portada. Conserva una para
                    continuar.
                  </span>
                </div>
                {kept && (
                  <Button
                    color='primary'
                    variant='outlined'
                    size='small'
                    className='self-start'
                    onClick={() => onKeep(kept)}
                    disabled={deleting}
                  >
                    <LuSun /> {kept.key === project.coverKey ? 'Conservar la portada' : 'Conservar una foto'}
                  </Button>
                )}
              </div>
            );
          })}

          {uncovered.map(({ project, options, cover, chosen }) => (
            <div
              key={project._id}
              className='flex shrink-0 flex-col gap-2.5 rounded-lg border border-gold bg-background p-3.5'
            >
              <div className='flex items-start gap-2'>
                <LuSun className='mt-0.5 size-3.5 shrink-0 text-gold' />
                <span className='t-label text-gold'>
                  {cover.title} es la portada de {project.title}. Elige la nueva portada.
                </span>
              </div>
              <Select
                name={`cover-${project._id}`}
                label={`Nueva portada de ${project.title}`}
                options={options.map(o => o.label)}
                value={chosen?.label ?? ''}
                setValue={value => {
                  const next = options.find(o => o.label === (value as string | null));

                  if (next) setCovers(current => ({ ...current, [project._id]: next.photo._id }));
                }}
                placeholder='Elige una foto'
                disabled={deleting}
              />
            </div>
          ))}
        </div>

        <div className='flex items-start gap-2'>
          <LuSun className='mt-0.5 size-3.5 shrink-0 text-smoke' />
          <span className='t-small text-smoke'>
            No se puede deshacer. linanieto.com las deja de mostrar en la próxima publicación.
          </span>
        </div>

        {error && (
          <Typography variant='small' noPadding className='text-coral' role='alert'>
            {error}
          </Typography>
        )}

        <div className='flex items-center justify-end gap-2.5'>
          <Button
            color='primary'
            variant='text'
            size='small'
            className='dialog-cancel'
            onClick={close}
            disabled={deleting}
          >
            Cancelar
          </Button>
          <Button color='alert' size='small' onClick={() => void confirm()} disabled={!ready} isLoading={deleting}>
            <LuTrash2 /> Eliminar {photos.length} fotos
          </Button>
        </div>
      </div>
    </Modal>
  );
};
