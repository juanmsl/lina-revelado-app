import { Button, Modal, Select, Typography } from 'polpo/components';
import { useState, type ReactNode } from 'react';
import { LuFolder, LuLayers, LuLock, LuSun, LuTrash2 } from 'react-icons/lu';

import { api } from '../api';
import { coverCandidates, joinNames, placesIn } from '../deletion';
import { projectsWith } from '../status';
import { useScrim } from '../theme';

import { focusCancel, useEscape } from './dialog-keys';

import type { DeleteResult, Library, Photo, Project } from '../../../shared/api';

type Props = {
  photo: Photo;
  library: Library;
  isOpen: boolean;
  onClose: () => void;
  onDeleted: (result: DeleteResult) => void;
};

/** A line of "Se borra". */
export const DeletedItem = ({ icon: Icon, children }: { icon: typeof LuLayers; children: ReactNode }) => (
  <div className='flex items-start gap-2.5'>
    <Icon className='mt-0.5 size-3.5 shrink-0 text-coral' />
    <span className='t-label text-ash'>{children}</span>
  </div>
);

/**
 * "05 · Eliminar foto — confirmación" in the Figma file: what goes away, and,
 * when the photo is a project's cover, the new cover to choose first
 * ("Diálogo · si la foto es portada"). Eliminar stays inactive until every
 * such project has one.
 */
export const DeletePhotoDialog = ({ photo, library, isOpen, onClose, onDeleted }: Props) => {
  const usedIn = projectsWith(library, photo.key);
  const coverOf = usedIn.filter(p => p.coverKey === photo.key);
  const scrim = useScrim();
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidates = (project: Project) => coverCandidates(library, project, [photo.key]);
  const blocked = coverOf.filter(p => candidates(p).length === 0);
  const ready = blocked.length === 0 && coverOf.every(p => covers[p._id]);

  const confirm = async () => {
    setDeleting(true);
    setError(null);

    try {
      onDeleted(await api.deletePhoto(photo._id, covers));
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    }
  };

  const close = () => {
    if (!deleting) onClose();
  };

  useEscape(close);

  const places = usedIn.map(p => `${p.title} (${placesIn(p, [photo.key])})`);

  return (
    <Modal
      id='delete-photo'
      isOpen={isOpen}
      onClose={close}
      position='center'
      {...scrim}
      /*
       * Only Cancelar or Escape close it: the cover select's menu lives outside the modal, so a click on it
       * would count as a click outside.
       */
      closeOnClickOutside={false}
      className='w-[32.5rem] max-w-[calc(100vw-2rem)] rounded-[0.875rem] border border-border bg-raised shadow-[0_24px_64px_rgba(0,0,0,0.6)]'
    >
      <div
        ref={focusCancel}
        role='alertdialog'
        aria-labelledby='delete-photo-title'
        className='flex flex-col gap-[1.125rem] p-6'
      >
        <div className='flex items-start gap-4'>
          <div className='h-[5.625rem] w-[4.5rem] shrink-0 overflow-hidden rounded-md bg-graphite'>
            {photo.thumbUrl && <img src={photo.thumbUrl} alt='' draggable={false} className='size-full object-cover' />}
          </div>
          <div className='flex min-w-0 flex-1 flex-col gap-1.5'>
            <Typography
              id='delete-photo-title'
              variant='header3'
              noPadding
              className='font-title text-[1.375rem] font-extrabold'
            >
              ¿Eliminar esta foto?
            </Typography>
            <span className='font-serif text-[1.25rem] text-gold italic'>{photo.title}</span>
            <span className='truncate font-code text-[0.6875rem] text-smoke'>{photo.file}</span>
          </div>
        </div>

        <div className='flex flex-col gap-2.5 rounded-lg border border-border bg-background p-3.5'>
          <span className='eyebrow'>Se borra</span>
          {photo.status === 'uploaded' && (
            <DeletedItem icon={LuLayers}>
              El original y sus versiones en Cloudinary (lina/photos/{photo.file.replace(/\.[^.]+$/, '')})
            </DeletedItem>
          )}
          <DeletedItem icon={LuLock}>La foto en Sanity: título, descripción, lugar y datos de toma</DeletedItem>
          {places.length > 0 && <DeletedItem icon={LuFolder}>Su lugar en {joinNames(places)}</DeletedItem>}
        </div>

        {coverOf.map(project => {
          const options = candidates(project);
          const chosen = options.find(o => o.photo._id === covers[project._id]);

          return (
            <div key={project._id} className='flex flex-col gap-2.5 rounded-lg border border-gold bg-background p-3.5'>
              <div className='flex items-start gap-2'>
                <LuSun className='mt-0.5 size-3.5 shrink-0 text-gold' />
                <span className='t-label text-gold'>
                  {options.length
                    ? `Es la portada de ${project.title}. Elige la nueva portada antes de eliminarla.`
                    : `Es la portada de ${project.title} y su única foto: agrega otra foto al proyecto antes de eliminarla.`}
                </span>
              </div>
              {options.length > 0 && (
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
                />
              )}
            </div>
          );
        })}

        <div className='flex items-start gap-2'>
          <LuSun className='mt-0.5 size-3.5 shrink-0 text-smoke' />
          <span className='t-small text-smoke'>
            No se puede deshacer. linanieto.com la deja de mostrar en la próxima publicación.
          </span>
        </div>

        {error && (
          <Typography variant='small' noPadding className='text-coral'>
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
            <LuTrash2 /> Eliminar foto
          </Button>
        </div>
      </div>
    </Modal>
  );
};
